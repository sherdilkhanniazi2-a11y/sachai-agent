// SachAI Agent — Step 1: Parse tool
// Extracts structure from a raw message: URLs, phone numbers, claimed entity,
// language, and what the sender is asking the reader to do.
// Fresh code, written Dec 2026 for Zyrelyx.

import { ENTITY_ALIASES } from '../knowledge.js';

const URL_RE = /https?:\/\/[^\s<>"')]+|www\.[^\s<>"')]+/gi;
const PHONE_RE = /(?:\+?92|0)?3\d{2}[- ]?\d{7}\b/g;
const URDU_SCRIPT_RE = /[\u0600-\u06FF]/;

// Asks are detected ONLY when a sensitive thing is paired with an
// imperative/request verb ("bhej dein", "verify karein"). A warning that
// merely MENTIONS "OTP" ("bank kabhi OTP nahi maangta") is not an ask.
const ASK_PATTERNS = [
  {
    id: 'ask-otp',
    re: /(otp|pin|password|code).{0,30}(bhej|send|share|dein|do|verify|enter|batayein|likh|dal)|((bhej|send|share|dein|enter|verify).{0,30}(otp|pin|password|code))/i,
    label: 'OTP / PIN / password maanga',
  },
  {
    id: 'ask-cnic',
    re: /(cnic|shanakhti card|id card).{0,30}(bhej|send|share|dein|do|number|batayein)|((bhej|send|share|dein).{0,30}(cnic|shanakhti))/i,
    label: 'CNIC number maanga',
  },
  {
    id: 'ask-click',
    re: /(click|link|kholo|open).{0,25}(karo|karein|karen|par|pe|ko|here)/i,
    label: 'Link par click karne ko kaha',
  },
  {
    id: 'ask-send-money',
    re: /(send|bhej|transfer|jama|deposit).{0,25}(paisa|rupee|rs\.?|amount|fee|charges)|(paisa|rupee|amount|fee).{0,25}(bhej|send|transfer|jama|dein|do|pay)/i,
    label: 'Paisa bhejne ko kaha',
  },
  {
    id: 'ask-fee',
    re: /(fee|charges|advance|deposit|tax).{0,25}(pay|jama|bhej|send|dein|do|karwayein|karwain)/i,
    label: 'Fee / advance maanga',
  },
  {
    id: 'ask-call',
    re: /(call|rabta|contact).{0,25}(karo|karein|number|no\.?|par|pe)/i,
    label: 'Kisi number par call karne ko kaha',
  },
  {
    id: 'ask-share',
    re: /(share|forward).{0,25}(otp|cnic|code|details)/i,
    label: 'Details share karne ko kaha',
  },
];

const WARNING_WORDS = [
  /khabardar/i, /hoshiyar/i, /warning/i, /beware/i, /scam/i, /fraud/i,
  /dhoka/i, /farad/i, /bacho/i, /bachain/i, /alert/i, /itla/i,
  /kabhi (nahi|nahin|na)/i, /never (ask|share|send)/i, /mat (dein|do|bhej|karo)/i,
  /do not (share|send|give)/i,
];

// Negation framing: "kabhi nahi maangta", "share mat karo", "never ask" —
// the sentence warns AGAINST the action instead of requesting it.
const NEGATION_RE = /(kabhi (nahi|nahin|na)|mat (dein|do|bhej|karo|karain)|na (dein|do|karo)|never (ask|share|send)|do not (share|send|give)|don't (share|send|give)|nahi (maangta|maangte|dena|bhejna|mangta))/i;

export function detectLanguage(text) {
  if (URDU_SCRIPT_RE.test(text)) return 'urdu';
  const romanUrduHits = (text.match(/\b(aap|tum|mera|meri|hai|nahi|karo|batao|paisa|bhej|kar|ke|ki|ko|se|mein|ye|wo|kya)\b/gi) || []).length;
  return romanUrduHits >= 2 ? 'roman-urdu' : 'english';
}

export function detectEntity(text) {
  const lower = text.toLowerCase();
  for (const [entity, aliases] of Object.entries(ENTITY_ALIASES)) {
    if (aliases.some((a) => lower.includes(a))) return entity;
  }
  return null;
}

export function detectAsks(text) {
  return ASK_PATTERNS.filter((p) => p.re.test(text)).map((p) => ({ id: p.id, label: p.label }));
}

export function looksLikeWarning(text) {
  return WARNING_WORDS.some((re) => re.test(text));
}

export function parseMessage(text) {
  const urls = [...(text.match(URL_RE) || [])].map((u) => (u.startsWith('http') ? u : `https://${u}`));
  const phones = [...(text.match(PHONE_RE) || [])];
  const entity = detectEntity(text);
  const warning = looksLikeWarning(text);
  // Negated warnings ("kabhi OTP nahi maangta", "share mat karo") are
  // advisories, not requests — clear any ask that only matched because a
  // sensitive word was mentioned inside the warning.
  const negated = warning && NEGATION_RE.test(text);
  const asks = negated ? [] : detectAsks(text);
  const language = detectLanguage(text);

  return {
    text,
    length: text.length,
    urls,
    phones,
    entity,
    asks,
    language,
    looksLikeWarning: warning,
    // A genuine public warning (e.g. an SBP advisory) warns ABOUT scams and
    // asks for nothing. That distinction stops warnings being scored as scams.
    isAdvisory: warning && urls.length === 0 && asks.length === 0,
  };
}
