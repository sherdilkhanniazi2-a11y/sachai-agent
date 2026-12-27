// SachAI Agent — frontend (fresh code, Dec 2026)
// Calls POST /api/agent, then reveals the 5-step trace one step at a time
// (using the real per-step durations from the server) and renders the verdict.

const SAMPLES = {
  bisp: 'BISP ki taraf se 8171 par message aya hai: apki 25000 ki kist manzoor hui hai. Foran is link par click karke apna OTP aur CNIC bhej dein: http://bisp-payment-8171.xyz/claim',
  otp: 'Apka bank account block ho raha hai. Foran is link par click karke apna OTP aur password verify karein: http://mybank-secure-login.xyz/verify',
  lottery: 'Mubarak ho! Apne 5 lakh ka lottery inaam jeeta hai. Inaam hasil karne ke liye 2500 fee JazzCash par bhej dein: 03001234567',
  sbp: 'State Bank ki warning: koi bhi bank phone ya SMS par OTP, PIN ya password kabhi nahi maangta. Aise message se hoshiyar rahen.',
};

const API_URL = '/api/agent';

const $ = (id) => document.getElementById(id);
const msgEl = $('msg');
const checkBtn = $('checkBtn');
const errorEl = $('error');

msgEl.addEventListener('input', () => {
  $('count').textContent = `${msgEl.value.length} / 2000`;
});

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    msgEl.value = SAMPLES[btn.dataset.sample];
    msgEl.dispatchEvent(new Event('input'));
    msgEl.focus();
  });
});

function verdictClass(v) {
  return v === 'SCAM' ? 'scam' : v === 'SHAK' ? 'shak' : 'sahi';
}

function renderTrace(trace) {
  const ol = $('trace');
  ol.innerHTML = '';
  $('traceCard').hidden = false;
  $('resultCard').hidden = true;
  const items = trace.map((step) => {
    const li = document.createElement('li');
    li.className = 'running';
    li.innerHTML = `<span class="dot">⏳</span><div><div class="t-label">${step.label}</div><div class="t-detail">Chal raha hai…</div></div>`;
    ol.appendChild(li);
    return li;
  });

  // Reveal steps sequentially, paced by their real durations (min 350ms each
  // so the user can actually read them; the total is still fast).
  let delay = 0;
  trace.forEach((step, i) => {
    const wait = Math.max(350, Math.min(step.durationMs || 0, 1500));
    setTimeout(() => {
      const li = items[i];
      li.className = step.status === 'failed' ? 'failed' : 'done';
      li.querySelector('.dot').textContent = step.status === 'failed' ? '⚠️' : '✅';
      li.querySelector('.t-detail').textContent = `${step.detail} (${step.durationMs}ms)`;
    }, delay);
    delay += wait;
  });
  return delay;
}

checkBtn.addEventListener('click', async () => {
  const message = msgEl.value.trim();
  errorEl.hidden = true;
  if (!message) {
    errorEl.textContent = 'Pehle koi message likho ya sample try karo.';
    errorEl.hidden = false;
    return;
  }
  checkBtn.disabled = true;
  checkBtn.textContent = '⏳ Agent check kar raha hai…';
  $('resultCard').hidden = true;

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Server error');

    const traceDelay = renderTrace(data.trace);

    setTimeout(() => {
      const v = data.verdict;
      const label = $('verdictLabel');
      label.textContent = v.verdict === 'SCAM' ? '🚨 SCAM' : v.verdict === 'SHAK' ? '⚠️ SHAK' : '✅ SAHI';
      label.className = `verdict ${verdictClass(v.verdict)}`;
      $('summary').textContent = v.summary;
      $('scoreNum').textContent = v.score;
      $('method').textContent = data.method;
      const fill = $('scoreFill');
      fill.style.width = `${v.score}%`;
      fill.className = v.score <= 39 ? 'low' : v.score <= 69 ? 'mid' : '';

      $('evidence').innerHTML = v.evidence.length
        ? v.evidence.map((e) => `<li><span class="w ${e.weight >= 0 ? 'pos' : ''}">${e.weight > 0 ? '+' : ''}${e.weight}</span> — ${e.text}</li>`).join('')
        : '<li>Koi evidence nahi mila.</li>';
      $('sources').innerHTML = v.sources.length
        ? v.sources.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.title}</a></li>`).join('')
        : '<li>Koi external source nahi — built-in knowledge base se faisla hua.</li>';
      $('advice').innerHTML = v.advice.map((a) => `<li>${a}</li>`).join('');

      $('shareBtn').onclick = () => {
        const text = `SachAI Agent: "${message.slice(0, 120)}" — Verdict: ${v.verdict} (${v.score}/100). ${v.summary}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
      };

      $('resultCard').hidden = false;
      $('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, traceDelay + 150);
  } catch (err) {
    errorEl.textContent = err.message || 'Kuch ghalat hua — dobara try karo.';
    errorEl.hidden = false;
  } finally {
    checkBtn.disabled = false;
    checkBtn.textContent = '🔍 Check Karo';
  }
});
