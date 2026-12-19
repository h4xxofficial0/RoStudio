# RoStudio — Netlify Functions + Netlify Blobs + Android + Studio Bridge

## Penting sebelum deploy

1. Ganti `https://rostudio-mcp.netlify.app` pada `android/MainActivity.java` dan `studio-plugin/RoStudioBridge.plugin.lua` dengan domain Netlify milikmu.
2. Deploy folder ini ke Netlify. Build command kosong; publish directory `.`.
3. Atur environment variables di Netlify:
   - `ROBLOX_CLIENT_ID` = client ID OAuth RoStudio.
   - `ROBLOX_CLIENT_SECRET` = client secret dari Roblox (jangan kirim ke siapa pun dan jangan taruh di APK/Git).
   - `ROBLOX_REDIRECT_URI` = `https://rostudio-mcp.netlify.app/.netlify/functions/oauth-callback`.
   - `ROBLOX_OAUTH_SCOPES` = `openid profile` (identitas saja; tambahkan scope Open Cloud yang memang sudah diaktifkan/diizinkan aplikasi bila diperlukan).
   - `ROBLOX_API_KEY` = API key Open Cloud yang dibuat di Creator Dashboard.
   - `TOKEN_ENCRYPTION_KEY` = base64 dari 32 byte acak. Contoh generate: `openssl rand -base64 32`.
   - `ALLOWED_UNIVERSE_ID` = opsional tetapi sangat disarankan; membatasi operasi Open Cloud ke satu universe.
4. Pada Roblox OAuth Credentials, daftarkan redirect HTTPS Netlify di atas. Setelah callback sukses, backend mengalihkan ke `rostudio://oauth/callback` untuk membuka APK.
5. Android package: `com.Ro.Studio`. Tambahkan permission dan intent-filter dari `android/AndroidManifest-snippet.xml`.
6. Impor `studio-plugin/RoStudioBridge.plugin.lua` sebagai plugin Script di Roblox Studio. Ganti endpoint Netlify, lalu isi Device ID dan Pair Token yang ditampilkan APK pada Settings/Studio Bridge.

## Endpoint

- `/.netlify/functions/api?r=/health`
- `/.netlify/functions/api?r=/auth/register` (POST)
- `/.netlify/functions/api?r=/mcp` (POST + Bearer token)
- `/.netlify/functions/oauth-start` (redirect ke Roblox OAuth)
- `/.netlify/functions/oauth-callback` (callback HTTPS Roblox)

## Batas kemampuan dan keamanan

- Login OAuth pada contoh ini memverifikasi identitas Roblox dan menyimpan token OAuth terenkripsi di Netlify Blobs. Akses Open Cloud pada contoh ini tetap memakai `ROBLOX_API_KEY` milik backend, bukan token OAuth user. Jangan menganggap login identitas otomatis memberi izin Open Cloud.
- `run_luau` berjalan headless melalui Open Cloud, bukan pada sesi Studio live. Roblox menyatakan perubahan DataModel pada task tidak otomatis dipersistenkan; plugin Bridge dipakai untuk perintah Studio live yang didukung (contoh saat ini: membuat Part).
- Plugin hanya menjalankan daftar aksi yang diizinkan, bukan mengeksekusi Luau arbitrer dari internet.
- Ini starter project yang perlu diuji di akun Netlify/Roblox milikmu. Tambahkan rate limit, pembatasan origin, audit log, validasi izin universe, dan alur revoke sebelum distribusi publik.
- Netlify Blobs cocok untuk penyimpanan key-value sederhana, tetapi bukan database relasional/transaksi. Queue contoh ini untuk penggunaan ringan, bukan sistem antrean ber-volume tinggi.
