# MeonMCBridge

**Hubungkan server Minecraft Paper/Spigot ke bot WhatsApp Meon.**

MeonMCBridge mengirim notifikasi join/leave, status server, daftar player, dan chat ke WhatsApp. Dari WhatsApp, owner dapat memantau server, membalas player, dan menjalankan command console.

- Versi: **2.2.0**
- Minecraft: **Paper/Spigot 1.20+**
- Java: **17+**
- Link CurseForge: **<LINK_CURSEFORGE_ANDA>**

> **Penting:** plugin ini membutuhkan **bot Meon** yang berjalan dan dapat diakses dari server Minecraft. Plugin tidak berdiri sendiri.

## Fitur

### Notifikasi pemain
- Join dan leave dengan nama, UUID, platform, device, versi, world, koordinat, ping, dan durasi sesi.
- Format notifikasi rapi untuk grup WhatsApp.
- Duplikat event dalam 5 menit diabaikan.

### Monitoring server
- Heartbeat otomatis, maksimal setiap 60 detik.
- Status online/offline/starting/stopping/error.
- Daftar player online: nama, world, koordinat, ping, health, dan game mode.
- Statistik bridge dan antrean command.

### Chat dua arah
- Dari WhatsApp ke player: `.server reply <nama> <pesan>`.
- Dari dalam game ke WhatsApp: `/wa <pesan>`.
- Owner dapat mengaktifkan/mematikan pesan player.

### Command console dari WhatsApp
- `.server cmd <perintah>` menjalankan command sebagai console.
- Hasil command dan output dikirim kembali ke WhatsApp.
- Output dibatasi agar aman untuk chat.

### Panel grup
- Nama grup WhatsApp dapat menampilkan status server dan jumlah player.
- Notifikasi join/leave dapat diaktifkan per grup.
- Grup tujuan dapat diatur dari WhatsApp.

### Keamanan
- Token bridge wajib.
- HMAC-SHA256 opsional untuk semua request POST.
- Timestamp dengan toleransi ±5 menit.
- Rate limit per IP.
- Token dapat diganti dari config atau command.

## Kebutuhan

- Server **Paper** atau **Spigot 1.20+**
- **Java 17+**
- Bot Meon dengan MC Bridge aktif
- Port bridge bot dapat dijangkau dari server Minecraft
- `MC_BRIDGE_TOKEN` dari bot
- Opsional: `MC_BRIDGE_SECRET` untuk HMAC

## Instalasi

1. Unduh `MeonMCBridge-2.2.0.jar` dari **<LINK_CURSEFORGE_ANDA>**.
2. Letakkan JAR di folder `plugins/` server.
3. Restart server.
4. Buka `plugins/MeonMCBridge/config.yml`.
5. Isi `bot-url` dan `token`.
6. Jalankan `/meonbridge reload`.
7. Cek `/meonbridge status`.
8. Dari WhatsApp owner, jalankan `.server group` di grup tujuan.
9. Tes dengan `.server test join`.

### Mengambil token

Di chat pribadi owner:

```text
.server token show
```

Salin token ke `config.yml`:

```yaml
token: "TOKEN_DARI_BOT"
```

Atau kirim dari konsol server:

```text
/meonbridge token <token>
```

Jangan bagikan token ke siapa pun.

## Konfigurasi

```yaml
bot-url: "http://IP_VM_ANDA:3000"
token: "TOKEN_DARI_BOT"
secret: ""

server-name: "Minecraft Server"
heartbeat-seconds: 30
poll-seconds: 2

send-join: true
send-leave: true
send-player-list: true
allow-player-messages: true

http-timeout-seconds: 10
debug: false
```

| Key | Fungsi |
| --- | --- |
| `bot-url` | URL bridge bot, tanpa trailing slash |
| `token` | Token wajib, sama dengan `MC_BRIDGE_TOKEN` |
| `secret` | Opsional, aktifkan HMAC-SHA256 |
| `server-name` | Nama server di notifikasi |
| `heartbeat-seconds` | Interval heartbeat, maksimal 60 |
| `poll-seconds` | Interval polling command |
| `send-join` | Kirim notifikasi join |
| `send-leave` | Kirim notifikasi leave |
| `send-player-list` | Kirim daftar player di heartbeat |
| `allow-player-messages` | Izinkan `/wa` dari player |
| `http-timeout-seconds` | Timeout request ke bot |
| `debug` | Log detail ke console |

## Command plugin

| Command | Fungsi | Permission |
| --- | --- | --- |
| `/meonbridge status` | Status URL, token, HMAC, heartbeat, player | `meonbridge.admin` |
| `/meonbridge reload` | Reload config | `meonbridge.admin` |
| `/meonbridge test` | Kirim event join palsu | `meonbridge.admin` |
| `/meonbridge ping` | Tes koneksi ke bot | `meonbridge.admin` |
| `/meonbridge token <token>` | Simpan token | `meonbridge.admin` |
| `/meonbridge url <url>` | Simpan URL bot | `meonbridge.admin` |
| `/wa <pesan>` | Kirim pesan ke WhatsApp | `meonbridge.wa` |

`meonbridge.admin` default op. `meonbridge.wa` default true.

## Command dari WhatsApp

Contoh command yang tersedia di bot:

```text
.server status
.server players
.server reply Steve Halo dari WhatsApp
.server chat on
.server count on
.server cmd list
.server ping
.server stats
.server endpoint
.server token
.server group
.server join on
.server leave on
.server name SMP Meon
.server panel on
.server test join
```

## Endpoint bridge

| Method | Path | Fungsi |
| --- | --- | --- |
| `GET` | `/health` | Health check tanpa token |
| `POST` | `/api/minecraft/event` | Event join/leave/status/player message |
| `GET` | `/api/minecraft/commands` | Polling command |
| `POST` | `/api/minecraft/command-result` | Hasil command |
| `GET` | `/api/minecraft/status` | Status dan statistik (auth) |

Semua endpoint kecuali `/health` dan `/` membutuhkan:

```http
Authorization: Bearer <token>
```

atau:

```http
X-MC-Token: <token>
```

Jika `secret` diisi, request POST wajib menyertakan:

```http
X-MC-Timestamp: <unix-ms>
X-MC-Signature: <hmac-sha256>
```

Signature dihitung dari:

```text
HMAC-SHA256(secret, timestamp + "." + rawBody)
```

## Data yang dikirim

Saat fitur aktif, plugin dapat mengirim:

- Nama dan UUID player
- Platform, device, dan versi Minecraft
- Nama world, koordinat, ping, health, game mode
- Waktu join/leave dan durasi sesi
- Pesan `/wa`
- Status server dan daftar player
- Output command console yang diminta lewat WhatsApp

Data hanya dikirim ke `bot-url` yang dikonfigurasi. Admin server bertanggung jawab memberi tahu player jika fitur chat/telemetri diaktifkan.

## Kompatibilitas

- Paper/Spigot API 1.20.4, Java 17.
- Untuk versi Minecraft lain, ubah `paper-api` di `pom.xml` lalu build ulang.
- Gson disediakan server, tidak di-bundle.
- Tidak memakai database eksternal.

## Troubleshooting

| Gejala | Penyebab umum |
| --- | --- |
| HTTP 401 | Token plugin berbeda dari `MC_BRIDGE_TOKEN` |
| HTTP 401 saat HMAC aktif | `secret` berbeda atau timestamp > 5 menit |
| HTTP 429 | Rate limit; naikkan `MC_BRIDGE_RATE_LIMIT` |
| Join/leave tidak masuk | `send-join`/`send-leave` false atau `.server join off` |
| Command tidak dieksekusi | Plugin offline; cek heartbeat dan `bot-url` |
| Output command kosong | Command menulis langsung ke console, bukan ke sender |
| `/wa` ditolak | `allow-player-messages: false` atau bukan player |
| Heartbeat terputus | Port tertutup firewall atau bot mati |

## Dukungan

- Bot Meon: **<LINK_REPO_BOT_MEON>**
- Dokumentasi API: **<LINK_DOKUMENTASI_API>**
- CurseForge: **<LINK_CURSEFORGE_ANDA>**

---

**MeonMCBridge 2.2.0** — dibuat oleh **MeonRDT** untuk server Paper/Spigot 1.20+.
