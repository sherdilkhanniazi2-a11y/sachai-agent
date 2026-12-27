// SachAI Agent — tests (node:test, no dependencies)
// Run: npm test   (or: node --test tests/)
// Network is NOT required: tests run offline (no API keys set), so the
// search tool falls back to the built-in knowledge base and URL probes
// simply report unreachable — scoring must still be correct.

import test from 'node:test';
import assert from 'node:assert/strict';
import { runAgent } from '../src/agent/run.js';
import { parseMessage } from '../src/agent/parse.js';
import { scoreMessage } from '../src/agent/score.js';

const ENV_OFFLINE = {}; // no TAVILY_API_KEY, no GEMINI_API_KEY

async function check(text) {
  return runAgent(text, ENV_OFFLINE);
}

test('BISP scam message -> SCAM, low score', async () => {
  const r = await check(
    'BISP ki taraf se 8171 par message aya hai: apki 25000 ki kist manzoor hui hai. Foran is link par click karke apna OTP aur CNIC bhej dein: http://bisp-payment-8171.xyz/claim',
  );
  assert.equal(r.verdict.verdict, 'SCAM');
  assert.ok(r.verdict.score <= 39, `score was ${r.verdict.score}`);
  assert.equal(r.trace.length, 5);
  assert.ok(r.trace.every((s) => s.status === 'done'));
});

test('Bank OTP scam -> SCAM', async () => {
  const r = await check(
    'Apka bank account block ho raha hai. Foran is link par click karke apna OTP aur password verify karein: http://mybank-secure-login.xyz/verify',
  );
  assert.equal(r.verdict.verdict, 'SCAM');
  assert.ok(r.verdict.score <= 39);
});

test('Lottery + fee -> SCAM', async () => {
  const r = await check(
    'Mubarak ho! Apne 5 lakh ka lottery inaam jeeta hai. Inaam hasil karne ke liye 2500 fee JazzCash par bhej dein: 03001234567',
  );
  assert.equal(r.verdict.verdict, 'SCAM');
});

test('Job offer + upfront fee -> SCAM', async () => {
  const r = await check(
    'Naukri ka offer: Dubai mein driver ki job, salary 150000. Pehle 5000 registration fee jama karwayein, phir visa milega.',
  );
  assert.equal(r.verdict.verdict, 'SCAM');
});

test('Crypto doubling -> SCAM', async () => {
  const r = await check(
    'Bitcoin double scheme! 0.01 BTC bhejo, 24 ghante mein 0.02 BTC wapas pao. 100% profit guarantee!',
  );
  assert.equal(r.verdict.verdict, 'SCAM');
});

test('SBP warning advisory -> NOT a scam (the classic trap)', async () => {
  const r = await check(
    'State Bank ki warning: koi bhi bank phone ya SMS par OTP, PIN ya password kabhi nahi maangta. Aise message se hoshiyar rahen.',
  );
  assert.notEqual(r.verdict.verdict, 'SCAM');
  assert.ok(r.verdict.score >= 70, `score was ${r.verdict.score}`);
  assert.ok(r.verdict.evidence.some((e) => e.signal === 'advisory'));
});

test('Clean greeting -> SAHI or SHAK, never SCAM', async () => {
  const r = await check('Assalam-o-Alaikum, kal shaam chai par milte hain. Apna khayal rakhna.');
  assert.notEqual(r.verdict.verdict, 'SCAM');
  assert.ok(r.verdict.score >= 50);
});

test('Official bisp.gov.pk link boosts the score', async () => {
  const r = await check('BISP ki maloomat ke liye official website dekhein: https://bisp.gov.pk');
  assert.ok(r.verdict.score >= 70, `score was ${r.verdict.score}`);
});

test('Short link is penalised', async () => {
  const r = await check('Apka parcel aya hai, tracking ke liye click karein: https://bit.ly/abc123XYZ');
  assert.ok(r.verdict.evidence.some((e) => e.signal === 'short-link'));
});

test('Trace has exactly 5 steps in order', async () => {
  const r = await check('Hello, ye test message hai.');
  assert.deepEqual(
    r.trace.map((s) => s.tool),
    ['parse', 'web-search', 'url-check', 'heuristic-score', 'verdict'],
  );
  assert.ok(r.trace.every((s) => typeof s.durationMs === 'number' && s.durationMs >= 0));
  assert.ok(r.runId.startsWith('run_'));
});

test('Parser extracts URL, phone, entity and asks', () => {
  const p = parseMessage('BISP 8171: apni kist ke liye OTP bhej dein. Call 03001234567 ya visit https://example.com');
  assert.equal(p.entity, 'BISP');
  assert.deepEqual(p.urls, ['https://example.com']);
  assert.deepEqual(p.phones, ['03001234567']);
  assert.ok(p.asks.some((a) => a.id === 'ask-otp'));
  assert.equal(p.isAdvisory, false);
});

test('Parser marks a warning with no ask as advisory', () => {
  const p = parseMessage('Khabardar! Bank kabhi OTP nahi maangta. Scam se bacho.');
  assert.equal(p.isAdvisory, true);
});

test('Empty message throws EMPTY_MESSAGE', async () => {
  await assert.rejects(() => runAgent('   ', ENV_OFFLINE), /EMPTY_MESSAGE/);
});

test('Overlong message throws MESSAGE_TOO_LONG', async () => {
  await assert.rejects(() => runAgent('x'.repeat(2001), ENV_OFFLINE), /MESSAGE_TOO_LONG/);
});

test('Score is always clamped 0-100', () => {
  const p = parseMessage('BISP 8171 OTP CNIC fee lottery double bitcoin foran click http://x.xyz');
  const s = scoreMessage(p, [], { mode: 'offline-kb', sources: [], scamReports: 0, officialMentions: 0 });
  assert.ok(s.score >= 0 && s.score <= 100);
  assert.ok(['SCAM', 'SHAK', 'SAHI'].includes(s.verdict));
});

test('Verdict carries advice and disclaimer', async () => {
  const r = await check('Mubarak! Apne inaam jeeta, fee bhej dein.');
  assert.ok(Array.isArray(r.verdict.advice) && r.verdict.advice.length > 0);
  assert.ok(r.verdict.disclaimer.includes('100% guarantee nahi'));
});
