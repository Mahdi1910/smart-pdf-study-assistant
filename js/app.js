(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const state = {
    currentView: "study",
    selectedFile: null,
    cachedUpload: null, // { fileName, fileSize, resourceName, uri }
    isGenerating: false,
    abortController: null,
    lastRawMarkdown: "",
  };

  function el(id) {
    return global.document.getElementById(id);
  }

  function getApiKey() {
    return StudyApp.storage.getString(StudyApp.storage.KEYS.API_KEY, "").trim();
  }

  function saveApiKey(rawKey) {
    const clean = (rawKey || "").trim();
    if (!clean) return false;
    StudyApp.storage.setString(StudyApp.storage.KEYS.API_KEY, clean);
    return true;
  }

  function syncApiKeyUi() {
    const key = getApiKey();
    const banner = el("api-setup-banner");
    const settingsInput = el("settings-api-key");

    if (banner) {
      banner.hidden = Boolean(key);
    }
    if (settingsInput && settingsInput.value !== key) {
      settingsInput.value = key;
    }
  }

  function switchView(viewName) {
    state.currentView = viewName === "settings" ? "settings" : "study";
    const isStudy = state.currentView === "study";

    el("study-view").hidden = !isStudy;
    el("settings-view").hidden = isStudy;

    el("nav-study-btn").classList.toggle("is-active", isStudy);
    el("nav-study-btn").setAttribute("aria-pressed", String(isStudy));

    el("nav-settings-btn").classList.toggle("is-active", !isStudy);
    el("nav-settings-btn").setAttribute("aria-pressed", String(!isStudy));
  }

  function populateModels() {
    const select = el("model-select");
    const selectedId = StudyApp.presets.getSelectedModel();
    select.textContent = "";

    for (const model of StudyApp.presets.MODELS) {
      const option = global.document.createElement("option");
      option.value = model.id;
      option.textContent = model.label;
      if (model.id === selectedId) {
        option.selected = true;
      }
      select.appendChild(option);
    }
  }

  function populatePresetsDropdown() {
    const select = el("preset-select");
    const allPresets = StudyApp.presets.getAll();
    const selectedId = StudyApp.presets.getSelectedPresetId();
    select.textContent = "";

    for (const preset of allPresets) {
      const option = global.document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.name;
      if (preset.id === selectedId) {
        option.selected = true;
      }
      select.appendChild(option);
    }

    updatePresetPreview();
  }

  function updatePresetPreview() {
    const presetId = el("preset-select").value || StudyApp.presets.getSelectedPresetId();
    const preset = StudyApp.presets.getById(presetId);
    if (!preset) return;
    el("preview-system-text").textContent = preset.systemInstruction;
    el("preview-prompt-text").textContent = preset.prompt;
  }

  function renderSettingsPresetsList() {
    const list = el("presets-list");
    const all = StudyApp.presets.getAll();
    const activeId = StudyApp.presets.getSelectedPresetId();
    list.textContent = "";

    for (const preset of all) {
      const li = global.document.createElement("li");
      li.className = "preset-item" + (preset.id === activeId ? " is-selected" : "");

      const info = global.document.createElement("div");
      info.className = "preset-item-info";

      const title = global.document.createElement("span");
      title.className = "preset-item-title";
      title.textContent = preset.name;
      info.appendChild(title);

      const badge = global.document.createElement("span");
      badge.className = "preset-badge";
      badge.textContent = preset.isDefault ? "Built-in Preset" : "Custom Preset";
      info.appendChild(badge);

      const actions = global.document.createElement("div");
      actions.className = "preset-item-actions";

      const useBtn = global.document.createElement("button");
      useBtn.type = "button";
      useBtn.className = "btn btn-secondary btn-compact";
      useBtn.textContent = preset.id === activeId ? "Active" : "Use";
      useBtn.disabled = preset.id === activeId;
      useBtn.addEventListener("click", () => {
        StudyApp.presets.setSelectedPresetId(preset.id);
        populatePresetsDropdown();
        renderSettingsPresetsList();
      });

      const editBtn = global.document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-secondary btn-compact";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => {
        startEditingPreset(preset);
      });

      const deleteBtn = global.document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-danger-outline btn-compact";
      deleteBtn.textContent = "Delete";
      deleteBtn.disabled = all.length <= 1;
      deleteBtn.addEventListener("click", () => {
        try {
          StudyApp.presets.remove(preset.id);
          if (el("preset-edit-id").value === preset.id) {
            resetPresetForm();
          }
          populatePresetsDropdown();
          renderSettingsPresetsList();
          showFieldStatus(el("preset-form-status"), "Preset deleted.", "success");
        } catch (err) {
          showFieldStatus(el("preset-form-status"), err.message, "error");
        }
      });

      actions.appendChild(useBtn);
      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      li.appendChild(info);
      li.appendChild(actions);
      list.appendChild(li);
    }
  }

  function startEditingPreset(preset) {
    el("preset-edit-id").value = preset.id;
    el("preset-form-heading").textContent = "Edit Preset: " + preset.name;
    el("preset-name-input").value = preset.name;
    el("preset-system-input").value = preset.systemInstruction;
    el("preset-prompt-input").value = preset.prompt;
    el("save-preset-btn").textContent = "Update Preset";
    el("cancel-edit-preset-btn").hidden = false;
    el("preset-form-status").hidden = true;
    el("preset-name-input").focus();
  }

  function resetPresetForm() {
    el("preset-edit-id").value = "";
    el("preset-form-heading").textContent = "Add New Preset";
    el("preset-name-input").value = "";
    el("preset-system-input").value = "";
    el("preset-prompt-input").value = "";
    el("save-preset-btn").textContent = "Save Preset";
    el("cancel-edit-preset-btn").hidden = true;
  }

  function showFieldStatus(targetEl, message, type) {
    if (!targetEl) return;
    targetEl.textContent = message;
    targetEl.className = "field-status" + (type ? " is-" + type : "");
    targetEl.hidden = false;
  }

  function showStudyStatus(message, type) {
    const box = el("study-status-box");
    box.textContent = message;
    box.className = "status-banner" + (type ? " is-" + type : "");
    box.hidden = false;
  }

  function hideStudyStatus() {
    const box = el("study-status-box");
    box.hidden = true;
    box.textContent = "";
  }

  function handleSelectedFile(file) {
    const errorEl = el("file-error-msg");
    errorEl.hidden = true;
    hideStudyStatus();

    const check = StudyApp.pdf.validateFile(file);
    if (!check.valid) {
      errorEl.textContent = check.error;
      errorEl.hidden = false;
      return;
    }

    // Clear previous cached Gemini Files API URI when switching PDFs
    if (state.cachedUpload && state.cachedUpload.resourceName) {
      const apiKey = getApiKey();
      StudyApp.gemini.deleteFileFromFilesApi({
        apiKey,
        resourceName: state.cachedUpload.resourceName,
      });
    }

    state.selectedFile = file;
    state.cachedUpload = null;

    el("file-name-text").textContent = check.fileName;
    el("file-size-text").textContent = check.sizeLabel;
    el("file-info-bar").hidden = false;
  }

  function clearSelectedFile() {
    if (state.cachedUpload && state.cachedUpload.resourceName) {
      const apiKey = getApiKey();
      StudyApp.gemini.deleteFileFromFilesApi({
        apiKey,
        resourceName: state.cachedUpload.resourceName,
      });
    }
    state.selectedFile = null;
    state.cachedUpload = null;
    el("pdf-file-input").value = "";
    el("file-info-bar").hidden = true;
    el("file-error-msg").hidden = true;
  }

  function setLoadingState(loading, statusText) {
    state.isGenerating = loading;
    el("generate-btn").disabled = loading;
    el("generate-btn").textContent = loading ? "Generating…" : "Generate Summary";
    el("cancel-btn").hidden = !loading;
    el("clear-pdf-btn").disabled = loading;

    if (loading) {
      el("summary-empty-state").hidden = true;
      el("summary-output").hidden = true;
      el("copy-summary-btn").hidden = true;
      el("summary-loading-state").hidden = false;
      el("summary-loading-text").textContent = statusText || "Working on your PDF…";
    } else {
      el("summary-loading-state").hidden = true;
    }
  }

  async function handleGenerateSummary() {
    if (state.isGenerating) return;
    hideStudyStatus();

    const apiKey = getApiKey();
    if (!apiKey) {
      syncApiKeyUi();
      showStudyStatus("Please enter and save your Gemini API key first.", "warning");
      el("setup-api-key").focus();
      return;
    }

    if (!state.selectedFile) {
      showStudyStatus("Please upload a PDF file first.", "warning");
      return;
    }

    const modelId = el("model-select").value || StudyApp.presets.DEFAULT_MODEL_ID;
    const presetId = el("preset-select").value || StudyApp.presets.getSelectedPresetId();
    const preset = StudyApp.presets.getById(presetId);

    const controller = new AbortController();
    state.abortController = controller;
    setLoadingState(true, "Preparing PDF upload…");

    try {
      let uploadResult = state.cachedUpload;
      const isSameFile =
        uploadResult &&
        uploadResult.fileName === state.selectedFile.name &&
        uploadResult.fileSize === state.selectedFile.size;

      if (!isSameFile) {
        uploadResult = await StudyApp.gemini.uploadPdfToFilesApi({
          apiKey,
          file: state.selectedFile,
          onStatus: (msg) => {
            el("summary-loading-text").textContent = msg;
          },
          signal: controller.signal,
        });
        state.cachedUpload = {
          ...uploadResult,
          fileName: state.selectedFile.name,
          fileSize: state.selectedFile.size,
        };
      }

      el("summary-loading-text").textContent = "Generating study summary with " + modelId + "…";

      const markdownSummary = await StudyApp.gemini.generateSummaryFromFileUri({
        apiKey,
        model: modelId,
        systemInstruction: preset.systemInstruction,
        prompt: preset.prompt,
        fileUri: uploadResult.uri,
        signal: controller.signal,
      });

      state.lastRawMarkdown = markdownSummary;
      const outputEl = el("summary-output");
      StudyApp.renderer.renderMarkdown(outputEl, markdownSummary);

      setLoadingState(false);
      el("summary-empty-state").hidden = true;
      outputEl.hidden = false;
      el("copy-summary-btn").hidden = false;
      el("summary-meta").textContent = `${state.selectedFile.name} • ${modelId} • ${preset.name}`;
      el("summary-meta").hidden = false;
      showStudyStatus("Summary generated successfully.", "success");
    } catch (err) {
      setLoadingState(false);
      if (state.lastRawMarkdown) {
        el("summary-output").hidden = false;
        el("copy-summary-btn").hidden = false;
      } else {
        el("summary-empty-state").hidden = false;
      }

      if (err && err.name === "AbortError") {
        showStudyStatus("Summary generation was cancelled.", "warning");
      } else {
        showStudyStatus(err.message || "Something went wrong while generating the summary.", "error");
      }
    } finally {
      state.abortController = null;
    }
  }

  function togglePasswordInput(inputEl, buttonEl) {
    const isHidden = inputEl.type === "password";
    inputEl.type = isHidden ? "text" : "password";
    buttonEl.textContent = isHidden ? "Hide" : "Show";
  }

  function bindEvents() {
    el("nav-study-btn").addEventListener("click", () => switchView("study"));
    el("nav-settings-btn").addEventListener("click", () => switchView("settings"));
    el("manage-presets-link").addEventListener("click", () => switchView("settings"));

    // Setup Banner (Option A)
    el("setup-toggle-key-btn").addEventListener("click", () => {
      togglePasswordInput(el("setup-api-key"), el("setup-toggle-key-btn"));
    });

    el("setup-key-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const errEl = el("setup-key-error");
      const value = el("setup-api-key").value;
      if (!saveApiKey(value)) {
        errEl.textContent = "Please paste a non-empty Gemini API key.";
        errEl.hidden = false;
        el("setup-api-key").focus();
        return;
      }
      errEl.hidden = true;
      el("setup-api-key").value = "";
      syncApiKeyUi();
      showStudyStatus("API key saved locally. You can upload a PDF now.", "success");
    });

    // PDF File Input & Drag-and-Drop
    el("pdf-file-input").addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (file) handleSelectedFile(file);
    });

    const dropZone = el("drop-zone");
    dropZone.addEventListener("dragover", (event) => {
      event.preventDefault();
      dropZone.classList.add("is-dragover");
    });
    dropZone.addEventListener("dragleave", () => {
      dropZone.classList.remove("is-dragover");
    });
    dropZone.addEventListener("drop", (event) => {
      event.preventDefault();
      dropZone.classList.remove("is-dragover");
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) handleSelectedFile(file);
    });

    el("clear-pdf-btn").addEventListener("click", clearSelectedFile);

    // Model & Preset Selectors
    el("model-select").addEventListener("change", (event) => {
      StudyApp.presets.setSelectedModel(event.target.value);
    });

    el("preset-select").addEventListener("change", (event) => {
      StudyApp.presets.setSelectedPresetId(event.target.value);
      updatePresetPreview();
      renderSettingsPresetsList();
    });

    // Generate, Cancel & Copy
    el("generate-btn").addEventListener("click", handleGenerateSummary);
    el("cancel-btn").addEventListener("click", () => {
      if (state.abortController) {
        state.abortController.abort();
      }
    });

    el("copy-summary-btn").addEventListener("click", async () => {
      if (!state.lastRawMarkdown) return;
      const btn = el("copy-summary-btn");
      try {
        await global.navigator.clipboard.writeText(state.lastRawMarkdown);
        btn.textContent = "Copied!";
        global.setTimeout(() => {
          btn.textContent = "Copy Markdown";
        }, 1800);
      } catch (_err) {
        showStudyStatus("Could not copy automatically. Please select and copy the text.", "warning");
      }
    });

    // Settings API Key Form
    el("settings-toggle-key-btn").addEventListener("click", () => {
      togglePasswordInput(el("settings-api-key"), el("settings-toggle-key-btn"));
    });

    el("settings-key-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const statusEl = el("settings-key-status");
      if (!saveApiKey(el("settings-api-key").value)) {
        showFieldStatus(statusEl, "Please enter a valid non-empty Gemini API key.", "error");
        return;
      }
      syncApiKeyUi();
      showFieldStatus(statusEl, "API key saved in local browser storage.", "success");
    });

    el("clear-key-btn").addEventListener("click", () => {
      StudyApp.storage.remove(StudyApp.storage.KEYS.API_KEY);
      el("settings-api-key").value = "";
      syncApiKeyUi();
      showFieldStatus(el("settings-key-status"), "Saved API key cleared.", "success");
    });

    // Settings Presets Form
    el("preset-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const statusEl = el("preset-form-status");
      const editId = el("preset-edit-id").value;

      try {
        const saved = StudyApp.presets.save({
          id: editId || null,
          name: el("preset-name-input").value,
          systemInstruction: el("preset-system-input").value,
          prompt: el("preset-prompt-input").value,
        });
        StudyApp.presets.setSelectedPresetId(saved.id);
        resetPresetForm();
        populatePresetsDropdown();
        renderSettingsPresetsList();
        showFieldStatus(
          statusEl,
          (editId ? "Updated preset: " : "Created preset: ") + saved.name,
          "success"
        );
      } catch (err) {
        showFieldStatus(statusEl, err.message, "error");
      }
    });

    el("cancel-edit-preset-btn").addEventListener("click", () => {
      resetPresetForm();
      el("preset-form-status").hidden = true;
    });

    el("reset-presets-btn").addEventListener("click", () => {
      StudyApp.presets.resetDefaults();
      resetPresetForm();
      populatePresetsDropdown();
      renderSettingsPresetsList();
      showFieldStatus(
        el("preset-form-status"),
        "Built-in presets restored (custom presets kept).",
        "success"
      );
    });
  }

  function init() {
    syncApiKeyUi();
    populateModels();
    populatePresetsDropdown();
    renderSettingsPresetsList();
    bindEvents();
  }

  global.document.addEventListener("DOMContentLoaded", init);
})(window);
