// Konfigurasi JapaneseCall (versi statis untuk GitHub Pages)
// Catatan: karena tidak ada server, key Groq ini terlihat oleh siapa pun yang membuka web.
export const GROQ_KEY = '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';
export const GROQ_MODEL = 'llama-3.3-70b-versatile';

// Jatah sesi gratis per hari (bisa diubah admin lewat Firestore: settings/main.freeDaily)
export const FREE_PER_DAY = 2;

// Nilai awal sebelum admin mengatur harga
export const DEFAULTS = {
  prices: { monthly: 29000, yearly: 290000 },
  gopay: '+6288274355733'
};

// Akun admin (dibuat otomatis saat pertama kali login di /admin.html dengan password di bawah)
export const ADMIN_EMAIL = 'admin@japanesecall.app';
export const ADMIN_PASSWORD = 'admin2026';

// Durasi satu sesi belajar (menit) — dihitung sejak Sensei bergabung
export const LESSON_MINUTES = 10;

// Pengaturan awal bot Sensei (bisa diubah admin di /admin.html)
export const BOT_DEFAULTS = {
  name: 'Sensei',
  model: GROQ_MODEL,
  temperature: 0.7,
  maxTokens: 500,
  style: 'normal',   // singkat | normal | detail
  persona: ''        // instruksi tambahan dari admin
};
