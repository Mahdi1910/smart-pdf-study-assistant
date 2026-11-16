(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const MODELS = [
    {
      id: "gemini-3.8-flash",
      label: "Gemini 3.8 Flash (Balanced — Recommended)",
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
      label: "Gemini 4 Hydrogen (Latest Reasoning)",
    },
  ];

  const DEFAULT_MODEL_ID = "gemini-3.8-flash";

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

  function cloneDefaults() {
    return DEFAULT_PRESETS.map((item) => ({ ...item }));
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

  function save({ id, name, systemInstruction, prompt }) {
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
  };
})(window);
