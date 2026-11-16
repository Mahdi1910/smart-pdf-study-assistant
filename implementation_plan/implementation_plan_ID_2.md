# Implementation Plan — ID 2: Step 1 (Native Multimodal PDF Upload, Interactions API, Combined Presets & Markdown Rendering)

**Project:** Smart PDF Study Assistant  
**Plan ID:** `implementation_plan_ID_2` *(Supersedes `implementation_plan_ID_1.md` with user-approved architecture choices)*  
**References Followed:**
- `proposal-docs/web-design-guide.md` (Good vs. Bad Website Design & Vanilla HTML/CSS/JS Rules)
- `proposal-docs/aislope.md` (Anti-Slop UI/UX & Accessibility Rules)
- Gemini API Official Documentation via Doc Expert CLI (`python app.py gemini-api`)

---

## 1. Request Understanding, Goal & Scope

### A. Request Understanding
- **Type:** New Feature / Greenfield Foundation (Step 1 of 7)
- **User Goal:** Build the first working version of **Smart PDF Study Assistant** using **Vanilla HTML, CSS, and JavaScript**. A student uploads a PDF file, sends the **PDF file itself directly to Gemini** (using Gemini's native multimodal PDF capability—not text extraction), picks one of 4 Gemini models, chooses a combined Study Preset (System Instruction + Prompt), and views a cleanly rendered Markdown summary.
- **Confirmed Architectural Choices:**
  1. **API Choice:** **Gemini Interactions API** (`POST https://generativelanguage.googleapis.com/v1beta/interactions`) using pure browser **`fetch()`**.
  2. **PDF Handling:** Send the **native PDF** directly as an inline Base64 `document` block (`mime_type: "application/pdf"`), preserving layout, tables, diagrams, and scanned pages—**no PDF text-extraction library**.
  3. **Markdown Rendering:** Use **`marked.js` + `DOMPurify`** (via CDN `<script>` tags, with safe plain-text fallback) so headings, lists, bold text, tables, and code blocks render cleanly and safely.
  4. **First-Time Missing API Key UX:** Show a **clean inline setup card/banner at the top** of the Main Page (*"No Gemini API key detected — paste your key to start"* with an input + **Save** button), rather than an intrusive popup modal.
  5. **Presets (Combined):** **1 combined preset** object (`{ id, name, systemInstruction, prompt }`) selectable from a single dropdown on the Main Page, and fully **editable/addable/deletable** in **Settings**.
  6. **Settings & Persistence:** A **Settings** view/tab in the top header saving the API key, selected model, and custom presets in browser **`localStorage`**.
  7. **Local Execution Compatibility:** Use classic `<script defer>` files with a clean `window.StudyApp` namespace (instead of ES module `import/export`) so the app works smoothly both via **`python -m http.server`** (recommended) **and** by **double-clicking `index.html`** (`file://`).

### Goal & Scope
- **What are we building?** A clean, responsive, accessible Vanilla HTML/CSS/JS web app (`index.html`, `css/styles.css`, `js/storage.js`, `js/presets.js`, `js/pdf.js`, `js/gemini.js`, `js/renderer.js`, `js/app.js`).
- **What problem does it solve?** Replaces passive PDF re-reading with fast, multimodal AI study summaries that understand slides, tables, and diagrams directly from the PDF—while giving the student full control over models and study prompts.

### Non-Goals / Out of Scope
Do **NOT** build any of the following in Step 1 (reserved for Steps 2–7):
- **Step 2:** Multiple Choice & True/False quiz generation/checking
- **Step 3:** Fill-in-the-Blank, Short Q&A (`"why/how"`), Answer in Your Own Words, or mixed exam mode
- **Step 4:** Interactive Flashcards
- **Step 5:** Study customization (page ranges, question counts/types, answer timing, retry wrong answers only)
- **Step 6:** Export & Import file logic
- **Step 7:** Cross-feature final polish
- **Backend server:** No Node.js/Python API proxy; static files only (`python -m http.server` or `file://`).

---

## 2. Requirements & Edge Cases

### Requirements

#### First Requirement / Safety Baseline
- **Git Backup First:** Before creating or modifying any application files, create a checkpoint branch (`git checkout -b step-1-pdf-summary`) from clean `main`.

#### Must-Have
1. **Native PDF Upload & Base64 Preparation:**
   - Accept `.pdf` (`application/pdf`) files only via `<input type="file" accept=".pdf,application/pdf">` and drag-and-drop area.
   - Validate file type and size (enforce **50 MB** maximum for inline Base64 PDFs, matching Gemini Interactions API documentation).
   - Read the file locally with `FileReader.readAsDataURL()` / `ArrayBuffer` → extract pure Base64 string and show file name + size (KB/MB).
2. **Gemini Interactions API Integration (Verified via Doc Expert):**
   - Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/interactions`
   - Headers:
     - `Content-Type: application/json`
     - `Api-Revision: 2026-05-20`
     - `x-goog-api-key: <user_api_key>`
   - JSON Payload:
     ```json
     {
       "model": "<selected_model>",
       "system_instruction": "<preset_system_instruction>",
       "input": [
         {
           "type": "document",
           "data": "<BASE64_PDF>",
           "mime_type": "application/pdf"
         },
         {
           "type": "text",
           "text": "<preset_prompt>"
         }
       ],
       "store": false
     }
     ```
   - **Verified Rules from Doc Expert:**
     - Place the `text` prompt **after** the `document` block inside `input`.
     - Set `store: false` for stateless privacy (no `background: true`).
     - Do **not** send `temperature`, `top_p`, or `top_k` (deprecated/ignored on Gemini 3.6+ and Gemini 4 models; can cause `400` errors).
     - Do **not** hardcode `thinking_level: "minimal"` (unsupported on `gemini-3.8-flash` and `gemini-4-hydrogen`).
     - Parse output text from `data.steps` where `step.type === "model_output"` and `block.type === "text"`.
3. **Model Selector (4 Models):**
   - `<select>` on the Main Page with:
     - `gemini-3.8-flash` — Gemini 3.8 Flash (Default, balanced)
     - `gemini-3.5-flash-lite` — Gemini 3.5 Flash-Lite (Fastest, lowest cost)
     - `gemini-3.6-flash` — Gemini 3.6 Flash
     - `gemini-4-hydrogen` — Gemini 4 Hydrogen (Latest fast reasoning)
4. **First-Time "No API Key Detected" Setup Banner (Option A):**
   - When `localStorage` has no saved API key, display a clear, non-intrusive setup card at the top of the Study Workspace with:
     - Friendly message (*"No Gemini API key detected. Paste your key below to start generating summaries."*)
     - `<label>` + `<input type="password">` (with Show/Hide toggle) + **"Save Key"** button.
     - Automatically hides once a valid non-empty key is saved (users can always edit/clear it anytime in **Settings**).
5. **Combined Study Presets (Built-in + Editable in Settings):**
   - Each preset stores `{ id, name, systemInstruction, prompt, isDefault }`.
   - **3 Built-in Default Presets (grounded in Gemini PDF best practices & Chunking):**
     1. **Academic Study Tutor (Chunked & Clear)**
        - *System Instruction:* `"You are an expert academic study tutor. Summarize the provided PDF strictly based on its actual content (text, slides, tables, and diagrams). Never invent facts outside the document. Organize ideas into small, clear chunks (3 to 5 key points per section) using clear headings and simple language so a student can understand and remember them for exams."`
        - *Prompt:* `"Read this study PDF and create a structured exam summary with:\n1. **Main Topic** (1–2 clear sentences)\n2. **Core Concepts** (grouped into 3–5 clear sections with short bullet points)\n3. **Key Terms & Definitions** (in a clean Markdown table if helpful)\n4. **Important Exam Takeaways** (3–5 points to remember)"`
     2. **Exam-Focused Concept Extractor**
        - *System Instruction:* `"You are an exam preparation assistant. Extract only testable concepts, definitions, formulas, diagrams, cause-and-effect relationships, and comparisons directly from the provided PDF. Keep explanations concise, accurate, and grounded in the document."`
        - *Prompt:* `"Analyze this PDF for exam preparation. List:\n- **Key Concepts & Formulas**\n- **Important Comparisons or Processes**\n- **Likely Exam Focus Areas** based strictly on the document."`
     3. **Simple Beginner Explainer (Easy English)**
        - *System Instruction:* `"You are a patient teacher explaining university material in very simple, easy English (9th-grade level). Break hard concepts from the provided PDF into short, easy-to-follow steps and plain examples without losing accuracy."`
        - *Prompt:* `"Explain this PDF in simple, easy-to-understand English. Break down each major topic step by step, define hard words simply, and end with a quick checklist of what I should understand."`
   - **Main Page:** 1 `<select>` dropdown to pick the active preset + an expandable `<details>` preview showing the preset's System Instruction and Prompt.
   - **Settings View:** Add new combined preset, edit existing preset, delete custom preset, and `"Reset Defaults"` button.
6. **Markdown Rendering (`marked.js` + `DOMPurify`):**
   - Render AI Markdown output cleanly with `DOMPurify.sanitize(marked.parse(rawMarkdown))`.
   - Style rendered Markdown nicely in CSS (`.markdown-body` headings, lists, tables, code blocks, blockquotes, `max-width: 65ch`, `line-height: 1.6`).
   - Include a safe plain-text fallback (`textContent`) if offline or CDN script fails to load.
7. **Clean, Anti-Slop UI/UX (`web-design-guide.md` & `aislope.md`):**
   - Tool-first layout, Salahaddin burgundy `#7c1d23` accent + `#f8f9fa` paper background + `#1f2937` text, WCAG contrast `≥ 4.5:1`, no purple gradients, no emojis as UI icons, real `<button>`/`<label>`, `:focus-visible` outlines, responsive down to `390px` with zero horizontal scroll.

#### Should-Have
- `"Copy Summary"` button (copies raw Markdown or formatted text with `"Copied"` feedback).
- `"Cancel"` button while Gemini request is running (`AbortController`).
- Clear `"Change PDF"` / `"Clear"` button next to uploaded file details.

#### Nice-to-Have
- Remember last selected Model and Preset in `localStorage`.

### Edge Cases & How Each Will Be Handled
1. **Non-PDF file selected (e.g., `.docx`, `.png`, `.txt`):** Validate `file.type === "application/pdf"` or `.pdf` extension; show clear inline error (*"Only PDF files are accepted. Please choose a .pdf file."*).
2. **PDF larger than 50 MB (or 0 bytes):** Check `file.size === 0` (empty/corrupt) and `file.size > 50 * 1024 * 1024` (exceeds inline limit); block upload with a clear message (*"This PDF is over 50 MB. Please split it into smaller chapters before uploading."*).
3. **FileReader error while converting to Base64:** Catch `reader.onerror`, reset loading state, and show a friendly error message.
4. **Missing API key:** Inline top setup banner prompts for the key; clicking `"Generate Summary"` without a key focuses the API key input and shows an inline warning.
5. **API errors (`400`, `401`, `403`, `429`, network offline, timeout):** Wrap `fetch` in `try/catch/finally` with `AbortController` (90s timeout for large multimodal PDFs), parse `{ error: { code, message } }`, and show a helpful message + retry option.
6. **Double-click during generation:** Disable `"Generate Summary"` immediately on click, show `"Sending PDF & generating summary…"`, and re-enable inside `finally`.
7. **Empty fields when saving a preset in Settings:** Validate non-empty Preset Name, System Instruction, and Prompt; display inline error text next to the field (never color-only).
8. **CDN offline (`marked` or `DOMPurify` unavailable):** Check `window.marked && window.DOMPurify`; if either is missing, safely render escaped plain text via `textContent` inside `<pre class="fallback-text">`.
9. **Corrupted `localStorage` JSON:** Wrap `JSON.parse()` in `try/catch` and fall back cleanly to defaults.

---

## 3. Current Codebase Understanding & Architecture Validation

### B. Current Codebase Understanding
Inspected workspace root (`C:\Users\mahdy\Desktop\Project\ChatGpt\Salahaddin_University\Materials\Project`):
- `.gitignore` — Ignores `proposal-docs/`, `.env`, `*.key`, OS/editor files, `node_modules/`, `dist/`.
- `README.md` — Project overview and 7-step plan.
- `proposal-docs/` — Local-only documentation (ignored by Git).
- `implementation_plan/` — Contains `implementation_plan_ID_1.md` (superseded by this `ID_2` plan).
- **Application code:** Greenfield (no `index.html`, `css/`, or `js/` files yet).

### Architecture Validation
- **No-Build, Dual-Run Architecture (`python -m http.server` AND `file://`):**
  - Classic `<script defer>` files attaching modules onto `window.StudyApp` avoid ES module CORS failures when someone opens `index.html` by double-clicking it, while working identically on `python -m http.server`.
  - CDN `<script>` tags for `marked` and `DOMPurify` (using reliable jsDelivr URLs) work in both `http://localhost` and `file://`.
- **Planned File Structure:**
  ```text
  index.html          # Semantic HTML shell: header, Setup Banner, Main Study Workspace, Settings View
  css/
    styles.css        # Design tokens (:root), responsive layout, Markdown styles, accessible states
  js/
    storage.js        # Safe localStorage wrapper
    presets.js        # Models list + built-in combined presets + CRUD helpers
    pdf.js            # PDF validation + FileReader Base64 encoding + file metadata
    gemini.js         # Gemini Interactions API pure fetch() client (multimodal PDF document block)
    renderer.js       # marked.js + DOMPurify safe Markdown renderer (with plain-text fallback)
    app.js            # App state, DOM wiring, setup banner, workspace & settings views
  ```

---

## 4. Step-by-Step Implementation & Task Breakdown

### Ordered Implementation Sequence
1. Create Git checkpoint branch `step-1-pdf-summary`.
2. Build `js/storage.js` and `js/presets.js`.
3. Build `js/pdf.js` (PDF validation & Base64 encoding).
4. Build `js/gemini.js` (Interactions API `fetch` with native PDF document block).
5. Build `js/renderer.js` (`marked.js` + `DOMPurify` safe Markdown rendering).
6. Build `index.html` and `css/styles.css` (semantic HTML, top API-key setup banner, Study Workspace, Settings View, Markdown typography).
7. Build `js/app.js` (wire everything, handle loading/cancel/error/empty states).
8. Test via `python -m http.server` and direct `file://` double-click, verify mobile/accessibility/anti-slop compliance, and commit cleanly.

---

### Granular Tasks

```markdown
Task 1 — Create Git Checkpoint Branch

Files:
- (Git repository state only)

Changes:
- Verify clean working tree on `main`
- Create and switch to branch `step-1-pdf-summary`

Depends on:
- None

Done when:
- `git branch` shows `* step-1-pdf-summary`
```

```markdown
Task 2 — Create Safe Storage & Combined Presets Module

Files:
- js/storage.js
- js/presets.js

Changes:
- In `js/storage.js`: create `window.StudyApp.storage` with safe `get(key, fallback)`, `set(key, value)`, `remove(key)` using `try/catch` around `localStorage` and `JSON.parse`.
- In `js/presets.js`: create `window.StudyApp.presets` containing:
  - `MODELS`: `gemini-3.8-flash` (default), `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-4-hydrogen`.
  - `DEFAULT_PRESETS`: 3 combined presets (`{ id, name, systemInstruction, prompt, isDefault: true }`).
  - CRUD functions: `getAll()`, `getById(id)`, `save(preset)` (create or update), `remove(id)`, `resetDefaults()`.

Depends on:
- Task 1

Done when:
- Default presets and models load cleanly when `localStorage` is empty
- Adding, editing, deleting, and resetting combined presets persist safely
```

```markdown
Task 3 — Create Native PDF Validation & Base64 Module

Files:
- js/pdf.js

Changes:
- Create `window.StudyApp.pdf` with:
  - `MAX_PDF_BYTES = 50 * 1024 * 1024` (50 MB).
  - `validateFile(file)` checking `.pdf` extension / `application/pdf` MIME type, non-empty size, and `<= 50 MB`.
  - `readAsBase64(file)` returning `{ fileName, sizeBytes, sizeLabel, base64 }` using `FileReader.readAsDataURL` and stripping the `data:application/pdf;base64,` prefix cleanly.

Depends on:
- Task 1

Done when:
- Non-PDF, empty, and >50 MB files are rejected with clear messages
- Valid PDFs convert cleanly into Base64 data with formatted size label (e.g., `2.4 MB`)
```

```markdown
Task 4 — Create Gemini Interactions API Fetch Client

Files:
- js/gemini.js

Changes:
- Create `window.StudyApp.gemini` with `generatePdfSummary({ apiKey, model, systemInstruction, prompt, pdfBase64, signal })`:
  - Send `POST https://generativelanguage.googleapis.com/v1beta/interactions` via pure `fetch()`.
  - Headers: `Content-Type: application/json`, `Api-Revision: 2026-05-20`, `x-goog-api-key: apiKey`.
  - Body: `{ model, system_instruction: systemInstruction, input: [{ type: "document", data: pdfBase64, mime_type: "application/pdf" }, { type: "text", text: prompt }], store: false }`.
  - Parse non-OK responses using `{ error: { code, message } }` into clear user-friendly errors.
  - Extract and combine text from `data.steps` (`step.type === "model_output"` → `block.type === "text"`).

Depends on:
- Task 2, Task 3

Done when:
- Payload strictly matches Interactions API specification (no `temperature`/`top_p`/`top_k`, `text` after `document`)
- Returns extracted summary Markdown string or throws clean, readable errors
```

```markdown
Task 5 — Create Markdown Renderer (`marked.js` + `DOMPurify`)

Files:
- js/renderer.js

Changes:
- Create `window.StudyApp.renderer` with `renderMarkdown(container, markdownText)`:
  - If `window.marked` and `window.DOMPurify` are loaded: parse with `marked.parse(markdownText, { gfm: true, breaks: true })`, sanitize with `DOMPurify.sanitize(...)`, and set `container.innerHTML`.
  - Otherwise (offline fallback): clear container and set `textContent` safely inside a `<pre class="fallback-text">`.

Depends on:
- Task 1

Done when:
- Headings, bold, lists, tables, and code blocks render cleanly as formatted HTML
- Any unsafe `<script>` or `onerror` markup is stripped by `DOMPurify`
- Works safely even if CDN is unreachable
```

```markdown
Task 6 — Build Semantic HTML & Anti-Slop CSS

Files:
- index.html
- css/styles.css

Changes:
- In `index.html`:
  - Include CDN `<script>` tags for `marked` and `DOMPurify` (`defer`) followed by `js/storage.js`, `js/presets.js`, `js/pdf.js`, `js/gemini.js`, `js/renderer.js`, and `js/app.js` (`defer`).
  - Header with app title + `"Study"` and `"Settings"` view switch buttons.
  - **First-Time Inline API Setup Banner (Option A):** Visible when no API key is saved; includes `<label>`, password input with Show/Hide toggle, and `"Save Key"` button.
  - **Study View:**
    - PDF upload card (`.pdf` file input + drag-and-drop + file badge + clear button).
    - Controls card: `<select>` for Gemini Model, `<select>` for Combined Preset, expandable `<details>` showing active System Instruction & Prompt, `"Generate Summary"` button, `"Cancel"` button, and `aria-live="polite"` status/error box.
    - Output card: Empty state before first run, loading state, `.markdown-body` container, and `"Copy Summary"` button.
  - **Settings View:**
    - API Key management form (save / show-hide / clear).
    - Combined Presets manager: list of saved presets (Edit / Delete / Select) + form to Create or Edit a preset (Name, System Instruction, Prompt) + `"Reset Default Presets"` button.
- In `css/styles.css`:
  - `:root` design tokens (60% `#f8f9fa`, 30% `#ffffff`, 10% `#7c1d23`, text `#1f2937`).
  - Full `.markdown-body` typography (`max-width: 65ch`, `line-height: 1.6`, clean tables, code blocks, lists).
  - Accessible `:focus-visible`, `:disabled`, responsive mobile layout (`390px` safe), and `@media (prefers-reduced-motion: reduce)`.

Depends on:
- Task 1

Done when:
- All inputs have proper `<label>`s, all actions use `<button>`, single `<h1>`, sequential headings
- Clean design with zero AI slop (no purple gradients, no emojis, no fake stats)
```

```markdown
Task 7 — Wire Application Controller

Files:
- js/app.js

Changes:
- Initialize state on `DOMContentLoaded`.
- Toggle visibility of the top **No API Key Setup Banner** based on whether an API key exists in `localStorage`.
- Wire Study/Settings tab navigation, PDF file selection & drag-drop, Model & Preset `<select>` persistence, `<details>` preview updates, `"Generate Summary"` + `"Cancel"` (`AbortController` + 90s timeout), `"Copy Summary"`, and full Settings CRUD forms with inline validation.

Depends on:
- Tasks 2, 3, 4, 5, 6

Done when:
- Complete workflow works end-to-end without console errors
- Both `python -m http.server` and direct `file://` opening work cleanly
```

```markdown
Task 8 — Browser, API & Anti-Slop Verification

Files:
- (Verification only; fix any issues found in Tasks 2–7)

Changes:
- Test with `python -m http.server` AND direct `index.html` double-click (`file://`).
- Test all error states, live Gemini PDF summarization across the 4 models, Settings CRUD, mobile viewport (`390px`), keyboard navigation, and anti-slop checklist.
- Commit clean Step 1 code to `step-1-pdf-summary`.

Depends on:
- Task 7

Done when:
- All test scenarios pass cleanly
```

---

## 5. Testing & Verification Plan

1. **First-Time Experience (No API Key):** Open app with empty `localStorage` → top inline Setup Banner appears clearly; saving key hides banner and updates Settings input.
2. **PDF Validation:** Upload `.txt`/`.jpg` → blocked with clear error. Upload `>50 MB` PDF → blocked with clear size error. Upload real lecture PDF → shows filename and size.
3. **Presets & Settings CRUD:** Add a new combined preset, edit it, switch to Study view, verify it appears in the dropdown and preview, reload page → persists cleanly. Delete custom preset → reverts cleanly.
4. **Live Gemini Multimodal PDF Summarization:** Test uploading a real university lecture PDF (including slides/diagrams) with `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.6-flash`, and `gemini-4-hydrogen` → Markdown summary renders with proper headings, bold terms, bullets, and tables.
5. **Loading, Cancel & Error States:** Double-click protection works (`disabled` during request); `"Cancel"` aborts request cleanly; invalid API key displays parsed `{ error.message }`.
6. **Dual Run Mode & Mobile/Accessibility:** Works on both `http://localhost:8000` and `file:///.../index.html`; `390px` mobile width has zero horizontal scroll; keyboard-only (`Tab`/`Enter`/`Space`) navigation works everywhere.
