import {
  auth, onAuthStateChanged, signOut, updateProfile,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup
} from './firebase.js';
import { getConfig, getMe, startSession, subscribe, chat } from './backend.js';
import { FALLBACK } from './fallback.js';

/* ============================== util ============================== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupiah = n => 'Rp' + Number(n).toLocaleString('id-ID');

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3600);
}
function show(id) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }

const LEVELS = {
  pemula: { label: 'Pemula', focus: 'mulai dari 0: hiragana dasar (a-i-u-e-o sampai ka-sa-ta-na), salam harian, perkenalan diri, angka 1-10' },
  standar: { label: 'Standar', focus: 'kaiwa (percakapan sehari-hari: belanja, tanya arah, restoran, perkenalan) dan kosakata penting' },
  pro: { label: 'Pro', focus: 'kanji JLPT N5-N4 beserta bacaan (onyomi/kunyomi), arti, dan contoh kalimat pendek' }
};

let user = null, cfg = { prices: { monthly: 0, yearly: 0 }, gopay: '', freeDaily: 2 };
let me = { active: false, until: 0, pending: false };
let level = 'pemula';
const myName = () => (user?.displayName || user?.email?.split('@')[0] || 'Teman').trim();

/* ============================== AUTH ============================== */
let regMode = false;
function setMode(reg) {
  regMode = reg;
  $('#tabLogin').classList.toggle('on', !reg);
  $('#tabReg').classList.toggle('on', reg);
  $('#lblName').classList.toggle('hide', !reg);
  $('#btnAuth').textContent = reg ? 'Buat akun' : 'Masuk';
  $('#authErr').textContent = '';
}
$('#tabLogin').onclick = () => setMode(false);
$('#tabReg').onclick = () => setMode(true);

const ERR = {
  'auth/invalid-credential': 'Email atau password salah.',
  'auth/invalid-email': 'Format email tidak valid.',
  'auth/email-already-in-use': 'Email sudah terdaftar, silakan masuk.',
  'auth/weak-password': 'Password minimal 6 karakter.',
  'auth/popup-closed-by-user': 'Login Google dibatalkan.',
  'auth/operation-not-allowed': 'Metode login ini belum diaktifkan di Firebase Console (Authentication → Sign-in method).',
  'auth/unauthorized-domain': 'Domain ini belum diizinkan di Firebase Console (Authentication → Settings → Authorized domains).',
  'auth/network-request-failed': 'Koneksi internet bermasalah.'
};
const showErr = e => { $('#authErr').textContent = ERR[e.code] || e.message || 'Gagal masuk.'; };

$('#authForm').onsubmit = async e => {
  e.preventDefault();
  const email = $('#inEmail').value.trim(), pass = $('#inPass').value, name = $('#inName').value.trim();
  $('#authErr').textContent = '';
  if (regMode && !name) { $('#authErr').textContent = 'Isi username dulu ya, supaya Sensei bisa memanggilmu.'; return; }
  $('#btnAuth').disabled = true;
  try {
    if (regMode) {
      const c = await createUserWithEmailAndPassword(auth, email, pass);
      await updateProfile(c.user, { displayName: name });
      user = c.user; enterDash();
    } else {
      await signInWithEmailAndPassword(auth, email, pass);
    }
  } catch (err) { showErr(err); }
  $('#btnAuth').disabled = false;
};
$('#btnGoogle').onclick = async () => {
  try { await signInWithPopup(auth, new GoogleAuthProvider()); } catch (err) { showErr(err); }
};
$('#btnLogout').onclick = () => signOut(auth);

onAuthStateChanged(auth, u => {
  user = u;
  if (u) enterDash(); else { stopClass(); show('auth'); }
});

/* ============================== DASHBOARD ============================== */
async function enterDash() {
  show('dash');
  $('#uname').textContent = myName();
  await refreshDash();
}
async function refreshDash() {
  try { cfg = await getConfig(); } catch { }
  try { me = await getMe(user.uid); } catch { }
  const b = $('#planBadge');
  if (me.active) {
    b.textContent = '⭐ Premium s/d ' + new Date(me.until).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    b.classList.add('pro');
  } else { b.textContent = 'Gratis'; b.classList.remove('pro'); }
  $('#sessInfo').textContent = me.active
    ? 'Langgananmu aktif — belajar sepuasnya, semua level terbuka.'
    : `Akun gratis: ${cfg.freeDaily} sesi per hari untuk level Pemula & Standar. Level Pro khusus Premium.`;
  $('#proLock').classList.toggle('hide', me.active);
  $('#btnSub').textContent = me.active ? '⭐ Perpanjang' : '⭐ Langganan';
}
$$('.lv').forEach(b => b.onclick = () => {
  level = b.dataset.level;
  $$('.lv').forEach(x => x.classList.toggle('on', x === b));
});

/* ============================== LANGGANAN ============================== */
let selPlan = null;
function openSub() {
  $('#pMonthly').textContent = rupiah(cfg.prices.monthly);
  $('#pYearly').textContent = rupiah(cfg.prices.yearly);
  $('#subStep1').classList.remove('hide'); $('#subStep2').classList.add('hide');
  $('#subPending').classList.toggle('hide', !me.pending);
  $('#subModal').classList.remove('hide');
}
$('#btnSub').onclick = $('#btnSub2').onclick = openSub;
$('#subClose').onclick = () => $('#subModal').classList.add('hide');
$$('.plan').forEach(p => p.onclick = async () => {
  selPlan = p.dataset.plan;
  try {
    const r = await subscribe({ uid: user.uid, email: user.email || '', name: myName(), plan: selPlan });
    $('#payAmount').textContent = rupiah(r.amount);
    $('#payNum').textContent = r.gopay;
    $('#subStep1').classList.add('hide'); $('#subStep2').classList.remove('hide');
    me.pending = true;
  } catch (e) { toast(e.message); }
});
$('#copyNum').onclick = () => { navigator.clipboard?.writeText($('#payNum').textContent.replace(/\s/g, '')); toast('Nomor GoPay disalin'); };
$('#subDone').onclick = () => { $('#subModal').classList.add('hide'); toast('Terima kasih! Admin akan segera mengaktifkan langgananmu.'); refreshDash(); };

/* ============================== KELAS ============================== */
let runId = 0, clockT = null, t0 = 0, camStream = null, soundOn = true, speaking = null;
let chatHist = [];
const sensei = () => $('#tileSensei');

$('#btnStart').onclick = async () => {
  if (level === 'pro' && !me.active) { toast('Level Pro khusus pelanggan Premium.'); openSub(); return; }
  let r;
  try { r = await startSession(user.uid, level, me.active, cfg.freeDaily); } catch (e) { toast(e.message); return; }
  if (!r.ok) {
    toast(r.reason === 'limit' ? `Jatah gratis ${r.freeDaily} sesi hari ini sudah habis. Langganan untuk tanpa batas.` : 'Level Pro khusus pelanggan Premium.');
    openSub(); return;
  }
  enterClass();
};

function enterClass() {
  show('class');
  const L = LEVELS[level];
  $('#clsTitle').textContent = `Kelas Bahasa Jepang — ${L.label}`;
  $('#youName').textContent = myName();
  $('#youAvatar').textContent = myName()[0].toUpperCase();
  $('#stage').querySelectorAll('.slide').forEach(n => n.remove());
  $('#lobby').classList.remove('hide');
  $('#count').textContent = 10;
  { const bar = $('#lobbyBar'); bar.classList.remove('go'); void bar.offsetWidth; bar.classList.add('go'); }
  $('#caption').classList.remove('on');
  $('#senseiSvg').classList.add('hide'); $('#senseiWait').classList.remove('hide');
  $('#chatLog').innerHTML = ''; chatHist = [];
  renderPeople(false);
  t0 = Date.now(); clearInterval(clockT);
  clockT = setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    $('#clock').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }, 1000);
  run(++runId);
}
function stopClass() {
  runId++; clearInterval(clockT);
  try { speechSynthesis.cancel(); } catch { }
  stopCam(); stopRec();
  $('#side').classList.add('hide');
}

/* ---------- suara & teks Sensei ---------- */
function setSpeaking(on) { sensei().classList.toggle('speaking', on); }
function caption(t) { const c = $('#caption'); c.textContent = t; c.classList.toggle('on', !!t); }
function say(text, lang = 'id-ID', quiet = false) {
  caption(text);
  if (!quiet) addChat('Sensei', text);
  setSpeaking(true);
  return new Promise(res => {
    let done = false;
    const fin = () => { if (done) return; done = true; setSpeaking(false); res(); };
    if (!soundOn || !('speechSynthesis' in window)) { setTimeout(fin, Math.min(6000, 900 + text.length * 45)); return; }
    try {
      speechSynthesis.cancel();
      speaking = new SpeechSynthesisUtterance(text);
      speaking.lang = lang; speaking.rate = 0.98;
      const v = speechSynthesis.getVoices().find(x => x.lang.replace('_', '-').startsWith(lang.slice(0, 2)));
      if (v) speaking.voice = v;
      speaking.onend = speaking.onerror = fin;
      speechSynthesis.speak(speaking);
      setTimeout(fin, 25000);
    } catch { setTimeout(fin, 1500); }
  });
}
function speakJP(text) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; u.rate = 0.85;
    const v = speechSynthesis.getVoices().find(x => x.lang.startsWith('ja')); if (v) u.voice = v;
    speaking = u; speechSynthesis.speak(u);
  } catch { }
}

/* ---------- AI ---------- */
const ai = (messages, json, model) => chat(messages, json, model);
function parseJ(t) {
  try { return JSON.parse(t); } catch { }
  const m = String(t).match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { } }
  return null;
}
const shuffleQ = q => {
  const correct = q.options[q.answer];
  const opts = q.options.map(o => [Math.random(), o]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  return { ...q, options: opts, answer: opts.indexOf(correct) };
};
async function loadContent() {
  const L = LEVELS[level], seed = Math.floor(Math.random() * 100000);
  const sys = 'Kamu Sensei bahasa Jepang untuk pelajar Indonesia. Balas HANYA dengan JSON valid, tanpa teks lain.';
  const p1 = `Variasi #${seed}. Buat 3 slide materi untuk level ${L.label} (fokus: ${L.focus}). Format JSON: {"slides":[{"title":"judul slide","narasi":"1-2 kalimat Bahasa Indonesia yang Sensei ucapkan untuk menjelaskan slide","items":[{"jp":"teks Jepang","read":"romaji","id":"arti Indonesia"}]}]}. Tiap slide berisi 4 sampai 5 items.`;
  const p2 = `Variasi #${seed}. Buat 10 soal pilihan ganda untuk level ${L.label} (fokus: ${L.focus}). Format JSON: {"questions":[{"q":"pertanyaan","options":["A","B","C","D"],"answer":0,"explain":"penjelasan singkat Bahasa Indonesia"}]}. "answer" adalah indeks 0-3 jawaban benar; acak posisinya. Tepat 10 soal.`;
  let lastErr = '';
  // coba beberapa kali: model utama (JSON mode) -> model cadangan -> model utama tanpa JSON mode
  const tryAI = async (prompt, check) => {
    const plans = [[undefined, true], ['llama-3.1-8b-instant', true], [undefined, false]];
    for (const [model, json] of plans) {
      try {
        const j = parseJ(await ai([{ role: 'system', content: sys }, { role: 'user', content: prompt }], json, model));
        const out = j && check(j);
        if (out) return out;
        lastErr = 'Format jawaban AI tidak sesuai';
      } catch (e) { lastErr = e.message; if (/401|403|invalid api key|revoked/i.test(e.message)) break; }
      await sleep(600);
    }
    return null;
  };
  const slides = await tryAI(p1, j => { const s = (j.slides || []).filter(x => x && x.title && Array.isArray(x.items) && x.items.length).slice(0, 4); return s.length ? s : null; });
  const questions = await tryAI(p2, j => {
    const q = (j.questions || []).filter(x => x && x.q && Array.isArray(x.options) && x.options.length >= 2).map(x => ({
      q: String(x.q), options: x.options.slice(0, 4).map(String), answer: Math.min(Math.max(parseInt(x.answer) || 0, 0), Math.min(x.options.length, 4) - 1), explain: String(x.explain || '')
    })).slice(0, 10);
    return q.length >= 5 ? q : null;
  });
  const fb = FALLBACK[level];
  return {
    slides: slides || fb.slides,
    questions: questions || fb.questions.map(shuffleQ),
    offline: (!slides || !questions) ? (lastErr || 'tidak diketahui') : ''
  };
}

/* ---------- slide ---------- */
function mount(html, fade = true) {
  $('#stage').querySelectorAll('.slide').forEach(n => n.remove());
  const el = document.createElement('div');
  el.className = 'slide' + (fade ? ' fadein' : '');
  el.innerHTML = html;
  $('#stage').appendChild(el);
  return el;
}
const handSVG = `<svg width="96" height="104" viewBox="0 0 96 104" xmlns="http://www.w3.org/2000/svg">
  <g fill="#f6c9a0" stroke="#c98f66" stroke-width="2.5" stroke-linejoin="round">
    <rect x="14" y="8" width="14" height="46" rx="7"/><rect x="31" y="2" width="14" height="52" rx="7"/>
    <rect x="48" y="4" width="14" height="50" rx="7"/><rect x="65" y="12" width="13" height="42" rx="6.5"/>
    <path d="M10 56c-9-4-10-16-3-18 6-2 10 4 14 9z"/>
    <rect x="12" y="40" width="68" height="62" rx="22"/>
  </g></svg>`;
function makeHand(pos) {
  const h = document.createElement('div');
  h.className = 'hand ' + pos + ' gone';
  h.innerHTML = handSVG + '<div class="arm"></div>';
  return h;
}
// tangan dari atas menarik slide turun ke layar
async function handPull(el) {
  el.classList.remove('fadein');
  el.style.transition = 'none'; el.style.transform = 'translateY(-125%)';
  const h = makeHand('top'); el.appendChild(h);
  void el.offsetWidth;
  h.classList.remove('gone'); await sleep(350);
  el.style.transition = 'transform 1.2s cubic-bezier(.2,.9,.25,1)'; el.style.transform = 'translateY(0)';
  await sleep(1250);
  h.classList.add('gone'); await sleep(650); h.remove();
}
// tangan dari bawah mendorong slide masuk ke dalam (keluar layar)
async function handPush(el) {
  const h = makeHand('bot'); el.appendChild(h);
  void el.offsetWidth;
  h.classList.remove('gone'); await sleep(750);
  el.style.transition = 'transform 1.1s cubic-bezier(.5,0,.75,.4)'; el.style.transform = 'translateY(-125%)';
  await sleep(1150);
  el.remove();
}

function waitClick(btn) { return new Promise(res => btn.addEventListener('click', res, { once: true })); }

/* ---------- alur kelas ---------- */
async function run(my) {
  const alive = () => my === runId;
  const contentP = loadContent();
  contentP.catch(() => { });
  for (let i = 10; i > 0; i--) { $('#count').textContent = i; await sleep(1000); if (!alive()) return; }
  $('#lobby').classList.add('hide');
  $('#senseiWait').classList.add('hide'); $('#senseiSvg').classList.remove('hide');
  renderPeople(true); toast('Sensei bergabung ke kelas');
  await say(`Konnichiwa, ${myName()}-san! Selamat datang di kelas JapaneseCall. Hari ini kita belajar level ${LEVELS[level].label}.`);
  if (!alive()) return;

  let content;
  try { content = await contentP; }
  catch (e) {
    await say('Maaf, Sensei sedang kesulitan menyiapkan materi. Coba masuk kelas lagi sebentar lagi ya.');
    if (alive()) { toast('Gagal memuat materi: ' + e.message); leave(); }
    return;
  }
  if (!alive()) return;
  if (content.offline) toast('Sensei AI sedang offline (' + content.offline + '). Memakai materi cadangan.');

  /* --- slide materi --- */
  const total = content.slides.length;
  for (let i = 0; i < total; i++) {
    const s = content.slides[i];
    const el = mount(`
      <div class="s-head"><h2>${esc(s.title)}</h2><span class="pg">Materi ${i + 1}/${total}</span></div>
      <div class="s-body"><div class="items">${s.items.map(it => `
        <button class="it" data-jp="${esc(it.jp)}"><span class="sp">🔊</span>
          <div class="jp">${esc(it.jp)}</div><div class="rd">${esc(it.read || '')}</div><div class="id">${esc(it.id || '')}</div></button>`).join('')}
      </div></div>
      <div class="s-foot"><span class="hint">Klik kartu untuk mendengar pelafalan Jepang</span>
        <button class="btn dark sm" id="nextBtn">${i < total - 1 ? 'Slide berikutnya ▶' : 'Mulai latihan soal ▶'}</button></div>`);
    el.querySelectorAll('.it').forEach(b => b.onclick = () => speakJP(b.dataset.jp));
    const nextP = waitClick(el.querySelector('#nextBtn'));
    await say(s.narasi || s.title);
    if (!alive()) return;
    await nextP; if (!alive()) return;
    try { speechSynthesis.cancel(); } catch { }
  }

  /* --- latihan soal: tangan menarik slide --- */
  await say('Latihan soal akan muncul di layarmu.');
  if (!alive()) return;
  const qs = content.questions;
  const ans = new Array(qs.length).fill(-1);
  const ex = mount(`
    <div class="s-head"><h2>📝 Latihan Soal (${qs.length} soal)</h2><span class="pg" id="prog">0/${qs.length} terjawab</span></div>
    <div class="s-body">${qs.map((q, i) => `
      <div class="q"><div class="qt">${i + 1}. ${esc(q.q)}</div>
        <div class="opts">${q.options.map((o, k) => `<button class="opt" data-q="${i}" data-k="${k}">${'ABCD'[k]}. ${esc(o)}</button>`).join('')}</div></div>`).join('')}
    </div>
    <div class="s-foot"><span class="hint">Jawab semua soal, lalu kirim ke Sensei</span>
      <button class="btn dark sm" id="sendBtn" disabled>Kirim jawaban ✔</button></div>`, false);
  await handPull(ex);
  if (!alive()) return;
  say('Silakan kerjakan, semangat ya!', 'id-ID', false);
  ex.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    const i = +b.dataset.q, k = +b.dataset.k; ans[i] = k;
    ex.querySelectorAll(`.opt[data-q="${i}"]`).forEach(x => x.classList.toggle('sel', x === b));
    const n = ans.filter(a => a >= 0).length;
    ex.querySelector('#prog').textContent = `${n}/${qs.length} terjawab`;
    ex.querySelector('#sendBtn').disabled = n < qs.length;
  });
  await waitClick(ex.querySelector('#sendBtn')); if (!alive()) return;
  try { speechSynthesis.cancel(); } catch { }

  /* --- tangan mendorong slide, Sensei mengoreksi --- */
  ex.querySelector('#sendBtn').disabled = true;
  await handPush(ex); if (!alive()) return;
  const score = qs.reduce((n, q, i) => n + (ans[i] === q.answer ? 1 : 0), 0);
  say('Baik, Sensei koreksi jawabanmu sekarang.', 'id-ID', false);
  const res = mount(`
    <div class="s-head"><h2>✅ Hasil Koreksi Sensei</h2><span class="pg">${esc(myName())}</span></div>
    <div class="s-body">
      <div class="score"><div class="big">${score}/${qs.length}</div>
        <div><b>${score >= qs.length * .8 ? 'Sugoi! Luar biasa!' : score >= qs.length * .5 ? 'Bagus, terus berlatih!' : 'Ganbatte! Jangan menyerah!'}</b><br><span id="fb" style="color:#555;font-size:14px">Sensei sedang menulis catatan…</span></div></div>
      ${qs.map((q, i) => {
        const ok = ans[i] === q.answer;
        return `<div class="rv ${ok ? 'ok' : 'bad'}"><b>${ok ? '✔' : '✘'} ${i + 1}. ${esc(q.q)}</b>
          <small>Jawabanmu: ${esc(q.options[ans[i]] ?? '-')}${ok ? '' : ` &nbsp;•&nbsp; Benar: <b>${esc(q.options[q.answer])}</b>`}</small>
          ${q.explain ? `<small>💡 ${esc(q.explain)}</small>` : ''}</div>`;
      }).join('')}
    </div>
    <div class="s-foot"><span class="hint">Mau coba soal baru?</span>
      <span><button class="btn ghost sm" id="againBtn" style="color:#1b1b21;border-color:#ccd">Latihan lagi</button>
      <button class="btn dark sm" id="exitBtn">Selesai</button></span></div>`);
  res.querySelector('#exitBtn').onclick = leave;
  res.querySelector('#againBtn').onclick = async () => {
    if (!me.active) {
      try { const r = await startSession(user.uid, level, me.active, cfg.freeDaily); if (!r.ok) { toast('Jatah sesi gratis hari ini habis. Langganan untuk tanpa batas.'); return; } } catch (e) { toast(e.message); return; }
    }
    stopClass(); enterClass();
  };
  let fb = `Skormu ${score} dari ${qs.length}.`;
  try {
    const wrong = qs.map((q, i) => ans[i] === q.answer ? null : q.q).filter(Boolean).slice(0, 4).join(' | ');
    fb = await ai([
      { role: 'system', content: 'Kamu Sensei bahasa Jepang yang ramah. Jawab Bahasa Indonesia, maksimal 3 kalimat pendek, boleh sisipkan satu kata Jepang.' },
      { role: 'user', content: `Siswa bernama ${myName()} level ${LEVELS[level].label} mendapat skor ${score}/${qs.length}. Soal yang salah: ${wrong || 'tidak ada'}. Beri semangat dan saran belajar singkat.` }
    ]);
  } catch { }
  if (!alive()) return;
  const fbEl = res.querySelector('#fb'); if (fbEl) fbEl.textContent = fb;
  await say(`${myName()}-san, ${fb}`);
}

/* ---------- toolbar ---------- */
function leave() {
  stopClass(); enterDash();
}
$('#bEnd').onclick = () => $('#endModal').classList.remove('hide');
$('#endNo').onclick = () => $('#endModal').classList.add('hide');
$('#endYes').onclick = () => { $('#endModal').classList.add('hide'); leave(); };

$('#bSound').onclick = () => {
  soundOn = !soundOn;
  $('#bSound').classList.toggle('off', !soundOn);
  $('#bSound i').textContent = soundOn ? '🔊' : '🔇';
  if (!soundOn) { try { speechSynthesis.cancel(); } catch { } }
};
async function startCam() {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: true });
    const v = $('#cam'); v.srcObject = camStream; v.classList.remove('hide'); $('#youAvatar').classList.add('hide');
    $('#bCam').classList.add('live'); $('#bCam span').textContent = 'Stop video';
  } catch { toast('Kamera tidak bisa diakses (izinkan kamera di browser).'); }
}
function stopCam() {
  camStream?.getTracks().forEach(t => t.stop()); camStream = null;
  $('#cam').classList.add('hide'); $('#youAvatar').classList.remove('hide');
  $('#bCam').classList.remove('live'); $('#bCam span').textContent = 'Mulai video';
}
$('#bCam').onclick = () => camStream ? stopCam() : startCam();

// tombol "Bicara": ucapkan pertanyaan ke Sensei (speech-to-text)
let rec = null;
function stopRec() { try { rec?.stop(); } catch { } rec = null; $('#bMic').classList.remove('live'); }
$('#bMic').onclick = () => {
  if (rec) { stopRec(); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Browser ini belum mendukung input suara. Gunakan Chrome atau ketik di Chat.'); openSide('chat'); return; }
  rec = new SR(); rec.lang = 'id-ID'; rec.interimResults = false;
  rec.onresult = e => { const t = e.results[0][0].transcript; openSide('chat'); sendChat(t); };
  rec.onend = stopRec; rec.onerror = stopRec;
  try { rec.start(); $('#bMic').classList.add('live'); toast('Silakan bicara…'); } catch { stopRec(); }
};

$('#bReact').onclick = () => {
  const e = ['👍', '👏', '❤️', '😄', '🎉'][Math.floor(Math.random() * 5)];
  const r = document.createElement('div'); r.className = 'react'; r.textContent = e; r.style.right = Math.random() * 60 + 'px';
  $('#reacts').appendChild(r); setTimeout(() => r.remove(), 2300);
};

/* ---------- panel chat & peserta ---------- */
function openSide(tab) {
  $('#side').classList.remove('hide');
  const chat = tab === 'chat';
  $('#chatPane').classList.toggle('hide', !chat); $('#peoplePane').classList.toggle('hide', chat);
  $('#tChat').classList.toggle('on', chat); $('#tPeople').classList.toggle('on', !chat);
}
$('#bChat').onclick = () => openSide('chat');
$('#bPeople').onclick = () => openSide('people');
$('#tChat').onclick = () => openSide('chat');
$('#tPeople').onclick = () => openSide('people');
$('#sideClose').onclick = () => $('#side').classList.add('hide');

function renderPeople(senseiIn) {
  const list = [{ n: myName() + ' (Kamu)', i: myName()[0].toUpperCase(), c: '#7a5cff' }];
  if (senseiIn) list.unshift({ n: 'Sensei 先生 (Host)', i: '先', c: '#3b4a7a' });
  $('#peopleList').innerHTML = list.map(p => `<li><span class="dot" style="background:${p.c}">${esc(p.i)}</span>${esc(p.n)}</li>`).join('');
  $('#pCount').textContent = list.length;
}
function addChat(who, text) {
  const me_ = who === 'Kamu';
  const d = document.createElement('div'); d.className = 'msg' + (me_ ? ' me' : '');
  d.innerHTML = `<b>${esc(who)}</b>${esc(text)}`;
  const log = $('#chatLog'); log.appendChild(d); log.scrollTop = log.scrollHeight;
}
async function sendChat(text) {
  text = text.trim(); if (!text) return;
  addChat('Kamu', text);
  chatHist.push({ role: 'user', content: text });
  const my = runId;
  try {
    const out = await ai([
      { role: 'system', content: `Kamu Sensei bahasa Jepang yang ramah di kelas video call. Murid bernama ${myName()}, level ${LEVELS[level].label}. Jawab singkat (maks 4 kalimat) dalam Bahasa Indonesia, sisipkan contoh Jepang + romaji bila perlu.` },
      ...chatHist.slice(-10)
    ]);
    chatHist.push({ role: 'assistant', content: out });
    if (my === runId) { await say(out, 'id-ID', false); }
  } catch (e) { addChat('Sensei', 'Maaf, Sensei tidak bisa menjawab sekarang. ' + e.message); }
}
$('#chatForm').onsubmit = e => { e.preventDefault(); const v = $('#chatIn').value; $('#chatIn').value = ''; sendChat(v); };

speechSynthesis?.getVoices?.();
