/* ============================================================
   NoteMap — Backend Probe, Metadata & Transcript Extractor
   Works on Local Node Server, Netlify Functions & Static Drop
   ============================================================ */

import { extractYouTubeId } from './utils.js';

/**
 * Probes whether serverless/local backend endpoints are available.
 * Static hosts (Netlify Drop / GitHub Pages) gracefully return static mode.
 */
export async function probeBackend() {
  const isLocalHost = /^(localhost|127\.0\.0\.1|\[\:\:1\])$/.test(window.location.hostname);
  const candidates = isLocalHost
    ? ['/api/config', '/.netlify/functions/generate?status=1']
    : ['/.netlify/functions/generate?status=1', '/api/config'];
  for (const url of candidates) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1800);
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(timer);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        return {
          mode: isLocalHost && url.startsWith('/api/') ? 'local-server' : 'netlify-functions',
          transcriptAvailable: true,
          serverAiProviders: Array.isArray(data.providers) ? data.providers : [],
          transcriptApiConfigured: Boolean(data.transcriptApiConfigured),
        };
      }
    } catch {
      // Try next endpoint
    }
  }
  return {
    mode: 'static',
    transcriptAvailable: false,
    serverAiProviders: [],
    transcriptApiConfigured: false,
  };
}

export function getThumbnailUrl(videoId) {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

/** Fetches YouTube title & channel via public CORS-friendly oEmbed proxy */
export async function fetchVideoMetadata(videoUrlOrId) {
  const videoId = extractYouTubeId(videoUrlOrId);
  if (!videoId) throw new Error('Invalid YouTube URL or Video ID.');
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  // 1. Try noembed.com (CORS-friendly, zero key, works on pure static hosting)
  try {
    const res = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(canonicalUrl)}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.title) {
        return {
          videoId,
          videoUrl: canonicalUrl,
          title: data.title,
          author: data.author_name || 'YouTube Channel',
          thumbnail: data.thumbnail_url || getThumbnailUrl(videoId),
        };
      }
    }
  } catch {
    // Fallback below
  }

  // 2. Fallback minimal metadata
  return {
    videoId,
    videoUrl: canonicalUrl,
    title: `YouTube Lecture (${videoId})`,
    author: 'YouTube',
    thumbnail: getThumbnailUrl(videoId),
  };
}

/** Calls /api/transcript (local server) or /.netlify/functions/transcript */
export async function fetchTranscriptFromBackend(videoUrlOrId, lang = 'en', backendMode = 'netlify-functions') {
  const videoId = extractYouTubeId(videoUrlOrId);
  if (!videoId) throw new Error('Please enter a valid YouTube video URL.');

  const endpoints =
    backendMode === 'local-server'
      ? [`/api/transcript?videoId=${encodeURIComponent(videoId)}&lang=${encodeURIComponent(lang)}`]
      : [
          `/.netlify/functions/transcript?videoId=${encodeURIComponent(videoId)}&lang=${encodeURIComponent(lang)}`,
          `/api/transcript?videoId=${encodeURIComponent(videoId)}&lang=${encodeURIComponent(lang)}`,
        ];

  let lastError = null;
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        lastError = new Error('No serverless transcript backend detected on this static host.');
        continue;
      }
      const data = await res.json();
      if (!res.ok) {
        lastError = new Error(data.error || `Transcript fetch failed (HTTP ${res.status}).`);
        continue;
      }
      if (!Array.isArray(data.segments) || data.segments.length === 0) {
        lastError = new Error('No captions/transcript found for this video.');
        continue;
      }
      return data;
    } catch (err) {
      lastError = err;
    }
  }

  throw (
    lastError ||
    new Error('Could not auto-fetch captions. Please paste the YouTube transcript or upload an .srt/.vtt/.txt file.')
  );
}
