# MC Bridge API v2

HTTP bridge antara plugin Minecraft dan bot WhatsApp. Default listen:
`0.0.0.0:3000` (`MC_BRIDGE_PORT` atau `PORT`).

## Autentikasi

Semua endpoint kecuali `/health` dan `/` membutuhkan:

```http
Authorization: Bearer <MC_BRIDGE_TOKEN>
```

Alternatif: `X-MC-Token: <MC_BRIDGE_TOKEN>`.

Kalau `MC_BRIDGE_SECRET` diisi, request **POST** juga wajib mengirim:

```http
X-MC-Timestamp: <unix-seconds>
X-MC-Signature: <hex HMAC-SHA256(secret, timestamp + "." + rawBody)>
```

Timestamp harus dalam ±5 menit. GET hanya butuh token.

Token dan secret disimpan di `.env` bot (`/etc/meon-bot.env` di VM).
Jangan pernah mengirim token ke grup WhatsApp.

## Endpoint

| Method | Path | Fungsi |
|---|---|---|
| `GET` | `/health` | Health check tanpa auth |
| `GET` | `/api/minecraft/status` | Status + statistik bridge (auth) |
| `POST` | `/api/minecraft/event` | Kirim event server/player |
| `GET` | `/api/minecraft/commands` | Plugin polling command dari bot |
| `POST` | `/api/minecraft/command-result` | Plugin mengirim hasil command |

## `POST /api/minecraft/event`

Body JSON. Field umum: `event`, `server`.

### Event player

```json
{
  "event": "join",
  "id": "7f4c2f6e-6a1a-4f4f-9c1a-1f0f2f3a4b5c",
  "player": "Steve",
  "uuid": "069a79f4-44e9-4726-a5be-fca90e38aaf5",
  "platform": "java",
  "device": "Java Edition",
  "version": "1.20.4",
  "world": "world",
  "x": 120.5,
  "y": 64.0,
  "z": -30.2,
  "ping": 42,
  "server": "SMP Meon"
}
```

`leave` memakai field yang sama, ditambah `sessionSeconds`:

```json
{
  "event": "leave",
  "id": "e1d2c3b4-...",
  "player": "Steve",
  "uuid": "069a79f4-...",
  "platform": "java",
  "device": "Java Edition",
  "version": "1.20.4",
  "world": "world",
  "sessionSeconds": 754,
  "server": "SMP Meon"
}
```

`id` bersifat opsional tetapi sangat disarankan. ID yang sama dalam 5 menit
dianggap duplikat dan tidak dikirim dua kali.

Platform `bedrock` akan menampilkan label Geyser. Field opsional lain:
`xuid`, `dimension`, `health`, `motd`.

### Event status

```json
{
  "event": "status",
  "online": true,
  "status": "online",
  "players": 3,
  "maxPlayers": 20,
  "version": "1.20.4",
  "motd": "SMP Meon",
  "server": "SMP Meon"
}
```

Nilai `status`: `online`, `starting`, `stopping`, `error`.
Alias event: `heartbeat`, `ping` (sama dengan `status`), `offline`/`shutdown`/`stop`,
`starting`/`start`, `stopping`, `error`.

Respons sukses:

```json
{ "ok": true, "sent": true }
```

Respons saat fitur/grup belum diatur tetap `200`:

```json
{ "ok": true, "ignored": "mcGroup belum diatur" }
```

Duplikat:

```json
{ "ok": true, "duplicate": true }
```

## `GET /api/minecraft/commands`

Plugin polling setiap beberapa detik. Respons:

```json
{
  "ok": true,
  "command": {
    "id": "lz3k2-1-9f2a1b3c",
    "command": "say Halo dari WhatsApp",
    "attempt": 1
  },
  "status": { "online": true, "queue": 0, "pending": 1 }
}
```

Kalau tidak ada command:

```json
{ "ok": true, "command": null, "status": { "online": true } }
```

Command yang belum di-ack dalam 15 detik akan dikirim ulang, maksimal 3 kali.
Setelah itu bot melaporkan gagal ke pengguna WhatsApp.

## `POST /api/minecraft/command-result`

```json
{
  "id": "lz3k2-1-9f2a1b3c",
  "success": true,
  "output": "Halo dari WhatsApp"
}
```

`output` dipotong menjadi 8000 karakter. Respons: `{ "ok": true }`.

## `GET /api/minecraft/status`

```json
{
  "ok": true,
  "bridge": {
    "running": true,
    "port": 3000,
    "publicUrl": "http://203.0.113.10:3000",
    "tokenSet": true,
    "tokenFingerprint": "a1b2c3d4e5f6",
    "hmac": true,
    "rateLimit": 180
  },
  "minecraft": {
    "status": "online",
    "online": true,
    "lastHeartbeat": 1730000000000,
    "queue": 0,
    "pending": 0,
    "inFlight": 0,
    "players": 3
  },
  "stats": {
    "eventsReceived": 120,
    "eventsSent": 118,
    "eventsIgnored": 2,
    "duplicates": 0,
    "commandsCompleted": 5,
    "commandsFailed": 0
  }
}
```

## Kode error

| Status | Arti |
|---|---|
| `400` | JSON/field tidak valid |
| `401` | Token/signature salah atau timestamp kedaluwarsa |
| `413` | Body > 64KB |
| `429` | Rate limit per IP terlampaui (default 180/menit) |
| `502` | Gagal mengirim ke WhatsApp |
| `503` | Token belum diset atau bot WhatsApp belum terhubung |

## Contoh curl

```bash
TOKEN="token-dari-env"
BASE="http://IP_VM:3000"

curl -s "$BASE/health"

curl -s -X POST "$BASE/api/minecraft/event" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"event":"join","player":"Steve","platform":"java","version":"1.20.4","server":"SMP Meon"}'

curl -s "$BASE/api/minecraft/commands" \
  -H "Authorization: Bearer $TOKEN"

curl -s "$BASE/api/minecraft/status" \
  -H "Authorization: Bearer $TOKEN"
```

## Keamanan

- Batasi firewall port bridge hanya untuk IP server Minecraft.
- Jangan buka port 22 ke publik; gunakan IAP atau SSH key.
- Gunakan token acak minimal 32 byte.
- Aktifkan `MC_BRIDGE_SECRET` kalau server Minecraft dan bot melewati jaringan
  yang tidak sepenuhnya tepercaya.
- Bridge tidak menyimpan token di log; hanya fingerprint 12 karakter.
