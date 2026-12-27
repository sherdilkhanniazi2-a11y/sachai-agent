// SachAI Agent — Netlify Function entry point (fresh code, Dec 2026)
// POST /.netlify/functions/agent  { message: string }
// Returns { runId, method, trace, verdict }.
// Guards: JSON body only, message 1-2000 chars, simple per-IP rate limit
// (10 requests / 60s) to stop abuse. All secrets come from env vars —
// the repo contains no keys.

import { runAgent } from '../../src/agent/run.js';

const RATE_LIMIT = 10;
const WINDOW_MS = 60_000;
const hits = new Map(); // ip -> [timestamps]

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= RATE_LIMIT) return true;
  list.push(now);
  hits.set(ip, list);
  return false;
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify(body),
  };
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } };
  }
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed. Use POST with { message }.' });
  }

  const ip = event.headers['x-forwarded-for']?.split(',')[0]?.trim() || event.headers['client-ip'] || 'unknown';
  if (rateLimited(ip)) {
    return json(429, { error: 'Bohat zyada requests — 1 minute ruk kar dobara try karo.' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Body valid JSON hona chahiye: { "message": "..." }' });
  }

  const message = body.message;
  if (typeof message !== 'string' || message.trim().length === 0) {
    return json(400, { error: 'message khaali nahi ho sakta.' });
  }
  if (message.length > 2000) {
    return json(400, { error: 'message 2000 characters se zyada lamba hai.' });
  }

  try {
    const result = await runAgent(message, process.env);
    return json(200, result);
  } catch (err) {
    if (err.message === 'EMPTY_MESSAGE') return json(400, { error: 'message khaali nahi ho sakta.' });
    if (err.message === 'MESSAGE_TOO_LONG') return json(400, { error: 'message 2000 characters se zyada lamba hai.' });
    console.error('agent error', err);
    return json(500, { error: 'Agent chalate waqt error aaya — dobara try karo.' });
  }
}
