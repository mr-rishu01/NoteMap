/* ============================================================
   NoteMap — Zero-Dependency Local Node Server
   Run with: node server.js (requires Node.js 18+)
   Best reliability for YouTube transcript extraction because
   requests run from your own residential IP!
   ============================================================ */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractTranscriptCore } from './netlify/functions/transcript.js';
import { getServerConfig, generateWithServerEnv } from './netlify/functions/generate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) reject(new Error('Request too large'));
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    return sendJson(res, 204, {});
  }

  // API: Backend capability probe
  if (pathname === '/api/config' && req.method === 'GET') {
    return sendJson(res, 200, getServerConfig());
  }

  // API: Multi-strategy YouTube Transcript Extractor
  if (pathname === '/api/transcript' && req.method === 'GET') {
    const videoInput = url.searchParams.get('videoId') || url.searchParams.get('url') || '';
    const lang = url.searchParams.get('lang') || 'en';
    try {
      const result = await extractTranscriptCore(videoInput, lang);
      return sendJson(res, result.statusCode, result.payload);
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  // API: Optional Server-Side AI Proxy
  if (pathname === '/api/generate' && req.method === 'POST') {
    try {
      const body = JSON.parse((await readBody(req)) || '{}');
      const result = await generateWithServerEnv(body);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, err.statusCode || 500, { error: err.message });
    }
  }

  // Static files
  const safePath = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(__dirname, safePath);
  if (!fullPath.startsWith(__dirname) || pathname.startsWith('/netlify/')) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      // SPA fallback to index.html
      if (path.extname(fullPath) === '') {
        return fs.readFile(path.join(__dirname, 'index.html'), (e2, html) => {
          if (e2) { res.writeHead(404); return res.end('Not Found'); }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(html);
        });
      }
      res.writeHead(404);
      return res.end('Not Found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`\n  NoteMap is live at http://localhost:${PORT}\n`);
  console.log(`  - Auto YouTube captions: ACTIVE (/api/transcript)`);
  const cfg = getServerConfig();
  console.log(`  - Server AI env keys:    ${cfg.providers.length ? cfg.providers.join(', ') : 'none (using browser key or Smart Local Mode)'}\n`);
});
