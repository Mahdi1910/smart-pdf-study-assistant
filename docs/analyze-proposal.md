# Proposal Analysis — Smart PDF Study Assistant

**University:** Salahaddin University – Erbil (College of Science • Computer Science & IT Department)  
**Supervisor:** Akhin B. Moustafa  
**Team Members:** Mahdi Luqman Abdulrahman (Team Leader), Dler Karzan Mahmood  
**Week 1 Deliverable:** 22–28 November 2026  

---

## 1. Learning Rationale
Most students study by re-reading the same PDF pages, which leads to poor recall during exams. Our website solves this using three learning principles:
- **Short Summary (Chunking):** Breaks big PDFs into small, clear key points so the brain is not overloaded.
- **Quizzes & Flashcards (Active Recall):** Helps students test their memory instead of passive reading.
- **Answer Checking & Retry Mistakes (Immediate Feedback):** Shows errors right away so students fix weak areas fast.

---

## 2. Technical Decisions

| Topic in Proposal / Work Plan | What We Found & Decided |
| :--- | :--- |
| **PDF Parsing Library vs. Gemini Files API** | A local PDF parsing library extracts **embedded text only** (missing charts, images, and scanned pages without OCR). Because **Gemini is multimodal**, **Gemini can analyze text, charts, tables, and scanned pages in PDFs uploaded through the Files API**. **Decision:** Use **Gemini Files API by default**, and keep a local PDF parsing library as an option in Settings. |
| **No Server vs. Backend API Key** | Page 5 of the Work Plan suggests a backend server to hide the API key. **Decision:** Use **no custom backend server** and let each student save their own key in browser **`localStorage`**, noting that AI generation still requires internet and `localStorage` is accessible to page scripts (unlike server-side production keys). |
| **Duplicate Quiz Names** | The proposal listed both *"Short Q&A"* and *"Answer in Your Own Words"*. **Decision:** They work the same way, so we combined them into one type called **Short Q&A** (checked with AI feedback or self-check against a model answer). |
| **Languages** | Keep the website buttons in English, while Gemini creates summaries, quizzes, and flashcards in **English, Arabic, Kurdish, or any language the user types**. |

---

## 3. Verified Gemini Files API Limits
- **Max PDF Size:** **50 MB** per uploaded PDF file.
- **Max Pages:** **1,000 pages** per PDF *(token counts per page vary by selected Gemini model—for example, ~258 tokens/page on Gemini 2.5 or ~560 tokens/page default on Gemini 3/4)*.
- **48-Hour File Retention:** Uploaded PDFs stay on Google servers for **48 hours** before automatic deletion, so students can reuse them across summaries, quizzes, and flashcards without re-uploading.
- **Multimodal Support:** Reads both **text-based PDFs** and **image/scanned PDFs**.
- **Reference:** Google Gemini API Documentation (*Files API*, *Document Processing*, and *Token Counts / Media Resolution*).

---

## 4. What Is Inside vs. Outside the Project
- **In Scope (We Will Build):** PDF-only upload, summaries with custom styles, 4 quiz types (Multiple-Choice Questions [MCQs], True/False, Fill-in-the-Blank, Short Q&A), Mixed Exam Sections & Random Mix, flip flashcards, page ranges, AI model choice, and `.json` Export/Import.
- **Out of Scope (We Will NOT Build):** No user login/accounts, no custom cloud database, and no Word, PowerPoint, or image file uploads (PDF only).

---

## 5. Risks & Simple Solutions
- **Oversized PDFs (>50 MB or >1,000 pages):** Gemini's limits apply to the whole uploaded file, so the app **rejects oversized PDFs on upload with a clear error**. For valid PDFs within limits, students can pick **specific page ranges** (example: pages `5–15`) to focus on specific chapters.
- **AI Mistakes:** Remind students to review generated notes and let them customize summary prompts.
- **Slow Internet or Wrong API Key:** Show a loading spinner, a **Cancel** button, and clear error messages.
