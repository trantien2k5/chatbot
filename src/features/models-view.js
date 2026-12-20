/* ==========================================================================
   src/features/models-view.js — Live Model Loader, Compact List & Detail
   ========================================================================== */
window.ModelsView = (function () {
  const UI = window.AppUI;
  const Store = window.AppStorage;
  const Models = window.GrokModels;
  const API = window.GrokAPI;
  const MD = window.SimpleMarkdown;
  const $ = UI.$;

  let activeFilter = "all";

  function setFilter(f) {
    activeFilter = f;
  }

  async function loadFromApi(ctx) {
    const s = ctx.state.settings;
    if (!ctx.hasApiKey()) {
      UI.showToast("Hãy nhập Grok API Key trước");
      return;
    }
    const btn = $("refreshModelsBtn");
    btn?.classList.add("spinning");
    if (btn) btn.disabled = true;
    try {
      const result = await Models.fetchLiveModels(s.baseUrl, s.apiKey.trim());
      // Assign relative price tier across the real loaded models list
      result.models.forEach((m) => {
        m.tier = Models.getRelativeTier(m, result.models);
      });
      ctx.state.modelsList = result.models;
      ctx.state.modelsSource = "api";
      ctx.state.modelsHasLivePrices = result.hasLivePrices;

      if (!result.models.some((m) => m.id === s.modelId)) {
        const cheapest = Models.pickCheapest(result.models);
        if (cheapest) {
          s.modelId = cheapest.id;
          Store.saveSettings(s);
        }
      }
      Store.saveModelsCache({
        models: result.models,
        source: "api",
        hasLivePrices: result.hasLivePrices,
        updatedAt: Date.now(),
      });
      ctx.refreshChrome();
      renderList(ctx);
      ctx.setApiStatus(
        "ok",
        `Đã tải ${result.models.length} model thật từ xAI API${result.hasLivePrices ? " (kèm giá trực tiếp!)" : "."}`
      );
      UI.showToast(`Đã tải ${result.models.length} model!`);
    } catch (err) {
      if (/401|unauthorized|invalid/i.test(String(err?.message || ""))) {
        ctx.state.modelsList = [];
        ctx.state.modelsSource = "none";
        ctx.state.modelsHasLivePrices = false;
        s.modelId = "";
        Store.saveSettings(s);
        Store.saveModelsCache(null);
        ctx.refreshChrome();
        renderList(ctx);
      }
      ctx.setApiStatus("err", API.formatFriendlyError(err, s).replace(/\n/g, " "));
      UI.showToast("Không tải được model", 2800);
    } finally {
      btn?.classList.remove("spinning");
      if (btn) btn.disabled = false;
    }
  }

  function renderList(ctx) {
    const query = ($("modelSearchInput").value || "").trim().toLowerCase();
    const container = $("modelListContainer");
    const list = ctx.state.modelsList;

    if (!list.length) {
      $("modelSourceSubtitle").textContent = ctx.hasApiKey()
        ? "Đã có key — bấm nút Tải để lấy danh sách model thật"
        : "Chưa tải model nào từ xAI API";
      container.innerHTML = `
        <div class="empty-hint" style="padding:28px 16px;">
          <div style="font-size:28px;margin-bottom:8px;">🔑</div>
          <strong style="display:block;color:var(--text);font-size:14.5px;margin-bottom:6px;">
            ${ctx.hasApiKey() ? "Chưa tải danh sách model" : "Nhập Grok API Key để tải model thật"}
          </strong>
          <p style="margin:0 0 14px;font-size:12.6px;line-height:1.45;">
            App không để sẵn model giả lập — chỉ hiển thị đúng các model đang hoạt động trên tài khoản xAI của bạn.
          </p>
          <button class="primary-pill-btn small" id="emptyModelsActionBtn">
            ${ctx.hasApiKey() ? "Tải model từ xAI" : "Nhập API key ›"}
          </button>
        </div>`;
      $("emptyModelsActionBtn")?.addEventListener("click", () => {
        if (ctx.hasApiKey()) loadFromApi(ctx);
        else {
          UI.closePage("modelSheet");
          ctx.openHub("hub-api");
        }
      });
      return;
    }

    // Ensure relative tier badges always stay synced with current loaded list
    list.forEach((m) => {
      m.tier = Models.getRelativeTier(m, list);
    });

    const sortLabels = {
      all: "Mặc định · Rẻ → Mắc",
      cheapest: "Đang xếp: Rẻ nhất → Mắc nhất",
      smartest: "Đang xếp: Thông minh nhất → Cơ bản",
      fastest: "Đang xếp: Phản hồi nhanh nhất",
      context: "Đang xếp: Ngữ cảnh dài nhất",
    };

    $("modelSourceSubtitle").textContent = `${list.length} model · ${
      sortLabels[activeFilter] || sortLabels.all
    }`;

    const filtered = list.filter(
      (m) =>
        !query ||
        m.id.toLowerCase().includes(query) ||
        m.name.toLowerCase().includes(query) ||
        (m.tags || []).some((t) => t.toLowerCase().includes(query))
    );

    if (!filtered.length) {
      container.innerHTML = `<div class="empty-hint">Không có model khớp từ khóa "${MD.escapeHtml(query)}".</div>`;
      return;
    }

    if (activeFilter === "smartest") {
      filtered.sort((a, b) => Models.intelligenceScore(b) - Models.intelligenceScore(a));
    } else if (activeFilter === "fastest") {
      filtered.sort((a, b) => Models.speedScore(b) - Models.speedScore(a));
    } else if (activeFilter === "context") {
      filtered.sort(
        (a, b) =>
          (b.context || 0) - (a.context || 0) ||
          Models.blendedPrice(a) - Models.blendedPrice(b)
      );
    } else {
      // "all" and "cheapest": sort lowest blended price -> highest
      filtered.sort((a, b) => Models.blendedPrice(a) - Models.blendedPrice(b));
    }

    const topBadgeText = {
      cheapest: "💚 Rẻ nhất",
      smartest: "🧠 Thông minh #1",
      fastest: "⚡ Nhanh #1",
      context: "📚 Dài nhất",
    };

    container.innerHTML = filtered
      .map((m, idx) => {
        const isSelected = m.id === ctx.state.settings.modelId;
        const badgeHtml =
          idx === 0 && topBadgeText[activeFilter]
            ? `<span class="tier-badge tier-${activeFilter === "smartest" ? "high" : "ultra"}">${topBadgeText[activeFilter]}</span>`
            : `<span class="tier-badge tier-${m.tier.key}">${m.tier.emoji} ${m.tier.label}</span>`;
        return `<div class="model-row ${isSelected ? "selected" : ""}" data-select-model="${MD.escapeHtml(m.id)}">
          <div class="model-row-main">
            <div class="model-row-title">
              <strong>${MD.escapeHtml(m.name)}</strong>
              ${badgeHtml}
            </div>
            <div class="model-row-sub">
              ${Models.formatPricePer1M(m.inputPer1M)} / ${Models.formatPricePer1M(m.outputPer1M)} · ${Models.formatContext(m.context)} · <code>${MD.escapeHtml(m.id)}</code>
            </div>
          </div>
          <button class="model-info-btn" data-info-model="${MD.escapeHtml(m.id)}" aria-label="Chi tiết giá">${UI.ICONS.info}</button>
        </div>`;
      })
      .join("");

    container.querySelectorAll("[data-select-model]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("[data-info-model]")) return;
        selectById(ctx, row.dataset.selectModel);
      });
    });

    container.querySelectorAll("[data-info-model]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const m = list.find((x) => x.id === btn.dataset.infoModel);
        if (m) showDetail(ctx, m);
      });
    });
  }

  function showDetail(ctx, m) {
    const rate = ctx.state.settings.exchangeRate;
    const typicalUsd = Models.calculateCostUsd(m, { promptTokens: 600, outputTokens: 350 });
    const tagsHtml = (m.tags || []).map((t) => `<span class="tiny-tag">${MD.escapeHtml(t)}</span>`).join("");
    const sourceTag =
      m.priceSource === "api"
        ? `<span class="tiny-tag live">Giá API trực tiếp</span>`
        : `<span class="tiny-tag">Giá tham khảo</span>`;

    $("modelDetailBody").innerHTML = `
      <div class="setting-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div>
            <h3 style="margin:0;font-size:18px;">${MD.escapeHtml(m.name)}</h3>
            <code style="font-size:11.6px;">${MD.escapeHtml(m.id)}</code>
          </div>
          <span class="tier-badge tier-${m.tier.key}">${m.tier.emoji} ${m.tier.label}</span>
        </div>
        <p class="muted-desc" style="margin:10px 0 4px;">${MD.escapeHtml(m.desc || "")}</p>
        <div class="model-tags">${tagsHtml}${sourceTag}</div>
        ${
          Array.isArray(m.aliases) && m.aliases.length
            ? `<div style="margin-top:8px;font-size:11.5px;color:var(--text-muted);">Tên gọi khác: ${m.aliases
                .map((a) => `<code>${MD.escapeHtml(a)}</code>`)
                .join(" ")}</div>`
            : ""
        }
      </div>

      <div class="setting-card">
        <div class="card-section-title">Bảng giá trên 1 triệu token</div>
        <div class="model-prices-grid">
          <div class="price-cell">
            <span>Vào</span>
            <strong>${Models.formatPricePer1M(m.inputPer1M)}</strong>
            <small>${Models.formatVnd(m.inputPer1M, rate)}</small>
          </div>
          <div class="price-cell">
            <span>Cache</span>
            <strong>${Models.formatPricePer1M(m.cachedPer1M)}</strong>
            <small>${Models.formatVnd(m.cachedPer1M, rate)}</small>
          </div>
          <div class="price-cell">
            <span>Ra</span>
            <strong>${Models.formatPricePer1M(m.outputPer1M)}</strong>
            <small>${Models.formatVnd(m.outputPer1M, rate)}</small>
          </div>
        </div>
        <div class="inspector-row"><span>Cửa sổ ngữ cảnh</span><strong>${Models.formatContext(m.context)} token</strong></div>
        <div class="inspector-row"><span>Ước tính 1 tin nhắn thường (600/350 tok)</span><strong>~${Models.formatVnd(typicalUsd, rate)}</strong></div>
        <div style="margin-top:10px;">
          <div class="muted-label">Mức giá tương đối</div>
          <div class="price-meter"><div class="price-meter-fill" style="width:${m.tier.meter}%;background:${m.tier.color}"></div></div>
        </div>
      </div>

      <button class="primary-pill-btn full-width" id="chooseModelDetailBtn">
        ${m.id === ctx.state.settings.modelId ? "Đang sử dụng model này" : `Chọn ${m.name}`}
      </button>
    `;

    $("chooseModelDetailBtn").addEventListener("click", () => selectById(ctx, m.id));
    ctx.modelNav.push("model-detail");
  }

  function selectById(ctx, id) {
    ctx.state.settings.modelId = id;
    Store.saveSettings(ctx.state.settings);
    ctx.refreshChrome();
    UI.closePage("modelSheet");
    const m = ctx.getActiveModel();
    if (m) UI.showToast(`Đã chọn ${m.name} (${m.tier.label})`);
  }

  return { setFilter, loadFromApi, renderList, showDetail, selectById };
})();
