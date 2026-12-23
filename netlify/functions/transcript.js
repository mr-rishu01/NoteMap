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
  // Matches <text start="1.23" dur="3.4">...</text> AND <p t="1230" d="3400">...</p>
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

function pickBestTrack(tracks, preferredLang = 'en') {
  if (!Array.isArray(tracks) || !tracks.length) return null;
  const pref = preferredLang.toLowerCase();
  // Priority: manual preferred -> manual en -> manual hi -> any manual -> ASR preferred -> ASR en -> first
  return (
    tracks.find((t) => t.kind !== 'asr' && (t.languageCode || '').toLowerCase().startsWith(pref)) ||
    tracks.find((t) => t.kind !== 'asr' && (t.languageCode || '').toLowerCase().startsWith('en')) ||
    tracks.find((t) => t.kind !== 'asr' && (t.languageCode || '').toLowerCase().startsWith('hi')) ||
    tracks.find((t) => t.kind !== 'asr') ||
    tracks.find((t) => (t.languageCode || '').toLowerCase().startsWith(pref)) ||
    tracks.find((t) => (t.languageCode || '').toLowerCase().startsWith('en')) ||
    tracks[0]
  );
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

async function downloadTrack(track) {
  const baseUrl = track.baseUrl;
  // Prefer json3 for crisp segmentation
  const jsonUrl = baseUrl.includes('fmt=')
    ? baseUrl.replace(/fmt=[^&]+/, 'fmt=json3')
    : `${baseUrl}&fmt=json3`;

  const res = await fetch(jsonUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
  });
  if (res.ok) {
    const body = await res.text();
    if (body.trim().startsWith('{')) {
      try {
        const segs = parseJson3Captions(JSON.parse(body));
        if (segs.length) return segs;
      } catch {
        // fall through to XML
      }
    }
    const xmlSegs = parseXmlCaptions(body);
    if (xmlSegs.length) return xmlSegs;
  }

  // Fallback raw baseUrl
  const rawRes = await fetch(baseUrl);
  if (rawRes.ok) {
    const raw = await rawRes.text();
    if (raw.trim().startsWith('{')) return parseJson3Captions(JSON.parse(raw));
    return parseXmlCaptions(raw);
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

async function fetchViaInnerTube(videoId, apiKey, clientConfig) {
  const endpoint = `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },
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

  // Strategy 0: Optional managed free-tier proxy (if owner configured SUPADATA_API_KEY)
  try {
    const supa = await fetchViaSupadata(videoId, preferredLang);
    if (supa && supa.segments.length) {
      return { statusCode: 200, payload: { videoId, ...meta, ...supa } };
    }
  } catch {
    // continue to direct InnerTube strategies
  }

  // Fetch watch page HTML once to read INNERTUBE_API_KEY + fallback captionTracks
  let html = '';
  try {
    const pageRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
      },
    });
    if (pageRes.ok) html = await pageRes.text();
  } catch {
    // ignore
  }

  const keyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
  const apiKey = keyMatch ? keyMatch[1] : null;
  let tracks = null;

  // Strategy 1: InnerTube ANDROID client (most reliable against web player restrictions)
  if (apiKey) {
    try {
      tracks = await fetchViaInnerTube(videoId, apiKey, {
        clientName: 'ANDROID',
        clientVersion: '20.10.38',
        hl: preferredLang,
      });
    } catch {
      // continue
    }
  }

  // Strategy 2: InnerTube TVHTML5_SIMPLY_EMBEDDED_PLAYER fallback
  if (!tracks && apiKey) {
    try {
      tracks = await fetchViaInnerTube(videoId, apiKey, {
        clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
        clientVersion: '2.0',
        hl: preferredLang,
      });
    } catch {
      // continue
    }
  }

  // Strategy 3: Embedded captionTracks JSON from watch page HTML
  if (!tracks && html) {
    const tracksMatch = html.match(/"captionTracks":(\[.*?\])(?:,"audioTracks"|,"translationLanguages"|})/);
    if (tracksMatch) {
      try {
        tracks = JSON.parse(tracksMatch[1]);
      } catch {
        // ignore parse failure
      }
    }
  }

  if (!tracks || !tracks.length) {
    const blocked = /Sign in to confirm|not a bot|captcha/i.test(html);
    return {
      statusCode: blocked ? 429 : 404,
      payload: {
        error: blocked
          ? 'YouTube temporarily blocked this cloud server IP. Paste the transcript directly or run NoteMap locally via "node server.js" (your home IP works reliably).'
          : 'No captions/transcript found for this video (captions may be disabled by the creator).',
        videoId,
        ...meta,
      },
    };
  }

  const chosen = pickBestTrack(tracks, preferredLang);
  const segments = await downloadTrack(chosen);
  if (!segments.length) {
    return {
      statusCode: 502,
      payload: {
        error: 'Found caption track metadata, but YouTube returned an empty subtitle body. Try pasting the transcript manually.',
        videoId,
        ...meta,
      },
    };
  }

  return {
    statusCode: 200,
    payload: {
      videoId,
      ...meta,
      language: chosen.languageCode || preferredLang,
      availableLanguages: tracks.map((t) => ({ code: t.languageCode, kind: t.kind || 'manual' })),
      segments,
      source: 'innertube-direct',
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
