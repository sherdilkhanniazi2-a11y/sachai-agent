// SachAI Agent — Step 2: Web-search tool (fresh code, Dec 2026)
// When TAVILY_API_KEY is set, it searches the live web for the claimed entity
// and counts scam reports vs official mentions. When no key is set (or the
// call fails / times out) it falls back to the built-in knowledge base and
// says so honestly — the agent never pretends to have searched when it did not.

import { KNOWN_FACTS } from '../knowledge.js';

const SEARCH_TIMEOUT_MS = 6000;

async function tavilySearch(query, apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ query, search_depth: 'basic', max_results: 5 }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return (data.results || []).map((r) => ({ title: r.title, url: r.url, snippet: r.content || '' }));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function classify(results) {
  const scamWords = /scam|fraud|fake|beware|warning|dhoka|farad/i;
  const officialWords = /\.gov\.pk|sbp\.org\.pk|bisp\.gov\.pk|official/i;
  let scamReports = 0;
  let officialMentions = 0;
  const sources = [];
  for (const r of results) {
    const hay = `${r.title} ${r.snippet} ${r.url}`;
    if (scamWords.test(hay)) scamReports += 1;
    if (officialWords.test(hay)) officialMentions += 1;
    sources.push({ title: r.title, url: r.url });
  }
  return { scamReports, officialMentions, sources };
}

export async function webSearch(parsed, env = process.env) {
  const entity = parsed.entity || 'scam SMS Pakistan';
  const query = `${entity} scam fraud official warning Pakistan`;

  const apiKey = env.TAVILY_API_KEY;
  if (apiKey) {
    const live = await tavilySearch(query, apiKey);
    if (live && live.length > 0) {
      const c = classify(live);
      return {
        mode: 'live',
        query,
        sources: c.sources,
        scamReports: c.scamReports,
        officialMentions: c.officialMentions,
        note: 'Live web search (Tavily) se natija mila.',
      };
    }
  }

  // Offline fallback: match the message against the built-in fact base.
  const lower = parsed.text.toLowerCase();
  const matchedFacts = KNOWN_FACTS.filter((f) => {
    if (f.id === 'fact-bisp-8171-only') return parsed.entity === 'BISP';
    if (f.id === 'fact-bank-never-otp') return /otp|bank|pin/i.test(lower);
    if (f.id === 'fact-no-sms-lottery') return parsed.entity === 'Lottery';
    if (f.id === 'fact-job-fee') return parsed.entity === 'Job';
    if (f.id === 'fact-crypto-double') return parsed.entity === 'Crypto';
    return false;
  });

  return {
    mode: 'offline-kb',
    query,
    sources: matchedFacts.map((f) => ({ title: f.text, url: `https://${f.source}` })),
    scamReports: matchedFacts.length > 0 ? 1 : 0,
    officialMentions: 0,
    note: apiKey
      ? 'Live search fail ho gayi — built-in knowledge base se kaam chalaya.'
      : 'Live search key nahi lagi — built-in knowledge base se kaam chalaya.',
  };
}
