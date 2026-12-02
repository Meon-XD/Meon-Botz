# Deploy Meon Bot ke Google Cloud (e2-micro Always Free)

Panduan ini memakai **Compute Engine e2-micro** di region Always Free
(`us-central1`, `us-west1`, atau `us-east1`), bukan Cloud Run, karena bot
WhatsApp butuh proses yang hidup terus dan folder sesi yang persisten.

> Catatan penting: bot WhatsApp berbasis Baileys **tidak cocok** untuk Cloud Run,
> App Engine, atau Cloud Functions. Instance serverless bisa restart kapan saja,
> sehingga sesi WhatsApp hilang dan pairing harus diulang.

---

## 1. Prasyarat

- Akun Google Cloud dengan **billing aktif** (free tier tetap butuh kartu).
- `gcloud` CLI sudah login: `gcloud auth login`.
- Project ID GCP.
- IP publik server Minecraft (untuk membatasi firewall bridge).

### Kalau kamu memakai Termux (Android)

Google Cloud SDK tidak resmi mendukung Termux/ARM. Cara paling praktis:

1. Buka **Cloud Shell**: <https://shell.cloud.google.com> (gratis, sudah ada gcloud).
2. Upload folder project (menu **Upload** di Cloud Shell, atau drag-and-drop zip).
3. Extract lalu jalankan script deploy dari sana:

```bash
unzip bot.zip -d bot
cd bot
bash deploy/gcp/deploy.sh
```

Cloud Shell sudah terautentikasi dengan akun Google kamu, jadi tidak perlu
`gcloud auth login` lagi.

### Kalau kamu memakai PC/Linux/WSL

```bash
gcloud auth login
gcloud config set project PROJECT_ID_KAMU
```

---

## 2. Isi konfigurasi deploy

```bash
cp deploy/gcp/config.env.example deploy/gcp/config.env
nano deploy/gcp/config.env
```

Wajib diisi:

| Variabel | Contoh | Keterangan |
|---|---|---|
| `PROJECT_ID` | `meon-bot-123456` | ID project GCP |
| `MC_SERVER_CIDR` | `203.0.113.10/32` | IP server Minecraft yang boleh akses bridge |
| `BRIDGE_PORT` | `3000` | Port HTTP bridge |
| `REGION` / `ZONE` | `us-central1` / `us-central1-a` | Harus region Always Free |

`SSH_SOURCE_CIDR` dibiarkan `35.235.240.0/20` agar SSH hanya lewat IAP
(tidak membuka port 22 ke internet).

---

## 3. Jalankan deploy

```bash
bash deploy/gcp/deploy.sh
```

Script akan:

1. Mengaktifkan API Compute + IAP.
2. Membuat static IP.
3. Membuat firewall:
   - SSH hanya dari IAP.
   - Port bridge hanya dari `MC_SERVER_CIDR`.
4. Membuat VM `e2-micro`, disk 30GB `pd-standard`, Debian 12.
5. Upload project (tanpa `node_modules`, `sesi`, `storage`, `backups`, `tmp`).
6. Install Node.js 22, ffmpeg, python3, tini, tmux.
7. Membuat user sistem `meon`, `/etc/meon-bot.env`, dan service systemd
   `meon-bot`.
8. Menjalankan bot dan menampilkan ringkasan.

Token bridge dibuat otomatis dan disimpan di `/etc/meon-bot.env` (mode 600).

---

## 4. Pairing WhatsApp

Setelah service berjalan, lihat log:

```bash
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo journalctl -u meon-bot -f"
```

Cari baris **pairing code**. Lalu di WhatsApp:

**Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon**.

Masukkan kode tersebut. Setelah tersambung, sesi tersimpan di
`/opt/meon-bot/sesi` dan tidak perlu pairing ulang.

> Jangan menjalankan bot yang sama di HP dan di VM bersamaan. Dua instance
> dengan sesi yang sama akan memicu status `440` (session conflict).

---

## 5. Ambil token untuk plugin Minecraft

```bash
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo grep MC_BRIDGE_TOKEN /etc/meon-bot.env"
```

Masukkan token itu ke `config.yml` plugin Minecraft (lihat
`deploy/mc-plugin-java/`), beserta URL:

```text
http://IP_PUBLIK_VM:3000
```

Cek bridge dari luar:

```bash
curl http://IP_PUBLIK_VM:3000/health
```

Health check tidak butuh token, tetapi endpoint event/command butuh header:

```text
Authorization: Bearer TOKEN
```

---

## 6. Konfigurasi tambahan (opsional)

Edit `/etc/meon-bot.env` di VM:

```bash
sudo nano /etc/meon-bot.env
sudo systemctl restart meon-bot
```

| Variabel | Fungsi |
|---|---|
| `MC_PUBLIC_URL` | URL publik yang ditampilkan di `.server endpoint` |
| `MC_BRIDGE_SECRET` | Aktifkan HMAC-SHA256 untuk request POST |
| `MC_BRIDGE_RATE_LIMIT` | Maksimal request per IP per menit (default 180) |
| `MC_BRIDGE_PORT` | Port bridge (default `PORT` atau 3000) |

Kalau `MC_BRIDGE_SECRET` diisi, plugin Minecraft juga harus mengisi `secret`
yang sama. Tanpa secret, autentikasi cukup token Bearer.

---

## 7. Update kode

Dari mesin yang punya akses `gcloud`:

```bash
bash deploy/gcp/update.sh
```

Atau paksa install ulang paket sistem (jarang perlu):

```bash
bash deploy/gcp/sync.sh --full
```

Update **tidak** menghapus `sesi/`, database, backup, atau token.

---

## 8. Perintah operasional

```bash
# status service
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo systemctl status meon-bot --no-pager"

# log realtime
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo journalctl -u meon-bot -f"

# restart
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo systemctl restart meon-bot"

# disk & RAM
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "df -h / && free -h"
```

---

## 9. Biaya dan batas Always Free

- `e2-micro` gratis di `us-central1`, `us-west1`, `us-east1`.
- Disk `pd-standard` sampai 30GB gratis.
- Egress gratis 1GB/bulan dari North America (di luar China/Australia).
- Static IP gratis **selama menempel pada VM yang berjalan**. Kalau VM dimatikan
  atau dihapus, lepaskan IP agar tidak ditagih:
  `gcloud compute addresses delete meon-bot-ip --region=us-central1`.

Pasang budget alert di **Billing → Budgets & alerts** supaya tidak kaget.

---

## 10. Troubleshooting

**Service restart terus**
```bash
sudo journalctl -u meon-bot -n 100 --no-pager
```
Biasanya `.env` kurang, `npm ci` gagal, atau sesi korup.

**Status 440 / session conflict**
Hentikan instance lain yang memakai folder sesi sama. Di VM:
`sudo systemctl stop meon-bot`, lalu jalankan ulang setelah instance lain mati.

**Pairing code tidak muncul**
Pastikan `BOT_NUMBER` terisi di `.env`, lalu restart service. Cek log.

**Plugin Minecraft tidak bisa connect**
- Pastikan `MC_SERVER_CIDR` benar.
- Cek `curl http://IP_VM:3000/health` dari server Minecraft.
- Pastikan token sama dengan fingerprint di `.server token`.
- Kalau pakai HMAC, timestamp dan signature harus dikirim.

**Bot tidak mengirim notifikasi join/leave**
- `.server group` di grup tujuan.
- `.server join on` dan `.server leave on`.
- Cek `.server stats` untuk melihat event masuk dan error terakhir.
