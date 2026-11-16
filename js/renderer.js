(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  function renderMarkdown(container, markdownText) {
    if (!container) return;
    const text = typeof markdownText === "string" ? markdownText : "";

    if (!text.trim()) {
      container.textContent = "";
      return;
    }

    if (
      typeof global.marked !== "undefined" &&
      typeof global.marked.parse === "function" &&
      typeof global.DOMPurify !== "undefined" &&
      typeof global.DOMPurify.sanitize === "function"
    ) {
      const rawHtml = global.marked.parse(text, {
        gfm: true,
        breaks: true,
      });
      const safeHtml = global.DOMPurify.sanitize(rawHtml, {
        USE_PROFILES: { html: true },
      });
      container.innerHTML = safeHtml;
      return;
    }

    // Safe text fallback if local vendor files are somehow missing
    container.textContent = "";
    const pre = global.document.createElement("pre");
    pre.className = "fallback-text";
    pre.textContent = text;
    container.appendChild(pre);
  }

  StudyApp.renderer = {
    renderMarkdown,
  };
})(window);
