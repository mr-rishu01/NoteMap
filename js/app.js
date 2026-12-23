/* ============================================================
   NoteMap — Main Application Controller
   ============================================================ */

import {
  extractYouTubeId,
  parseTranscriptInput,
  segmentsToPlainText,
  segmentsToSrt,
  countWords,
  slugify,
  debounce,
  downloadFile,
  escapeHtml,
  formatInline,
} from './utils.js';
import {
  loadSettings,
  saveSettings,
  clearApiKeys,
  loadTheme,
  saveTheme,
  loadLibrary,
  saveHandbookToLibrary,
  deleteHandbookFromLibrary,
  importLibraryJson,
} from './storage.js';
import { SAMPLE_HANDBOOKS } from './samples.js';
import { probeBackend, fetchVideoMetadata, fetchTranscriptFromBackend } from './extractors.js';
import { generateLocalHandbook, localAnswerQuestion } from './local-engine.js';
import { generateAiHandbook, askAiQuestion, fetchGeminiModels, fetchGroqModels } from './ai-client.js';
import { renderHandbook, setHandbookEditMode, handbookToMarkdown, handbookToStandaloneHtml } from './renderer.js';
import { MindMapController } from './mindmap.js';
import { renderFlashcards, renderQuiz, renderTranscriptList, renderAssistantSuggestions } from './study-tools.js';

const $ = (id) => document.getElementById(id);

const state = {
  backend: { mode: 'static', transcriptAvailable: false, serverAiProviders: [] },
  settings: loadSettings(),
  library: loadLibrary(),
  currentHandbook: null,
  currentMeta: null,
  fetchedSegments: null,
  activeTab: 'handbook',
  mindmap: null,
  editMode: false,
  theme: loadTheme(),
};

/* ---------- Utilities ---------- */
function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  $('toastContainer').appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function showAlert(id, html, variant = 'error') {
  const el = $(id);
  el.className = `alert-box ${variant}`;
  el.innerHTML = html;
  el.classList.remove('hidden');
}

function hideAlert(id) {
  $(id).classList.add('hidden');
}

function setProgress(title, detail, pct = 20) {
  $('progressPanel').classList.remove('hidden');
  $('progressTitle').textContent = title;
  $('progressDetail').textContent = detail;
  $('progressBarFill').style.width = `${pct}%`;
}

function hideProgress() {
  $('progressPanel').classList.add('hidden');
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  saveTheme(theme);
  if (state.mindmap && state.currentHandbook) state.mindmap.render();
}

/* ---------- Engine / Backend Status UI ---------- */
function refreshEngineIndicators() {
  const s = state.settings;
  const eng = $('engineSelect').value;
  const hasAnyKey = Boolean(s.geminiKey || s.groqKey || s.openrouterKey || state.backend.serverAiProviders.length);
  $('engineStatusDot').classList.toggle('connected', hasAnyKey);

  const labelMap = {
    local: 'Smart Local Mode (Free, no key)',
    server: state.backend.serverAiProviders.length
      ? `Server Proxy (${state.backend.serverAiProviders.join(', ')})`
      : 'Server Proxy (not configured)',
    gemini: s.geminiKey ? `Gemini (${s.geminiModel})` : 'Gemini (add free key)',
    groq: s.groqKey ? `Groq (${s.groqModel})` : 'Groq (add free key)',
    openrouter: s.openrouterKey ? `OpenRouter (${s.openrouterModel})` : 'OpenRouter (add key)',
    custom: `Custom (${s.customModel || 'OpenAI-compatible'})`,
  };
  $('activeEngineBadge').textContent = `Engine: ${labelMap[eng] || labelMap.local}`;
  $('assistantModeText').textContent =
    eng === 'local'
      ? 'Instant Local Search Mode — add a free Gemini/Groq key for conversational AI answers.'
      : `Grounded AI Tutor powered by ${labelMap[eng] || eng}.`;
}

async function initBackendProbe() {
  const badge = $('backendModeBadge');
  state.backend = await probeBackend();
  if (state.backend.mode === 'local-server') {
    badge.className = 'status-badge ok';
    badge.textContent = '● Local Server Active (Best YouTube Auto-Fetch)';
  } else if (state.backend.mode === 'netlify-functions') {
    badge.className = 'status-badge ok';
    badge.textContent = state.backend.serverAiProviders.includes('gemini')
      ? '● Netlify Serverless Active (Gemini Direct Video AI)'
      : '● Netlify Serverless Backend Active';
  } else {
    badge.className = 'status-badge warn';
    badge.textContent = '● Static Mode (Paste Transcript / .SRT / .VTT Supported)';
  }

  // Auto-select server proxy only if configured and user hasn't picked a key
  const s = state.settings;
  if (s.preferredEngine && $('engineSelect').querySelector(`option[value="${s.preferredEngine}"]`)) {
    $('engineSelect').value = s.preferredEngine;
  } else if (state.backend.serverAiProviders.length && !s.geminiKey && !s.groqKey) {
    $('engineSelect').value = 'server';
  } else {
    $('engineSelect').value = 'local';
  }
  refreshEngineIndicators();
}

/* ---------- Views & Navigation ---------- */
function showGenerator() {
  $('workspaceView').classList.add('hidden');
  $('generatorView').classList.remove('hidden');
  $('newNoteBtn').classList.add('hidden');
  renderRecentLibrary();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showWorkspace(handbook) {
  state.currentHandbook = handbook;
  state.editMode = false;
  $('toggleEditMode').checked = false;
  $('generatorView').classList.add('hidden');
  $('workspaceView').classList.remove('hidden');
  $('newNoteBtn').classList.remove('hidden');

  renderHandbook(handbook, $('handbookSheet'), $('tocList'), { onSeek: seekVideo });
  setHandbookEditMode($('handbookSheet'), false, handbook);

  // Video player toggle visibility
  $('toggleVideoPlayerBtn').classList.toggle('hidden', !handbook.videoId);
  $('videoPlayerDrawer').classList.add('hidden');
  $('youtubeIframe').src = '';

  // Study tools
  $('fcCount').textContent = String((handbook.flashcards || []).length);
  $('quizCount').textContent = String((handbook.quiz || []).length);
  renderFlashcards($('flashcardsArea'), handbook.flashcards || []);
  renderQuiz($('quizArea'), handbook.quiz || []);

  // Transcript
  renderTranscriptList($('transcriptList'), handbook.transcript || [], '', { onSeek: seekVideo });
  $('transcriptSearchInput').value = '';

  // Assistant
  $('chatMessages').innerHTML = `<div class="chat-bubble bot">Ask me anything about <strong>${escapeHtml(handbook.title)}</strong> — formulas, examples, timelines, or exam takeaways!</div>`;
  renderAssistantSuggestions($('assistantSuggestions'), handbook, (q) => {
    $('chatInput').value = q;
    $('chatForm').requestSubmit();
  });

  // Switch to handbook tab initially
  switchTab('handbook');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `panel-${tab}`);
  });
  $('handbookFormatBar').classList.toggle('hidden', tab !== 'handbook');

  if (tab === 'mindmap' && state.currentHandbook) {
    if (!state.mindmap) {
      state.mindmap = new MindMapController($('mindmapContainer'), $('mindmapSvg'), $('mmZoomLabel'), {
        onJumpSection: (secId) => {
          switchTab('handbook');
          setTimeout(() => {
            const target = document.getElementById(secId);
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
        },
      });
    }
    state.mindmap.setHandbook(state.currentHandbook);
  }
}

function seekVideo(seconds = 0) {
  const vid = state.currentHandbook?.videoId;
  if (!vid) {
    toast('No YouTube video linked to this handbook (sample/transcript-only).');
    return;
  }
  $('videoPlayerDrawer').classList.remove('hidden');
  $('youtubeIframe').src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?start=${Math.max(0, Math.floor(seconds))}&autoplay=1&rel=0`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- URL Preview & Captions ---------- */
const handleUrlPreview = debounce(async () => {
  const raw = $('youtubeUrlInput').value.trim();
  $('clearUrlBtn').classList.toggle('hidden', !raw);
  const videoId = extractYouTubeId(raw);
  if (!videoId) {
    $('videoPreviewCard').classList.add('hidden');
    state.currentMeta = null;
    return;
  }
  $('videoPreviewCard').classList.remove('hidden');
  $('previewThumb').src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  $('previewTitle').textContent = 'Fetching video title…';
  $('previewAuthor').textContent = `Video ID: ${videoId}`;

  try {
    const meta = await fetchVideoMetadata(videoId);
    state.currentMeta = meta;
    $('previewThumb').src = meta.thumbnail;
    $('previewTitle').textContent = meta.title;
    $('previewAuthor').textContent = `${meta.author} • ID: ${meta.videoId}`;
  } catch {
    state.currentMeta = { videoId, videoUrl: `https://www.youtube.com/watch?v=${videoId}`, title: `YouTube Lecture (${videoId})`, author: 'YouTube' };
  }
}, 280);

function updateTranscriptWordCount() {
  const text = $('transcriptTextarea').value.trim();
  const wc = countWords(text);
  const pill = $('transcriptStatPill');
  pill.classList.toggle('hidden', wc === 0);
  pill.textContent = `${wc.toLocaleString()} words`;
}

function expandTranscriptDrawer() {
  const body = $('transcriptDrawerBody');
  const btn = $('toggleTranscriptBox');
  body.classList.remove('hidden');
  btn.setAttribute('aria-expanded', 'true');
}

async function handleManualFetchTranscript() {
  const url = $('youtubeUrlInput').value.trim();
  const videoId = extractYouTubeId(url);
  if (!videoId) {
    showAlert('generatorAlert', 'Paste a valid YouTube URL first.');
    return;
  }
  hideAlert('generatorAlert');
  const btn = $('fetchTranscriptBtn');
  btn.disabled = true;
  btn.textContent = 'Fetching…';
  try {
    const lang = $('outputLangSelect').value === 'hi' ? 'hi' : 'en';
    const data = await fetchTranscriptFromBackend(videoId, lang, state.backend.mode);
    state.fetchedSegments = data.segments;
    $('transcriptTextarea').value = segmentsToPlainText(data.segments);
    if (data.title && !$('customTitleInput').value) $('customTitleInput').value = data.title;
    if (data.author && !$('customAuthorInput').value) $('customAuthorInput').value = data.author;
    expandTranscriptDrawer();
    updateTranscriptWordCount();
    toast(`Loaded ${data.segments.length} caption segments (${data.language || 'auto'})!`, 'success');
  } catch (err) {
    expandTranscriptDrawer();
    showAlert(
      'generatorAlert',
      `<strong>Auto-fetch unavailable:</strong> ${escapeHtml(err.message)}<br/><br/>
       <strong>Quick 5-second workaround:</strong> On YouTube, open the video → click <em>…more</em> → <em>Show transcript</em> → copy all → paste into the transcript box above (or upload an <code>.srt</code> / <code>.vtt</code> / <code>.txt</code> file).`,
      'info'
    );
  } finally {
    btn.disabled = false;
    btn.textContent = 'Fetch Captions';
  }
}

/* ---------- Main Generation Flow ---------- */
async function handleGenerate() {
  hideAlert('generatorAlert');
  const url = $('youtubeUrlInput').value.trim();
  const videoId = extractYouTubeId(url) || '';
  const rawTranscript = $('transcriptTextarea').value.trim();
  const language = $('outputLangSelect').value;
  const depth = $('depthSelect').value;
  const subject = $('subjectSelect').value;
  const engine = $('engineSelect').value;

  if (!videoId && !rawTranscript) {
    showAlert('generatorAlert', 'Please paste a <strong>YouTube video URL</strong> or paste/upload a <strong>transcript</strong> first (or click a Sample Lecture below).');
    return;
  }

  $('generateBtn').disabled = true;
  try {
    let meta = state.currentMeta || { videoId, videoUrl: videoId ? `https://www.youtube.com/watch?v=${videoId}` : '', title: '', author: '' };
    if (videoId && !meta.title) {
      setProgress('Reading video details…', 'Looking up YouTube title and channel', 12);
      meta = await fetchVideoMetadata(videoId);
      state.currentMeta = meta;
    }

    let segments = [];
    let useDirectVideo = false;
    const canDirectVideo =
      Boolean(videoId) &&
      ((engine === 'server' && state.backend.serverAiProviders.includes('gemini')) ||
        (engine === 'gemini' && Boolean(state.settings.geminiKey)));

    if (rawTranscript) {
      setProgress('Parsing transcript…', 'Cleaning timestamps and caption formatting', 28);
      segments = parseTranscriptInput(rawTranscript);
    } else if (videoId) {
      setProgress('Fetching YouTube captions…', 'Checking captions first (auto-switches to Direct Video AI if needed)', 24);
      try {
        const res = await fetchTranscriptFromBackend(videoId, language === 'hi' ? 'hi' : 'en', state.backend.mode);
        segments = res.segments;
        if (res.title && !meta.title) meta.title = res.title;
        if (res.author && !meta.author) meta.author = res.author;
        $('transcriptTextarea').value = segmentsToPlainText(segments);
        updateTranscriptWordCount();
      } catch (err) {
        if (canDirectVideo) {
          useDirectVideo = true;
          toast('Using Direct Gemini Video AI — reading audio & visuals directly!', 'info');
        } else {
          expandTranscriptDrawer();
          throw new Error(
            `Could not auto-fetch captions from YouTube (${err.message}). On static hosting or cloud IPs, YouTube often blocks automatic scraping. Paste the transcript from YouTube ("…more → Show transcript") or upload a .srt/.vtt/.txt file above, then click Generate again!`
          );
        }
      }
    }

    if (!segments.length && !useDirectVideo) {
      throw new Error('The transcript appears empty. Please paste readable text or valid .srt/.vtt captions.');
    }

    const finalTitle = $('customTitleInput').value.trim() || meta.title || 'YouTube Study Handbook';
    const finalAuthor = $('customAuthorInput').value.trim() || meta.author || 'YouTube Lecture';

    let handbook;
    if (engine === 'local') {
      setProgress('Building structured handbook…', 'Extracting sections, formulas, worked examples, flashcards & mind map', 68);
      await new Promise((r) => setTimeout(r, 180));
      handbook = generateLocalHandbook({
        segments,
        title: finalTitle,
        author: finalAuthor,
        videoId,
        videoUrl: meta.videoUrl,
        language,
        subject,
        depth,
      });
    } else {
      handbook = await generateAiHandbook({
        engine,
        settings: state.settings,
        backendMode: state.backend.mode,
        segments,
        title: finalTitle,
        author: finalAuthor,
        customTitle: $('customTitleInput').value.trim(),
        videoId,
        videoUrl: meta.videoUrl || `https://www.youtube.com/watch?v=${videoId}`,
        language,
        subject,
        depth,
        directVideo: useDirectVideo,
        onProgress: setProgress,
      });
    }

    setProgress('Finalizing A4 layout…', 'Saving to your offline browser library', 95);
    state.library = saveHandbookToLibrary(handbook);
    updateLibraryCount();
    hideProgress();
    showWorkspace(handbook);
    toast('Revision Handbook generated & saved!', 'success');
  } catch (err) {
    hideProgress();
    showAlert('generatorAlert', escapeHtml(err.message));
  } finally {
    $('generateBtn').disabled = false;
  }
}

/* ---------- Library ---------- */
function updateLibraryCount() {
  $('libraryCount').textContent = String(state.library.length);
}

function renderRecentLibrary() {
  const sec = $('recentSection');
  const grid = $('recentGrid');
  if (!state.library.length) {
    sec.classList.add('hidden');
    return;
  }
  sec.classList.remove('hidden');
  grid.innerHTML = state.library
    .slice(0, 3)
    .map(
      (item) => `
      <div class="recent-card" data-open-id="${escapeHtml(item.id)}">
        <h4>${escapeHtml(item.title)}</h4>
        <p>${(item.sections || []).length} sections • ${escapeHtml(item.engineUsed || 'NoteMap')}</p>
      </div>`
    )
    .join('');
  grid.querySelectorAll('.recent-card').forEach((card) => {
    card.onclick = () => {
      const found = state.library.find((x) => x.id === card.dataset.openId);
      if (found) showWorkspace(found);
    };
  });
}

function renderLibraryModal(query = '') {
  const q = query.trim().toLowerCase();
  const list = q
    ? state.library.filter((h) => `${h.title} ${h.subtitle || ''} ${h.subject || ''}`.toLowerCase().includes(q))
    : state.library;

  const container = $('libraryList');
  if (!list.length) {
    container.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:1.5rem">${state.library.length ? 'No matching handbooks.' : 'No saved handbooks yet. Generate one or click a Sample Lecture!'}</p>`;
    return;
  }
  container.innerHTML = list
    .map(
      (h) => `
      <div class="lib-item">
        <div class="lib-item-main">
          <h4>${escapeHtml(h.title)}</h4>
          <p>${(h.sections || []).length} sections • ${escapeHtml(h.language || 'en').toUpperCase()} • ${escapeHtml(h.engineUsed || 'NoteMap')}</p>
        </div>
        <div class="lib-item-actions">
          <button type="button" class="btn-primary btn-sm" data-lib-open="${escapeHtml(h.id)}">Open</button>
          <button type="button" class="btn-ghost btn-sm" data-lib-del="${escapeHtml(h.id)}">Delete</button>
        </div>
      </div>`
    )
    .join('');

  container.querySelectorAll('[data-lib-open]').forEach((btn) => {
    btn.onclick = () => {
      const item = state.library.find((x) => x.id === btn.dataset.libOpen);
      if (item) {
        $('libraryModal').classList.add('hidden');
        showWorkspace(item);
      }
    };
  });
  container.querySelectorAll('[data-lib-del]').forEach((btn) => {
    btn.onclick = () => {
      state.library = deleteHandbookFromLibrary(btn.dataset.libDel);
      updateLibraryCount();
      renderLibraryModal($('librarySearchInput').value);
      renderRecentLibrary();
      toast('Deleted from library.');
    };
  });
}

/* ---------- Settings Modal ---------- */
function openSettingsModal(preferredTab = null) {
  const s = state.settings;
  $('geminiKeyInput').value = s.geminiKey || '';
  $('geminiModelInput').value = s.geminiModel || 'gemini-3.1-flash-lite';
  $('groqKeyInput').value = s.groqKey || '';
  $('groqModelInput').value = s.groqModel || 'openai/gpt-oss-20b';
  $('openrouterKeyInput').value = s.openrouterKey || '';
  $('openrouterModelInput').value = s.openrouterModel || 'google/gemma-3-27b-it:free';
  $('customBaseUrlInput').value = s.customBaseUrl || 'http://localhost:11434/v1';
  $('customKeyInput').value = s.customKey || '';
  $('customModelInput').value = s.customModel || 'qwen2.5:7b';
  hideAlert('settingsAlert');
  if (preferredTab) switchProviderPane(preferredTab);
  $('settingsModal').classList.remove('hidden');
}

function switchProviderPane(provider) {
  document.querySelectorAll('.prov-tab').forEach((t) => t.classList.toggle('active', t.dataset.provider === provider));
  document.querySelectorAll('.prov-pane').forEach((p) => p.classList.toggle('hidden', p.id !== `pane-${provider}`));
}

/* ---------- Exports ---------- */
function triggerPdfPrint() {
  if (!state.currentHandbook) return;
  const prevTitle = document.title;
  document.title = state.currentHandbook.title;
  // Ensure handbook tab is active for print preview clarity
  switchTab('handbook');
  setTimeout(() => {
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  }, 120);
}

function handleExportAction(type) {
  const hb = state.currentHandbook;
  if (!hb) return;
  $('exportDropdown').classList.add('hidden');
  const base = slugify(hb.title);

  if (type === 'pdf') return triggerPdfPrint();
  if (type === 'md') {
    downloadFile(`${base}.md`, handbookToMarkdown(hb), 'text/markdown;charset=utf-8');
    return toast('Downloaded Markdown (.md)', 'success');
  }
  if (type === 'html') {
    const twoCol = $('handbookSheet').classList.contains('two-col');
    const html = handbookToStandaloneHtml(hb, $('handbookSheet').innerHTML, twoCol);
    downloadFile(`${base}.html`, html, 'text/html;charset=utf-8');
    return toast('Downloaded Standalone HTML!', 'success');
  }
  if (type === 'json') {
    downloadFile(`${base}.json`, JSON.stringify(hb, null, 2), 'application/json;charset=utf-8');
    return toast('Exported Study Pack (.json)', 'success');
  }
  if (type === 'copy') {
    navigator.clipboard?.writeText(handbookToMarkdown(hb)).then(
      () => toast('Copied notes as Markdown!', 'success'),
      () => toast('Copy blocked by browser.', 'error')
    );
  }
}

function formatChatReplyHtml(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inList = false;
  const closeList = () => {
    if (inList) { html.push('</ul>'); inList = false; }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { closeList(); continue; }
    const bulletMatch = line.match(/^(?:[*-]|•)\s+(.*)$/);
    if (bulletMatch) {
      if (!inList) { html.push('<ul>'); inList = true; }
      html.push(`<li>${formatInline(bulletMatch[1])}</li>`);
    } else {
      closeList();
      html.push(`<p>${formatInline(line)}</p>`);
    }
  }
  closeList();
  return html.join('') || '<p>No reply.</p>';
}

/* ---------- Assistant Chat ---------- */
async function handleChatSubmit(e) {
  e.preventDefault();
  const q = $('chatInput').value.trim();
  const hb = state.currentHandbook;
  if (!q || !hb) return;
  $('chatInput').value = '';

  const log = $('chatMessages');
  const userBubble = document.createElement('div');
  userBubble.className = 'chat-bubble user';
  userBubble.textContent = q;
  log.appendChild(userBubble);

  const botBubble = document.createElement('div');
  botBubble.className = 'chat-bubble bot';
  botBubble.textContent = 'Thinking…';
  log.appendChild(botBubble);
  log.scrollTop = log.scrollHeight;

  const eng = $('engineSelect').value;
  try {
    const replyText =
      eng === 'local'
        ? localAnswerQuestion(q, hb)
        : await askAiQuestion({
            engine: eng,
            settings: state.settings,
            backendMode: state.backend.mode,
            question: q,
            handbook: hb,
          });
    botBubble.innerHTML = formatChatReplyHtml(replyText);
  } catch (err) {
    botBubble.innerHTML = formatChatReplyHtml(`${err.message}\n\nFallback from local search:\n${localAnswerQuestion(q, hb)}`);
  }
  log.scrollTop = log.scrollHeight;
}

/* ---------- Wire All Events ---------- */
function bindEvents() {
  // Navigation
  $('brandHomeBtn').onclick = showGenerator;
  $('newNoteBtn').onclick = showGenerator;
  $('openLibraryBtn').onclick = () => {
    renderLibraryModal('');
    $('librarySearchInput').value = '';
    $('libraryModal').classList.remove('hidden');
  };
  $('viewAllLibraryBtn').onclick = () => $('openLibraryBtn').click();
  $('openSettingsBtn').onclick = () => openSettingsModal();
  $('quickConfigureKeyBtn').onclick = () => openSettingsModal('gemini');
  $('themeCycleBtn').onclick = () => {
    const order = ['light', 'paper', 'dark'];
    applyTheme(order[(order.indexOf(state.theme) + 1) % order.length]);
    toast(`Theme: ${state.theme.toUpperCase()}`);
  };

  // Close modals
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.onclick = () => $(btn.dataset.close).classList.add('hidden');
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.add('hidden');
    });
  });

  // URL & Transcript controls
  $('youtubeUrlInput').addEventListener('input', handleUrlPreview);
  $('pasteUrlBtn').onclick = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      $('youtubeUrlInput').value = txt.trim();
      handleUrlPreview();
    } catch {
      toast('Clipboard access denied — press Ctrl+V instead.', 'error');
    }
  };
  $('clearUrlBtn').onclick = () => {
    $('youtubeUrlInput').value = '';
    handleUrlPreview();
  };
  $('fetchTranscriptBtn').onclick = handleManualFetchTranscript;
  $('engineSelect').addEventListener('change', () => {
    state.settings = saveSettings({ preferredEngine: $('engineSelect').value });
    refreshEngineIndicators();
  });

  $('toggleTranscriptBox').onclick = () => {
    const body = $('transcriptDrawerBody');
    const isHidden = body.classList.toggle('hidden');
    $('toggleTranscriptBox').setAttribute('aria-expanded', String(!isHidden));
  };
  $('transcriptTextarea').addEventListener('input', updateTranscriptWordCount);
  $('clearTranscriptBtn').onclick = () => {
    $('transcriptTextarea').value = '';
    state.fetchedSegments = null;
    updateTranscriptWordCount();
  };

  // File Upload & Drag-Drop (.srt, .vtt, .txt, .json)
  const loadUploadedFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      $('transcriptTextarea').value = String(reader.result || '');
      expandTranscriptDrawer();
      updateTranscriptWordCount();
      if (!$('customTitleInput').value) {
        $('customTitleInput').value = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      }
      toast(`Loaded "${file.name}"`, 'success');
    };
    reader.readAsText(file);
  };
  $('transcriptFileInput').addEventListener('change', (e) => loadUploadedFile(e.target.files?.[0]));
  const dz = $('transcriptDropZone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag-over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('drag-over');
    loadUploadedFile(e.dataTransfer?.files?.[0]);
  });

  // Generate button
  $('generateBtn').onclick = handleGenerate;

  // Sample lectures
  document.querySelectorAll('.sample-card[data-sample]').forEach((card) => {
    card.onclick = () => {
      const sample = structuredClone(SAMPLE_HANDBOOKS[card.dataset.sample]);
      if (sample) {
        showWorkspace(sample);
        toast(`Opened sample: ${sample.title}`, 'success');
      }
    };
  });

  // Workspace tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  // Format bar
  $('layoutTwoColBtn').onclick = () => {
    $('handbookSheet').classList.add('two-col');
    $('handbookSheet').classList.remove('one-col');
    $('layoutTwoColBtn').classList.add('active');
    $('layoutOneColBtn').classList.remove('active');
  };
  $('layoutOneColBtn').onclick = () => {
    $('handbookSheet').classList.remove('two-col');
    $('handbookSheet').classList.add('one-col');
    $('layoutOneColBtn').classList.add('active');
    $('layoutTwoColBtn').classList.remove('active');
  };
  document.querySelectorAll('[data-fontsize]').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('[data-fontsize]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      $('handbookSheet').classList.remove('font-sm', 'font-md', 'font-lg');
      $('handbookSheet').classList.add(`font-${btn.dataset.fontsize}`);
    };
  });
  $('toggleExamples').onchange = (e) => $('handbookSheet').classList.toggle('hide-examples', !e.target.checked);
  $('toggleTimestamps').onchange = (e) => $('handbookSheet').classList.toggle('hide-timestamps', !e.target.checked);
  $('toggleToc').onchange = (e) => $('handbookShell').classList.toggle('no-toc', !e.target.checked);
  $('toggleEditMode').onchange = (e) => {
    state.editMode = e.target.checked;
    setHandbookEditMode($('handbookSheet'), state.editMode, state.currentHandbook);
    if (state.editMode) toast('Edit Mode ON — click any heading or bullet to edit before PDF export.');
  };

  // Video Player
  $('toggleVideoPlayerBtn').onclick = () => {
    if ($('videoPlayerDrawer').classList.contains('hidden')) seekVideo(0);
    else {
      $('videoPlayerDrawer').classList.add('hidden');
      $('youtubeIframe').src = '';
    }
  };
  $('closeVideoPlayerBtn').onclick = () => {
    $('videoPlayerDrawer').classList.add('hidden');
    $('youtubeIframe').src = '';
  };

  // Save & Exports
  $('saveHandbookBtn').onclick = () => {
    if (!state.currentHandbook) return;
    state.library = saveHandbookToLibrary(state.currentHandbook);
    updateLibraryCount();
    toast('Saved to library!', 'success');
  };
  $('downloadPdfBtn').onclick = triggerPdfPrint;
  $('exportMenuBtn').onclick = (e) => {
    e.stopPropagation();
    $('exportDropdown').classList.toggle('hidden');
  };
  document.addEventListener('click', () => $('exportDropdown').classList.add('hidden'));
  document.querySelectorAll('#exportDropdown [data-export]').forEach((btn) => {
    btn.onclick = () => handleExportAction(btn.dataset.export);
  });

  // Mind map toolbar
  $('mmZoomInBtn').onclick = () => state.mindmap?.zoom(1.18);
  $('mmZoomOutBtn').onclick = () => state.mindmap?.zoom(0.84);
  $('mmResetBtn').onclick = () => state.mindmap?.fitView();
  $('mmExpandAllBtn').onclick = () => state.mindmap?.expandAll();
  $('mmCollapseAllBtn').onclick = () => state.mindmap?.collapseAll();
  $('mmExportSvgBtn').onclick = () => state.mindmap?.exportSvg(`${slugify(state.currentHandbook?.title)}-mindmap.svg`);
  $('mmExportPngBtn').onclick = () => state.mindmap?.exportPng(`${slugify(state.currentHandbook?.title)}-mindmap.png`);

  // Flashcards / Quiz subnav
  document.querySelectorAll('.study-sub-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.study-sub-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const v = btn.dataset.studyView;
      $('flashcardsArea').classList.toggle('hidden', v !== 'flashcards');
      $('quizArea').classList.toggle('hidden', v !== 'quiz');
    };
  });

  // Assistant
  $('chatForm').addEventListener('submit', handleChatSubmit);
  $('clearChatBtn').onclick = () => {
    $('chatMessages').innerHTML = `<div class="chat-bubble bot">Chat cleared. Ask anything about this lecture!</div>`;
  };

  // Transcript tab
  $('transcriptSearchInput').addEventListener('input', (e) => {
    renderTranscriptList($('transcriptList'), state.currentHandbook?.transcript || [], e.target.value, { onSeek: seekVideo });
  });
  $('copyTranscriptBtn').onclick = () => {
    navigator.clipboard?.writeText(segmentsToPlainText(state.currentHandbook?.transcript || [])).then(
      () => toast('Transcript copied!', 'success'),
      () => toast('Copy blocked.', 'error')
    );
  };
  $('downloadTranscriptTxtBtn').onclick = () => {
    downloadFile(`${slugify(state.currentHandbook?.title)}-transcript.txt`, segmentsToPlainText(state.currentHandbook?.transcript || []));
  };
  $('downloadTranscriptSrtBtn').onclick = () => {
    downloadFile(`${slugify(state.currentHandbook?.title)}-captions.srt`, segmentsToSrt(state.currentHandbook?.transcript || []));
  };

  // Settings Modal handlers
  document.querySelectorAll('.prov-tab').forEach((tab) => {
    tab.onclick = () => switchProviderPane(tab.dataset.provider);
  });
  $('detectGeminiModelsBtn').onclick = async () => {
    try {
      const models = await fetchGeminiModels($('geminiKeyInput').value.trim());
      if (!models.length) throw new Error('No Gemini text models returned.');
      $('geminiModelsList').innerHTML = models.map((m) => `<option value="${escapeHtml(m)}"></option>`).join('');
      $('geminiModelInput').value = models.find((m) => /flash-lite|flash|hydrogen/i.test(m)) || models[0];
      showAlert('settingsAlert', `Found ${models.length} Gemini models! Selected: <strong>${escapeHtml($('geminiModelInput').value)}</strong>`, 'success');
    } catch (err) {
      showAlert('settingsAlert', escapeHtml(err.message));
    }
  };
  $('detectGroqModelsBtn').onclick = async () => {
    try {
      const models = await fetchGroqModels($('groqKeyInput').value.trim());
      if (!models.length) throw new Error('No Groq chat models returned.');
      $('groqModelsList').innerHTML = models.map((m) => `<option value="${escapeHtml(m)}"></option>`).join('');
      $('groqModelInput').value = models.find((m) => /gpt-oss-20b|qwen/i.test(m)) || models[0];
      showAlert('settingsAlert', `Found ${models.length} Groq models! Selected: <strong>${escapeHtml($('groqModelInput').value)}</strong>`, 'success');
    } catch (err) {
      showAlert('settingsAlert', escapeHtml(err.message));
    }
  };
  $('saveSettingsBtn').onclick = () => {
    state.settings = saveSettings({
      geminiKey: $('geminiKeyInput').value.trim(),
      geminiModel: $('geminiModelInput').value.trim() || 'gemini-3.1-flash-lite',
      groqKey: $('groqKeyInput').value.trim(),
      groqModel: $('groqModelInput').value.trim() || 'openai/gpt-oss-20b',
      openrouterKey: $('openrouterKeyInput').value.trim(),
      openrouterModel: $('openrouterModelInput').value.trim() || 'google/gemma-3-27b-it:free',
      customBaseUrl: $('customBaseUrlInput').value.trim() || 'http://localhost:11434/v1',
      customKey: $('customKeyInput').value.trim(),
      customModel: $('customModelInput').value.trim() || 'qwen2.5:7b',
    });
    // Auto-select the active tab's provider if user entered a key
    const activeProv = document.querySelector('.prov-tab.active')?.dataset.provider;
    if (activeProv === 'gemini' && state.settings.geminiKey) $('engineSelect').value = 'gemini';
    if (activeProv === 'groq' && state.settings.groqKey) $('engineSelect').value = 'groq';
    if (activeProv === 'openrouter' && state.settings.openrouterKey) $('engineSelect').value = 'openrouter';
    if (activeProv === 'custom' && state.settings.customBaseUrl) $('engineSelect').value = 'custom';
    state.settings = saveSettings({ preferredEngine: $('engineSelect').value });
    refreshEngineIndicators();
    $('settingsModal').classList.add('hidden');
    toast('AI Settings saved locally in browser!', 'success');
  };
  $('clearAllKeysBtn').onclick = () => {
    state.settings = clearApiKeys();
    $('geminiKeyInput').value = '';
    $('groqKeyInput').value = '';
    $('openrouterKeyInput').value = '';
    $('customKeyInput').value = '';
    $('engineSelect').value = 'local';
    refreshEngineIndicators();
    toast('All saved API keys cleared.');
  };

  // Library Modal search / backup / import
  $('librarySearchInput').addEventListener('input', (e) => renderLibraryModal(e.target.value));
  $('exportLibraryBtn').onclick = () => {
    downloadFile('notemap-library-backup.json', JSON.stringify(state.library, null, 2), 'application/json');
    toast('Library backup exported!', 'success');
  };
  $('importLibraryInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = importLibraryJson(String(reader.result || ''));
        state.library = res.library;
        updateLibraryCount();
        renderLibraryModal('');
        renderRecentLibrary();
        toast(`Imported ${res.count} handbook(s)!`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    reader.readAsText(file);
  });
}

/* ---------- Bootstrap ---------- */
applyTheme(state.theme);
updateLibraryCount();
renderRecentLibrary();
bindEvents();
initBackendProbe();
