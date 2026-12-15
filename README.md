# JapaneseCall (versi statis untuk GitHub Pages)

Kelas bahasa Jepang bergaya Zoom dengan Sensei AI. Tanpa server: login & data memakai Firebase (Auth + Firestore), AI memakai Groq langsung dari browser.

## Pasang di GitHub Pages
1. Upload **semua isi** zip ini ke root repo (`index.html` harus ada di paling atas repo, bukan di dalam folder).
2. Repo → Settings → Pages → Source: `Deploy from a branch` → branch `main`, folder `/ (root)`.

## Setup Firebase (sekali saja)
Firebase Console → proyek `f-education-139c4`:
1. **Authentication → Sign-in method**: aktifkan *Email/Password* dan *Google*.
2. **Authentication → Settings → Authorized domains**: tambahkan `fdeveloperindonesia.github.io`.
3. **Firestore Database → Create database** (production mode, lokasi bebas), lalu tab **Rules** → tempel isi `firestore.rules` → Publish.
4. Buka `/admin.html` dan login dengan password `admin2026` **secepatnya** — login pertama membuat akun admin (`admin@japanesecall.app`).

## Halaman
- `/` — login, dashboard, kelas Sensei
- `/admin.html` — atur harga, nomor GoPay, jatah gratis, dan setujui langganan

## Catatan keamanan
- Key Groq ada di `config.js` sehingga terlihat publik. Kalau disalahgunakan/di-revoke, buat key baru, atau pindahkan pemanggilan Groq ke proxy (mis. Cloudflare Worker).
- Jatah sesi gratis dicek di sisi browser, jadi bisa diakali oleh pengguna yang paham teknis. Hak langganan/admin dilindungi Firestore Rules.
