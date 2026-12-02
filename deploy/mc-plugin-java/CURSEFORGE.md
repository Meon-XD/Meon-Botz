# MeonMCBridge

**Connect a Paper/Spigot Minecraft server to the Meon WhatsApp bot.**

MeonMCBridge sends join/leave notifications, server status, player lists, and chat to WhatsApp. From WhatsApp, the owner can monitor the server, reply to players, and run console commands.

- Version: **2.2.0**
- Minecraft: **Paper/Spigot 1.20+**
- Java: **17+**
- CurseForge: **<YOUR_CURSEFORGE_LINK>**

> **Important:** this plugin requires a running **Meon bot** that the Minecraft server can reach. The plugin does not work standalone.

## Features

### Player notifications
- Join and leave events with name, UUID, platform, device, version, world, coordinates, ping, and session duration.
- Clean notification formatting for WhatsApp groups.
- Duplicate events within 5 minutes are ignored.

### Server monitoring
- Automatic heartbeat, at most every 60 seconds.
- Online/offline/starting/stopping/error status.
- Online player list: name, world, coordinates, ping, health, and game mode.
- Bridge statistics and command queue.

### Two-way chat
- From WhatsApp to a player: `.server reply <name> <message>`.
- From in-game to WhatsApp: `/wa <message>`.
- Owners can enable or disable player messages.

### Console commands from WhatsApp
- `.server cmd <command>` runs a command as the console.
- Command results and output are sent back to WhatsApp.
- Output is bounded to stay safe for chat.

### Group panel
- The WhatsApp group name can show server status and player count.
- Join/leave notifications can be enabled per group.
- The target group can be set from WhatsApp.

### Security
- Bridge token is required.
- Optional HMAC-SHA256 for every POST request.
- Timestamp tolerance of ±5 minutes.
- Per-IP rate limiting.
- Token can be changed from config or command.

## Requirements

- **Paper** or **Spigot 1.20+** server
- **Java 17+**
- Meon bot with MC Bridge enabled
- Bot bridge port reachable from the Minecraft server
- `MC_BRIDGE_TOKEN` from the bot
- Optional: `MC_BRIDGE_SECRET` for HMAC

## Installation

1. Download `MeonMCBridge-2.2.0.jar` from **<YOUR_CURSEFORGE_LINK>**.
2. Place the JAR in the server's `plugins/` folder.
3. Restart the server.
4. Open `plugins/MeonMCBridge/config.yml`.
5. Set `bot-url` and `token`.
6. Run `/meonbridge reload`.
7. Check `/meonbridge status`.
8. From the owner's WhatsApp chat, run `.server group` in the target group.
9. Test with `.server test join`.

### Get the token

In the owner's private chat:

```text
.server token show
```

Copy the token into `config.yml`:

```yaml
token: "TOKEN_FROM_BOT"
```

Or set it from the server console:

```text
/meonbridge token <token>
```

Never share the token with anyone.

## Configuration

```yaml
bot-url: "http://YOUR_VM_IP:3000"
token: "TOKEN_FROM_BOT"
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

| Key | Purpose |
| --- | --- |
| `bot-url` | Bot bridge URL, without a trailing slash |
| `token` | Required token; must match `MC_BRIDGE_TOKEN` |
| `secret` | Optional; enables HMAC-SHA256 |
| `server-name` | Server name in notifications |
| `heartbeat-seconds` | Heartbeat interval; maximum 60 |
| `poll-seconds` | Command polling interval |
| `send-join` | Send join notifications |
| `send-leave` | Send leave notifications |
| `send-player-list` | Send the player list with each heartbeat |
| `allow-player-messages` | Allow `/wa` from players |
| `http-timeout-seconds` | Request timeout to the bot |
| `debug` | Log detailed messages to the console |

## Plugin commands

| Command | Purpose | Permission |
| --- | --- | --- |
| `/meonbridge status` | Show URL, token, HMAC, heartbeat, and players | `meonbridge.admin` |
| `/meonbridge reload` | Reload config | `meonbridge.admin` |
| `/meonbridge test` | Send a fake join event | `meonbridge.admin` |
| `/meonbridge ping` | Test the connection to the bot | `meonbridge.admin` |
| `/meonbridge token <token>` | Save the token | `meonbridge.admin` |
| `/meonbridge url <url>` | Save the bot URL | `meonbridge.admin` |
| `/wa <message>` | Send a message to WhatsApp | `meonbridge.wa` |

`meonbridge.admin` defaults to op. `meonbridge.wa` defaults to true.

## Commands from WhatsApp

Examples of available bot commands:

```text
.server status
.server players
.server reply Steve Hello from WhatsApp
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

## Bridge endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check without a token |
| `POST` | `/api/minecraft/event` | Join/leave/status/player message events |
| `GET` | `/api/minecraft/commands` | Command polling |
| `POST` | `/api/minecraft/command-result` | Command results |
| `GET` | `/api/minecraft/status` | Status and statistics (authenticated) |

Every endpoint except `/health` and `/` requires:

```http
Authorization: Bearer <token>
```

or:

```http
X-MC-Token: <token>
```

If `secret` is set, POST requests must include:

```http
X-MC-Timestamp: <unix-ms>
X-MC-Signature: <hmac-sha256>
```

The signature is computed from:

```text
HMAC-SHA256(secret, timestamp + "." + rawBody)
```

## Data sent by the plugin

When features are enabled, the plugin may send:

- Player name and UUID
- Platform, device, and Minecraft version
- World name, coordinates, ping, health, and game mode
- Join/leave time and session duration
- `/wa` messages
- Server status and online player list
- Console command output requested from WhatsApp

Data is sent only to the configured `bot-url`. Server administrators are responsible for informing players when chat/telemetry features are enabled.

## Compatibility

- Paper/Spigot API 1.20.4, Java 17.
- For other Minecraft versions, change `paper-api` in `pom.xml` and rebuild.
- Gson is provided by the server and is not bundled.
- No external database.

## Troubleshooting

| Symptom | Common cause |
| --- | --- |
| HTTP 401 | Plugin token differs from `MC_BRIDGE_TOKEN` |
| HTTP 401 with HMAC enabled | `secret` differs or timestamp is older than 5 minutes |
| HTTP 429 | Rate limit; increase `MC_BRIDGE_RATE_LIMIT` |
| Join/leave events missing | `send-join`/`send-leave` is false or `.server join off` was used |
| Command not executed | Plugin offline; check the heartbeat and `bot-url` |
| Empty command output | The command writes directly to the console, not to the sender |
| `/wa` rejected | `allow-player-messages: false` or the sender is not a player |
| Heartbeat interrupted | Firewall port is closed or the bot is offline |

## Support

- Meon bot: **https://github.com/Meon-XD/Meon-Botz**
- API documentation: **https://github.com/Meon-XD/Meon-Botz/blob/main/docs/MC_BRIDGE_API.md**
- CurseForge: **<YOUR_CURSEFORGE_LINK>**

---

**MeonMCBridge 2.2.0** — made by **MeonRDT** for Paper/Spigot 1.20+ servers.
