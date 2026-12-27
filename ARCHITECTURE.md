# SachAI Agent — Architecture & Setup Summary

*For the Zyrelyx Global AI Hackathon 2026 submission. Written 6 Dec 2026.*

## 1. What the system is

SachAI Agent is a **single-purpose autonomous agent**: given one suspicious
message (SMS / WhatsApp text, up to 2000 chars), it decides whether the
message is a scam, and proves its work. It is a web app: a static Roman Urdu
frontend plus one serverless function that runs the agent. No database, no
user accounts, no stored data — every run is stateless.

**Live deployment:** Netlify (static `public/` + serverless function).
**Repo:** public GitHub, MIT licence.

## 2. System design

```
User pastes message
        │
        ▼
┌────────────────────────────┐
│  Frontend (public/app.js)  │  renders trace live, verdict card,
│  Roman Urdu UI             │  evidence, sources, WhatsApp share
└────────────┬───────────────┘
             │ POST /api/agent { message }
             ▼
┌────────────────────────────┐
│  Netlify Function          │  validation (JSON, length) +
│  netlify/functions/agent.js│  per-IP rate limit (10 / 60s)
└────────────┬───────────────┘
             ▼
┌────────────────────────────┐
│  Orchestrator              │  src/agent/run.js
│  runAgent(message, env)    │  builds the trace, times every step
└────────────┬───────────────┘
             │
   ┌─────────┼─────────┐
   ▼         ▼         ▼
 Step 1   Steps 2+3   Step 4      Step 5
 Parse    (parallel)  Score       Verdict
```

### The five tools

| # | Tool | File | Input → Output |
|---|------|------|----------------|
| 1 | Parse | `src/agent/parse.js` | raw text → `{ urls, phones, entity, asks, language, isAdvisory }` |
| 2 | Web search | `src/agent/search.js` | entity → `{ mode: live \| offline-kb, sources, scamReports, officialMentions }` |
| 3 | URL check | `src/agent/urlcheck.js` | parsed URLs → per-URL `{ host, official, shortener, claimsOfficial, reachable }` |
| 4 | Heuristic score | `src/agent/score.js` | parse + URL + search → `{ score 0–100, verdict, confidence, evidence[] }` |
| 5 | Verdict | `src/agent/verdict.js` | all tool outputs → `{ verdict, summary, evidence, sources, advice, disclaimer }` |

**Step 2 and 3 run in parallel** (`Promise.all`) because neither depends on
the other; steps 1, 4, 5 are sequential by dependency.

### Models / external APIs

- **Tavily** (optional): live web search for the claimed entity. If the key
  is absent or the call fails/times out (6s), the tool falls back to the
  built-in knowledge base and labels the mode `offline-kb`. The agent never
  claims a live search it did not do.
- **Gemini `gemini-3.5-flash-lite`** (optional): a 1–2 sentence plain-language
  summary in step 5 only. The verdict never depends on the LLM: missing key,
  failure, or unparseable reply → rule-based summary. 8s timeout.
- **No other models.** The scoring is deterministic heuristics, which is what
  makes every verdict explainable.

### State / memory

None. Each run is independent and stateless; the only "memory" is the
built-in knowledge base (`src/knowledge.js`): official `.gov.pk` domains,
URL shorteners, entity aliases, and five published facts (e.g. "8171 is
BISP's only official SMS number", "banks never ask for OTP").

## 3. Key engineering decisions

1. **Explainability over black boxes.** Scoring starts neutral (50) and moves
   only on named evidence, each with a Roman Urdu string and a weight. The UI
   shows every +/- point.
2. **The advisory trap.** A public warning *about* scams (e.g. an SBP
   advisory mentioning "OTP") must not be scored as a scam. The parser
   detects warning + negation framing ("kabhi nahi maangta", "share mat
   karo") with no ask and no link, marks it advisory, clears ask matches,
   and the scorer skips ask-based penalties for advisories. Pinned by tests.
3. **Failure-tolerant tools.** Every tool catches its own errors and reports
   `failed`/`skipped` with a reason; a dead search API or an unreachable URL
   never kills the run. The trace shows this honestly.
4. **No silent network hangs.** The URL reachability probe is opt-in
   (`SACHAI_PROBE_URLS=1`, on Netlify only): in sandboxed environments a
   live fetch can hang on DNS for minutes, so by default reachability is
   `unknown` and the verdict says so. Domain/shortener/lookalike analysis
   always runs.
5. **Guardrails.** Input validation (1–2000 chars), per-IP rate limit,
   no secrets in the repo (`.env.example` only), no user data stored.

## 4. Error / edge-case handling

| Case | Behaviour |
|------|-----------|
| Empty / overlong message | HTTP 400 with a Roman Urdu error; agent never runs |
| No URL in message | URL-check step reports "skip", scoring proceeds |
| Tavily key missing / API down / timeout | Offline knowledge-base mode, labelled in the method + trace |
| Gemini key missing / bad reply | Rule-based summary, trace notes it |
| URL fetch fails / times out | `unreachable`, evidence notes "scored on pattern only" |
| Non-JSON body / wrong method | HTTP 400 / 405 |
| >10 requests / 60s per IP | HTTP 429, Roman Urdu message |
| Gibberish / clean message | No scam signals → score rises, verdict SHAK or SAHI, never a forced SCAM |

## 5. How to test / run it

```bash
npm test                          # 16 node:test tests, ~0.4s, no network
node scripts/local-server.mjs     # http://localhost:8888 (same runAgent as prod)
```

Try the built-in samples in the UI: **BISP scam** (expect SCAM, score 0),
**Bank OTP scam** (SCAM), **Lottery scam** (SCAM), **SBP warning** (SAHI,
score 80 — the advisory trap, correctly handled).

## 6. Rubric mapping

- **Technical Architecture (35%):** modular tools with clean contracts,
  parallel execution, timeouts, rate limiting, stateless design, 16 tests.
- **Innovation (25%):** an agent that *shows its reasoning* — a live
  5-step trace with per-point evidence, in Roman Urdu, for a market (Pakistan)
  whose scam problem is under-served by English-first tools.
- **Real-World Utility (25%):** targets the most common fraud SMS patterns
  in Pakistan; works fully offline without paid APIs; free to run.
- **Execution & Demo (15%):** working app + public repo + 2–4 min
  walkthrough video (to be recorded) showing real end-to-end runs.

## 7. Originality

Core agent code was written fresh on 6 Dec 2026, inside the Dec 1–31 build
window. It reuses **concepts** from the author's earlier SachAI checker
(the scam-pattern list and the 0–100 scoring idea) but no code was copied;
the orchestrator, tools, trace, scoring engine and UI are new. The earlier
SachAI project is a separate single-shot checker; this entry is a
multi-tool agent with a visible trace, web search, URL inspection, and
explainable evidence — a different system.
