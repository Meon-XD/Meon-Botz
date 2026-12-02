# MeonMCBridge

Plugin **Paper/Spigot 1.20+** untuk menghubungkan server Minecraft ke bot WhatsApp **Meon**. Plugin mengirim event pemain dan status server ke bot, lalu menerima command console serta chat dari WhatsApp.

- Versi: **2.2.0**
- Java: **17+**
- API: **Paper/Spigot 1.20+**
- Main class: `id.meon.mcbridge.MeonMCBridge`
- CurseForge: **<LINK_CURSEFORGE_ANDA>**

> Plugin ini membutuhkan bot Meon yang berjalan dan dapat diakses dari server Minecraft. Plugin tidak berdiri sendiri.

## Fitur

- Event **join/leave** dengan nama, UUID, platform, device, versi, world, koordinat, ping, dan durasi sesi.
- **Heartbeat** status server dan daftar player online (nama, world, koordinat, ping, health, game mode).
- **Polling command** dari WhatsApp lalu menjalankannya sebagai console.
- Mengirim hasil command (success dan output) kembali ke bot.
- **Chat dua arah**: bot dapat mengirim pesan ke player, dan player dapat memakai `/wa <pesan>`.
- Dukungan **HMAC-SHA256** opsional untuk request POST.
- Command admin `/meonbridge status|reload|test|ping|token|url`.

## Kebutuhan

- Server **Paper** atau **Spigot 1.20+**
- **Java 17+**
- Bot Meon berjalan dengan MC Bridge aktif
- `bot-url` dapat dijangkau dari server Minecraft
- `MC_BRIDGE_TOKEN` dari bot
- Opsional: `MC_BRIDGE_SECRET` untuk HMAC

## Instalasi

1. Unduh `MeonMCBridge-2.2.0.jar` dari CurseForge: **<LINK_CURSEFORGE_ANDA>**
2. Salin JAR ke folder `plugins/` server.
3. Restart server.
4. Buka `plugins/MeonMCBridge/config.yml`.
5. Isi `bot-url` dan `token`.
6. Jalankan `/meonbridge reload`.
7. Cek `/meonbridge status`.
8. Dari WhatsApp owner, atur grup tujuan dengan `.server group`, lalu tes `.server test join`.

### Ambil token dari bot

Di chat pribadi owner:

```text
.server token show
```

Salin nilai token ke salah satu tempat berikut:

```yaml
token: "TOKEN_DARI_BOT"
```

Atau dari konsol server:

```text
/meonbridge token <token>
```

Jangan tampilkan token di grup atau membagikannya ke orang lain.

## Konfigurasi

```yaml
# URL bot WhatsApp tanpa trailing slash.
bot-url: "http://IP_VM_ANDA:3000"

# Samakan dengan MC_BRIDGE_TOKEN di .env bot.
token: "TOKEN_DARI_BOT"

# Opsional. Jika diisi, samakan dengan MC_BRIDGE_SECRET di .env bot.
secret: ""

server-name: "Minecraft Server"

# Maksimal 60 detik.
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
| `bot-url` | URL bridge bot, mis. `http://IP_VM:3000` |
| `token` | Token bridge; wajib sama dengan `MC_BRIDGE_TOKEN` |
| `secret` | Opsional; aktifkan HMAC-SHA256 |
| `server-name` | Nama server di notifikasi |
| `heartbeat-seconds` | Interval heartbeat; maksimal 60 |
| `poll-seconds` | Interval polling command |
| `send-join` | Kirim notifikasi join |
| `send-leave` | Kirim notifikasi leave |
| `send-player-list` | Kirim daftar player di heartbeat |
| `allow-player-messages` | Izinkan `/wa` dari player |
| `http-timeout-seconds` | Timeout request HTTP |
| `debug` | Log detail ke console |

## Command plugin

| Command | Fungsi | Permission |
| --- | --- | --- |
| `/meonbridge status` | URL, token, HMAC, heartbeat, player | `meonbridge.admin` |
| `/meonbridge reload` | Reload `config.yml` | `meonbridge.admin` |
| `/meonbridge test` | Kirim event join palsu ke bot | `meonbridge.admin` |
| `/meonbridge ping` | Tes koneksi ke bot | `meonbridge.admin` |
| `/meonbridge token <token>` | Simpan token | `meonbridge.admin` |
| `/meonbridge url <url>` | Simpan `bot-url` | `meonbridge.admin` |
| `/wa <pesan>` | Kirim pesan ke WhatsApp | `meonbridge.wa` |

Permission:

- `meonbridge.admin` — default op.
- `meonbridge.wa` — default true.

## Endpoint bridge

Default bot memakai port `3000` atau `PORT`/`MC_BRIDGE_PORT`.

| Method | Path | Fungsi |
| --- | --- | --- |
| `GET` | `/health` | Health check tanpa token |
| `POST` | `/api/minecraft/event` | Event join/leave/status/player message |
| `GET` | `/api/minecraft/commands` | Plugin polling command |
| `POST` | `/api/minecraft/command-result` | Hasil command |
| `GET` | `/api/minecraft/status` | Status dan statistik (auth) |

Autentikasi:

- Semua endpoint kecuali `/health` dan `/` membutuhkan `Authorization: Bearer <token>` atau `X-MC-Token`.
- Jika `secret` diisi, request POST wajib menyertakan `X-MC-Timestamp` dan `X-MC-Signature`.
- Signature: `HMAC-SHA256(secret, timestamp + "." + rawBody)`.
- Toleransi timestamp: ±5 menit.

Kontrak lengkap ada di [`docs/MC_BRIDGE_API.md`](../../docs/MC_BRIDGE_API.md).

## Data yang dikirim

Saat fitur aktif, plugin dapat mengirim:

- Nama dan UUID player
- Platform, device, dan versi Minecraft
- Nama world dan koordinat
- Ping, health, dan game mode
- Waktu join/leave dan durasi sesi
- Pesan `/wa` yang ditulis player
- Status server dan daftar player online
- Output command console yang diminta lewat WhatsApp

Data dikirim hanya ke `bot-url` yang dikonfigurasi. Admin server bertanggung jawab memberi tahu player jika fitur chat/telemetri ini diaktifkan.

## Batasan output command

Command dijalankan dengan `Bukkit.dispatchCommand` memakai sender proxy yang menangkap `sendMessage`. Sebagian besar command vanilla dan plugin umum mengirim feedback ke sender, sehingga output tertangkap. Plugin yang menulis langsung ke console/log server bisa menghasilkan output kosong walaupun command berhasil.

Command yang membutuhkan `ConsoleCommandSender` tetap bekerja karena proxy mengimplementasikan interface tersebut. Command yang memanggil method Paper khusus di luar interface proxy bisa gagal.

## Build dari source

Butuh JDK 17 dan Maven.

```bash
cd deploy/mc-plugin-java
mvn -q package
```

Hasil:

```text
target/MeonMCBridge-2.2.0.jar
```

Gson disediakan oleh server dan tidak di-bundle. Untuk versi Minecraft lain, ubah `paper-api` di `pom.xml` lalu build ulang.

## Kompatibilitas

- Paper/Spigot API 1.20.4, Java 17.
- Tidak memakai database eksternal.
- Tidak mengubah dunia, player, atau konfigurasi server selain file config plugin.
- Semua command dari WhatsApp dieksekusi sebagai console; berikan akses bot hanya kepada owner tepercaya.

## Troubleshooting

| Gejala | Penyebab umum |
| --- | --- |
| HTTP 401 | Token plugin berbeda dari `MC_BRIDGE_TOKEN` |
| HTTP 401 saat HMAC aktif | `secret` berbeda atau timestamp > 5 menit |
| HTTP 429 | Rate limit; naikkan `MC_BRIDGE_RATE_LIMIT` |
| Join/leave tidak masuk | `send-join`/`send-leave` false atau `.server join off` |
| Command tidak dieksekusi | Bot melaporkan plugin offline; cek heartbeat |
| Output kosong | Command tidak mengirim feedback ke sender |
| `/wa` ditolak | `allow-player-messages: false` atau bukan player |
| Heartbeat terputus | `bot-url` salah, port tertutup firewall, atau bot mati |

## CurseForge

Halaman CurseForge: **<LINK_CURSEFORGE_ANDA>**

Teks deskripsi siap tempel tersedia di [`CURSEFORGE.md`](CURSEFORGE.md).
