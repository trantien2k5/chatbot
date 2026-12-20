/* ==========================================================================
   src/services/api.js — xAI Grok API Client (SSE Stream, Utility & Demo)
   ========================================================================== */
window.GrokAPI = (function () {
  const Tokens = window.TokenEngine;

  function cleanBaseUrl(url) {
    return (url || "https://api.x.ai/v1").replace(/\/+$/, "");
  }

  function formatFriendlyError(err, settings) {
    const msg = String(err?.message || err || "Lỗi không xác định");
    if (/401|unauthorized|invalid.*key/i.test(msg)) {
      return `❌ API Key không hợp lệ hoặc đã hết hạn.\nKiểm tra trong Trung tâm → Kết nối Grok API.\n(${msg})`;
    }
    if (/429|rate|quota|credit/i.test(msg)) {
      return `⚠️ Vượt giới hạn gọi API hoặc tài khoản hết tín dụng.\n(${msg})`;
    }
    if (/404|model/i.test(msg)) {
      return `⚠️ Model "${settings.modelId}" không khả dụng. Hãy bấm "Tải" trong danh sách model.\n(${msg})`;
    }
    if (/failed to fetch|cors|networkerror/i.test(msg)) {
      return `🌐 Trình duyệt bị chặn kết nối tới ${settings.baseUrl} (thường do CORS từ api.x.ai).\nMở Trung tâm → Kết nối Grok API để nhập URL proxy CORS.`;
    }
    return `❌ Đã xảy ra lỗi: ${msg}`;
  }

  async function streamOrFetchChat({ settings, model, apiMessages, assistantMsg, onTick, signal }) {
    const endpoint = `${cleanBaseUrl(settings.baseUrl)}/chat/completions`;
    const isReasoningModel =
      /\breasoning\b|\bmini\b|\bthink\b/i.test(model.id) && !/non[-_ ]?reasoning/i.test(model.id);
    const maxTok = window.TokenEngine.wordsToMaxTokens(settings.targetWords);
    const bodyBase = {
      model: model.id,
      messages: apiMessages,
      temperature: Number(settings.temperature ?? 0.7),
      max_tokens: maxTok,
    };
    if (!isReasoningModel) {
      // Gentle penalties reduce repetitive phrasing without hurting natural Vietnamese flow
      bodyBase.frequency_penalty = 0.25;
      bodyBase.presence_penalty = 0.15;
    }
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    };

    if (settings.streaming) {
      let res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(Object.assign({}, bodyBase, { stream: true, stream_options: { include_usage: true } })),
        signal,
      });
      if (!res.ok && res.status === 400) {
        // Retry without optional stream_options / penalty fields if endpoint rejects them
        const safeBase = {
          model: bodyBase.model,
          messages: bodyBase.messages,
          temperature: bodyBase.temperature,
          max_tokens: bodyBase.max_tokens,
          stream: true,
        };
        res = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(safeBase),
          signal,
        });
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 220) || res.statusText}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let usage = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const dataStr = line.slice(5).trim();
          if (dataStr === "[DONE]") continue;
          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.usage) usage = parsed.usage;
            const delta = parsed.choices?.[0]?.delta;
            if (delta?.reasoning_content) {
              assistantMsg.reasoning += delta.reasoning_content;
              onTick();
            }
            if (delta?.content) {
              assistantMsg.content += delta.content;
              onTick();
            }
          } catch {}
        }
      }
      return usage;
    }

    let res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(Object.assign({}, bodyBase, { stream: false })),
      signal,
    });
    if (!res.ok && res.status === 400) {
      res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: bodyBase.model,
          messages: bodyBase.messages,
          temperature: bodyBase.temperature,
          max_tokens: bodyBase.max_tokens,
          stream: false,
        }),
        signal,
      });
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 220) || res.statusText}`);
    }
    const data = await res.json();
    assistantMsg.content = data.choices?.[0]?.message?.content || "";
    assistantMsg.reasoning = data.choices?.[0]?.message?.reasoning_content || "";
    onTick();
    return data.usage || null;
  }

  async function callUtility({ settings, model, systemPrompt, userContent, maxTokens }) {
    const endpoint = `${cleanBaseUrl(settings.baseUrl)}/chat/completions`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: model.id,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
        max_tokens: maxTokens,
        temperature: 0.15,
        stream: false,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 140)}`);
    }
    const data = await res.json();
    return {
      text: data.choices?.[0]?.message?.content?.trim() || "",
      usage: data.usage || null,
    };
  }

  async function runDemoStream({ profile, assistantMsg, payload, model, onTick, signal }) {
    const userQ = payload.apiMessages[payload.apiMessages.length - 1]?.content || "";
    const nameGreeting = profile.name?.trim() ? `${profile.name.trim()}, ` : "";
    const m2 = payload.v2Meta;

    let reply = "";
    if (/tiết kiệm token/i.test(userQ)) {
      reply = `Chào ${nameGreeting}**TokenEngine v2** đang bảo vệ ví bạn bằng 4 lớp:\n\n1. **Nén bất đối xứng:** Giữ ý hỏi của bạn, thu gọn câu trả lời dài của AI cũ.\n2. **Block Cache:** Giữ cố định prefix theo đợt để ăn giá **cached input**.\n3. **RAG cục bộ (0 ₫):** Chỉ bốc lại 1–2 lượt cũ khớp từ khóa.\n4. **Phát hiện đổi chủ đề:** Tự tách ngữ cảnh cũ khi bạn hỏi sang việc mới.\n\nBấm vào dòng \`⚡ ~tok\` trên ô nhập để xem chi tiết từng lớp!`;
    } else if (/so sánh.*model|rẻ.*mắc/i.test(userQ)) {
      reply = `Khi bạn nhập **Grok API Key**, app sẽ tải đúng các model thật trên tài khoản xAI và tự phân nhóm:\n\n| Nhóm giá | Ý nghĩa | Phù hợp |\n| :--- | :--- | :--- |\n| 💚 **Siêu rẻ** | Chi phí thấp nhất | Chat hằng ngày, dịch nhanh |\n| 💛 **Vừa** | Cân bằng giá & chất lượng | Tài liệu & chat dài |\n| 🟠 **Cao cấp / Rất mắc** | Mạnh nhất, đắt hơn | Phân tích sâu, bài khó |\n\nMở **Trung tâm → Kết nối Grok API** để tải danh sách model thật!`;
    } else {
      reply =
        `Chào ${nameGreeting}đang ở **chế độ dùng thử** (**${model.name}**).\n\n` +
        `Tôi đã nhận: *"${userQ.slice(0, 110)}${userQ.length > 110 ? "..." : ""}"*\n\n` +
        (m2.topicShifted ? `🟡 **Đã phát hiện chủ đề mới** → tự bỏ qua ngữ cảnh cũ!\n` : "") +
        (m2.ragHits.length ? `🔎 **RAG cục bộ** đã bốc lại ${m2.ragHits.length} ý cũ liên quan.\n` : "") +
        `⚡ Gửi đi **~${payload.breakdown.smartTotalTokens} tok**` +
        (payload.breakdown.savedTokens > 0
          ? ` (**tiết kiệm ${payload.breakdown.savedTokens} tok · ${payload.breakdown.savedPercent}%**).`
          : ".") +
        `\n\nMở **Trung tâm → Kết nối Grok API** để nhập key thật!`;
    }

    const chunks = reply.split(/(\s+)/);
    for (let i = 0; i < chunks.length; i++) {
      if (signal.aborted) {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      }
      assistantMsg.content += chunks[i];
      if (i % 3 === 0 || i === chunks.length - 1) onTick();
      await new Promise((r) => setTimeout(r, 15));
    }

    const pt = payload.breakdown.smartTotalTokens;
    return {
      prompt_tokens: pt,
      completion_tokens: Tokens.estimateTokens(assistantMsg.content),
      prompt_tokens_details: { cached_tokens: Math.round(pt * 0.35) },
      completion_tokens_details: { reasoning_tokens: 0 },
    };
  }

  return {
    formatFriendlyError,
    streamOrFetchChat,
    callUtility,
    runDemoStream,
  };
})();
