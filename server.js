import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '100kb' }));

const PORT = process.env.PORT || 3000;
const GROQ_KEY = process.env.GROQ_API_KEY;
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin2026';
const FREE_DAILY = Number(process.env.FREE_SESSIONS_PER_DAY || 2);

// ---------- database sederhana (file JSON) ----------
const DB_FILE = path.join(__dirname, 'data', 'db.json');
const defaults = () => ({
  settings: { prices: { monthly: 29000, yearly: 290000 }, gopay: '+6288274355733' },
  requests: [],
  subs: {},
  usage: {}
});
function load() {
  try { return { ...defaults(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; }
  catch { return defaults(); }
}
function save(db) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// ---------- rate limit ringan ----------
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const k = req.ip + req.path;
    const now = Date.now();
    const arr = (hits.get(k) || []).filter(t => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: 'Terlalu banyak permintaan, coba sebentar lagi.' });
    arr.push(now); hits.set(k, arr); next();
  };
}

// ---------- publik ----------
app.get('/api/config', (req, res) => {
  const { prices, gopay } = load().settings;
  res.json({ prices, gopay, freeDaily: FREE_DAILY });
});

app.get('/api/me', (req, res) => {
  const uid = String(req.query.uid || '');
  const db = load();
  const until = db.subs[uid]?.until || 0;
  const pending = db.requests.some(r => r.uid === uid && r.status === 'pending');
  res.json({ active: until > Date.now(), until, pending });
});

app.post('/api/session/start', (req, res) => {
  const { uid, level } = req.body || {};
  if (!uid || typeof uid !== 'string') return res.status(400).json({ ok: false, reason: 'bad' });
  const db = load();
  const active = (db.subs[uid]?.until || 0) > Date.now();
  if (!active) {
    if (level === 'pro') return res.json({ ok: false, reason: 'pro' });
    const day = new Date().toISOString().slice(0, 10);
    const u = db.usage[uid];
    const n = u?.day === day ? u.n : 0;
    if (n >= FREE_DAILY) return res.json({ ok: false, reason: 'limit', freeDaily: FREE_DAILY });
    db.usage[uid] = { day, n: n + 1 };
    save(db);
  }
  res.json({ ok: true, active });
});

app.post('/api/subscribe', limit(10, 60_000), (req, res) => {
  const { uid, email, name, plan } = req.body || {};
  if (!uid || !['monthly', 'yearly'].includes(plan)) return res.status(400).json({ error: 'Data tidak valid' });
  const db = load();
  const price = db.settings.prices[plan];
  const code = 100 + Math.floor(Math.random() * 900); // kode unik supaya admin mudah mencocokkan transfer
  const reqItem = {
    id: crypto.randomUUID(), uid, email: String(email || ''), name: String(name || ''),
    plan, amount: price + code, code, status: 'pending', createdAt: Date.now()
  };
  db.requests = db.requests.filter(r => !(r.uid === uid && r.status === 'pending'));
  db.requests.push(reqItem);
  save(db);
  res.json({ id: reqItem.id, amount: reqItem.amount, gopay: db.settings.gopay });
});

// ---------- proxy Groq (API key tidak pernah dikirim ke browser) ----------
app.post('/api/chat', limit(40, 60_000), async (req, res) => {
  if (!GROQ_KEY) return res.status(500).json({ error: 'GROQ_API_KEY belum diisi di .env' });
  const { messages, json } = req.body || {};
  if (!Array.isArray(messages) || messages.length > 30) return res.status(400).json({ error: 'messages tidak valid' });
  try {
    const body = {
      model: GROQ_MODEL,
      messages: messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: String(m.content).slice(0, 4000) })),
      temperature: json ? 0.8 : 0.7,
      max_tokens: json ? 3000 : 500
    };
    if (json) body.response_format = { type: 'json_object' };
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GROQ_KEY}` },
      body: JSON.stringify(body)
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data?.error?.message || 'Groq error' });
    res.json({ text: data.choices?.[0]?.message?.content || '' });
  } catch (e) {
    res.status(502).json({ error: 'Gagal menghubungi Groq' });
  }
});

// ---------- admin ----------
const tokens = new Map();
function adminOnly(req, res, next) {
  const t = req.get('x-admin-token');
  const exp = tokens.get(t);
  if (!exp || exp < Date.now()) return res.status(401).json({ error: 'Belum login admin' });
  next();
}

app.post('/api/admin/login', limit(8, 60_000), (req, res) => {
  const a = Buffer.from(String(req.body?.password || ''));
  const b = Buffer.from(ADMIN_PASSWORD);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok) return res.status(401).json({ error: 'Password salah' });
  const token = crypto.randomBytes(24).toString('hex');
  tokens.set(token, Date.now() + 6 * 3600_000);
  res.json({ token });
});

app.get('/api/admin/data', adminOnly, (req, res) => {
  const db = load();
  const subs = Object.entries(db.subs).map(([uid, s]) => ({ uid, ...s }));
  res.json({ settings: db.settings, requests: db.requests.slice().reverse(), subs });
});

app.post('/api/admin/settings', adminOnly, (req, res) => {
  const { monthly, yearly, gopay } = req.body || {};
  const db = load();
  if (Number(monthly) > 0) db.settings.prices.monthly = Math.round(Number(monthly));
  if (Number(yearly) > 0) db.settings.prices.yearly = Math.round(Number(yearly));
  if (typeof gopay === 'string' && gopay.trim()) db.settings.gopay = gopay.trim();
  save(db);
  res.json({ ok: true, settings: db.settings });
});

app.post('/api/admin/approve', adminOnly, (req, res) => {
  const db = load();
  const r = db.requests.find(x => x.id === req.body?.id);
  if (!r || r.status !== 'pending') return res.status(404).json({ error: 'Permintaan tidak ditemukan' });
  const days = r.plan === 'yearly' ? 365 : 30;
  const base = Math.max(Date.now(), db.subs[r.uid]?.until || 0);
  db.subs[r.uid] = { until: base + days * 86400_000, email: r.email, name: r.name, plan: r.plan };
  r.status = 'approved'; r.decidedAt = Date.now();
  save(db);
  res.json({ ok: true });
});

app.post('/api/admin/reject', adminOnly, (req, res) => {
  const db = load();
  const r = db.requests.find(x => x.id === req.body?.id);
  if (!r || r.status !== 'pending') return res.status(404).json({ error: 'Permintaan tidak ditemukan' });
  r.status = 'rejected'; r.decidedAt = Date.now();
  save(db);
  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => console.log(`JapaneseCall jalan di http://localhost:${PORT}`));
