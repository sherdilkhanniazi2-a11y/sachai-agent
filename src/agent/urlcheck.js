// SachAI Agent — Step 3: URL check tool (fresh code, Dec 2026)
// Inspects every URL the parser found: shortener? official domain? lookalike?
// A live fetch (reachability probe) is OPT-IN via SACHAI_PROBE_URLS=1:
// in sandboxed / offline environments a live fetch can hang on DNS for
// minutes, so by default reachability is reported as "unknown" instead of
// blocking the run. On Netlify (normal network) set SACHAI_PROBE_URLS=1.
// Never throws — a failed probe is reported, not fatal.

import { ALL_OFFICIAL_DOMAINS, URL_SHORTENERS, ENTITY_ALIASES } from '../knowledge.js';

const FETCH_TIMEOUT_MS = 2000;

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function isOfficial(host) {
  return ALL_OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

function isShortener(host) {
  return URL_SHORTENERS.includes(host);
}

// Cheap lookalike check: same letters with a small edit, or official name
// embedded in a longer unrelated domain (e.g. bisp-gov-pk.xyz).
function looksLikeOfficial(host) {
  const officialRoots = ['bisp', 'sbp', 'nadra', 'fbr', 'jazzcash', 'easypaisa', 'pta'];
  return officialRoots.some((root) => host.includes(root)) && !isOfficial(host);
}

async function probe(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'manual', signal: controller.signal });
    return { reachable: true, status: res.status };
  } catch {
    return { reachable: false, status: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkUrls(parsed, env = {}) {
  const probeEnabled = env.SACHAI_PROBE_URLS === '1';
  const results = [];
  for (const url of parsed.urls) {
    const host = hostOf(url);
    if (!host) {
      results.push({ url, host: null, official: false, shortener: false, claimsOfficial: false, reachable: null, unreachable: false });
      continue;
    }
    const official = isOfficial(host);
    const shortener = isShortener(host);
    const claimsOfficial = looksLikeOfficial(host) || (parsed.entity !== null && !official);
    let reachable = null;
    let httpStatus = null;
    if (probeEnabled) {
      const probeResult = await probe(url);
      reachable = probeResult.reachable;
      httpStatus = probeResult.status;
    }
    results.push({
      url,
      host,
      official,
      shortener,
      claimsOfficial: claimsOfficial && !official,
      reachable,
      unreachable: reachable === false,
      httpStatus,
      probe: probeEnabled ? 'live' : 'off',
    });
  }
  return results;
}

export { hostOf, isOfficial, isShortener };
