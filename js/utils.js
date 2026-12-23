/* ============================================================
   NoteMap — Core Utilities & Multi-Format Transcript Parsers
   ============================================================ */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Safe inline formatting: **bold**, `code`, *italic* */
export function formatInline(str) {
  let out = escapeHtml(str);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>');
  return out;
}

export function extractYouTubeId(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  if (/^[0-9A-Za-z_-]{11}$/.test(raw)) return raw;

  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return /^[0-9A-Za-z_-]{11}$/.test(id || '') ? id : null;
    }
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[0-9A-Za-z_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => ['embed', 'shorts', 'live', 'v'].includes(p));
      if (markerIdx !== -1 && /^[0-9A-Za-z_-]{11}$/.test(parts[markerIdx + 1] || '')) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    // Fallback regex
  }

  const m = raw.match(/(?:v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([0-9A-Za-z_-]{11})/);
  return m ? m[1] : null;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseTimeToSeconds(ts) {
  if (typeof ts === 'number' && !Number.isNaN(ts)) return Math.max(0, ts);
  const cleaned = String(ts || '').trim().replace(',', '.');
  if (!cleaned) return 0;
  const parts = cleaned.split(':').map((p) => parseFloat(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export function slugify(text) {
  return String(text || 'notemap-handbook')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60) || 'notemap-handbook';
}

export function uid(prefix = 'nm') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function debounce(fn, delay = 350) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
}

export function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 150);
}

/**
 * Parse raw pasted text, SRT, VTT, JSON captions, or YouTube copy-pasted
 * transcript ("0:05\nHello everyone...") into normalized [{ start, text }].
 */
export function parseTranscriptInput(rawInput) {
  const text = String(rawInput || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  // 1. JSON array format
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : parsed.segments || parsed.events || [];
      if (Array.isArray(arr) && arr.length > 0 && (arr[0].text || arr[0].segs)) {
        return arr
          .map((item) => {
            if (item.segs) {
              return {
                start: (item.tStartMs || 0) / 1000,
                text: item.segs.map((s) => s.utf8 || '').join('').replace(/\s+/g, ' ').trim(),
              };
            }
            return {
              start: Number(item.start ?? item.offset ?? 0),
              text: String(item.text || '').replace(/\s+/g, ' ').trim(),
            };
          })
          .filter((s) => s.text);
      }
    } catch {
      // Continue to text parsers
    }
  }

  // 2. SRT or WebVTT format
  if (/^\s*WEBVTT/i.test(text) || /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(text) || /\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}[,.]\d{3}/.test(text)) {
    const blocks = text.replace(/^WEBVTT[^\n]*\n+/i, '').split(/\n{2,}/);
    const segments = [];
    for (const block of blocks) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      const timeIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeIdx === -1) continue;
      const startStr = lines[timeIdx].split('-->')[0].trim().split(/\s+/)[0];
      const body = lines
        .slice(timeIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (body && (!segments.length || segments[segments.length - 1].text !== body)) {
        segments.push({ start: parseTimeToSeconds(startStr), text: body });
      }
    }
    if (segments.length) return segments;
  }

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  // 3. YouTube UI copy-paste format: alternating timestamp line + text line
  const tsOnlyRe = /^\(?(\d{1,2}:)?\d{1,2}:\d{2}\)?$/;
  let tsLineCount = 0;
  for (const l of lines.slice(0, 40)) {
    if (tsOnlyRe.test(l)) tsLineCount++;
  }
  if (tsLineCount >= 2) {
    const segments = [];
    let currentTime = 0;
    let buffer = [];
    const flush = () => {
      const joined = buffer.join(' ').replace(/\s+/g, ' ').trim();
      if (joined) segments.push({ start: currentTime, text: joined });
      buffer = [];
    };
    for (const l of lines) {
      if (tsOnlyRe.test(l)) {
        flush();
        currentTime = parseTimeToSeconds(l.replace(/[()]/g, ''));
      } else {
        buffer.push(l);
      }
    }
    flush();
    if (segments.length) return segments;
  }

  // 4. Inline timestamp prefix: "02:15 This is the next topic..." or "[02:15] ..."
  const inlineTsRe = /^[\[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*[-–:]?\s*(.+)$/;
  const inlineMatches = lines.filter((l) => inlineTsRe.test(l)).length;
  if (inlineMatches >= 2) {
    const segments = [];
    for (const l of lines) {
      const m = l.match(inlineTsRe);
      if (m) {
        segments.push({ start: parseTimeToSeconds(m[1]), text: m[2].trim() });
      } else if (segments.length) {
        segments[segments.length - 1].text += ` ${l}`;
      } else {
        segments.push({ start: 0, text: l });
      }
    }
    return segments;
  }

  // 5. Plain text — split into readable sentence chunks with estimated timestamps (~145 WPM)
  const fullText = lines.join(' ').replace(/\s+/g, ' ').trim();
  const sentences = fullText.match(/[^.!?।]+[.!?।]+|[^.!?।]+$/g) || [fullText];
  const segments = [];
  let cursorSec = 0;
  let bucket = [];
  let bucketWords = 0;

  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    const wc = countWords(trimmed);
    bucket.push(trimmed);
    bucketWords += wc;
    if (bucketWords >= 32) {
      segments.push({ start: Math.round(cursorSec), text: bucket.join(' ') });
      cursorSec += (bucketWords / 145) * 60;
      bucket = [];
      bucketWords = 0;
    }
  }
  if (bucket.length) {
    segments.push({ start: Math.round(cursorSec), text: bucket.join(' ') });
  }
  return segments;
}

export function segmentsToPlainText(segments) {
  return (segments || [])
    .map((s) => `[${formatTime(s.start)}] ${s.text}`)
    .join('\n');
}

function toSrtTime(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function segmentsToSrt(segments) {
  return (segments || [])
    .map((seg, i) => {
      const next = segments[i + 1];
      const end = next ? Math.max(seg.start + 1.5, next.start) : seg.start + 4;
      return `${i + 1}\n${toSrtTime(seg.start)} --> ${toSrtTime(end)}\n${seg.text}`;
    })
    .join('\n\n');
}

export function parseSrtSafe(text) {
  return parseTranscriptInput(text);
}
