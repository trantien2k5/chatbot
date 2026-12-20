/* ==========================================================================
   src/services/followups.js — Dynamic AI-generated follow-up suggestion parser
   Zero hardcoded generic chips: AI emits <<GOI_Y: a | b | c>> in the same turn
   (0 extra API calls!), stripped cleanly from visible chat text even mid-stream.
   ========================================================================== */
window.FollowUps = (function () {
  // Parse & strip <<GOI_Y: ... | ... | ...>> and accidental trailing self-word-count like "(498 từ)"
  function extract(rawText, streaming = false) {
    let text = String(rawText || "");
    let suggestions = [];

    // Match full tag (tolerant of minor spacing or casing)
    const fullTagRe = /<<\s*GOI[_ ]?Y\s*:([\s\S]*?)>>/gi;
    let m;
    while ((m = fullTagRe.exec(text)) !== null) {
      const items = m[1]
        .split(/[|\n;]+/)
        .map((s) => s.replace(/^[-*•\d.)\s"]+/, "").replace(/["\s]+$/, "").trim())
        .filter((s) => s.length >= 3 && s.length <= 68);
      if (items.length) suggestions = items.slice(0, 3);
    }
    text = text.replace(fullTagRe, "");

    // During streaming, hide any partial opening tag at the end so raw syntax never flickers
    if (streaming) {
      text = text.replace(/<<(?:G(?:O(?:I(?:[_ ]?(?:Y(?:\s*:[\s\S]*)?)?)?)?)?)?$/i, "");
    } else {
      // Remove accidental unclosed tag if model truncated right inside it
      text = text.replace(/<<\s*GOI[_ ]?Y[\s\S]*$/i, "");
    }

    // Remove hallucinated trailing self-word-count lines e.g. "\n(498 từ)" or "\n**[Khoảng 500 từ]**"
    text = text.replace(/\n+\s*\*{0,2}[\[(]?\s*(?:khoảng|tổng|độ dài)?\s*~?\d{2,4}\s*từ\s*[\])]?\*{0,2}\s*$/i, "");

    return {
      cleanText: text.trimEnd(),
      suggestions,
    };
  }

  // Only used when rendering stored messages (uses real AI-extracted suggestions array; NO fixed generic fallback)
  function getForMessage(assistantMsg) {
    if (Array.isArray(assistantMsg?.suggestions) && assistantMsg.suggestions.length > 0) {
      return assistantMsg.suggestions.slice(0, 3).map((label) => ({
        label,
        prompt: label,
      }));
    }
    return [];
  }

  return { extract, getForMessage };
})();
