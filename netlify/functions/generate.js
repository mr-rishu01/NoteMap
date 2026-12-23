/* ============================================================
   NoteMap — Netlify Function: Optional Server-Side AI Proxy
   Reads owner's GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY
   from Netlify Environment Variables so visitors need no key!
   Includes fast-first automatic Gemini model fallback.
   ============================================================ */

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const GEMINI_FALLBACK_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-4-helium',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.7-flash',
];

function jsonResponse(statusCode, payload) {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(payload) };
}

export function getServerConfig() {
  const providers = [];
  if (process.env.GEMINI_API_KEY) providers.push('gemini');
  if (process.env.GROQ_API_KEY) providers.push('groq');
  if (process.env.OPENROUTER_API_KEY) providers.push('openrouter');
  return {
    ok: true,
    providers,
    defaultGeminiModel: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
    transcriptApiConfigured: Boolean(process.env.SUPADATA_API_KEY),
  };
}

async function callGeminiWithFallback(prompt, jsonMode, youtubeUrl = '') {
  const apiKey = process.env.GEMINI_API_KEY;
  const preferred = (process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite').replace(/^models\//, '');
  const chain = Array.from(new Set([preferred, ...GEMINI_FALLBACK_MODELS]));

  const parts = [];
  if (youtubeUrl && /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(youtubeUrl)) {
    parts.push({ fileData: { mimeType: 'video/mp4', fileUri: youtubeUrl } });
  }
  parts.push({ text: prompt });

  let lastError = 'Gemini request failed.';
  for (const model of chain) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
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
      clearTimeout(timer);

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
        if (text) return { provider: 'gemini', model, text };
        lastError = `Gemini (${model}) returned an empty response.`;
        continue;
      }

      const errData = await res.json().catch(() => ({}));
      lastError = errData?.error?.message || `Gemini (${model}) HTTP ${res.status}`;
      // Retry next model only on model-availability / transient overload errors
      if (![404, 429, 500, 502, 503, 504].includes(res.status)) {
        break;
      }
    } catch (err) {
      clearTimeout(timer);
      lastError = err?.name === 'AbortError' ? `Gemini (${model}) timed out` : err.message;
    }
  }
  throw new Error(lastError);
}

export async function generateWithServerEnv({ prompt, jsonMode = true, youtubeUrl = '' }) {
  if (!prompt || typeof prompt !== 'string') {
    const err = new Error('Missing prompt.');
    err.statusCode = 400;
    throw err;
  }

  // 1. Prefer Google Gemini if configured (uses fast-first fallback chain + direct YouTube URL support!)
  if (process.env.GEMINI_API_KEY) {
    return callGeminiWithFallback(prompt, jsonMode, youtubeUrl);
  }

  // 2. Fallback to Groq if configured
  if (process.env.GROQ_API_KEY) {
    const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `Groq proxy error (${res.status}).`);
    return {
      provider: 'groq',
      model,
      text: data?.choices?.[0]?.message?.content || '',
    };
  }

  // 3. Fallback to OpenRouter if configured
  if (process.env.OPENROUTER_API_KEY) {
    const model = process.env.OPENROUTER_MODEL || 'google/gemma-3-27b-it:free';
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'X-Title': 'NoteMap Server Proxy',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `OpenRouter proxy error (${res.status}).`);
    return {
      provider: 'openrouter',
      model,
      text: data?.choices?.[0]?.message?.content || '',
    };
  }

  const err = new Error('No server AI key configured. Set GEMINI_API_KEY or GROQ_API_KEY in Netlify Environment Variables, or switch AI Engine to Smart Local Mode / your own free key.');
  err.statusCode = 400;
  throw err;
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  if (event.httpMethod === 'GET') {
    return jsonResponse(200, getServerConfig());
  }
  if (event.httpMethod !== 'POST') return jsonResponse(405, { error: 'Method Not Allowed' });

  try {
    const body = JSON.parse(event.body || '{}');
    const result = await generateWithServerEnv(body);
    return jsonResponse(200, result);
  } catch (err) {
    return jsonResponse(err.statusCode || 500, { error: err.message });
  }
}
