// Pengganti server.js: semua logika langsung dari browser (Firestore + Groq)
import { db, doc, getDoc, setDoc, updateDoc, addDoc, collection, query, where, getDocs } from './firebase.js';
import { GROQ_KEY, GROQ_MODEL, FREE_PER_DAY, DEFAULTS, BOT_DEFAULTS } from './config.js';

export async function getConfig() {
  let d = {};
  try { const s = await getDoc(doc(db, 'settings', 'main')); if (s.exists()) d = s.data(); } catch { }
  return {
    prices: { ...DEFAULTS.prices, ...(d.prices || {}) },
    gopay: d.gopay || DEFAULTS.gopay,
    freeDaily: Number(d.freeDaily) > 0 ? Number(d.freeDaily) : FREE_PER_DAY,
    bot: { ...BOT_DEFAULTS, ...(d.bot || {}) }
  };
}

// pengaturan bot dipakai chat() tanpa harus meneruskan cfg ke mana-mana
let BOT = { ...BOT_DEFAULTS };
export function setBot(b) { BOT = { ...BOT_DEFAULTS, ...(b || {}) }; }
export const getBot = () => BOT;

const STYLE = {
  singkat: 'Jawab sangat singkat (1-2 kalimat).',
  normal: '',
  detail: 'Jelaskan lebih rinci dengan contoh kalimat Jepang beserta romaji.'
};

export async function getMe(uid) {
  let until = 0, pending = false;
  try { const s = await getDoc(doc(db, 'subs', uid)); until = s.exists() ? (s.data().until || 0) : 0; } catch { }
  try {
    const q = await getDocs(query(collection(db, 'requests'), where('uid', '==', uid), where('status', '==', 'pending')));
    pending = !q.empty;
  } catch { }
  return { active: until > Date.now(), until, pending };
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

export async function startSession(uid, level, active, freeDaily) {
  if (active) return { ok: true, active: true };
  if (level === 'pro') return { ok: false, reason: 'pro' };
  const ref = doc(db, 'usage', uid);
  try {
    const s = await getDoc(ref);
    const day = today();
    const n = s.exists() && s.data().day === day ? (s.data().n || 0) : 0;
    if (n >= freeDaily) return { ok: false, reason: 'limit', freeDaily };
    await setDoc(ref, { day, n: n + 1 });
  } catch { /* Firestore belum disiapkan: tetap izinkan belajar */ }
  return { ok: true, active: false };
}

export async function subscribe({ uid, email, name, plan }) {
  const cfg = await getConfig();
  const price = cfg.prices[plan];
  const code = 100 + Math.floor(Math.random() * 900); // kode unik agar admin mudah mencocokkan transfer
  const amount = price + code;
  await addDoc(collection(db, 'requests'), {
    uid, email: String(email || ''), name: String(name || ''), plan, amount, code,
    status: 'pending', createdAt: Date.now()
  });
  return { amount, gopay: cfg.gopay };
}

// json=true dipakai untuk membuat materi (tidak dipengaruhi persona); selain itu memakai pengaturan bot admin
export async function chat(messages, json, model) {
  const msgs = messages.slice(-30).map(m => ({
    role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
    content: String(m.content).slice(0, 4000)
  }));
  if (!json) {
    const extra = [BOT.persona, STYLE[BOT.style]].filter(Boolean).join(' ');
    if (extra) {
      const i = msgs.findIndex(m => m.role === 'system');
      if (i >= 0) msgs[i].content += ' ' + extra; else msgs.unshift({ role: 'system', content: extra });
    }
  }
  const body = {
    model: model || (json ? GROQ_MODEL : (BOT.model || GROQ_MODEL)),
    messages: msgs,
    temperature: json ? 0.8 : Number(BOT.temperature) || 0.7,
    max_tokens: json ? 3000 : (Number(BOT.maxTokens) || 500)
  };
  if (json) body.response_format = { type: 'json_object' };
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GROQ_KEY}` },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Groq ${r.status}: ${data?.error?.message || 'error'}`);
  return data.choices?.[0]?.message?.content || '';
}

/* ======================= BELAJAR BARENG (ruang) ======================= */
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa huruf/angka yang mirip (O/0, I/1/L)
export const newCode = () => Array.from({ length: 6 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
export const normCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const fmtCode = c => c.slice(0, 3) + '-' + c.slice(3);

export async function createRoom({ uid, name, level }) {
  for (let i = 0; i < 6; i++) {
    const code = newCode(), ref = doc(db, 'rooms', code);
    let taken = false;
    try { taken = (await getDoc(ref)).exists(); } catch { }
    if (taken) continue;
    const now = Date.now();
    await setDoc(ref, {
      host: uid, hostName: name, level, createdAt: now,
      joinAt: now + 10000, endsAt: 0, phase: 'lobby', idx: 0, content: ''
    });
    return code;
  }
  throw new Error('Gagal membuat kode ruang, coba lagi.');
}

export async function findRoom(code) {
  const s = await getDoc(doc(db, 'rooms', code));
  if (!s.exists()) return null;
  return s.data();
}
