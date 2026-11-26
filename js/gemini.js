(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com";
  const POLL_INTERVAL_MS = 2500;
  const MAX_POLL_ATTEMPTS = 48; // ~2 minutes

  const MCQ_RESPONSE_SCHEMA = {
    type: "object",
    properties: {
      quizTitle: { type: "string" },
      questions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            question: { type: "string" },
            options: { type: "array", items: { type: "string" } },
            correctIndex: { type: "integer" },
            explanation: { type: "string" },
          },
          required: ["question", "options", "correctIndex", "explanation"],
        },
      },
    },
    required: ["questions"],
  };

  function resolveBaseUrl(baseUrl) {
    const trimmed = typeof baseUrl === "string" ? baseUrl.trim().replace(/\/+$/, "") : "";
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
      return DEFAULT_BASE_URL;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return DEFAULT_BASE_URL;
      }
      return parsed.origin + parsed.pathname.replace(/\/+$/, "");
    } catch (_err) {
      return DEFAULT_BASE_URL;
    }
  }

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

  async function uploadPdfToFilesApi({ apiKey, baseUrl, file, onStatus, signal }) {
    if (!apiKey) {
      throw new Error("Missing Gemini API key.");
    }
    if (!file) {
      throw new Error("No PDF file selected.");
    }

    const base = resolveBaseUrl(baseUrl);
    const filesUploadUrl = `${base}/upload/v1beta/files`;

    if (onStatus) onStatus("Starting PDF upload to Gemini Files API…");

    const startRes = await global.fetch(filesUploadUrl, {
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

      const cleanFileName = String(fileInfo.name).replace(/^\/+/, "");
      const checkRes = await global.fetch(`${base}/v1beta/${cleanFileName}`, {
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

  async function deleteFileFromFilesApi({ apiKey, baseUrl, resourceName }) {
    if (!apiKey || !resourceName) return;
    const base = resolveBaseUrl(baseUrl);
    const cleanResourceName = String(resourceName).replace(/^\/+/, "");
    try {
      await global.fetch(`${base}/v1beta/${cleanResourceName}`, {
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

  async function postInteraction({ apiKey, baseUrl, payload, errorMessage, signal }) {
    const base = resolveBaseUrl(baseUrl);
    const res = await global.fetch(`${base}/v1beta/interactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      throw new Error(await parseApiError(res, errorMessage));
    }

    const data = await res.json();
    const outputText = extractTextFromInteraction(data);

    if (!outputText) {
      throw new Error("Gemini returned an empty response. Please try another prompt or model.");
    }

    return outputText;
  }

  async function generateSummaryFromFileUri({
    apiKey,
    baseUrl,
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

    return postInteraction({
      apiKey,
      baseUrl,
      payload,
      errorMessage: "Gemini summary generation failed",
      signal,
    });
  }

  async function generateSummaryInline({
    apiKey,
    baseUrl,
    model,
    systemInstruction,
    prompt,
    base64Data,
    signal,
  }) {
    if (!base64Data) {
      throw new Error("Missing inline PDF base64 data.");
    }

    const payload = {
      model,
      system_instruction: systemInstruction,
      input: [
        {
          type: "document",
          data: base64Data,
          mime_type: "application/pdf",
        },
        {
          type: "text",
          text: prompt,
        },
      ],
      store: false,
    };

    return postInteraction({
      apiKey,
      baseUrl,
      payload,
      errorMessage: "Gemini summary generation failed",
      signal,
    });
  }

  function buildMcqPrompt(prompt, questionCount) {
    const basePrompt = typeof prompt === "string" ? prompt.trim() : "";
    const normalizedCount = String(questionCount ?? "10").trim().toLowerCase();

    let countInstruction;
    if (normalizedCount === "max") {
      countInstruction =
        "Generate as many distinct, high-quality 4-option MCQs as the document genuinely supports across all topics (without padding or repeating).";
    } else {
      const parsed = Number.parseInt(normalizedCount, 10);
      const exactCount = Number.isInteger(parsed) && parsed > 0 ? parsed : 10;
      countInstruction = `Generate exactly ${exactCount} distinct 4-option MCQs.`;
    }

    return basePrompt ? `${basePrompt}\n\n${countInstruction}` : countInstruction;
  }

  function parseMcqResponse(rawText) {
    if (typeof rawText !== "string" || !rawText.trim()) {
      throw new Error("Gemini returned an empty quiz response.");
    }

    let cleaned = rawText.trim();
    const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (fenceMatch) {
      cleaned = fenceMatch[1].trim();
    }

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (_err) {
      throw new Error("Failed to parse MCQ quiz JSON from Gemini response.");
    }

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      !Array.isArray(parsed.questions) ||
      parsed.questions.length === 0
    ) {
      throw new Error("Quiz response did not include a non-empty questions array.");
    }

    const questions = [];
    let firstError = "";

    for (const item of parsed.questions) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        if (!firstError) firstError = "Invalid question entry in quiz response.";
        continue;
      }

      const questionText = typeof item.question === "string" ? item.question.trim() : "";
      if (!questionText) {
        if (!firstError) firstError = "MCQ question text is missing or empty.";
        continue;
      }

      if (!Array.isArray(item.options) || item.options.length !== 4) {
        if (!firstError) firstError = "Each MCQ question must have exactly 4 string options.";
        continue;
      }

      const normalizedOptions = [];
      let optionsValid = true;
      for (const opt of item.options) {
        if (typeof opt !== "string" || !opt.trim()) {
          optionsValid = false;
          break;
        }
        normalizedOptions.push(opt.trim());
      }
      if (!optionsValid) {
        if (!firstError) firstError = "Each MCQ option must be a non-empty string.";
        continue;
      }

      if (
        !Number.isInteger(item.correctIndex) ||
        item.correctIndex < 0 ||
        item.correctIndex > 3
      ) {
        if (!firstError) firstError = "MCQ correctIndex must be an integer between 0 and 3.";
        continue;
      }

      const explanationText = typeof item.explanation === "string" ? item.explanation.trim() : "";

      questions.push({
        question: questionText,
        options: normalizedOptions,
        correctIndex: item.correctIndex,
        explanation: explanationText,
      });
    }

    if (questions.length === 0) {
      throw new Error(firstError || "Quiz response contained no valid 4-option questions.");
    }

    const quizTitle =
      typeof parsed.quizTitle === "string" && parsed.quizTitle.trim()
        ? parsed.quizTitle.trim()
        : "Practice Quiz";

    return {
      quizTitle,
      questions,
    };
  }

  async function generateMcqQuiz({
    apiKey,
    baseUrl,
    model,
    systemInstruction,
    prompt,
    questionCount,
    fileUri,
    base64Data,
    signal,
  }) {
    let documentBlock;
    if (fileUri) {
      documentBlock = {
        type: "document",
        uri: fileUri,
        mime_type: "application/pdf",
      };
    } else if (base64Data) {
      documentBlock = {
        type: "document",
        data: base64Data,
        mime_type: "application/pdf",
      };
    } else {
      throw new Error("Missing PDF document input (fileUri or base64Data).");
    }

    const payload = {
      model,
      system_instruction: systemInstruction,
      input: [
        documentBlock,
        {
          type: "text",
          text: buildMcqPrompt(prompt, questionCount),
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: MCQ_RESPONSE_SCHEMA,
      },
      store: false,
    };

    const rawText = await postInteraction({
      apiKey,
      baseUrl,
      payload,
      errorMessage: "Gemini MCQ quiz generation failed",
      signal,
    });

    return parseMcqResponse(rawText);
  }

  StudyApp.gemini = {
    DEFAULT_BASE_URL,
    MCQ_RESPONSE_SCHEMA,
    resolveBaseUrl,
    uploadPdfToFilesApi,
    deleteFileFromFilesApi,
    generateSummaryFromFileUri,
    generateSummaryInline,
    generateMcqQuiz,
    parseMcqResponse,
    extractTextFromInteraction,
  };
})(window);
