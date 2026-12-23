/* ============================================================
   NoteMap — Flashcards, Practice Quiz, Transcript & Q&A UI
   ============================================================ */

import { escapeHtml, formatTime } from './utils.js';

/* ---------- Flashcards ---------- */
export function renderFlashcards(container, cards = []) {
  if (!cards.length) {
    container.innerHTML = `<div class="quiz-card" style="text-align:center">No flashcards generated for this handbook yet. Try regenerating with Full Handbook or Deep Exam Prep mode.</div>`;
    return;
  }

  let index = 0;
  let list = [...cards];

  const draw = () => {
    const card = list[index];
    container.innerHTML = `
      <div class="fc-stage">
        <div class="fc-card" id="fcCard" role="button" tabindex="0" aria-label="Flip flashcard">
          <div class="fc-inner">
            <div class="fc-face fc-front">
              <div class="fc-label">Question • Card ${index + 1} / ${list.length}</div>
              <div class="fc-content">${escapeHtml(card.front)}</div>
              <div class="fc-hint">Click card to flip for answer</div>
            </div>
            <div class="fc-face fc-back">
              <div class="fc-label">Answer</div>
              <div class="fc-content">${escapeHtml(card.back)}</div>
              <div class="fc-hint">Click to flip back</div>
            </div>
          </div>
        </div>
        <div class="fc-controls">
          <button type="button" class="btn-secondary btn-sm" id="fcPrevBtn">← Prev</button>
          <button type="button" class="btn-secondary btn-sm" id="fcFlipBtn">Flip Card</button>
          <button type="button" class="btn-secondary btn-sm" id="fcShuffleBtn">Shuffle</button>
          <button type="button" class="btn-primary btn-sm" id="fcNextBtn">Next →</button>
        </div>
      </div>`;

    const cardEl = container.querySelector('#fcCard');
    const toggle = () => cardEl.classList.toggle('flipped');
    cardEl.addEventListener('click', toggle);
    cardEl.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
    });
    container.querySelector('#fcFlipBtn').onclick = toggle;
    container.querySelector('#fcPrevBtn').onclick = () => {
      index = (index - 1 + list.length) % list.length;
      draw();
    };
    container.querySelector('#fcNextBtn').onclick = () => {
      index = (index + 1) % list.length;
      draw();
    };
    container.querySelector('#fcShuffleBtn').onclick = () => {
      list = [...list].sort(() => Math.random() - 0.5);
      index = 0;
      draw();
    };
  };

  draw();
}

/* ---------- Practice MCQ Quiz ---------- */
export function renderQuiz(container, questions = []) {
  if (!questions.length) {
    container.innerHTML = `<div class="quiz-card" style="text-align:center">No quiz questions available for this handbook yet.</div>`;
    return;
  }

  let answers = new Map();

  const draw = () => {
    let correctCount = 0;
    answers.forEach((picked, qi) => {
      if (picked === questions[qi].answerIndex) correctCount++;
    });

    const cardsHtml = questions
      .map((q, qi) => {
        const picked = answers.get(qi);
        const answered = picked !== undefined;
        const optsHtml = q.options
          .map((opt, oi) => {
            let cls = 'quiz-opt';
            if (answered) {
              if (oi === q.answerIndex) cls += ' correct';
              else if (oi === picked) cls += ' wrong';
            }
            return `<button type="button" class="${cls}" data-q="${qi}" data-o="${oi}" ${answered ? 'disabled' : ''}>${String.fromCharCode(65 + oi)}. ${escapeHtml(opt)}</button>`;
          })
          .join('');
        return `
          <div class="quiz-card">
            <p class="quiz-q">Q${qi + 1}. ${escapeHtml(q.question)}</p>
            <div class="quiz-options">${optsHtml}</div>
            ${answered && q.explanation ? `<div class="quiz-explain"><strong>Explanation:</strong> ${escapeHtml(q.explanation)}</div>` : ''}
          </div>`;
      })
      .join('');

    container.innerHTML = `
      <div class="quiz-wrap">
        <div class="quiz-score-bar">
          <span>Score: ${correctCount} / ${questions.length} (${answers.size} answered)</span>
          <button type="button" class="btn-secondary btn-sm" id="quizResetBtn">Reset Quiz</button>
        </div>
        ${cardsHtml}
      </div>`;

    container.querySelector('#quizResetBtn').onclick = () => {
      answers = new Map();
      draw();
    };
    container.querySelectorAll('.quiz-opt[data-q]').forEach((btn) => {
      btn.onclick = () => {
        answers.set(Number(btn.dataset.q), Number(btn.dataset.o));
        draw();
      };
    });
  };

  draw();
}

/* ---------- Timestamped Transcript ---------- */
export function renderTranscriptList(container, segments = [], query = '', { onSeek } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? segments.filter((s) => (s.text || '').toLowerCase().includes(q))
    : segments;

  if (!filtered.length) {
    container.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:1.5rem">No matching transcript lines found.</p>`;
    return;
  }

  const highlight = (text) => {
    const safe = escapeHtml(text);
    if (!q) return safe;
    const escQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp(`(${escQ})`, 'gi'), '<mark>$1</mark>');
  };

  container.innerHTML = filtered
    .map(
      (s) => `
      <div class="t-row">
        <button type="button" class="t-time" data-seek="${s.start || 0}">${formatTime(s.start)}</button>
        <div class="t-text">${highlight(s.text)}</div>
      </div>`
    )
    .join('');

  container.querySelectorAll('.t-time[data-seek]').forEach((btn) => {
    btn.addEventListener('click', () => onSeek?.(Number(btn.dataset.seek) || 0));
  });
}

/* ---------- Chat Suggestions ---------- */
export function renderAssistantSuggestions(container, handbook, onPick) {
  const defaults = [
    'Summarize the top 3 exam takeaways',
    'List all key formulas & shortcuts',
    'Give me one practice question with solution',
    `Explain "${handbook.sections?.[0]?.title || 'the first topic'}" simply`,
  ];
  container.innerHTML = defaults
    .map((q) => `<button type="button" class="suggest-chip">${escapeHtml(q)}</button>`)
    .join('');
  container.querySelectorAll('.suggest-chip').forEach((btn) => {
    btn.onclick = () => onPick?.(btn.textContent);
  });
}
