/* ==========================================================================
   src/features/chat.js — Chat History, Messages, Follow-ups, Inspector & Send
   ========================================================================== */
window.ChatFeature = (function () {
  const UI = window.AppUI;
  const Store = window.AppStorage;
  const Models = window.GrokModels;
  const Tokens = window.TokenEngine;
  const API = window.GrokAPI;
  const FollowUps = window.FollowUps;
  const MD = window.SimpleMarkdown;
  const $ = UI.$;

  let abortController = null;
  let isGenerating = false;
  let estimateTimer = null;

  function formatDateGroup(ts) {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (ts >= startToday) return "Hôm nay";
    if (ts >= startToday - 86400000) return "Hôm qua";
    return "Trước đó";
  }

  function renderChatList(ctx) {
    const query = ($("chatSearchInput").value || "").trim().toLowerCase();
    const container = $("chatList");
    const filtered = ctx.state.chats.filter((c) => !query || (c.title || "").toLowerCase().includes(query));

    if (!filtered.length) {
      container.innerHTML = `<div class="empty-hint">${
        query ? "Không tìm thấy đoạn chat nào." : "Chưa có lịch sử trò chuyện."
      }</div>`;
      return;
    }

    const groups = {};
    filtered
      .slice()
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .forEach((c) => {
        const g = formatDateGroup(c.updatedAt || c.createdAt || Date.now());
        if (!groups[g]) groups[g] = [];
        groups[g].push(c);
      });

    let html = "";
    ["Hôm nay", "Hôm qua", "Trước đó"].forEach((g) => {
      if (!groups[g]?.length) return;
      html += `<div class="chat-group-label">${g}</div>`;
      groups[g].forEach((c) => {
        const isActive = c.id === ctx.state.activeChatId;
        html += `<div class="chat-item ${isActive ? "active" : ""}" data-chat-id="${c.id}">
          <span class="chat-item-title">${MD.escapeHtml(c.title || "Cuộc trò chuyện mới")}</span>
          <button class="chat-item-del" data-del-chat="${c.id}" aria-label="Xóa">${UI.ICONS.trash}</button>
        </div>`;
      });
    });

    container.innerHTML = html;

    container.querySelectorAll(".chat-item").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-del-chat]")) return;
        ctx.state.activeChatId = el.dataset.chatId;
        Store.saveActiveChatId(ctx.state.activeChatId);
        renderChatList(ctx);
        renderMessages(ctx);
        updateTokenEstimate(ctx);
        ctx.closeDrawer();
      });
    });

    container.querySelectorAll("[data-del-chat]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const delId = btn.dataset.delChat;
        ctx.state.chats = ctx.state.chats.filter((c) => c.id !== delId);
        if (ctx.state.activeChatId === delId) {
          ctx.state.activeChatId = ctx.state.chats[0]?.id || "";
          Store.saveActiveChatId(ctx.state.activeChatId);
        }
        Store.saveChats(ctx.state.chats);
        renderChatList(ctx);
        renderMessages(ctx);
        updateTokenEstimate(ctx);
        UI.showToast("Đã xóa đoạn chat");
      });
    });
  }

  function scrollToBottom(force = false) {
    const vp = $("messagesViewport");
    if (!vp) return;
    if (force || vp.scrollHeight - vp.scrollTop - vp.clientHeight < 160) {
      vp.scrollTop = vp.scrollHeight;
    }
  }

  function renderMessageHtml(ctx, m, idx, isLast, prevMsg) {
    if (m.role === "user") {
      return `<div class="msg-row user" data-msg-idx="${idx}">
        <div class="user-bubble">${MD.escapeHtml(m.content)}</div>
      </div>`;
    }

    const rate = ctx.state.settings.exchangeRate;
    const metaParts = [];
    if (m.demo) metaParts.push(`<span class="meta-demo">Thử</span>`);
    const displayContent = m.streaming ? FollowUps.extract(m.content, true).cleanText : m.content;
    if (!m.error && displayContent) {
      const wc = Tokens.countWords(displayContent);
      if (wc > 0) metaParts.push(`<span>${wc.toLocaleString("vi-VN")} từ</span>`);
    }
    if (m.usage) {
      if (m.costUsd > 0) metaParts.push(`<span>${Models.formatVnd(m.costUsd, rate)}</span>`);
      if (m.savedTokens > 0) metaParts.push(`<span class="meta-saved">-${m.savedTokens} tok</span>`);
    }

    const reasoningHtml = m.reasoning
      ? `<details class="reasoning-box"><summary>Quá trình suy luận</summary><div style="margin-top:6px;">${MD.render(m.reasoning)}</div></details>`
      : "";

    const bodyHtml = m.error
      ? `<div class="msg-error">${MD.escapeHtml(m.content)}</div>`
      : m.streaming && !displayContent
      ? `<div class="typing-dots"><span></span><span></span><span></span></div>`
      : `${reasoningHtml}${MD.render(displayContent)}`;

    const actionsHtml = !m.streaming
      ? `<div class="msg-actions">
          <button class="mini-action-btn" data-copy-msg="${idx}" title="Sao chép">${UI.ICONS.copy}</button>
          <button class="mini-action-btn" data-remember-msg="${idx}" title="Lưu vào bộ nhớ từ khóa">${UI.ICONS.memory}</button>
          <button class="mini-action-btn" data-retry-msg="${idx}" title="Tạo lại">${UI.ICONS.retry}</button>
        </div>`
      : "";

    const dynamicChips =
      isLast && !m.streaming && !m.error && ctx.state.settings.showFollowUps !== false
        ? FollowUps.getForMessage(m)
        : [];
    const followUpsHtml = dynamicChips.length
      ? `<div class="followup-row" aria-label="Gợi ý theo nội dung vừa viết">
          ${dynamicChips
            .map(
              (chip) =>
                `<button type="button" class="followup-chip" data-followup-prompt="${MD.escapeHtml(
                  chip.prompt
                )}">${MD.escapeHtml(chip.label)}</button>`
            )
            .join("")}
        </div>`
      : "";

    return `<div class="msg-row assistant" data-msg-idx="${idx}">
      <div class="assistant-wrap">
        <div class="assistant-avatar" aria-hidden="true">${UI.ICONS.spark}</div>
        <div class="assistant-content">
          <div class="assistant-body">${bodyHtml}</div>
          ${m.streaming ? "" : `<div class="msg-meta">${metaParts.join("")}${actionsHtml}</div>${followUpsHtml}`}
        </div>
      </div>
    </div>`;
  }

  function renderMessages(ctx) {
    const chat = ctx.getActiveChat();
    const list = $("messagesList");
    const welcome = $("welcomeState");
    if (!chat || !chat.messages.length) {
      welcome.hidden = false;
      list.innerHTML = "";
      return;
    }
    welcome.hidden = true;
    const total = chat.messages.length;
    list.innerHTML = chat.messages
      .map((m, idx) => renderMessageHtml(ctx, m, idx, idx === total - 1, idx > 0 ? chat.messages[idx - 1] : null))
      .join("");
    scrollToBottom(true);
  }

  function bindDelegatedActions(ctx) {
    $("messagesList").addEventListener("click", (e) => {
      const followBtn = e.target.closest("[data-followup-prompt]");
      if (followBtn) {
        if (!isGenerating) sendMessage(ctx, followBtn.dataset.followupPrompt);
        return;
      }

      const copyCodeBtn = e.target.closest("[data-copy-code]");
      if (copyCodeBtn) {
        const codeEl = copyCodeBtn.closest(".code-block")?.querySelector("code");
        if (codeEl) UI.copyText(codeEl.textContent, "Đã sao chép code");
        return;
      }

      const copyBtn = e.target.closest("[data-copy-msg]");
      if (copyBtn) {
        const m = ctx.getActiveChat()?.messages[Number(copyBtn.dataset.copyMsg)];
        if (m) UI.copyText(m.content, "Đã sao chép");
        return;
      }

      const remBtn = e.target.closest("[data-remember-msg]");
      if (remBtn) {
        const m = ctx.getActiveChat()?.messages[Number(remBtn.dataset.rememberMsg)];
        if (!m) return;
        const snippet = m.content.replace(/```[\s\S]*?```/g, "").replace(/[#*_`>]/g, "").replace(/\s+/g, " ").trim().slice(0, 140);
        if (!snippet) return;
        ctx.openHub("hub-facts");
        $("factTextInput").value = snippet;
        $("factKeywordsInput").focus();
        UI.showToast("Thêm từ khóa kích hoạt rồi bấm Thêm!");
        return;
      }

      const retryBtn = e.target.closest("[data-retry-msg]");
      if (retryBtn) {
        if (isGenerating) return;
        const chat = ctx.getActiveChat();
        let userIdx = Number(retryBtn.dataset.retryMsg) - 1;
        while (userIdx >= 0 && chat?.messages[userIdx]?.role !== "user") userIdx--;
        if (!chat || userIdx < 0) return;
        const promptText = chat.messages[userIdx].content;
        chat.messages = chat.messages.slice(0, userIdx);
        Store.saveChats(ctx.state.chats);
        renderMessages(ctx);
        sendMessage(ctx, promptText);
      }
    });
  }

  function getDraftPayload(ctx) {
    const userText = ($("messageInput").value || "").trim();
    return Tokens.buildSmartPayload({
      settings: ctx.state.settings,
      profile: ctx.state.profile,
      facts: ctx.state.facts,
      styleRules: ctx.state.styleRules,
      chat: ctx.getActiveChat(),
      userText,
    });
  }

  function scheduleTokenEstimate(ctx) {
    if (!isGenerating) $("sendBtn").disabled = !$("messageInput").value.trim();
    clearTimeout(estimateTimer);
    estimateTimer = setTimeout(() => updateTokenEstimate(ctx), 90);
  }

  function updateTokenEstimate(ctx) {
    const payload = getDraftPayload(ctx);
    const model = ctx.getPricingModel();
    const b = payload.breakdown;
    const estOut = Math.min(Tokens.wordsToMaxTokens(ctx.state.settings.targetWords), Math.round(Number(ctx.state.settings.targetWords || 500) * 1.55));
    const estUsd = Models.calculateCostUsd(model, {
      promptTokens: b.smartTotalTokens,
      outputTokens: estOut,
    });

    $("liveTokenEstimate").textContent = `~${b.smartTotalTokens.toLocaleString("vi-VN")} tok`;
    $("liveCostEstimate").textContent = ctx.getActiveModel()
      ? `~${Models.formatVnd(estUsd, ctx.state.settings.exchangeRate)}`
      : "Thử";

    const chip = $("liveSavingChip");
    if (b.savedTokens >= 15 && b.savedPercent >= 5) {
      chip.hidden = false;
      chip.textContent = `-${b.savedPercent}%`;
    } else {
      chip.hidden = true;
    }

    $("topicShiftChip").hidden = !payload.v2Meta?.topicShifted;
    if (!isGenerating) $("sendBtn").disabled = !$("messageInput").value.trim();
  }

  function renderInspector(ctx) {
    const payload = getDraftPayload(ctx);
    const model = ctx.getPricingModel();
    const b = payload.breakdown;
    const m2 = payload.v2Meta;
    const savedUsd = Models.calculateCostUsd(model, { promptTokens: b.savedTokens, outputTokens: 0 });

    const ragHtml = m2.ragHits.length
      ? m2.ragHits
          .map((h) => `<span class="v2-pill active">RAG "${MD.escapeHtml(h.keyword)}": ${MD.escapeHtml(h.snippet.slice(0, 42))}</span>`)
          .join("")
      : `<span class="v2-pill">RAG cũ: 0 khớp</span>`;

    $("inspectorBody").innerHTML = `
      <div class="setting-card" style="background:var(--surface);">
        <div class="inspector-row"><span>Hồ sơ lõi (Prefix <code>${m2.prefixHash}</code>)</span><strong>~${b.systemTokens} tok</strong></div>
        <div class="inspector-row"><span>Ghi nhớ khớp (${payload.matchedFacts.length}/${ctx.state.facts.length})</span><strong>~${b.memoryTokens} tok</strong></div>
        <div class="inspector-row"><span>Trạng thái ${payload.olderCount} tin cũ</span><strong>~${b.summaryTokens} tok</strong></div>
        <div class="inspector-row"><span>RAG cục bộ (${m2.ragHits.length} đoạn cũ)</span><strong>~${b.ragTokens} tok</strong></div>
        <div class="inspector-row"><span>${payload.recentCount} tin gần (đã nén bất đối xứng)</span><strong>~${b.recentTokens} tok</strong></div>
        <div class="inspector-row"><span>Câu hiện tại</span><strong>~${b.currentTokens} tok</strong></div>
        <div class="inspector-row"><strong>Tổng gửi đi</strong><strong>~${b.smartTotalTokens} tok</strong></div>
        <div class="inspector-row"><span>Nếu gửi toàn bộ lịch sử & hồ sơ dài</span><span style="color:var(--text-muted)">~${b.naiveTotalTokens} tok</span></div>
      </div>
      <div class="inspector-total">
        ⚡ Tiết kiệm ~<strong>${b.savedTokens.toLocaleString("vi-VN")} tok (${b.savedPercent}%)</strong> ≈ ${Models.formatVnd(savedUsd, ctx.state.settings.exchangeRate)}/lượt
      </div>
      <div class="v2-pill-grid">
        <span class="v2-pill ${m2.cacheFriendly ? "active" : ""}">Block Cache: #${m2.blockIndex} (nén sau ${m2.nextCompactIn} tin)</span>
        <span class="v2-pill ${m2.asymmetricSavedTokens > 0 ? "active" : ""}">Bất đối xứng: -${m2.asymmetricSavedTokens} tok</span>
        <span class="v2-pill ${m2.dedupedCodeCount > 0 ? "active" : ""}">Khử code lặp: ${m2.dedupedCodeCount} block</span>
        <span class="v2-pill ${m2.topicShifted ? "warn" : ""}">${m2.topicShifted ? "Đã tách chủ đề mới (bỏ lịch sử cũ)" : "Đang nối tiếp chủ đề"}</span>
        <span class="v2-pill">Trần bộ nhớ: ${m2.memoryBudgetUsed}/${m2.memoryBudgetCap} tok</span>
        ${ragHtml}
      </div>
      <button class="secondary-pill-btn full-width" id="inspectorOpenContextBtn" style="margin-top:14px;">
        Tùy chỉnh Bộ nhớ ngữ cảnh v2 ›
      </button>
    `;

    $("inspectorOpenContextBtn")?.addEventListener("click", () => {
      UI.closePage("inspectorSheet");
      ctx.openHub("hub-context");
    });
  }

  function setGeneratingUI(active) {
    isGenerating = active;
    const btn = $("sendBtn");
    btn.classList.toggle("stop-mode", active);
    btn.querySelector(".icon-send").hidden = active;
    btn.querySelector(".icon-stop").hidden = !active;
    btn.disabled = active ? false : !$("messageInput").value.trim();
  }

  function stopGeneration() {
    if (isGenerating && abortController) abortController.abort();
  }

  function startNewChat(ctx) {
    stopGeneration();
    ctx.state.activeChatId = "";
    Store.saveActiveChatId("");
    renderChatList(ctx);
    renderMessages(ctx);
    updateTokenEstimate(ctx);
    ctx.closeDrawer();
    $("messageInput").focus();
  }

  async function sendMessage(ctx, overrideText) {
    const input = $("messageInput");
    const text = (overrideText !== undefined ? overrideText : input.value).trim();
    if (!text || isGenerating) return;

    const apiReady = ctx.hasApiKey();
    if (!apiReady && !ctx.state.settings.demoMode) {
      UI.showToast("Hãy nhập Grok API Key trong Trung tâm");
      ctx.openHub("hub-api");
      return;
    }

    const activeModel = ctx.getActiveModel();
    if (apiReady && !activeModel) {
      UI.showToast("Hãy bấm Lưu & Tải model để lấy model thật từ xAI");
      ctx.openHub("hub-api");
      return;
    }

    const chat = ctx.ensureActiveChat();
    const model = apiReady ? activeModel : Models.getDemoModel();
    const payload = Tokens.buildSmartPayload({
      settings: ctx.state.settings,
      profile: ctx.state.profile,
      facts: ctx.state.facts,
      styleRules: ctx.state.styleRules,
      chat,
      userText: text,
    });

    if (chat.messages.length === 0) {
      chat.title = text.length > 42 ? text.slice(0, 42) + "..." : text;
    }

    chat.messages.push({ role: "user", content: text, ts: Date.now() });
    const assistantMsg = {
      role: "assistant",
      content: "",
      reasoning: "",
      modelId: model.id,
      modelName: model.name,
      streaming: true,
      demo: !apiReady,
      ts: Date.now(),
    };
    chat.messages.push(assistantMsg);
    chat.updatedAt = Date.now();

    if (overrideText === undefined) {
      input.value = "";
      UI.autoResizeTextarea(input);
    }

    Store.saveChats(ctx.state.chats);
    renderChatList(ctx);
    renderMessages(ctx);
    updateTokenEstimate(ctx);
    setGeneratingUI(true);

    abortController = new AbortController();
    const msgIdx = chat.messages.length - 1;
    let rafPending = false;
    const renderBubbleNow = () => {
      rafPending = false;
      const row = $("messagesList").querySelector(`[data-msg-idx="${msgIdx}"]`);
      const body = row?.querySelector(".assistant-body");
      if (!body) return;
      const visibleText = FollowUps.extract(assistantMsg.content, true).cleanText;
      const rHtml = assistantMsg.reasoning
        ? `<details class="reasoning-box"><summary>Quá trình suy luận</summary><div style="margin-top:6px;">${MD.render(assistantMsg.reasoning)}</div></details>`
        : "";
      body.innerHTML = visibleText
        ? `${rHtml}${MD.render(visibleText)}`
        : `<div class="typing-dots"><span></span><span></span><span></span></div>`;
      scrollToBottom(false);
    };
    const onTick = () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(renderBubbleNow);
    };

    try {
      const apiUsage = !apiReady
        ? await API.runDemoStream({
            profile: ctx.state.profile,
            assistantMsg,
            payload,
            model,
            onTick,
            signal: abortController.signal,
          })
        : await API.streamOrFetchChat({
            settings: ctx.state.settings,
            model,
            apiMessages: payload.apiMessages,
            assistantMsg,
            onTick,
            signal: abortController.signal,
          });

      // Extract dynamic AI-generated suggestions & strip internal tags / hallucinated "(498 từ)"
      const parsedReply = FollowUps.extract(assistantMsg.content, false);
      assistantMsg.content = parsedReply.cleanText;
      assistantMsg.suggestions = parsedReply.suggestions;

      const promptTokens = apiUsage?.prompt_tokens ?? payload.breakdown.smartTotalTokens;
      const outputTokens = apiUsage?.completion_tokens ?? Tokens.estimateTokens(assistantMsg.content);
      const cachedTokens = apiUsage?.prompt_tokens_details?.cached_tokens ?? 0;
      const reasoningTokens = apiUsage?.completion_tokens_details?.reasoning_tokens ?? 0;
      const costUsd = Models.calculateCostUsd(model, { promptTokens, cachedTokens, outputTokens, reasoningTokens });
      const savedTokens = payload.breakdown.savedTokens;
      const savedUsd = Models.calculateCostUsd(model, { promptTokens: savedTokens, outputTokens: 0 });

      assistantMsg.streaming = false;
      assistantMsg.usage = { promptTokens, outputTokens, cachedTokens, reasoningTokens };
      assistantMsg.costUsd = costUsd;
      assistantMsg.savedTokens = savedTokens;

      ctx.state.usageLogs.push({
        id: UI.uid("log"),
        ts: Date.now(),
        modelId: model.id,
        modelName: model.name,
        tierKey: model.tier.key,
        promptTokens,
        outputTokens,
        cachedTokens,
        reasoningTokens,
        savedTokens,
        costUsd,
        savedUsd,
        demo: !apiReady,
        chatTitle: chat.title,
      });
      Store.saveUsage(ctx.state.usageLogs);
      ctx.updateHubSummaries();
    } catch (err) {
      assistantMsg.streaming = false;
      if (err.name === "AbortError") {
        assistantMsg.content = assistantMsg.content || "(Đã dừng tạo phản hồi)";
      } else {
        assistantMsg.error = true;
        assistantMsg.content = API.formatFriendlyError(err, ctx.state.settings);
      }
    } finally {
      abortController = null;
      setGeneratingUI(false);
      chat.updatedAt = Date.now();
      Store.saveChats(ctx.state.chats);
      renderMessages(ctx);
      updateTokenEstimate(ctx);
    }
  }

  return {
    renderChatList,
    renderMessages,
    bindDelegatedActions,
    scrollToBottom,
    scheduleTokenEstimate,
    updateTokenEstimate,
    renderInspector,
    startNewChat,
    sendMessage,
    stopGeneration,
    isBusy: () => isGenerating,
  };
})();
