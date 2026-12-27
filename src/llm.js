// SachAI Agent — optional Gemini summariser (fresh code, Dec 2026)
// Used ONLY for a 1-2 sentence plain-language summary in step 5.
// The verdict never depends on the LLM: if the key is missing, the call
// fails, or the reply is unparseable, the agent falls back to its own
// rule-based summary. Returns null on any failure — never throws.

const MODEL = 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 8000;

export async function summarizeWithGemini(message, scoring, apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const prompt = [
      'You are a scam-awareness assistant for Pakistan. In 1-2 short sentences, plain English, explain this verdict to a non-technical user.',
      `Message: """${message.slice(0, 800)}"""`,
      `Verdict: ${scoring.verdict}, score ${scoring.score}/100.`,
      'Evidence: ' + scoring.evidence.map((e) => e.text).join(' | '),
      'Do not invent facts. Do not repeat the message. Reply with only the summary sentences.',
    ].join('\n');

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: controller.signal,
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join(' ').trim();
    if (!text) return null;
    return text.slice(0, 400);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
