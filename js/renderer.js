/* ============================================================
   NoteMap — A4 Textbook Handbook Renderer & Multi-Format Export
   ============================================================ */

import { escapeHtml, formatInline } from './utils.js';

const LANG_BADGE = {
  en: 'English',
  hi: 'हिन्दी',
  hinglish: 'Hinglish',
  bilingual: 'EN + हिन्दी',
};

const SUBJECT_BADGE = {
  general: 'Revision Handbook',
  math: 'Quant & Math',
  science: 'Science',
  cs: 'Computer Science',
  humanities: 'Theory & Polity',
};

export function renderHandbook(handbook, sheetEl, tocListEl, { onSeek } = {}) {
  if (!handbook || !sheetEl) return;

  const dateStr = new Date(handbook.createdAt || Date.now()).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const sectionsHtml = (handbook.sections || [])
    .map((sec, i) => {
      const bulletsHtml = (sec.bullets || []).length
        ? `<ul class="hb-bullets">${sec.bullets
            .map((b, bi) => `<li data-field="sec.${i}.bullet.${bi}">${formatInline(b)}</li>`)
            .join('')}</ul>`
        : '';

      const formulasHtml = (sec.formulas || []).length
        ? `<div class="hb-formula-box">
             <span class="callout-label">Key Formula / Rule</span>
             ${sec.formulas.map((f) => `<div class="formula-text">${escapeHtml(f)}</div>`).join('')}
           </div>`
        : '';

      const codeHtml = sec.code
        ? `<pre class="hb-code-box"><code>${escapeHtml(sec.code)}</code></pre>`
        : '';

      const tableHtml =
        sec.table && Array.isArray(sec.table.headers) && Array.isArray(sec.table.rows)
          ? `<table class="hb-table">
               <thead><tr>${sec.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
               <tbody>${sec.table.rows
                 .map((r) => `<tr>${r.map((c) => `<td>${formatInline(c)}</td>`).join('')}</tr>`)
                 .join('')}</tbody>
             </table>`
          : '';

      const examplesHtml = (sec.workedExamples || [])
        .map(
          (ex, ei) => `
          <div class="hb-example-box">
            <span class="callout-label">Worked Example ${sec.workedExamples.length > 1 ? ei + 1 : ''}</span>
            <div class="ex-problem">${formatInline(ex.problem)}</div>
            ${
              Array.isArray(ex.steps) && ex.steps.length
                ? `<ol>${ex.steps.map((st) => `<li>${formatInline(st)}</li>`).join('')}</ol>`
                : ''
            }
            ${ex.answer ? `<div class="ex-answer">Answer: ${formatInline(ex.answer)}</div>` : ''}
          </div>`
        )
        .join('');

      const tipHtml = sec.tip
        ? `<div class="hb-tip-box"><span class="callout-label">Exam Tip</span>${formatInline(sec.tip)}</div>`
        : '';

      const termsHtml = (sec.keyTerms || []).length
        ? `<div class="hb-keyterms">${sec.keyTerms.map((t) => `<span class="keyterm-tag">${escapeHtml(t)}</span>`).join('')}</div>`
        : '';

      const tsChip = sec.timestamp
        ? `<button type="button" class="ts-chip" data-seek="${sec.startSec || 0}" title="Jump to ${escapeHtml(sec.timestamp)} in video">▶ ${escapeHtml(sec.timestamp)}</button>`
        : '';

      return `
        <section class="hb-section" id="${escapeHtml(sec.id || `sec-${i + 1}`)}">
          <div class="hb-section-head">
            <h2 class="hb-section-title">
              <span class="hb-sec-num">${i + 1}.</span>
              <span data-field="sec.${i}.title">${escapeHtml(sec.title)}</span>
            </h2>
            ${tsChip}
          </div>
          ${sec.summary ? `<p class="hb-summary-line" data-field="sec.${i}.summary">${formatInline(sec.summary)}</p>` : ''}
          ${bulletsHtml}
          ${formulasHtml}
          ${codeHtml}
          ${tableHtml}
          ${examplesHtml}
          ${tipHtml}
          ${termsHtml}
        </section>`;
    })
    .join('');

  const cheatSheetHtml = (handbook.cheatSheet || []).length
    ? `<aside class="hb-cheatsheet">
         <h3>⚡ Rapid Revision Cheat Sheet</h3>
         <ul>${handbook.cheatSheet.map((c) => `<li>${formatInline(c)}</li>`).join('')}</ul>
       </aside>`
    : '';

  sheetEl.innerHTML = `
    <header class="handbook-header">
      <div class="hb-kicker-row">
        <span class="hb-badge">${escapeHtml(SUBJECT_BADGE[handbook.subject] || 'Study Handbook')}</span>
        <span class="hb-meta-tags">${escapeHtml(LANG_BADGE[handbook.language] || 'English')} • ${escapeHtml(handbook.author || 'YouTube')} • ${escapeHtml(dateStr)}</span>
      </div>
      <h1 class="hb-title" data-field="title">${escapeHtml(handbook.title)}</h1>
      ${handbook.subtitle ? `<p class="hb-subtitle" data-field="subtitle">${formatInline(handbook.subtitle)}</p>` : ''}
    </header>

    ${
      handbook.overview
        ? `<div class="hb-summary-box">
             <strong class="box-title">Executive Overview</strong>
             <p data-field="overview">${formatInline(handbook.overview)}</p>
           </div>`
        : ''
    }

    <div class="hb-body">
      ${sectionsHtml}
    </div>

    ${cheatSheetHtml}

    <footer class="hb-footer">
      <span>Generated with NoteMap (Free • No Watermark)</span>
      <span>${escapeHtml(handbook.engineUsed || '')}</span>
    </footer>
  `;

  // Wire timestamp jumps
  sheetEl.querySelectorAll('.ts-chip[data-seek]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = Number(btn.getAttribute('data-seek')) || 0;
      onSeek?.(sec);
    });
  });

  // Render Table of Contents sidebar
  if (tocListEl) {
    tocListEl.innerHTML = (handbook.sections || [])
      .map(
        (sec, i) =>
          `<a href="#${escapeHtml(sec.id || `sec-${i + 1}`)}">${i + 1}. ${escapeHtml(sec.title)}</a>`
      )
      .join('');
    if ((handbook.cheatSheet || []).length) {
      tocListEl.innerHTML += `<a href="#cheatsheet-jump" id="tocCheatLink">⚡ Cheat Sheet</a>`;
      const cheatEl = sheetEl.querySelector('.hb-cheatsheet');
      if (cheatEl) cheatEl.id = 'cheatsheet-jump';
    }
  }
}

export function setHandbookEditMode(sheetEl, enabled, handbook, onDirty) {
  if (!sheetEl) return;
  sheetEl.classList.toggle('edit-mode', enabled);
  sheetEl.querySelectorAll('[data-field]').forEach((el) => {
    el.setAttribute('contenteditable', enabled ? 'true' : 'false');
    el.oninput = enabled
      ? () => {
          const path = el.getAttribute('data-field');
          const value = el.innerText.trim();
          applyFieldEdit(handbook, path, value);
          onDirty?.();
        }
      : null;
  });
}

function applyFieldEdit(handbook, path, value) {
  if (!path) return;
  if (['title', 'subtitle', 'overview'].includes(path)) {
    handbook[path] = value;
    return;
  }
  const parts = path.split('.');
  if (parts[0] === 'sec') {
    const si = Number(parts[1]);
    const sec = handbook.sections?.[si];
    if (!sec) return;
    if (parts[2] === 'title' || parts[2] === 'summary') sec[parts[2]] = value;
    if (parts[2] === 'bullet') {
      const bi = Number(parts[3]);
      if (sec.bullets && bi >= 0 && bi < sec.bullets.length) sec.bullets[bi] = value;
    }
  }
}

export function handbookToMarkdown(hb) {
  const lines = [];
  lines.push(`# ${hb.title}`);
  if (hb.subtitle) lines.push(`*${hb.subtitle}*`);
  lines.push('');
  lines.push(`> **Source:** ${hb.videoUrl || hb.author || 'YouTube'}  `);
  lines.push(`> **Engine:** ${hb.engineUsed || 'NoteMap'}`);
  lines.push('');
  if (hb.overview) {
    lines.push('## Overview');
    lines.push(hb.overview);
    lines.push('');
  }
  (hb.sections || []).forEach((s, i) => {
    lines.push(`## ${i + 1}. ${s.title}${s.timestamp ? ` (${s.timestamp})` : ''}`);
    if (s.summary) lines.push(s.summary, '');
    (s.bullets || []).forEach((b) => lines.push(`- ${b}`));
    if ((s.formulas || []).length) {
      lines.push('', '**Key Formulas:**');
      s.formulas.forEach((f) => lines.push(`- \`${f}\``));
    }
    if (s.code) lines.push('', '```', s.code, '```');
    if (s.table && s.table.headers && s.table.rows) {
      lines.push('', `| ${s.table.headers.join(' | ')} |`);
      lines.push(`| ${s.table.headers.map(() => '---').join(' | ')} |`);
      s.table.rows.forEach((r) => lines.push(`| ${r.join(' | ')} |`));
    }
    (s.workedExamples || []).forEach((ex, ei) => {
      lines.push('', `**Worked Example ${ei + 1}:** ${ex.problem}`);
      (ex.steps || []).forEach((st, si) => lines.push(`${si + 1}. ${st}`));
      if (ex.answer) lines.push(`**Answer:** ${ex.answer}`);
    });
    if (s.tip) lines.push('', `> **Exam Tip:** ${s.tip}`);
    lines.push('');
  });
  if ((hb.cheatSheet || []).length) {
    lines.push('## Rapid Revision Cheat Sheet');
    hb.cheatSheet.forEach((c) => lines.push(`- ${c}`));
  }
  return lines.join('\n');
}

export function handbookToStandaloneHtml(hb, sheetInnerHtml, twoCol = true) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${escapeHtml(hb.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=JetBrains+Mono:wght@400;600&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap" rel="stylesheet" />
<style>
  @page { size: A4; margin: 11mm; }
  body { font-family: 'Inter','Noto Sans Devanagari',sans-serif; color:#0f172a; background:#f8fafc; margin:0; padding:24px; line-height:1.55; }
  .sheet { max-width:900px; margin:0 auto; background:#fff; padding:32px; border-radius:10px; box-shadow:0 10px 30px rgba(0,0,0,.08); }
  .handbook-header { border-bottom:2px solid #0f172a; padding-bottom:12px; margin-bottom:16px; }
  .hb-kicker-row { display:flex; justify-content:space-between; font-size:12px; color:#475569; margin-bottom:6px; }
  .hb-badge { background:#2563eb; color:#fff; padding:2px 8px; border-radius:4px; font-weight:700; text-transform:uppercase; }
  .hb-title { margin:4px 0; font-size:26px; }
  .hb-summary-box { background:#eff6ff; border-left:4px solid #2563eb; padding:10px 14px; margin-bottom:16px; border-radius:0 6px 6px 0; }
  .hb-body { ${twoCol ? 'column-count:2; column-gap:24px; column-rule:1px solid #e2e8f0;' : ''} }
  .hb-section { break-inside:avoid-column; margin-bottom:16px; }
  .hb-section-head { display:flex; justify-content:space-between; border-bottom:1px solid #93c5fd; margin-bottom:6px; }
  .hb-section-title { margin:0; font-size:16px; }
  .hb-sec-num { color:#2563eb; }
  .ts-chip { border:1px solid #bfdbfe; background:#eff6ff; color:#1d4ed8; font-size:11px; border-radius:99px; padding:1px 6px; }
  .hb-formula-box { background:#f8fafc; border:1px solid #cbd5e1; border-left:3px solid #4f46e5; padding:8px; margin:8px 0; break-inside:avoid; }
  .hb-example-box { background:#ecfdf5; border:1px solid #a7f3d0; border-left:3px solid #059669; padding:8px; margin:8px 0; break-inside:avoid; }
  .hb-tip-box { background:#fffbeb; border:1px solid #fde68a; border-left:3px solid #d97706; padding:8px; margin:8px 0; break-inside:avoid; }
  .hb-code-box { background:#0f172a; color:#e2e8f0; padding:10px; border-radius:6px; font-family:'JetBrains Mono',monospace; font-size:12px; overflow-x:auto; }
  .hb-table { width:100%; border-collapse:collapse; font-size:12px; margin:8px 0; }
  .hb-table th,.hb-table td { border:1px solid #cbd5e1; padding:5px 7px; text-align:left; }
  .hb-cheatsheet { margin-top:18px; border:1.5px dashed #2563eb; background:#eff6ff; padding:12px 16px; border-radius:8px; break-inside:avoid; }
  .hb-footer { margin-top:18px; border-top:1px solid #e2e8f0; padding-top:8px; display:flex; justify-content:space-between; font-size:11px; color:#64748b; }
  .callout-label { display:block; font-size:10px; font-weight:800; text-transform:uppercase; margin-bottom:2px; }
  @media print { body { background:#fff; padding:0; } .sheet { box-shadow:none; padding:0; max-width:none; } }
</style>
</head>
<body><article class="sheet">${sheetInnerHtml}</article></body>
</html>`;
}
