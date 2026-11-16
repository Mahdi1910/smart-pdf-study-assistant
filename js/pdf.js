(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const MAX_PDF_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB Files API limit

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let value = bytes;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index += 1;
    }
    const decimals = index === 0 ? 0 : value >= 100 ? 0 : 1;
    return value.toFixed(decimals) + " " + units[index];
  }

  function validateFile(file) {
    if (!file) {
      return { valid: false, error: "Please select a PDF file first." };
    }

    const name = file.name || "";
    const isPdfExt = name.toLowerCase().endsWith(".pdf");
    const isPdfMime = file.type === "application/pdf";

    if (!isPdfExt && !isPdfMime) {
      return {
        valid: false,
        error: "Only PDF files are accepted. Please choose a .pdf file.",
      };
    }

    if (file.size === 0) {
      return {
        valid: false,
        error: "This PDF file appears to be empty (0 bytes).",
      };
    }

    if (file.size > MAX_PDF_BYTES) {
      return {
        valid: false,
        error: "This PDF is larger than the 2 GB Gemini Files API limit.",
      };
    }

    return {
      valid: true,
      error: null,
      fileName: name,
      sizeBytes: file.size,
      sizeLabel: formatBytes(file.size),
    };
  }

  StudyApp.pdf = {
    MAX_PDF_BYTES,
    formatBytes,
    validateFile,
  };
})(window);
