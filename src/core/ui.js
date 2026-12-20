/* ==========================================================================
   src/core/ui.js — Shared DOM, Icons, Toast, Clipboard & Stack Navigation
   ========================================================================== */
window.AppUI = (function () {
  const $ = (id) => document.getElementById(id);

  const ICONS = {
    spark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z"/></svg>`,
    copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    retry: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`,
    memory: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a7 7 0 0 1 7 7c0 2.5-1.3 4.7-3.3 6-.5.3-.7.8-.7 1.4V18a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-1.6c0-.6-.2-1.1-.7-1.4A7 7 0 0 1 12 2z"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>`,
    pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76z"/></svg>`,
    info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>`,
    edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  };

  function uid(prefix = "id") {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function showToast(msg, ms = 2200) {
    const container = $("toastContainer");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, ms);
  }

  function fallbackCopy(text, toastMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(toastMsg);
    } catch {}
    ta.remove();
  }

  function copyText(text, toastMsg = "Đã sao chép") {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(toastMsg),
        () => fallbackCopy(text, toastMsg)
      );
    } else {
      fallbackCopy(text, toastMsg);
    }
  }

  function downloadBlob(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 300);
  }

  function autoResizeTextarea(el, maxHeight = 132) {
    el.style.height = "auto";
    el.style.height = Math.min(maxHeight, el.scrollHeight) + "px";
  }

  // Push-page stack state
  const PAGE_IDS = ["hubSheet", "modelSheet", "inspectorSheet"];

  function syncPushedShellState() {
    const anyOpen = PAGE_IDS.some((id) => {
      const el = $(id);
      return el && !el.hidden && !el.classList.contains("closing");
    });
    $("appShell")?.classList.toggle("page-pushed", anyOpen);
  }

  function showPage(id) {
    const el = $(id);
    if (!el) return;
    if (el._closeTimer) {
      clearTimeout(el._closeTimer);
      el._closeTimer = null;
    }
    el.classList.remove("closing");
    el.hidden = false;
    syncPushedShellState();
  }

  function closePage(id) {
    const el = $(id);
    if (!el || el.hidden || el.classList.contains("closing")) return;
    el.classList.add("closing");
    syncPushedShellState();
    el._closeTimer = setTimeout(() => {
      el.hidden = true;
      el.classList.remove("closing");
      el._closeTimer = null;
      syncPushedShellState();
    }, 240);
  }

  function createStackNav({ viewportId, backBtnId, backLabelId, titleId, rootView, sheetId, onEnter }) {
    const viewport = $(viewportId);
    const backBtn = $(backBtnId);
    const backLabel = backLabelId ? $(backLabelId) : null;
    const titleEl = $(titleId);
    let stack = [rootView];

    const getViewEl = (name) => viewport.querySelector(`.stack-view[data-view="${name}"]`);

    function applyClasses() {
      const top = stack[stack.length - 1];
      const prev = stack.length > 1 ? stack[stack.length - 2] : null;
      viewport.querySelectorAll(".stack-view").forEach((v) => {
        const name = v.dataset.view;
        v.classList.remove("active", "behind");
        if (name === top) v.classList.add("active");
        else if (name === prev) v.classList.add("behind");
      });
      const topEl = getViewEl(top);
      if (topEl && titleEl) titleEl.textContent = topEl.dataset.title || "";
      if (backBtn) backBtn.hidden = false;
      if (backLabel) {
        backLabel.textContent = prev ? getViewEl(prev)?.dataset.title || "Quay lại" : "Chat";
      }
      if (onEnter) onEnter(top);
    }

    function push(viewName) {
      if (stack[stack.length - 1] === viewName) return;
      stack.push(viewName);
      applyClasses();
    }

    function pop() {
      if (stack.length <= 1) {
        if (sheetId) closePage(sheetId);
        return false;
      }
      stack.pop();
      applyClasses();
      return true;
    }

    function reset(toView) {
      stack = toView && toView !== rootView ? [rootView, toView] : [rootView];
      applyClasses();
    }

    backBtn?.addEventListener("click", pop);
    viewport.querySelectorAll("[data-push]").forEach((btn) => {
      btn.addEventListener("click", () => push(btn.dataset.push));
    });

    return { push, pop, reset, current: () => stack[stack.length - 1] };
  }

  return {
    $,
    ICONS,
    uid,
    showToast,
    copyText,
    downloadBlob,
    autoResizeTextarea,
    showPage,
    closePage,
    createStackNav,
  };
})();
