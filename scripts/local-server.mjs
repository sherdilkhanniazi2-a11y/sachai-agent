// SachAI Agent — tiny local dev server (fresh code, Dec 2026)
// Serves public/ and maps POST /api/agent to the same runAgent() the
// Netlify Function uses, so the full app can be tested without the
// Netlify CLI. Usage: node scripts/local-server.mjs  (then open
// http://localhost:8888). Optional env: TAVILY_API_KEY, GEMINI_API_KEY.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAgent } from '../src/agent/run.js';

const ROOT = join(fileURLToPath(new URL('..', import.meta.url)), 'public');
const PORT = process.env.PORT || 8888;

const MIME = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/api/agent') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw || '{}');
      const result = await runAgent(body.message, process.env);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
      return;
    }

    const path = normalize(join(ROOT, req.url === '/' ? 'index.html' : req.url.split('?')[0]));
    if (!path.startsWith(ROOT)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    const data = await readFile(path);
    res.writeHead(200, { 'Content-Type': MIME[extname(path)] || 'application/octet-stream' });
    res.end(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    if (err.message === 'EMPTY_MESSAGE' || err.message === 'MESSAGE_TOO_LONG') {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
      return;
    }
    console.error(err);
    res.writeHead(500);
    res.end('Server error');
  }
});

server.listen(PORT, () => {
  console.log(`SachAI Agent dev server: http://localhost:${PORT}`);
  console.log(`Tavily: ${process.env.TAVILY_API_KEY ? 'key set (live search)' : 'not set (offline KB)'} · Gemini: ${process.env.GEMINI_API_KEY ? 'key set' : 'not set (rule summary)'}`);
});
