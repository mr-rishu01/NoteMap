/* ============================================================
   NoteMap — Netlify Function: Optional Server-Side AI Proxy
   Reads owner's GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY
   from Netlify Environment Variables so visitors need no key!
   ============================================================ */

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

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
    transcriptApiConfigured: Boolean(process.env.SUPADATA_API_KEY),
  };
}

export async function generateWithServerEnv({ prompt, jsonMode = true }) {
  if (!prompt || typeof prompt !== 'string') {
    throw new Error('Missing prompt.');
  }

  // 1. Prefer Google Gemini free tier if configured
  if (process.env.GEMINI_API_KEY) {
    const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').replace(/^models\//, '');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.25,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `Gemini proxy error (${res.status}).`);
    return {
      provider: 'gemini',
      model,
      text: data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '',
    };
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
        temperature: 0.25,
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
        temperature: 0.25,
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
