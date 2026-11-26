(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const KEYS = {
    API_KEY: "spsa_api_key",
    SELECTED_MODEL: "spsa_selected_model",
    PRESETS: "spsa_presets",
    SELECTED_PRESET_ID: "spsa_selected_preset_id",
    BASE_URL: "spsa_base_url",
    UPLOAD_METHOD: "spsa_upload_method",
    MCQ_PRESETS: "spsa_mcq_presets",
    SELECTED_MCQ_PRESET_ID: "spsa_selected_mcq_preset_id",
    MCQ_QUESTION_COUNT: "spsa_mcq_question_count",
  };

  function getString(key, fallback) {
    try {
      const value = global.localStorage.getItem(key);
      return value !== null ? value : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function setString(key, value) {
    try {
      global.localStorage.setItem(key, String(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function getJson(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function setJson(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function remove(key) {
    try {
      global.localStorage.removeItem(key);
      return true;
    } catch (_err) {
      return false;
    }
  }

  StudyApp.storage = {
    KEYS,
    getString,
    setString,
    getJson,
    setJson,
    remove,
  };
})(window);
