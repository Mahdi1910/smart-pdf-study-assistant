# Implementation Plan — ID 4: Step 2 (Multiple Choice Quizzes, Configurable Base URL, Upload Method Toggle & 3 Research-Backed MCQ Presets)

**Project:** Smart PDF Study Assistant  
**Branch:** `step-2-mcq-quiz` (branched from backed-up `step-1-pdf-summary`)  
**Stack:** Vanilla HTML, CSS, JavaScript (`window.StudyApp` namespace, `<script defer>`, zero build tools, works on `http://` and `file://`)  
**API Endpoint:** Gemini Interactions API (`POST {baseUrl}/v1beta/interactions`) + Gemini Files API (`POST {baseUrl}/upload/v1beta/files`)

---

## Global Constraints (Apply to Every Task)
1. **Pure Vanilla Stack Only:** No ES `import`/`export`, no frameworks, no npm build step. Keep all scripts as IIFEs attaching to `window.StudyApp`.
2. **Keep Interactions API (`v1beta/interactions`):** Do **NOT** switch to `:generateContent`. Do **NOT** send `Api-Revision` header in browser `fetch()` (preserves CORS preflight compatibility).
3. **XSS Safety:** Render all AI-generated quiz text (questions, options, explanations, quiz title) via `document.createElement` + `textContent`, never `innerHTML`.
4. **Preserve Step 1 Behavior:** Existing Summary generation, presets CRUD, API key banner, `marked` + `DOMPurify` Markdown rendering, and Cancel button must keep working cleanly.
5. **Minimalistic iLovePDF Design:** Match the existing `#f5f5fa` canvas, `#ffffff` surfaces, `#e5322d` red CTA, `#33333b` headings, clean spacing, and mobile (`390px+`) responsiveness with zero horizontal overflow.

---

### Task 1: Storage, Configurable Base URL, Upload Method & 3 Default MCQ Presets

**Files:** `js/storage.js`, `js/presets.js`, `js/pdf.js`

**Requirements:**
1. **`js/storage.js`:**
   - Add keys under `StudyApp.storage.KEYS`:
     - `BASE_URL: "spsa_base_url"`
     - `UPLOAD_METHOD: "spsa_upload_method"`
     - `MCQ_PRESETS: "spsa_mcq_presets"`
     - `SELECTED_MCQ_PRESET_ID: "spsa_selected_mcq_preset_id"`
     - `MCQ_QUESTION_COUNT: "spsa_mcq_question_count"`
2. **`js/presets.js`:**
   - Add `DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com"`, `normalizeBaseUrl(rawUrl)` (trims whitespace, removes trailing slashes, falls back to `DEFAULT_BASE_URL` if empty or invalid protocol — must start with `http://` or `https://`), `getBaseUrl()`, and `setBaseUrl(rawUrl)`.
   - Add `UPLOAD_METHODS = { FILES_API: "files_api", INLINE: "inline" }`, `getUploadMethod()`, and `setUploadMethod(method)` (default `"files_api"`).
   - Add `MCQ_QUESTION_COUNTS = ["5", "10", "15", "20", "max"]`, `getMcqQuestionCount()` (default `"10"`), and `setMcqQuestionCount(count)`.
   - Add `DEFAULT_MCQ_PRESETS` containing **3 research-backed default MCQ presets**:
     1. `mcq-university-exam` — **"University Exam MCQ (Balanced Mix)"** (`isDefault: true`): Balanced 30% recall, 50% conceptual understanding/application, 20% multi-step analysis across the entire PDF; 4 similar-length options where distractors reflect real student misconceptions; never use "All of the above" or "None of the above"; exactly 1 unambiguously correct answer; concise 1–2 sentence grounded explanation.
     2. `mcq-conceptual-app` — **"Conceptual & Application MCQ (No Trivia)"** (`isDefault: true`): Avoids simple rote definitions; tests why/how reasoning, comparisons, cause-and-effect, and applying ideas to scenarios using plausible near-miss distractors.
     3. `mcq-quick-facts` — **"Quick Review & Key Facts MCQ"** (`isDefault: true`): Clear, direct questions checking essential definitions, terms, and core facts from the lecture for fast revision.
   - Add MCQ preset CRUD helpers: `getAllMcq()`, `getMcqById(id)`, `saveMcq({ id, name, systemInstruction, prompt })`, `removeMcq(id)`, `resetMcqDefaults()`, `getSelectedMcqPresetId()`, `setSelectedMcqPresetId(id)`.
   - Keep all existing Summary preset methods (`getAll`, `getById`, `save`, `remove`, `resetDefaults`, `getSelectedPresetId`, `setSelectedPresetId`, `getSelectedModel`, `setSelectedModel`) working identically.
3. **`js/pdf.js`:**
   - Update `MAX_PDF_BYTES` to `50 * 1024 * 1024` (50 MB official Gemini PDF limit) and update the size error message accordingly.
   - Add `fileToBase64(file)` returning a `Promise<string>` that reads the `File`/`Blob` with `FileReader.readAsDataURL` and strips the `data:...;base64,` prefix cleanly.

**Verification:** Run a quick Node/Playwright check verifying `StudyApp.storage`, `StudyApp.presets` (all 3 MCQ presets, Base URL normalization, Upload method persistence, CRUD), and `StudyApp.pdf` (`50 MB` check + `fileToBase64`). Commit Task 1 cleanly.

---

### Task 2: Gemini Client — Base URL Support, Inline PDF Upload & Structured MCQ Generation

**Files:** `js/gemini.js`

**Requirements:**
1. **Configurable Base URL:**
   - Add `resolveBaseUrl(baseUrl)` falling back to `"https://generativelanguage.googleapis.com"` and stripping trailing `/`.
   - Update `uploadPdfToFilesApi({ apiKey, baseUrl, file, onStatus, signal })` to call `${base}/upload/v1beta/files` and poll `${base}/v1beta/${fileInfo.name}`.
   - Update `deleteFileFromFilesApi({ apiKey, baseUrl, resourceName })` to call `${base}/v1beta/${resourceName}`.
   - Update `generateSummaryFromFileUri({ apiKey, baseUrl, model, systemInstruction, prompt, fileUri, signal })` to call `${base}/v1beta/interactions`.
2. **Inline PDF Summary Generation:**
   - Add `generateSummaryInline({ apiKey, baseUrl, model, systemInstruction, prompt, base64Data, signal })` calling `${base}/v1beta/interactions` with `input: [{ type: "document", data: base64Data, mime_type: "application/pdf" }, { type: "text", text: prompt }]` and `store: false`.
3. **Structured MCQ Quiz Generation (`generateMcqQuiz` + `parseMcqResponse`):**
   - Add `generateMcqQuiz({ apiKey, baseUrl, model, systemInstruction, prompt, questionCount, fileUri, base64Data, signal })`:
     - Uses `fileUri` (`{ type: "document", uri: fileUri, mime_type: "application/pdf" }`) OR `base64Data` (`{ type: "document", data: base64Data, mime_type: "application/pdf" }`) inside `input` before the text block.
     - Appends explicit count instruction to the prompt:
       - If `questionCount === "max"`: instruct Gemini to generate **as many distinct, high-quality 4-option MCQs as the document genuinely supports** across all topics (without padding or repeating).
       - Otherwise (`5`, `10`, `15`, `20`): instruct Gemini to generate **exactly `<N>` distinct 4-option MCQs**.
     - Includes `response_format` at the root of the payload:
       ```json
       {
         "type": "text",
         "mime_type": "application/json",
         "schema": {
           "type": "object",
           "properties": {
             "quizTitle": { "type": "string" },
             "questions": {
               "type": "array",
               "items": {
                 "type": "object",
                 "properties": {
                   "question": { "type": "string" },
                   "options": { "type": "array", "items": { "type": "string" } },
                   "correctIndex": { "type": "integer" },
                   "explanation": { "type": "string" }
                 },
                 "required": ["question", "options", "correctIndex", "explanation"]
               }
             }
           },
           "required": ["questions"]
         }
       }
       ```
     - Parses output text via `parseMcqResponse(rawText)`: strips optional markdown fences (`` ```json ``), parses JSON, validates `questions` array is non-empty, normalizes each item to `{ question, options (4 strings), correctIndex (0..3), explanation }` (filtering/throwing a clear error if invalid).
   - Keep `Api-Revision` omitted from all requests.

**Verification:** Run Node/Playwright unit checks on `parseMcqResponse` (valid JSON, fenced JSON, invalid JSON error) and mocked `fetch` payloads verifying Base URL routing, Files API vs Inline document block, and `response_format` schema. Commit Task 2 cleanly.

---

### Task 3: UI Markup & Styling — Navbar Quiz Tab, Base URL/Upload Settings, Scrollable MCQ Exam Page

**Files:** `index.html`, `css/styles.css`

**Requirements:**
1. **Top Navbar (`index.html`, `css/styles.css`):**
   - Keep `#nav-study-btn` (`SUMMARIZE PDF`) and add `#nav-quiz-btn` (`QUIZZES (MCQ)`) as a real clickable tab button with `.nav-link` styling; keep `<span class="nav-soon">FLASHCARDS (SOON)</span>`.
2. **Settings View (`index.html`, `css/styles.css`):**
   - In the API Settings card:
     - Add **Gemini Base URL** field (`#settings-base-url`, `type="url"`) + **"Reset Default"** button (`#reset-base-url-btn`) + status feedback.
     - Add **PDF Upload Method** select (`#settings-upload-method`: `files_api` = *"v1beta Files API (Recommended — up to 50 MB / 1,000 pages)"* and `inline` = *"Inline Base64 Upload (Direct in request)"*) + save/change feedback (`#settings-connection-status`).
   - In the Presets Manager card:
     - Add a clean tab toggle (`#presets-tab-summary` / `#presets-tab-mcq`) so users can manage both **Summary Presets** and **MCQ Quiz Presets** (Add / Edit / Delete / Reset Defaults).
3. **Studio View (`index.html`, `css/styles.css`):**
   - **Left Canvas:** Add `#quiz-result-wrap` (hidden initially) with:
     - `.summary-paper`-style white exam container containing:
       - Top bar (`#quiz-title-pill`, `#quiz-meta`, `Retake Quiz` button `#retake-quiz-btn` shown after submit, `New PDF` label).
       - **Score / Degree Banner** (`#quiz-score-banner`, hidden until submitted): big clear degree (`8 / 10 (80%)`), breakdown pills (`Correct`, `Wrong`, `Unanswered`), and `Retake Quiz` button.
       - **Scrollable Questions Container** (`#quiz-questions-list`) where each `.quiz-question-card` displays question number + text, 4 `.quiz-option-label` choices (`A`, `B`, `C`, `D` radio inputs), and `.quiz-explanation` (hidden until submitted).
       - Bottom **Submit Bar** (`#quiz-submit-bar`) with live `#quiz-progress-text` (`Answered 0 of 10`) and primary red `#submit-quiz-btn` (`Submit Quiz`).
   - **Right Sidebar (`Study Options`):**
     - Dynamic heading `#sidebar-options-title` (`Study Options` / `Quiz Options`).
     - Preset section: radio cards (`#preset-cards-list`) + `<details>` prompt preview work for the active mode (Summary presets in Summary mode; MCQ presets in Quiz mode).
     - `#quiz-count-section` (shown only in Quiz mode): `<select id="quiz-count-select">` with `5`, `10`, `15`, `20`, and `Max (Extract all possible)`.
     - **Gemini Model** (`#model-select`).
     - **Gemini Base URL** input right in the Studio sidebar (`#studio-base-url`, `type="url"`) + compact `Reset` button (`#studio-reset-base-url-btn`) + small upload-method indicator (`#studio-upload-mode-note` with quick `Change in Settings` link).
     - Bottom `#generate-btn` and `#cancel-btn`.
4. **CSS Polish & Fixes (`css/styles.css`):**
   - Fix `.btn-cta-full` cascade order (place after `.btn-red` or `.btn-red.btn-cta-full`) so the main CTA is properly `54px+` tall.
   - Fix `.preset-item-info` on mobile (`< 600px`) so titles never crush into narrow columns.
   - Style `.quiz-question-card`, `.quiz-option-row`, `.quiz-score-banner`, `.is-correct`, `.is-wrong`, `.is-choice-correct`, `.is-choice-wrong`, and `.quiz-explanation` cleanly in the exact same `#f5f5fa` / `#ffffff` / `#e5322d` palette with accessible green/red contrast.

**Verification:** Open `index.html` via local HTTP server in Playwright at `1440x900` and `390x844` to verify zero CSS syntax issues, zero horizontal overflow, clean navbar tabs, visible Base URL fields in Settings & Studio sidebar, and clean button sizing. Commit Task 3 cleanly.

---

### Task 4: App Controller — Shared PDF State, Mode Switching, Base URL/Upload Wiring & Quiz Grading

**Files:** `js/app.js`

**Requirements:**
1. **Mode Switching (`"summary"` | `"quiz"`):**
   - Add `state.studyMode` (`"summary"` | `"quiz"`), `state.lastQuizData`, `state.quizAnswers`, `state.quizSubmitted`.
   - Clicking `#nav-study-btn` switches to Summary mode; clicking `#nav-quiz-btn` switches to Quiz (MCQ) mode.
   - Switching modes keeps `state.selectedFile` and `state.cachedUpload` intact! If a PDF is already loaded:
     - Shows `#summary-result-wrap` if in Summary mode and `lastRawMarkdown` exists, `#quiz-result-wrap` if in Quiz mode and `lastQuizData` exists, or `#canvas-file-card-wrap` (`ready`) otherwise.
     - Updates sidebar (`Study Options` vs `Quiz Options`), active preset cards (Summary vs MCQ), `#quiz-count-section` visibility, and `#generate-btn` label (`Generate Summary` / `Regenerate Summary` vs `Generate MCQ Quiz` / `Regenerate Quiz`).
   - Update landing hero heading (`#hero-title`) and subtitle (`#hero-subtitle`) cleanly to reflect the active mode (`Summarize Study PDF` vs `Create Multiple Choice Quiz`).
2. **Base URL & Upload Method Sync:**
   - Initialize `#settings-base-url`, `#studio-base-url`, `#settings-upload-method`, and `#studio-upload-mode-note` from `StudyApp.presets`.
   - Changing `#studio-base-url` or `#settings-base-url` normalizes and saves to `StudyApp.presets.setBaseUrl(...)`, keeps both inputs synced, and **clears `state.cachedUpload`** if the Base URL actually changed (because a `file_uri` from one Base URL cannot be assumed valid on another).
   - Changing `#settings-upload-method` saves via `StudyApp.presets.setUploadMethod(...)` and updates `#studio-upload-mode-note` (e.g., `Upload: v1beta Files API` vs `Upload: Inline Base64`).
3. **Unified Generation Pipeline (`files_api` vs `inline`):**
   - For both Summary and MCQ Quiz generation:
     - If `uploadMethod === "inline"`: read PDF via `StudyApp.pdf.fileToBase64(state.selectedFile)` and pass `base64Data` to `generateSummaryInline` or `generateMcqQuiz`.
     - If `uploadMethod === "files_api"` (default): reuse `state.cachedUpload` when `fileName`, `fileSize`, and `baseUrl` match; otherwise upload via `uploadPdfToFilesApi({ apiKey, baseUrl, file, onStatus, signal })` and pass `fileUri`.
   - On mobile (`window.innerWidth < 900`), scroll smoothly to top when loading starts or results arrive so the user sees the spinner and quiz/summary immediately.
4. **Scrollable MCQ Exam Rendering, Submit & Degree Grading:**
   - Render `state.lastQuizData.questions` into `#quiz-questions-list` with `A`, `B`, `C`, `D` radio inputs (`name="quiz-q-<idx>"`), updating `state.quizAnswers[idx]` and `#quiz-progress-text` (`Answered X of Y`) on selection—**without** grading anything until **Submit Quiz** is clicked.
   - Clicking `#submit-quiz-btn`:
     - Computes `correctCount`, `wrongCount`, `unansweredCount`, and `percent = Math.round((correctCount / total) * 100)`.
     - Disables radio inputs so choices lock cleanly until Retake.
     - Marks every question card:
       - If user picked `correctIndex`: add `.is-correct` to card and `.is-choice-correct` to that option.
       - If user picked wrong or skipped: add `.is-wrong` to card, add `.is-choice-wrong` to the user's wrong pick (if any), and add `.is-choice-correct` to the true `correctIndex` option!
       - Reveals `.quiz-explanation` below every question.
     - Updates and shows `#quiz-score-banner` (`Degree: X / Y (Z%)` + breakdown), hides `#quiz-submit-bar`, shows `#retake-quiz-btn`, and smoothly scrolls `#quiz-score-banner` (top of quiz card) into view!
   - Clicking **Retake Quiz** resets `state.quizAnswers`, `state.quizSubmitted = false`, re-renders the same questions cleanly unlocked, hides `#quiz-score-banner`, and restores `#quiz-submit-bar`.
5. **Settings Presets Tabs:**
   - Wire `#presets-tab-summary` and `#presets-tab-mcq` in Settings so Add / Edit / Delete / Reset Defaults works seamlessly for whichever preset category is active.

**Verification:** End-to-end Playwright verification (with mocked `/upload/v1beta/files` and `/v1beta/interactions` routes) covering:
1. Summary mode still works end-to-end.
2. Switching to `QUIZZES (MCQ)` shares the uploaded PDF without re-uploading.
3. Base URL in Settings & Studio sidebar stays synced and routes `fetch()` calls to the custom Base URL.
4. Upload method toggle switches cleanly between `v1beta Files API` and `Inline Base64` (`document.data`).
5. All 3 default MCQ presets + `5 / 10 / 15 / 20 / Max` question count selector work + Settings MCQ Preset CRUD persists across reload.
6. Scrollable MCQ page lets user select options with zero premature grading, **Submit Quiz** scrolls to top, shows Degree (`X / Y`), highlights wrong questions in red + correct options in green on every question + shows explanations, and **Retake Quiz** resets cleanly.
7. Zero console errors, zero page errors, zero horizontal overflow on `1440x900` and `390x844`.
Commit Task 4 cleanly.
