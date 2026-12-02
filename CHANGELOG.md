# Changelog

Semua perubahan penting pada OurinAI akan dicatat di file ini.

---

## [Unreleased]

### MC Bridge v2

- Autentikasi token Bearer + opsi HMAC-SHA256 (`MC_BRIDGE_SECRET`).
- Rate limit per IP (`MC_BRIDGE_RATE_LIMIT`), dedupe event berbasis `id`.
- Retry command otomatis maksimal 3 kali bila plugin tidak mengirim hasil.
- Event join/leave kini mendukung `world`, koordinat, ping, dan durasi sesi
  otomatis bila plugin tidak mengirim `sessionSeconds`.
- Endpoint baru `GET /api/minecraft/status` untuk status + statistik.
- Statistik bridge, graceful shutdown, dan rename grup yang di-debounce.
- Command WhatsApp baru: `.server ping|stats|endpoint|token`; `.mc bridge`.
- Diagnostik auth: panel menampilkan jumlah auth gagal + fingerprint token plugin,
  `.server token show` (chat pribadi owner) untuk menyalin token, dan plugin
  mencatat penolakan 401/403 ke console.
- Plugin v2.2.0: trim token/secret, `/meonbridge token|url|ping`, fingerprint
  token di `/meonbridge status`, dan heartbeat maksimal 60 detik.

### Deploy Google Cloud

- Kit deploy GCE e2-micro Always Free di `deploy/gcp/` (deploy, sync, update,
  bootstrap, systemd, firewall IAP).
- Panduan `docs/DEPLOY_GCP.md`.
- Plugin Java referensi `deploy/mc-plugin-java/` dan kontrak API
  `docs/MC_BRIDGE_API.md`.
- `scripts/patch-voip-memory.js` sekarang idempotent (aman dijalankan ulang).
- SIGINT/SIGTERM menutup bridge dan menyimpan database sebelum keluar.

### Fitur Baru

- `!tourl` — upload gambar/video/file ke hosting gratis (catbox.moe dengan fallback litterbox, qu.ax, uguu.se, tmpfiles.org) dan membalas URL.
- `!togif` — stiker animasi atau video menjadi GIF.
- `!toimg` dan `!tovideo` diperbarui untuk stiker animasi/GIF.
- `!xnxx <url>` — unduh video XNXX (premium).
- `!xnxxsearch <kata kunci>` — pencarian XNXX (premium, 18+).
- `!addprem` / `!delprem` / `!listprem` — kelola premium user lewat command; status tersimpan di database.

---

## [1.2.0] - 2025-12-24

### Fitur Baru

**Sistem Auto Backup**
- Database dibackup otomatis setiap 24 jam
- Backup lama dihapus otomatis setelah 7 hari
- Folder backup terpisah di `backups/`
- Bisa restore dari backup kapan saja

**Sistem Auto Reconnect**
- Bot otomatis reconnect jika koneksi terputus
- Menggunakan exponential backoff (delay bertambah)
- Maksimal 10 percobaan reconnect
- Log yang jelas untuk setiap percobaan

**Sistem Welcome/Goodbye Modular**
- Plugin terpisah: `welcome.js` dan `goodbye.js`
- Pesan welcome yang heboh dengan dekorasi
- Toggle on/off per grup dengan `.welcome on/off`
- Full contextInfo dengan thumbnail dan newsletter

**Konfigurasi Disederhanakan**
- `config.js` lebih mudah dibaca dan dipahami
- Mode bot hanya 2: `self` dan `public`
- Bagian wajib diubah ditandai dengan jelas
- Komentar detail dalam bahasa Indonesia

### Perubahan

- Mode bot disederhanakan: `group` dan `private` dihapus
- `self` mode sekarang cek `fromMe` bukan hanya owner
- Handler groupHandler menggunakan fungsi modular dari plugin
- Package.json version: 1.1.0 → 1.2.0

### File Baru
- `src/lib/reconnect.js` - Auto reconnect system
- `src/lib/backup.js` - Auto backup system
- `plugins/group/welcome.js` - Welcome message modular
- `plugins/group/goodbye.js` - Goodbye message modular

### File Diubah
- `config.js` - Disederhanakan dan ditata ulang
- `index.js` - Integrasi backup dan reconnect
- `src/handler.js` - Modular welcome/goodbye, simplified mode check

---

## [1.1.0] - 2025-12-23

### Fitur Baru

**Integrasi LowDB**
- Migrasi dari custom JSON ke LowDB
- Realtime synchronization
- Async initialization

**LID Mapping**
- Konversi otomatis @lid ke nomor telepon
- Support untuk mentions dan quoted messages
- Helper functions di `lidHelper.js`

**Auto-Owner Detection**
- Nomor bot otomatis terdeteksi saat koneksi
- Ditambahkan ke daftar owner secara otomatis

**Self Mode**
- Command `.self on/off` untuk toggle
- Hanya bot sendiri yang bisa akses saat aktif

**Scheduler System**
- Reset limit harian jam 00:00
- Scheduled messages dengan `.schedule`
- Persistent storage untuk jadwal

**EXIF + FFmpeg Integration**
- Sticker dengan metadata lengkap
- Video to WebP dengan contain mode
- node-webpmux untuk EXIF injection

### Dependencies Ditambahkan
- `lowdb@^7.0.1`
- `node-webpmux@^3.2.1`

---

## [1.0.0] - Rilis Awal

### Fitur

- Multi-device WhatsApp connection
- Sistem plugin modular dengan hot-reload
- Anti-spam dan anti-call protection
- Welcome/leave messages untuk group
- Owner, premium, dan banned user management
- Command limits dan cooldowns
- Multiple operating modes
- Custom logger dengan tema futuristik

### Plugins Awal
- **main**: menu, ping, runtime, infobot, owner
- **owner**: broadcast, listowner, listprem, setmode
- **utility**: profile, sticker
- **fun**: dice, flip
