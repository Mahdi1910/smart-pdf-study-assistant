(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB Gemini PDF limit
  const MAX_INLINE_PDF_BYTES = 20 * 1024 * 1024; // 20 MB Gemini inline request limit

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
        error: "This PDF is larger than the 50 MB Gemini PDF limit.",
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

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("Please select a valid PDF file."));
        return;
      }
      const ReaderCtor =
        global.FileReader || (typeof FileReader !== "undefined" ? FileReader : null);
      if (!ReaderCtor) {
        reject(new Error("FileReader is not available in this environment."));
        return;
      }
      const reader = new ReaderCtor();
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        const prefixMatch = /^data:[^;]*;base64,/i.exec(result);
        if (prefixMatch) {
          resolve(result.slice(prefixMatch[0].length));
          return;
        }
        const commaIndex = result.indexOf(",");
        if (commaIndex !== -1) {
          resolve(result.slice(commaIndex + 1));
          return;
        }
        reject(new Error("Failed to encode PDF file to Base64."));
      };
      reader.onerror = () => {
        reject(reader.error || new Error("Failed to read the PDF file."));
      };
      reader.readAsDataURL(file);
    });
  }

  StudyApp.pdf = {
    MAX_PDF_BYTES,
    MAX_INLINE_PDF_BYTES,
    formatBytes,
    validateFile,
    fileToBase64,
  };
})(window);
