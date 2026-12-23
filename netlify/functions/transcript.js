/* ============================================================
   NoteMap — Netlify Function: Multi-Strategy YouTube Transcript
   Endpoint: /.netlify/functions/transcript?videoId=...&lang=en
   (Also reused by local server.js at /api/transcript)
   ============================================================ */

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const ANDROID_UA = 'com.google.android.youtube/20.10.38 (Linux; U; Android 14; en_US) gzip';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function jsonResponse(statusCode, payload) {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(payload) };
}

function extractVideoId(input) {
  const raw = String(input || '').trim();
  if (/^[0-9A-Za-z_-]{11}$/.test(raw)) return raw;
  const m = raw.match(/(?:v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([0-9A-Za-z_-]{11})/);
  return m ? m[1] : null;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function parseJson3Captions(json) {
  const events = Array.isArray(json?.events) ? json.events : [];
  const segments = [];
  for (const ev of events) {
    if (!ev.segs) continue;
    const text = ev.segs
      .map((s) => s.utf8 || '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    segments.push({ start: Math.max(0, (ev.tStartMs || 0) / 1000), text: decodeHtmlEntities(text) });
  }
  return segments;
}

function parseXmlCaptions(xml) {
  const segments = [];
  const textRe = /<text\s+[^>]*start="([^"]+)"[^>]*>([\s\S]*?)<\/text>/g;
  let m;
  while ((m = textRe.exec(xml)) !== null) {
    const start = parseFloat(m[1]) || 0;
    const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (text) segments.push({ start, text });
  }
  if (segments.length) return segments;

  const pRe = /<p\s+[^>]*t="(\d+)"[^>]*>([\s\S]*?)<\/p>/g;
  while ((m = pRe.exec(xml)) !== null) {
    const start = (parseInt(m[1], 10) || 0) / 1000;
    const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (text) segments.push({ start, text });
  }
  return segments;
}

function parseVttCaptions(vtt) {
  const blocks = String(vtt || '').replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/i, '').split(/\n{2,}/);
  const segments = [];
  for (const b of blocks) {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
    const ti = lines.findIndex((l) => l.includes('-->'));
    if (ti === -1) continue;
    const st = lines[ti].split('-->')[0].trim().split(/\s+/)[0].replace(',', '.');
    const parts = st.split(':').map(Number);
    const start = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
    const text = decodeHtmlEntities(lines.slice(ti + 1).join(' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (text && (!segments.length || segments[segments.length - 1].text !== text)) {
      segments.push({ start: Number.isNaN(start) ? 0 : start, text });
    }
  }
  return segments;
}

function parseAnyCaptionBody(body) {
  const trimmed = String(body || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('{')) {
    try {
      return parseJson3Captions(JSON.parse(trimmed));
    } catch {
      return [];
    }
  }
  if (trimmed.startsWith('WEBVTT') || trimmed.includes('-->')) {
    return parseVttCaptions(trimmed);
  }
  return parseXmlCaptions(trimmed);
}

function rankTracks(tracks, preferredLang = 'en') {
  if (!Array.isArray(tracks) || !tracks.length) return [];
  const pref = preferredLang.toLowerCase();
  const score = (t) => {
    const code = (t.languageCode || '').toLowerCase();
    const isManual = t.kind !== 'asr';
    if (isManual && code.startsWith(pref)) return 100;
    if (!isManual && code.startsWith(pref)) return 90;
    if (isManual && code.startsWith('en')) return 80;
    if (!isManual && code.startsWith('en')) return 70;
    if (isManual && code.startsWith('hi')) return 60;
    if (isManual) return 50;
    return 20;
  };
  return [...tracks].sort((a, b) => score(b) - score(a));
}

async function fetchOEmbed(videoId) {
  try {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const res = await fetch(url);
    if (!res.ok) return { title: '', author: '' };
    const data = await res.json();
    return { title: data.title || '', author: data.author_name || '' };
  } catch {
    return { title: '', author: '' };
  }
}

function withFmt(url, fmt) {
  if (!fmt) return url;
  return url.includes('fmt=') ? url.replace(/fmt=[^&]+/, `fmt=${fmt}`) : `${url}&fmt=${fmt}`;
}

async function downloadTrack(track, ua = ANDROID_UA, attempts = []) {
  const variants = [
    { label: 'raw', url: track.baseUrl, ua },
    { label: 'json3', url: withFmt(track.baseUrl, 'json3'), ua },
    { label: 'vtt', url: withFmt(track.baseUrl, 'vtt'), ua },
  ];

  for (const v of variants) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(v.url, {
        signal: controller.signal,
        headers: { 'User-Agent': v.ua, 'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8' },
      });
      clearTimeout(timer);
      const body = res.ok ? await res.text() : '';
      attempts.push({ lang: track.languageCode, kind: track.kind || 'manual', fmt: v.label, status: res.status, len: body.length });
      if (body.trim()) {
        const segs = parseAnyCaptionBody(body);
        if (segs.length) return segs;
      }
    } catch (err) {
      attempts.push({ lang: track.languageCode, fmt: v.label, err: err.message });
    }
  }
  return [];
}

async function fetchViaSupadata(videoId, preferredLang) {
  const key = process.env.SUPADATA_API_KEY;
  if (!key) return null;
  const url = `https://api.supadata.ai/v1/youtube/transcript?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&lang=${encodeURIComponent(preferredLang)}`;
  const res = await fetch(url, { headers: { 'x-api-key': key } });
  if (!res.ok) return null;
  const data = await res.json();
  if (!Array.isArray(data?.content)) return null;
  return {
    language: data.lang || preferredLang,
    segments: data.content.map((c) => ({ start: (c.offset || 0) / 1000, text: c.text || '' })).filter((s) => s.text),
    source: 'supadata-api',
  };
}

async function fetchViaInnerTube(videoId, apiKey, clientConfig, ua) {
  const endpoint = `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': ua },
    body: JSON.stringify({
      context: { client: clientConfig },
      videoId,
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  return Array.isArray(tracks) && tracks.length ? tracks : null;
}

export async function extractTranscriptCore(rawVideoId, preferredLang = 'en') {
  const videoId = extractVideoId(rawVideoId);
  if (!videoId) {
    return { statusCode: 400, payload: { error: 'Invalid YouTube URL or videoId.' } };
  }

  const meta = await fetchOEmbed(videoId);

  // Strategy 0: Optional managed free-tier proxy
  try {
    const supa = await fetchViaSupadata(videoId, preferredLang);
    if (supa && supa.segments.length) {
      return { statusCode: 200, payload: { videoId, ...meta, ...supa } };
    }
  } catch {
    // continue
  }

  // Fetch watch page HTML once
  let html = '';
  try {
    const pageRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
      headers: {
        'User-Agent': DESKTOP_UA,
        'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
      },
    });
    if (pageRes.ok) html = await pageRes.text();
  } catch {
    // ignore
  }

  const keyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
  const apiKey = keyMatch ? keyMatch[1] : null;
  const sources = [];

  if (apiKey) {
    sources.push({
      name: 'android',
      ua: ANDROID_UA,
      run: () => fetchViaInnerTube(videoId, apiKey, { clientName: 'ANDROID', clientVersion: '20.10.38', hl: preferredLang }, ANDROID_UA),
    });
    sources.push({
      name: 'tv',
      ua: DESKTOP_UA,
      run: () => fetchViaInnerTube(videoId, apiKey, { clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER', clientVersion: '2.0', hl: preferredLang }, DESKTOP_UA),
    });
  }

  const attempts = [];
  let foundAnyTracks = false;
  let availableLanguages = [];

  for (const s of sources) {
    let tracks = null;
    try {
      tracks = await s.run();
    } catch {
      continue;
    }
    if (!tracks || !tracks.length) continue;
    foundAnyTracks = true;
    availableLanguages = tracks.map((t) => ({ code: t.languageCode, kind: t.kind || 'manual' }));
    // Try top 2 ranked tracks (fast failover to Direct Video AI if cloud IP returns empty)
    for (const track of rankTracks(tracks, preferredLang).slice(0, 2)) {
      const segs = await downloadTrack(track, s.ua, attempts);
      if (segs.length) {
        return {
          statusCode: 200,
          payload: {
            videoId,
            ...meta,
            language: track.languageCode || preferredLang,
            availableLanguages,
            segments: segs,
            source: `innertube-${s.name}`,
          },
        };
      }
    }
  }

  // Fallback: Watch page embedded captionTracks
  if (html) {
    const tracksMatch = html.match(/"captionTracks":(\[.*?\])(?:,"audioTracks"|,"translationLanguages"|})/);
    if (tracksMatch) {
      try {
        const tracks = JSON.parse(tracksMatch[1]);
        if (tracks.length) {
          foundAnyTracks = true;
          for (const track of rankTracks(tracks, preferredLang).slice(0, 2)) {
            const segs = await downloadTrack(track, DESKTOP_UA, attempts);
            if (segs.length) {
              return {
                statusCode: 200,
                payload: { videoId, ...meta, language: track.languageCode || preferredLang, segments: segs, source: 'watch-html' },
              };
            }
          }
        }
      } catch {
        // ignore
      }
    }
  }

  const blocked = /Sign in to confirm|not a bot|captcha/i.test(html);
  return {
    statusCode: blocked ? 429 : foundAnyTracks ? 502 : 404,
    payload: {
      error: foundAnyTracks
        ? 'YouTube returned empty caption bodies to this cloud server IP. Using Direct Gemini Video mode automatically (or paste transcript).'
        : blocked
          ? 'YouTube temporarily blocked this cloud IP. Using Direct Gemini Video mode automatically (or paste transcript).'
          : 'No captions found for this video. Using Direct Gemini Video mode if enabled.',
      videoId,
      ...meta,
      directVideoRecommended: true,
      attempts: attempts.slice(0, 8),
    },
  };
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  if (event.httpMethod !== 'GET') return jsonResponse(405, { error: 'Method Not Allowed' });

  const params = event.queryStringParameters || {};
  const videoInput = params.videoId || params.url || '';
  const lang = params.lang || 'en';
  try {
    const result = await extractTranscriptCore(videoInput, lang);
    return jsonResponse(result.statusCode, result.payload);
  } catch (err) {
    return jsonResponse(500, { error: `Transcript extractor error: ${err.message}` });
  }
}
