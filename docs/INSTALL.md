# Panduan Instalasi Meon Bot

Panduan ini mencakup pemasangan di **Termux**, **Linux/VPS**, dan **Docker**.

## Kebutuhan sebelum mulai

| Kebutuhan | Wajib | Fungsi |
| --- | --- | --- |
| Node.js 20+ | Ya | Runtime bot |
| npm | Ya | Install dependency |
| Git | Ya | Clone/update repo |
| ffmpeg | Sangat disarankan | Stiker, audio, video, voice note, Brat |
| python3 | Sangat disarankan | Menjalankan `bin/yt-dlp` bawaan repo |
| yt-dlp | Opsional | Alternatif downloader YouTube |
| Akun WhatsApp | Ya | Pairing code |
| Internet | Ya | Semua fitur online |
| VPS Linux | Opsional | Operasi 24/7 lebih stabil |

Cek versi Node:

```bash
node -v
npm -v
```

Cek kesiapan environment setelah instalasi:

```bash
npm run doctor
```

## Instalasi di Termux

### 1. Siapkan Termux

```bash
pkg update && pkg upgrade -y
pkg install -y nodejs-lts git ffmpeg python
```

Opsional, jika ingin mengakses file dari penyimpanan Android:

```bash
termux-setup-storage
```

Opsional, downloader YouTube versi sistem:

```bash
pkg install -y yt-dlp
```

### 2. Clone repo

```bash
git clone https://github.com/Meon-XD/Meon-Botz.git
cd Meon-Botz
```

Jika folder sudah ada dan ingin memperbarui:

```bash
cd Meon-Botz
git pull
```

### 3. Install dependency

```bash
npm install --omit=optional
```

Jika gagal karena dependency native:

```bash
pkg install -y clang make pkg-config
npm install --omit=optional
```

### 4. Buat `.env`

```bash
cp .env.example .env
nano .env
```

Isi minimal:

```env
OWNER_NUMBER=6281234567890
OWNER_NAME=MeonRDT
BOT_NUMBER=6281234567890
BOT_PREFIX=!,.
SESSION_PATH=./sesi
DEFAULT_CITY=Jakarta
```

Ganti nomor dengan nomor asli. Jangan pakai token dummy untuk layanan berbayar/API.

### 5. Cek lalu jalankan

```bash
npm run doctor
npm start
```

Saat pertama kali, masukkan nomor bot saat diminta lalu ambil **pairing code** di WhatsApp:

```text
Settings > Linked devices > Link a device > Link with phone number instead
```

### 6. Menjalankan lama di Termux

Gunakan `tmux`:

```bash
pkg install -y tmux
tmux new -s meon
cd ~/Meon-Botz
npm start
```

Keluar tanpa menghentikan bot: tekan `Ctrl+b`, lalu `d`.

Kembali ke sesi:

```bash
tmux attach -t meon
```

Hentikan bot: tekan `Ctrl+c` di dalam sesi.

## Instalasi di Linux / Ubuntu / Debian / VPS

### 1. Install paket dasar

```bash
sudo apt update
sudo apt install -y git curl ffmpeg python3
```

Jika Node.js belum terpasang atau versinya < 20:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

Atau gunakan Node 22:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

### 2. Clone dan install

```bash
git clone https://github.com/Meon-XD/Meon-Botz.git
cd Meon-Botz
npm ci --omit=optional
cp .env.example .env
nano .env
npm run doctor
npm start
```

Jika ingin memakai `ffmpeg-static`/`youtube-dl-exec` bawaan npm:

```bash
npm ci
```

### 3. Menjalankan sebagai service systemd

Contoh service user:

```bash
mkdir -p ~/.config/systemd/user
nano ~/.config/systemd/user/meon-bot.service
```

Isi:

```ini
[Unit]
Description=Meon Bot WhatsApp
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/home/USER/Meon-Botz
ExecStart=/usr/bin/npm start
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
```

Aktifkan:

```bash
systemctl --user daemon-reload
systemctl --user enable --now meon-bot.service
systemctl --user status meon-bot.service
journalctl --user -u meon-bot.service -f
```

Ganti `/home/USER/Meon-Botz` dengan path asli.

## Instalasi dengan Docker

```bash
git clone https://github.com/Meon-XD/Meon-Botz.git
cd Meon-Botz
cp .env.example .env
nano .env
docker build -t meon-bot .
docker run -d --name meon-bot --restart unless-stopped \
  --env-file .env \
  -v "$PWD/sesi:/app/data/sesi" \
  -v "$PWD/src/database:/app/data/database" \
  -v "$PWD/storage:/app/storage" \
  -v "$PWD/tmp:/app/tmp" \
  meon-bot
```

Lihat log:

```bash
docker logs -f meon-bot
```

Stop/hapus:

```bash
docker stop meon-bot
docker rm meon-bot
```

## Update bot

```bash
cd Meon-Botz
git pull
npm install --omit=optional
npm run doctor
npm start
```

Jika memakai service:

```bash
systemctl --user restart meon-bot.service
```

Jika memakai Docker:

```bash
docker stop meon-bot
docker rm meon-bot
docker build -t meon-bot .
# jalankan lagi perintah docker run di atas
```

## Backup dan pindah server

Simpan file/folder ini:

- `.env`
- `sesi/`
- `src/database/`
- `storage/` jika ada konfigurasi penting

Jangan simpan `.env` dan `sesi/` ke repo GitHub.

## Troubleshooting instalasi

| Masalah | Solusi |
| --- | --- |
| `node -v` < 20 | Install Node 20+ (`nodejs-lts` di Termux) |
| `npm install` gagal | Pasang `clang make pkg-config`, lalu ulang dengan `--omit=optional` |
| `ffmpeg tidak ada` | Pasang `ffmpeg` atau `npm i ffmpeg-static` |
| `yt-dlp tidak ada` | Pasang `python` + `yt-dlp`, atau biarkan `bin/yt-dlp` dipakai |
| `Terputus. Status: 440` | Hentikan instance lain; hapus `sesi/` lalu pairing ulang |
| `Terputus. Status: 401` | Sesi logout; hapus `sesi/` lalu pairing ulang |
| Tidak bisa mengetik `.env` | Install `nano`, atau gunakan editor lain |
| HP sleep dan bot mati | Nonaktifkan battery optimization untuk Termux, atau pakai VPS |

## Plugin Minecraft

Untuk memasang plugin server Minecraft, baca:

- [`deploy/mc-plugin-java/README.md`](../deploy/mc-plugin-java/README.md)
- [`deploy/mc-plugin-java/CURSEFORGE.md`](../deploy/mc-plugin-java/CURSEFORGE.md)
