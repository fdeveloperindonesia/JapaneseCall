// Pengganti server.js: semua logika langsung dari browser (Firestore + Groq)
import { db, doc, getDoc, setDoc, addDoc, collection, query, where, getDocs } from './firebase.js';
import { GROQ_KEY, GROQ_MODEL, FREE_PER_DAY, DEFAULTS } from './config.js';

export async function getConfig() {
  let d = {};
  try { const s = await getDoc(doc(db, 'settings', 'main')); if (s.exists()) d = s.data(); } catch { }
  return {
    prices: { ...DEFAULTS.prices, ...(d.prices || {}) },
    gopay: d.gopay || DEFAULTS.gopay,
    freeDaily: Number(d.freeDaily) > 0 ? Number(d.freeDaily) : FREE_PER_DAY
  };
}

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

export async function chat(messages, json, model) {
  const body = {
    model: model || GROQ_MODEL,
    messages: messages.slice(-30).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
      content: String(m.content).slice(0, 4000)
    })),
    temperature: json ? 0.8 : 0.7,
    max_tokens: json ? 3000 : 500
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
