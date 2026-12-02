# Meon Bot (`Meon-Botz`)

Bot WhatsApp modular berbasis **Ourin-MD** dan **`@rexxhayanasi/elaina-baileys`**. Berisi **93 command** untuk downloader, pencarian, info, game, alat grup, stiker/konversi, kontrol owner, Clash of Clans, berita Minecraft, dan bridge server Minecraft dua arah.

- Runtime: **Node.js 20+**, CommonJS
- Versi bot: **2.0.0**
- Author: **MeonRDT**
- Plugin server: **MeonMCBridge 2.2.0** (Java 17, Paper/Spigot 1.20+)
- Link CurseForge plugin: **<LINK_CURSEFORGE_ANDA>** *(isi setelah plugin diunggah)*

> Bot ini memakai akun WhatsApp pribadi. Jalankan hanya satu instance dengan folder sesi yang sama, dan jangan pernah membagikan folder `sesi/`, `.env`, atau kredensial API.

## Daftar isi

- [Fitur](#fitur)
- [Kebutuhan](#kebutuhan)
- [Instalasi](#instalasi)
- [Panduan instalasi lengkap](docs/INSTALL.md)
- [Konfigurasi `.env`](#konfigurasi-env)
- [Daftar command](#daftar-command)
- [Clash of Clans](#clash-of-clans)
- [Minecraft dan MeonMCBridge](#minecraft-dan-meonmcbridge)
- [Deploy 24/7](#deploy-247)
- [Keamanan](#keamanan)
- [Troubleshooting](#troubleshooting)
- [Struktur proyek](#struktur-proyek)

## Fitur

### Downloader dan media
TikTok, YouTube (video/audio), Instagram, Facebook, X/Twitter, dan situs yang didukung yt-dlp. Ada pencarian YouTube, pemutar audio, upload media ke hosting publik, serta command XNXX khusus premium.

### Pencarian dan profil
Cari di YouTube, TikTok, Instagram, Facebook, X, GitHub, atau web. Lihat profil publik TikTok, YouTube, X, GitHub, Facebook, dan Instagram.

### Informasi harian
Cuaca dan prakiraan 3 hari dari Open-Meteo, gempa terbaru BMKG, dan jadwal kuliah dengan pengingat otomatis.

### Game
Game cepat (slot, dadu, koin, suit) dan **9 mini app HTML interaktif** di WhatsApp: catur, Dino Run, Flappy Bird, KJZO, Pinzo, Pixzo, Tic Tac Toe, Zonic, dan Zonic V2.

### Alat grup
Tambah/kick/promote/demote anggota, buka/tutup grup, tag semua, hidetag, welcome/goodbye, anti-link/anti-virus, info grup, link undangan, set nama/deskripsi, dan auto-join.

### Stiker dan konversi
Stiker gambar/video, teks transparan, Brat statis/animasi, meme, ubah watermark, stiker ke gambar/GIF/video, video/audio ke MP3, audio ke voice note, dan voice note + stiker audio premium.

### Owner dan keamanan
Broadcast, premium user, self/public/group mode, mute per grup, scheduled message, channel forwarding, daftar owner, dan **AI Call Mode** untuk menolak panggilan atau menjawab panggilan dengan AI teks/voice note.

### Clash of Clans
Tracker **read-only** untuk clan, member, war, CWL, raid, donasi, leaderboard, member pasif, profil player, berita, dan event. Bisa mengirim notifikasi otomatis ke grup/owner.

### Minecraft
Berita resmi Minecraft otomatis, monitoring server, daftar player online, chat dua arah, eksekusi command console dari WhatsApp, notifikasi join/leave, status panel grup, serta command `/wa <pesan>` dari dalam game.

### Utilitas pesan
`.rvo` membuka media view-once dari cache lokal. Media baru akan di-cache saat diterima; media lama yang sudah benar-benar dibuka atau sudah 404 tidak dapat dipulihkan.

## Kebutuhan

Wajib:

- **Node.js 20+** dan npm
- **Git**
- Akun WhatsApp untuk pairing code
- Koneksi internet

Sangat disarankan:

- **ffmpeg** — stiker, konversi audio/video, voice note, Brat, dll.
- **python3** — menjalankan `bin/yt-dlp` bawaan repo untuk downloader YouTube
- **yt-dlp** sistem (opsional, alternatif dari `bin/yt-dlp`)

Opsional:

- **VPS Linux** untuk operasi 24/7
- **JDK 17 + Maven** jika membangun MeonMCBridge dari source
- **Token Clash of Clans** dengan IP publik bot yang di-whitelist
- **Server Paper/Spigot 1.20+** untuk MeonMCBridge

Cek kesiapan environment:

```bash
npm run doctor
```

## Instalasi

Panduan lengkap termasuk Termux, Linux/VPS, Docker, update, backup, dan troubleshooting ada di [`docs/INSTALL.md`](docs/INSTALL.md).

### Linux / Ubuntu / Debian / VPS

```bash
sudo apt update
sudo apt install -y git curl ffmpeg python3
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

git clone https://github.com/Meon-XD/Meon-Botz.git
cd Meon-Botz
npm install
cp .env.example .env
nano .env
npm run doctor
npm start
```

> Jika Node.js bawaan distro sudah >= 20, paket `nodejs npm` dari distro bisa dipakai.

### Termux (Android)

```bash
pkg update && pkg upgrade -y
pkg install -y nodejs-lts git ffmpeg python
git clone https://github.com/Meon-XD/Meon-Botz.git
cd Meon-Botz
npm install --omit=optional
cp .env.example .env
nano .env
npm run doctor
npm start
```

Catatan Termux:

- Pastikan `node -v` menampilkan **v20+**.
- `ffmpeg` wajib untuk fitur stiker/audio/video.
- Repo sudah menyertakan `bin/yt-dlp`; `python` dipakai untuk menjalankannya jika `yt-dlp` sistem tidak tersedia. Bisa juga pasang `pkg install -y yt-dlp`.
- Jika `npm install` gagal karena paket native, coba `pkg install -y clang make pkg-config` lalu ulangi `npm install --omit=optional`.
- Untuk jalan lama, gunakan `tmux`/`screen`; VPS tetap lebih stabil untuk 24/7.
- Simpan folder `sesi/` dan `.env` dengan aman; jangan di-backup ke repo publik.

### Pairing dan sesi

Saat pertama dijalankan tanpa sesi, bot meminta **pairing code** untuk `BOT_NUMBER`. Setelah tersambung, kredensial disimpan di `sesi/` dan pairing tidak diminta lagi.

Development:

```bash
npm run dev
```

Hanya jalankan satu instance. Bot memakai lock `storage/bot.lock`; instance kedua akan berhenti otomatis untuk mencegah konflik sesi WhatsApp (`440`).

Untuk pairing ulang: hentikan bot, hapus folder `sesi/`, lalu jalankan lagi.

## Konfigurasi `.env`

Minimal:

```env
OWNER_NUMBER=6281234567890
OWNER_NAME=MeonRDT
BOT_NUMBER=6281234567890
BOT_PREFIX=!,.
SESSION_PATH=./sesi
DEFAULT_CITY=Jakarta
```

Contoh lengkap dengan nilai samaran tersedia di [`.env.example`](.env.example). Jangan memakai token asli di file contoh.

| Variabel | Keterangan |
| --- | --- |
| `OWNER_NUMBER` | Nomor owner; pisahkan dengan koma jika lebih dari satu |
| `OWNER_NAME` | Nama owner |
| `BOT_NUMBER` | Nomor bot untuk pairing code |
| `BOT_PREFIX` | Prefix command (default `!,.`) |
| `SESSION_PATH` | Folder sesi WhatsApp |
| `DATABASE_PATH` | Folder database lowdb |
| `BACKUP_DIR` | Folder backup |
| `PREMIUM_USERS` | Nomor premium awal, pisahkan dengan koma |
| `BANNED_USERS` | Nomor yang dibanned |
| `COMMAND_COOLDOWN` | Cooldown default command (detik) |
| `OWNER_BYPASS_COOLDOWN` | `true` agar owner melewati cooldown |
| `DEFAULT_CITY` | Kota default `!cuaca` |
| `JADWAL_ENABLED` | Aktif/nonaktif pengingat jadwal |
| `JADWAL_TIMEZONE` | Zona waktu jadwal (default `Asia/Makassar`) |
| `JADWAL_REMINDER_MINUTES` | Pengingat sebelum jadwal |
| `LOGO_URL` / `THUMBNAIL_URL` | Thumbnail menu HTTPS |
| `LOGO_FILE` | Thumbnail lokal |
| `SOURCE_URL` | Sumber/website yang tampil di info bot |
| `DOWNLOAD_MAX_MB` | Batas ukuran downloader |
| `YTDLP_PATH` | Path yt-dlp alternatif |
| `YTDLP_COOKIES` / `YTDLP_COOKIES_B64` | Cookies untuk konten yang butuh login |
| `YTDLP_YOUTUBE_CLIENT` | Urutan client YouTube yt-dlp |
| `SCRIPTMIND_ENDPOINT` | Resolver media YouTube utama |
| `PYTHON` / `FFMPEG_PATH` | Binary Python/ffmpeg |
| `FONT_PATH` / `FONT_BOLD_PATH` | Font stiker teks |
| `SEARX_URLS` | Instance SearXNG, pisahkan dengan koma |
| `MEDIA_HOST_MAX_MB` / `MEDIA_HOST_TIMEOUT_MS` | Batas upload `!tourl` |
| `XNXX_MAX_MB`, `XNXX_BASE_URL`, `XNXX_TIMEOUT_MS` | Konfigurasi XNXX |
| `RVO_CACHE_TTL_MS` | Umur cache view-once (default 7 hari) |
| `RVO_CACHE_MAX_MB` / `RVO_CACHE_TOTAL_MB` | Batas cache view-once |
| `MC_BRIDGE_TOKEN` | Token wajib plugin Minecraft |
| `MC_BRIDGE_SECRET` | Opsional; aktifkan HMAC-SHA256 |
| `MC_BRIDGE_PORT` | Port HTTP bridge (default 3000/`PORT`) |
| `MC_BRIDGE_RATE_LIMIT` | Batas request per IP per menit |
| `MC_PUBLIC_URL` | URL publik bridge |
| `MC_GROUP_JID` | Grup default notifikasi Minecraft |
| `MC_NEWS_URL` / `MC_NEWS_INTERVAL_MINUTES` | Sumber dan interval berita Minecraft |
| `COC_API_TOKEN` | JWT API resmi Clash of Clans |
| `COC_CLAN_TAG` | Clan tag default |
| `COC_NEWS_URL` / `COC_NEWS_INTERVAL_MINUTES` | Berita Clash of Clans |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | Konfigurasi AI Call Mode |
| `AI_STT_MODEL`, `AI_TTS_MODEL`, `AI_VOICE` | Speech-to-text/text-to-speech |
| `CALL_MODE` | Mode panggilan awal |
| `WEBSITE_UPLOAD_API_URL`, `WEBSITE_UPLOAD_SECRET` | Upload website |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Storage upload |

## Daftar command

Prefix default `!` dan `.`. Tanda akses: **Owner**, **Premium**, **Grup**, **Admin**, **Bot admin**.

### Downloader (3)

| Command | Fungsi | Akses |
| --- | --- | --- |
| `download` (`tiktok`, `youtube`, `ytmp4`, `instagram`, `facebook`, `twitter`, `dl`) | Unduh media dari TikTok, YouTube, Instagram, Facebook, X, dan yt-dlp | Semua |
| `play` | Cari satu video YouTube lalu kirim audionya | Semua |
| `xnxx` | Unduh video XNXX (18+) | Premium |

### Fun (4)

| Command | Fungsi |
| --- | --- |
| `dadu [sisi]` | Lempar dadu |
| `koin` | Lempar koin |
| `slot` | Main slot |
| `suit batu\|gunting\|kertas` | Batu gunting kertas |

### Game (9)

Semua berupa mini app HTML interaktif; tambahkan `web` untuk membuka versi web.

| Command | Fungsi |
| --- | --- |
| `catur` | Catur mini |
| `dinorun` | Dino runner |
| `flappy` | Flappy Bird |
| `kjzo` | Chase runner bertema VEMZO |
| `pinzo` | Piano 7 tuts |
| `pixzo` | Labirin piksel |
| `xozo` | Tic Tac Toe melawan robot |
| `zonic` | Petualangan kecepatan |
| `zonicv2` | Zonic dengan laser dan boss |

### Info (3)

| Command | Fungsi |
| --- | --- |
| `cuaca [kota]` | Cuaca dan prakiraan 3 hari |
| `gempa [jumlah]` | Gempa terbaru BMKG |
| `jadwal [hari\|status\|test]` | Jadwal kuliah dan pengingat otomatis |

### Main (5)

| Command | Fungsi |
| --- | --- |
| `menu` | Menu utama dan menu per kategori |
| `infobot` | Informasi lengkap bot |
| `owner` | Kontak owner |
| `ping` | Response time dan status |
| `runtime` | Uptime dan statistik |

### Pencarian dan stalker (4)

| Command | Fungsi | Akses |
| --- | --- | --- |
| `yts <kata kunci>` | Cari video YouTube | Semua |
| `search [platform] <kata kunci>` | Cari YouTube/TikTok/Instagram/Facebook/X/GitHub/web | Semua |
| `stalk <platform> <username>` | Profil publik media sosial | Semua |
| `xnxxsearch <kata kunci>` | Cari video XNXX (18+) | Premium |

### Grup (25)

| Command | Fungsi |
| --- | --- |
| `add` | Tambah anggota |
| `kick` | Keluarkan anggota |
| `promote` / `demote` | Jadikan/turunkan admin |
| `adminlist` | Daftar admin |
| `groupinfo` | Informasi grup |
| `cekidgc` | JID grup saat ini |
| `linkgroup` / `resetlink` | Lihat/reset link undangan |
| `open` / `close` | Buka/tutup grup |
| `setname` | Ubah nama grup |
| `setdesc` | Ubah deskripsi |
| `tagall` / `hidetag` | Mention semua anggota |
| `delete` | Hapus pesan yang di-reply |
| `welcome` / `goodbye` | Atur pesan sambutan/keluar |
| `antispam` | Anti-link, anti-virus, anti-virtext, dan hukuman |
| `setjoin` / `deljoin` / `listjoin` | Kelola target auto-join |
| `create` | Buat konfigurasi auto-join |
| `join` | Masuk ke grup auto-join |
| `leavegroup` | Bot keluar dari grup (Owner) |

### Owner (17)

Kategori plugin owner. `sendmsg` dan `sendwarn` dapat dipakai **premium di grup**; command kontrol owner lainnya khusus **owner**.

| Command | Fungsi |
| --- | --- |
| `broadcast <pesan>` | Broadcast ke user terdaftar |
| `setmode <public\|self\|group>` | Ubah mode bot |
| `self [on\|off]` | Hanya bot sendiri yang bisa mengakses |
| `mute` / `unmute` | Matikan/aktifkan bot pada grup |
| `listmute` | Daftar grup yang dimute |
| `addprem` / `delprem` / `listprem` | Kelola user premium |
| `listowner` | Daftar owner |
| `schedule <add\|list\|del\|status>` | Scheduled message |
| `setchforward` / `getchforward` / `resetchforward` | Tujuan pengiriman media |
| `sendmsg <pesan>` | Kirim chat ke server Minecraft |
| `sendwarn <pesan>` | Kirim warning/title ke semua player |
| `callmode` | Atur AI Call Mode (`reject`, AI teks, auto-reject + VN) |

### Alat dan stiker (18)

| Command | Fungsi | Akses |
| --- | --- | --- |
| `stext` | Teks menjadi stiker transparan | Semua |
| `brat` | Stiker Brat statis/animasi | Semua |
| `smeme` | Stiker meme atas\|bawah | Semua |
| `swm` | Ubah watermark stiker | Semua |
| `toimg` | Stiker menjadi gambar | Semua |
| `tovideo` | Stiker animasi menjadi MP4 | Semua |
| `togif` | Stiker/video menjadi GIF | Semua |
| `tomp3` | Video/audio menjadi MP3 | Semua |
| `tovn` | Audio/video menjadi voice note | Semua |
| `sa` | Stiker audio + voice note | Premium |
| `tourl` | Upload media ke hosting publik | Semua |
| `cskin` | Buat skinpack `.mcpack` dari foto skin | Semua |
| `rvo` | Buka media view-once | Semua |
| `cekidch` | Cek JID channel | Semua |
| `sendvn` / `sendvideo` / `sendch` | Kirim media ke channel | Owner |
| `upload` | Upload foto/file ke website PTI | Owner |

### Utility (5)

| Command | Fungsi | Akses |
| --- | --- | --- |
| `profile [@user]` | Profil user | Semua |
| `sticker` | Lihat bagian alat/stiker | Semua |
| `coc` | Clash of Clans read-only tracker | Semua/Owner |
| `mc` | Berita dan status Minecraft | Semua/Owner |
| `server` | Monitoring dan kontrol server Minecraft | Premium/Owner |

## Clash of Clans

`.coc` adalah tracker **read-only**. Bot tidak bisa menyerang, donasi, atau mengubah data clan.

Command lihat data:

```text
.coc status
.coc clan
.coc members
.coc war
.coc war belum|sudah|sisa|semua
.coc cwl
.coc raid
.coc events
.coc donasi
.coc leaderboard [donations|received|trophies|capital|attacks|raid|raidloot]
.coc inactive
.coc player <tag>
.coc news
```

Command owner:

```text
.coc set clan <tag>
.coc set group here
.coc set target group|owner|both
.coc set notify group|owner|news on|off
.coc set interval <menit>
.coc set activeinterval <menit>
.coc set newsinterval <menit>
.coc set inactive <hari>
.coc set warreminder <jam>
.coc on | .coc off | .coc poll | .coc reset
```

Setup:

1. Buat API token JWT di [developer.clashofclans.com](https://developer.clashofclans.com).
2. Whitelist **IP publik bot** pada token tersebut. Token akan gagal jika IP berubah.
3. Isi `COC_API_TOKEN` dan `COC_CLAN_TAG` di `.env`.
4. Jalankan `.coc set clan #TAG`, `.coc set group here` di grup tujuan, lalu `.coc on`.

Tanpa clan tag atau token yang valid, tracking tidak berjalan. Clan Games tidak tersedia di API resmi.

## Minecraft dan MeonMCBridge

Bot membuka HTTP bridge untuk plugin server. Plugin mengirim event join/leave/status dan polling command dari WhatsApp.

### Fitur Minecraft di bot

| Command | Fungsi |
| --- | --- |
| `.mc status` | Status notifikasi, grup, interval, dan bridge |
| `.mc news` | Berita resmi Minecraft terbaru |
| `.mc version` | Versi Minecraft terbaru |
| `.mc check` | Cek berita sekarang |
| `.mc set notif on\|off` | Aktifkan notifikasi otomatis (Owner) |
| `.mc set group here\|<jid>` | Grup tujuan berita (Owner) |
| `.mc set interval <menit>` | Interval cek berita, minimal 5 menit (Owner) |
| `.server status` | Ringkasan server dan bridge |
| `.server players` | Player online, world, koordinat, ping, health |
| `.server reply <nama> <pesan>` | Kirim pesan ke player |
| `.server chat on\|off` | Aktifkan pesan player dari game |
| `.server count on\|off` | Tampilkan jumlah player di nama grup |
| `.server commands` | Daftar command server |
| `.server ping` | Cek bridge dan heartbeat |
| `.server stats` | Statistik event/command |
| `.server endpoint` | URL endpoint plugin |
| `.server token` / `.server token show` | Fingerprint/token (show hanya chat pribadi owner) |
| `.server group` / `.server group off` | Set/hapus grup tujuan |
| `.server join on\|off` / `.server leave on\|off` | Notifikasi join/leave |
| `.server name <nama>` | Nama server |
| `.server panel on\|off` | Status server di nama grup |
| `.server rename on\|off` | Alias panel |
| `.server test join\|leave` | Tes notifikasi |
| `.server cmd <perintah>` | Jalankan command console |

`.sendmsg` mengirim chat ke server; `.sendwarn` mengirim title warning ke semua player.

### Endpoint bridge

Default port `3000` (atau `PORT`/`MC_BRIDGE_PORT`):

| Method | Path | Fungsi |
| --- | --- | --- |
| `GET` | `/health` | Health check tanpa token |
| `POST` | `/api/minecraft/event` | Event join/leave/status/player message |
| `GET` | `/api/minecraft/commands` | Plugin polling command |
| `POST` | `/api/minecraft/command-result` | Hasil command |
| `GET` | `/api/minecraft/status` | Status dan statistik (auth) |

Autentikasi:

- Semua endpoint kecuali `/health` dan `/` membutuhkan `Authorization: Bearer <MC_BRIDGE_TOKEN>` atau `X-MC-Token`.
- Jika `MC_BRIDGE_SECRET` diisi, request POST wajib menyertakan `X-MC-Timestamp` dan `X-MC-Signature`.
- Signature: `HMAC-SHA256(secret, timestamp + "." + rawBody)`, toleransi ±5 menit.
- Event dengan ID duplikat dalam 5 menit diabaikan.

Kontrak lengkap: [`docs/MC_BRIDGE_API.md`](docs/MC_BRIDGE_API.md).

### Instalasi plugin MeonMCBridge

Plugin: **MeonMCBridge 2.2.0** — [**<LINK_CURSEFORGE_ANDA>**](<LINK_CURSEFORGE_ANDA>)

1. Unduh `MeonMCBridge-2.2.0.jar` dari CurseForge atau build dari source.
2. Salin JAR ke folder `plugins/` server Paper/Spigot 1.20+.
3. Restart server.
4. Buka `plugins/MeonMCBridge/config.yml`.
5. Isi `bot-url`, `token`, dan opsional `secret`.
6. Jalankan `/meonbridge reload`, lalu `/meonbridge status`.
7. Di WhatsApp owner: `.server group` di grup tujuan, lalu `.server test join`.

```yaml
bot-url: "http://IP_VM_ANDA:3000"
token: "TOKEN_DARI_MC_BRIDGE_TOKEN"
secret: ""            # opsional, samakan dengan MC_BRIDGE_SECRET
server-name: "SMP Meon"
heartbeat-seconds: 30 # maksimal 60
poll-seconds: 2
send-join: true
send-leave: true
send-player-list: true
allow-player-messages: true
http-timeout-seconds: 10
debug: false
```

Ambil token dengan `.server token show` di chat pribadi owner, lalu:

```text
/meonbridge token <token>
/meonbridge url http://IP_VM_ANDA:3000
/meonbridge reload
/meonbridge status
/meonbridge ping
/meonbridge test
```

Command plugin:

| Command | Fungsi | Permission |
| --- | --- | --- |
| `/meonbridge status` | URL, token, HMAC, heartbeat, player | `meonbridge.admin` |
| `/meonbridge reload` | Reload config | `meonbridge.admin` |
| `/meonbridge test` | Kirim event join palsu | `meonbridge.admin` |
| `/meonbridge ping` | Tes koneksi ke bot | `meonbridge.admin` |
| `/meonbridge token <token>` | Simpan token | `meonbridge.admin` |
| `/meonbridge url <url>` | Simpan URL bot | `meonbridge.admin` |
| `/wa <pesan>` | Kirim pesan ke WhatsApp | `meonbridge.wa` (default true) |

Catatan output `.server cmd`: plugin memakai sender proxy yang menangkap `sendMessage`. Sebagian besar command vanilla/plugin umum tertangkap, tetapi plugin yang menulis langsung ke console/log bisa menghasilkan output kosong walaupun command berhasil.

Build dari source:

```bash
cd deploy/mc-plugin-java
mvn -q package
# hasil: target/MeonMCBridge-2.2.0.jar
```

Dokumentasi plugin lengkap dan teks siap tempel CurseForge:
[`deploy/mc-plugin-java/README.md`](deploy/mc-plugin-java/README.md) dan
[`deploy/mc-plugin-java/CURSEFORGE.md`](deploy/mc-plugin-java/CURSEFORGE.md).

## Deploy 24/7

### Docker

```bash
docker build -t meon-bot .
docker run -d --name meon-bot --env-file .env \
  -v "$PWD/sesi:/app/data/sesi" \
  -v "$PWD/storage:/app/storage" \
  -p 3000:3000 meon-bot
```

### Google Cloud

Panduan lengkap: [`docs/DEPLOY_GCP.md`](docs/DEPLOY_GCP.md).

```bash
cp deploy/gcp/config.env.example deploy/gcp/config.env
# isi PROJECT_ID dan MC_SERVER_CIDR
bash deploy/gcp/deploy.sh
```

Script menyiapkan VM e2-micro Always Free, firewall bridge, service systemd, dan token bridge. Update kode:

```bash
bash deploy/gcp/update.sh
```

### Catatan bridge publik

Jika bot dan server Minecraft berbeda mesin, buka port bridge hanya untuk IP server Minecraft. Jangan mengekspos bridge tanpa token. Untuk produksi, gunakan `MC_BRIDGE_SECRET` (HMAC) dan reverse proxy HTTPS bila memungkinkan.

## Keamanan

- Jangan commit `.env`, `sesi/`, `storage/`, `backups/`, `tmp/`, `sesi-lama-*/`, atau file berisi token.
- Jangan membagikan token bridge, API key AI, token CoC, atau service key Supabase.
- Token bridge hanya untuk plugin; tampilkan hanya di chat pribadi owner.
- Gunakan token acak: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- Batasi akses HTTP bridge dengan firewall.
- Review `.gitignore` sebelum push ke GitHub.

## Troubleshooting

| Gejala | Penyebab umum |
| --- | --- |
| `Terputus. Status: 440` | Sesi dipakai proses lain; hentikan instance ganda |
| `Terputus. Status: 401` | Sesi logout; hapus `sesi/` lalu pairing ulang |
| Pairing tidak muncul | `BOT_NUMBER` salah atau sesi lama masih ada |
| Stiker/audio gagal | `ffmpeg` tidak tersedia; set `FFMPEG_PATH` |
| Downloader YouTube gagal | yt-dlp/Python tidak ada atau butuh cookies |
| `!upload` gagal | Empat variabel upload/Supabase belum lengkap |
| CoC error 403 | Token tidak di-whitelist ke IP publik bot |
| Plugin HTTP 401 | Token plugin berbeda dari `MC_BRIDGE_TOKEN` |
| Plugin HTTP 401 saat HMAC aktif | `secret` berbeda atau timestamp > 5 menit |
| Plugin HTTP 429 | Rate limit; naikkan `MC_BRIDGE_RATE_LIMIT` |
| Join/leave tidak masuk | `send-join`/`send-leave` false atau `.server join off` |
| `.rvo` gagal | Media lama sudah dibuka/404 atau tidak ada di cache |
| Output `.server cmd` kosong | Command menulis langsung ke console, bukan ke sender |

## Struktur proyek

```text
bot/
├── index.js                 # Entry point: koneksi, plugin, database, scheduler
├── config.js                # Konfigurasi runtime
├── src/
│   ├── connection.js        # WhatsApp, pairing, reconnect
│   ├── handler.js           # Dispatch pesan, permission, cooldown, limit
│   ├── database/            # lowdb
│   └── lib/
│       ├── plugins.js       # Loader/registry plugin
│       ├── serialize.js     # Objek pesan `m`, download, cache view-once
│       ├── viewOnceCache.js # Cache media view-once
│       ├── mcBridge.js      # HTTP bridge Minecraft
│       ├── mcNews.js        # Berita Minecraft
│       ├── coc.js           # Helper Clash of Clans
│       ├── downloader.mjs   # ScriptMind + yt-dlp
│       ├── social.mjs       # Pencarian dan stalker
│       ├── info.mjs         # Cuaca dan gempa
│       └── games.mjs        # Game cepat
├── plugins/
│   ├── main/                # menu, infobot, ping, runtime, owner
│   ├── download/            # downloader
│   ├── search/              # search, yts, stalk
│   ├── info/                # cuaca, gempa, jadwal
│   ├── fun/                 # dadu, koin, slot, suit
│   ├── game/                # mini app HTML
│   ├── group/               # alat grup
│   ├── owner/               # owner, server, sendmsg, sendwarn
│   ├── tools/               # stiker, konversi, upload, cskin, rvo
│   └── utility/             # profile, sticker, coc, mc
├── deploy/
│   ├── gcp/                 # deploy VM
│   └── mc-plugin-java/      # MeonMCBridge
├── docs/
│   ├── MC_BRIDGE_API.md
│   └── DEPLOY_GCP.md
├── assets/
├── bin/
├── sesi/                    # JANGAN di-commit
├── storage/                 # JANGAN di-commit
├── .env.example
└── package.json
```

## Lisensi

ISC — lihat metadata `package.json`. Plugin MeonMCBridge didistribusikan untuk server Paper/Spigot 1.20+ dan membutuhkan bot Meon yang berjalan.
