// SachAI Agent — Step 4: Heuristic scoring tool (fresh code, Dec 2026)
// Scores a parsed message 0-100. 100 = looks genuine, 0 = looks like a scam.
// Every point change carries a human-readable evidence string in Roman Urdu,
// so the verdict is always explainable. No black boxes.
//
// Design notes (learned from testing the earlier SachAI checker):
//  - A public warning ABOUT scams (e.g. an SBP advisory) must never be scored
//    as a scam just because it contains the words "OTP" or "bank".
//  - A single strong signal (OTP ask, fee ask) outweighs vague wording.
//  - Score starts neutral (50) and moves on evidence, never on vibes.

const PATTERNS = [
  {
    id: 'bisp-payment',
    weight: -45,
    test: (p) =>
      p.entity === 'BISP' &&
      /(rupee|rs\.?|paisa|payment|amount|receive|register|verify|link|click|kist|qist)/i.test(p.text),
    evidence: 'BISP / 8171 ke naam par paisa ya registration ka waada — BISP aise SMS nahi bhejta',
  },
  {
    id: 'otp-request',
    weight: -40,
    test: (p) => p.asks.some((a) => a.id === 'ask-otp' || a.id === 'ask-share'),
    evidence: 'OTP / PIN / password maanga gaya — bank aur BISP kabhi OTP nahi maangte',
  },
  {
    id: 'cnic-request',
    weight: -35,
    test: (p) => p.asks.some((a) => a.id === 'ask-cnic'),
    evidence: 'CNIC number maanga gaya — CNIC kabhi SMS par share mat karo',
  },
  {
    id: 'bank-freeze-link',
    weight: -35,
    test: (p) =>
      /(bank|account).{0,30}(block|freeze|band|suspend|close)/i.test(p.text) && p.urls.length > 0,
    evidence: 'Bank account block hone ka dar + link — asli bank aise link nahi bhejta',
  },
  {
    id: 'lottery-fee',
    weight: -40,
    test: (p) =>
      p.entity === 'Lottery' &&
      /(fee|tax|claim|charges|deposit|advance)/i.test(p.text),
    evidence: 'Lottery / inaam jeetne ka daawa + fee maangi — inaam par fee nahi hoti',
  },
  {
    id: 'job-fee',
    weight: -35,
    test: (p) =>
      p.entity === 'Job' &&
      /(fee|advance|deposit|training.{0,10}(fee|charges)|registration.{0,10}(fee|charges))/i.test(p.text),
    evidence: 'Naukri ka offer + pehle fee — asli naukri mein pehle fee nahi hoti',
  },
  {
    id: 'crypto-double',
    weight: -40,
    test: (p) =>
      p.entity === 'Crypto' &&
      /(double|2x|2 guna|guarantee.{0,15}profit|profit.{0,15}guarantee|100% profit)/i.test(p.text),
    evidence: 'Crypto / Bitcoin double karne ka waada — paisa double wali scheme aam tor par fraud hai',
  },
  {
    id: 'send-money-receive',
    weight: -30,
    test: (p) =>
      /(jazzcash|easypaisa|send.{0,15}money|paisa bhej)/i.test(p.text) &&
      /(receive|wapas|double|prize|inaam|refund)/i.test(p.text),
    evidence: 'Pehle paisa bhejo, phir zyada wapas milega — ye classic advance-fee fraud hai',
  },
  {
    id: 'urgency',
    weight: -10,
    test: (p) => /(foran|abhi|turant|immediately|24 (ghante|hours)|aaj hi|last (date|day|chance))/i.test(p.text),
    evidence: 'Jaldi / foran karne ka dabao — scam messages mein urgency aam hoti hai',
  },
  {
    id: 'unknown-prize-link',
    weight: -25,
    test: (p) =>
      /(congratulations|mubarak|winner|selected|jeet)/i.test(p.text) && p.urls.length > 0,
    evidence: 'Inaam jeetne ka message + link — bina apply kiye inaam nahi milta',
  },
];

const POSITIVE = [
  {
    id: 'official-domain',
    weight: +30,
    test: (p, url) => url && url.official === true,
    evidence: 'Link official government / bank domain par hai',
  },
  {
    id: 'advisory',
    weight: +30,
    test: (p) => p.isAdvisory,
    evidence: 'Ye ek public warning hai — scam se bachne ki salah, koi maang nahi',
  },
  {
    id: 'no-signals',
    weight: +15,
    test: (p) => !p.isAdvisory,
    evidence: 'Koi scam signal nahi mila',
    onlyIfClean: true,
  },
];

export function scoreMessage(parsed, urlChecks = [], searchResult = null) {
  const evidence = [];
  let score = 50;

  // Advisory messages (warnings about scams) skip the ask-based penalties.
  if (!parsed.isAdvisory) {
    for (const pat of PATTERNS) {
      if (pat.test(parsed)) {
        score += pat.weight;
        evidence.push({ signal: pat.id, weight: pat.weight, text: pat.evidence });
      }
    }
  }

  // URL findings feed back into the score.
  for (const u of urlChecks) {
    if (u.shortener) {
      score -= 10;
      evidence.push({ signal: 'short-link', weight: -10, text: `Short link (${u.host}) — asal website chhupai gayi` });
    }
    if (u.claimsOfficial && !u.official) {
      score -= 25;
      evidence.push({ signal: 'fake-official', weight: -25, text: `Official idara ka naam, lekin domain official nahi (${u.host})` });
    }
    if (u.official) {
      score += 30;
      evidence.push({ signal: 'official-domain', weight: +30, text: `Link official domain par hai (${u.host})` });
    }
    if (u.unreachable) {
      evidence.push({ signal: 'url-unreachable', weight: 0, text: `Link khul nahi saka (${u.host}) — sirf pattern par faisla hua` });
    } else if (u.reachable === null && u.host) {
      evidence.push({ signal: 'url-probe-off', weight: 0, text: `Link ki live jaanch band hai (${u.host}) — domain analysis par faisla hua` });
    }
  }

  // Web-search findings feed in too.
  if (searchResult && searchResult.mode === 'live' && searchResult.sources.length > 0) {
    if (searchResult.scamReports > 0) {
      score -= 20;
      evidence.push({ signal: 'web-scam-reports', weight: -20, text: `Web par is tarah ke ${searchResult.scamReports} scam reports mile` });
    } else if (searchResult.officialMentions > 0) {
      score += 10;
      evidence.push({ signal: 'web-official', weight: +10, text: 'Web par official zarae se mutabiqat mili' });
    }
  }

  // Positive signals.
  for (const pos of POSITIVE) {
    if (pos.id === 'official-domain') continue; // handled above via urlChecks
    if (pos.onlyIfClean && evidence.some((e) => e.weight < 0)) continue;
    if (pos.test(parsed)) {
      score += pos.weight;
      evidence.push({ signal: pos.id, weight: pos.weight, text: pos.evidence });
    }
  }

  score = Math.max(0, Math.min(100, score));

  const verdict = score <= 39 ? 'SCAM' : score <= 69 ? 'SHAK' : 'SAHI';
  const confidence =
    evidence.filter((e) => e.weight !== 0).length >= 3 ? 'high' : evidence.length >= 1 ? 'medium' : 'low';

  return { score, verdict, confidence, evidence };
}
