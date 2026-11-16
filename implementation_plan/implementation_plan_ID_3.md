# Implementation Plan — ID 3: Step 1 (Gemini Files API Upload, Interactions API, Combined Presets & Local Vendor Markdown)

**Project:** Smart PDF Study Assistant  
**Plan ID:** `implementation_plan_ID_3` *(Supersedes `implementation_plan_ID_2.md` with user-approved updates)*  
**References Followed:**
- `proposal-docs/web-design-guide.md` (Good vs. Bad Website Design & Vanilla HTML/CSS/JS Rules)
- `proposal-docs/aislope.md` (Anti-Slop UI/UX & Accessibility Rules)
- Gemini API Official Documentation via Doc Expert CLI (`python app.py gemini-api`)

---

## 1. Request Understanding, Goal & Scope

### A. Request Understanding
- **Type:** New Feature / Greenfield Foundation (Step 1 of 7)
- **User Goal:** Build the first working version of **Smart PDF Study Assistant** using **Vanilla HTML, CSS, and JavaScript**. A student uploads a PDF file via the **Gemini Files API** (no inline Base64 PDF option), picks one of 4 Gemini models, selects a combined Study Preset (System Instruction + Prompt), and views a cleanly rendered Markdown summary.
- **Confirmed Architectural Choices:**
  1. **PDF Upload Method:** **Gemini Files API** (`upload/v1beta/files` resumable upload → poll `GET /v1beta/{file.name}` until `ACTIVE` → pass `file.uri` to `v1beta/interactions`). **No inline Base64 PDF option.** Supports up to **2 GB / 1000 pages** and keeps the uploaded file URI reusable for **48 hours**.
  2. **AI Endpoint:** **Gemini Interactions API** (`POST https://generativelanguage.googleapis.com/v1beta/interactions`) via pure browser **`fetch()`**.
  3. **Markdown Rendering (`marked.js` + `DOMPurify` Stored Locally):** Download `marked.min.js` and `purify.min.js` locally into `vendor/` so Markdown rendering works 100% locally with zero internet/CDN dependency for rendering.
  4. **First-Time Missing API Key UX:** Inline setup card/banner at the top of the Study View (Option A) with `<input>` + **Save Key** button—no popup modal.
  5. **Combined Presets:** **1 combined preset** (`{ id, name, systemInstruction, prompt }`) selectable from 1 dropdown on the Main Page, and addable/editable/deletable in **Settings** (`localStorage`).
  6. **Local Execution Compatibility:** Classic `<script defer>` files using a `window.StudyApp` namespace so the app works both via **`python -m http.server`** (recommended) and **double-clicking `index.html`** (`file://`).

### Goal & Scope
- **What are we building?** A clean, responsive, accessible Vanilla HTML/CSS/JS web app (`index.html`, `css/styles.css`, `vendor/marked.min.js`, `vendor/purify.min.js`, `js/storage.js`, `js/presets.js`, `js/pdf.js`, `js/gemini.js`, `js/renderer.js`, `js/app.js`).
- **What problem does it solve?** Turns university lecture PDFs directly into structured, chunked, exam-ready study summaries using Gemini's native multimodal PDF understanding—and caches the Files API `uri` so students don't have to re-upload the same PDF on repeated generations.

### Non-Goals / Out of Scope
Do **NOT** build any of the following in Step 1 (reserved for Steps 2–7):
- **Step 2:** Multiple Choice & True/False quiz generation/checking
- **Step 3:** Fill-in-the-Blank, Short Q&A (`"why/how"`), Answer in Your Own Words, or mixed exam mode
- **Step 4:** Interactive Flashcards
- **Step 5:** Study customization (page ranges, question counts/types, answer timing, retry wrong answers only)
- **Step 6:** Export & Import file logic
- **Step 7:** Cross-feature final polish
- **Inline Base64 PDF mode:** Explicitly excluded per user decision.
- **Backend server:** No Node.js/Python API proxy; static files only (`python -m http.server` or `file://`).

---

## 2. Requirements & Edge Cases

### Requirements

#### First Requirement / Safety Baseline
- **Git Backup First:** Before creating or modifying any application files, create a checkpoint branch (`git checkout -b step-1-pdf-summary`) from clean `main`.

#### Must-Have
1. **PDF-Only Selection & Validation:**
   - Accept `.pdf` (`application/pdf`) files only via `<input type="file" accept=".pdf,application/pdf">` and drag-and-drop area.
   - Validate file type, non-empty size (`> 0` bytes), and Files API max size (`<= 2 GB`).
   - Show file name and formatted size (KB / MB) + `"Clear"` button.
2. **Gemini Files API Upload & Polling (Pure Browser `fetch()` — Verified via Doc Expert):**
   - **Step A — Start Resumable Upload:**
     - `POST https://generativelanguage.googleapis.com/upload/v1beta/files`
     - Headers:
       - `x-goog-api-key: <user_api_key>`
       - `X-Goog-Upload-Protocol: resumable`
       - `X-Goog-Upload-Command: start`
       - `X-Goog-Upload-Header-Content-Length: <file.size>`
       - `X-Goog-Upload-Header-Content-Type: application/pdf`
       - `Content-Type: application/json`
     - Body: `{ "file": { "display_name": "<file.name>" } }`
     - Extract upload URL from response header: `response.headers.get("x-goog-upload-url")`.
   - **Step B — Upload File Bytes:**
     - `POST <upload_url>`
     - Headers:
       - `X-Goog-Upload-Offset: 0`
       - `X-Goog-Upload-Command: upload, finalize`
       *(Note: Do NOT set `Content-Length` manually in browser `fetch()` because browsers forbid setting `Content-Length` programmatically and compute it automatically from `body: file`.)*
     - Body: `file` (raw `File` / `Blob` object—no Base64 overhead).
     - Read `fileInfo.file.name`, `fileInfo.file.uri`, and `fileInfo.file.state`.
   - **Step C — Poll Until `ACTIVE`:**
     - If `state === "PROCESSING"`, poll `GET https://generativelanguage.googleapis.com/v1beta/${file.name}` with header `x-goog-api-key` every ~2.5 seconds until `state === "ACTIVE"` (or `FAILED` / aborted / timed out).
   - **Reuse Uploaded File URI:**
     - Cache `{ fileName, fileSize, resourceName, fileUri }` in memory for the current selected PDF so if the user regenerates a summary with a different model or prompt for the **same PDF**, it skips re-uploading and reuses the `fileUri` immediately!
   - **Optional Cleanup:**
     - Provide a helper `deleteUploadedFile(apiKey, resourceName)` calling `DELETE https://generativelanguage.googleapis.com/v1beta/${resourceName}` when the user clicks `"Clear PDF"` (best-effort cleanup; files also expire automatically after 48 hours).
3. **Gemini Interactions API Summarization (Verified via Doc Expert):**
   - Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/interactions`
   - Headers:
     - `Content-Type: application/json`
     - `Api-Revision: 2026-05-20`
     - `x-goog-api-key: <user_api_key>`
   - Payload:
     ```json
     {
       "model": "<selected_model>",
       "system_instruction": "<preset_system_instruction>",
       "input": [
         {
           "type": "document",
           "uri": "<file_uri>",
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
   - **Verified Rules:** Place `text` prompt **after** `document` block; set `store: false`; do **not** send `temperature`, `top_p`, `top_k`, or hardcode `thinking_level: "minimal"`.
   - Extract text from `data.steps` (`step.type === "model_output"` → `block.type === "text"`).
4. **Model Selector (4 Models):**
   - `gemini-3.8-flash` (Default, balanced)
   - `gemini-3.5-flash-lite` (Fastest, lowest cost)
   - `gemini-3.6-flash`
   - `gemini-4-hydrogen` (Latest fast reasoning)
5. **First-Time Inline "No API Key Detected" Banner (Option A):**
   - Displayed cleanly at the top when no API key is saved in `localStorage`, with input + Show/Hide toggle + **Save Key** button.
6. **Combined Study Presets (Built-in + Editable in Settings):**
   - 3 built-in default presets (Academic Study Tutor, Exam-Focused Concept Extractor, Simple Beginner Explainer) with `{ id, name, systemInstruction, prompt, isDefault }`.
   - Main Page: 1 `<select>` dropdown + `<details>` preview.
   - Settings View: Add / Edit / Delete / Reset Defaults, stored in `localStorage`.
7. **Local Vendor Markdown Rendering (`vendor/marked.min.js` + `vendor/purify.min.js`):**
   - Download official minified `marked.min.js` and `purify.min.js` into `vendor/` and load them via local `<script defer src="vendor/...">` tags.
   - Render with `DOMPurify.sanitize(marked.parse(rawMarkdown, { gfm: true, breaks: true }))`.
8. **Clean, Anti-Slop UI/UX (`web-design-guide.md` & `aislope.md`):**
   - Tool-first layout, Salahaddin burgundy `#7c1d23` accent + `#f8f9fa` paper background + `#1f2937` text, WCAG contrast `≥ 4.5:1`, no purple gradients, no emoji icons, real `<button>`/`<label>`, `:focus-visible`, responsive down to `390px`.

#### Should-Have
- Step-by-step progress status during generation: `"Uploading PDF to Gemini…"` → `"Processing PDF…"` → `"Generating summary…"`
- `"Cancel"` button (`AbortController`) to stop upload/polling/generation cleanly.
- `"Copy Summary"` button with `"Copied"` feedback.

#### Nice-to-Have
- Remember last selected Model and Preset in `localStorage`.

### Edge Cases & How Each Will Be Handled
1. **Non-PDF or 0-byte file selected:** Reject immediately in `pdf.js` with clear inline message (*"Only valid PDF files are accepted."*).
2. **Browser CORS restriction on `x-goog-upload-url` response header:** Check `if (!uploadUrl)` after Step A; if missing/blocked by browser CORS policy, throw a clear, actionable message explaining that the Files API upload header was unavailable from the browser response rather than failing silently.
3. **File processing `FAILED` or polling timeout:** During polling, if `file.state === "FAILED"` or polling exceeds max attempts (e.g., 2 minutes), stop polling and show a clear error.
4. **User switches PDF before/after generation:** Clear the cached `fileUri` whenever a new file is selected or `"Clear"` is clicked so the old PDF is never summarized by mistake.
5. **Missing or invalid API key (`401`/`403`) / rate limit (`429`) / `400`:** Parse `{ error: { code, message } }` cleanly and display inline with action link to Settings.
6. **Rapid double-clicks while uploading/generating:** Disable `"Generate Summary"` immediately until `finally` restores it.
7. **Empty fields in Settings preset form:** Block save with inline field error text (not color-only).
8. **Corrupted `localStorage` JSON:** `try/catch` around `JSON.parse()` falling back to defaults.

---

## 3. Current Codebase Understanding & Architecture Validation

### B. Current Codebase Understanding
Inspected workspace root (`C:\Users\mahdy\Desktop\Project\ChatGpt\Salahaddin_University\Materials\Project`):
- `.gitignore`, `README.md`, `proposal-docs/` (gitignored), `implementation_plan/` (`ID_1`, `ID_2`).
- Greenfield application code (`index.html`, `css/`, `js/`, `vendor/` do not exist yet).

### Architecture Validation
- **Local Vendor Libraries:** Downloading `marked.min.js` and `purify.min.js` into `vendor/` removes external runtime dependencies for Markdown rendering and guarantees consistent rendering both on `python -m http.server` and `file://`.
- **No-Build Dual-Run Scripts:** Classic `<script defer>` tags with `window.StudyApp` namespace support both `python -m http.server` and double-clicking `index.html`.
- **Planned File Structure:**
  ```text
  index.html
  css/
    styles.css
  vendor/
    marked.min.js       # Local copy of marked
    purify.min.js       # Local copy of DOMPurify
  js/
    storage.js          # Safe localStorage wrapper
    presets.js          # 4 models + built-in combined presets + CRUD helpers
    pdf.js              # PDF file validation & metadata formatting
    gemini.js           # Gemini Files API (upload, poll, delete) + Interactions API fetch client
    renderer.js         # Local marked + DOMPurify Markdown renderer
    app.js              # App state, setup banner, Study & Settings views, AbortController
  ```

---

## 4. Step-by-Step Implementation & Task Breakdown

### Ordered Implementation Sequence
1. Create Git checkpoint branch `step-1-pdf-summary`.
2. Download `marked.min.js` and `purify.min.js` into `vendor/`.
3. Build `js/storage.js` and `js/presets.js`.
4. Build `js/pdf.js` (PDF-only validation & metadata).
5. Build `js/gemini.js` (Files API upload + poll + optional delete + Interactions API `fetch` client).
6. Build `js/renderer.js` (using local `vendor/marked.min.js` + `vendor/purify.min.js`).
7. Build `index.html` and `css/styles.css`.
8. Build `js/app.js` and run full verification (including live browser check of Files API CORS/upload + Interactions API + Markdown + mobile + keyboard).

---

### Granular Tasks

```markdown
Task 1 — Create Git Checkpoint Branch

Files:
- (Git repository state only)

Changes:
- Verify clean `main` branch and switch to `step-1-pdf-summary`

Depends on:
- None

Done when:
- `git branch` shows `* step-1-pdf-summary`
```

```markdown
Task 2 — Download Local Vendor Libraries (`marked` & `DOMPurify`)

Files:
- vendor/marked.min.js
- vendor/purify.min.js

Changes:
- Download official minified `marked.min.js` and `purify.min.js` locally into `vendor/`
- Verify both files are non-empty valid JS bundles

Depends on:
- Task 1

Done when:
- `vendor/marked.min.js` and `vendor/purify.min.js` exist locally and load cleanly in `<script defer>` tags
```

```markdown
Task 3 — Create Safe Storage & Combined Presets Module

Files:
- js/storage.js
- js/presets.js

Changes:
- `js/storage.js`: safe `get`, `set`, `remove` wrappers around `localStorage` with `try/catch`
- `js/presets.js`: 4 models (`gemini-3.8-flash` default, `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-4-hydrogen`), 3 built-in combined presets (`{ id, name, systemInstruction, prompt, isDefault }`), and CRUD + reset helpers

Depends on:
- Task 1

Done when:
- Presets and selected model persist across refreshes and recover from corrupted `localStorage`
```

```markdown
Task 4 — Create PDF Validation Module

Files:
- js/pdf.js

Changes:
- Implement `validateFile(file)` checking `.pdf` extension / `application/pdf` MIME type, `file.size > 0`, and `file.size <= 2 * 1024 * 1024 * 1024` (2 GB Files API limit)
- Implement `formatBytes(bytes)` for clean UI file size display

Depends on:
- Task 1

Done when:
- Non-PDF and empty files are rejected with clear error messages
- Valid PDFs return clean metadata `{ fileName, sizeBytes, sizeLabel }`
```

```markdown
Task 5 — Create Gemini Files API + Interactions API Fetch Client

Files:
- js/gemini.js

Changes:
- Implement `uploadPdfToFilesApi({ apiKey, file, onStatus, signal })`:
  1. `POST https://generativelanguage.googleapis.com/upload/v1beta/files` with resumable `start` headers → read `x-goog-upload-url` (throw clear error if missing/blocked)
  2. `POST <uploadUrl>` with `X-Goog-Upload-Offset: 0`, `X-Goog-Upload-Command: upload, finalize`, and `body: file`
  3. Poll `GET https://generativelanguage.googleapis.com/v1beta/${file.name}` every 2.5s until `file.state === "ACTIVE"` (handle `FAILED`, timeout, and `AbortSignal`)
  4. Return `{ resourceName: file.name, uri: file.uri, mimeType: file.mimeType || "application/pdf" }`
- Implement `deleteFileFromFilesApi({ apiKey, resourceName })` (`DELETE https://generativelanguage.googleapis.com/v1beta/${resourceName}`)
- Implement `generateSummaryFromFileUri({ apiKey, model, systemInstruction, prompt, fileUri, signal })`:
  - `POST https://generativelanguage.googleapis.com/v1beta/interactions` with `Api-Revision: 2026-05-20`, `x-goog-api-key`, `store: false`, `input: [{ type: "document", uri: fileUri, mime_type: "application/pdf" }, { type: "text", text: prompt }]`, and `system_instruction`
  - Parse `{ error: { code, message } }` on non-OK responses and extract text from `data.steps`

Depends on:
- Task 3, Task 4

Done when:
- Follows exact Files API + Interactions API REST specifications verified by Doc Expert
- Supports caching/reusing `fileUri` for repeated runs on the same PDF and clean error/abort handling
```

```markdown
Task 6 — Create Local Markdown Renderer

Files:
- js/renderer.js

Changes:
- Implement `renderMarkdown(container, markdownText)` using local `window.marked.parse(...)` and `window.DOMPurify.sanitize(...)`

Depends on:
- Task 2

Done when:
- Headings, lists, bold text, tables, and code blocks render cleanly and unsafe HTML is sanitized
```

```markdown
Task 7 — Build Semantic HTML, Anti-Slop CSS & App Controller

Files:
- index.html
- css/styles.css
- js/app.js

Changes:
- Build semantic HTML shell loading local `vendor/marked.min.js`, `vendor/purify.min.js`, and `js/*.js` via `<script defer>`
- Build top inline **No API Key Detected** setup banner (Option A), Study View (PDF upload, Model selector, Combined Preset selector + `<details>` preview, Generate/Cancel buttons, status messages, Markdown output + Copy button), and Settings View (API key + Combined Presets CRUD + Reset Defaults)
- Style with `:root` tokens (Salahaddin burgundy `#7c1d23`, warm `#f8f9fa` background, `#1f2937` text), `.markdown-body` typography (`max-width: 65ch`, `line-height: 1.6`), accessible `:focus-visible`, `:disabled`, and mobile-first responsive CSS (`390px` safe)
- Wire all state, file caching (`fileUri` reused per uploaded file), abort handling, and inline validation in `js/app.js`

Depends on:
- Tasks 3, 4, 5, 6

Done when:
- Complete Step 1 workflow runs cleanly on both `python -m http.server` and direct `file://` double-click
- Zero console errors and passes all anti-slop & accessibility checks
```

```markdown
Task 8 — Live Browser, Playwright Functional Testing & Visual Inspection

Files:
- (Verification only; temporary test screenshots saved outside repo in `%TEMP%`; fix any issues discovered)

Changes:
- Serve the app locally via `python -m http.server` (and also verify direct `file://` opening).
- Use **Playwright (`mcp__playwright`)** to run real browser checks across all states and interactions:
  1. Check zero console errors and zero uncaught page errors.
  2. Verify first-time **No API Key Detected** inline setup banner appears, accepts a key, saves to `localStorage`, and hides cleanly.
  3. Switch to **Settings**, test creating, editing, deleting, and resetting combined presets, and verify persistence across page reload.
  4. Verify PDF-only validation (reject non-PDF with clear inline error) and valid PDF selection metadata.
  5. Test full Summary flow (Files API upload/poll + Interactions API request/abort/error handling + `marked.js` & `DOMPurify` Markdown rendering of headings, tables, lists, code, and XSS protection).
  6. Verify mobile (`390x844`) and desktop (`1280x800`) viewports have zero horizontal overflow (`scrollWidth <= innerWidth`) and working keyboard focus (`Tab`/`Enter`).
  7. Capture visual snapshots of key states (Setup Banner, Study Workspace, Markdown Summary Output, Settings View, Mobile `390px`) in `%TEMP%` to inspect layout, contrast, and anti-slop compliance before committing.
- Commit clean Step 1 code to `step-1-pdf-summary`.

Depends on:
- Task 7

Done when:
- All verification checks pass cleanly
```

---

## 5. Testing & Verification Plan

1. **First-Time API Key Setup:** Empty `localStorage` shows top inline Setup Banner; saving key hides banner and syncs with Settings.
2. **Offline Vendor Rendering:** Confirm `marked.min.js` and `purify.min.js` load strictly from `vendor/` with zero external CDN requests for rendering; test tables, headings, lists, and XSS sanitization.
3. **PDF Validation:** Non-PDF and 0-byte files blocked cleanly; valid PDF shows name and size.
4. **Files API + Interactions API Flow:** Upload a real lecture PDF → `"Uploading PDF…"` → `"Processing PDF…"` → `"Generating summary…"` → Markdown summary renders; clicking `"Generate Summary"` again with a different model/preset reuses the cached `fileUri` without re-uploading.
5. **Cancel & Error States:** `"Cancel"` aborts upload/polling/generation cleanly; invalid key or API error displays `{ error.message }`.
6. **Dual Run Mode & Mobile/Accessibility:** Works on `python -m http.server` and `file://`; `390px` mobile width has zero sideways scroll; keyboard-only navigation works across all controls.
