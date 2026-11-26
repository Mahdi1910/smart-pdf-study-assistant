# Website Pages & Features — Smart PDF Study Assistant

**University:** Salahaddin University – Erbil (College of Science • Computer Science & IT Department)  
**Supervisor:** Akhin B. Moustafa  
**Team Members:** Mahdi Luqman Abdulrahman (Team Leader), Dler Karzan Mahmood  
**Week 1 Deliverable:** 22–28 November 2026  

---

## 1. Website Structure Overview
The website is designed as an **iLovePDF-style Single-Page Application (SPA)**. To students, it feels like multiple clean pages, but everything runs inside one web app so the page never reloads and uploaded PDFs stay ready in session memory.

The user flow follows 4 main stages:
1. **Home Hub:** A grid of seven study tool tiles and a **Settings & Data** tile.
2. **Tool Upload Landing:** A clean page to drag and drop or select a PDF (or reuse a previously uploaded PDF).
3. **Two-Part Studio Workspace:** Left canvas for the PDF card and study results, right sidebar for customizable options.
4. **Settings & Data:** Manage the Gemini API key, PDF engine, custom presets, and `.json` Export/Import.

---

## 2. Page 1: Home Hub (7 Study Tools & 1 Settings Tile)
A clean home page with an iLovePDF-style grid of visual cards. Each card has an icon, title, and short description:

- **Summarize PDF:** Turn lecture notes, slides, and textbook chapters into short, structured summaries.
- **Multiple-Choice Questions (MCQs):** Generate practice questions with 4 answer choices and instant explanations.
- **True / False Quiz:** Quick concept tests to verify definitions and key facts.
- **Fill-in-the-Blank Quiz:** Test memory by typing or selecting missing key terms.
- **Short Q&A:** Practice answering "Why" and "How" questions with AI feedback or self-check against a model answer.
- **Mixed Exam Quiz:** Set the number of questions for each type (e.g., 10 MCQs, 10 True/False, 5 Short Q&A) using either **Mixed Exam Sections** (grouped by type) or **Random Mix** (shuffled together).
- **Interactive Flashcards:** Create flip cards for active recall with "Know It" and "Study Again" tracking.
- **Settings & Data:** Manage your Gemini API key, PDF engine, custom presets, and `.json` Export/Import.

---

## 3. Page 2: Tool Upload Landing
When a student clicks any tile, this clean upload screen opens:

- **Drag-and-Drop Area:** Drag and drop or select a PDF with a large **"Select PDF file"** button.
- **Upload Checks:** Accepts **only `.pdf` files** and **rejects oversized files** above **50 MB** or **1,000 pages** with clear error alerts.
- **Recent PDF Memory:** If a student already uploaded a PDF during their session, the website remembers it and lets them select it with one click without uploading again.
- **Header Navigation:** Clicking the **SmartPDF** logo or **"All Tools"** returns to the Home Hub.

---

## 4. Page 3: Two-Part Studio Workspace
Once a PDF is selected, the student enters the split-screen Studio:

### Left / Center Canvas (Document & Study Area)
- **PDF File Card:** Shows the active file name, size, page count, and buttons to change, deselect, or remove the file.
- **Loading State:** Shows an animated spinner, step-by-step progress text, and a **Cancel Request** button.
- **Generated Study Results (Changes based on selected tool):**
  - **Summary View:** Formatted Markdown document with headers, bullet points, key takeaways, and a one-click **Copy Markdown** button.
  - **Quiz Player:** Shows questions one by one with a progress bar, immediate or end-of-quiz answer checking, auto-scoring for MCQs/True-False/Fill-in-the-Blank, AI feedback/self-check for Short Q&A, and **Retry Wrong Answers Only**.
  - **Flashcard Deck:** Interactive flip cards (click or spacebar to flip), Next/Previous buttons, shuffle, and **Know It** (green) / **Study Again** (amber) counters.

### Right Sidebar (Study Options & Action Button)
- **Page Range Selector:** Lets students specify exact pages to process (for example, pages `5–15`) on valid PDFs instead of the whole file.
- **Study Presets:** Choose from preset styles (Exam Review, Quick Overview, Detailed Notes) or custom prompts.
- **Quiz Controls (When inside Quiz tools):** Set the number of questions for each type, choose **Mixed Exam Sections** or **Random Mix**, and pick *Check Right Away* vs. *Check at End*.
- **Gemini Model Selector:** Select a Gemini model to use for generation.
- **Big Red Action Button:** Pinned at the bottom (e.g., **Generate Summary &rarr;**, **Start Quiz &rarr;**, **Create Flashcards &rarr;**).

---

## 5. Page 4: Settings & Data
A dedicated view giving students control over their study setup:

- **Gemini API Key (`localStorage`):** Input field with show/hide toggle, saved client-side in browser **`localStorage`** with no custom backend server (accessible to page scripts, unlike server-side keys in production). AI generation requires internet.
- **PDF Engine Toggle:** Default to **Gemini Files API** (analyzes text, slides, charts, and scanned PDFs via Google servers with 48-hour file retention), with an option to switch to a local **PDF parsing library** for embedded text only.
- **Study Presets Manager:** Add, edit, or delete custom System Instructions and Prompts, or reset to default templates.
- **Export & Import (.json):** Download generated summaries, quizzes, and flashcards to a `.json` file, or import previously saved study sets to **review offline** later.
