/* ==========================================================================
   src/features/stats-view.js — Vietnamese Usage Statistics Dashboard
   ========================================================================== */
window.StatsView = (function () {
  const UI = window.AppUI;
  const Models = window.GrokModels;
  const MD = window.SimpleMarkdown;
  const $ = UI.$;

  let period = "7d";

  function setPeriod(p) {
    period = p;
  }

  function getFilteredLogs(usageLogs) {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (period === "today") return usageLogs.filter((l) => l.ts >= startToday);
    if (period === "7d") return usageLogs.filter((l) => l.ts >= now.getTime() - 7 * 86400000);
    if (period === "30d") return usageLogs.filter((l) => l.ts >= now.getTime() - 30 * 86400000);
    return usageLogs.slice();
  }

  function render(ctx) {
    const usageLogs = ctx.state.usageLogs;
    const rate = Number(ctx.state.settings.exchangeRate || 25500);
    $("statsExchangeRateLabel").textContent = `Tỉ giá: 1 USD = ${rate.toLocaleString("vi-VN")} ₫`;

    const logs = getFilteredLogs(usageLogs);
    const totals = logs.reduce(
      (acc, l) => {
        const p = l.promptTokens || 0;
        const c = Math.min(p, l.cachedTokens || 0);
        acc.freshIn += Math.max(0, p - c);
        acc.cached += c;
        acc.out += l.outputTokens || 0;
        acc.reasoning += l.reasoningTokens || 0;
        acc.savedTok += l.savedTokens || 0;
        acc.costUsd += l.costUsd || 0;
        acc.savedUsd += l.savedUsd || 0;
        acc.prompt += p;
        return acc;
      },
      { freshIn: 0, cached: 0, out: 0, reasoning: 0, savedTok: 0, costUsd: 0, savedUsd: 0, prompt: 0 }
    );

    const totalTok = totals.prompt + totals.out;
    const cachePct = totals.prompt > 0 ? Math.round((totals.cached / totals.prompt) * 100) : 0;

    $("statTotalVnd").textContent = Models.formatVnd(totals.costUsd, rate);
    $("statTotalUsd").textContent = Models.formatUsd(totals.costUsd);
    $("statSavedTokens").textContent = `${totals.savedTok.toLocaleString("vi-VN")} tok`;
    $("statSavedVnd").textContent = `~${Models.formatVnd(totals.savedUsd, rate)}`;
    $("statTotalTokens").textContent = totalTok.toLocaleString("vi-VN");
    $("statInOutSplit").textContent = `Vào ${totals.prompt.toLocaleString("vi-VN")} · Ra ${totals.out.toLocaleString("vi-VN")}`;
    $("statTotalRequests").textContent = logs.length.toLocaleString("vi-VN");
    $("statCachedRatio").textContent = `Cache: ${cachePct}%`;

    const parts = [
      { label: "Vào mới", val: totals.freshIn, color: "#3b82f6" },
      { label: "Cache", val: totals.cached, color: "#10b981" },
      { label: "Trả lời", val: totals.out, color: "#f59e0b" },
      { label: "Suy luận", val: totals.reasoning, color: "#8b5cf6" },
    ];
    const sumBar = parts.reduce((s, p) => s + p.val, 0) || 1;
    $("tokenBreakdownBar").innerHTML = parts
      .filter((p) => p.val > 0)
      .map((p) => `<div class="stacked-seg" style="width:${(p.val / sumBar) * 100}%;background:${p.color}"></div>`)
      .join("");
    $("tokenBreakdownLegend").innerHTML = parts
      .map(
        (p) =>
          `<div class="legend-item"><span class="legend-left"><span class="legend-dot" style="background:${p.color}"></span>${p.label}</span><strong>${p.val.toLocaleString("vi-VN")}</strong></div>`
      )
      .join("");

    // 7-day chart
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const start = d.getTime();
      const dayTok = usageLogs
        .filter((l) => l.ts >= start && l.ts < start + 86400000)
        .reduce((s, l) => s + (l.promptTokens || 0) + (l.outputTokens || 0), 0);
      days.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, val: dayTok });
    }
    const maxDay = Math.max(...days.map((d) => d.val), 1);
    $("dailyBarChart").innerHTML = days
      .map((d) => {
        const pct = d.val > 0 ? Math.max(6, Math.round((d.val / maxDay) * 100)) : 2;
        const shortVal = d.val >= 1000 ? (d.val / 1000).toFixed(1) + "k" : d.val > 0 ? d.val : "";
        return `<div class="bar-col"><span class="bar-val">${shortVal}</span><div class="bar-track"><div class="bar-fill" style="height:${pct}%"></div></div><span class="bar-day">${d.label}</span></div>`;
      })
      .join("");

    // Cost by model
    const byModel = {};
    logs.forEach((l) => {
      if (!byModel[l.modelId]) byModel[l.modelId] = { name: l.modelName || l.modelId, costUsd: 0, tokens: 0, reqs: 0 };
      byModel[l.modelId].costUsd += l.costUsd || 0;
      byModel[l.modelId].tokens += (l.promptTokens || 0) + (l.outputTokens || 0);
      byModel[l.modelId].reqs += 1;
    });
    const entries = Object.values(byModel).sort((a, b) => b.costUsd - a.costUsd || b.tokens - a.tokens);
    const maxCost = Math.max(...entries.map((m) => m.costUsd), 0.00001);
    $("modelStatsList").innerHTML = entries.length
      ? entries
          .map(
            (m) => `<div class="model-stat-item">
              <div class="model-stat-head"><strong>${MD.escapeHtml(m.name)}</strong><span>${Models.formatVnd(m.costUsd, rate)} · ${Models.formatUsd(m.costUsd)}</span></div>
              <div class="model-stat-bar-bg"><div class="model-stat-bar-fill" style="width:${Math.max(4, Math.round((m.costUsd / maxCost) * 100))}%"></div></div>
              <div class="model-stat-sub"><span>${m.reqs} lượt gọi</span><span>${m.tokens.toLocaleString("vi-VN")} token</span></div>
            </div>`
          )
          .join("")
      : `<div class="empty-hint">Chưa có dữ liệu sử dụng.</div>`;

    // Recent logs
    const recent = logs.slice().reverse().slice(0, 20);
    $("recentLogsList").innerHTML = recent.length
      ? recent
          .map((l) => {
            const dt = new Date(l.ts);
            const timeStr = `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")} · ${dt.getDate()}/${dt.getMonth() + 1}`;
            return `<div class="log-row">
              <div class="log-left"><strong>${MD.escapeHtml(l.modelName || l.modelId)} ${l.demo ? "(Thử)" : ""}</strong><span>${timeStr} · ${l.promptTokens}/${l.outputTokens} tok</span></div>
              <div class="log-right"><strong>${Models.formatVnd(l.costUsd, rate)}</strong>${l.savedTokens > 0 ? `<span>-${l.savedTokens} tok</span>` : ""}</div>
            </div>`;
          })
          .join("")
      : `<div class="empty-hint">Chưa có nhật ký nào.</div>`;
  }

  function exportCsv(ctx) {
    const usageLogs = ctx.state.usageLogs;
    if (!usageLogs.length) return UI.showToast("Chưa có dữ liệu để xuất");
    const rate = Number(ctx.state.settings.exchangeRate || 25500);
    const header = "ThoiGian,Model,TokenVao,TokenCache,TokenRa,TokenTietKiem,ChiPhiUSD,ChiPhiVND,CheDo";
    const rows = usageLogs.map((l) =>
      [
        new Date(l.ts).toISOString(),
        `"${l.modelId}"`,
        l.promptTokens || 0,
        l.cachedTokens || 0,
        l.outputTokens || 0,
        l.savedTokens || 0,
        (l.costUsd || 0).toFixed(6),
        Math.round((l.costUsd || 0) * rate),
        l.demo ? "DungThu" : "API",
      ].join(",")
    );
    UI.downloadBlob(
      new Blob(["\uFEFF" + [header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" }),
      `grok-thong-ke-${new Date().toISOString().slice(0, 10)}.csv`
    );
    UI.showToast("Đã xuất CSV thống kê");
  }

  return { setPeriod, render, exportCsv };
})();
