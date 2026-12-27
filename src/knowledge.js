// SachAI Agent — knowledge base (fresh code, written Dec 2026 for Zyrelyx)
// Public facts only: official domains and widely published scam-awareness facts.
// Nothing here is copied from any other codebase.

export const OFFICIAL_DOMAINS = {
  bisp: ['bisp.gov.pk', '8171.bisp.gov.pk'],
  sbp: ['sbp.org.pk'],
  nadra: ['nadra.gov.pk'],
  fbr: ['fbr.gov.pk'],
  pta: ['pta.gov.pk'],
  fia: ['fia.gov.pk', 'nr3c.gov.pk'],
  jazzcash: ['jazzcash.com.pk'],
  easypaisa: ['easypaisa.com.pk'],
};

export const ALL_OFFICIAL_DOMAINS = Object.values(OFFICIAL_DOMAINS).flat();

export const URL_SHORTENERS = [
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'cutt.ly',
  'rb.gy', 'shorturl.at', 'rebrand.ly', 'bl.ink', 'shorte.st', 'adf.ly',
];

export const ENTITY_ALIASES = {
  BISP: ['bisp', '8171', 'benazir', 'ehsaas', 'benazir income support'],
  SBP: ['sbp', 'state bank', 'statebank'],
  NADRA: ['nadra'],
  FBR: ['fbr'],
  JazzCash: ['jazzcash', 'jazz cash'],
  EasyPaisa: ['easypaisa', 'easy paisa'],
  PTA: ['pta'],
  FIA: ['fia', 'cybercrime', 'cyber crime'],
  Lottery: ['lottery', 'inaam', 'prize', 'jeet', 'winner'],
  Job: ['job', 'naukri', 'nokri', 'rozgar'],
  Crypto: ['bitcoin', 'btc', 'crypto', 'usdt', 'binance'],
};

// Widely published, verifiable facts the agent cites as evidence.
// Each fact is a claim the agent can check a message against.
export const KNOWN_FACTS = [
  {
    id: 'fact-bisp-8171-only',
    text: '8171 BISP ka waahid official SMS number hai; BISP kabhi link par click karke registration ya OTP nahi maangta.',
    source: 'bisp.gov.pk',
  },
  {
    id: 'fact-bank-never-otp',
    text: 'Pakistan mein koi bhi bank phone ya SMS par OTP, PIN ya password kabhi nahi maangta.',
    source: 'sbp.org.pk',
  },
  {
    id: 'fact-no-sms-lottery',
    text: 'Hukumat ya koi bara idara SMS par lottery ya inaam ka elaan karke fee nahi maangta.',
    source: 'pta.gov.pk',
  },
  {
    id: 'fact-job-fee',
    text: 'Asli naukri ke liye pehle fee, advance ya "training charges" nahi liye jaate.',
    source: 'fia.gov.pk',
  },
  {
    id: 'fact-crypto-double',
    text: 'Jo scheme paisa double karne ka waada kare, woh aam tor par fraud hoti hai.',
    source: 'sbp.org.pk',
  },
];
