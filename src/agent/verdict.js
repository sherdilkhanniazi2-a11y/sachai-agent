// SachAI Agent — Step 5: Verdict assembly (fresh code, Dec 2026)
// Turns the tool outputs into one human-readable verdict: score, label,
// evidence bullets, sources, and what the user should do next.

const ADVICE = {
  SCAM: [
    'Is message par koi action mat lo — na link kholo, na OTP/CNIC bhejo, na paisa bhejo.',
    'Sender ko block karo aur message delete karo.',
    'Agar paisa bhej diya hai to foran apne bank aur FIA Cybercrime (fia.gov.pk) ko batayein.',
  ],
  SHAK: [
    'Abhi faisla mat karo — official website ya official helpline se khud verify karo.',
    'Message mein diye gaye link ya number par bharosa mat karo; official number khud search karo.',
    'Koi OTP, CNIC ya paisa share mat karo jab tak official zariye se tasdeeq na ho.',
  ],
  SAHI: [
    'Is message mein koi scam signal nahi mila, lekin hamesha official zariye se tasdeeq karna behtar hai.',
    'Phir bhi: koi bhi link kholne se pehle domain check karo.',
  ],
};

export function buildVerdict({ parsed, urlChecks, searchResult, scoring, aiSummary }) {
  const { score, verdict, confidence, evidence } = scoring;

  const sources = [];
  for (const s of searchResult.sources || []) sources.push(s);
  for (const u of urlChecks) {
    if (u.official) sources.push({ title: `Official domain: ${u.host}`, url: u.url });
  }

  return {
    verdict,
    score,
    confidence,
    summary:
      aiSummary ||
      (verdict === 'SCAM'
        ? 'Ye message scam lagta hai — is mein wohi signals hain jo Pakistan mein aam fraud SMS mein hote hain.'
        : verdict === 'SHAK'
          ? 'Is message par shak hai — kuch signals mile hain, lekin pakka faisla karne ke liye official tasdeeq chahiye.'
          : 'Ye message sahi lagta hai — is mein koi scam signal nahi mila.'),
    evidence,
    sources,
    advice: ADVICE[verdict],
    entity: parsed.entity,
    language: parsed.language,
    disclaimer:
      'Ye aik heuristic + tool-based agent ka faisla hai, 100% guarantee nahi. Hamesha official zariye se tasdeeq karo.',
  };
}
