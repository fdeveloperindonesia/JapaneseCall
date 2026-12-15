import {
  auth, db, onAuthStateChanged, signOut, updateProfile,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup,
  doc, setDoc, updateDoc, addDoc, collection, onSnapshot, query, orderBy, limit
} from './firebase.js';
import { getConfig, getMe, startSession, subscribe, chat, setBot, createRoom, findRoom, normCode, fmtCode } from './backend.js';
import { FALLBACK } from './fallback.js';
import { LESSON_MINUTES } from './config.js';

/* ============================== util ============================== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupiah = n => 'Rp' + Number(n).toLocaleString('id-ID');
const LESSON_MS = LESSON_MINUTES * 60000;
const SLIDE_CAP_MS = Math.min(5 * 60000, LESSON_MS / 2); // slide materi maksimal separuh waktu, sisanya untuk soal

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3800);
}
function show(id) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }

const LEVELS = {
  pemula: { label: 'Pemula', focus: 'mulai dari 0: hiragana dasar (a-i-u-e-o sampai ka-sa-ta-na), salam harian, perkenalan diri, angka 1-10' },
  standar: { label: 'Standar', focus: 'kaiwa (percakapan sehari-hari: belanja, tanya arah, restoran, perkenalan) dan kosakata penting' },
  pro: { label: 'Pro', focus: 'kanji JLPT N5-N4 beserta bacaan (onyomi/kunyomi), arti, dan contoh kalimat pendek' }
};

let user = null, cfg = { prices: { monthly: 0, yearly: 0 }, gopay: '', freeDaily: 2, bot: {} };
let me = { active: false, until: 0, pending: false };
let level = 'pemula';
const myName = () => (user?.displayName || user?.email?.split('@')[0] || 'Teman').trim();
const botName = () => cfg.bot?.name || 'Sensei';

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
  try { cfg = await getConfig(); setBot(cfg.bot); } catch { }
  try { me = await getMe(user.uid); } catch { }
  const b = $('#planBadge');
  if (me.active) {
    b.textContent = 'Premium s/d ' + new Date(me.until).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    b.classList.add('pro');
  } else { b.textContent = 'Gratis'; b.classList.remove('pro'); }
  $('#sessInfo').textContent = me.active
    ? 'Langgananmu aktif: belajar sepuasnya, semua level terbuka.'
    : 'Level Pemula dan Standar gratis tanpa batas. Level Pro (kanji + latihan lisan dengan suara) khusus premium.';
  $('#proLock').classList.toggle('hide', me.active);
  $('#btnSub').textContent = me.active ? 'Perpanjang' : 'Langganan';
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

/* ============================== MASUK KELAS ============================== */
// cek level + jatah harian (dipakai belajar sendiri & membuat ruang)
async function gate() {
  if (level === 'pro' && !me.active) { toast('Level Pro khusus pelanggan premium.'); openSub(); return false; }
  let r;
  try { r = await startSession(user.uid, level, me.active, cfg.freeDaily); } catch (e) { toast(e.message); return false; }
  if (!r.ok) {
    toast('Level Pro khusus pelanggan premium.');
    openSub(); return false;
  }
  return true;
}
$('#btnStart').onclick = async () => { if (await gate()) enterClass({}); };

$('#btnRoomNew').onclick = async () => {
  if (!(await gate())) return;
  try {
    const code = await createRoom({ uid: user.uid, name: myName(), level });
    enterClass({ room: code, isHost: true });
  } catch (e) { toast('Gagal membuat ruang: ' + e.message + ' — pastikan Firestore Rules terbaru sudah dipasang.'); }
};
$('#roomCode').oninput = e => {
  const c = normCode(e.target.value).slice(0, 6);
  e.target.value = c.length > 3 ? c.slice(0, 3) + '-' + c.slice(3) : c;
};
$('#roomCode').onkeydown = e => { if (e.key === 'Enter') $('#btnRoomJoin').click(); };
$('#btnRoomJoin').onclick = async () => {
  const code = normCode($('#roomCode').value);
  if (code.length !== 6) { toast('Kode ruang terdiri dari 6 huruf/angka.'); return; }
  let r;
  try { r = await findRoom(code); } catch (e) { toast('Tidak bisa membuka ruang: ' + e.message); return; }
  if (!r) { toast('Kode tidak ditemukan. Periksa lagi ke temanmu.'); return; }
  if (r.phase === 'ended' || (r.endsAt && r.endsAt + 60000 < Date.now())) { toast('Ruang ini sudah selesai.'); return; }
  enterClass({ room: code, isHost: false, level: r.level, hostName: r.hostName });
};

/* ============================== KELAS ============================== */
let S = null;               // sesi kelas aktif
let st = {};                // state kelas (disinkronkan lewat Firestore bila ruang)
let camStream = null, soundOn = true, speaking = null, clockT = null;
const sensei = () => $('#tileSensei');
const roomRef = () => doc(db, 'rooms', S.room);
const memRef = () => doc(db, 'rooms', S.room, 'members', user.uid);

function enterClass(o) {
  stopClass();
  S = {
    alive: true, room: o.room || null, isHost: o.room ? !!o.isHost : true, level: o.level || level,
    joined: false, shown: '', finished: false, content: null, ans: null, exEl: null,
    members: [], unsubs: [], chatHist: [], chatReady: false, speakTok: 0
  };
  show('class');
  const L = LEVELS[S.level];
  $('#clsTitle').textContent = `Kelas Bahasa Jepang · ${L.label}` + (S.room && !S.isHost ? ` · host ${o.hostName || ''}` : '');
  $('#youName').textContent = myName();
  $('#youAvatar').textContent = myName()[0].toUpperCase();
  $('#tileSensei .nm').textContent = botName() + ' 先生';
  $('#stage').querySelectorAll('.slide').forEach(n => n.remove());
  $('#lobby').classList.remove('hide');
  $('#count').textContent = 10; $('#lobbyBar').style.width = '0';
  $('#caption').classList.remove('on');
  $('#senseiSvg').classList.add('hide'); $('#senseiWait').classList.remove('hide');
  $('#chatLog').innerHTML = '';
  $('#chatIn').placeholder = S.room ? `Ketik pesan · awali @sensei untuk bertanya ke ${botName()}` : `Tanya ${botName()}…`;
  $$('#strip .tile.other').forEach(n => n.remove());
  $('#roomChip').classList.toggle('hide', !S.room);
  if (S.room) $('#roomChipCode').textContent = fmtCode(S.room);
  $('#clock').textContent = fmtT(LESSON_MS); $('#timerBox').classList.remove('low');
  renderPeople();

  clearInterval(clockT); clockT = setInterval(tick, 250);

  if (S.room) {
    const joinedAt = Date.now();
    setDoc(memRef(), { name: myName(), joinedAt, seen: joinedAt, done: false }, { merge: true }).catch(() => { });
    S.hb = setInterval(() => updateDoc(memRef(), { seen: Date.now() }).catch(() => { }), 20000);
    S.unsubs.push(onSnapshot(roomRef(), s => {
      if (!S?.alive) return;
      if (!s.exists()) { toast('Ruang tidak ditemukan.'); leave(); return; }
      st = s.data(); onState();
    }, e => { toast('Gagal terhubung ke ruang: ' + e.message); leave(); }));
    S.unsubs.push(onSnapshot(collection(db, 'rooms', S.room, 'members'), s => {
      S.members = s.docs.map(d => ({ uid: d.id, ...d.data() })); renderPeople(); renderBoard();
    }));
    S.unsubs.push(onSnapshot(query(collection(db, 'rooms', S.room, 'msgs'), orderBy('at'), limit(150)), s => {
      s.docChanges().forEach(c => { if (c.type === 'added') onRoomMsg(c.doc.data()); });
      S.chatReady = true;
    }));
    if (S.isHost) {
      toast(`Kode ruang: ${fmtCode(S.room)} — bagikan ke temanmu`);
      openSide('people');
    }
  } else {
    st = { phase: 'lobby', joinAt: Date.now() + 10000, endsAt: 0, idx: 0, content: '' };
    onState();
  }
  if (S.isHost) hostRun(S);
}

function stopClass() {
  if (!S) { stopSpeech(); stopCam(); stopRec(); return; }
  const s = S; S = null; s.alive = false;
  clearInterval(clockT); clearInterval(s.hb);
  s.unsubs.forEach(u => { try { u(); } catch { } });
  stopSpeech();
  stopCam(); stopRec();
  $('#side').classList.add('hide');
  if (s.room) {
    updateDoc(doc(db, 'rooms', s.room, 'members', user?.uid || 'x'), { seen: 0 }).catch(() => { });
    if (s.isHost) updateDoc(doc(db, 'rooms', s.room), { phase: 'ended' }).catch(() => { });
  }
}
function leave() { stopClass(); if (user) enterDash(); }

const fmtT = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- detak per 250 ms: hitung mundur lobi, timer 10 menit, batas slide ---------- */
async function tick() {
  if (!S) return;
  const now = Date.now();
  if (st.phase === 'lobby') {
    const left = (st.joinAt || now) - now;
    $('#count').textContent = Math.max(0, Math.ceil(left / 1000));
    $('#lobbyBar').style.width = Math.min(100, Math.max(0, (10000 - left) / 100)) + '%';
    return;
  }
  if (!st.endsAt) return;
  const remain = st.endsAt - now;
  $('#clock').textContent = fmtT(remain);
  $('#timerBox').classList.toggle('low', remain <= 60000);
  if (remain <= 0 && !S.finished) {
    if (S.isHost && st.phase !== 'ended') publish({ phase: 'ended' });
    finish(true);
  } else if (S.isHost && st.phase === 'slides' && remain < LESSON_MS - SLIDE_CAP_MS) {
    publish({ phase: 'quiz' }); // waktu slide habis, lanjut ke soal
  }
}

async function publish(patch) {
  Object.assign(st, patch);
  if (S?.room) { try { await updateDoc(roomRef(), patch); } catch (e) { toast('Gagal menyinkronkan: ' + e.message); } }
  else onState();
}

/* ---------- reaksi terhadap perubahan state ---------- */
function onState() {
  if (!S?.alive || st.phase === 'lobby') return;
  if (!S.joined) {
    S.joined = true;
    $('#lobby').classList.add('hide');
    $('#senseiWait').classList.add('hide'); $('#senseiSvg').classList.remove('hide');
    renderPeople(); toast(`${botName()} bergabung ke kelas`);
  }
  if (!S.content && st.content) { try { S.content = JSON.parse(st.content); } catch { } }
  if (st.phase === 'slides' && S.content) showSlide(st.idx || 0);
  else if (st.phase === 'quiz' && S.content) showQuiz();
  else if (st.phase === 'ended') { if (S.content) finish(true); else { toast('Host sudah menutup ruang.'); leave(); } }
}

/* ---------- alur host: siapkan materi lalu mulai ---------- */
async function hostRun(my) {
  const alive = () => S === my && my.alive;
  const contentP = loadContent(my.level);
  contentP.catch(() => { });
  while (alive() && Date.now() < st.joinAt) await sleep(200);
  if (!alive()) return;
  let content;
  try { content = await contentP; }
  catch (e) { toast('Gagal memuat materi: ' + e.message); leave(); return; }
  if (!alive()) return;
  if (content.offline) toast(botName() + ' AI sedang offline (' + content.offline + '). Memakai materi cadangan.');
  S.content = content;
  await publish({ content: JSON.stringify({ slides: content.slides, questions: content.questions, oral: content.oral || [] }), phase: 'slides', idx: 0, endsAt: Date.now() + LESSON_MS });
}

/* ---------- suara & teks Sensei ---------- */
function setSpeaking(on) { sensei().classList.toggle('speaking', on); }
function caption(t) { const c = $('#caption'); c.textContent = t; c.classList.toggle('on', !!t); }
/* ---------- mesin suara: suara bawaan browser, cadangan suara online ---------- */
let ttsTok = 0, ttsAudio = null, ttsKeep = null, ttsWarned = false;
const voicesReady = new Promise(res => {
  try {
    const v = speechSynthesis.getVoices();
    if (v.length) return res(v);
    speechSynthesis.addEventListener('voiceschanged', () => res(speechSynthesis.getVoices()), { once: true });
    setTimeout(() => res(speechSynthesis.getVoices()), 1500);
  } catch { res([]); }
});
function stopSpeech() {
  ttsTok++;
  try { speechSynthesis.cancel(); } catch { }
  try { ttsAudio?.pause(); } catch { } ttsAudio = null;
  clearInterval(ttsKeep);
}
const normLang = l => String(l).toLowerCase().replace('_', '-');
function pickVoice(voices, lang) {
  const l = normLang(lang), base = l.slice(0, 2);
  const ok = voices.filter(v => normLang(v.lang).startsWith(base));
  return ok.find(v => normLang(v.lang) === l) || ok[0] || null;
}
function chunksOf(t) {
  const parts = String(t).replace(/\s+/g, ' ').match(/[^.!?。！？]+[.!?。！？]?/g) || [String(t)];
  const out = []; let cur = '';
  for (const p of parts) { if ((cur + p).length > 170 && cur) { out.push(cur.trim()); cur = p; } else cur += p; }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function synthOne(text, voice, lang, rate, tok) {
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = lang;
    u.rate = rate; speaking = u;
    let done = false; const fin = e => { if (done) return; done = true; res(e); };
    u.onend = () => fin('end'); u.onerror = e => fin(e.error || 'error');
    setTimeout(() => fin('timeout'), 20000);
    speechSynthesis.speak(u);
  });
}
function onlineOne(text, lang2, tok) {
  return new Promise((res, rej) => {
    const a = new Audio('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + lang2 + '&q=' + encodeURIComponent(text));
    ttsAudio = a;
    a.onended = () => res(); a.onerror = () => rej(new Error('audio')); 
    a.play().catch(rej);
  });
}
async function ttsSpeak(text, lang = 'id-ID', rate = 0.98) {
  stopSpeech();
  const tok = ttsTok;
  await sleep(80); // Chrome: jangan speak() tepat setelah cancel()
  if (tok !== ttsTok) return;
  const voices = await voicesReady;
  const voice = pickVoice(voices, lang);
  const parts = chunksOf(text);
  let failed = 0;
  if (voice || voices.length) {
    // suara bawaan browser (suara default dipakai bila bahasa tidak punya suara khusus)
    ttsKeep = setInterval(() => { try { speechSynthesis.resume(); } catch { } }, 4000);
    for (const p of parts) {
      if (tok !== ttsTok) return;
      const r = await synthOne(p, voice, lang, rate, tok);
      if (r !== 'end') failed++;
    }
    clearInterval(ttsKeep);
    if (!failed || tok !== ttsTok) { if (!voice && !ttsWarned) { ttsWarned = true; toast('Perangkatmu belum punya suara bahasa ' + lang.slice(0, 2).toUpperCase() + '. Memakai suara default; pasang suara bahasa di pengaturan sistem untuk hasil terbaik.'); } return; }
  }
  // cadangan: suara online
  try {
    for (const p of parts) { if (tok !== ttsTok) return; await onlineOne(p, lang.slice(0, 2), tok); }
  } catch {
    if (!ttsWarned) { ttsWarned = true; toast('Suara Sensei tidak bisa diputar di browser ini. Coba Chrome/Edge terbaru dan pastikan volume menyala. Teks tetap tampil di layar.'); }
  }
}
// buka kunci audio pada klik pertama (kebijakan autoplay browser)
document.addEventListener('pointerdown', () => { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { } }, { once: true });

function say(text, lang = 'id-ID', quiet = false) {
  caption(text);
  if (!quiet) addChat(botName(), text, 'sen');
  setSpeaking(true);
  return new Promise(res => {
    let done = false;
    const fin = () => { if (done) return; done = true; setSpeaking(false); res(); };
    if (!soundOn) { setTimeout(fin, Math.min(6000, 900 + text.length * 45)); return; }
    ttsSpeak(text, lang, 0.98).then(fin, fin);
    setTimeout(fin, 45000);
  });
}
function speakJP(text) { ttsSpeak(text, 'ja-JP', 0.85).catch(() => { }); }

/* ---------- AI: materi ---------- */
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
async function loadContent(lv) {
  const L = LEVELS[lv], seed = Math.floor(Math.random() * 100000);
  const sys = 'Kamu Sensei bahasa Jepang untuk pelajar Indonesia. Balas HANYA dengan JSON valid, tanpa teks lain.';
  const p1 = `Variasi #${seed}. Buat 3 slide materi untuk level ${L.label} (fokus: ${L.focus}). Format JSON: {"slides":[{"title":"judul slide","narasi":"1-2 kalimat Bahasa Indonesia yang Sensei ucapkan untuk menjelaskan slide","items":[{"jp":"teks Jepang","read":"romaji","id":"arti Indonesia"}]}]}. Tiap slide berisi 4 sampai 5 items.`;
  const p2 = `Variasi #${seed}. Buat 10 soal pilihan ganda untuk level ${L.label} (fokus: ${L.focus}). Format JSON: {"questions":[{"q":"pertanyaan","options":["A","B","C","D"],"answer":0,"explain":"penjelasan singkat Bahasa Indonesia"}]}. "answer" adalah indeks 0-3 jawaban benar; acak posisinya. Tepat 10 soal.`;
  let lastErr = '';
  const tryAI = async (prompt, check) => {
    const plans = [[undefined, true], ['llama-3.1-8b-instant', true], [undefined, false]];
    for (const [model, json] of plans) {
      try {
        const j = parseJ(await chat([{ role: 'system', content: sys }, { role: 'user', content: prompt }], json, model));
        const out = j && check(j);
        if (out) return out;
        lastErr = 'Format jawaban AI tidak sesuai';
      } catch (e) { lastErr = e.message; if (/401|403|invalid api key|revoked/i.test(e.message)) break; }
      await sleep(600);
    }
    return null;
  };
  // dua permintaan berjalan bersamaan supaya lobi 10 detik cukup
  const p3 = `Variasi #${seed}. Buat 5 pertanyaan LISAN untuk level Pro (fokus: ${L.focus}). Murid menjawab dengan SUARA dalam bahasa Jepang. Format JSON: {"oral":[{"prompt":"kalimat Sensei dalam Bahasa Indonesia yang meminta murid mengucapkan sesuatu dalam bahasa Jepang, mis. Bacalah kanji 山, atau Ucapkan kata gunung dalam bahasa Jepang","answer":"jawaban benar dalam tulisan Jepang","read":"romaji jawaban","id":"arti Indonesia"}]}. Tepat 5 item, sederhana (satu kata/kanji atau frasa pendek).`;
  const [slides, questions, oral] = await Promise.all([
    tryAI(p1, j => { const s = (j.slides || []).filter(x => x && x.title && Array.isArray(x.items) && x.items.length).slice(0, 4); return s.length ? s : null; }),
    tryAI(p2, j => {
      const q = (j.questions || []).filter(x => x && x.q && Array.isArray(x.options) && x.options.length >= 2).map(x => ({
        q: String(x.q), options: x.options.slice(0, 4).map(String), answer: Math.min(Math.max(parseInt(x.answer) || 0, 0), Math.min(x.options.length, 4) - 1), explain: String(x.explain || '')
      })).slice(0, 10);
      return q.length >= 5 ? q : null;
    }),
    lv === 'pro' ? tryAI(p3, j => { const o = (j.oral || []).filter(x => x && x.prompt && x.answer).map(x => ({ prompt: String(x.prompt), answer: String(x.answer), read: String(x.read || ''), id: String(x.id || '') })).slice(0, 5); return o.length >= 3 ? o : null; }) : Promise.resolve([])
  ]);
  const fb = FALLBACK[lv];
  return {
    slides: slides || fb.slides,
    questions: questions || fb.questions.map(shuffleQ),
    oral: lv === 'pro' ? (oral || (slides || fb.slides).flatMap(s => s.items).slice(0, 5).map(it => ({ prompt: `Ucapkan dalam bahasa Jepang: "${it.id}"`, answer: it.jp, read: it.read || '', id: it.id || '' }))) : [],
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
async function handPush(el) {
  const h = makeHand('bot'); el.appendChild(h);
  void el.offsetWidth;
  h.classList.remove('gone'); await sleep(750);
  el.style.transition = 'transform 1.1s cubic-bezier(.5,0,.75,.4)'; el.style.transform = 'translateY(-125%)';
  await sleep(1150);
  el.remove();
}

function showSlide(i) {
  const key = 'slide' + i;
  if (S.shown === key) return;
  S.shown = key;
  const slides = S.content.slides, total = slides.length, s = slides[i];
  if (!s) return;
  const last = i >= total - 1;
  const el = mount(`
    <div class="s-head"><h2>${esc(s.title)}</h2><span class="pg">Materi ${i + 1} / ${total}</span></div>
    <div class="s-body"><div class="items">${s.items.map(it => `
      <button class="it" data-jp="${esc(it.jp)}"><svg class="ic sp"><use href="#i-spk"/></svg>
        <div class="jp">${esc(it.jp)}</div><div class="rd">${esc(it.read || '')}</div><div class="id">${esc(it.id || '')}</div></button>`).join('')}
    </div></div>
    <div class="s-foot"><span class="hint">${S.isHost ? 'Klik kartu untuk mendengar pelafalan Jepang' : 'Klik kartu untuk mendengar pelafalan · host yang mengatur slide'}</span>
      <button class="btn dark sm" id="nextBtn" ${S.isHost ? '' : 'disabled'}>${S.isHost ? (last ? 'Mulai latihan soal' : 'Slide berikutnya') : 'Menunggu host…'}</button></div>`);
  el.querySelectorAll('.it').forEach(b => b.onclick = () => speakJP(b.dataset.jp));
  if (S.isHost) el.querySelector('#nextBtn').onclick = () => { stopSpeech(); publish(last ? { phase: 'quiz' } : { idx: i + 1 }); };
  const tok = ++S.speakTok;
  (async () => {
    if (i === 0) { await say(`Konnichiwa, ${myName()}-san! Selamat datang di kelas JapaneseCall. Hari ini kita belajar level ${LEVELS[S.level].label}. Waktu kita ${LESSON_MINUTES} menit.`); }
    if (S && tok === S.speakTok) say(s.narasi || s.title);
  })();
}

/* ---------- latihan soal ---------- */
async function showQuiz() {
  if (S.shown === 'quiz' || S.finished) return;
  S.shown = 'quiz';
  const qs = S.content.questions;
  S.ans = new Array(qs.length).fill(-1);
  S.speakTok++;
  stopSpeech();
  const my0 = S;
  if (S.level === 'pro' && S.content.oral?.length) {
    if (me.active) { await runOral(); if (S !== my0 || S.finished) return; }
    else toast('Latihan lisan dengan suara khusus pelanggan premium.');
  }
  const ex = mount(`
    <div class="s-head"><h2>Latihan Soal · ${qs.length} soal</h2><span class="pg" id="prog">0 / ${qs.length} terjawab</span></div>
    <div class="s-body">${qs.map((q, i) => `
      <div class="q"><div class="qt"><i>${i + 1}.</i><span>${esc(q.q)}</span></div>
        <div class="opts">${q.options.map((o, k) => `<button class="opt" data-q="${i}" data-k="${k}"><b>${'ABCD'[k]}</b><span>${esc(o)}</span></button>`).join('')}</div></div>`).join('')}
    </div>
    <div class="s-foot"><span class="hint">Jawab semua soal, lalu kirim ke ${esc(botName())}. Waktu habis = jawaban otomatis dikirim.</span>
      <button class="btn dark sm" id="sendBtn" disabled>Kirim jawaban</button></div>`, false);
  S.exEl = ex;
  const my = S;
  await handPull(ex);
  if (S !== my || S.finished) return;
  say('Silakan kerjakan, semangat ya!', 'id-ID', false);
  ex.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    if (S.finished) return;
    const i = +b.dataset.q, k = +b.dataset.k; S.ans[i] = k;
    ex.querySelectorAll(`.opt[data-q="${i}"]`).forEach(x => x.classList.toggle('sel', x === b));
    const n = S.ans.filter(a => a >= 0).length;
    ex.querySelector('#prog').textContent = `${n} / ${qs.length} terjawab`;
    ex.querySelector('#sendBtn').disabled = n < qs.length;
  });
  ex.querySelector('#sendBtn').onclick = () => finish(false);
}

/* ---------- latihan lisan (Pro): Sensei bertanya, kamu menjawab dengan suara ---------- */
let orec = null;
function stopO() { try { orec?.stop(); } catch { } orec = null; $('#omic')?.classList.remove('live'); }
const normO = s => String(s || '').toLowerCase().replace(/[\s、。，,.!?！？・「」'"~〜ー\-]/g, '');
async function gradeOral(o, text) {
  const t = normO(text);
  const keys = [o.answer, o.read, ...String(o.read || '').split(/[\/,;]/)].map(normO).filter(Boolean);
  if (keys.some(a => a === t || (t.length >= 2 && (t.includes(a) || a.includes(t))))) return { ok: true, fb: 'Tepat sekali!' };
  try {
    const j = parseJ(await chat([
      { role: 'system', content: 'Kamu penguji lisan bahasa Jepang. Balas HANYA JSON: {"ok":true/false,"fb":"1 kalimat Bahasa Indonesia"}. ok=true jika jawaban murid secara makna/bunyi sama dengan jawaban benar (abaikan beda kanji/kana/romaji dan salah ketik pengenalan suara).' },
      { role: 'user', content: `Pertanyaan: ${o.prompt}\nJawaban benar: ${o.answer} (${o.read}) = ${o.id}\nJawaban murid (hasil pengenalan suara): ${text}` }
    ], true, 'llama-3.1-8b-instant'));
    if (j && typeof j.ok === 'boolean') return { ok: j.ok, fb: String(j.fb || (j.ok ? 'Benar!' : 'Kurang tepat.')) };
  } catch { }
  return { ok: false, fb: 'Kurang tepat.' };
}
async function runOral() {
  const my = S, oral = S.content.oral.slice(0, 5);
  S.oral = { ok: 0, total: oral.length };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const el = mount(`
    <div class="s-head"><h2>Latihan Lisan · Pro</h2><span class="pg" id="op">1 / ${oral.length}</span></div>
    <div class="s-body oral">
      <div class="o-q" id="oq">…</div>
      <button class="micbig" id="omic" type="button" title="Tekan untuk bicara"><i class="i i-mic"></i></button>
      <p class="mut" id="ohint">${SR ? 'Sensei bertanya, lalu mikrofon menyala otomatis. Jawab dalam bahasa Jepang.' : 'Browser ini tidak mendukung suara. Ketik jawabanmu (Chrome disarankan).'}</p>
      <div class="o-said" id="osaid"></div>
      <form id="otype" class="otype"><input id="oin" placeholder="atau ketik jawaban (Jepang / romaji)" autocomplete="off"><button class="btn dark sm">Kirim</button></form>
      <div id="ores" class="o-res"></div>
    </div>
    <div class="s-foot"><span class="hint">Pertanyaan dijawab satu per satu</span><button class="btn ghost sm" id="oskip" type="button">Lewati</button></div>`, false);
  S.exEl = null;
  const ask = () => new Promise(res => {
    let done = false;
    const fin = v => { if (done) return; done = true; stopO(); S.oralFin = null; res(v); };
    S.oralFin = fin;
    el.querySelector('#oskip').onclick = () => fin({ skip: true });
    el.querySelector('#otype').onsubmit = e => { e.preventDefault(); const v = el.querySelector('#oin').value.trim(); if (v) fin({ text: v }); };
    const start = () => {
      if (!SR || orec || done) return;
      const r = new SR(); orec = r; r.lang = 'ja-JP'; r.interimResults = false; r.maxAlternatives = 3;
      r.onresult = e => { const t = e.results[0][0].transcript; el.querySelector('#osaid').textContent = 'Terdengar: ' + t; fin({ text: t, voice: true }); };
      r.onerror = e => { orec = null; el.querySelector('#omic').classList.remove('live'); el.querySelector('#ohint').textContent = e.error === 'not-allowed' ? 'Izin mikrofon ditolak. Izinkan mikrofon di browser atau ketik jawabanmu.' : 'Tidak terdengar. Tekan mikrofon untuk mencoba lagi.'; };
      r.onend = () => { orec = null; el.querySelector('#omic')?.classList.remove('live'); };
      try { r.start(); el.querySelector('#omic').classList.add('live'); el.querySelector('#ohint').textContent = 'Mendengarkan… silakan bicara'; } catch { orec = null; }
    };
    el.querySelector('#omic').onclick = () => { if (orec) stopO(); else start(); };
    S.oralStart = start;
  });
  for (let i = 0; i < oral.length; i++) {
    if (S !== my || S.finished) return;
    const o = oral[i];
    el.querySelector('#op').textContent = `${i + 1} / ${oral.length}`;
    el.querySelector('#oq').textContent = o.prompt;
    el.querySelector('#ores').innerHTML = ''; el.querySelector('#osaid').textContent = ''; el.querySelector('#oin').value = '';
    const p = ask();
    await say(`Pertanyaan ${i + 1}. ${o.prompt}`, 'id-ID', false);
    if (S !== my || S.finished) return;
    S.oralStart?.();
    const a = await p;
    if (S !== my || S.finished) return;
    let g;
    if (a.skip || !a.text) g = { ok: false, fb: 'Dilewati.' };
    else { el.querySelector('#ohint').textContent = 'Sensei sedang menilai…'; g = await gradeOral(o, a.text); }
    if (S !== my || S.finished) return;
    if (g.ok) S.oral.ok++;
    el.querySelector('#ores').innerHTML = `<div class="rv ${g.ok ? 'ok' : 'bad'}"><b>${g.ok ? 'Benar' : 'Belum tepat'}</b><small>${esc(g.fb)}</small><small>Jawaban: <b>${esc(o.answer)}</b> ${o.read ? `(${esc(o.read)})` : ''} ${o.id ? '· ' + esc(o.id) : ''}</small></div>`;
    el.querySelector('#ohint').textContent = '';
    speakJP(o.answer);
    await sleep(2600);
  }
  if (S !== my || S.finished) return;
  await say(`Latihan lisan selesai. Skormu ${S.oral.ok} dari ${S.oral.total}. Sekarang soal tertulis.`, 'id-ID', false);
}

/* ---------- hasil koreksi ---------- */
async function finish(forced) {
  if (!S || S.finished || !S.content) return;
  S.finished = true; S.speakTok++;
  try { orec?.stop(); } catch { } S.oralFin?.({ skip: true });
  const my = S, alive = () => S === my && my.alive;
  stopSpeech();
  const qs = S.content.questions;
  const ans = S.ans || new Array(qs.length).fill(-1);
  const ex = S.exEl;
  if (ex && ex.isConnected) { ex.querySelector('#sendBtn').disabled = true; await handPush(ex); }
  if (!alive()) return;
  const score = qs.reduce((n, q, i) => n + (ans[i] === q.answer ? 1 : 0), 0);
  S.score = score;
  if (S.room) setDoc(memRef(), { name: myName(), score, total: qs.length, done: true, seen: Date.now(), oral: S.oral ? S.oral.ok : null }, { merge: true }).catch(() => { });
  say(forced && !ans.some(a => a >= 0) ? `Waktu ${LESSON_MINUTES} menit sudah habis.` : 'Baik, Sensei koreksi jawabanmu sekarang.', 'id-ID', false);
  const res = mount(`
    <div class="s-head"><h2>Hasil Koreksi</h2><span class="pg">${esc(myName())}${forced ? ' · waktu habis' : ''}</span></div>
    <div class="s-body">
      <div class="score"><div class="big">${score}/${qs.length}</div>
        <div><b style="font:800 20px var(--serif)">${score >= qs.length * .8 ? 'Sugoi! Luar biasa!' : score >= qs.length * .5 ? 'Bagus, terus berlatih!' : 'Ganbatte! Jangan menyerah!'}</b><br>${S.oral ? `<small style="color:#5d564a">Latihan lisan: ${S.oral.ok}/${S.oral.total}</small><br>` : ''}<span id="fb" style="color:#5d564a;font-size:14px">${esc(botName())} sedang menulis catatan…</span></div></div>
      <div id="board"></div>
      ${qs.map((q, i) => {
        const ok = ans[i] === q.answer;
        return `<div class="rv ${ok ? 'ok' : 'bad'}"><b>${ok ? 'Benar' : 'Salah'} · ${i + 1}. ${esc(q.q)}</b>
          <small>Jawabanmu: ${esc(q.options[ans[i]] ?? '-')}${ok ? '' : ` &nbsp;·&nbsp; Benar: <b>${esc(q.options[q.answer])}</b>`}</small>
          ${q.explain ? `<small>${esc(q.explain)}</small>` : ''}</div>`;
      }).join('')}
    </div>
    <div class="s-foot"><span class="hint">${S.room ? 'Kelas berakhir saat waktu habis atau host menutup ruang.' : 'Mau coba soal baru?'}</span>
      <span>${S.room ? '' : '<button class="btn ghost sm" id="againBtn">Latihan lagi</button> '}<button class="btn dark sm" id="exitBtn">Selesai</button></span></div>`);
  res.querySelector('#exitBtn').onclick = leave;
  const again = res.querySelector('#againBtn');
  if (again) again.onclick = async () => { if (await gate()) enterClass({ level: S.level }); };
  renderBoard();
  let fb = `Skormu ${score} dari ${qs.length}.`;
  try {
    const wrong = qs.map((q, i) => ans[i] === q.answer ? null : q.q).filter(Boolean).slice(0, 4).join(' | ');
    fb = await chat([
      { role: 'system', content: 'Kamu Sensei bahasa Jepang yang ramah. Jawab Bahasa Indonesia, maksimal 3 kalimat pendek, boleh sisipkan satu kata Jepang.' },
      { role: 'user', content: `Siswa bernama ${myName()} level ${LEVELS[S.level]?.label} mendapat skor ${score}/${qs.length}. Soal yang salah: ${wrong || 'tidak ada'}. Beri semangat dan saran belajar singkat.` }
    ]);
  } catch { }
  if (!alive()) return;
  const fbEl = res.querySelector('#fb'); if (fbEl) fbEl.textContent = fb;
  await say(`${myName()}-san, ${fb}`);
}
function renderBoard() {
  const b = $('#board'); if (!b || !S?.room) return;
  const done = S.members.filter(m => m.done).sort((x, y) => (y.score || 0) - (x.score || 0));
  b.innerHTML = done.length ? `<div class="board"><h4>Papan skor ruang ${esc(fmtCode(S.room))}</h4>${done.map((m, i) =>
    `<div class="${m.uid === user.uid ? 'me' : ''}"><span>${i + 1}. ${esc(m.name || '-')}</span><span>${m.score}/${m.total}</span></div>`).join('')}</div>` : '';
}

/* ---------- toolbar ---------- */
$('#bEnd').onclick = () => {
  $('#endTxt').textContent = S?.room && S.isHost ? 'Kamu host ruang ini. Kelas akan berakhir untuk semua peserta.' : 'Sesi latihan saat ini akan berhenti.';
  $('#endModal').classList.remove('hide');
};
$('#endNo').onclick = () => $('#endModal').classList.add('hide');
$('#endYes').onclick = () => { $('#endModal').classList.add('hide'); leave(); };

$('#roomChip').onclick = () => {
  if (!S?.room) return;
  navigator.clipboard?.writeText(fmtCode(S.room)); toast('Kode ruang disalin: ' + fmtCode(S.room));
};
$('#bSound').onclick = () => {
  soundOn = !soundOn;
  $('#bSound').classList.toggle('off', !soundOn);
  $('#bSound use').setAttribute('href', soundOn ? '#i-snd' : '#i-mute');
  if (!soundOn) { stopSpeech(); }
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

let rec = null;
function stopRec() { try { rec?.stop(); } catch { } rec = null; $('#bMic').classList.remove('live'); }
$('#bMic').onclick = () => {
  if (rec) { stopRec(); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Browser ini belum mendukung input suara. Gunakan Chrome atau ketik di Chat.'); openSide('chat'); return; }
  rec = new SR(); rec.lang = 'id-ID'; rec.interimResults = false;
  rec.onresult = e => { const t = e.results[0][0].transcript; openSide('chat'); sendChat(S?.room ? '@sensei ' + t : t); };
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
  const c = tab === 'chat';
  $('#chatPane').classList.toggle('hide', !c); $('#peoplePane').classList.toggle('hide', c);
  $('#tChat').classList.toggle('on', c); $('#tPeople').classList.toggle('on', !c);
}
$('#bChat').onclick = () => openSide('chat');
$('#bPeople').onclick = () => openSide('people');
$('#tChat').onclick = () => openSide('chat');
$('#tPeople').onclick = () => openSide('people');
$('#sideClose').onclick = () => $('#side').classList.add('hide');

const COLORS = ['#7a4f3a', '#3f6b5c', '#5a4a7a', '#8a6a2e', '#3b5a7a', '#7a3b4f'];
const colorOf = s => COLORS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
function renderPeople() {
  if (!S) { return; }
  const list = [];
  if (S.joined) list.push({ n: botName() + ' 先生 (host AI)', i: '先', c: '#3b4a7a', sub: '' });
  const now = Date.now();
  if (S.room) {
    const present = S.members.filter(m => m.seen && now - m.seen < 70000);
    present.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    present.forEach(m => list.push({
      n: (m.name || '-') + (m.uid === user.uid ? ' (Kamu)' : '') + (m.uid === st.host ? ' · host' : ''),
      i: (m.name || '?')[0].toUpperCase(), c: colorOf(m.uid), sub: m.done ? `${m.score}/${m.total}` : '', uid: m.uid
    }));
  } else list.push({ n: myName() + ' (Kamu)', i: myName()[0].toUpperCase(), c: '#7a5cff', sub: '', uid: user.uid });
  $('#peopleList').innerHTML = list.map(p => `<li><span class="dot" style="background:${p.c}">${esc(p.i)}</span>${esc(p.n)}<small>${esc(p.sub)}</small></li>`).join('');
  $('#pCount').textContent = list.filter(p => p.uid).length || 1;
  // tile peserta lain di bawah panggung
  const others = S.room ? list.filter(p => p.uid && p.uid !== user.uid) : [];
  const have = $$('#strip .tile.other').map(n => n.dataset.uid).join();
  if (have !== others.map(p => p.uid).join()) {
    $$('#strip .tile.other').forEach(n => n.remove());
    others.forEach(p => {
      const t = document.createElement('div'); t.className = 'tile other'; t.dataset.uid = p.uid;
      t.innerHTML = `<div class="avatar" style="background:${p.c}">${esc(p.i)}</div><div class="nm">${esc(p.n)}</div>`;
      $('#strip').appendChild(t);
    });
  }
}
function addChat(who, text, cls = '') {
  const d = document.createElement('div'); d.className = 'msg ' + cls;
  d.innerHTML = `<b>${esc(who)}</b>${esc(text)}`;
  const log = $('#chatLog'); log.appendChild(d); log.scrollTop = log.scrollHeight;
}

const wantsSensei = t => /(^|\s)@sensei\b/i.test(t) || new RegExp('(^|\\s)@' + botName().toLowerCase() + '\\b', 'i').test(t);
const senseiSys = lv => `Kamu ${botName()}, guru bahasa Jepang yang ramah di kelas video call. Murid level ${LEVELS[lv]?.label}. Jawab singkat (maks 4 kalimat) dalam Bahasa Indonesia, sisipkan contoh Jepang + romaji bila perlu.`;

// pesan ruang masuk (semua peserta menerima lewat Firestore)
function onRoomMsg(m) {
  if (!S) return;
  const mine = m.uid === user.uid, sen = m.uid === 'sensei';
  addChat(sen ? botName() : (mine ? 'Kamu' : m.name), m.text, sen ? 'sen' : (mine ? 'me' : ''));
  if (!S.chatReady) return; // riwayat lama: jangan dibacakan / dijawab ulang
  if (sen) { say(m.text, 'id-ID', true); return; }
  if (S.isHost && wantsSensei(m.text)) answerInRoom(m);
}
async function answerInRoom(m) {
  const q = m.text.replace(/@\w+/ig, '').trim() || 'Halo';
  S.chatHist.push({ role: 'user', content: `${m.name}: ${q}` });
  try {
    const out = await chat([{ role: 'system', content: senseiSys(S.level) }, ...S.chatHist.slice(-10)]);
    S.chatHist.push({ role: 'assistant', content: out });
    await addDoc(collection(db, 'rooms', S.room, 'msgs'), { uid: 'sensei', name: botName(), text: out, at: Date.now() });
  } catch (e) {
    addDoc(collection(db, 'rooms', S.room, 'msgs'), { uid: 'sensei', name: botName(), text: 'Maaf, Sensei tidak bisa menjawab sekarang. ' + e.message, at: Date.now() }).catch(() => { });
  }
}
async function sendChat(text) {
  text = text.trim(); if (!text || !S) return;
  if (S.room) {
    try { await addDoc(collection(db, 'rooms', S.room, 'msgs'), { uid: user.uid, name: myName(), text: text.slice(0, 500), at: Date.now() }); }
    catch (e) { toast('Pesan gagal terkirim: ' + e.message); }
    return;
  }
  addChat('Kamu', text, 'me');
  S.chatHist.push({ role: 'user', content: text });
  const my = S;
  try {
    const out = await chat([{ role: 'system', content: senseiSys(S.level).replace('di kelas video call', `di kelas video call. Murid bernama ${myName()}`) }, ...S.chatHist.slice(-10)]);
    my.chatHist.push({ role: 'assistant', content: out });
    if (S === my) await say(out, 'id-ID', false);
  } catch (e) { addChat(botName(), 'Maaf, Sensei tidak bisa menjawab sekarang. ' + e.message, 'sen'); }
}
$('#chatForm').onsubmit = e => { e.preventDefault(); const v = $('#chatIn').value; $('#chatIn').value = ''; sendChat(v); };

speechSynthesis?.getVoices?.();
