# MC Bridge API v2

HTTP bridge between the Minecraft plugin and the WhatsApp bot. Default listen address:
`0.0.0.0:3000` (`MC_BRIDGE_PORT` or `PORT`).

## Authentication

Every endpoint except `/health` and `/` requires:

```http
Authorization: Bearer <MC_BRIDGE_TOKEN>
```

Alternative: `X-MC-Token: <MC_BRIDGE_TOKEN>`.

If `MC_BRIDGE_SECRET` is set, **POST** requests must also send:

```http
X-MC-Timestamp: <unix-seconds>
X-MC-Signature: <hex HMAC-SHA256(secret, timestamp + "." + rawBody)>
```

The timestamp must be within ±5 minutes. GET requests only need the token.

The token and secret are stored in the bot's `.env` (`/etc/meon-bot.env` on the VM).
Never send the token to a WhatsApp group.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Health check without auth |
| `GET` | `/api/minecraft/status` | Bridge status + statistics (auth) |
| `POST` | `/api/minecraft/event` | Send server/player events |
| `GET` | `/api/minecraft/commands` | Plugin polls commands from the bot |
| `POST` | `/api/minecraft/command-result` | Plugin sends command results |

## `POST /api/minecraft/event`

JSON body. Common fields: `event`, `server`.

### Player events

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

`leave` uses the same fields plus `sessionSeconds`:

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

`id` is optional but strongly recommended. The same ID within 5 minutes is
treated as a duplicate and is not sent twice.

The `bedrock` platform displays a Geyser label. Other optional fields:
`xuid`, `dimension`, `health`, `motd`.

### Status events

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

`status` values: `online`, `starting`, `stopping`, `error`.
Event aliases: `heartbeat`, `ping` (same as `status`), `offline`/`shutdown`/`stop`,
`starting`/`start`, `stopping`, `error`.

Success response:

```json
{ "ok": true, "sent": true }
```

The response is still `200` when the feature/group is not configured:

```json
{ "ok": true, "ignored": "mcGroup belum diatur" }
```

Duplicate:

```json
{ "ok": true, "duplicate": true }
```

## `GET /api/minecraft/commands`

The plugin polls every few seconds. Response:

```json
{
  "ok": true,
  "command": {
    "id": "lz3k2-1-9f2a1b3c",
    "command": "say Hello from WhatsApp",
    "attempt": 1
  },
  "status": { "online": true, "queue": 0, "pending": 1 }
}
```

When there is no command:

```json
{ "ok": true, "command": null, "status": { "online": true } }
```

A command that is not acknowledged within 15 seconds is resent, up to 3 times.
After that, the bot reports the failure to the WhatsApp user.

## `POST /api/minecraft/command-result`

```json
{
  "id": "lz3k2-1-9f2a1b3c",
  "success": true,
  "output": "Hello from WhatsApp"
}
```

`output` is truncated to 8000 characters. Response: `{ "ok": true }`.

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

## Error codes

| Status | Meaning |
|---|---|
| `400` | Invalid JSON/field |
| `401` | Wrong token/signature or expired timestamp |
| `413` | Body > 64KB |
| `429` | Per-IP rate limit exceeded (default 180/minute) |
| `502` | Failed to send to WhatsApp |
| `503` | Token not set or the WhatsApp bot is not connected |

## curl examples

```bash
TOKEN="token-from-env"
BASE="http://VM_IP:3000"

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

## Security

- Restrict the bridge port firewall to the Minecraft server IP only.
- Do not expose port 22 publicly; use IAP or SSH keys.
- Use a random token of at least 32 bytes.
- Enable `MC_BRIDGE_SECRET` when the Minecraft server and bot communicate over a
  network that is not fully trusted.
- The bridge does not store the token in logs; it only stores a 12-character
  fingerprint.
