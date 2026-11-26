(function (global) {
  "use strict";

  const StudyApp = (global.StudyApp = global.StudyApp || {});

  const MCQ_LETTERS = ["A", "B", "C", "D"];

  const state = {
    currentView: "study", // "study" | "settings"
    studyMode: "summary", // "summary" | "quiz"
    stage: "upload", // "upload" | "ready" | "loading" | "result"
    settingsPresetCategory: "summary", // "summary" | "mcq"
    selectedFile: null,
    selectedFileLabel: "",
    cachedUpload: null, // { fileName, fileSize, baseUrl, resourceName, uri }
    isGenerating: false,
    abortController: null,
    lastRawMarkdown: "",
    lastQuizData: null, // { quizTitle, questions }
    lastQuizMeta: null, // { modelId, presetName }
    quizAnswers: {}, // { [questionIdx]: optionIdx }
    quizSubmitted: false,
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
      banner.hidden = state.currentView !== "study" || Boolean(key);
    }
    if (settingsInput && settingsInput.value !== key) {
      settingsInput.value = key;
    }
  }

  function syncBaseUrlUi(baseUrl) {
    const resolved = baseUrl || StudyApp.presets.getBaseUrl();
    const studioInput = el("studio-base-url");
    const settingsInput = el("settings-base-url");

    if (studioInput && studioInput.value !== resolved) {
      studioInput.value = resolved;
    }
    if (settingsInput && settingsInput.value !== resolved) {
      settingsInput.value = resolved;
    }
  }

  function isValidBaseUrlInput(rawUrl) {
    const trimmed = typeof rawUrl === "string" ? rawUrl.trim() : "";
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
      return false;
    }
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch (_err) {
      return false;
    }
  }

  function updateBaseUrl(rawUrl) {
    const prevBaseUrl = StudyApp.presets.getBaseUrl();
    const nextBaseUrl = StudyApp.presets.setBaseUrl(rawUrl);
    syncBaseUrlUi(nextBaseUrl);
    if (nextBaseUrl !== prevBaseUrl) {
      state.cachedUpload = null;
    }
    return nextBaseUrl;
  }

  function syncUploadMethodUi() {
    const method = StudyApp.presets.getUploadMethod();
    const settingsSelect = el("settings-upload-method");
    const modeNote = el("studio-upload-mode-note");

    if (settingsSelect && settingsSelect.value !== method) {
      settingsSelect.value = method;
    }
    if (modeNote) {
      modeNote.textContent =
        method === StudyApp.presets.UPLOAD_METHODS.INLINE
          ? "Upload: Inline Base64"
          : "Upload: v1beta Files API";
    }
  }

  function populateQuizCountUi() {
    const select = el("quiz-count-select");
    if (!select) return;
    select.value = StudyApp.presets.getMcqQuestionCount();
  }

  function updateNavUi() {
    const isStudyView = state.currentView === "study";
    const isQuiz = state.studyMode === "quiz";

    const navStudyBtn = el("nav-study-btn");
    const navQuizBtn = el("nav-quiz-btn");
    const navSettingsBtn = el("nav-settings-btn");

    const studyActive = isStudyView && !isQuiz;
    const quizActive = isStudyView && isQuiz;
    const settingsActive = !isStudyView;

    navStudyBtn.classList.toggle("is-active", studyActive);
    navStudyBtn.setAttribute("aria-pressed", String(studyActive));

    navQuizBtn.classList.toggle("is-active", quizActive);
    navQuizBtn.setAttribute("aria-pressed", String(quizActive));

    navSettingsBtn.classList.toggle("is-active", settingsActive);
    navSettingsBtn.setAttribute("aria-pressed", String(settingsActive));
  }

  function switchView(viewName) {
    state.currentView = viewName === "settings" ? "settings" : "study";
    const isStudy = state.currentView === "study";

    el("study-view").hidden = !isStudy;
    el("settings-view").hidden = isStudy;

    updateNavUi();
    syncApiKeyUi();
  }

  function setGenerateButtonLabel(labelText) {
    const btn = el("generate-btn");
    const span = btn.querySelector("span:first-child");
    if (span) {
      span.textContent = labelText;
    }
  }

  function getIdleGenerateLabel() {
    if (state.studyMode === "quiz") {
      return state.lastQuizData ? "Regenerate Quiz" : "Generate MCQ Quiz";
    }
    return state.lastRawMarkdown ? "Regenerate Summary" : "Generate Summary";
  }

  function setStage(stageName) {
    state.stage = stageName;
    const isUpload = stageName === "upload";
    const isResult = stageName === "result";
    const isQuiz = state.studyMode === "quiz";

    el("stage-upload").hidden = !isUpload;
    el("stage-studio").hidden = isUpload;

    el("canvas-file-card-wrap").hidden = stageName !== "ready";
    el("summary-loading-state").hidden = stageName !== "loading";
    el("summary-result-wrap").hidden = !(isResult && !isQuiz);
    el("quiz-result-wrap").hidden = !(isResult && isQuiz);

    const studioCanvas = el("studio-drop-canvas");
    if (studioCanvas) {
      studioCanvas.style.justifyContent = isResult ? "flex-start" : "center";
    }
  }

  function syncModeCopyAndControls() {
    const isQuiz = state.studyMode === "quiz";
    const studyView = el("study-view");
    const heroTitle = el("hero-title");
    const heroSubtitle = el("hero-subtitle");
    const sidebarTitle = el("sidebar-options-title");
    const quizCountSection = el("quiz-count-section");
    const presetCardsList = el("preset-cards-list");
    const presetSectionLabel = presetCardsList
      ? presetCardsList.parentElement.querySelector(".sidebar-label")
      : null;
    const backToStudyBtn = el("back-to-study-btn");

    if (studyView) {
      studyView.setAttribute(
        "aria-label",
        isQuiz ? "Create Multiple Choice Quiz" : "Summarize Study PDF"
      );
    }
    if (heroTitle) {
      heroTitle.textContent = isQuiz ? "Create Multiple Choice Quiz" : "Summarize Study PDF";
    }
    if (heroSubtitle) {
      heroSubtitle.textContent = isQuiz
        ? "Upload your lecture slides, class notes, or textbook chapter and test yourself with a graded multiple-choice quiz."
        : "Upload your lecture slides, class notes, or textbook chapter and turn it into a clear study summary.";
    }
    if (sidebarTitle) {
      sidebarTitle.textContent = isQuiz ? "Quiz Options" : "Study Options";
    }
    if (presetSectionLabel) {
      presetSectionLabel.textContent = isQuiz ? "Quiz Preset" : "Study Preset";
    }
    if (presetCardsList) {
      presetCardsList.setAttribute("aria-label", isQuiz ? "Quiz Preset" : "Study Preset");
    }
    if (quizCountSection) {
      quizCountSection.hidden = !isQuiz;
    }
    if (backToStudyBtn) {
      backToStudyBtn.textContent = isQuiz
        ? "\u2190 Back to Quizzes (MCQ)"
        : "\u2190 Back to Summarize PDF";
    }
  }

  function switchStudyMode(mode) {
    if (state.isGenerating) return;
    const nextMode = mode === "quiz" ? "quiz" : "summary";
    state.studyMode = nextMode;

    switchView("study");
    hideAlert(el("study-status-box"));
    syncModeCopyAndControls();
    populatePresetsUi();

    if (!state.selectedFile) {
      setGenerateButtonLabel(getIdleGenerateLabel());
      setStage("upload");
      return;
    }

    const hasModeResult = nextMode === "quiz" ? Boolean(state.lastQuizData) : Boolean(state.lastRawMarkdown);
    setGenerateButtonLabel(getIdleGenerateLabel());
    setStage(hasModeResult ? "result" : "ready");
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

  function getPresetsApiForMode(mode) {
    if (mode === "quiz" || mode === "mcq") {
      return {
        getAll: StudyApp.presets.getAllMcq,
        getById: StudyApp.presets.getMcqById,
        save: StudyApp.presets.saveMcq,
        remove: StudyApp.presets.removeMcq,
        resetDefaults: StudyApp.presets.resetMcqDefaults,
        getSelectedId: StudyApp.presets.getSelectedMcqPresetId,
        setSelectedId: StudyApp.presets.setSelectedMcqPresetId,
      };
    }
    return {
      getAll: StudyApp.presets.getAll,
      getById: StudyApp.presets.getById,
      save: StudyApp.presets.save,
      remove: StudyApp.presets.remove,
      resetDefaults: StudyApp.presets.resetDefaults,
      getSelectedId: StudyApp.presets.getSelectedPresetId,
      setSelectedId: StudyApp.presets.setSelectedPresetId,
    };
  }

  function populatePresetsUi() {
    const api = getPresetsApiForMode(state.studyMode);
    const select = el("preset-select");
    const cardsContainer = el("preset-cards-list");
    const allPresets = api.getAll();
    const selectedId = api.getSelectedId();

    select.textContent = "";
    cardsContainer.textContent = "";

    for (const preset of allPresets) {
      const option = global.document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.name;
      if (preset.id === selectedId) {
        option.selected = true;
      }
      select.appendChild(option);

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
        api.setSelectedId(preset.id);
        populatePresetsUi();
        renderSettingsPresetsList();
      });

      cardsContainer.appendChild(cardBtn);
    }

    updatePresetPreview();
  }

  function updatePresetPreview() {
    const api = getPresetsApiForMode(state.studyMode);
    const presetId = el("preset-select").value || api.getSelectedId();
    const preset = api.getById(presetId);
    if (!preset) return;
    el("preview-system-text").textContent = preset.systemInstruction;
    el("preview-prompt-text").textContent = preset.prompt;
  }

  function setSettingsPresetCategory(category) {
    state.settingsPresetCategory = category === "mcq" ? "mcq" : "summary";
    const isMcq = state.settingsPresetCategory === "mcq";

    const summaryTab = el("presets-tab-summary");
    const mcqTab = el("presets-tab-mcq");
    if (summaryTab) {
      summaryTab.classList.toggle("is-active", !isMcq);
      summaryTab.setAttribute("aria-selected", String(!isMcq));
    }
    if (mcqTab) {
      mcqTab.classList.toggle("is-active", isMcq);
      mcqTab.setAttribute("aria-selected", String(isMcq));
    }

    resetPresetForm();
    hideAlert(el("preset-form-status"));
    renderSettingsPresetsList();
  }

  function renderSettingsPresetsList() {
    const api = getPresetsApiForMode(state.settingsPresetCategory);
    const list = el("presets-list");
    const all = api.getAll();
    const activeId = api.getSelectedId();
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
        api.setSelectedId(preset.id);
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
          api.remove(preset.id);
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
    const isMcq = state.settingsPresetCategory === "mcq";
    el("preset-edit-id").value = "";
    el("preset-form-heading").textContent = isMcq ? "Add New MCQ Preset" : "Add New Preset";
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

  function scrollToTopOnMobile() {
    if (global.innerWidth < 900 && typeof global.scrollTo === "function") {
      global.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function clearRenderedOutputs() {
    const summaryOutput = el("summary-output");
    if (summaryOutput) summaryOutput.textContent = "";
    const summaryMeta = el("summary-meta");
    if (summaryMeta) summaryMeta.textContent = "";

    const quizList = el("quiz-questions-list");
    if (quizList) quizList.textContent = "";
    const scoreBanner = el("quiz-score-banner");
    if (scoreBanner) {
      scoreBanner.hidden = true;
      scoreBanner.className = "quiz-score-banner";
      scoreBanner.textContent = "";
    }
    const retakeBtn = el("retake-quiz-btn");
    if (retakeBtn) retakeBtn.hidden = true;
    const submitBar = el("quiz-submit-bar");
    if (submitBar) submitBar.hidden = false;
  }

  function handleSelectedFile(file) {
    if (state.isGenerating) {
      showAlert(
        el("study-status-box"),
        "Please cancel the current request before loading a new PDF.",
        "warning"
      );
      return;
    }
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
        baseUrl: state.cachedUpload.baseUrl || StudyApp.presets.getBaseUrl(),
        resourceName: state.cachedUpload.resourceName,
      });
    }

    state.selectedFile = file;
    state.selectedFileLabel = check.sizeLabel;
    state.cachedUpload = null;
    state.lastRawMarkdown = "";
    state.lastQuizData = null;
    state.lastQuizMeta = null;
    state.quizAnswers = {};
    state.quizSubmitted = false;
    clearRenderedOutputs();

    el("file-name-text").textContent = check.fileName;
    el("file-size-text").textContent = check.sizeLabel;
    setGenerateButtonLabel(getIdleGenerateLabel());
    setStage("ready");
  }

  function clearSelectedFile() {
    if (state.cachedUpload && state.cachedUpload.resourceName) {
      const apiKey = getApiKey();
      StudyApp.gemini.deleteFileFromFilesApi({
        apiKey,
        baseUrl: state.cachedUpload.baseUrl || StudyApp.presets.getBaseUrl(),
        resourceName: state.cachedUpload.resourceName,
      });
    }
    state.selectedFile = null;
    state.selectedFileLabel = "";
    state.cachedUpload = null;
    state.lastRawMarkdown = "";
    state.lastQuizData = null;
    state.lastQuizMeta = null;
    state.quizAnswers = {};
    state.quizSubmitted = false;
    clearRenderedOutputs();

    el("pdf-file-input").value = "";
    hideAlert(el("study-status-box"));
    hideAlert(el("file-error-msg"));
    setGenerateButtonLabel(getIdleGenerateLabel());
    setStage("upload");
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

  function updateQuizProgress() {
    const total = state.lastQuizData ? state.lastQuizData.questions.length : 0;
    let answered = 0;
    for (let i = 0; i < total; i += 1) {
      if (Number.isInteger(state.quizAnswers[i])) {
        answered += 1;
      }
    }
    const progressEl = el("quiz-progress-text");
    if (progressEl) {
      progressEl.textContent = "Answered " + answered + " of " + total;
    }
  }

  function renderQuizExam(quizData, meta) {
    const titlePill = el("quiz-title-pill");
    const metaEl = el("quiz-meta");
    const scoreBanner = el("quiz-score-banner");
    const questionsList = el("quiz-questions-list");
    const submitBar = el("quiz-submit-bar");
    const retakeBtn = el("retake-quiz-btn");

    if (titlePill) {
      titlePill.textContent = quizData.quizTitle || "MCQ Quiz";
    }
    if (metaEl && meta) {
      const fileName = state.selectedFile ? state.selectedFile.name : "PDF";
      metaEl.textContent =
        fileName + " • " + meta.modelId + " • " + meta.presetName + " • " + quizData.questions.length + " Qs";
    }
    if (scoreBanner) {
      scoreBanner.hidden = true;
      scoreBanner.className = "quiz-score-banner";
      scoreBanner.textContent = "";
    }
    if (retakeBtn) { 
      retakeBtn.hidden = true;
    }
    if (submitBar) {
      submitBar.hidden = false;
    }

    questionsList.textContent = "";

    quizData.questions.forEach((q, qIdx) => {
      const card = global.document.createElement("article");
      card.className = "quiz-question-card";
      card.dataset.questionIndex = String(qIdx);

      const header = global.document.createElement("div");
      header.className = "quiz-question-header";

      const title = global.document.createElement("h3");
      title.className = "quiz-question-title";

      const numSpan = global.document.createElement("span");
      numSpan.className = "quiz-question-number";
      numSpan.textContent = "Q" + (qIdx + 1) + ".";

      title.appendChild(numSpan);
      title.appendChild(global.document.createTextNode(q.question));

      const badge = global.document.createElement("span");
      badge.className = "quiz-question-badge";
      badge.hidden = true;

      header.appendChild(title);
      header.appendChild(badge);

      const optionsList = global.document.createElement("div");
      optionsList.className = "quiz-options-list";

      q.options.forEach((optText, optIdx) => {
        const row = global.document.createElement("div");
        row.className = "quiz-option-row";
        row.dataset.optionIndex = String(optIdx);

        const label = global.document.createElement("label");
        label.className = "quiz-option-label";

        const radio = global.document.createElement("input");
        radio.type = "radio";
        radio.name = "quiz-q-" + qIdx;
        radio.value = String(optIdx);
        radio.addEventListener("change", () => {
          if (state.quizSubmitted) return;
          state.quizAnswers[qIdx] = optIdx;
          updateQuizProgress();
        });

        const letterSpan = global.document.createElement("span");
        letterSpan.className = "quiz-option-letter";
        letterSpan.textContent = MCQ_LETTERS[optIdx] || String(optIdx + 1);

        const textSpan = global.document.createElement("span");
        textSpan.className = "quiz-option-text";
        textSpan.textContent = optText;

        label.appendChild(radio);
        label.appendChild(letterSpan);
        label.appendChild(textSpan);
        row.appendChild(label);
        optionsList.appendChild(row);
      });

      const explanation = global.document.createElement("div");
      explanation.className = "quiz-explanation";
      explanation.hidden = true;

      card.appendChild(header);
      card.appendChild(optionsList);
      card.appendChild(explanation);
      questionsList.appendChild(card);
    });

    updateQuizProgress();
  }

  function handleSubmitQuiz() {
    if (!state.lastQuizData || !Array.isArray(state.lastQuizData.questions)) return;
    if (state.quizSubmitted) return;

    const questions = state.lastQuizData.questions;
    const total = questions.length;
    if (total === 0) return;

    state.quizSubmitted = true;

    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;

    const cards = el("quiz-questions-list").querySelectorAll(".quiz-question-card");

    questions.forEach((q, qIdx) => {
      const card = cards[qIdx];
      if (!card) return;

      const selectedIdx = Number.isInteger(state.quizAnswers[qIdx]) ? state.quizAnswers[qIdx] : null;
      const isUnanswered = selectedIdx === null;
      const isCorrect = !isUnanswered && selectedIdx === q.correctIndex;

      if (isCorrect) {
        correctCount += 1;
      } else if (isUnanswered) {
        unansweredCount += 1;
      } else {
        wrongCount += 1;
      }

      card.classList.remove("is-correct", "is-wrong");
      card.classList.add(isCorrect ? "is-correct" : "is-wrong");

      const badge = card.querySelector(".quiz-question-badge");
      if (badge) {
        badge.textContent = isCorrect ? "Correct" : isUnanswered ? "Unanswered" : "Wrong";
        badge.hidden = false;
      }

      const rows = card.querySelectorAll(".quiz-option-row");
      rows.forEach((row, optIdx) => {
        const radio = row.querySelector('input[type="radio"]');
        const label = row.querySelector(".quiz-option-label");
        if (radio) radio.disabled = true;
        row.classList.remove("is-choice-correct", "is-choice-wrong");
        if (label) label.classList.remove("is-choice-correct", "is-choice-wrong");

        if (optIdx === q.correctIndex) {
          row.classList.add("is-choice-correct");
          if (label) label.classList.add("is-choice-correct");
        } else if (selectedIdx !== null && optIdx === selectedIdx) {
          row.classList.add("is-choice-wrong");
          if (label) label.classList.add("is-choice-wrong");
        }
      });

      const explanationEl = card.querySelector(".quiz-explanation");
      if (explanationEl) {
        const correctLetter = MCQ_LETTERS[q.correctIndex] || String(q.correctIndex + 1);
        const expText = q.explanation ? q.explanation.trim() : "";
        if (isCorrect) {
          explanationEl.textContent = expText
            ? "Explanation: " + expText
            : "Correct answer: " + correctLetter + ".";
        } else {
          explanationEl.textContent = expText
            ? "Correct answer: " + correctLetter + ". " + expText
            : "Correct answer: " + correctLetter + ".";
        }
        explanationEl.hidden = false;
      }
    });

    const percent = Math.round((correctCount / total) * 100);
    const banner = el("quiz-score-banner");
    if (banner) {
      banner.textContent = "";
      banner.className = "quiz-score-banner " + (percent >= 50 ? "is-passing" : "is-needs-review");

      const mainDiv = global.document.createElement("div");
      mainDiv.className = "quiz-score-main";

      const degreeEl = global.document.createElement("div");
      degreeEl.className = "quiz-score-degree";
      degreeEl.textContent = "Degree: " + correctCount + " / " + total + " (" + percent + "%)";

      const subEl = global.document.createElement("div");
      subEl.className = "quiz-score-subtitle";
      subEl.textContent =
        percent >= 80
          ? "Excellent work! Strong command of the material."
          : percent >= 50
          ? "Good job! Review the explanations below for any missed concepts."
          : "Needs review — study the highlighted answers and explanations below.";

      mainDiv.appendChild(degreeEl);
      mainDiv.appendChild(subEl);

      const breakdownDiv = global.document.createElement("div");
      breakdownDiv.className = "quiz-score-breakdown";

      const correctPill = global.document.createElement("span");
      correctPill.className = "quiz-stat-pill is-correct";
      correctPill.textContent = correctCount + " Correct";

      const wrongPill = global.document.createElement("span");
      wrongPill.className = "quiz-stat-pill is-wrong";
      wrongPill.textContent = wrongCount + " Wrong";

      const unansPill = global.document.createElement("span");
      unansPill.className = "quiz-stat-pill is-unanswered";
      unansPill.textContent = unansweredCount + " Unanswered";

      breakdownDiv.appendChild(correctPill);
      breakdownDiv.appendChild(wrongPill);
      breakdownDiv.appendChild(unansPill);

      banner.appendChild(mainDiv);
      banner.appendChild(breakdownDiv);
      banner.hidden = false;
    }

    el("quiz-submit-bar").hidden = true;
    el("retake-quiz-btn").hidden = false;

    if (banner && typeof banner.scrollIntoView === "function") {
      banner.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleRetakeQuiz() {
    if (!state.lastQuizData) return;
    state.quizAnswers = {};
    state.quizSubmitted = false;
    renderQuizExam(state.lastQuizData, state.lastQuizMeta);
    const quizWrap = el("quiz-result-wrap");
    if (quizWrap && typeof quizWrap.scrollIntoView === "function") {
      quizWrap.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  async function handleGenerate() {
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

    const studioBaseInput = el("studio-base-url");
    const rawStudioBaseUrl = studioBaseInput ? studioBaseInput.value : StudyApp.presets.getBaseUrl();
    const wasInvalidBaseUrl =
      typeof rawStudioBaseUrl === "string" &&
      rawStudioBaseUrl.trim().length > 0 &&
      !isValidBaseUrlInput(rawStudioBaseUrl);
    const baseUrl = updateBaseUrl(rawStudioBaseUrl);
    const uploadMethod = StudyApp.presets.getUploadMethod();
    const isInline = uploadMethod === StudyApp.presets.UPLOAD_METHODS.INLINE;
    const isQuiz = state.studyMode === "quiz";

    if (isInline && state.selectedFile.size > StudyApp.pdf.MAX_INLINE_PDF_BYTES) {
      showAlert(
        el("study-status-box"),
        "This PDF is larger than 20 MB. Please switch PDF Upload Method to v1beta Files API in Settings (supports up to 50 MB).",
        "warning"
      );
      return;
    }

    if (wasInvalidBaseUrl) {
      showAlert(
        el("study-status-box"),
        "Invalid Base URL. Reset to the default Google Gemini URL (" + baseUrl + ").",
        "warning"
      );
    }

    const modelId = el("model-select").value || StudyApp.presets.DEFAULT_MODEL_ID;
    const api = getPresetsApiForMode(state.studyMode);
    const presetId = el("preset-select").value || api.getSelectedId();
    const preset = api.getById(presetId);
    const questionCount = isQuiz
      ? el("quiz-count-select").value || StudyApp.presets.getMcqQuestionCount()
      : null;

    const controller = new AbortController();
    state.abortController = controller;
    setLoadingState(true, isInline ? "Encoding PDF for inline upload…" : "Preparing PDF upload…");
    scrollToTopOnMobile();

    try {
      let fileUri = "";
      let base64Data = "";

      if (isInline) {
        el("summary-loading-text").textContent = "Encoding PDF to Base64…";
        base64Data = await StudyApp.pdf.fileToBase64(state.selectedFile);
        if (controller.signal.aborted) {
          throw new DOMException("Request cancelled.", "AbortError");
        }
      } else {
        let uploadResult = state.cachedUpload;
        const isSameCached =
          uploadResult &&
          uploadResult.fileName === state.selectedFile.name &&
          uploadResult.fileSize === state.selectedFile.size &&
          uploadResult.baseUrl === baseUrl;

        if (!isSameCached) {
          uploadResult = await StudyApp.gemini.uploadPdfToFilesApi({
            apiKey,
            baseUrl,
            file: state.selectedFile,
            onStatus: (msg) => {
              el("summary-loading-text").textContent = msg;
            },
            signal: controller.signal,
          });
          state.cachedUpload = {
            ...uploadResult,
            baseUrl,
            fileName: state.selectedFile.name,
            fileSize: state.selectedFile.size,
          };
        }
        fileUri = uploadResult.uri;
      }

      if (isQuiz) {
        el("summary-loading-text").textContent = "Generating MCQ quiz with " + modelId + "…";
        const quizData = await StudyApp.gemini.generateMcqQuiz({
          apiKey,
          baseUrl,
          model: modelId,
          systemInstruction: preset.systemInstruction,
          prompt: preset.prompt,
          questionCount,
          fileUri: isInline ? undefined : fileUri,
          base64Data: isInline ? base64Data : undefined,
          signal: controller.signal,
        });

        state.lastQuizData = quizData;
        state.lastQuizMeta = { modelId, presetName: preset.name };
        state.quizAnswers = {};
        state.quizSubmitted = false;
        renderQuizExam(quizData, state.lastQuizMeta);

        setLoadingState(false);
        setGenerateButtonLabel("Regenerate Quiz");
        setStage("result");
        scrollToTopOnMobile();
        showAlert(
          el("study-status-box"),
          "Quiz ready (" + quizData.questions.length + " questions).",
          "success"
        );
      } else {
        el("summary-loading-text").textContent = "Generating study summary with " + modelId + "…";
        const markdownSummary = isInline
          ? await StudyApp.gemini.generateSummaryInline({
              apiKey,
              baseUrl,
              model: modelId,
              systemInstruction: preset.systemInstruction,
              prompt: preset.prompt,
              base64Data,
              signal: controller.signal,
            })
          : await StudyApp.gemini.generateSummaryFromFileUri({
              apiKey,
              baseUrl,
              model: modelId,
              systemInstruction: preset.systemInstruction,
              prompt: preset.prompt,
              fileUri,
              signal: controller.signal,
            });

        state.lastRawMarkdown = markdownSummary;
        StudyApp.renderer.renderMarkdown(el("summary-output"), markdownSummary);
        el("summary-meta").textContent = `${state.selectedFile.name} • ${modelId} • ${preset.name}`;

        setLoadingState(false);
        setGenerateButtonLabel("Regenerate Summary");
        setStage("result");
        scrollToTopOnMobile();
        showAlert(el("study-status-box"), "Summary ready.", "success");
      }
    } catch (err) {
      setLoadingState(false);
      const hasModeResult = isQuiz ? Boolean(state.lastQuizData) : Boolean(state.lastRawMarkdown);
      setGenerateButtonLabel(getIdleGenerateLabel());
      setStage(hasModeResult ? "result" : "ready");

      if (err && err.name === "AbortError") {
        showAlert(
          el("study-status-box"),
          isQuiz ? "Quiz generation cancelled." : "Summary generation cancelled.",
          "warning"
        );
      } else {
        showAlert(
          el("study-status-box"),
          err.message || "Something went wrong while generating from the PDF.",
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
      if (!state.isGenerating) {
        targetEl.classList.add("is-dragover");
      }
    });
    targetEl.addEventListener("dragleave", () => {
      targetEl.classList.remove("is-dragover");
    });
    targetEl.addEventListener("drop", (event) => {
      event.preventDefault();
      targetEl.classList.remove("is-dragover");
      if (state.isGenerating) {
        showAlert(
          el("study-status-box"),
          "Please cancel the current request before loading a new PDF.",
          "warning"
        );
        return;
      }
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) handleSelectedFile(file);
    });
  }

  function bindEvents() {
    el("nav-study-btn").addEventListener("click", () => switchStudyMode("summary"));
    el("nav-quiz-btn").addEventListener("click", () => switchStudyMode("quiz"));
    el("brand-home-btn").addEventListener("click", () => switchStudyMode("summary"));
    el("nav-settings-btn").addEventListener("click", () => switchView("settings"));
    el("manage-presets-link").addEventListener("click", () => {
      setSettingsPresetCategory(state.studyMode === "quiz" ? "mcq" : "summary");
      switchView("settings");
    });
    el("studio-upload-settings-link").addEventListener("click", () => {
      switchView("settings");
      const uploadSelect = el("settings-upload-method");
      if (uploadSelect) uploadSelect.focus();
    });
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
      if (!file) return;
      if (state.isGenerating) {
        event.target.value = "";
      }
      handleSelectedFile(file);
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

    // Model, Question Count & Base URL in Studio
    el("model-select").addEventListener("change", (event) => {
      StudyApp.presets.setSelectedModel(event.target.value);
    });

    el("quiz-count-select").addEventListener("change", (event) => {
      StudyApp.presets.setMcqQuestionCount(event.target.value);
    });

    el("studio-base-url").addEventListener("change", (event) => {
      const raw = event.target.value;
      const wasInvalid = raw.trim().length > 0 && !isValidBaseUrlInput(raw);
      const saved = updateBaseUrl(raw);
      if (wasInvalid) {
        showAlert(
          el("study-status-box"),
          "Invalid Base URL. Reset to the default Google Gemini URL (" + saved + ").",
          "warning"
        );
      } else {
        hideAlert(el("study-status-box"));
      }
    });

    el("studio-reset-base-url-btn").addEventListener("click", () => {
      updateBaseUrl(StudyApp.presets.DEFAULT_BASE_URL);
      hideAlert(el("study-status-box"));
    });

    // Generate, Cancel, Copy & Quiz Actions
    el("generate-btn").addEventListener("click", handleGenerate);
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

    el("submit-quiz-btn").addEventListener("click", handleSubmitQuiz);
    el("retake-quiz-btn").addEventListener("click", handleRetakeQuiz);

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

    // Settings Base URL & Upload Method
    el("settings-base-url").addEventListener("change", (event) => {
      const raw = event.target.value;
      const wasInvalid = raw.trim().length > 0 && !isValidBaseUrlInput(raw);
      const saved = updateBaseUrl(raw);
      if (wasInvalid) {
        showAlert(
          el("settings-connection-status"),
          "Invalid Base URL. Reset to the default Google Gemini URL: " + saved,
          "warning"
        );
      } else {
        showAlert(el("settings-connection-status"), "Base URL saved: " + saved, "success");
      }
    });

    el("reset-base-url-btn").addEventListener("click", () => {
      const reset = updateBaseUrl(StudyApp.presets.DEFAULT_BASE_URL);
      showAlert(el("settings-connection-status"), "Base URL reset to default: " + reset, "success");
    });

    el("settings-upload-method").addEventListener("change", (event) => {
      const saved = StudyApp.presets.setUploadMethod(event.target.value);
      syncUploadMethodUi();
      showAlert(
        el("settings-connection-status"),
        "Upload method set to " +
          (saved === StudyApp.presets.UPLOAD_METHODS.INLINE ? "Inline Base64." : "v1beta Files API."),
        "success"
      );
    });

    // Settings Presets Tabs & Form
    el("presets-tab-summary").addEventListener("click", () => {
      setSettingsPresetCategory("summary");
    });

    el("presets-tab-mcq").addEventListener("click", () => {
      setSettingsPresetCategory("mcq");
    });

    el("preset-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const api = getPresetsApiForMode(state.settingsPresetCategory);
      const statusEl = el("preset-form-status");
      const editId = el("preset-edit-id").value;

      try {
        const saved = api.save({
          id: editId || null,
          name: el("preset-name-input").value,
          systemInstruction: el("preset-system-input").value,
          prompt: el("preset-prompt-input").value,
        });
        api.setSelectedId(saved.id);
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
      const api = getPresetsApiForMode(state.settingsPresetCategory);
      const isMcq = state.settingsPresetCategory === "mcq";
      api.resetDefaults();
      resetPresetForm();
      populatePresetsUi();
      renderSettingsPresetsList();
      showAlert(
        el("preset-form-status"),
        "Built-in " + (isMcq ? "MCQ" : "summary") + " presets restored (custom presets kept).",
        "success"
      );
    });
  }

  function init() {
    syncApiKeyUi();
    syncBaseUrlUi();
    syncUploadMethodUi();
    populateModels();
    populateQuizCountUi();
    syncModeCopyAndControls();
    populatePresetsUi();
    renderSettingsPresetsList();
    updateNavUi();
    setStage("upload");
    bindEvents();
  }

  global.document.addEventListener("DOMContentLoaded", init);
})(window);
