/* ==========================================================================
   models.js — xAI Grok Model Catalog, Live Loader & Pricing Classifier
   ========================================================================== */
window.GrokModels = (function () {
  // Known Grok model reference rates (USD per 1M tokens)
  // Live API values from GET /v1/language-models always override these!
  const KNOWN_CATALOG = [
    {
      id: "grok-code-fast-1",
      name: "Grok Code Fast 1",
      inputPer1M: 0.20,
      cachedPer1M: 0.02,
      outputPer1M: 1.50,
      context: 256000,
      tags: ["Code", "Nhanh"],
      desc: "Chuyên lập trình tốc độ cao, giá đầu vào siêu rẻ.",
    },
    {
      id: "grok-3-mini",
      name: "Grok 3 Mini",
      inputPer1M: 0.30,
      cachedPer1M: 0.075,
      outputPer1M: 0.50,
      context: 131072,
      tags: ["Reasoning", "Tiết kiệm"],
      desc: "Nhỏ gọn, suy luận tốt, lý tưởng để chat hằng ngày siêu tiết kiệm.",
    },
    {
      id: "grok-3-mini-fast",
      name: "Grok 3 Mini Fast",
      inputPer1M: 0.60,
      cachedPer1M: 0.15,
      outputPer1M: 4.00,
      context: 131072,
      tags: ["Nhanh", "Reasoning"],
      desc: "Phản hồi nhanh hơn Grok 3 Mini nhưng giá đầu ra cao hơn.",
    },
    {
      id: "grok-4-fast",
      name: "Grok 4 Fast",
      inputPer1M: 0.20,
      cachedPer1M: 0.05,
      outputPer1M: 0.50,
      context: 2000000,
      tags: ["Siêu rẻ", "2M Context"],
      desc: "Ngữ cảnh siêu dài, tốc độ nhanh và chi phí rất thấp.",
    },
    {
      id: "grok-4-1-fast",
      name: "Grok 4.1 Fast",
      inputPer1M: 0.20,
      cachedPer1M: 0.05,
      outputPer1M: 0.50,
      context: 2000000,
      tags: ["Siêu rẻ", "2M Context"],
      desc: "Thế hệ Fast cải tiến, tối ưu cho tác vụ đa dụng tiết kiệm.",
    },
    {
      id: "grok-build-0.1",
      name: "Grok Build 0.1",
      inputPer1M: 1.00,
      cachedPer1M: 0.20,
      outputPer1M: 2.00,
      context: 256000,
      tags: ["Code", "Build"],
      desc: "Tối ưu cho xây dựng ứng dụng và tác vụ kỹ thuật.",
    },
    {
      id: "grok-4.20",
      name: "Grok 4.20",
      inputPer1M: 1.25,
      cachedPer1M: 0.20,
      outputPer1M: 2.50,
      context: 2000000,
      tags: ["2M Context", "Cân bằng"],
      desc: "Cân bằng giữa trí thông minh, ngữ cảnh dài và chi phí.",
    },
    {
      id: "grok-4.3",
      name: "Grok 4.3",
      inputPer1M: 1.25,
      cachedPer1M: 0.13,
      outputPer1M: 2.50,
      context: 1000000,
      tags: ["1M Context", "Cân bằng"],
      desc: "Cache rất rẻ, chất lượng phân tích tốt cho hội thoại dài.",
    },
    {
      id: "grok-4.5",
      name: "Grok 4.5",
      inputPer1M: 2.00,
      cachedPer1M: 0.30,
      outputPer1M: 6.00,
      context: 500000,
      longContextThreshold: 200000,
      tags: ["Cao cấp", "500K Context"],
      desc: "Chất lượng cao cho bài toán phức tạp và sáng tạo.",
    },
    {
      id: "grok-4.6",
      name: "Grok 4.6",
      inputPer1M: 2.00,
      cachedPer1M: 0.50,
      outputPer1M: 6.00,
      context: 500000,
      longContextThreshold: 200000,
      tags: ["Cao cấp", "500K Context"],
      desc: "Suy luận mạnh mẽ, vượt trội khi phân tích sâu.",
    },
    {
      id: "grok-4.7",
      name: "Grok 4.7",
      inputPer1M: 2.00,
      cachedPer1M: 0.50,
      outputPer1M: 6.00,
      context: 500000,
      longContextThreshold: 200000,
      tags: ["Flagship", "Mạnh nhất"],
      desc: "Model đầu bảng xAI: thông minh nhất, phù hợp tác vụ khó.",
    },
    {
      id: "grok-3",
      name: "Grok 3",
      inputPer1M: 3.00,
      cachedPer1M: 0.75,
      outputPer1M: 15.00,
      context: 131072,
      tags: ["Rất mắc", "Chuyên sâu"],
      desc: "Chi phí đầu ra cao, chỉ nên chọn khi thực sự cần.",
    },
    {
      id: "grok-4",
      name: "Grok 4",
      inputPer1M: 3.00,
      cachedPer1M: 0.75,
      outputPer1M: 15.00,
      context: 256000,
      longContextThreshold: 128000,
      tags: ["Rất mắc", "Reasoning"],
      desc: "Dòng suy luận hạng nặng, giá đầu ra đắt hơn nhiều dòng Mini/Fast.",
    },
  ];

  function blendedPrice(model) {
    const inp = Number(model?.inputPer1M ?? 0);
    const out = Number(model?.outputPer1M ?? 0);
    return (inp + out * 2) / 3;
  }

  // Classify model price tier (absolute fallback when no peer list is passed)
  function getTier(model) {
    const inp = Number(model.inputPer1M ?? 0);
    const out = Number(model.outputPer1M ?? 0);
    if (inp <= 0 && out <= 0) {
      return { key: "unknown", label: "Chưa rõ giá", emoji: "⚪", meter: 20, color: "#9ca3af" };
    }
    const blended = blendedPrice(model);
    if (blended <= 0.85) {
      return { key: "ultra", label: "Siêu rẻ", emoji: "💚", meter: 16, color: "#10b981" };
    }
    if (blended <= 1.8) {
      return { key: "cheap", label: "Rẻ", emoji: "💙", meter: 36, color: "#3b82f6" };
    }
    if (blended <= 3.5) {
      return { key: "mid", label: "Trung bình", emoji: "💛", meter: 58, color: "#f59e0b" };
    }
    if (blended <= 6.5) {
      return { key: "high", label: "Cao cấp", emoji: "🟠", meter: 78, color: "#f97316" };
    }
    return { key: "premium", label: "Rất mắc", emoji: "🔴", meter: 100, color: "#ef4444" };
  }

  // Relative tier against the REAL loaded models list (so cheapest/priciest are always clear!)
  function getRelativeTier(model, list) {
    if (!Array.isArray(list) || list.length < 2) return getTier(model);
    const costs = list.map(blendedPrice).filter((c) => c > 0);
    if (!costs.length) return getTier(model);
    const min = Math.min(...costs);
    const max = Math.max(...costs);
    const c = blendedPrice(model);
    if (max <= min * 1.01) return getTier(model);
    const ratio = (c - min) / (max - min);
    if (ratio <= 0.15) return { key: "ultra", label: "Rẻ nhất", emoji: "💚", meter: 22, color: "#10b981" };
    if (ratio <= 0.45) return { key: "cheap", label: "Rẻ", emoji: "💙", meter: 42, color: "#3b82f6" };
    if (ratio <= 0.72) return { key: "mid", label: "Trung bình", emoji: "💛", meter: 64, color: "#f59e0b" };
    if (ratio <= 0.90) return { key: "high", label: "Cao cấp", emoji: "🟠", meter: 84, color: "#f97316" };
    return { key: "premium", label: "Mắc nhất", emoji: "🔴", meter: 100, color: "#ef4444" };
  }

  // Heuristic intelligence/capability score from model version + variant + pricing
  function intelligenceScore(model) {
    const id = String(model?.id || "").toLowerCase();
    // Parse Grok version number e.g. grok-4.7 -> 4.7, grok-4.20 -> 4.2, grok-3 -> 3
    const verMatch = id.match(/grok[-_ ]?(\d+(?:\.\d+)?)/);
    let score = verMatch ? parseFloat(verMatch[1]) * 10 : 30;
    if (/multi[-_ ]?agent/.test(id)) score += 1.2;
    if (/non[-_ ]?reasoning/.test(id)) score -= 0.8;
    else if (/\breasoning\b/.test(id)) score += 0.6;
    if (/\bmini\b/.test(id)) score -= 2.5;
    if (/\bfast\b/.test(id)) score -= 0.6;
    if (/code|build/.test(id)) score -= 0.2;
    // Slight tie-breaker by higher output rate (usually reflects larger/stronger tier)
    score += Math.min(0.4, blendedPrice(model) / 30);
    return score;
  }

  // Speed/latency friendliness score (non-reasoning & fast/mini first, then cheaper)
  function speedScore(model) {
    const id = String(model?.id || "").toLowerCase();
    let score = 0;
    if (/non[-_ ]?reasoning/.test(id)) score += 100;
    if (/\bfast\b/.test(id)) score += 60;
    if (/\bmini\b/.test(id)) score += 50;
    if (/multi[-_ ]?agent/.test(id)) score -= 60;
    if (/\breasoning\b/.test(id) && !/non[-_ ]?reasoning/.test(id)) score -= 25;
    score -= blendedPrice(model) * 4;
    return score;
  }

  function findReference(id) {
    if (!id) return null;
    const lower = id.toLowerCase();
    // Exact match first
    const exact = KNOWN_CATALOG.find((m) => m.id.toLowerCase() === lower);
    if (exact) return exact;
    // Strip date suffix e.g. grok-3-mini-beta / grok-4-0709
    const sorted = KNOWN_CATALOG.slice().sort((a, b) => b.id.length - a.id.length);
    return sorted.find((m) => lower.startsWith(m.id.toLowerCase())) || null;
  }

  function prettyName(id) {
    return String(id || "")
      .replace(/^grok-/i, "Grok ")
      .replace(/non[-_ ]?reasoning/i, "Non-Reasoning")
      .replace(/multi[-_ ]?agent/i, "Multi-Agent")
      .replace(/reasoning/i, "Reasoning")
      .replace(/-\d{4}\b/g, "") // hide raw MMDD snapshot suffix in display title (still shown in ID line!)
      .replace(/-beta\b/i, " Beta")
      .replace(/-/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\b([a-z])/g, (c) => c.toUpperCase());
  }

  function buildDisplayName(id, ref) {
    const cleanId = String(id || "");
    if (!ref || cleanId.toLowerCase() === ref.id.toLowerCase()) {
      return ref ? ref.name : prettyName(cleanId);
    }
    // Preserve important variant suffixes like non-reasoning, reasoning, multi-agent, fast, mini, beta!
    const variants = [];
    if (/non[-_ ]?reasoning/i.test(cleanId)) variants.push("Non-Reasoning");
    else if (/\breasoning\b/i.test(cleanId)) variants.push("Reasoning");
    if (/multi[-_ ]?agent/i.test(cleanId)) variants.push("Multi-Agent");
    if (/\bfast\b/i.test(cleanId) && !/\bfast\b/i.test(ref.name)) variants.push("Fast");
    if (/\bmini\b/i.test(cleanId) && !/\bmini\b/i.test(ref.name)) variants.push("Mini");
    if (/\bbeta\b/i.test(cleanId)) variants.push("Beta");

    if (variants.length > 0) {
      return `${ref.name} · ${variants.join(" ")}`;
    }
    return prettyName(cleanId);
  }

  // Convert xAI API price field (cents per 100M tokens) -> USD per 1M tokens
  // 1 cent = $0.01 per 100M => $0.0001 per 1M => divide by 10,000
  function xaiPriceToUsdPer1M(rawVal) {
    if (rawVal === null || rawVal === undefined || isNaN(Number(rawVal))) return null;
    const n = Number(rawVal);
    if (n <= 0) return 0;
    return n / 10000;
  }

  function normalizeModel(raw, sourceLabel) {
    const id = raw.id || raw.name;
    const ref = findReference(id);

    const apiIn = xaiPriceToUsdPer1M(raw.prompt_text_token_price);
    const apiOut = xaiPriceToUsdPer1M(raw.completion_text_token_price);
    const apiCached = xaiPriceToUsdPer1M(raw.cached_prompt_text_token_price);

    const inputPer1M = apiIn !== null ? apiIn : ref ? ref.inputPer1M : 1.5;
    const outputPer1M = apiOut !== null ? apiOut : ref ? ref.outputPer1M : 4.0;
    const cachedPer1M =
      apiCached !== null ? apiCached : ref ? ref.cachedPer1M : inputPer1M * 0.25;

    const isNonReasoning = /non[-_ ]?reasoning/i.test(id);
    const isMultiAgent = /multi[-_ ]?agent/i.test(id);

    const tags = [];
    if (Array.isArray(raw.input_modalities) && raw.input_modalities.includes("image")) {
      tags.push("Vision");
    }
    if (isNonReasoning) tags.push("Non-reasoning");
    else if (/reasoning|mini|think/i.test(id)) tags.push("Reasoning");
    if (isMultiAgent) tags.push("Multi-agent");
    if (/code|build/i.test(id)) tags.push("Code");
    if (/fast/i.test(id)) tags.push("Nhanh");
    if (ref && Array.isArray(ref.tags)) {
      ref.tags.forEach((t) => {
        if (!tags.includes(t)) tags.push(t);
      });
    }

    const livePriced = apiIn !== null && apiOut !== null;
    const model = {
      id,
      name: buildDisplayName(id, ref),
      aliases: Array.isArray(raw.aliases) ? raw.aliases : [],
      inputPer1M,
      cachedPer1M,
      outputPer1M,
      context: raw.max_context_length || (ref ? ref.context : 128000),
      longContextThreshold: raw.long_context_threshold || (ref ? ref.longContextThreshold : 200000),
      desc: isNonReasoning
        ? "Phản hồi trực tiếp tốc độ cao, bỏ bước suy luận dài — tối ưu cho chat thường."
        : isMultiAgent
        ? "Phối hợp nhiều tác tử song song cho nghiên cứu và câu hỏi phức tạp."
        : ref
        ? ref.desc
        : `Model tải trực tiếp từ xAI API (${sourceLabel}).`,
      tags: tags.slice(0, 4),
      priceSource: livePriced ? "api" : ref ? "ref" : "est",
      fromApi: sourceLabel === "api",
    };
    model.tier = getTier(model);
    return model;
  }

  function getDefaultCatalog() {
    return KNOWN_CATALOG.map((m) =>
      Object.assign({}, m, {
        priceSource: "ref",
        fromApi: false,
        tier: getTier(m),
      })
    );
  }

  // Estimate blended cost USD for tokens (supports cached tokens + 2x long-context tier)
  function calculateCostUsd(model, usage) {
    const promptTokens = Math.max(0, Number(usage.promptTokens || 0));
    const cachedTokens = Math.min(promptTokens, Math.max(0, Number(usage.cachedTokens || 0)));
    const freshInput = Math.max(0, promptTokens - cachedTokens);
    const outputTokens = Math.max(0, Number(usage.outputTokens || 0));
    const reasoningTokens = Math.max(0, Number(usage.reasoningTokens || 0));

    const threshold = model?.longContextThreshold || 200000;
    const longMult = promptTokens >= threshold ? 2 : 1;

    const inRate = Number(model?.inputPer1M ?? 1.5) * longMult;
    const cacheRate = Number(model?.cachedPer1M ?? inRate * 0.25) * longMult;
    const outRate = Number(model?.outputPer1M ?? 4.0) * longMult;

    // Note: In OpenAI/xAI API, completion_tokens normally already includes reasoning_tokens
    // unless caller passes separate values. We treat outputTokens as total billed completion tokens.
    const totalOut = Math.max(outputTokens, reasoningTokens);
    return (
      (freshInput * inRate) / 1e6 +
      (cachedTokens * cacheRate) / 1e6 +
      (totalOut * outRate) / 1e6
    );
  }

  function formatUsd(val) {
    if (!val || val === 0) return "$0.00";
    if (val < 0.0001) return "<$0.0001";
    if (val < 0.01) return "$" + val.toFixed(4);
    if (val < 1) return "$" + val.toFixed(3);
    return "$" + val.toFixed(2);
  }

  function formatVnd(usd, rate) {
    const vnd = Number(usd || 0) * Number(rate || 25500);
    if (vnd <= 0) return "0 ₫";
    if (vnd < 1) return "<1 ₫";
    if (vnd < 100) return Math.round(vnd) + " ₫";
    return Math.round(vnd).toLocaleString("vi-VN") + " ₫";
  }

  function formatPricePer1M(usd) {
    if (usd <= 0) return "$0";
    if (usd < 0.1) return "$" + usd.toFixed(3).replace(/0+$/, "");
    return "$" + usd.toFixed(2);
  }

  function formatContext(ctx) {
    if (!ctx) return "—";
    if (ctx >= 1000000) return (ctx / 1000000).toFixed(ctx % 1000000 === 0 ? 0 : 1) + "M";
    return Math.round(ctx / 1000) + "K";
  }

  // Pick cheapest model from a list (used for optional AI compression / memory extraction)
  function pickCheapest(models) {
    if (!models || !models.length) return null;
    return models.slice().sort((a, b) => {
      const ca = (a.inputPer1M + a.outputPer1M * 2) / 3;
      const cb = (b.inputPer1M + b.outputPer1M * 2) / 3;
      return ca - cb;
    })[0];
  }

  // Fetch live models from xAI: merge /language-models (with live prices & aliases) + /models (to never miss any active chat model)
  async function fetchLiveModels(baseUrl, apiKey) {
    const cleanBase = (baseUrl || "https://api.x.ai/v1").replace(/\/+$/, "");
    const headers = { Authorization: `Bearer ${apiKey}` };

    const [langRes, allRes] = await Promise.allSettled([
      fetch(`${cleanBase}/language-models`, { headers }),
      fetch(`${cleanBase}/models`, { headers }),
    ]);

    const byId = new Map();
    const knownAliases = new Set();
    let endpointUsed = "models";
    let lastHttpError = null;

    // Primary: /language-models (has live pricing, modalities, aliases!)
    if (langRes.status === "fulfilled") {
      if (langRes.value.ok) {
        const data = await langRes.value.json();
        const rawList = Array.isArray(data.models)
          ? data.models
          : Array.isArray(data.data)
          ? data.data
          : [];
        rawList.forEach((r) => {
          const id = r.id || r.name;
          if (!id) return;
          const m = normalizeModel(r, "api");
          byId.set(id, m);
          (m.aliases || []).forEach((a) => knownAliases.add(String(a).toLowerCase()));
        });
        if (byId.size > 0) endpointUsed = "language-models";
      } else {
        const errText = await langRes.value.text().catch(() => "");
        lastHttpError = new Error(`HTTP ${langRes.value.status}: ${errText.slice(0, 160) || langRes.value.statusText}`);
      }
    } else {
      lastHttpError = langRes.reason;
    }

    // Secondary: /models (merge any extra chat models not returned by /language-models)
    if (allRes.status === "fulfilled") {
      if (allRes.value.ok) {
        const data2 = await allRes.value.json();
        const rawList2 = Array.isArray(data2.data)
          ? data2.data
          : Array.isArray(data2.models)
          ? data2.models
          : [];
        rawList2.forEach((r) => {
          const id = r.id || r.name;
          if (!id) return;
          // Skip non-chat generation endpoints (image/video/embed/tts)
          if (/imagine|image-generation|video|embed|tts|audio-gen/i.test(id)) return;
          // Skip duplicates or aliases already covered by a primary model
          if (byId.has(id) || knownAliases.has(id.toLowerCase())) return;
          byId.set(id, normalizeModel(r, "api"));
        });
        if (byId.size > 0 && endpointUsed !== "language-models") endpointUsed = "models";
        else if (byId.size > 0) endpointUsed = "language-models+models";
      } else if (byId.size === 0) {
        const errText = await allRes.value.text().catch(() => "");
        lastHttpError = new Error(`HTTP ${allRes.value.status}: ${errText.slice(0, 160) || allRes.value.statusText}`);
      }
    } else if (byId.size === 0) {
      lastHttpError = allRes.reason || lastHttpError;
    }

    if (byId.size === 0) {
      throw lastHttpError || new Error("Không nhận được danh sách model từ xAI API");
    }

    const models = Array.from(byId.values()).sort(
      (a, b) => a.inputPer1M + a.outputPer1M * 2 - (b.inputPer1M + b.outputPer1M * 2)
    );

    return {
      models,
      hasLivePrices: models.some((m) => m.priceSource === "api"),
      endpoint: endpointUsed,
    };
  }

  function getDemoModel() {
    const m = {
      id: "demo",
      name: "Dùng thử",
      inputPer1M: 0.30,
      cachedPer1M: 0.075,
      outputPer1M: 0.50,
      context: 128000,
      desc: "Mô phỏng cục bộ để test giao diện, nén token và thống kê (không gọi API).",
      tags: ["Dùng thử"],
      priceSource: "demo",
      fromApi: false,
    };
    m.tier = getTier(m);
    return m;
  }

  return {
    getDefaultCatalog,
    getDemoModel,
    blendedPrice,
    getTier,
    getRelativeTier,
    intelligenceScore,
    speedScore,
    calculateCostUsd,
    formatUsd,
    formatVnd,
    formatPricePer1M,
    formatContext,
    pickCheapest,
    fetchLiveModels,
    normalizeModel,
  };
})();
