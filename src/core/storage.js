/* ==========================================================================
   storage.js — LocalStorage persistence layer (pure client-side, v2)
   ========================================================================== */
window.AppStorage = (function () {
  const KEYS = {
    settings: "grokchat_settings_v1",
    profile: "grokchat_profile_v1",
    facts: "grokchat_facts_v1",
    styleRules: "grokchat_style_rules_v1",
    chats: "grokchat_chats_v1",
    usage: "grokchat_usage_v1",
    models: "grokchat_models_cache_v1",
    activeChatId: "grokchat_active_chat_v1",
  };

  const DEFAULT_SETTINGS = {
    apiKey: "",
    baseUrl: "https://api.x.ai/v1",
    exchangeRate: 25500,
    theme: "auto",
    accent: "teal",
    modelId: "",
    streaming: true,
    showFollowUps: true,
    demoMode: true,
    temperature: 0.7,
    enablePersonalization: true,
    targetWords: 500, // 300 | 500 | 700 | 1000 (or custom 100..2000)
    recentTurns: 6,
    maxOutputTokens: 1120,
    autoCompress: true,
    cacheOptimize: true,
    // TokenEngine v2 smart context optimizations
    asymmetricCompress: true,
    ragRecall: true,
    topicShiftDetect: true,
    codeDedup: true,
    blockCacheSize: 6,
    memoryTokenBudget: 90,
  };

  const DEFAULT_PROFILE = {
    name: "",
    role: "",
    level: "",
    tone: "thân thiện, rõ ràng",
    styleNote: "",
    extra: "Trả lời tiếng Việt tự nhiên, súc tích, không mở bài dài dòng.",
  };

  const DEFAULT_STYLE_RULES = [
    { id: "sr_dialogue", text: "Có lời thoại tự nhiên giữa các nhân vật", enabled: false },
    { id: "sr_desc", text: "Có mô tả chi tiết, giàu hình ảnh", enabled: false },
    { id: "sr_setting", text: "Có bối cảnh & không gian rõ ràng", enabled: false },
    { id: "sr_names", text: "Có tên nhân vật nhất quán", enabled: false },
    { id: "sr_emotion", text: "Có cảm xúc & nội tâm nhân vật", enabled: false },
    { id: "sr_pacing", text: "Chuyển cảnh mượt, có cao trào", enabled: false },
  ];

  const STYLE_PRESETS = {
    story: {
      label: "Kể chuyện",
      styleNote: "Văn phong mượt, giàu nhịp điệu, tự nhiên.",
      rules: [
        "Có lời thoại tự nhiên giữa các nhân vật",
        "Có mô tả chi tiết, giàu hình ảnh",
        "Có bối cảnh & không gian rõ ràng",
        "Có tên nhân vật nhất quán",
        "Có cảm xúc & nội tâm nhân vật",
      ],
    },
    concise: {
      label: "Súc tích",
      styleNote: "Đi thẳng vấn đề, câu gọn rõ ý.",
      rules: [
        "Trình bày rõ ràng, dễ hiểu",
        "Có ví dụ thực tế ngắn gọn",
      ],
    },
    pro: {
      label: "Chuyên nghiệp",
      styleNote: "Giọng văn chuẩn mực, mạch lạc, logic.",
      rules: [
        "Có cấu trúc mở – thân – kết gọn",
        "Lập luận chặt chẽ, dẫn chứng cụ thể",
      ],
    },
    custom: {
      label: "Tự do",
      styleNote: "",
      rules: [],
    },
  };

  const DEFAULT_FACTS = [
    {
      id: "fact_sample_1",
      text: "Ưu tiên ví dụ thực tế ngắn gọn thay vì lý thuyết dài.",
      keywords: ["ví dụ", "giải thích", "học", "hướng dẫn"],
      pinned: false,
      createdAt: Date.now(),
    },
    {
      id: "fact_sample_2",
      text: "Khi gửi code, chỉ đưa đoạn cần thiết kèm chú thích tiếng Việt.",
      keywords: ["code", "js", "python", "html", "css", "lỗi", "bug", "api"],
      pinned: false,
      createdAt: Date.now(),
    },
  ];

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  return {
    KEYS,
    DEFAULT_SETTINGS,
    DEFAULT_PROFILE,
    DEFAULT_STYLE_RULES,
    STYLE_PRESETS,

    loadSettings() {
      return Object.assign({}, DEFAULT_SETTINGS, readJSON(KEYS.settings, {}));
    },
    saveSettings(settings) {
      writeJSON(KEYS.settings, settings);
    },

    loadProfile() {
      return Object.assign({}, DEFAULT_PROFILE, readJSON(KEYS.profile, {}));
    },
    saveProfile(profile) {
      writeJSON(KEYS.profile, profile);
    },

    loadFacts() {
      const saved = readJSON(KEYS.facts, null);
      return Array.isArray(saved) ? saved : DEFAULT_FACTS.slice();
    },
    saveFacts(facts) {
      writeJSON(KEYS.facts, facts);
    },

    loadStyleRules() {
      const saved = readJSON(KEYS.styleRules, null);
      return Array.isArray(saved)
        ? saved
        : DEFAULT_STYLE_RULES.map((r) => Object.assign({}, r));
    },
    saveStyleRules(rules) {
      writeJSON(KEYS.styleRules, rules);
    },

    loadChats() {
      const saved = readJSON(KEYS.chats, null);
      return Array.isArray(saved) ? saved : [];
    },
    saveChats(chats) {
      writeJSON(KEYS.chats, chats);
    },

    loadUsage() {
      const saved = readJSON(KEYS.usage, null);
      return Array.isArray(saved) ? saved : [];
    },
    saveUsage(logs) {
      writeJSON(KEYS.usage, logs.slice(-500));
    },

    loadModelsCache() {
      return readJSON(KEYS.models, null);
    },
    saveModelsCache(payload) {
      writeJSON(KEYS.models, payload);
    },

    loadActiveChatId() {
      try {
        return localStorage.getItem(KEYS.activeChatId) || "";
      } catch {
        return "";
      }
    },
    saveActiveChatId(id) {
      try {
        localStorage.setItem(KEYS.activeChatId, id || "");
      } catch {}
    },

    wipeAll() {
      Object.values(KEYS).forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {}
      });
    },
  };
})();
