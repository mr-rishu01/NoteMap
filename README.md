# NoteMap — Free YouTube to Revision Handbook & Mind Map

An original, completely free, watermark-free web application that converts YouTube lectures and transcripts into **two-column A4 textbook revision handbooks**, **interactive mind maps**, **flashcards**, **practice MCQs**, and **vector A4 PDFs** — with English, Hindi (देवनागरी), Hinglish, and Bilingual support.

Zero paid plans. Zero logins. Zero mandatory build step.

---

## Features
- **Two-Column & Single-Column A4 Handbook** with bold key terms, formulas, comparison tables, code blocks, step-by-step worked examples, exam tips, and a rapid revision cheat sheet.
- **Print-Perfect Vector A4 PDF Export** (zero blurry screenshots, crisp Devanagari Hindi font, zero watermarks).
- **Interactive SVG Mind Map** (zoom, pan, expand/collapse branches, double-click to jump to section, export SVG or 2x PNG).
- **Active Recall Flashcards & Instant-Graded MCQ Quiz**.
- **Ask Your Notes** grounded Q&A tutor (AI-powered or instant local search).
- **Inline Edit Mode** — click any heading or bullet to polish notes before printing.
- **Multi-Engine Free AI Support**:
  - **Smart Local Mode** (built-in NLP engine, zero API key required!)
  - **Google Gemini Free Tier** (no credit card — get key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey))
  - **Groq Free Tier** (ultra-fast — get key at [console.groq.com/keys](https://console.groq.com/keys))
  - **OpenRouter Free Models** & **Custom OpenAI / Local Ollama**
  - **Optional Owner Server Proxy** via Netlify Environment Variables
- **Saved Library** (offline `localStorage` with JSON backup & import).
- **Drag-and-Drop `.srt`, `.vtt`, `.txt`, `.json` Transcript Upload** + **3 Built-in Sample Lectures**.

---

## Deployment Option 1: Fastest — Drag & Drop to Netlify Drop (20 Seconds)
Use **`notemap-netlify-static.zip`** (or upload this folder directly without `node_modules`):
1. Go to [https://app.netlify.com/drop](https://app.netlify.com/drop)
2. Drag and drop `notemap-netlify-static.zip` (or extract and drop the folder).
3. Your site goes live immediately on a free `*.netlify.app` URL!
> Note: Browser drag-and-drop runs static mode (paste transcripts / upload `.srt`/`.vtt`/`.txt` + free Gemini/Groq key OR Smart Local Mode). For **automatic YouTube caption fetching** on Netlify, use Option 2 below!

---

## Deployment Option 2: Full Power — GitHub → Netlify (Free Serverless Backend)
Use **`notemap-full-netlify.zip`** (includes `netlify/functions/` and `netlify.toml`):
1. Create a free GitHub repository and upload all extracted files from `notemap-full-netlify.zip`.
2. Sign in to [https://app.netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project** → choose GitHub → pick your repository.
3. Build settings (auto-detected from `netlify.toml`):
   - **Build command:** *(leave empty)*
   - **Publish directory:** `.`
   - **Functions directory:** `netlify/functions`
4. Click **Deploy site**!
5. *(Optional)* To let visitors generate AI notes without entering their own key, go to **Site configuration → Environment variables** and add any of:
   - `GEMINI_API_KEY` *(free key from Google AI Studio)*
   - `GROQ_API_KEY` *(free key from Groq Console)*
   - `SUPADATA_API_KEY` *(optional free-tier transcript proxy if YouTube rate-limits Netlify's cloud IP)*
6. Trigger a redeploy from **Deploys → Trigger deploy**.

---

## Deployment Option 3: Run Locally (Best YouTube Auto-Fetch Reliability!)
Running locally uses your own home IP, so YouTube rarely blocks automatic caption fetching:
```bash
node server.js
```
Open `http://localhost:3000` in your browser! (Requires Node.js 18+; zero `npm install` needed.)

Optional environment variables locally (PowerShell):
```powershell
$env:GEMINI_API_KEY="your_free_key_here"; node server.js
```

---

## File Structure
- `index.html` — Single-page application shell
- `css/styles.css` — Academic UI design system (Light / Paper / Dark)
- `css/print.css` — Vector A4 PDF print stylesheet (1-col & 2-col)
- `js/app.js` — Main app controller
- `js/utils.js` — YouTube ID parser, timestamps, SRT/VTT/plain-text parsers
- `js/samples.js` — 3 built-in sample handbooks (Math, Polity, CS)
- `js/storage.js` — Local library & settings persistence
- `js/extractors.js` — Metadata & backend transcript connector
- `js/local-engine.js` — Zero-API smart extractive handbook & Q&A engine
- `js/ai-client.js` — Gemini, Groq, OpenRouter, Ollama & Server Proxy + long-lecture chunker
- `js/renderer.js` — A4 Handbook renderer, inline editor, Markdown/HTML export
- `js/mindmap.js` — Interactive SVG mind map + SVG/PNG export
- `js/study-tools.js` — Flashcards, Practice Quiz & searchable Transcript view
- `netlify/functions/transcript.js` — Multi-strategy YouTube caption extractor
- `netlify/functions/generate.js` — Optional server-side AI proxy
- `netlify.toml` — Netlify build, functions & redirects config
- `server.js` — Zero-dependency local Node server
