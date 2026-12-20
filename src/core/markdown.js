/* ==========================================================================
   markdown.js — Lightweight, safe XSS-escaped Markdown renderer
   ========================================================================== */
window.SimpleMarkdown = (function () {
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderInline(raw) {
    let s = escapeHtml(raw);
    // Inline code
    s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    // Bold + italic
    s = s.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
    // Bold
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Italic
    s = s.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    // Strikethrough
    s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    // Links (safe http/https only)
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }

  function isHrLine(line) {
    return /^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line);
  }

  function isTableStart(lines, idx) {
    return (
      idx + 1 < lines.length &&
      lines[idx].includes("|") &&
      /^\s*\|?\s*[-:]+(\s*\|\s*[-:]+)+\s*\|?\s*$/.test(lines[idx + 1])
    );
  }

  function render(md) {
    if (!md) return "";
    const text = String(md).replace(/\r\n/g, "\n");
    const lines = text.split("\n");
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block
      const fence = line.match(/^```(\w*)/);
      if (fence) {
        const lang = escapeHtml(fence[1] || "code");
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].startsWith("```")) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing fence
        const escapedCode = escapeHtml(codeLines.join("\n"));
        out.push(
          `<div class="code-block"><div class="code-header"><span>${lang}</span><button type="button" class="copy-code-btn" data-copy-code="1">Sao chép</button></div><pre><code>${escapedCode}</code></pre></div>`
        );
        continue;
      }

      // Horizontal rule (---, ***, ___)
      if (isHrLine(line)) {
        out.push(`<hr class="md-hr">`);
        i++;
        continue;
      }

      // Headings (h1..h6)
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        const level = Math.min(4, h[1].length);
        out.push(`<h${level}>${renderInline(h[2])}</h${level}>`);
        i++;
        continue;
      }

      // Blockquote
      if (line.startsWith(">")) {
        const qLines = [];
        while (i < lines.length && lines[i].startsWith(">")) {
          qLines.push(renderInline(lines[i].replace(/^>\s?/, "")));
          i++;
        }
        out.push(`<blockquote>${qLines.join("<br>")}</blockquote>`);
        continue;
      }

      // Markdown table
      if (isTableStart(lines, i)) {
        const parseRow = (row) =>
          row
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((c) => c.trim());
        const headers = parseRow(line);
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
          bodyRows.push(parseRow(lines[i]));
          i++;
        }
        const thead = `<thead><tr>${headers.map((c) => `<th>${renderInline(c)}</th>`).join("")}</tr></thead>`;
        const tbody = `<tbody>${bodyRows
          .map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody>`;
        out.push(`<table>${thead}${tbody}</table>`);
        continue;
      }

      // Unordered list
      if (/^\s*[-*•]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*•]\s+/, ""))}</li>`);
          i++;
        }
        out.push(`<ul>${items.join("")}</ul>`);
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
          i++;
        }
        out.push(`<ol>${items.join("")}</ol>`);
        continue;
      }

      // Blank line
      if (line.trim() === "") {
        i++;
        continue;
      }

      // Paragraph (collect consecutive plain lines)
      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() !== "" &&
        !lines[i].startsWith("```") &&
        !isHrLine(lines[i]) &&
        !/^(#{1,6})\s+/.test(lines[i]) &&
        !lines[i].startsWith(">") &&
        !/^\s*[-*•]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !isTableStart(lines, i)
      ) {
        pLines.push(renderInline(lines[i]));
        i++;
      }
      out.push(`<p>${pLines.join("<br>")}</p>`);
    }

    return out.join("");
  }

  return { render, escapeHtml };
})();
