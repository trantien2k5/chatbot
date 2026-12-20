/* ==========================================================================
   src/main.js — App Coordinator, Event Wiring & Service Worker Registration
   ========================================================================== */
(function () {
  "use strict";

  const Store = window.AppStorage;
  const Models = window.GrokModels;
  const UI = window.AppUI;
  const Chat = window.ChatFeature;
  const ModelsView = window.ModelsView;
  const HubView = window.HubView;
  const StatsView = window.StatsView;
  const $ = UI.$;

  const modelsCache = Store.loadModelsCache();
  const rawCachedModels =
    modelsCache &&
    modelsCache.source === "api" &&
    Array.isArray(modelsCache.models) &&
    modelsCache.models.length
      ? modelsCache.models
      : [];
  const initialModels = rawCachedModels.map((m) =>
    Object.assign({}, m, { tier: Models.getRelativeTier(m, rawCachedModels) })
  );

  const state = {
    settings: Store.loadSettings(),
    profile: Store.loadProfile(),
    facts: Store.loadFacts(),
    styleRules: Store.loadStyleRules(),
    chats: Store.loadChats(),
    usageLogs: Store.loadUsage(),
    modelsList: initialModels,
    modelsSource: initialModels.length ? "api" : "none",
    modelsHasLivePrices: Boolean(initialModels.length && modelsCache?.hasLivePrices),
    activeChatId: Store.loadActiveChatId(),
  };

  function hasApiKey() {
    return Boolean(state.settings.apiKey && state.settings.apiKey.trim().length >= 8);
  }

  function getActiveModel() {
    if (!state.modelsList.length) return null;
    return state.modelsList.find((m) => m.id === state.settings.modelId) || state.modelsList[0];
  }

  function getPricingModel() {
    return getActiveModel() || Models.getDemoModel();
  }

  function getActiveChat() {
    return state.activeChatId ? state.chats.find((c) => c.id === state.activeChatId) || null : null;
  }

  function ensureActiveChat() {
    let chat = getActiveChat();
    if (!chat) {
      chat = {
        id: UI.uid("chat"),
        title: "Cuộc trò chuyện mới",
        messages: [],
        summary: "",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      state.chats.unshift(chat);
      state.activeChatId = chat.id;
      Store.saveChats(state.chats);
      Store.saveActiveChatId(state.activeChatId);
    }
    return chat;
  }

  function openDrawer() {
    $("sidebar").classList.add("open");
    $("drawerScrim").classList.add("show");
  }

  function closeDrawer() {
    $("sidebar").classList.remove("open");
    $("drawerScrim").classList.remove("show");
  }

  function updateHeader() {
    const model = getActiveModel();
    if (model) {
      $("headerModelName").textContent = model.name || model.id;
      $("headerTierDot").style.background = model.tier.color;
    } else {
      $("headerModelName").textContent = "Chưa tải model";
      $("headerTierDot").style.background = "#9ca3af";
    }
    $("hubStatusDot").classList.toggle("off", !state.settings.enablePersonalization);

    const apiReady = hasApiKey();
    $("sidebarModeLabel").textContent = apiReady
      ? state.modelsList.length
        ? `API xAI · ${state.modelsList.length} model`
        : "Đã có key · Chưa tải model"
      : state.settings.demoMode
      ? "Chế độ dùng thử"
      : "Chưa nhập API key";

    $("apiBanner").hidden = apiReady && state.modelsList.length > 0;
    const bannerSpan = $("apiBanner").querySelector("span:nth-child(2)");
    if (bannerSpan) {
      bannerSpan.innerHTML = apiReady
        ? `Đã có key · <strong>Tải danh sách model</strong>`
        : `Đang dùng thử · <strong>Nhập API key</strong>`;
    }

    const welcomeName = state.profile.name?.trim();
    $("welcomeTitle").textContent = welcomeName ? `Xin chào, ${welcomeName}!` : "Xin chào!";

    const w = Math.max(100, Number(state.settings.targetWords || 500));
    $("quickWordLabel").textContent = `${w} từ`;
    document.querySelectorAll("#wordPickerPopover .word-opt-pill").forEach((p) => {
      p.classList.toggle("active", Number(p.dataset.words) === w);
    });
  }

  const ctx = {
    state,
    hasApiKey,
    getActiveModel,
    getPricingModel,
    getActiveChat,
    ensureActiveChat,
    openDrawer,
    closeDrawer,
    setApiStatus: HubView.setApiStatus,
    updateHubSummaries: () => HubView.updateSummaries(ctx),
    updateTokenEstimate: () => Chat.updateTokenEstimate(ctx),
    refreshChrome: () => {
      updateHeader();
      HubView.updateSummaries(ctx);
      Chat.updateTokenEstimate(ctx);
    },
    openHub(initialView = "hub-root") {
      closeDrawer();
      HubView.updateSummaries(ctx);
      HubView.syncSettingsForm(ctx);
      HubView.syncMemoryForm(ctx);
      UI.showPage("hubSheet");
      ctx.hubNav.reset(initialView);
    },
    openModelSheet() {
      closeDrawer();
      ModelsView.renderList(ctx);
      UI.showPage("modelSheet");
      ctx.modelNav.reset("model-root");
    },
    hubNav: null,
    modelNav: null,
  };

  function applyTargetWords(words) {
    const w = Math.max(100, Math.min(2000, Number(words || 500)));
    state.settings.targetWords = w;
    state.settings.maxOutputTokens = window.TokenEngine.wordsToMaxTokens(w);
    Store.saveSettings(state.settings);
    HubView.syncMemoryForm(ctx);
    ctx.refreshChrome();
  }

  function bindEvents() {
    ctx.hubNav = UI.createStackNav({
      viewportId: "hubStackViewport",
      backBtnId: "hubBackBtn",
      backLabelId: "hubBackLabel",
      titleId: "hubNavTitle",
      rootView: "hub-root",
      sheetId: "hubSheet",
      onEnter(view) {
        if (view === "hub-root") HubView.updateSummaries(ctx);
        if (view === "hub-style") HubView.renderStyleRules(ctx);
        if (view === "hub-facts") HubView.renderFactsList(ctx);
        if (view === "hub-prompt-preview") HubView.updatePromptPreview(ctx);
        if (view === "hub-context") HubView.updateSummaryTab(ctx);
        if (view.startsWith("hub-stats")) StatsView.render(ctx);
      },
    });

    ctx.modelNav = UI.createStackNav({
      viewportId: "modelStackViewport",
      backBtnId: "modelBackBtn",
      backLabelId: "modelBackLabel",
      titleId: "modelNavTitle",
      rootView: "model-root",
      sheetId: "modelSheet",
    });

    // Drawer & top bar
    $("openDrawerBtn").addEventListener("click", openDrawer);
    $("closeDrawerBtn").addEventListener("click", closeDrawer);
    $("drawerScrim").addEventListener("click", closeDrawer);
    $("newChatBtn").addEventListener("click", () => Chat.startNewChat(ctx));
    $("chatSearchInput").addEventListener("input", () => Chat.renderChatList(ctx));
    $("sidebarStatsCard").addEventListener("click", () => ctx.openHub("hub-stats"));
    $("openHubFromDrawer").addEventListener("click", () => ctx.openHub("hub-root"));
    $("modelPickerBtn").addEventListener("click", () => ctx.openModelSheet());
    $("hubBtn").addEventListener("click", () => ctx.openHub("hub-root"));
    $("apiBanner").addEventListener("click", () => ctx.openHub("hub-api"));
    $("inspectPromptBtn").addEventListener("click", () => {
      Chat.renderInspector(ctx);
      UI.showPage("inspectorSheet");
    });

    document.querySelectorAll("[data-close-sheet]").forEach((el) => {
      el.addEventListener("click", () => UI.closePage(el.dataset.closeSheet));
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!$("inspectorSheet").hidden) { UI.closePage("inspectorSheet"); return; }
        if (!$("hubSheet").hidden) { ctx.hubNav.pop(); return; }
        if (!$("modelSheet").hidden) { ctx.modelNav.pop(); return; }
        closeDrawer();
      }
    });

    // Chat & composer
    Chat.bindDelegatedActions(ctx);
    document.querySelectorAll(".suggestion-card").forEach((card) => {
      card.addEventListener("click", () => Chat.sendMessage(ctx, card.dataset.prompt));
    });

    const input = $("messageInput");
    input.addEventListener("input", () => {
      UI.autoResizeTextarea(input);
      Chat.scheduleTokenEstimate(ctx);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && window.innerWidth >= 768) {
        e.preventDefault();
        Chat.sendMessage(ctx);
      }
    });
    $("sendBtn").addEventListener("click", () => {
      if (Chat.isBusy()) Chat.stopGeneration();
      else Chat.sendMessage(ctx);
    });

    $("quickWordBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      const pop = $("wordPickerPopover");
      pop.hidden = !pop.hidden;
    });
    document.querySelectorAll("#wordPickerPopover .word-opt-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const w = Number(btn.dataset.words);
        applyTargetWords(w);
        $("wordPickerPopover").hidden = true;
        UI.showToast(`Độ dài trả lời: ${w} từ`);
      });
    });
    document.addEventListener("click", (e) => {
      const pop = $("wordPickerPopover");
      if (pop && !pop.hidden && !e.target.closest("#wordPickerPopover") && !e.target.closest("#quickWordBtn")) {
        pop.hidden = true;
      }
    });

    $("messagesViewport").addEventListener("scroll", () => {
      const vp = $("messagesViewport");
      $("scrollBottomBtn").hidden = vp.scrollHeight - vp.scrollTop - vp.clientHeight <= 220;
    });
    $("scrollBottomBtn").addEventListener("click", () => Chat.scrollToBottom(true));

    // Models view
    $("refreshModelsBtn").addEventListener("click", () => ModelsView.loadFromApi(ctx));
    $("modelSearchInput").addEventListener("input", () => ModelsView.renderList(ctx));
    document.querySelectorAll("#modelFilterPills .filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        ModelsView.setFilter(pill.dataset.filter);
        document.querySelectorAll("#modelFilterPills .filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
        ModelsView.renderList(ctx);
      });
    });

    // Toggles & sliders
    const bindToggle = (id, key, onChange) => {
      $(id).addEventListener("change", (e) => {
        state.settings[key] = e.target.checked;
        Store.saveSettings(state.settings);
        ctx.refreshChrome();
        if (onChange) onChange();
      });
    };
    bindToggle("enablePersonalizationToggle", "enablePersonalization");
    bindToggle("asymmetricCompressToggle", "asymmetricCompress");
    bindToggle("ragRecallToggle", "ragRecall");
    bindToggle("topicShiftToggle", "topicShiftDetect");
    bindToggle("codeDedupToggle", "codeDedup");
    bindToggle("cacheOptimizeToggle", "cacheOptimize");
    bindToggle("autoCompressToggle", "autoCompress");
    bindToggle("streamingToggle", "streaming");
    bindToggle("followUpsToggle", "showFollowUps", () => Chat.renderMessages(ctx));
    bindToggle("demoModeToggle", "demoMode");

    document.querySelectorAll("#wordPresetSelector .mode-card").forEach((card) => {
      card.addEventListener("click", () => applyTargetWords(Number(card.dataset.words)));
    });
    $("targetWordsSlider").addEventListener("input", (e) => {
      applyTargetWords(Number(e.target.value));
    });

    const bindSlider = (id, key, valId, suffix) => {
      $(id).addEventListener("input", (e) => {
        state.settings[key] = Number(e.target.value);
        $(valId).textContent = `${state.settings[key]}${suffix}`;
        Store.saveSettings(state.settings);
        HubView.updateSummaries(ctx);
        Chat.updateTokenEstimate(ctx);
      });
    };
    bindSlider("recentTurnsSlider", "recentTurns", "recentTurnsValue", " tin");
    bindSlider("blockCacheSlider", "blockCacheSize", "blockCacheValue", " tin");
    bindSlider("memoryBudgetSlider", "memoryTokenBudget", "memoryBudgetValue", " tok");
    bindSlider("tempSlider", "temperature", "tempValue", "");

    // Profile & memory
    ["profileName", "profileRole", "profileLevel", "profileTone", "profileExtra"].forEach((id) => {
      const el = $(id);
      const key = id.replace("profile", "").toLowerCase();
      el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
        state.profile[key] = el.value;
        Store.saveProfile(state.profile);
        HubView.updatePromptPreview(ctx);
        ctx.refreshChrome();
      });
    });

    $("addFactBtn").addEventListener("click", () => {
      const text = $("factTextInput").value.trim();
      if (!text) return UI.showToast("Hãy nhập nội dung ghi nhớ");
      const keywords = $("factKeywordsInput").value.split(",").map((k) => k.trim()).filter(Boolean);
      state.facts.unshift({ id: UI.uid("fact"), text, keywords, pinned: $("factPinnedInput").checked, createdAt: Date.now() });
      Store.saveFacts(state.facts);
      $("factTextInput").value = "";
      $("factKeywordsInput").value = "";
      $("factPinnedInput").checked = false;
      HubView.renderFactsList(ctx);
      HubView.updateSummaries(ctx);
      Chat.updateTokenEstimate(ctx);
      UI.showToast("Đã thêm ghi nhớ");
    });

    // Style presets, note & custom required rules
    document.querySelectorAll("#stylePresetRow [data-style-preset]").forEach((btn) => {
      btn.addEventListener("click", () => HubView.applyStylePreset(ctx, btn.dataset.stylePreset));
    });
    $("styleNoteInput").addEventListener("input", (e) => {
      state.profile.styleNote = e.target.value;
      Store.saveProfile(state.profile);
      HubView.updatePromptPreview(ctx);
      Chat.updateTokenEstimate(ctx);
    });
    const addRuleFromInput = () => {
      const inp = $("newStyleRuleInput");
      const text = inp.value.trim();
      if (!text) return UI.showToast("Hãy nhập yêu cầu cần thêm");
      state.styleRules.unshift({ id: UI.uid("sr"), text, enabled: true });
      Store.saveStyleRules(state.styleRules);
      inp.value = "";
      HubView.renderStyleRules(ctx);
      HubView.updateSummaries(ctx);
      HubView.updatePromptPreview(ctx);
      Chat.updateTokenEstimate(ctx);
      UI.showToast("Đã thêm & bật yêu cầu mới");
    };
    $("addStyleRuleBtn").addEventListener("click", addRuleFromInput);
    $("newStyleRuleInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addRuleFromInput();
      }
    });

    $("autoExtractFactBtn").addEventListener("click", () => HubView.autoExtractFact(ctx));
    $("localCompressNowBtn").addEventListener("click", () => HubView.compressLocally(ctx));
    $("aiCompressNowBtn").addEventListener("click", () => HubView.compressWithAI(ctx));

    $("chatSummaryTextarea").addEventListener("input", (e) => {
      const chat = getActiveChat();
      if (!chat) return;
      chat.summary = e.target.value;
      Store.saveChats(state.chats);
      Chat.updateTokenEstimate(ctx);
    });

    // Stats
    document.querySelectorAll("#statsPeriodPills .filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        StatsView.setPeriod(pill.dataset.period);
        document.querySelectorAll("#statsPeriodPills .filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
        StatsView.render(ctx);
      });
    });
    $("exportStatsBtn").addEventListener("click", () => StatsView.exportCsv(ctx));
    $("resetStatsBtn").addEventListener("click", () => {
      if (!confirm("Xóa toàn bộ thống kê sử dụng?")) return;
      state.usageLogs = [];
      Store.saveUsage(state.usageLogs);
      HubView.updateSummaries(ctx);
      StatsView.render(ctx);
      UI.showToast("Đã xóa thống kê");
    });

    // API & Appearance
    $("apiKeyForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      $("saveAndTestKeyBtn").click();
    });
    $("toggleKeyVisibilityBtn").addEventListener("click", () => {
      const inp = $("apiKeyInput");
      inp.type = inp.type === "password" ? "text" : "password";
    });
    $("saveAndTestKeyBtn").addEventListener("click", async () => {
      state.settings.apiKey = $("apiKeyInput").value.trim();
      state.settings.baseUrl = ($("baseUrlInput").value.trim() || "https://api.x.ai/v1").replace(/\/+$/, "");
      state.settings.exchangeRate = Math.max(1000, Number($("exchangeRateInput").value || 25500));
      Store.saveSettings(state.settings);
      ctx.refreshChrome();
      if (hasApiKey()) await ModelsView.loadFromApi(ctx);
      else UI.showToast("Đã lưu cài đặt");
    });
    $("clearKeyBtn").addEventListener("click", () => {
      state.settings.apiKey = "";
      state.settings.modelId = "";
      $("apiKeyInput").value = "";
      Store.saveSettings(state.settings);
      state.modelsList = [];
      state.modelsSource = "none";
      state.modelsHasLivePrices = false;
      Store.saveModelsCache(null);
      HubView.setApiStatus("", "Đã xóa key — đã xóa danh sách model đã tải.");
      ctx.refreshChrome();
      ModelsView.renderList(ctx);
      UI.showToast("Đã xóa API key & danh sách model");
    });
    $("baseUrlInput").addEventListener("change", (e) => {
      state.settings.baseUrl = (e.target.value.trim() || "https://api.x.ai/v1").replace(/\/+$/, "");
      Store.saveSettings(state.settings);
    });
    $("exchangeRateInput").addEventListener("change", (e) => {
      state.settings.exchangeRate = Math.max(1000, Number(e.target.value || 25500));
      Store.saveSettings(state.settings);
      HubView.updateSummaries(ctx);
      Chat.updateTokenEstimate(ctx);
    });

    document.querySelectorAll("#themeSegmented button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.theme = btn.dataset.themeOpt;
        Store.saveSettings(state.settings);
        HubView.applyThemeAndAccent(state.settings);
        HubView.updateSummaries(ctx);
      });
    });
    document.querySelectorAll("#accentSwatches .swatch").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.settings.accent = btn.dataset.accentOpt;
        Store.saveSettings(state.settings);
        HubView.applyThemeAndAccent(state.settings);
        HubView.updateSummaries(ctx);
      });
    });

    // Data backup & wipe
    $("exportDataBtn").addEventListener("click", () => {
      const backup = {
        version: window.APP_VERSION,
        settings: Object.assign({}, state.settings, { apiKey: "" }),
        profile: state.profile,
        facts: state.facts,
        styleRules: state.styleRules,
        chats: state.chats,
        usageLogs: state.usageLogs,
      };
      UI.downloadBlob(
        new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
        `grokchat-backup-${new Date().toISOString().slice(0, 10)}.json`
      );
      UI.showToast("Đã sao lưu JSON (không kèm API key)");
    });
    $("wipeAllDataBtn").addEventListener("click", () => {
      if (!confirm("Xóa toàn bộ dữ liệu trên trình duyệt này?")) return;
      Store.wipeAll();
      location.reload();
    });
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register(`./sw.js?v=${encodeURIComponent(window.APP_VERSION || "1.0.0")}`).catch(() => {});
    }
  }

  function init() {
    HubView.applyThemeAndAccent(state.settings);
    updateHeader();
    HubView.updateSummaries(ctx);
    Chat.renderChatList(ctx);
    Chat.renderMessages(ctx);
    Chat.updateTokenEstimate(ctx);
    bindEvents();
    registerServiceWorker();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
