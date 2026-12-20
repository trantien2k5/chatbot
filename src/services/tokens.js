/* ==========================================================================
   tokens.js — TokenEngine v2
   Features:
   1. Vietnamese-aware token estimator
   2. Ultra-compact profile compiler + static prefix hash (Prompt Caching)
   3. Scored Smart Memory injection with strict token budget cap
   4. Asymmetric History Compression (keep User, shrink older Assistant replies)
   5. Code / Artifact Deduplication (keep only latest code blocks)
   6. Local RAG / Recap Memory (BM25-lite recall from older turns, 0 API cost)
   7. Block-Based Compaction (stable prefix window for Prompt Caching)
   8. Topic-Shift Detection (skip stale history on unrelated new topics)
   ========================================================================== */
window.TokenEngine = (function () {
  // Common Vietnamese + English stopwords for cleaner similarity / RAG scoring
  const STOP_WORDS = new Set([
    "la", "va", "cua", "cho", "co", "khong", "duoc", "trong", "voi", "mot", "cac",
    "nhung", "nay", "kia", "do", "day", "thi", "ma", "nhu", "de", "tu", "den", "ve",
    "o", "tai", "ra", "vao", "len", "xuong", "ban", "toi", "minh", "em", "anh", "chi",
    "no", "ho", "ta", "chung", "gi", "sao", "nao", "khi", "luc", "da", "dang", "se",
    "rat", "qua", "lam", "hay", "nhe", "nha", "a", "oi", "the", "is", "are", "and",
    "or", "to", "of", "in", "on", "for", "with", "that", "this", "it", "you", "i",
    "me", "my", "can", "could", "would", "help", "giup", "noi", "viet", "xem", "hoi",
    "biet", "muon", "nen", "phai", "neu", "vi", "boi", "con", "hon", "cach", "tao",
    "dung", "lam", "hay", "moi", "thu", "bai", "phan", "muc", "so", "tu",
  ]);

  // Follow-up phrases that ALWAYS indicate continuing the previous topic
  const FOLLOW_UP_PHRASES = [
    "tiep tuc", "noi tiep", "sua lai", "them vao", "cai nay", "cai do", "cai kia",
    "doan tren", "o tren", "luc nay", "vua roi", "y nay", "lam tiep",
    "ngan hon", "dai hon", "chi tiet hon", "don gian hon", "vi du khac", "doi lai",
    "tai sao", "giai thich them", "con cach nao", "buoc tiep", "ok", "duoc roi",
    "continue", "above", "fix that", "explain more", "rewrite",
  ];

  function normalizeVi(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokenizeKeywords(str) {
    const norm = normalizeVi(str);
    if (!norm) return [];
    return norm
      .split(" ")
      .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  }

  // Tiny deterministic hash for cache prefix tracking
  function shortHash(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  // Heuristic token estimator tuned for mixed Vietnamese + English + Code
  function estimateTokens(text) {
    if (!text) return 0;
    const s = String(text);
    const nonAscii = (s.match(/[^\x00-\x7F]/g) || []).length;
    const asciiLen = s.length - nonAscii;
    const codeBonus = (s.match(/[{}\[\]()<>:=;\/\\`]/g) || []).length * 0.25;
    const est = asciiLen / 3.8 + nonAscii / 2.1 + codeBonus;
    return Math.max(1, Math.ceil(est));
  }

  function countWords(text) {
    if (!text) return 0;
    const cleaned = String(text).replace(/```[\s\S]*?```/g, " ").trim();
    if (!cleaned) return 0;
    return cleaned.split(/\s+/).filter(Boolean).length;
  }

  // Vietnamese averages ~1.5–1.8 tokens/word; multiply by 2.1 + buffer so responses finish cleanly without cutting mid-sentence
  function wordsToMaxTokens(words) {
    const w = Math.max(100, Math.min(2000, Number(words || 500)));
    return Math.min(4096, Math.ceil(w * 2.1) + 70);
  }

  const LEGACY_CONFLICTING_EXTRA = "Trả lời tiếng Việt tự nhiên, súc tích, không mở bài dài dòng.";

  // Ultra-compact, contradiction-free system prompt compiler
  function compileCompactSystemPrompt(profile, targetWords, styleRules, includeSuggestions = true) {
    const parts = [];
    const w = Math.max(100, Math.min(2000, Number(targetWords || 500)));

    if (profile.name?.trim()) parts.push(`Người dùng: ${profile.name.trim()}.`);
    if (profile.role?.trim()) parts.push(`Lĩnh vực: ${profile.role.trim()}.`);
    if (profile.level?.trim()) parts.push(`Trình độ: ${profile.level.trim()}.`);
    if (profile.tone?.trim()) parts.push(`Giọng: ${profile.tone.trim()}.`);
    if (profile.styleNote?.trim()) parts.push(`Văn phong: ${profile.styleNote.trim()}`);

    const activeRules = Array.isArray(styleRules)
      ? styleRules.filter((r) => r && r.enabled && r.text && r.text.trim()).map((r) => r.text.trim())
      : [];

    // Avoid sending the old default "súc tích" extra when it conflicts with longer word targets or detailed style rules
    const rawExtra = (profile.extra || "").trim();
    const conflictsWithLength = rawExtra === LEGACY_CONFLICTING_EXTRA && (w >= 450 || activeRules.length > 0);
    if (rawExtra && !conflictsWithLength) {
      parts.push(rawExtra);
    }

    if (activeRules.length > 0) {
      parts.push(`Bắt buộc có: ${activeRules.join("; ")}.`);
    }

    parts.push(
      `Viết tiếng Việt khoảng ${w} từ, trọn câu, không lặp lại ý/từ đã nói, không tự ghi chú số từ (như "(500 từ)").`
    );

    if (includeSuggestions) {
      parts.push(
        `Cuối bài thêm đúng 1 dòng: <<GOI_Y: gợi ý 1 | gợi ý 2 | gợi ý 3>> (3 hướng tiếp theo cụ thể bám sát nội dung vừa viết, mỗi gợi ý 3–7 từ).`
      );
    }

    return parts.join(" ").trim();
  }

  function estimateNaiveProfileTokens(profile) {
    const base =
      `Bạn là một trợ lý trí tuệ nhân tạo hữu ích, lịch sự và tận tâm. Hãy luôn trò chuyện bằng tiếng Việt tự nhiên, dễ hiểu, giải thích chi tiết và cá nhân hóa trải nghiệm cho người dùng.` +
      (profile.name ? ` Tên của người dùng là ${profile.name}, hãy xưng hô thân thiện với họ trong cuộc trò chuyện.` : "") +
      (profile.role ? ` Người dùng đang làm việc hoặc quan tâm đến lĩnh vực ${profile.role}, hãy luôn cân nhắc bối cảnh này khi đưa ra câu trả lời.` : "") +
      (profile.level ? ` Trình độ hiện tại của người dùng là ${profile.level}, hãy điều chỉnh mức độ giải thích cho phù hợp.` : "") +
      (profile.extra ? ` Lưu ý bổ sung rất quan trọng từ người dùng: ${profile.extra}` : "");
    return estimateTokens(base);
  }

  // -------------------------------------------------------------------------
  // 1) Scored Smart Memory Matching with strict Token Budget Cap
  // -------------------------------------------------------------------------
  function selectRelevantFacts(facts, userQuery, tokenBudget = 90) {
    if (!Array.isArray(facts) || !facts.length) {
      return { matched: [], skipped: [], budgetUsed: 0, budgetCap: tokenBudget };
    }

    const normQuery = " " + normalizeVi(userQuery) + " ";
    const pinned = [];
    const scoredCandidates = [];
    const skipped = [];

    facts.forEach((fact) => {
      if (fact.pinned) {
        pinned.push({ fact, reason: "ghim", score: 999 });
        return;
      }
      const kws = Array.isArray(fact.keywords)
        ? fact.keywords
        : String(fact.keywords || "")
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean);

      let score = 0;
      const hits = [];
      kws.forEach((kw) => {
        const nkw = normalizeVi(kw);
        if (!nkw) return;
        if (normQuery.includes(` ${nkw} `)) {
          score += 3;
          hits.push(kw);
        } else if (nkw.length >= 3 && normQuery.includes(nkw)) {
          score += 1.5;
          hits.push(kw);
        }
      });

      if (score > 0) {
        scoredCandidates.push({ fact, reason: `khớp "${hits[0]}"`, score });
      } else {
        skipped.push(fact);
      }
    });

    // Sort dynamic matches by relevance score descending and enforce token budget
    scoredCandidates.sort((a, b) => b.score - a.score);
    const dynamicKept = [];
    let budgetUsed = 0;
    const cap = Math.max(20, Number(tokenBudget || 90));

    scoredCandidates.forEach((item) => {
      const tok = estimateTokens(item.fact.text) + 3;
      if (budgetUsed + tok <= cap || dynamicKept.length === 0) {
        dynamicKept.push(item);
        budgetUsed += tok;
      } else {
        skipped.push(item.fact);
      }
    });

    return {
      matched: [...pinned, ...dynamicKept],
      skipped,
      budgetUsed,
      budgetCap: cap,
    };
  }

  // -------------------------------------------------------------------------
  // 2) Code / Artifact Deduplication (keep latest code blocks only)
  // -------------------------------------------------------------------------
  function deduplicateCodeBlocks(messages) {
    let dedupedCount = 0;
    let savedChars = 0;
    const seenLangs = new Set();

    // Walk backwards so the LATEST code block of each language/snippet stays intact
    const cloned = messages.map((m) => Object.assign({}, m));
    for (let i = cloned.length - 1; i >= 0; i--) {
      const text = cloned[i].content || "";
      if (!text.includes("```")) continue;

      const isNewestWindow = i >= cloned.length - 2;
      cloned[i].content = text.replace(/```(\w*)\n([\s\S]*?)```/g, (full, lang, code) => {
        const key = (lang || "code").toLowerCase();
        if (isNewestWindow) {
          seenLangs.add(key);
          return full;
        }
        if (code.length >= 120 && (seenLangs.has(key) || i < cloned.length - 3)) {
          dedupedCount++;
          savedChars += full.length - 32;
          return `[code ${key} cũ đã lược bỏ]`;
        }
        seenLangs.add(key);
        return full;
      });
    }

    return { messages: cloned, dedupedCount, savedTokens: Math.max(0, Math.round(savedChars / 3.8)) };
  }

  // -------------------------------------------------------------------------
  // 3) Asymmetric History Compression (keep User, aggressively shrink AI)
  // -------------------------------------------------------------------------
  function compressAssistantReply(content, maxChars = 150) {
    if (!content) return "";
    let s = String(content)
      .replace(/```[\s\S]*?```/g, "[code]")
      .replace(/^\|.*\|$/gm, "") // strip markdown tables
      .replace(/[#*_>`]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (s.length <= maxChars) return s;

    // Try to keep first 1-2 complete sentences within limit
    const sentences = s.match(/[^.!?]+[.!?]?/g) || [s];
    let acc = "";
    for (const sent of sentences) {
      if ((acc + sent).length > maxChars && acc.length > 40) break;
      acc += sent;
    }
    acc = acc.trim();
    return acc.length < s.length ? acc.slice(0, maxChars - 3).trim() + "..." : acc;
  }

  function applyAsymmetricCompression(recentMessages, keepVerbatimCount = 2) {
    let savedTokens = 0;
    const total = recentMessages.length;
    const out = recentMessages.map((m, idx) => {
      const fromEnd = total - idx;
      if (fromEnd <= keepVerbatimCount) return m; // last 1-2 turns verbatim
      if (m.role !== "assistant") return m; // ALWAYS keep user turns nearly intact

      const beforeTok = estimateTokens(m.content);
      if (beforeTok <= 55) return m; // already short

      const compressed = compressAssistantReply(m.content, 160);
      const afterTok = estimateTokens(compressed);
      if (beforeTok > afterTok + 10) {
        savedTokens += beforeTok - afterTok;
        return Object.assign({}, m, { content: compressed, compressed: true });
      }
      return m;
    });
    return { messages: out, savedTokens };
  }

  // -------------------------------------------------------------------------
  // 4) Local RAG / Recap Memory over older turns (0 API cost)
  // -------------------------------------------------------------------------
  function retrieveRelevantOldTurns(olderMessages, userQuery, maxHits = 2) {
    if (!olderMessages.length || !userQuery) return [];
    const qTerms = tokenizeKeywords(userQuery);
    if (!qTerms.length) return [];

    // Compute simple IDF weight across older messages
    const docFreq = {};
    const docTerms = olderMessages.map((m) => {
      const terms = new Set(tokenizeKeywords(m.content));
      terms.forEach((t) => {
        docFreq[t] = (docFreq[t] || 0) + 1;
      });
      return terms;
    });

    const N = olderMessages.length;
    const scored = [];
    olderMessages.forEach((m, idx) => {
      let score = 0;
      const dSet = docTerms[idx];
      let matchedWord = "";
      qTerms.forEach((t) => {
        if (dSet.has(t)) {
          const idf = Math.log(1 + (N - (docFreq[t] || 0) + 0.5) / ((docFreq[t] || 0) + 0.5));
          score += Math.max(0.6, idf);
          if (!matchedWord) matchedWord = t;
        }
      });
      // Slight preference for user turns (denser intent) & realistic threshold for 4+ older turns
      if (m.role === "user") score *= 1.15;
      if (score >= 1.0 && matchedWord) {
        scored.push({ msg: m, idx, score, keyword: matchedWord });
      }
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, maxHits).map((h) => ({
      role: h.msg.role,
      snippet: compressAssistantReply(h.msg.content, 140),
      keyword: h.keyword,
      score: Number(h.score.toFixed(2)),
    }));
  }

  // -------------------------------------------------------------------------
  // 5) Topic-Shift Detection (avoid sending stale history on unrelated query)
  // -------------------------------------------------------------------------
  function detectTopicShift(recentMessages, userQuery) {
    if (!recentMessages.length || !userQuery) return { shifted: false, overlap: 1 };
    const normQ = normalizeVi(userQuery);
    const qWords = normQ.split(" ").filter(Boolean);

    // Very short prompts or explicit follow-ups never trigger topic shift
    if (qWords.length <= 4) return { shifted: false, overlap: 1, reason: "câu ngắn" };
    const paddedQ = " " + normQ + " ";
    if (FOLLOW_UP_PHRASES.some((p) => paddedQ.includes(" " + p + " "))) {
      return { shifted: false, overlap: 1, reason: "nối tiếp ngữ cảnh" };
    }

    const qTerms = tokenizeKeywords(userQuery);
    if (qTerms.length < 2) return { shifted: false, overlap: 1 };

    const recentText = recentMessages
      .slice(-4)
      .map((m) => m.content)
      .join(" ");
    const rSet = new Set(tokenizeKeywords(recentText));
    if (rSet.size < 4) return { shifted: false, overlap: 1 };

    let hits = 0;
    qTerms.forEach((t) => {
      if (rSet.has(t)) hits++;
    });
    const overlap = hits / qTerms.length;
    const isShifted =
      (overlap === 0 && qTerms.length >= 3) ||
      (hits <= 1 && overlap <= 0.15 && qTerms.length >= 5);
    return {
      shifted: isShifted,
      overlap: Number(overlap.toFixed(2)),
      reason: isShifted ? `chủ đề mới (trùng ${Math.round(overlap * 100)}%)` : `trùng ${Math.round(overlap * 100)}%`,
    };
  }

  // -------------------------------------------------------------------------
  // 6) Block-Based Compaction (keeps prefix stable for Prompt Caching)
  // -------------------------------------------------------------------------
  function computeBlockWindow(allHistory, keepMin, blockSize = 6) {
    if (allHistory.length <= keepMin) {
      return { olderMessages: [], recentMessages: allHistory, blockIndex: 0, cacheFriendly: true };
    }
    const overflow = allHistory.length - keepMin;
    const bSize = Math.max(2, Number(blockSize || 6));
    // Snap cut point to multiples of blockSize so the prefix ONLY shifts once per block!
    const cutPoint = Math.floor(overflow / bSize) * bSize;
    if (cutPoint <= 0) {
      return {
        olderMessages: [],
        recentMessages: allHistory,
        blockIndex: 0,
        nextCompactIn: bSize - overflow,
        cacheFriendly: true,
      };
    }
    return {
      olderMessages: allHistory.slice(0, cutPoint),
      recentMessages: allHistory.slice(cutPoint),
      blockIndex: Math.floor(cutPoint / bSize),
      nextCompactIn: bSize - (overflow - cutPoint),
      cacheFriendly: true,
    };
  }

  // Structured local state compressor (0 API cost!)
  function compressMessagesLocally(olderMessages, existingSummary) {
    const userPoints = [];
    const keyFacts = [];

    if (existingSummary && existingSummary.trim()) {
      keyFacts.push(existingSummary.trim().slice(0, 260));
    }

    olderMessages.slice(-12).forEach((m) => {
      const clean = String(m.content || "")
        .replace(/```[\s\S]*?```/g, "[code]")
        .replace(/\s+/g, " ")
        .trim();
      if (!clean) return;
      if (m.role === "user") {
        userPoints.push(clean.length > 72 ? clean.slice(0, 69) + "..." : clean);
      } else {
        const shortA = compressAssistantReply(clean, 82);
        if (shortA.length > 18) keyFacts.push(`→ ${shortA}`);
      }
    });

    const parts = [];
    if (userPoints.length) parts.push("Đã hỏi: " + userPoints.slice(-5).join("; "));
    if (keyFacts.length) parts.push("Đã chốt: " + keyFacts.slice(-4).join(" | "));
    let joined = parts.join("\n");
    if (joined.length > 560) joined = joined.slice(0, 557) + "...";
    return joined;
  }

  // -------------------------------------------------------------------------
  // Main Payload Builder (v2)
  // -------------------------------------------------------------------------
  function buildSmartPayload({ settings, profile, facts, styleRules, chat, userText }) {
    const allHistory = Array.isArray(chat?.messages)
      ? chat.messages.filter((m) => (m.role === "user" || m.role === "assistant") && !m.error && !m.streaming && m.content)
      : [];

    const personalizationOn = Boolean(settings.enablePersonalization);
    const keepMin = Math.max(2, Number(settings.recentTurns || 8));
    const blockSize = Math.max(2, Number(settings.blockCacheSize || 6));

    // Static core system prompt (placed FIRST for xAI automatic prompt caching!)
    const includeSuggestions = settings.showFollowUps !== false;
    const staticSystem = personalizationOn
      ? compileCompactSystemPrompt(profile, settings.targetWords, styleRules, includeSuggestions)
      : `Viết tiếng Việt khoảng ${Math.max(100, Number(settings.targetWords || 500))} từ, trọn câu, không lặp ý, không tự ghi số từ.` +
        (includeSuggestions
          ? ` Cuối bài thêm đúng 1 dòng: <<GOI_Y: gợi ý 1 | gợi ý 2 | gợi ý 3>> (3 hướng tiếp theo cụ thể 3–7 từ bám sát nội dung vừa viết).`
          : "");

    // 1. Scored Smart Memory matching with token budget
    const memMatch = personalizationOn
      ? selectRelevantFacts(facts, userText, settings.memoryTokenBudget || 90)
      : { matched: [], skipped: facts || [], budgetUsed: 0, budgetCap: 90 };

    const pinnedFacts = memMatch.matched.filter((x) => x.fact.pinned);
    const dynamicFacts = memMatch.matched.filter((x) => !x.fact.pinned);

    // 2. Topic-Shift Detection
    const topicCheck =
      personalizationOn && settings.topicShiftDetect !== false
        ? detectTopicShift(allHistory.slice(-4), userText)
        : { shifted: false, overlap: 1 };

    // 3. Block-based Window (cache-friendly!) vs full skip on topic shift
    let olderMessages = [];
    let recentMessages = allHistory;
    let blockInfo = { blockIndex: 0, nextCompactIn: blockSize, cacheFriendly: true };

    if (topicCheck.shifted) {
      olderMessages = [];
      recentMessages = [];
    } else if (personalizationOn) {
      const win = settings.cacheOptimize
        ? computeBlockWindow(allHistory, keepMin, blockSize)
        : {
            olderMessages: allHistory.length > keepMin ? allHistory.slice(0, allHistory.length - keepMin) : [],
            recentMessages: allHistory.length > keepMin ? allHistory.slice(allHistory.length - keepMin) : allHistory,
            blockIndex: 0,
            nextCompactIn: 0,
            cacheFriendly: false,
          };
      olderMessages = win.olderMessages;
      recentMessages = win.recentMessages;
      blockInfo = win;
    }

    // 4. Local RAG / Recap Memory from older turns
    let ragHits = [];
    if (personalizationOn && settings.ragRecall !== false && !topicCheck.shifted && olderMessages.length > 0) {
      ragHits = retrieveRelevantOldTurns(olderMessages, userText, 2);
    }

    // 5. Rolling structured summary for older turns
    let summaryText = "";
    if (personalizationOn && !topicCheck.shifted && olderMessages.length > 0) {
      if (chat?.summary && chat.summary.trim()) {
        summaryText = chat.summary.trim();
      } else if (settings.autoCompress) {
        summaryText = compressMessagesLocally(olderMessages, "");
      }
    }

    // 6. Code deduplication
    let dedupResult = { messages: recentMessages, dedupedCount: 0, savedTokens: 0 };
    if (personalizationOn && settings.codeDedup !== false && recentMessages.length > 1) {
      dedupResult = deduplicateCodeBlocks(recentMessages);
    }

    // 7. Asymmetric compression (keep User, shrink older Assistant replies)
    let asymResult = { messages: dedupResult.messages, savedTokens: 0 };
    if (personalizationOn && settings.asymmetricCompress !== false && dedupResult.messages.length > 2) {
      asymResult = applyAsymmetricCompression(dedupResult.messages, 2);
    }

    const finalRecent = asymResult.messages;

    // Build cache-friendly system blocks
    let staticBlock = staticSystem;
    if (pinnedFacts.length > 0) {
      staticBlock += "\nGhi nhớ: " + pinnedFacts.map((x) => x.fact.text).join("; ");
    }

    // Continuity anchor: extract the ending snippet of the last assistant reply when older history exists
    // so the AI always picks up smoothly from where it left off without repeating earlier text
    let lastAnchor = "";
    if (personalizationOn && !topicCheck.shifted && allHistory.length >= 2) {
      const lastA = allHistory.slice().reverse().find((m) => m.role === "assistant");
      if (lastA && lastA.content && lastA.content.length > 200) {
        const tail = lastA.content.replace(/\s+/g, " ").trim().slice(-140);
        lastAnchor = `Điểm dừng gần nhất: "...${tail}" — tiếp nối tự nhiên, không viết lại đoạn đã có.`;
      }
    }

    const dynamicParts = [];
    if (dynamicFacts.length > 0) {
      dynamicParts.push("Liên quan: " + dynamicFacts.map((x) => x.fact.text).join("; "));
    }
    if (summaryText) {
      dynamicParts.push("Ngữ cảnh trước:\n" + summaryText);
    }
    if (ragHits.length > 0) {
      dynamicParts.push(
        "Ý cũ khớp:\n" +
          ragHits.map((h) => `${h.role === "user" ? "U" : "A"}: ${h.snippet}`).join("\n")
      );
    }
    if (lastAnchor && finalRecent.length === 0) {
      dynamicParts.push(lastAnchor);
    }

    const apiMessages = [];
    if (settings.cacheOptimize && dynamicParts.length > 0) {
      apiMessages.push({ role: "system", content: staticBlock });
      apiMessages.push({ role: "system", content: dynamicParts.join("\n") });
    } else {
      const combined = [staticBlock, ...dynamicParts].filter(Boolean).join("\n");
      apiMessages.push({ role: "system", content: combined });
    }

    finalRecent.forEach((m) => {
      apiMessages.push({ role: m.role, content: m.content });
    });

    if (userText && userText.trim()) {
      apiMessages.push({ role: "user", content: userText.trim() });
    }

    // Calculate token breakdown
    const sysStaticTok = estimateTokens(staticBlock);
    const dynamicMemTok = dynamicFacts.length
      ? estimateTokens(dynamicFacts.map((x) => x.fact.text).join("; "))
      : 0;
    const summaryTok = summaryText ? estimateTokens(summaryText) : 0;
    const ragTok = ragHits.length
      ? estimateTokens(ragHits.map((h) => h.snippet).join("\n"))
      : 0;
    const recentTok = finalRecent.reduce((acc, m) => acc + estimateTokens(m.content) + 4, 0);
    const currentTok = userText ? estimateTokens(userText) + 4 : 0;
    const smartTotalTok = sysStaticTok + dynamicMemTok + summaryTok + ragTok + recentTok + currentTok;

    // Naive baseline: verbose system + ALL memory facts + ALL chat history verbatim
    const naiveSysTok = estimateNaiveProfileTokens(profile);
    const allFactsTok = (facts || []).reduce((acc, f) => acc + estimateTokens(f.text) + 3, 0);
    const allHistoryTok = allHistory.reduce((acc, m) => acc + estimateTokens(m.content) + 4, 0);
    const naiveTotalTok = naiveSysTok + allFactsTok + allHistoryTok + currentTok;

    const savedTok = Math.max(0, naiveTotalTok - smartTotalTok);
    const savedPct = naiveTotalTok > 0 ? Math.round((savedTok / naiveTotalTok) * 100) : 0;

    return {
      apiMessages,
      staticSystem,
      staticBlock,
      matchedFacts: memMatch.matched,
      skippedFacts: memMatch.skipped,
      olderCount: olderMessages.length,
      recentCount: finalRecent.length,
      summaryText,
      v2Meta: {
        prefixHash: shortHash(staticBlock),
        topicShifted: topicCheck.shifted,
        topicReason: topicCheck.reason || "",
        ragHits,
        dedupedCodeCount: dedupResult.dedupedCount,
        dedupSavedTokens: dedupResult.savedTokens,
        asymmetricSavedTokens: asymResult.savedTokens,
        blockIndex: blockInfo.blockIndex,
        nextCompactIn: blockInfo.nextCompactIn || 0,
        cacheFriendly: Boolean(blockInfo.cacheFriendly),
        memoryBudgetUsed: memMatch.budgetUsed,
        memoryBudgetCap: memMatch.budgetCap,
      },
      breakdown: {
        systemTokens: sysStaticTok,
        memoryTokens: dynamicMemTok,
        summaryTokens: summaryTok,
        ragTokens: ragTok,
        recentTokens: recentTok,
        currentTokens: currentTok,
        smartTotalTokens: smartTotalTok,
        naiveTotalTokens: naiveTotalTok,
        savedTokens: savedTok,
        savedPercent: savedPct,
      },
    };
  }

  return {
    normalizeVi,
    tokenizeKeywords,
    estimateTokens,
    countWords,
    wordsToMaxTokens,
    shortHash,
    compileCompactSystemPrompt,
    estimateNaiveProfileTokens,
    selectRelevantFacts,
    deduplicateCodeBlocks,
    compressAssistantReply,
    applyAsymmetricCompression,
    retrieveRelevantOldTurns,
    detectTopicShift,
    computeBlockWindow,
    compressMessagesLocally,
    buildSmartPayload,
  };
})();
