# Project Requirements — Smart PDF Study Assistant

**University:** Salahaddin University – Erbil (College of Science • Computer Science & IT Department)  
**Supervisor:** Akhin B. Moustafa  
**Team Members:** Mahdi Luqman Abdulrahman (Team Leader), Dler Karzan Mahmood  
**Week 1 Deliverable:** 22–28 November 2026  

---

## 1. Project Goal
Help university students turn PDF lecture notes, slides, and textbook chapters into active study tools—**short summaries**, **practice quizzes**, and **flashcards**—using Gemini AI, with **no login needed**.

---

## 2. What the Website Does (Functional Requirements)

| Feature | What It Must Do |
| :--- | :--- |
| **PDF Upload** | Accept **only `.pdf` files** (click or drag-and-drop) and reject wrong, empty, or oversized files with a clear error. Enforce Gemini Files API PDF limits (**max 50 MB**, **max 1,000 pages** per uploaded file; token usage depends on the selected Gemini model). |
| **Page Ranges** | Let students pick **specific page ranges** (example: pages `5–15`) for valid PDFs instead of always processing the whole document. |
| **Reading the PDF** | **Default:** Send the PDF **through the Gemini Files API** (48-hour file retention on Google servers). **Settings Option:** Switch to a local **PDF parsing library** to extract embedded text from text-based PDFs. |
| **Short Summary** | Create a **short, clear summary** split into easy chunks and key points, with customizable **summary styles (presets)** and a one-click **Copy** button. |
| **Practice Quizzes** | Support 4 question types: **Multiple-Choice Questions (MCQs)**, **True / False**, **Fill-in-the-Blank**, and **Short Q&A**. Let students choose the number of questions, **Mixed Exam Sections** (grouped by question type), and **Random Mix** (shuffled question types). |
| **Quiz Checking** | Let students check answers **right away** after each question OR **at the end** of the quiz. Auto-score MCQs, True/False, and Fill-in-the-Blank for the final score, use **AI feedback or self-check against a model answer** for Short Q&A, and include **Retry Wrong Answers Only**. |
| **Flashcards** | Create **flip flashcards** (front = question/term, back = answer) with Next/Previous navigation and **"Know It" / "Study Again"** buttons. |
| **AI Model & Language** | Let users select a **Gemini AI model**. Keep the website UI in English while AI outputs support **English, Arabic, Kurdish, or any language the user types**. |
| **Export & Import** | Save summaries, quizzes, and flashcards as a **`.json` file** and import them back later to review offline or study again. |

---

## 3. How the Website Works (Non-Functional Requirements)

- **Simple Tech Stack:** Built with **HTML, CSS, Vanilla JavaScript**, and the **Gemini AI API** (plus an optional local PDF parsing library).
- **Internet & Client-Side Key (`localStorage`):** AI generation **requires an internet connection**; offline use applies to reviewing previously exported `.json` study sets. With no custom backend server, students enter their own Gemini API key in Settings, stored in browser **`localStorage`** (accessible to page scripts, unlike server-side keys in production, and never committed to GitHub).
- **Clean & Mobile-Friendly:** Easy to read and use on both laptops and phones (**viewport widths of 390 px and above**) with no sideways scrolling.
- **Clear Feedback:** Show loading spinners, a **Cancel** button while AI is working, and simple error messages if something goes wrong.
- **Privacy & Retention:** No custom database stores student notes. Default mode uploads PDFs to Google's Gemini API under its **48-hour file retention** policy.
- **Browser Support:** Works smoothly on modern **Chrome**, **Edge**, and **Firefox**.
- **Team Workflow:** Follow the 21-week Work Plan step by step and push regular GitHub updates from both team members.
