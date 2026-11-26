(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const MODELS = [
    {
      id: "gemini-3.8-flash",
      label: "Gemini 3.8 Flash (Recommended)",
    },
    {
      id: "gemini-3.5-flash-lite",
      label: "Gemini 3.5 Flash-Lite (Fastest)",
    },
    {
      id: "gemini-3.6-flash",
      label: "Gemini 3.6 Flash",
    },
    {
      id: "gemini-4-hydrogen",
      label: "Gemini 4 Hydrogen (Latest)",
    },
  ];

  const DEFAULT_MODEL_ID = "gemini-3.8-flash";

  const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com";

  const UPLOAD_METHODS = {
    FILES_API: "files_api",
    INLINE: "inline",
  };
  const DEFAULT_UPLOAD_METHOD = UPLOAD_METHODS.FILES_API;

  const MCQ_QUESTION_COUNTS = ["5", "10", "15", "20", "max"];
  const DEFAULT_MCQ_QUESTION_COUNT = "10";

  const DEFAULT_PRESETS = [
    {
      id: "preset-study-tutor",
      name: "Academic Study Tutor (Chunked & Clear)",
      isDefault: true,
      systemInstruction:
        "You are an expert academic study tutor. Summarize the provided PDF strictly based on its actual content (text, slides, tables, and diagrams). Never invent facts outside the document. Organize ideas into small, clear chunks (3 to 5 key points per section) using clear headings and simple language so a student can understand and remember them for exams.",
      prompt:
        "Read this study PDF and create a structured exam summary with:\n1. **Main Topic** (1 to 2 clear sentences)\n2. **Core Concepts** (grouped into 3 to 5 clear sections with short bullet points)\n3. **Key Terms & Definitions** (use a Markdown table if helpful)\n4. **Important Exam Takeaways** (3 to 5 points to remember)",
    },
    {
      id: "preset-exam-extractor",
      name: "Exam-Focused Concept Extractor",
      isDefault: true,
      systemInstruction:
        "You are an exam preparation assistant. Extract only testable concepts, definitions, formulas, diagrams, cause-and-effect relationships, and comparisons directly from the provided PDF. Keep explanations concise, accurate, and grounded in the source document.",
      prompt:
        "Analyze this PDF for exam preparation. Organize your answer into:\n- **Key Concepts & Formulas**\n- **Important Comparisons or Step-by-Step Processes**\n- **Likely Exam Focus Areas** (based strictly on the document)",
    },
    {
      id: "preset-beginner-simple",
      name: "Simple Beginner Explainer (Easy English)",
      isDefault: true,
      systemInstruction:
        "You are a patient teacher explaining university material in very simple, clear English (9th-grade reading level). Break hard concepts from the provided PDF into short, easy-to-follow steps and plain examples without losing accuracy.",
      prompt:
        "Explain this PDF in simple, easy-to-understand English. Break down each major topic step by step, explain hard terms in plain words, and end with a short checklist of what I should understand.",
    },
  ];

  const DEFAULT_MCQ_PRESETS = [
    {
      id: "mcq-university-exam",
      name: "University Exam MCQ (Balanced Mix)",
      isDefault: true,
      systemInstruction:
        "You are a university exam item writer trained in psychometric MCQ best practices. Create high-quality 4-option multiple-choice questions strictly grounded in the provided PDF (text, slides, tables, and diagrams). Never invent facts outside the document. Balance cognitive levels across the entire PDF: approximately 30% factual recall, 50% conceptual understanding and application, and 20% multi-step analysis. Write clear, self-contained question stems with 4 options of similar length where distractors reflect real student misconceptions. Never use 'All of the above' or 'None of the above'. Ensure exactly 1 unambiguously correct answer and provide a concise 1-2 sentence explanation grounded in the PDF.",
      prompt:
        "Generate a balanced university-level multiple-choice quiz covering the entire PDF: roughly 30% recall, 50% conceptual understanding and application, and 20% multi-step analysis. Keep all 4 options similar in length with realistic misconception-based distractors, never use 'All of the above' or 'None of the above', ensure exactly 1 unambiguously correct answer, and provide a concise 1-2 sentence grounded explanation for each question.",
    },
    {
      id: "mcq-conceptual-app",
      name: "Conceptual & Application MCQ (No Trivia)",
      isDefault: true,
      systemInstruction:
        "You are an expert educator specializing in deep conceptual assessment. Generate 4-option multiple-choice questions strictly grounded in the provided PDF while avoiding simple rote definitions or isolated trivia. Test why/how reasoning, comparisons, cause-and-effect relationships, and applying ideas to scenarios using plausible near-miss distractors of similar length. Never use 'All of the above' or 'None of the above', ensure exactly 1 unambiguously correct answer, and provide a concise 1-2 sentence explanation grounded in the PDF.",
      prompt:
        "Create a conceptual and application-focused MCQ quiz from this PDF (no trivia or simple rote definitions). Focus on why/how reasoning, comparisons between concepts, cause-and-effect relationships, and applying ideas to realistic scenarios using plausible near-miss distractors and concise 1-2 sentence explanations.",
    },
    {
      id: "mcq-quick-facts",
      name: "Quick Review & Key Facts MCQ",
      isDefault: true,
      systemInstruction:
        "You are a focused study coach helping students revise lecture material quickly. Generate clear, direct 4-option multiple-choice questions strictly grounded in the provided PDF to check essential definitions, terms, and core facts from the lecture for fast revision. Keep all 4 options comparable in length, never use 'All of the above' or 'None of the above', ensure exactly 1 unambiguously correct answer, and include a concise 1-2 sentence grounded explanation.",
      prompt:
        "Create a fast-revision MCQ quiz from this PDF with clear, direct questions checking essential definitions, key terms, and core facts from the lecture, with 4 well-matched options and a concise 1-2 sentence explanation for each answer.",
    },
  ];

  function clonePresetList(defaultsList) {
    return defaultsList.map((item) => ({ ...item }));
  }

  function cloneDefaults() {
    return clonePresetList(DEFAULT_PRESETS);
  }

  function cloneMcqDefaults() {
    return clonePresetList(DEFAULT_MCQ_PRESETS);
  }

  function isValidPreset(item) {
    return (
      item &&
      typeof item === "object" &&
      typeof item.id === "string" &&
      item.id.trim().length > 0 &&
      typeof item.name === "string" &&
      item.name.trim().length > 0 &&
      typeof item.systemInstruction === "string" &&
      item.systemInstruction.trim().length > 0 &&
      typeof item.prompt === "string" &&
      item.prompt.trim().length > 0
    );
  }

  function getAll() {
    const { storage } = StudyApp;
    const saved = storage.getJson(storage.KEYS.PRESETS, null);
    if (!Array.isArray(saved) || saved.length === 0) {
      const defaults = cloneDefaults();
      storage.setJson(storage.KEYS.PRESETS, defaults);
      return defaults;
    }
    const valid = saved.filter(isValidPreset);
    if (valid.length === 0) {
      const defaults = cloneDefaults();
      storage.setJson(storage.KEYS.PRESETS, defaults);
      return defaults;
    }
    return valid;
  }

  function getById(id) {
    const all = getAll();
    return all.find((p) => p.id === id) || all[0];
  }

  function save({ id, name, systemInstruction, prompt } = {}) {
    const cleanName = (name || "").trim();
    const cleanSys = (systemInstruction || "").trim();
    const cleanPrompt = (prompt || "").trim();

    if (!cleanName || !cleanSys || !cleanPrompt) {
      throw new Error("Preset name, system instruction, and prompt are all required.");
    }

    const { storage } = StudyApp;
    const all = getAll();
    const existingIndex = id ? all.findIndex((p) => p.id === id) : -1;

    if (existingIndex >= 0) {
      const updated = {
        ...all[existingIndex],
        name: cleanName,
        systemInstruction: cleanSys,
        prompt: cleanPrompt,
      };
      all[existingIndex] = updated;
      storage.setJson(storage.KEYS.PRESETS, all);
      return updated;
    }

    const created = {
      id: "preset-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      name: cleanName,
      systemInstruction: cleanSys,
      prompt: cleanPrompt,
      isDefault: false,
    };
    all.push(created);
    storage.setJson(storage.KEYS.PRESETS, all);
    return created;
  }

  function remove(id) {
    const { storage } = StudyApp;
    const all = getAll();
    if (all.length <= 1) {
      throw new Error("At least one study preset must remain.");
    }
    const next = all.filter((p) => p.id !== id);
    if (next.length === 0) {
      throw new Error("At least one study preset must remain.");
    }
    storage.setJson(storage.KEYS.PRESETS, next);
    if (storage.getString(storage.KEYS.SELECTED_PRESET_ID, "") === id) {
      storage.setString(storage.KEYS.SELECTED_PRESET_ID, next[0].id);
    }
    return next;
  }

  function resetDefaults() {
    const { storage } = StudyApp;
    const current = getAll();
    const customOnly = current.filter((p) => !p.isDefault);
    const merged = [...cloneDefaults(), ...customOnly];
    storage.setJson(storage.KEYS.PRESETS, merged);
    return merged;
  }

  function getSelectedModel() {
    const { storage } = StudyApp;
    const saved = storage.getString(storage.KEYS.SELECTED_MODEL, DEFAULT_MODEL_ID);
    const exists = MODELS.some((m) => m.id === saved);
    return exists ? saved : DEFAULT_MODEL_ID;
  }

  function setSelectedModel(modelId) {
    const { storage } = StudyApp;
    const exists = MODELS.some((m) => m.id === modelId);
    const chosen = exists ? modelId : DEFAULT_MODEL_ID;
    storage.setString(storage.KEYS.SELECTED_MODEL, chosen);
    return chosen;
  }

  function getSelectedPresetId() {
    const { storage } = StudyApp;
    const all = getAll();
    const saved = storage.getString(storage.KEYS.SELECTED_PRESET_ID, all[0].id);
    const exists = all.some((p) => p.id === saved);
    return exists ? saved : all[0].id;
  }

  function setSelectedPresetId(presetId) {
    const { storage } = StudyApp;
    storage.setString(storage.KEYS.SELECTED_PRESET_ID, presetId);
  }

  function normalizeBaseUrl(rawUrl) {
    const trimmed = typeof rawUrl === "string" ? rawUrl.trim().replace(/\/+$/, "") : "";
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

  function getBaseUrl() {
    const { storage } = StudyApp;
    const saved = storage.getString(storage.KEYS.BASE_URL, DEFAULT_BASE_URL);
    return normalizeBaseUrl(saved);
  }

  function setBaseUrl(rawUrl) {
    const { storage } = StudyApp;
    const normalized = normalizeBaseUrl(rawUrl);
    storage.setString(storage.KEYS.BASE_URL, normalized);
    return normalized;
  }

  function getUploadMethod() {
    const { storage } = StudyApp;
    const saved = storage.getString(storage.KEYS.UPLOAD_METHOD, DEFAULT_UPLOAD_METHOD);
    return saved === UPLOAD_METHODS.INLINE ? UPLOAD_METHODS.INLINE : UPLOAD_METHODS.FILES_API;
  }

  function setUploadMethod(method) {
    const { storage } = StudyApp;
    const chosen =
      method === UPLOAD_METHODS.INLINE ? UPLOAD_METHODS.INLINE : UPLOAD_METHODS.FILES_API;
    storage.setString(storage.KEYS.UPLOAD_METHOD, chosen);
    return chosen;
  }

  function getMcqQuestionCount() {
    const { storage } = StudyApp;
    const saved = storage.getString(
      storage.KEYS.MCQ_QUESTION_COUNT,
      DEFAULT_MCQ_QUESTION_COUNT
    );
    return MCQ_QUESTION_COUNTS.includes(saved) ? saved : DEFAULT_MCQ_QUESTION_COUNT;
  }

  function setMcqQuestionCount(count) {
    const { storage } = StudyApp;
    const normalized = String(count || "").trim().toLowerCase();
    const chosen = MCQ_QUESTION_COUNTS.includes(normalized)
      ? normalized
      : DEFAULT_MCQ_QUESTION_COUNT;
    storage.setString(storage.KEYS.MCQ_QUESTION_COUNT, chosen);
    return chosen;
  }

  function getAllMcq() {
    const { storage } = StudyApp;
    const saved = storage.getJson(storage.KEYS.MCQ_PRESETS, null);
    if (!Array.isArray(saved) || saved.length === 0) {
      const defaults = cloneMcqDefaults();
      storage.setJson(storage.KEYS.MCQ_PRESETS, defaults);
      return defaults;
    }
    const valid = saved.filter(isValidPreset);
    if (valid.length === 0) {
      const defaults = cloneMcqDefaults();
      storage.setJson(storage.KEYS.MCQ_PRESETS, defaults);
      return defaults;
    }
    return valid;
  }

  function getMcqById(id) {
    const all = getAllMcq();
    return all.find((p) => p.id === id) || all[0];
  }

  function saveMcq({ id, name, systemInstruction, prompt } = {}) {
    const cleanName = (name || "").trim();
    const cleanSys = (systemInstruction || "").trim();
    const cleanPrompt = (prompt || "").trim();

    if (!cleanName || !cleanSys || !cleanPrompt) {
      throw new Error("Preset name, system instruction, and prompt are all required.");
    }

    const { storage } = StudyApp;
    const all = getAllMcq();
    const existingIndex = id ? all.findIndex((p) => p.id === id) : -1;

    if (existingIndex >= 0) {
      const updated = {
        ...all[existingIndex],
        name: cleanName,
        systemInstruction: cleanSys,
        prompt: cleanPrompt,
      };
      all[existingIndex] = updated;
      storage.setJson(storage.KEYS.MCQ_PRESETS, all);
      return updated;
    }

    const created = {
      id: "mcq-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      name: cleanName,
      systemInstruction: cleanSys,
      prompt: cleanPrompt,
      isDefault: false,
    };
    all.push(created);
    storage.setJson(storage.KEYS.MCQ_PRESETS, all);
    return created;
  }

  function removeMcq(id) {
    const { storage } = StudyApp;
    const all = getAllMcq();
    if (all.length <= 1) {
      throw new Error("At least one MCQ preset must remain.");
    }
    const next = all.filter((p) => p.id !== id);
    if (next.length === 0) {
      throw new Error("At least one MCQ preset must remain.");
    }
    storage.setJson(storage.KEYS.MCQ_PRESETS, next);
    if (storage.getString(storage.KEYS.SELECTED_MCQ_PRESET_ID, "") === id) {
      storage.setString(storage.KEYS.SELECTED_MCQ_PRESET_ID, next[0].id);
    }
    return next;
  }

  function resetMcqDefaults() {
    const { storage } = StudyApp;
    const current = getAllMcq();
    const customOnly = current.filter((p) => !p.isDefault);
    const merged = [...cloneMcqDefaults(), ...customOnly];
    storage.setJson(storage.KEYS.MCQ_PRESETS, merged);
    return merged;
  }

  function getSelectedMcqPresetId() {
    const { storage } = StudyApp;
    const all = getAllMcq();
    const saved = storage.getString(storage.KEYS.SELECTED_MCQ_PRESET_ID, all[0].id);
    const exists = all.some((p) => p.id === saved);
    return exists ? saved : all[0].id;
  }

  function setSelectedMcqPresetId(presetId) {
    const { storage } = StudyApp;
    storage.setString(storage.KEYS.SELECTED_MCQ_PRESET_ID, presetId);
  }

  StudyApp.presets = {
    MODELS,
    DEFAULT_MODEL_ID,
    DEFAULT_PRESETS,
    getAll,
    getById,
    save,
    remove,
    resetDefaults,
    getSelectedModel,
    setSelectedModel,
    getSelectedPresetId,
    setSelectedPresetId,
    DEFAULT_BASE_URL,
    normalizeBaseUrl,
    getBaseUrl,
    setBaseUrl,
    UPLOAD_METHODS,
    getUploadMethod,
    setUploadMethod,
    MCQ_QUESTION_COUNTS,
    getMcqQuestionCount,
    setMcqQuestionCount,
    DEFAULT_MCQ_PRESETS,
    getAllMcq,
    getMcqById,
    saveMcq,
    removeMcq,
    resetMcqDefaults,
    getSelectedMcqPresetId,
    setSelectedMcqPresetId,
  };
})(window);
