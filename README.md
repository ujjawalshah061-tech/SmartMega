# SmartMega — AI-Powered Smart Campus Portal

**SmartMega** is a role-based smart college management and academic assistance web platform built for **Mega National College** (BCA 7th Semester Project). It unifies student academic workflows, faculty assignment reviews, and campus administrative controls into a single responsive interface powered by **Google Gemini AI**.

> **Achievement:** Awarded **2nd Place** in the BCA 7th Semester Project Showcase & Viva Evaluation.

---

## Key Features

### Student Portal
- **Smart Academics (AI Study Kit):** Generates topic explanations, key revision points, practice MCQs, and structured study notes.
- **Campus Helpdesk (AI Assistant):** Answers academic, exam, fee, and department queries grounded in Admin-verified college records.
- **Smart Attendance & 80% Eligibility Guard:** Tracks attended vs. missed classes, calculates exact attendance percentages, enforces the 80% minimum eligibility threshold, and drafts recovery plans or leave applications.
- **Notice Simplifier:** Summarizes lengthy official college circulars into concise, actionable bullet points.
- **Assignment Submission:** Upload academic assignments and view instant status updates.

### Teacher Portal
- **AI Assignment & PDF Audit:** Extracts plain text from uploaded student submissions and runs AI checks for topic relevance, completeness, and formatting issues before manual approval or rejection.
- **Class & Submission Management:** Review student work, manage academic announcements, and monitor student engagement.

### Admin Portal
- **Verified Campus Knowledge Base (Prompt-Level RAG):** Manage and publish verified college data (library books, IT labs, seminar halls, fee structures, and rules) that feeds directly into the AI assistant to prevent hallucinations.
- **Campus Issue Router:** Track and assign reported facility or IT issues to the appropriate technical team.
- **Role-Based Access Control:** Separate authenticated views and permissions for Students, Teachers, and Administrators.

---

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Lucide React Icons
- **Backend:** Node.js, Express.js (RESTful APIs)
- **Database & Storage:** SQLite (`megaconnect.db`) & Browser Storage (`localStorage` / `sessionStorage`)
- **AI Integration:** Google Gemini API (`@google/genai`) with structured JSON outputs and local verified-record context injection

---

## Project Structure

```text
SmartMega/
├── public/                 # College branding assets (crest, logos, icons)
├── server/                 # Node.js & Express backend + SQLite database
│   ├── index.js
│   └── package.json
├── src/
│   ├── components/         # Role dashboards, Attendance, StudyBuddy, Helpdesk, Notice & Resource views
│   ├── services/           # geminiService.ts (AI prompts, schemas & RAG context injection)
│   ├── types/              # TypeScript interfaces and campus data models
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── package.json
└── vite.config.ts
