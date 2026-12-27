# SachAI Agent 🛡️

**A tool-using AI agent that verifies suspicious messages for Pakistanis — with a visible, explainable trace.**

Zyrelyx Global AI Hackathon 2026 entry · by Sher Dil Khan · MIT License

> Paste a suspicious SMS / WhatsApp message. The agent runs **5 tools in order** — parse, web search, URL check, heuristic score, verdict — and shows you every step, every piece of evidence, and what to do next. In Roman Urdu, because that is how Pakistan actually texts.

## Live demo

- **App:** _(deploy pending — see STATUS.md)_ — Netlify
- **Video walkthrough:** _(to be recorded by Sherdil — 2–4 min)_
- **Devpost:** https://zyrelyx-global-ai-hackathon.devpost.com/ _(submission pending)_

## What it does

| Step | Tool | What happens |
| ---- | ---- | ------------ |
| 1 | **Parse** | Extracts URLs, phone numbers, claimed entity (BISP, SBP, JazzCash…), language (Urdu / Roman Urdu / English) and what the sender is asking for (OTP, CNIC, fee, click). |
| 2 | **Web search** | Searches the live web (Tavily) for scam reports about the claimed entity. No key? Falls back to a built-in knowledge base — and says so honestly. |
| 3 | **URL check** | Every link: shortener? official `.gov.pk` domain? lookalike of an official name? Optional live reachability probe (`SACHAI_PROBE_URLS=1`). |
| 4 | **Heuristic score** | Fresh scoring engine, 0–100. Every point change carries a Roman Urdu evidence string. |
| 5 | **Verdict** | **SCAM** (0–39) / **SHAK** (40–69) / **SAHI** (70–100) + evidence, sources, and next-step advice. Optional Gemini 1–2 sentence summary. |

Key design decision: **a public warning about scams is never scored as a scam.** An SBP advisory that mentions "OTP" is recognised as an advisory (warning words + negation + no ask + no link) and scores high. This was a real bug class in the earlier SachAI checker and is pinned by a test.

## Run it locally

```bash
node scripts/local-server.mjs   # http://localhost:8888
npm test                          # 16 tests, node:test, no network needed
```

Optional env vars (see `.env.example`): `TAVILY_API_KEY` (live search), `GEMINI_API_KEY` (AI summary), `SACHAI_PROBE_URLS=1` (live URL probe — enable on Netlify only).

## Deploy to Netlify

1. Push this repo to GitHub, import it in Netlify (publish dir `public`, functions dir `netlify/functions`).
2. Set env vars in Netlify: `TAVILY_API_KEY`, `GEMINI_API_KEY` (optional), `SACHAI_PROBE_URLS=1`.
3. The API lives at `POST /.netlify/functions/agent` (also `/api/agent`).

## Honest limits

- The score is a **heuristic + tool-based judgement, not a guarantee**. The UI and the verdict both say this. Always verify through official channels.
- Without API keys the agent works fully offline (knowledge base + domain analysis) and labels its method as such.
- The knowledge base covers the most common Pakistan scam patterns (BISP 8171, bank OTP, lottery, job fees, crypto doubling, JazzCash/EasyPaisa advance-fee). New scam wordings can slip through — that is why the verdict is evidence-based, not a yes/no oracle.
- No user data is stored. Rate limit: 10 requests / 60s per IP.

## Project structure

```
public/                  Roman Urdu UI (index.html, styles.css, app.js)
netlify/functions/agent.js   HTTP handler: validation + rate limit + runAgent()
src/agent/run.js         Orchestrator: the 5-step trace (steps 2+3 in parallel)
src/agent/parse.js       Step 1 — parser
src/agent/search.js      Step 2 — Tavily search + offline KB fallback
src/agent/urlcheck.js    Step 3 — domain / shortener / lookalike analysis
src/agent/score.js       Step 4 — heuristic scoring engine
src/agent/verdict.js     Step 5 — verdict + advice assembly
src/knowledge.js         Official domains + published facts
src/llm.js               Optional Gemini summary (graceful fallback)
tests/agent.test.js      16 tests — all scam cases + the advisory trap
```

## Originality note (Zyrelyx rule)

Core agent code was written fresh 6 Dec 2026, inside the Dec 1–31 build window. It reuses **concepts** from the author's earlier SachAI checker (scam patterns, scoring idea) but no code was copied from it; the agent, tools, trace and UI are new. See `ARCHITECTURE.md` for the full write-up.
