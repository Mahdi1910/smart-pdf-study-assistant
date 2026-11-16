# Implementation Plan — ID 1: Step 1 (PDF Upload, Model Selection, Editable Prompts & Summary Logic)

**Project:** Smart PDF Study Assistant  
**Plan ID:** `implementation_plan_ID_1`  
**References Followed:**
- `proposal-docs/web-design-guide.md` (Good vs. Bad Website Design & Vanilla HTML/CSS/JS Rules)
- `proposal-docs/aislope.md` (Anti-Slop UI/UX & Accessibility Rules)
- Gemini API Local Documentation via Doc Expert CLI (`python app.py gemini-api`)

---

## 1. Request Understanding, Goal & Scope

### A. Request Understanding
- **Type:** New Feature / Greenfield Foundation (Step 1 of 7)
- **User Goal:** Build the first working version of the **Smart PDF Study Assistant** web application using **Vanilla HTML, CSS, and JavaScript**. A student should be able to upload a PDF file, choose one of four Gemini AI models, select from saved (and editable) **System Instructions** and **Prompts**, and generate a study-focused summary.
- **Expected Behavior:**
  1. **Main Page (Tool-First, Clean UI):**
     - Upload a **PDF file** (`.pdf` only) and extract its text cleanly in the browser using a PDF parsing library (`PDF.js`).
     - Select a **Gemini Model** from a dropdown:
       - `gemini-3.8-flash` (Gemini 3.8 Flash — balanced, recommended default)
       - `gemini-3.5-flash-lite` (Gemini 3.5 Flash-Lite — fastest, lowest cost)
       - `gemini-3.6-flash` (Gemini 3.6 Flash)
       - `gemini-4-hydrogen` (Gemini 4 Hydrogen — fast, latest reasoning/knowledge work)
     - Select a **System Instruction** preset and a **Prompt** preset (populated with built-in study-summary defaults + any custom ones created by the user).
     - Click **"Generate Summary"** → shows clear loading state (`"Reading PDF…"` → `"Generating summary…"`), calls the Gemini **Interactions API**, and displays the formatted summary clearly.
  2. **Settings Panel / View:**
     - Enter and save the user's **Gemini API Key** in browser `localStorage` (never hardcoded in source files).
     - **Create, Edit, Save, and Delete** custom **System Instructions** and **Prompts** (stored in `localStorage`, with an option to reset built-in defaults if needed).
- **Scope:** Strictly **Step 1** (foundation layout + Settings + PDF upload/parsing + Gemini Interactions API client + editable System Instructions & Prompts + Summary display).

### Goal & Scope
- **What are we building?** A clean, responsive, accessible Vanilla HTML/CSS/JS single-page web app with modular JS files (`index.html`, `css/styles.css`, `js/storage.js`, `js/prompts.js`, `js/pdf.js`, `js/gemini.js`, `js/app.js`).
- **What problem does it solve?** Eliminates passive PDF re-reading by turning lecture PDFs into structured, chunked, exam-ready study summaries—while letting students control the AI model, instructions, and prompts to fit their subject.

### Non-Goals / Out of Scope
Do **NOT** build any of the following in Step 1 (reserved for Steps 2–7):
- **Step 2:** Multiple Choice & True/False quiz generation/checking
- **Step 3:** Fill-in-the-Blank, Short Q&A (`"why/how"`), Answer in Your Own Words, or mixed exam mode
- **Step 4:** Interactive Flashcards
- **Step 5:** Study customization (PDF page-range picker, question count/types, answer timing, retry wrong answers only)
- **Step 6:** Export & Import JSON/file logic
- **Step 7:** Final cross-feature polish (though Step 1 will already follow clean design & anti-slop rules from the start)
- **Backend / Node.js server:** Not included; Step 1 runs directly in the browser with a static local server and user-provided Gemini API key in `localStorage`.

---

## 2. Requirements & Edge Cases

### Requirements

#### First Requirement / Safety Baseline
- **Git Backup First:** Before creating or modifying any application files, create a checkpoint branch or commit (e.g., `git checkout -b step-1-pdf-summary` from clean `main`) so we have a safe rollback point.

#### Must-Have
1. **PDF-Only Upload & Text Extraction:**
   - Accept only `.pdf` (`application/pdf`) files via file input (and optional drag-and-drop zone with accessible `<button>`/`<label>`).
   - Parse text page-by-page using **PDF.js** (`pdfjs-dist`), showing file name, page count, and extracted character count.
2. **Gemini Interactions API Integration (Verified via Doc Expert):**
   - Call `POST https://generativelanguage.googleapis.com/v1beta/interactions` using `fetch` with headers:
     - `Content-Type: application/json`
     - `x-goog-api-key: <user_api_key>`
     - `Api-Revision: 2026-05-20`
   - Request payload:
     - `model`: selected model ID (`gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.8-flash`, or `gemini-4-hydrogen`)
     - `system_instruction`: selected system instruction text
     - `input`: combined selected prompt + extracted PDF text
     - `store`: `false` (do not store student study notes server-side)
   - **Critical API Rule (from Doc Expert):** Do **not** send `temperature`, `top_p`, or `top_k` (ignored/deprecated on Gemini 3.6+ and Gemini 4 models and will cause `400` errors in future releases). Also do **not** hardcode `thinking_level: "minimal"` because `gemini-3.8-flash` and `gemini-4-hydrogen` do not support `"minimal"`; let each model use its default thinking behavior.
   - Read text from `data.steps` where `step.type === "model_output"` and `block.type === "text"`.
3. **Model Selector:**
   - Accessible `<select>` on the main page listing all 4 requested models, with `gemini-3.8-flash` selected by default (and remembering the user's last selected model in `localStorage`).
4. **Built-in + Editable System Instructions & Prompts:**
   - Preload researched default **System Instructions** and **Prompts** based on Gemini API document-summarization best practices and learning science (*Chunking*, strict grounding in PDF content, no hallucination):
     - **Default System Instructions (3 presets):**
       1. *Academic Study Tutor (Chunked & Clear)* — *"You are an expert academic study tutor. Summarize the provided lecture or textbook content strictly based on the text given. Never invent facts outside the document. Organize ideas into small, clear chunks (3–5 key points per section) using simple, direct language so a student can understand and remember them easily for exams."*
       2. *Exam-Focused Concept Extractor* — *"You are an exam preparation assistant. Extract only testable concepts, definitions, formulas, cause-and-effect relationships, and comparisons directly from the provided document. Keep explanations concise, accurate, and grounded in the source text."*
       3. *Beginner-Friendly Explainer (9th-Grade Level)* — *"You are a patient teacher explaining university material in very simple, clear English. Break complex ideas from the provided document into short, easy-to-understand steps and plain examples without losing accuracy."*
     - **Default Summary Prompts (3 presets):**
       1. *Structured Exam Summary* — *"Read the study material below and create a clear study summary with: (1) Main Topic in 1–2 sentences, (2) Core Concepts grouped into 3–5 clear sections with short bullet points, (3) Key Terms & Definitions, and (4) Important Takeaways to remember for an exam."*
       2. *Quick Revision Sheet (Ultra-Short)* — *"Create a fast 1-page revision sheet from the study material below. List only the most important points, definitions, and rules in short, scannable bullets."*
       3. *Step-by-Step Breakdown* — *"Break down the study material below in logical order. Explain how each main idea works, why it matters, and list any important comparisons or processes clearly."*
   - **Settings View/Modal:** Users can add new System Instructions or Prompts, edit existing ones, delete custom ones, and save their Gemini API key.
   - **Main Page Selectors:** Two `<select>` dropdowns on the main page so the user can pick any saved **System Instruction** and any saved **Prompt** before clicking **Generate Summary** (with a quick preview/expand toggle if desired).
5. **Clean, Anti-Slop UI/UX (`web-design-guide.md` & `aislope.md`):**
   - Tool-first layout (no marketing hero, no purple-to-blue gradient, no emoji icons, no fake testimonials/stats).
   - Clean academic palette (60% warm off-white `#f8f9fa`, 30% crisp white `#ffffff` surfaces, 10% Salahaddin burgundy `#7c1d23` accent + `#1f2937` readable text, WCAG `≥ 4.5:1` contrast).
   - Semantic HTML (`<header>`, `<main>`, `<section>`, `<button>`, `<label>`, `<h1>`–`<h3>`), visible `:focus-visible` outlines, mobile-first layout (`390px` safe, zero horizontal scroll), body text `≥ 16px`, summary reading width `max-width: 65ch` with `line-height: 1.6`.
   - Safe DOM rendering: render AI markdown/text safely (using `textContent` and controlled DOM element creation—never raw `innerHTML` injection of untrusted AI output).

#### Should-Have
- Show a clean **PDF info badge** after upload (file name, total pages, extracted word/character count).
- **Copy Summary** button with `"Copied!"` confirmation feedback.
- Warning banner if the user tries to generate without an API key, with a one-click button to open **Settings**.

#### Nice-to-Have
- Clear **"Reset Default Prompts"** button in Settings to restore built-in presets without deleting custom ones.

### Edge Cases & How Each Will Be Handled
1. **Non-PDF file selected (e.g., `.docx`, `.png`, `.txt`):** Validate file extension and MIME type (`file.type === "application/pdf"` or `.toLowerCase().endsWith(".pdf")`); reject with a clear inline error message (*"Only PDF files are accepted. Please select a .pdf file."*).
2. **Scanned / image-only PDF (0 characters extracted):** Detect empty/near-empty extracted text (`trimmed.length < 30`) and show a helpful inline message explaining that no selectable text was found in this PDF (so the user isn't charged an API call on empty input).
3. **Very large PDF / long text:** Measure extracted character count; if text exceeds a safe free-tier warning threshold (e.g., >150,000 characters), warn the user clearly before sending or truncate safely with a visible notice so they know what happened.
4. **Missing or invalid Gemini API key:** Check for non-empty API key before calling `fetch`; if missing, focus/highlight the Settings link with a clear message (*"Please add your Gemini API key in Settings first."*). If API returns `401`/`403`, show the parsed `error.message` clearly.
5. **API failures (`400`, `429` rate limit, network offline, timeout, or CORS issue):** Wrap `fetch` in `try/catch/finally` with `AbortController` timeout (e.g., 60s), parse the Interactions API JSON `{ error: { code, message } }`, and display a clear, non-technical error message + retry button.
6. **Rapid double-clicks while generating:** Disable the `"Generate Summary"` button immediately on submit, change label to `"Generating summary…"`, and re-enable inside `finally`.
7. **Empty custom System Instruction or Prompt in Settings:** Prevent saving empty title or empty body text; show inline validation next to the field (never just a red border).
8. **Corrupted `localStorage` data:** Wrap `JSON.parse()` in `try/catch` inside `storage.js` and fall back cleanly to built-in defaults if stored data is invalid.
9. **XSS / malformed HTML from AI response:** Parse basic markdown headings/bullets/bold safely into DOM nodes using `document.createElement` and `textContent` (never raw `innerHTML`).

---

## 3. Current Codebase Understanding & Architecture Validation

### B. Current Codebase Understanding
Inspected workspace root (`C:\Users\mahdy\Desktop\Project\ChatGpt\Salahaddin_University\Materials\Project`):
- `.gitignore` — Ignores `proposal-docs/`, `.env`, `*.key`, OS/editor files, `node_modules/`, `dist/`.
- `README.md` — Project overview and 7-step plan.
- `proposal-docs/` — Local-only reference documents (ignored by Git):
  - `Smart PDF Study Assistant Form.pdf`
  - `Smart_PDF_Study_Assistant_Proposal.pdf`, `_v2.pdf`, `_v3.pdf`
  - `images.png` (Salahaddin University logo)
  - `proposal-guide.md`, `web-design-guide.md`, `aislope.md`
- **Existing application code:** None yet (greenfield Step 1). No `index.html`, `css/`, or `js/` files exist yet.

### Proposed Clean Architecture (Vanilla HTML, CSS, ES Modules)
Because this is a pure client-side **HTML + CSS + Vanilla JavaScript** project with ES modules (`<script type="module">`) and PDF.js worker loading, running via a tiny local static server (e.g., `python -m http.server` or VS Code Live Server) avoids `file://` CORS issues with ES modules and PDF.js workers.

Planned file structure:
```text
index.html          # Semantic HTML shell: header, Main Study workspace, Settings dialog/panel
css/
  styles.css        # Design tokens (:root), responsive layout, accessible states, summary typography
js/
  storage.js        # Safe localStorage wrapper (API key, selected model, saved instructions/prompts)
  prompts.js        # Built-in default System Instructions & Prompts + CRUD helpers
  pdf.js            # PDF.js loader & PDF text extraction logic + validation
  gemini.js         # Gemini Interactions API REST fetch client + error parser + response extractor
  renderer.js       # Safe DOM renderer for formatted study summaries (headings, lists, bold, no raw innerHTML)
  app.js            # App state, DOM bindings, Main View + Settings View controller
```

### Validation Before Coding
- **Gemini API endpoints & rules verified against `doc-expert` (`python app.py gemini-api`):**
  - Interactions API endpoint `https://generativelanguage.googleapis.com/v1beta/interactions` with header `Api-Revision: 2026-05-20` and `x-goog-api-key`.
  - All 4 requested model IDs verified in official docs: `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.8-flash`, `gemini-4-hydrogen`.
  - Confirmed `temperature` / `top_p` / `top_k` must **not** be sent.
  - Confirmed error schema `{ error: { code, message } }` and response reading via `data.steps` (`step.type === "model_output"` → `block.type === "text"`).
- **PDF parsing:** PDF.js (`pdfjs-dist` ESM CDN) runs 100% client-side in Vanilla JS and prepares cleanly for Step 5's page-range selection (since PDF.js extracts text page-by-page).

---

## 4. Step-by-Step Implementation & Task Breakdown

### Ordered Implementation Sequence
1. Create a Git checkpoint branch (`step-1-pdf-summary`) from clean `main`.
2. Create `js/storage.js` and `js/prompts.js` (default presets + CRUD state persistence).
3. Create `js/pdf.js` (PDF validation + PDF.js page-by-page text extraction).
4. Create `js/gemini.js` (Interactions API `fetch` client for all 4 models, error handling, timeout).
5. Create `js/renderer.js` (safe DOM rendering for AI summary output).
6. Create `index.html` and `css/styles.css` (semantic, accessible, responsive, anti-slop UI for Main Page + Settings).
7. Create `js/app.js` (wire state, upload flow, Settings CRUD, model/prompt selectors, summary generation, loading/error states).
8. Test all happy-path and failure scenarios manually in a browser (`python -m http.server`) and commit clean Step 1 code.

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
- `git status` is clean
```

```markdown
Task 2 — Create Safe Storage & Prompt/Instruction Preset Modules

Files:
- js/storage.js
- js/prompts.js

Changes:
- In `js/storage.js`: implement safe `getItem` / `setItem` / `removeItem` wrappers using `try/catch` around `JSON.parse` and `localStorage` access (namespaced keys e.g. `spsa_api_key`, `spsa_selected_model`, `spsa_system_instructions`, `spsa_prompts`, `spsa_selected_sys_id`, `spsa_selected_prompt_id`).
- In `js/prompts.js`:
  - Define the 4 supported models metadata list (`gemini-3.8-flash` default, `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-4-hydrogen`).
  - Define 3 built-in System Instruction presets and 3 built-in Summary Prompt presets.
  - Implement CRUD helper functions (`getSystemInstructions`, `saveSystemInstruction`, `deleteSystemInstruction`, `getPrompts`, `savePrompt`, `deletePrompt`, `resetDefaultPresets`) enforcing non-empty title & content.

Depends on:
- Task 1

Done when:
- Built-in presets load cleanly when `localStorage` is empty
- Creating, editing, and deleting custom System Instructions and Prompts persist across page reloads
- Corrupted JSON in `localStorage` safely falls back to defaults without throwing
```

```markdown
Task 3 — Create PDF Upload & Text Extraction Module

Files:
- js/pdf.js

Changes:
- Load PDF.js (`pdfjs-dist` ESM from CDN) and configure its matching worker URL.
- Implement `validatePdfFile(file)` checking PDF MIME type / `.pdf` extension and non-empty file size.
- Implement `extractPdfText(file, onProgress)` reading `file.arrayBuffer()`, iterating pages `1..numPages` with `page.getTextContent()`, reporting progress per page, and returning `{ fileName, pageCount, text, charCount, wordCount }`.
- Reject scanned/empty PDFs with a clear error message if extracted text is empty (`< 30` chars).

Depends on:
- Task 1

Done when:
- Non-PDF files are rejected with a clear message
- Valid university lecture PDFs extract clean text with accurate page count and word/character count
- Empty/scanned PDFs return a helpful message rather than empty strings
```

```markdown
Task 4 — Create Gemini Interactions API Client

Files:
- js/gemini.js

Changes:
- Implement `generateSummary({ apiKey, model, systemInstruction, prompt, pdfText, signal })`:
  - Validate `apiKey`, `model` (one of the 4 allowed IDs), and non-empty `pdfText`.
  - Send `POST https://generativelanguage.googleapis.com/v1beta/interactions` with `Content-Type: application/json`, `x-goog-api-key`, and `Api-Revision: 2026-05-20`.
  - Build payload `{ model, system_instruction, input, store: false }` (omitting `temperature`, `top_p`, `top_k`, and not forcing `thinking_level`).
  - Handle non-OK responses by parsing `{ error: { code, message } }` into clear user-friendly errors (401/403 API key error, 429 rate limit, 400 invalid request, network/timeout error).
  - Extract text from `data.steps` (`step.type === "model_output"` → `block.type === "text"`).

Depends on:
- Task 2

Done when:
- Request matches official Gemini Interactions API schema verified by Doc Expert
- Successful responses return clean summary text
- Missing API key, 400/401/403/429 errors, and timeouts throw readable error messages
```

```markdown
Task 5 — Create Safe Summary DOM Renderer

Files:
- js/renderer.js

Changes:
- Implement `renderSummaryText(container, rawText)` that converts line-based markdown structure (`#`/`##`/`###` headings, `-`/`*` bullet lists, numbered lists, `**bold**` inline spans, and paragraphs) into safe DOM nodes using `document.createElement` and `textContent`.
- Ensure zero raw `innerHTML` usage with AI output.

Depends on:
- Task 1

Done when:
- Headings, lists, bold terms, and paragraphs render cleanly in the summary container
- HTML-like strings inside PDF/AI text (e.g., `<script>` or `<div>` in CS slides) display safely as literal text without executing or breaking layout
```

```markdown
Task 6 — Build Semantic HTML Structure & Anti-Slop CSS

Files:
- index.html
- css/styles.css

Changes:
- In `index.html`:
  - Semantic landmarks: `<header>` (title + navigation tabs/buttons for **Study Workspace** and **Settings**), `<main>`, `<section>` blocks, and clean `<footer>`.
  - Main Workspace view:
    1. **PDF Upload Control:** `<label>` + `<input type="file" accept=".pdf,application/pdf">` + drag-and-drop area + file metadata display.
    2. **Study Configuration Row:** `<select>` for Gemini Model, `<select>` for System Instruction, `<select>` for Prompt (plus an expandable preview `<details>` so users can inspect what the selected instruction/prompt says).
    3. **Action & Status Area:** `"Generate Summary"` `<button type="button">`, `"Cancel"` button during active request, accessible `aria-live="polite"` status/error banner.
    4. **Summary Output Area:** Clean reading card (`max-width: 65ch`), `"Copy Summary"` button, and empty-state prompt before first generation.
  - Settings view:
    1. **API Key Form:** `<label>` + password/text toggle `<input>` + Save/Clear buttons + note that the key stays in local browser storage only.
    2. **System Instructions Manager:** List of saved instructions (edit/delete/select) + form to add or update an instruction.
    3. **Prompts Manager:** List of saved prompts (edit/delete/select) + form to add or update a prompt + `"Reset Defaults"` button.
- In `css/styles.css`:
  - Define `:root` color, typography, and spacing tokens (60-30-10 rule, off-white background `#f8f9fa`, white surface `#ffffff`, Salahaddin burgundy `#7c1d23` accent, dark readable text `#1f2937`).
  - Enforce WCAG contrast `≥ 4.5:1`, `:focus-visible` outline, `16px+` body text, `line-height: 1.6`, mobile-first single-column layout scaling cleanly with CSS Grid/Flexbox, `44px` minimum touch targets on mobile, and `@media (prefers-reduced-motion: reduce)`.
  - Zero purple gradients, zero emoji icons, zero unclickable hover jumps.

Depends on:
- Task 1

Done when:
- HTML passes semantic/accessibility checks (all inputs labeled, real buttons, single `<h1>`, sequential headings)
- Layout has zero horizontal overflow at `390px` mobile and `1280px` desktop
- Matches all rules in `proposal-docs/web-design-guide.md` and `proposal-docs/aislope.md`
```

```markdown
Task 7 — Wire Application Controller & Full Step 1 State

Files:
- js/app.js

Changes:
- Initialize app state on `DOMContentLoaded` from `storage.js` and `prompts.js`.
- Handle switching between **Study Workspace** and **Settings** views cleanly.
- Bind PDF upload (file input + drag-and-drop) to `pdf.js`, showing progress and extracted file stats.
- Bind Model, System Instruction, and Prompt dropdowns on Main Page to save user selections and update preview text.
- Bind `"Generate Summary"` with `AbortController` (supporting `"Cancel"`), button disabling, loading messages, error banner with action link to Settings if API key is missing, and `renderer.js` output + `"Copy Summary"`.
- Bind Settings CRUD forms (save/clear API key, create/edit/delete System Instructions & Prompts) with inline validation and immediate sync back to Main Page dropdowns.

Depends on:
- Tasks 2, 3, 4, 5, 6

Done when:
- Complete flow works end-to-end: save API key in Settings → create/edit a custom prompt → return to Main Page → pick model + system instruction + prompt → upload PDF → generate and copy summary
```

```markdown
Task 8 — Browser Verification, Accessibility & Anti-Slop Audit

Files:
- (Verification only; fix any bugs found in Tasks 2–7)

Changes:
- Serve locally via `python -m http.server` and verify all user journeys, mobile responsiveness (`390px`), keyboard-only navigation (`Tab`, `Enter`, `Space`), error states, and real Gemini API call (or mock/live key check).
- Commit Step 1 changes cleanly to `step-1-pdf-summary` (and merge to `main` once approved).

Depends on:
- Task 7

Done when:
- All manual test scenarios pass with zero console errors
- Accessibility and anti-slop checklists pass
```

---

## 5. Testing & Verification Plan

### Logic & Validation Checks
- **Storage Fallback Check:** Put invalid JSON into `localStorage.spsa_prompts` and reload → app catches parse error and loads default presets cleanly.
- **Prompt CRUD Check:** Add, edit, and delete a custom System Instruction and Prompt in Settings → verify Main Page dropdowns update immediately and persist after browser refresh.
- **PDF Validation Check:** Upload a `.txt` or `.png` file → rejected with clear inline message without calling API. Upload a valid multi-page lecture PDF → extracts text and shows accurate page & word count.

### API & Error-Handling Scenarios
- **Missing API Key:** Click `"Generate Summary"` without a key → blocks request and prompts user to add key in Settings.
- **Invalid API Key (`401`/`403`):** Enter fake key → displays parsed Gemini API error message cleanly without crashing.
- **Happy Path (All 4 Models):** Test generating a summary with `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.8-flash`, and `gemini-4-hydrogen` using a real key and real lecture PDF → returns structured summary via Interactions API (`v1beta/interactions`).
- **Rapid Double-Click / Cancel:** Click `"Generate Summary"` → button disables immediately (`"Generating summary…"`), `"Cancel"` aborts the active `fetch` cleanly and restores button state.
- **Safe Rendering:** Summarize a Computer Science PDF containing HTML/code tags (e.g., `<div>`, `<script>`, `<html>`) → rendered safely as text inside the summary.

### UI, Accessibility & Anti-Slop Manual Verification
- **Mobile (`390px`) & Desktop (`1280px`):** Open browser DevTools responsive mode → zero horizontal scroll, readable text (`≥ 16px`), touch-friendly buttons.
- **Keyboard Navigation:** Navigate entire app (Main Page + Settings) using only `Tab`, `Shift+Tab`, `Enter`, and `Space` → visible focus ring on every control, no trapped focus.
- **Anti-Slop Audit:** Confirm zero purple gradients, zero emojis as UI icons, zero fake stats/hero banners, and clear contrast across all text/buttons.
