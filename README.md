# JapaneseCall

Kelas bahasa Jepang bergaya video call (Zoom) dengan **Sensei AI**.

- Login Firebase (email/password + Google) dengan **username** agar Sensei memanggil namamu
- Level: **Pemula** (dari 0), **Standar** (kaiwa + kosakata), **Pro** (kanji, khusus Premium)
- Gabung kelas → 10 detik kemudian Sensei bergabung → slide materi → *"Latihan soal akan muncul di layarmu"* → tangan menarik slide 10 soal → tangan mendorong slide → Sensei mengoreksi
- Langganan dibayar ke GoPay; harga, nomor GoPay, dan persetujuan diatur di `/admin.html`
- API key Groq hanya di server (`.env`), tidak pernah dikirim ke browser

## Menjalankan

```bash
npm install
cp .env.example .env      # lalu isi GROQ_API_KEY dan ADMIN_PASSWORD
npm start
```

Buka http://localhost:3000 — admin di http://localhost:3000/admin.html

## Setup Firebase (sekali saja)

Di Firebase Console → proyek `f-education-139c4`:
1. **Authentication → Sign-in method**: aktifkan *Email/Password* dan *Google*.
2. **Authentication → Settings → Authorized domains**: tambahkan domain tempat web ini di-host (`localhost` sudah ada).

## Deploy

Aplikasi ini butuh server Node.js (bukan GitHub Pages). Cocok di Render, Railway, Fly.io, atau VPS.
Set environment variable `GROQ_API_KEY`, `ADMIN_PASSWORD`, `GROQ_MODEL`, `FREE_SESSIONS_PER_DAY` di dashboard hosting.
Data langganan tersimpan di `data/db.json` — gunakan persistent disk di hosting.
