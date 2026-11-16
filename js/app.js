(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const state = {
    currentView: "study", // "study" | "settings"
    stage: "upload", // "upload" | "ready" | "loading" | "result"
    selectedFile: null,
    selectedFileLabel: "",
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

    // Only show setup banner on Study view when API key is missing
    const banner = el("api-setup-banner");
    if (banner) {
      banner.hidden = !isStudy || Boolean(getApiKey());
    }
  }

  function setStage(stageName) {
    state.stage = stageName;
    const isUpload = stageName === "upload";

    el("stage-upload").hidden = !isUpload;
    el("stage-studio").hidden = isUpload;

    el("canvas-file-card-wrap").hidden = stageName !== "ready";
    el("summary-loading-state").hidden = stageName !== "loading";
    el("summary-result-wrap").hidden = stageName !== "result";

    const studioCanvas = el("studio-drop-canvas");
    if (studioCanvas) {
      studioCanvas.style.justifyContent = stageName === "result" ? "flex-start" : "center";
    }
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

  function summarizePromptHint(preset) {
    const clean = (preset.prompt || "")
      .replace(/[*_`#>]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length <= 68) return clean;
    return clean.slice(0, 65) + "...";
  }

  function populatePresetsUi() {
    const select = el("preset-select");
    const cardsContainer = el("preset-cards-list");
    const allPresets = StudyApp.presets.getAll();
    const selectedId = StudyApp.presets.getSelectedPresetId();

    select.textContent = "";
    cardsContainer.textContent = "";

    for (const preset of allPresets) {
      // Sync hidden select
      const option = global.document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.name;
      if (preset.id === selectedId) {
        option.selected = true;
      }
      select.appendChild(option);

      // Render iLovePDF-style clickable radio card
      const isSelected = preset.id === selectedId;
      const cardBtn = global.document.createElement("button");
      cardBtn.type = "button";
      cardBtn.className = "option-card" + (isSelected ? " is-selected" : "");
      cardBtn.setAttribute("role", "radio");
      cardBtn.setAttribute("aria-checked", String(isSelected));
      cardBtn.dataset.presetId = preset.id;

      const radio = global.document.createElement("span");
      radio.className = "option-radio";
      radio.setAttribute("aria-hidden", "true");

      const textWrap = global.document.createElement("span");
      textWrap.className = "option-card-text";

      const title = global.document.createElement("span");
      title.className = "option-card-title";
      title.textContent = preset.name;

      const desc = global.document.createElement("span");
      desc.className = "option-card-desc";
      desc.textContent = summarizePromptHint(preset);

      textWrap.appendChild(title);
      textWrap.appendChild(desc);

      cardBtn.appendChild(radio);
      cardBtn.appendChild(textWrap);

      cardBtn.addEventListener("click", () => {
        StudyApp.presets.setSelectedPresetId(preset.id);
        populatePresetsUi();
        renderSettingsPresetsList();
      });

      cardsContainer.appendChild(cardBtn);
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
      useBtn.className = "btn-outline btn-compact";
      useBtn.textContent = preset.id === activeId ? "Active" : "Use";
      useBtn.disabled = preset.id === activeId;
      useBtn.addEventListener("click", () => {
        StudyApp.presets.setSelectedPresetId(preset.id);
        populatePresetsUi();
        renderSettingsPresetsList();
      });

      const editBtn = global.document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn-outline btn-compact";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => {
        startEditingPreset(preset);
      });

      const deleteBtn = global.document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn-ghost-danger btn-compact";
      deleteBtn.textContent = "Delete";
      deleteBtn.disabled = all.length <= 1;
      deleteBtn.addEventListener("click", () => {
        try {
          StudyApp.presets.remove(preset.id);
          if (el("preset-edit-id").value === preset.id) {
            resetPresetForm();
          }
          populatePresetsUi();
          renderSettingsPresetsList();
          showAlert(el("preset-form-status"), "Preset deleted.", "success");
        } catch (err) {
          showAlert(el("preset-form-status"), err.message, "error");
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

  function showAlert(targetEl, message, type) {
    if (!targetEl) return;
    targetEl.textContent = message;
    targetEl.className = "inline-alert" + (type ? " is-" + type : "");
    targetEl.hidden = false;
  }

  function hideAlert(targetEl) {
    if (!targetEl) return;
    targetEl.hidden = true;
    targetEl.textContent = "";
  }

  function handleSelectedFile(file) {
    hideAlert(el("file-error-msg"));
    hideAlert(el("study-status-box"));

    const check = StudyApp.pdf.validateFile(file);
    if (!check.valid) {
      showAlert(el("file-error-msg"), check.error, "error");
      if (state.stage !== "upload") {
        showAlert(el("study-status-box"), check.error, "error");
      }
      return;
    }

    if (state.cachedUpload && state.cachedUpload.resourceName) {
      const apiKey = getApiKey();
      StudyApp.gemini.deleteFileFromFilesApi({
        apiKey,
        resourceName: state.cachedUpload.resourceName,
      });
    }

    state.selectedFile = file;
    state.selectedFileLabel = check.sizeLabel;
    state.cachedUpload = null;
    state.lastRawMarkdown = "";

    el("file-name-text").textContent = check.fileName;
    el("file-size-text").textContent = check.sizeLabel;
    setGenerateButtonLabel("Generate Summary");
    setStage("ready");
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
    state.selectedFileLabel = "";
    state.cachedUpload = null;
    state.lastRawMarkdown = "";
    el("pdf-file-input").value = "";
    hideAlert(el("study-status-box"));
    hideAlert(el("file-error-msg"));
    setGenerateButtonLabel("Generate Summary");
    setStage("upload");
  }

  function setGenerateButtonLabel(labelText) {
    const btn = el("generate-btn");
    const span = btn.querySelector("span:first-child");
    if (span) {
      span.textContent = labelText;
    }
  }

  function setLoadingState(loading, statusText) {
    state.isGenerating = loading;
    el("generate-btn").disabled = loading;
    el("cancel-btn").hidden = !loading;
    el("clear-pdf-btn").disabled = loading;

    if (loading) {
      setGenerateButtonLabel("Generating…");
      el("summary-loading-text").textContent = statusText || "Working on your PDF…";
      setStage("loading");
    }
  }

  async function handleGenerateSummary() {
    if (state.isGenerating) return;
    hideAlert(el("study-status-box"));

    const apiKey = getApiKey();
    if (!apiKey) {
      syncApiKeyUi();
      showAlert(el("study-status-box"), "Please save your Gemini API key at the top first.", "warning");
      el("setup-api-key").focus();
      return;
    }

    if (!state.selectedFile) {
      setStage("upload");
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
      StudyApp.renderer.renderMarkdown(el("summary-output"), markdownSummary);
      el("summary-meta").textContent = `${state.selectedFile.name} • ${modelId} • ${preset.name}`;

      setLoadingState(false);
      setGenerateButtonLabel("Regenerate Summary");
      setStage("result");
      showAlert(el("study-status-box"), "Summary ready.", "success");
    } catch (err) {
      setLoadingState(false);
      if (state.lastRawMarkdown) {
        setGenerateButtonLabel("Regenerate Summary");
        setStage("result");
      } else {
        setGenerateButtonLabel("Generate Summary");
        setStage("ready");
      }

      if (err && err.name === "AbortError") {
        showAlert(el("study-status-box"), "Summary generation cancelled.", "warning");
      } else {
        showAlert(
          el("study-status-box"),
          err.message || "Something went wrong while generating the summary.",
          "error"
        );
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

  function bindDropTarget(targetEl) {
    if (!targetEl) return;
    targetEl.addEventListener("dragover", (event) => {
      event.preventDefault();
      targetEl.classList.add("is-dragover");
    });
    targetEl.addEventListener("dragleave", () => {
      targetEl.classList.remove("is-dragover");
    });
    targetEl.addEventListener("drop", (event) => {
      event.preventDefault();
      targetEl.classList.remove("is-dragover");
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) handleSelectedFile(file);
    });
  }

  function bindEvents() {
    el("nav-study-btn").addEventListener("click", () => switchView("study"));
    el("brand-home-btn").addEventListener("click", () => switchView("study"));
    el("nav-settings-btn").addEventListener("click", () => switchView("settings"));
    el("manage-presets-link").addEventListener("click", () => switchView("settings"));
    el("back-to-study-btn").addEventListener("click", () => switchView("study"));

    // Setup Banner (Option A)
    el("setup-toggle-key-btn").addEventListener("click", () => {
      togglePasswordInput(el("setup-api-key"), el("setup-toggle-key-btn"));
    });

    el("setup-key-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const errEl = el("setup-key-error");
      if (!saveApiKey(el("setup-api-key").value)) {
        showAlert(errEl, "Please paste a non-empty Gemini API key.", "error");
        el("setup-api-key").focus();
        return;
      }
      hideAlert(errEl);
      el("setup-api-key").value = "";
      syncApiKeyUi();
    });

    // PDF Upload + Drag-and-Drop
    el("pdf-file-input").addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (file) handleSelectedFile(file);
    });
    bindDropTarget(el("drop-zone"));
    bindDropTarget(el("studio-drop-canvas"));

    // Keyboard activation for <label role="button">
    global.document.querySelectorAll('label[role="button"]').forEach((lbl) => {
      lbl.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          el("pdf-file-input").click();
        }
      });
    });

    el("clear-pdf-btn").addEventListener("click", clearSelectedFile);

    // Model & Preset Selectors
    el("model-select").addEventListener("change", (event) => {
      StudyApp.presets.setSelectedModel(event.target.value);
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
        showAlert(el("study-status-box"), "Could not copy automatically. Please copy manually.", "warning");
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
        showAlert(statusEl, "Please enter a valid non-empty Gemini API key.", "error");
        return;
      }
      syncApiKeyUi();
      showAlert(statusEl, "API key saved in local browser storage.", "success");
    });

    el("clear-key-btn").addEventListener("click", () => {
      StudyApp.storage.remove(StudyApp.storage.KEYS.API_KEY);
      el("settings-api-key").value = "";
      syncApiKeyUi();
      showAlert(el("settings-key-status"), "Saved API key cleared.", "success");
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
        populatePresetsUi();
        renderSettingsPresetsList();
        showAlert(
          statusEl,
          (editId ? "Updated preset: " : "Created preset: ") + saved.name,
          "success"
        );
      } catch (err) {
        showAlert(statusEl, err.message, "error");
      }
    });

    el("cancel-edit-preset-btn").addEventListener("click", () => {
      resetPresetForm();
      hideAlert(el("preset-form-status"));
    });

    el("reset-presets-btn").addEventListener("click", () => {
      StudyApp.presets.resetDefaults();
      resetPresetForm();
      populatePresetsUi();
      renderSettingsPresetsList();
      showAlert(
        el("preset-form-status"),
        "Built-in presets restored (custom presets kept).",
        "success"
      );
    });
  }

  function init() {
    syncApiKeyUi();
    populateModels();
    populatePresetsUi();
    renderSettingsPresetsList();
    setStage("upload");
    bindEvents();
  }

  global.document.addEventListener("DOMContentLoaded", init);
})(window);
