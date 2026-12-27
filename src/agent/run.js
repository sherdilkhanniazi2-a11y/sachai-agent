// SachAI Agent — orchestrator (fresh code, Dec 2026)
// Runs the five tools in order and records a visible trace for every step:
//   1. Parse    — structure the message
//   2. Search   — web-search tool for the claimed entity
//   3. URLCheck — inspect every link found
//   4. Score    — heuristic scoring tool
//   5. Verdict  — assemble verdict + evidence
// Steps 2 and 3 run in parallel (they do not depend on each other).
// Every step is timed and failure-tolerant: a tool that fails reports
// "skipped" with a reason instead of killing the run.

import { parseMessage } from './parse.js';
import { webSearch } from './search.js';
import { checkUrls } from './urlcheck.js';
import { scoreMessage } from './score.js';
import { buildVerdict } from './verdict.js';
import { summarizeWithGemini } from '../llm.js';

function timedStep(name, label) {
  const started = Date.now();
  return {
    tool: name,
    label,
    status: 'running',
    startedAt: new Date(started).toISOString(),
    finish: (status, detail, extra = {}) => ({
      tool: name,
      label,
      status,
      durationMs: Date.now() - started,
      detail,
      ...extra,
    }),
  };
}

export async function runAgent(message, env = process.env) {
  const runId = `run_${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  const trace = [];

  if (typeof message !== 'string' || message.trim().length === 0) {
    throw new Error('EMPTY_MESSAGE');
  }
  if (message.length > 2000) {
    throw new Error('MESSAGE_TOO_LONG');
  }
  const text = message.trim();

  // Step 1 — Parse
  const s1 = timedStep('parse', 'Message parhna aur samajhna');
  let parsed;
  try {
    parsed = parseMessage(text);
    trace.push(
      s1.finish('done', `Entity: ${parsed.entity || 'koi khaas idara nahi'} · Language: ${parsed.language} · ${parsed.urls.length} link, ${parsed.asks.length} maang`, {
        data: { entity: parsed.entity, language: parsed.language, urls: parsed.urls, asks: parsed.asks.map((a) => a.label) },
      }),
    );
  } catch (err) {
    trace.push(s1.finish('failed', `Parse nahi ho saka: ${err.message}`));
    throw err;
  }

  // Steps 2 + 3 — Search and URL check in parallel
  const s2 = timedStep('web-search', 'Web par claimed idara check karna');
  const s3 = timedStep('url-check', 'Links ki jaanch karna');
  const [searchResult, urlChecks] = await Promise.all([
    webSearch(parsed, env).catch((err) => ({ mode: 'failed', sources: [], scamReports: 0, officialMentions: 0, note: `Search fail: ${err.message}` })),
    checkUrls(parsed, env).catch(() => []),
  ]);
  trace.push(
    s2.finish(
      searchResult.mode === 'failed' ? 'failed' : 'done',
      searchResult.mode === 'live'
        ? `${searchResult.sources.length} web sources mile (${searchResult.scamReports} scam reports)`
        : searchResult.note,
      { data: { mode: searchResult.mode, sources: searchResult.sources } },
    ),
  );
  trace.push(
    s3.finish(
      'done',
      urlChecks.length === 0
        ? 'Message mein koi link nahi — URL check skip'
        : urlChecks.map((u) => `${u.host || 'bad-url'}: ${u.official ? 'official' : u.shortener ? 'short link' : u.claimsOfficial ? 'fake official?' : 'unknown'}`).join(' · '),
      { data: { urls: urlChecks } },
    ),
  );

  // Step 4 — Score
  const s4 = timedStep('heuristic-score', 'Scam patterns se score lagana');
  const scoring = scoreMessage(parsed, urlChecks, searchResult);
  trace.push(
    s4.finish('done', `Score ${scoring.score}/100 · ${scoring.evidence.length} evidence points`, {
      data: { score: scoring.score, evidence: scoring.evidence },
    }),
  );

  // Step 5 — Verdict (optional Gemini summary, graceful fallback)
  const s5 = timedStep('verdict', 'Final faisla aur saboot jama karna');
  let aiSummary = null;
  if (env.GEMINI_API_KEY) {
    aiSummary = await summarizeWithGemini(text, scoring, env.GEMINI_API_KEY).catch(() => null);
  }
  const verdict = buildVerdict({ parsed, urlChecks, searchResult, scoring, aiSummary });
  trace.push(
    s5.finish('done', `Verdict: ${verdict.verdict} (${verdict.score}/100)${aiSummary ? ' · AI summary shamil' : ''}`, {
      data: { verdict: verdict.verdict, score: verdict.score },
    }),
  );

  return {
    runId,
    method: searchResult.mode === 'live' ? 'Agent + live web search' : 'Agent + offline knowledge base',
    trace,
    verdict,
  };
}
