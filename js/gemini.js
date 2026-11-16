(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const FILES_UPLOAD_URL = "https://generativelanguage.googleapis.com/upload/v1beta/files";
  const FILES_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
  const INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
  const POLL_INTERVAL_MS = 2500;
  const MAX_POLL_ATTEMPTS = 48; // ~2 minutes

  function sleepWithAbort(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) {
        reject(new DOMException("Request cancelled.", "AbortError"));
        return;
      }
      const timer = global.setTimeout(() => {
        if (signal) signal.removeEventListener("abort", onAbort);
        resolve();
      }, ms);

      function onAbort() {
        global.clearTimeout(timer);
        reject(new DOMException("Request cancelled.", "AbortError"));
      }

      if (signal) {
        signal.addEventListener("abort", onAbort, { once: true });
      }
    });
  }

  async function parseApiError(response, fallbackMessage) {
    try {
      const data = await response.json();
      if (data && data.error && data.error.message) {
        const code = data.error.code ? ` (${data.error.code})` : "";
        return `${data.error.message}${code}`;
      }
    } catch (_err) {
      // Ignore JSON parse errors on non-JSON error bodies
    }

    if (response.status === 401 || response.status === 403) {
      return "Your Gemini API key was rejected or lacks permission for this model/endpoint.";
    }
    if (response.status === 429) {
      return "Rate limit reached on the Gemini API. Please wait a moment and try again.";
    }
    return `${fallbackMessage} (HTTP ${response.status})`;
  }

  async function uploadPdfToFilesApi({ apiKey, file, onStatus, signal }) {
    if (!apiKey) {
      throw new Error("Missing Gemini API key.");
    }
    if (!file) {
      throw new Error("No PDF file selected.");
    }

    if (onStatus) onStatus("Starting PDF upload to Gemini Files API…");

    const startRes = await global.fetch(FILES_UPLOAD_URL, {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(file.size),
        "X-Goog-Upload-Header-Content-Type": "application/pdf",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        file: {
          display_name: file.name || "study-document.pdf",
        },
      }),
      signal,
    });

    if (!startRes.ok) {
      throw new Error(await parseApiError(startRes, "Failed to start PDF upload"));
    }

    const uploadUrl = startRes.headers.get("x-goog-upload-url");
    if (!uploadUrl) {
      throw new Error(
        "Could not read the upload URL header (x-goog-upload-url) from Gemini Files API. This may be blocked by browser CORS rules."
      );
    }

    if (onStatus) onStatus("Uploading PDF file bytes…");

    const uploadRes = await global.fetch(uploadUrl, {
      method: "POST",
      headers: {
        "X-Goog-Upload-Offset": "0",
        "X-Goog-Upload-Command": "upload, finalize",
      },
      body: file,
      signal,
    });

    if (!uploadRes.ok) {
      throw new Error(await parseApiError(uploadRes, "Failed to upload PDF bytes"));
    }

    const uploadData = await uploadRes.json();
    let fileInfo = uploadData.file || uploadData;

    if (!fileInfo || !fileInfo.name || !fileInfo.uri) {
      throw new Error("Gemini Files API returned incomplete file metadata.");
    }

    let attempts = 0;
    while (fileInfo.state === "PROCESSING") {
      if (attempts >= MAX_POLL_ATTEMPTS) {
        throw new Error("PDF processing timed out on Gemini Files API. Please try again.");
      }
      if (onStatus) onStatus("Gemini is processing the PDF…");
      await sleepWithAbort(POLL_INTERVAL_MS, signal);

      const checkRes = await global.fetch(`${FILES_BASE_URL}/${fileInfo.name}`, {
        method: "GET",
        headers: {
          "x-goog-api-key": apiKey,
        },
        signal,
      });

      if (!checkRes.ok) {
        throw new Error(await parseApiError(checkRes, "Failed while checking PDF processing state"));
      }

      const checkData = await checkRes.json();
      fileInfo = checkData.file || checkData;
      attempts += 1;
    }

    if (fileInfo.state === "FAILED") {
      throw new Error("Gemini failed to process this PDF file.");
    }

    return {
      resourceName: fileInfo.name,
      uri: fileInfo.uri,
      mimeType: fileInfo.mimeType || "application/pdf",
    };
  }

  async function deleteFileFromFilesApi({ apiKey, resourceName }) {
    if (!apiKey || !resourceName) return;
    try {
      await global.fetch(`${FILES_BASE_URL}/${resourceName}`, {
        method: "DELETE",
        headers: {
          "x-goog-api-key": apiKey,
        },
      });
    } catch (_err) {
      // Best-effort cleanup; uploaded files expire automatically in 48 hours.
    }
  }

  function extractTextFromInteraction(data) {
    if (!data) return "";
    let outputText = "";

    if (Array.isArray(data.steps)) {
      for (const step of data.steps) {
        if (step && step.type === "model_output" && Array.isArray(step.content)) {
          for (const block of step.content) {
            if (block && block.type === "text" && typeof block.text === "string") {
              outputText += block.text;
            }
          }
        }
      }
    } else if (Array.isArray(data.outputs)) {
      for (const output of data.outputs) {
        if (output && output.type === "text" && typeof output.text === "string") {
          outputText += output.text;
        }
      }
    }

    return outputText.trim();
  }

  async function generateSummaryFromFileUri({
    apiKey,
    model,
    systemInstruction,
    prompt,
    fileUri,
    signal,
  }) {
    const payload = {
      model,
      system_instruction: systemInstruction,
      input: [
        {
          type: "document",
          uri: fileUri,
          mime_type: "application/pdf",
        },
        {
          type: "text",
          text: prompt,
        },
      ],
      store: false,
    };

    const res = await global.fetch(INTERACTIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      throw new Error(await parseApiError(res, "Gemini summary generation failed"));
    }

    const data = await res.json();
    const summaryText = extractTextFromInteraction(data);

    if (!summaryText) {
      throw new Error("Gemini returned an empty response. Please try another prompt or model.");
    }

    return summaryText;
  }

  StudyApp.gemini = {
    uploadPdfToFilesApi,
    deleteFileFromFilesApi,
    generateSummaryFromFileUri,
    extractTextFromInteraction,
  };
})(window);
