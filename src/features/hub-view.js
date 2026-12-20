/* ==========================================================================
   src/features/hub-view.js — Hub Summaries, Personalization, Memory & Settings
   ========================================================================== */
window.HubView = (function () {
  const UI = window.AppUI;
  const Store = window.AppStorage;
  const Models = window.GrokModels;
  const Tokens = window.TokenEngine;
  const API = window.GrokAPI;
  const MD = window.SimpleMarkdown;
  const $ = UI.$;

  function applyThemeAndAccent(settings) {
    document.documentElement.setAttribute("data-theme", settings.theme || "auto");
    document.documentElement.setAttribute("data-accent", settings.accent || "teal");
    document.querySelectorAll("#themeSegmented button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themeOpt === settings.theme);
    });
    document.querySelectorAll("#accentSwatches .swatch").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.accentOpt === settings.accent);
    });
  }

  function setApiStatus(state, text) {
    const dot = $("apiStatusDot");
    dot.classList.remove("ok", "err");
    if (state === "ok") dot.classList.add("ok");
    if (state === "err") dot.classList.add("err");
    $("apiStatusText").textContent = text;
  }

  function updateSummaries(ctx) {
    const { settings, profile, facts, usageLogs, modelsList } = ctx.state;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const monthLogs = usageLogs.filter((l) => l.ts >= monthStart);
    const totalUsd = monthLogs.reduce((s, l) => s + (l.costUsd || 0), 0);
    const totalSaved = monthLogs.reduce((s, l) => s + (l.savedTokens || 0), 0);

    $("sidebarMonthCost").textContent = Models.formatVnd(totalUsd, settings.exchangeRate);
    $("sidebarSavedLabel").textContent = `Tiết kiệm: ${totalSaved.toLocaleString("vi-VN")} tok`;

    $("hubApiSummary").textContent = ctx.hasApiKey()
      ? modelsList.length
        ? `Đã kết nối · ${modelsList.length} model thật`
        : "Đã lưu key · Chưa tải model"
      : "Chưa nhập key · Dùng thử";

    $("hubStatsSummary").textContent = `${Models.formatVnd(totalUsd, settings.exchangeRate)} tháng này · ${monthLogs.length} lượt`;

    const words = Math.max(100, Number(settings.targetWords || 500));
    const activeStyleCount = (ctx.state.styleRules || []).filter((r) => r.enabled).length;
    $("hubPersSummary").textContent = settings.enablePersonalization
      ? `Đang bật · ${words} từ${activeStyleCount ? ` · ${activeStyleCount} yếu tố` : ""}`
      : `Tắt cá nhân hóa · ${words} từ`;

    const activeTechs = [];
    if (settings.asymmetricCompress !== false) activeTechs.push("Bất đối xứng");
    if (settings.ragRecall !== false) activeTechs.push("RAG");
    if (settings.cacheOptimize !== false) activeTechs.push("Block Cache");
    if (settings.topicShiftDetect !== false) activeTechs.push("Chủ đề");
    $("hubContextSummary").textContent = activeTechs.length ? activeTechs.join(" · ") : "Chế độ cơ bản";

    const themeNames = { auto: "Tự động", light: "Sáng", dark: "Tối" };
    const accentNames = { teal: "Xanh ngọc", blue: "Xanh dương", purple: "Tím", orange: "Cam" };
    $("hubThemeSummary").textContent = `${themeNames[settings.theme] || "Tự động"} · ${accentNames[settings.accent] || "Xanh ngọc"}`;
    $("hubAdvSummary").textContent = `${settings.streaming ? "Streaming" : "Không stream"} · Nhiệt độ ${settings.temperature}`;

    $("subStyleSummary").textContent = activeStyleCount
      ? `Đang bật ${activeStyleCount} yếu tố bắt buộc`
      : "Tắt · Bấm để chọn nhanh";
    $("styleCountBadge").textContent = activeStyleCount;
    $("subProfileSummary").textContent = `${profile.name?.trim() || "Chưa đặt tên"} · ${profile.tone || "thân thiện"}`;
    $("subFactsSummary").textContent = `${facts.length} ghi nhớ · trần ${settings.memoryTokenBudget || 90} tok`;
    $("memoryCountBadge").textContent = facts.length;
    const compact = Tokens.compileCompactSystemPrompt(
      profile,
      settings.targetWords,
      ctx.state.styleRules,
      settings.showFollowUps !== false
    );
    $("subPromptSummary").textContent = `~${Tokens.estimateTokens(compact)} tok cố định`;

    const verEl = $("appVersionBadge");
    if (verEl) verEl.textContent = `${window.APP_NAME || "Grok Chat"} v${window.APP_VERSION || "1.0.0"}`;
  }

  function syncSettingsForm(ctx) {
    const s = ctx.state.settings;
    $("apiKeyInput").value = s.apiKey || "";
    $("baseUrlInput").value = s.baseUrl || "https://api.x.ai/v1";
    $("exchangeRateInput").value = s.exchangeRate || 25500;
    $("streamingToggle").checked = Boolean(s.streaming);
    $("followUpsToggle").checked = s.showFollowUps !== false;
    $("demoModeToggle").checked = Boolean(s.demoMode);
    $("tempSlider").value = s.temperature ?? 0.7;
    $("tempValue").textContent = s.temperature ?? 0.7;
    applyThemeAndAccent(s);
    setApiStatus(
      ctx.hasApiKey() ? (ctx.state.modelsList.length ? "ok" : "") : "",
      ctx.hasApiKey()
        ? ctx.state.modelsList.length
          ? `Đã tải ${ctx.state.modelsList.length} model thật từ xAI API.`
          : "Đã lưu key · bấm Lưu & Tải model để lấy danh sách thật."
        : "Chưa nhập API key — chưa tải model nào."
    );
  }

  function syncMemoryForm(ctx) {
    const { settings: s, profile } = ctx.state;
    $("enablePersonalizationToggle").checked = Boolean(s.enablePersonalization);
    $("autoCompressToggle").checked = Boolean(s.autoCompress);
    $("cacheOptimizeToggle").checked = Boolean(s.cacheOptimize);
    $("asymmetricCompressToggle").checked = s.asymmetricCompress !== false;
    $("ragRecallToggle").checked = s.ragRecall !== false;
    $("topicShiftToggle").checked = s.topicShiftDetect !== false;
    $("codeDedupToggle").checked = s.codeDedup !== false;

    const w = Math.max(100, Number(s.targetWords || 500));
    $("recentTurnsSlider").value = s.recentTurns;
    $("recentTurnsValue").textContent = `${s.recentTurns} tin`;
    $("blockCacheSlider").value = s.blockCacheSize || 6;
    $("blockCacheValue").textContent = `${s.blockCacheSize || 6} tin`;
    $("memoryBudgetSlider").value = s.memoryTokenBudget || 90;
    $("memoryBudgetValue").textContent = `${s.memoryTokenBudget || 90} tok`;
    $("targetWordsSlider").value = w;
    $("targetWordsValue").textContent = `${w} từ`;
    $("autoMaxTokHint").textContent = `Tự cấp tối đa ${Tokens.wordsToMaxTokens(w)} token để kết thúc trọn câu, không bị cắt ngang.`;

    document.querySelectorAll("#wordPresetSelector .mode-card").forEach((c) => {
      c.classList.toggle("active", Number(c.dataset.words) === w);
    });

    $("profileName").value = profile.name || "";
    $("profileRole").value = profile.role || "";
    $("profileLevel").value = profile.level || "";
    $("profileTone").value = profile.tone || "thân thiện, rõ ràng";
    $("profileExtra").value = profile.extra || "";
    if ($("styleNoteInput")) $("styleNoteInput").value = profile.styleNote || "";
    updatePromptPreview(ctx);
  }

  function updatePromptPreview(ctx) {
    const { profile, settings, styleRules } = ctx.state;
    const compact = Tokens.compileCompactSystemPrompt(
      profile,
      settings.targetWords,
      styleRules,
      settings.showFollowUps !== false
    );
    const compactTok = Tokens.estimateTokens(compact);
    const naiveTok = Tokens.estimateNaiveProfileTokens(profile);
    const diff = Math.max(0, naiveTok - compactTok);
    const pct = naiveTok > 0 ? Math.round((diff / naiveTok) * 100) : 0;

    $("systemPromptPreview").textContent = compact;
    $("systemPromptTokBadge").textContent = `~${compactTok} tok`;
    $("prefixHashDisplay").textContent = Tokens.shortHash(compact);
    $("systemPromptCompare").textContent =
      diff > 0 ? `Tiết kiệm ~${diff} tok (${pct}%) so với hồ sơ dài (~${naiveTok} tok).` : "Đang ở mức siêu gọn.";
  }

  function renderFactsList(ctx) {
    const container = $("factsListContainer");
    const facts = ctx.state.facts;
    $("memoryCountBadge").textContent = facts.length;
    if (!facts.length) {
      container.innerHTML = `<div class="empty-hint">Chưa có ghi nhớ nào.</div>`;
      return;
    }
    container.innerHTML = facts
      .map((f) => {
        const kwHtml = (f.keywords || []).map((k) => `<span class="fact-kw">${MD.escapeHtml(k)}</span>`).join("");
        const pinTag = f.pinned ? `<span class="fact-kw pin">📌 Ghim</span>` : "";
        return `<div class="fact-card">
          <div class="fact-body">
            <div class="fact-text">${MD.escapeHtml(f.text)}</div>
            <div class="fact-meta">${pinTag}${kwHtml || (!f.pinned ? "<span>Chưa có từ khóa</span>" : "")}</div>
          </div>
          <div class="fact-actions">
            <button class="icon-btn" style="width:32px;height:32px;" data-pin-fact="${f.id}" title="Ghim/bỏ ghim">${UI.ICONS.pin}</button>
            <button class="icon-btn" style="width:32px;height:32px;" data-del-fact="${f.id}" title="Xóa">${UI.ICONS.trash}</button>
          </div>
        </div>`;
      })
      .join("");

    container.querySelectorAll("[data-pin-fact]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = ctx.state.facts.find((x) => x.id === btn.dataset.pinFact);
        if (!f) return;
        f.pinned = !f.pinned;
        Store.saveFacts(ctx.state.facts);
        renderFactsList(ctx);
        ctx.updateTokenEstimate();
        UI.showToast(f.pinned ? "Đã ghim ghi nhớ" : "Chuyển về nạp theo từ khóa");
      });
    });

    container.querySelectorAll("[data-del-fact]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ctx.state.facts = ctx.state.facts.filter((x) => x.id !== btn.dataset.delFact);
        Store.saveFacts(ctx.state.facts);
        renderFactsList(ctx);
        updateSummaries(ctx);
        ctx.updateTokenEstimate();
      });
    });
  }

  function updateSummaryTab(ctx) {
    const chat = ctx.getActiveChat();
    const keepCount = Math.max(2, Number(ctx.state.settings.recentTurns || 8));
    const olderCount = chat ? Math.max(0, chat.messages.length - keepCount) : 0;
    $("summaryStatusText").textContent = olderCount
      ? `Có ${olderCount} tin cũ vượt cửa sổ giữ nguyên.`
      : "Đoạn chat hiện tại còn ngắn, chưa cần nén.";
    $("chatSummaryTextarea").value = chat?.summary || "";
  }

  function logUtilityUsage(ctx, model, usage, label) {
    if (!usage) return;
    const promptTokens = usage.prompt_tokens || 0;
    const outputTokens = usage.completion_tokens || 0;
    const cachedTokens = usage.prompt_tokens_details?.cached_tokens || 0;
    const costUsd = Models.calculateCostUsd(model, { promptTokens, cachedTokens, outputTokens });
    ctx.state.usageLogs.push({
      id: UI.uid("log"),
      ts: Date.now(),
      modelId: model.id,
      modelName: model.name,
      tierKey: model.tier.key,
      promptTokens,
      outputTokens,
      cachedTokens,
      reasoningTokens: 0,
      savedTokens: 0,
      costUsd,
      savedUsd: 0,
      demo: false,
      chatTitle: `[${label}]`,
    });
    Store.saveUsage(ctx.state.usageLogs);
    updateSummaries(ctx);
  }

  function compressLocally(ctx) {
    const chat = ctx.getActiveChat();
    if (!chat || !chat.messages.length) {
      UI.showToast("Chưa có tin nhắn để nén");
      return;
    }
    const keepCount = Math.max(2, Number(ctx.state.settings.recentTurns || 8));
    const older =
      chat.messages.length > keepCount
        ? chat.messages.slice(0, chat.messages.length - keepCount)
        : chat.messages.slice(0, Math.max(1, chat.messages.length - 2));
    chat.summary = Tokens.compressMessagesLocally(older, chat.summary);
    Store.saveChats(ctx.state.chats);
    updateSummaryTab(ctx);
    ctx.updateTokenEstimate();
    UI.showToast("Đã nén trạng thái cục bộ (0 ₫)!");
  }

  async function compressWithAI(ctx) {
    const chat = ctx.getActiveChat();
    if (!chat || chat.messages.length < 3) return UI.showToast("Cần ít nhất 3 tin nhắn");
    if (!ctx.hasApiKey() || !ctx.state.modelsList.length) return compressLocally(ctx);

    const cheapest = Models.pickCheapest(ctx.state.modelsList) || ctx.getActiveModel();
    const textDump = chat.messages.slice(0, -2).map((m) => `${m.role === "user" ? "U" : "A"}: ${m.content}`).join("\n").slice(-3000);
    try {
      UI.showToast(`Nén lịch sử (${cheapest.name})...`);
      const { text, usage } = await API.callUtility({
        settings: ctx.state.settings,
        model: cheapest,
        systemPrompt: "Tóm tắt trạng thái cuộc trò chuyện dạng gạch đầu dòng siêu gọn (Mục tiêu / Đã chốt / Đang làm) bằng tiếng Việt, tối đa 70 từ.",
        userContent: textDump,
        maxTokens: 160,
      });
      logUtilityUsage(ctx, cheapest, usage, "Nén lịch sử");
      if (text) {
        chat.summary = text;
        Store.saveChats(ctx.state.chats);
        updateSummaryTab(ctx);
        ctx.updateTokenEstimate();
        UI.showToast("Đã nén trạng thái bằng AI rẻ nhất!");
      }
    } catch {
      UI.showToast("Nén AI lỗi — đã chuyển sang nén nhanh 0 ₫");
      compressLocally(ctx);
    }
  }

  async function autoExtractFact(ctx) {
    const chat = ctx.getActiveChat();
    if (!chat || chat.messages.length < 2) return UI.showToast("Hãy chat ít nhất 1 lượt trước");
    if (!ctx.hasApiKey() || !ctx.state.modelsList.length) {
      const lastUser = chat.messages.slice().reverse().find((m) => m.role === "user");
      if (!lastUser) return;
      $("factTextInput").value = lastUser.content.slice(0, 100);
      $("factKeywordsInput").value = Tokens.tokenizeKeywords(lastUser.content).slice(0, 4).join(", ");
      UI.showToast(ctx.hasApiKey() ? "Hãy tải model trước — tạm gợi ý cục bộ" : "Đã gợi ý từ tin nhắn gần nhất (Dùng thử)");
      return;
    }

    const cheapest = Models.pickCheapest(ctx.state.modelsList) || ctx.getActiveModel();
    const recentText = chat.messages.slice(-6).map((m) => `${m.role}: ${m.content.slice(0, 240)}`).join("\n");
    try {
      UI.showToast(`Rút trích ghi nhớ (${cheapest.name})...`);
      const { text, usage } = await API.callUtility({
        settings: ctx.state.settings,
        model: cheapest,
        systemPrompt: 'Rút ra 1 ý cần nhớ ngắn nhất của người dùng. Trả về đúng JSON: {"text":"nội dung","keywords":["kw1","kw2"]}',
        userContent: recentText,
        maxTokens: 120,
      });
      logUtilityUsage(ctx, cheapest, usage, "Rút trích ghi nhớ");
      const match = text.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (parsed.text) {
          $("factTextInput").value = parsed.text;
          $("factKeywordsInput").value = (parsed.keywords || []).join(", ");
          UI.showToast("Đã điền gợi ý — kiểm tra và bấm Thêm!");
          return;
        }
      }
      UI.showToast("Không tìm thấy ý mới đáng nhớ");
    } catch {
      UI.showToast("Không rút trích được lúc này");
    }
  }

  let editingRuleId = null;

  function renderStyleRules(ctx) {
    const listEl = $("styleRulesList");
    const rules = ctx.state.styleRules || [];
    const activeTexts = rules.filter((r) => r.enabled && r.text?.trim()).map((r) => r.text.trim());
    const tokEst = activeTexts.length
      ? Tokens.estimateTokens("Bắt buộc có: " + activeTexts.join("; ") + ".")
      : 0;
    if ($("styleRuleTokBadge")) $("styleRuleTokBadge").textContent = `~${tokEst} tok`;
    if ($("styleNoteInput")) $("styleNoteInput").value = ctx.state.profile.styleNote || "";

    if (!rules.length) {
      listEl.innerHTML = `<div class="empty-hint">Chưa có yếu tố nào. Chọn mẫu nhanh hoặc tự thêm ở trên!</div>`;
      return;
    }

    listEl.innerHTML = rules
      .map((r) => {
        const isEditing = editingRuleId === r.id;
        return `<div class="style-rule-card ${r.enabled ? "on" : ""}" data-rule-id="${r.id}">
          <input type="checkbox" class="style-rule-check" data-toggle-rule="${r.id}" ${r.enabled ? "checked" : ""} aria-label="Bật/tắt yêu cầu" />
          ${
            isEditing
              ? `<input type="text" class="style-rule-edit-input" data-edit-input="${r.id}" value="${MD.escapeHtml(r.text)}" maxlength="120" />`
              : `<span class="style-rule-text" data-toggle-text="${r.id}">${MD.escapeHtml(r.text)}</span>`
          }
          <div class="style-rule-actions">
            <button type="button" class="icon-btn" style="width:30px;height:30px;" data-edit-rule="${r.id}" title="${isEditing ? "Lưu" : "Sửa"}">${isEditing ? "✓" : UI.ICONS.edit}</button>
            <button type="button" class="icon-btn" style="width:30px;height:30px;" data-del-rule="${r.id}" title="Xóa">${UI.ICONS.trash}</button>
          </div>
        </div>`;
      })
      .join("");

    if (editingRuleId) {
      const inp = listEl.querySelector(`[data-edit-input="${editingRuleId}"]`);
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            saveInlineRule(ctx, editingRuleId, inp.value);
          } else if (e.key === "Escape") {
            editingRuleId = null;
            renderStyleRules(ctx);
          }
        });
      }
    }

    listEl.querySelectorAll("[data-toggle-rule]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const rule = ctx.state.styleRules.find((x) => x.id === cb.dataset.toggleRule);
        if (!rule) return;
        rule.enabled = cb.checked;
        Store.saveStyleRules(ctx.state.styleRules);
        renderStyleRules(ctx);
        updateSummaries(ctx);
        updatePromptPreview(ctx);
        ctx.updateTokenEstimate();
      });
    });

    listEl.querySelectorAll("[data-toggle-text]").forEach((span) => {
      span.addEventListener("click", () => {
        const rule = ctx.state.styleRules.find((x) => x.id === span.dataset.toggleText);
        if (!rule) return;
        rule.enabled = !rule.enabled;
        Store.saveStyleRules(ctx.state.styleRules);
        renderStyleRules(ctx);
        updateSummaries(ctx);
        updatePromptPreview(ctx);
        ctx.updateTokenEstimate();
      });
    });

    listEl.querySelectorAll("[data-edit-rule]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.editRule;
        if (editingRuleId === id) {
          const inp = listEl.querySelector(`[data-edit-input="${id}"]`);
          saveInlineRule(ctx, id, inp ? inp.value : "");
        } else {
          editingRuleId = id;
          renderStyleRules(ctx);
        }
      });
    });

    listEl.querySelectorAll("[data-del-rule]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ctx.state.styleRules = ctx.state.styleRules.filter((x) => x.id !== btn.dataset.delRule);
        if (editingRuleId === btn.dataset.delRule) editingRuleId = null;
        Store.saveStyleRules(ctx.state.styleRules);
        renderStyleRules(ctx);
        updateSummaries(ctx);
        updatePromptPreview(ctx);
        ctx.updateTokenEstimate();
      });
    });
  }

  function saveInlineRule(ctx, id, newText) {
    const clean = String(newText || "").trim();
    const rule = ctx.state.styleRules.find((x) => x.id === id);
    if (rule && clean) {
      rule.text = clean;
      Store.saveStyleRules(ctx.state.styleRules);
      UI.showToast("Đã cập nhật yêu cầu");
    }
    editingRuleId = null;
    renderStyleRules(ctx);
    updateSummaries(ctx);
    updatePromptPreview(ctx);
    ctx.updateTokenEstimate();
  }

  function applyStylePreset(ctx, presetKey) {
    const preset = Store.STYLE_PRESETS[presetKey];
    if (!preset) return;
    ctx.state.profile.styleNote = preset.styleNote || "";
    Store.saveProfile(ctx.state.profile);

    if (presetKey === "custom") {
      ctx.state.styleRules.forEach((r) => { r.enabled = false; });
    } else {
      // Turn off existing rules, then enable/add the preset's rules cleanly
      ctx.state.styleRules.forEach((r) => { r.enabled = false; });
      preset.rules.forEach((text) => {
        const existing = ctx.state.styleRules.find(
          (r) => r.text.toLowerCase() === text.toLowerCase()
        );
        if (existing) {
          existing.enabled = true;
        } else {
          ctx.state.styleRules.push({ id: UI.uid("sr"), text, enabled: true });
        }
      });
    }
    editingRuleId = null;
    Store.saveStyleRules(ctx.state.styleRules);
    renderStyleRules(ctx);
    updateSummaries(ctx);
    updatePromptPreview(ctx);
    ctx.updateTokenEstimate();
    UI.showToast(`Đã áp dụng mẫu: ${preset.label}`);
  }

  return {
    applyThemeAndAccent,
    setApiStatus,
    updateSummaries,
    syncSettingsForm,
    syncMemoryForm,
    updatePromptPreview,
    renderFactsList,
    renderStyleRules,
    applyStylePreset,
    updateSummaryTab,
    compressLocally,
    compressWithAI,
    autoExtractFact,
  };
})();
