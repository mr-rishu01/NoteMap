/* ============================================================
   NoteMap — Unified AI Client (Gemini, Groq, OpenRouter,
   Custom OpenAI/Ollama, and Server Proxy) + Smart Chunker
   ============================================================ */

import { formatTime, uid } from './utils.js';

const LANG_INSTRUCTIONS = {
  en: 'Write in crisp, textbook-grade English with bold key terms.',
  hi: 'Write ALL headings, summaries, bullets, tips, flashcards, and quiz questions in clear, natural Hindi (हिन्दी देवनागरी लिपि). Keep math symbols/code/formulas intact.',
  hinglish: 'Write in clean, student-friendly Hinglish (Hindi written in English Roman script mixed with standard technical terms).',
  bilingual: 'Write in Bilingual English + Hindi format: keep core headings and key technical terms in English followed by Hindi (देवनागरी) in parentheses where helpful.',
};

const SUBJECT_INSTRUCTIONS = {
  general: 'Optimize for fast exam revision: definitions, core facts, structured bullet points, tables for comparisons, and common exam pitfalls.',
  math: 'Preserve EVERY formula, shortcut trick, ratio rule, and step-by-step worked numerical example exactly as taught! Do NOT summarize away calculations.',
  science: 'Highlight laws, units, derivations, chemical reactions/equations, diagrams described in text, and worked numericals.',
  cs: 'Include crisp code blocks, time/space complexity notes, architecture comparisons, and concrete debugging tips.',
  humanities: 'Organize chronologically or thematically with dates, articles, amendments, key personalities, causes/effects, and comparison tables.',
};

function buildHandbookPrompt({ transcriptText, title, author, language, subject, depth, chunkLabel, directVideo = false }) {
  const depthGuide =
    depth === 'quick'
      ? 'Create 2–4 concise sections suitable for a 1-page rapid revision sheet, plus at least 4 cheatSheet items, 3 flashcards, and 3 MCQ quiz questions.'
      : depth === 'deep'
        ? 'Create 5–10 comprehensive sections covering every single nuance, example, exception, at least 6 cheatSheet items, 6 flashcards, and 6 MCQ quiz questions.'
        : 'Create 2–8 well-balanced textbook handbook sections (even for short videos) preserving all worked examples and formulas, plus AT LEAST 4 cheatSheet items, 4 flashcards, and 3 MCQ quiz questions.';

  const sourceBlock = directVideo
    ? 'SOURCE: Watch and listen carefully to the attached YouTube video — read ALL on-screen text, slides, board equations, code, diagrams, and spoken explanations accurately with real MM:SS timestamps.'
    : `TRANSCRIPT:\n${transcriptText}`;

  return `You are an expert textbook author and competitive exam coach.
Convert the following YouTube lecture into a structured, print-ready A4 Revision Handbook.

Lecture Title: ${title}
Channel / Instructor: ${author}
${chunkLabel ? `Segment: ${chunkLabel}\n` : ''}Language Requirement: ${LANG_INSTRUCTIONS[language] || LANG_INSTRUCTIONS.en}
Subject Focus: ${SUBJECT_INSTRUCTIONS[subject] || SUBJECT_INSTRUCTIONS.general}
Depth: ${depthGuide}

CRITICAL RULES:
- Return ONLY valid JSON (no markdown fences, no extra commentary outside JSON).
- Use **double asterisks** around key terms inside bullets and summaries.
- Preserve real timestamps (like "01:15") from the lecture.
- Never invent facts absent from the lecture; keep worked examples accurate step by step.

Required JSON schema:
{
  "title": "Concise textbook chapter title",
  "subtitle": "Short descriptive subtitle",
  "overview": "2–3 sentence executive summary of the entire lecture",
  "sections": [
    {
      "title": "Clear section heading",
      "timestamp": "MM:SS",
      "summary": "1–2 sentence core takeaway",
      "bullets": ["**Term:** explanation..."],
      "formulas": ["formula or rule if applicable"],
      "code": "optional short code block string or empty string",
      "table": { "headers": ["Col A", "Col B"], "rows": [["val", "val"]] },
      "workedExamples": [
        { "problem": "Question stated", "steps": ["Step 1...", "Step 2..."], "answer": "Final answer" }
      ],
      "tip": "Optional high-yield exam tip or common mistake",
      "keyTerms": ["Term 1", "Term 2"]
    }
  ],
  "cheatSheet": ["AT LEAST 4–8 ultra-compact last-minute revision points"],
  "flashcards": [
    { "front": "Recall question", "back": "Crisp answer" }
  ],
  "quiz": [
    {
      "question": "Exam-style MCQ",
      "options": ["A", "B", "C", "D"],
      "answerIndex": 0,
      "explanation": "Why this option is correct"
    }
  ]
}

(If a section has no table/formulas/workedExamples/code, omit them or use empty array/string.)

${sourceBlock}`;
}

function extractJsonObject(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/,\s*([}\]])/g, '$1')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1'));
    }
    throw new Error('The AI response did not contain valid JSON. Try switching model or reducing transcript length.');
  }
}

const GEMINI_FALLBACKS = [
  'gemini-3.1-flash-lite',
  'gemini-4-helium',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.7-flash',
];

async function callGemini({ apiKey, model, prompt, jsonMode = true, youtubeUrl = '' }) {
  const preferred = (model || 'gemini-3.1-flash-lite').replace(/^models\//, '');
  const chain = Array.from(new Set([preferred, ...GEMINI_FALLBACKS]));
  const parts = [];
  if (youtubeUrl && /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(youtubeUrl)) {
    parts.push({ fileData: { mimeType: 'video/mp4', fileUri: youtubeUrl } });
  }
  parts.push({ text: prompt });

  let lastError = 'Gemini API request failed.';

  for (const m of chain) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.2,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (text) return text;
      lastError = `Gemini (${m}) returned an empty response.`;
      continue;
    }
    lastError = data?.error?.message || `Gemini (${m}) error (HTTP ${res.status}).`;
    if (![404, 429, 500, 502, 503, 504].includes(res.status)) break;
  }
  throw new Error(lastError);
}

async function callGeminiChat({ apiKey, model, prompt }) {
  return callGemini({ apiKey, model, prompt, jsonMode: false });
}

async function callOpenAICompat({ baseUrl, apiKey, model, prompt, jsonMode = true }) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  if (cleanBase.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'NoteMap Free Study Handbook';
  }

  const payload = {
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.25,
  };
  if (jsonMode && !cleanBase.includes('openrouter.ai')) {
    payload.response_format = { type: 'json_object' };
  }

  let res = await fetch(`${cleanBase}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  // Fallback if provider doesn't support response_format json_object
  if (!res.ok && payload.response_format && res.status === 400) {
    delete payload.response_format;
    res = await fetch(`${cleanBase}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `AI Provider error (HTTP ${res.status}). Check your key and model name.`);
  }
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('Model returned an empty response.');
  return text;
}

async function callServerProxy({ prompt, jsonMode = true, backendMode, youtubeUrl = '' }) {
  const endpoints =
    backendMode === 'local-server'
      ? ['/api/generate']
      : ['/.netlify/functions/generate', '/api/generate'];

  let lastErr = null;
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, jsonMode, youtubeUrl }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        lastErr = new Error('Server AI proxy is not active on this host.');
        continue;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Server proxy error (${res.status}).`);
      }
      return data.text;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Server AI proxy unavailable.');
}

async function dispatchPrompt({ engine, settings, prompt, jsonMode = true, backendMode, youtubeUrl = '' }) {
  if (engine === 'server') {
    return callServerProxy({ prompt, jsonMode, backendMode, youtubeUrl });
  }
  if (engine === 'gemini') {
    if (!settings.geminiKey) throw new Error('Add your free Google Gemini API key in AI Settings first.');
    return jsonMode
      ? callGemini({ apiKey: settings.geminiKey, model: settings.geminiModel, prompt, youtubeUrl })
      : callGemini({ apiKey: settings.geminiKey, model: settings.geminiModel, prompt, jsonMode: false, youtubeUrl });
  }
  if (engine === 'groq') {
    if (!settings.groqKey) throw new Error('Add your free Groq API key in AI Settings first.');
    return callOpenAICompat({
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: settings.groqKey,
      model: settings.groqModel || 'openai/gpt-oss-20b',
      prompt,
      jsonMode,
    });
  }
  if (engine === 'openrouter') {
    if (!settings.openrouterKey) throw new Error('Add your OpenRouter API key in AI Settings first.');
    return callOpenAICompat({
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: settings.openrouterKey,
      model: settings.openrouterModel || 'google/gemma-3-27b-it:free',
      prompt,
      jsonMode: false,
    });
  }
  if (engine === 'custom') {
    return callOpenAICompat({
      baseUrl: settings.customBaseUrl || 'http://localhost:11434/v1',
      apiKey: settings.customKey || '',
      model: settings.customModel || 'qwen2.5:7b',
      prompt,
      jsonMode: false,
    });
  }
  throw new Error(`Unsupported AI engine: ${engine}`);
}

/** Splits long lecture transcripts into safe overlapping chunks */
function chunkSegments(segments, maxChars = 22000) {
  const formatted = segments.map((s) => `[${formatTime(s.start)}] ${s.text}`);
  const chunks = [];
  let current = [];
  let len = 0;

  for (const line of formatted) {
    if (len + line.length > maxChars && current.length > 0) {
      chunks.push(current.join('\n'));
      // Overlap last 2 lines for continuity
      current = current.slice(-2);
      len = current.reduce((a, l) => a + l.length + 1, 0);
    }
    current.push(line);
    len += line.length + 1;
  }
  if (current.length) chunks.push(current.join('\n'));
  return chunks.slice(0, 4); // safety cap for free-tier rate limits
}

function normalizeHandbook(parsed, meta) {
  const sections = (Array.isArray(parsed.sections) ? parsed.sections : []).map((sec, idx) => {
    const ts = sec.timestamp || '00:00';
    const parts = String(ts).split(':').map(Number);
    let startSec = 0;
    if (parts.length === 3 && !parts.some(Number.isNaN)) startSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
    else if (parts.length === 2 && !parts.some(Number.isNaN)) startSec = parts[0] * 60 + parts[1];

    return {
      id: `sec-${idx + 1}`,
      title: sec.title || `Section ${idx + 1}`,
      timestamp: ts,
      startSec,
      summary: sec.summary || '',
      bullets: Array.isArray(sec.bullets) ? sec.bullets.filter(Boolean) : [],
      formulas: Array.isArray(sec.formulas) ? sec.formulas.filter(Boolean) : [],
      code: typeof sec.code === 'string' ? sec.code.trim() : '',
      table:
        sec.table && Array.isArray(sec.table.headers) && Array.isArray(sec.table.rows) && sec.table.rows.length
          ? sec.table
          : null,
      workedExamples: Array.isArray(sec.workedExamples)
        ? sec.workedExamples.filter((ex) => ex && ex.problem)
        : [],
      tip: sec.tip || '',
      keyTerms: Array.isArray(sec.keyTerms) ? sec.keyTerms.filter(Boolean) : [],
    };
  });

  let cheatSheet = Array.isArray(parsed.cheatSheet) ? parsed.cheatSheet.filter(Boolean) : [];
  if (cheatSheet.length < 3) {
    const autoPads = [];
    sections.forEach((s) => {
      (s.formulas || []).forEach((f) => autoPads.push(f));
      if (s.summary) autoPads.push(`**${s.title}:** ${s.summary}`);
    });
    cheatSheet = Array.from(new Set([...cheatSheet, ...autoPads])).slice(0, 8);
  }

  return {
    id: uid('nm'),
    title: meta.customTitle || parsed.title || meta.title || 'YouTube Study Handbook',
    subtitle: parsed.subtitle || `${sections.length} structured chapters • ${meta.author || 'YouTube'}`,
    author: meta.author || 'YouTube Lecture',
    videoId: meta.videoId || '',
    videoUrl: meta.videoUrl || '',
    language: meta.language,
    subject: meta.subject,
    depth: meta.depth,
    engineUsed: meta.engineLabel,
    createdAt: new Date().toISOString(),
    overview: parsed.overview || '',
    sections,
    cheatSheet,
    flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.filter((f) => f && f.front && f.back) : [],
    quiz: Array.isArray(parsed.quiz)
      ? parsed.quiz.filter((q) => q && q.question && Array.isArray(q.options) && q.options.length >= 2)
      : [],
    transcript: meta.segments || [],
  };
}

export async function generateAiHandbook({
  engine,
  settings,
  backendMode,
  segments,
  title,
  author,
  customTitle,
  videoId,
  videoUrl,
  language,
  subject,
  depth,
  directVideo = false,
  onProgress,
}) {
  const engineNames = {
    server: 'Server Proxy (Gemini)',
    gemini: `Gemini (${settings.geminiModel})`,
    groq: `Groq (${settings.groqModel})`,
    openrouter: `OpenRouter (${settings.openrouterModel})`,
    custom: `Custom AI (${settings.customModel})`,
  };

  // Direct multimodal YouTube video mode (reads audio + blackboard/slides directly!)
  if (directVideo && videoUrl && (engine === 'server' || engine === 'gemini')) {
    onProgress?.('AI is watching & analyzing the YouTube video…', `Reading slides, equations & speech directly via ${engineNames[engine]}`, 52);
    const prompt = buildHandbookPrompt({
      transcriptText: '',
      title,
      author,
      language,
      subject,
      depth,
      directVideo: true,
    });
    const raw = await dispatchPrompt({ engine, settings, prompt, jsonMode: true, backendMode, youtubeUrl: videoUrl });
    const parsed = extractJsonObject(raw);
    const syntheticTranscript = (Array.isArray(parsed.sections) ? parsed.sections : []).map((s) => {
      const parts = String(s.timestamp || '00:00').split(':').map(Number);
      const start = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : (parts[0] || 0) * 60 + (parts[1] || 0);
      return { start, text: `${s.title || ''}: ${s.summary || ''}` };
    });
    return normalizeHandbook(parsed, {
      title,
      customTitle,
      author,
      videoId,
      videoUrl,
      language,
      subject,
      depth,
      engineLabel: `${engineNames[engine]} • Direct Video AI`,
      segments: syntheticTranscript,
    });
  }

  const chunks = chunkSegments(segments, engine === 'groq' ? 14000 : 28000);

  if (chunks.length === 1) {
    onProgress?.('Synthesizing handbook with AI…', `Using ${engineNames[engine] || engine}`, 55);
    const prompt = buildHandbookPrompt({
      transcriptText: chunks[0],
      title,
      author,
      language,
      subject,
      depth,
    });
    const raw = await dispatchPrompt({ engine, settings, prompt, jsonMode: true, backendMode });
    const parsed = extractJsonObject(raw);
    return normalizeHandbook(parsed, {
      title,
      customTitle,
      author,
      videoId,
      videoUrl,
      language,
      subject,
      depth,
      engineLabel: engineNames[engine] || engine,
      segments,
    });
  }

  // Multi-chunk merge for long 1–3 hour lectures
  const merged = {
    title,
    subtitle: '',
    overview: '',
    sections: [],
    cheatSheet: [],
    flashcards: [],
    quiz: [],
  };

  for (let i = 0; i < chunks.length; i++) {
    const pct = 25 + Math.round(((i + 1) / chunks.length) * 65);
    onProgress?.(`Processing part ${i + 1} of ${chunks.length}…`, `Using ${engineNames[engine]} (long lecture chunking)`, pct);
    const prompt = buildHandbookPrompt({
      transcriptText: chunks[i],
      title,
      author,
      language,
      subject,
      depth: 'handbook',
      chunkLabel: `Part ${i + 1} of ${chunks.length}`,
    });
    const raw = await dispatchPrompt({ engine, settings, prompt, jsonMode: true, backendMode });
    const parsed = extractJsonObject(raw);
    if (!merged.overview && parsed.overview) merged.overview = parsed.overview;
    if (!merged.subtitle && parsed.subtitle) merged.subtitle = parsed.subtitle;
    if (Array.isArray(parsed.sections)) merged.sections.push(...parsed.sections);
    if (Array.isArray(parsed.cheatSheet)) merged.cheatSheet.push(...parsed.cheatSheet);
    if (Array.isArray(parsed.flashcards)) merged.flashcards.push(...parsed.flashcards);
    if (Array.isArray(parsed.quiz)) merged.quiz.push(...parsed.quiz);
  }

  merged.cheatSheet = Array.from(new Set(merged.cheatSheet)).slice(0, 12);
  merged.flashcards = merged.flashcards.slice(0, 16);
  merged.quiz = merged.quiz.slice(0, 10);

  return normalizeHandbook(merged, {
    title,
    customTitle,
    author,
    videoId,
    videoUrl,
    language,
    subject,
    depth,
    engineLabel: `${engineNames[engine]} (${chunks.length} parts)`,
    segments,
  });
}

export async function askAiQuestion({ engine, settings, backendMode, question, handbook }) {
  const context = [
    `TITLE: ${handbook.title}`,
    `OVERVIEW: ${handbook.overview}`,
    ...(handbook.sections || []).map(
      (s) => `## ${s.title} (${s.timestamp})\n${s.summary}\n${(s.bullets || []).join('\n')}\n${(s.formulas || []).join('; ')}`
    ),
    '\nTRANSCRIPT EXCERPT:\n' +
      (handbook.transcript || [])
        .slice(0, 160)
        .map((t) => `[${formatTime(t.start)}] ${t.text}`)
        .join('\n'),
  ]
    .join('\n\n')
    .slice(0, 22000);

  const prompt = `You are a helpful study tutor. Answer the student's question STRICTLY based on the lecture notes and transcript below. Quote timestamps when relevant. Be crisp, clear, and use bullet points when helpful.\n\n${context}\n\nSTUDENT QUESTION: ${question}`;

  return dispatchPrompt({ engine, settings, prompt, jsonMode: false, backendMode });
}

export async function fetchGeminiModels(apiKey) {
  if (!apiKey) throw new Error('Enter your Gemini API key first.');
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
    headers: { 'x-goog-api-key': apiKey },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Failed to load models (HTTP ${res.status}).`);
  return (data.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => /gemini|gemma/i.test(n) && !/image|tts|robotics|computer-use|transcribe/i.test(n));
}

export async function fetchGroqModels(apiKey) {
  if (!apiKey) throw new Error('Enter your Groq API key first.');
  const res = await fetch('https://api.groq.com/openai/v1/models', {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Failed to load models (HTTP ${res.status}).`);
  return (data.data || [])
    .map((m) => m.id)
    .filter((id) => !/whisper|guard|tts|orpheus/i.test(id));
}
