/* ============================================================
   NoteMap — Zero-Key Smart Local Note & Mind Map Engine
   Works 100% offline/client-side with NO API key required!
   ============================================================ */

import { formatTime, uid, countWords } from './utils.js';

const STOP_WORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'on', 'and', 'a', 'an', 'to', 'for', 'with', 'that', 'this',
  'it', 'be', 'as', 'are', 'was', 'were', 'by', 'or', 'from', 'but', 'not', 'have', 'has',
  'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may',
  'might', 'must', 'about', 'into', 'than', 'then', 'so', 'such', 'no', 'yes', 'if', 'we',
  'you', 'they', 'he', 'she', 'our', 'your', 'their', 'my', 'me', 'us', 'them', 'its', 'very',
  'just', 'also', 'here', 'there', 'when', 'where', 'what', 'which', 'who', 'how', 'why',
  'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'only', 'own', 'same',
  'too', 'now', 'one', 'two', 'like', 'know', 'going', 'gonna', 'guys', 'okay', 'ok', 'well',
  'right', 'let', 'lets', 'make', 'get', 'got', 'see', 'look', 'say', 'said', 'thing', 'things',
  'really', 'actually', 'basically', 'welcome', 'video', 'today', 'channel', 'subscribe',
  'है', 'हैं', 'था', 'थे', 'थी', 'और', 'के', 'का', 'की', 'को', 'में', 'से', 'पर', 'ने',
  'यह', 'वह', 'इस', 'उस', 'कि', 'जो', 'तो', 'भी', 'ही', 'एक', 'आप', 'हम', 'वे', 'मैं',
  'कर', 'हो', 'होता', 'होती', 'किया', 'जाता', 'लिए', 'साथ', 'नहीं', 'क्या', 'जब', 'तब',
]);

const EXAMPLE_RE = /\b(example|for instance|suppose|question|problem|solve|find the|calculate|let us take|मान लीजिए|उदाहरण|प्रश्न|हल करें)\b/i;
const FORMULA_RE = /(=|÷|×|√|∑|\bformula\b|\bequation\b|\bratio\b|\bpercent\b|\brule\b|सूत्र|समीकरण)/i;
const TIP_RE = /\b(remember|important|tip|note|shortcut|trick|always|never|exam|asked in|mistake|ध्यान दें|महत्वपूर्ण|ट्रिक|याद रखें)\b/i;

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}%/_+-]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

function buildWordFreq(fullText) {
  const freq = new Map();
  for (const w of tokenize(fullText)) {
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  return freq;
}

function topKeywords(text, globalFreq, limit = 4) {
  const local = new Map();
  for (const w of tokenize(text)) {
    local.set(w, (local.get(w) || 0) + 1);
  }
  return Array.from(local.entries())
    .map(([word, count]) => ({
      word,
      score: count * 2.2 + Math.log1p(globalFreq.get(word) || 1) * 0.4,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.word.charAt(0).toUpperCase() + x.word.slice(1));
}

function boldTopTerms(sentence, terms) {
  let out = sentence.trim();
  const used = new Set();
  for (const raw of terms) {
    const t = raw.toLowerCase();
    if (used.has(t) || t.length < 4) continue;
    const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b(${escaped})\\b`, 'i');
    if (re.test(out)) {
      out = out.replace(re, '**$1**');
      used.add(t);
    }
    if (used.size >= 2) break;
  }
  return out;
}

function splitIntoSentences(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18);
}

function scoreSentence(sentence, globalFreq, positionRatio) {
  const words = tokenize(sentence);
  if (!words.length) return 0;
  let score = words.reduce((acc, w) => acc + Math.min(globalFreq.get(w) || 0, 12), 0) / Math.sqrt(words.length + 2);
  if (FORMULA_RE.test(sentence)) score += 3.5;
  if (TIP_RE.test(sentence)) score += 2.6;
  if (EXAMPLE_RE.test(sentence)) score += 2.0;
  if (/\b(is defined as|means|refers to|called|consists of|because|therefore|अर्थात|कहते हैं)\b/i.test(sentence)) {
    score += 2.4;
  }
  if (positionRatio < 0.1 || positionRatio > 0.9) score += 0.8;
  return score;
}

function deriveHeading(chunkText, globalFreq, index) {
  const kw = topKeywords(chunkText, globalFreq, 3);
  if (kw.length >= 2) {
    return `${kw.slice(0, 3).join(', ')}`;
  }
  return kw[0] ? `Key Concept: ${kw[0]}` : `Topic ${index + 1}`;
}

export function generateLocalHandbook({
  segments,
  title,
  author = 'YouTube Lecture',
  videoId = '',
  videoUrl = '',
  language = 'en',
  subject = 'general',
  depth = 'handbook',
}) {
  const safeSegments = (segments && segments.length)
    ? segments
    : [{ start: 0, text: 'No transcript text supplied.' }];

  const fullText = safeSegments.map((s) => s.text).join(' ');
  const totalWords = countWords(fullText);
  const globalFreq = buildWordFreq(fullText);

  // Target section count based on length and depth
  const desiredSections =
    depth === 'quick'
      ? Math.max(2, Math.min(5, Math.round(totalWords / 350) || 3))
      : depth === 'deep'
        ? Math.max(4, Math.min(10, Math.round(totalWords / 200) || 5))
        : Math.max(3, Math.min(8, Math.round(totalWords / 250) || 4));

  const segPerSection = Math.max(1, Math.ceil(safeSegments.length / desiredSections));
  const sections = [];
  const allFormulas = [];
  const allKeyTerms = new Set();
  const flashcards = [];
  const quiz = [];

  for (let i = 0; i < safeSegments.length; i += segPerSection) {
    const group = safeSegments.slice(i, i + segPerSection);
    const startSec = group[0].start || 0;
    const chunkText = group.map((g) => g.text).join(' ');
    const sentences = splitIntoSentences(chunkText);
    const kw = topKeywords(chunkText, globalFreq, 4);
    kw.forEach((k) => allKeyTerms.add(k));

    // Score & rank sentences
    const scored = sentences
      .map((s, idx) => ({
        text: s,
        idx,
        score: scoreSentence(s, globalFreq, idx / Math.max(1, sentences.length)),
      }))
      .sort((a, b) => b.score - a.score);

    const maxBullets = depth === 'quick' ? 3 : depth === 'deep' ? 6 : 5;
    const topSentences = scored
      .slice(0, maxBullets)
      .sort((a, b) => a.idx - b.idx)
      .map((s) => boldTopTerms(s.text, kw));

    const formulas = sentences
      .filter((s) => /=|÷|×|\bformula\b|सूत्र/i.test(s) && s.length < 180)
      .slice(0, 3);
    formulas.forEach((f) => allFormulas.push(f));

    const exampleSentences = sentences.filter((s) => EXAMPLE_RE.test(s));
    const workedExamples = [];
    if (exampleSentences.length) {
      const startIdx = sentences.indexOf(exampleSentences[0]);
      const exSlice = sentences.slice(startIdx, startIdx + 3);
      workedExamples.push({
        problem: exSlice[0],
        steps: exSlice.slice(1).length ? exSlice.slice(1) : ['Refer to the lecture timestamp for the full walkthrough.'],
        answer: '',
      });
    }

    const tipSentence = sentences.find((s) => TIP_RE.test(s) && s.length < 220) || '';
    const summarySentence = scored[0]?.text || group[0].text;

    sections.push({
      id: `sec-${sections.length + 1}`,
      title: deriveHeading(chunkText, globalFreq, sections.length),
      timestamp: formatTime(startSec),
      startSec,
      summary: summarySentence.length > 220 ? summarySentence.slice(0, 217) + '…' : summarySentence,
      bullets: topSentences.length ? topSentences : [chunkText.slice(0, 240)],
      formulas,
      workedExamples,
      tip: tipSentence,
      keyTerms: kw,
    });

    // Generate flashcard per section
    if (kw[0] && summarySentence) {
      flashcards.push({
        front: `Explain the key idea behind "${kw[0]}" (at ${formatTime(startSec)}).`,
        back: summarySentence,
      });
    }
  }

  // Generate overview from highest-scoring global sentences
  const allSentences = splitIntoSentences(fullText);
  const overviewPicked = allSentences
    .map((s, idx) => ({ s, score: scoreSentence(s, globalFreq, idx / Math.max(1, allSentences.length)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((x) => x.s)
    .join(' ');

  const globalTopTerms = Array.from(allKeyTerms).slice(0, 12);

  // Generate simple MCQ quiz from key terms & sentences
  const quizLimit = depth === 'deep' ? 6 : 4;
  for (let i = 0; i < Math.min(quizLimit, sections.length); i++) {
    const sec = sections[i];
    const correct = sec.keyTerms[0];
    if (!correct) continue;
    const distractors = globalTopTerms
      .filter((t) => t.toLowerCase() !== correct.toLowerCase())
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    if (distractors.length < 3) continue;
    const options = [correct, ...distractors].sort(() => Math.random() - 0.5);
    const clue = sec.summary.replace(new RegExp(`\\b${correct.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'ig'), '______');
    quiz.push({
      question: `Fill in the key term discussed at ${sec.timestamp}: "${clue.slice(0, 175)}"`,
      options,
      answerIndex: options.indexOf(correct),
      explanation: `In section "${sec.title}", the lecture highlights: ${sec.summary}`,
    });
  }

  const cheatSheet = [
    ...allFormulas.slice(0, 4),
    ...sections.slice(0, 5).map((s) => `**${s.title}** (${s.timestamp}): ${s.summary.slice(0, 105)}`),
  ].slice(0, 8);

  const noteModeNote =
    language !== 'en'
      ? ' (Tip: Add a free Gemini/Groq API key in AI Settings for full translation & AI-rewritten Hindi/Hinglish/Bilingual notes.)'
      : '';

  return {
    id: uid('nm'),
    title: title || 'YouTube Study Handbook',
    subtitle: `${sections.length} structured topics • ${totalWords.toLocaleString()} transcript words${noteModeNote}`,
    author,
    videoId,
    videoUrl,
    language,
    subject,
    depth,
    engineUsed: 'Smart Local Mode (Free, Zero-Key)',
    createdAt: new Date().toISOString(),
    overview: overviewPicked || `Structured study handbook built directly from ${totalWords} words of lecture transcript.`,
    sections,
    cheatSheet,
    flashcards: flashcards.slice(0, 10),
    quiz,
    transcript: safeSegments,
  };
}

/** Instant zero-key Q&A retrieval over the handbook and transcript */
function tokenizeQuery(text) {
  const shortAllowed = new Set(['ab', 'cp', 'sp', 'mp', 'si', 'ci', 'sc', 'hc', 'ai', 'js', 'cs', 'os', 'db', 'io', 'id', 'ip', 'uk', 'us', 'un', 'art']);
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}%/_+-]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => (w.length >= 3 || shortAllowed.has(w) || /^\d+$/.test(w)) && !STOP_WORDS.has(w));
}

export function localAnswerQuestion(question, handbook) {
  const qClean = String(question || '').trim().toLowerCase().replace(/[?!.,]+$/g, '');
  const qTokens = tokenizeQuery(qClean);
  // Also extract 2+ word phrases for exact boost (e.g. "ab rule", "profit loss", "article 32")
  const wordsOnly = qClean.split(/\s+/).filter((w) => w && !STOP_WORDS.has(w));
  const bigrams = [];
  for (let i = 0; i < wordsOnly.length - 1; i++) {
    bigrams.push(`${wordsOnly[i]} ${wordsOnly[i + 1]}`);
  }
  if (!qTokens.length) {
    return 'Try asking about a specific topic, formula, term, or example from the lecture.';
  }

  const candidates = [];
  for (const sec of handbook.sections || []) {
    const titleLower = (sec.title || '').toLowerCase();
    const keyTermsLower = (sec.keyTerms || []).join(' ').toLowerCase();
    const formulasLower = (sec.formulas || []).join(' ').toLowerCase();
    const blob = [
      sec.title,
      sec.summary,
      ...(sec.bullets || []),
      ...(sec.formulas || []),
      ...(sec.workedExamples || []).map((e) => `${e.problem} ${(e.steps || []).join(' ')} ${e.answer || ''}`),
      sec.tip || '',
      keyTermsLower,
    ].join(' ');
    const lower = blob.toLowerCase();
    let score = 0;
    for (const bg of bigrams) {
      if (lower.includes(bg)) score += 9;
      if (keyTermsLower.includes(bg) || formulasLower.includes(bg) || titleLower.includes(bg)) score += 6;
    }
    for (const tok of qTokens) {
      const esc = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${esc}\\b`, 'i');
      if (re.test(lower)) score += tok.length === 2 ? 4.5 : 3;
      if (re.test(titleLower)) score += 3.5;
      if (re.test(keyTermsLower)) score += 3.5;
      if (re.test(formulasLower)) score += 2.5;
    }
    if (score > 0) {
      // Prioritize bullets/formulas directly matching query terms
      const relevantBullets = (sec.bullets || []).filter((b) =>
        bigrams.some((bg) => b.toLowerCase().includes(bg)) || qTokens.some((tok) => b.toLowerCase().includes(tok))
      );
      const relevantFormulas = (sec.formulas || []).filter((f) =>
        bigrams.some((bg) => f.toLowerCase().includes(bg)) || qTokens.some((tok) => f.toLowerCase().includes(tok))
      );
      const shownLines = [
        ...relevantBullets.slice(0, 3).map((b) => '• ' + b.replace(/\*\*/g, '')),
        ...relevantFormulas.slice(0, 2).map((f) => '∑ ' + f),
      ];
      if (!shownLines.length) {
        shownLines.push(...(sec.bullets || []).slice(0, 2).map((b) => '• ' + b.replace(/\*\*/g, '')));
      }
      candidates.push({
        score,
        source: `Section: ${sec.title} (${sec.timestamp})`,
        text: `${sec.summary}\n${shownLines.join('\n')}`,
      });
    }
  }

  for (const seg of handbook.transcript || []) {
    const lower = (seg.text || '').toLowerCase();
    let score = 0;
    for (const bg of bigrams) {
      if (lower.includes(bg)) score += 5;
    }
    for (const tok of qTokens) {
      if (lower.includes(tok)) score += 1.4;
    }
    if (score >= 2.8) {
      candidates.push({
        score,
        source: `Transcript @ ${formatTime(seg.start)}`,
        text: seg.text,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates.slice(0, 2);
  if (!top.length) {
    return 'I could not find an exact match in this lecture’s notes or transcript. Try different keywords, or add a free Gemini/Groq API key in AI Settings for deeper reasoning.';
  }

  return (
    top.map((c) => `📍 ${c.source}\n${c.text}`).join('\n\n') +
    '\n\n— Instant Local Retrieval (connect a free Gemini or Groq key in AI Settings for conversational explanations).'
  );
}
