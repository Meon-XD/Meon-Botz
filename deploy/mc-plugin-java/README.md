# MeonMCBridge

A **Paper/Spigot 1.20+** plugin that connects a Minecraft server to the **Meon WhatsApp bot**. The plugin sends player events and server status to the bot, then receives console commands and chat messages from WhatsApp.

- Version: **2.2.0**
- Java: **17+**
- API: **Paper/Spigot 1.20+**
- Main class: `id.meon.mcbridge.MeonMCBridge`
- CurseForge: **<YOUR_CURSEFORGE_LINK>**

> This plugin requires a running Meon bot that the Minecraft server can reach. The plugin does not work standalone.

## Features

- **Join/leave events** with name, UUID, platform, device, version, world, coordinates, ping, and session duration.
- **Heartbeat** with server status and online player list (name, world, coordinates, ping, health, game mode).
- **Command polling** from WhatsApp, executed through the server console.
- Sends command results (success and output) back to the bot.
- **Two-way chat**: the bot can message players, and players can use `/wa <message>`.
- Optional **HMAC-SHA256** authentication for POST requests.
- Admin commands `/meonbridge status|reload|test|ping|token|url`.

## Requirements

- **Paper** or **Spigot 1.20+** server
- **Java 17+**
- A running Meon bot with MC Bridge enabled
- A `bot-url` reachable from the Minecraft server
- The `MC_BRIDGE_TOKEN` from the bot
- Optional: `MC_BRIDGE_SECRET` for HMAC

## Installation

1. Download `MeonMCBridge-2.2.0.jar` from CurseForge: **<YOUR_CURSEFORGE_LINK>**
2. Copy the JAR into the server's `plugins/` folder.
3. Restart the server.
4. Open `plugins/MeonMCBridge/config.yml`.
5. Set `bot-url` and `token`.
6. Run `/meonbridge reload`.
7. Check `/meonbridge status`.
8. From the owner's WhatsApp chat, set the target group with `.server group`, then test with `.server test join`.

### Get the token from the bot

In the owner's private chat:

```text
.server token show
```

Copy the token into one of these locations:

```yaml
token: "TOKEN_FROM_BOT"
```

Or from the server console:

```text
/meonbridge token <token>
```

Never show the token in a group or share it with anyone.

## Configuration

```yaml
# WhatsApp bot URL without a trailing slash.
bot-url: "http://YOUR_VM_IP:3000"

# Must match MC_BRIDGE_TOKEN in the bot's .env.
token: "TOKEN_FROM_BOT"

# Optional. If set, must match MC_BRIDGE_SECRET in the bot's .env.
secret: ""

server-name: "Minecraft Server"

# Maximum 60 seconds.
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
| `bot-url` | Bot bridge URL, e.g. `http://VM_IP:3000` |
| `token` | Bridge token; must match `MC_BRIDGE_TOKEN` |
| `secret` | Optional; enables HMAC-SHA256 |
| `server-name` | Server name in notifications |
| `heartbeat-seconds` | Heartbeat interval; maximum 60 |
| `poll-seconds` | Command polling interval |
| `send-join` | Send join notifications |
| `send-leave` | Send leave notifications |
| `send-player-list` | Send the player list with each heartbeat |
| `allow-player-messages` | Allow `/wa` from players |
| `http-timeout-seconds` | HTTP request timeout |
| `debug` | Log detailed messages to the console |

## Plugin commands

| Command | Purpose | Permission |
| --- | --- | --- |
| `/meonbridge status` | Show URL, token, HMAC, heartbeat, and players | `meonbridge.admin` |
| `/meonbridge reload` | Reload `config.yml` | `meonbridge.admin` |
| `/meonbridge test` | Send a fake join event to the bot | `meonbridge.admin` |
| `/meonbridge ping` | Test the connection to the bot | `meonbridge.admin` |
| `/meonbridge token <token>` | Save the token | `meonbridge.admin` |
| `/meonbridge url <url>` | Save `bot-url` | `meonbridge.admin` |
| `/wa <message>` | Send a message to WhatsApp | `meonbridge.wa` |

Permissions:

- `meonbridge.admin` — defaults to op.
- `meonbridge.wa` — defaults to true.

## Bridge endpoints

The bot uses port `3000` by default, or `PORT`/`MC_BRIDGE_PORT`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check without a token |
| `POST` | `/api/minecraft/event` | Join/leave/status/player message events |
| `GET` | `/api/minecraft/commands` | Plugin command polling |
| `POST` | `/api/minecraft/command-result` | Command results |
| `GET` | `/api/minecraft/status` | Status and statistics (authenticated) |

Authentication:

- Every endpoint except `/health` and `/` requires `Authorization: Bearer <token>` or `X-MC-Token`.
- If `secret` is set, POST requests must include `X-MC-Timestamp` and `X-MC-Signature`.
- Signature: `HMAC-SHA256(secret, timestamp + "." + rawBody)`.
- Timestamp tolerance: ±5 minutes.

See the full contract in [`docs/MC_BRIDGE_API.md`](../../docs/MC_BRIDGE_API.md).

## Data sent by the plugin

When features are enabled, the plugin may send:

- Player name and UUID
- Platform, device, and Minecraft version
- World name and coordinates
- Ping, health, and game mode
- Join/leave time and session duration
- `/wa` messages written by players
- Server status and online player list
- Console command output requested from WhatsApp

Data is sent only to the configured `bot-url`. Server administrators are responsible for informing players when chat/telemetry features are enabled.

## Command output limitations

Commands run through `Bukkit.dispatchCommand` with a proxy sender that captures `sendMessage`. Most vanilla and common plugin commands send feedback to the sender, so their output is captured. Plugins that write directly to the server console/log may return empty output even when the command succeeds.

Commands that require a `ConsoleCommandSender` still work because the proxy implements that interface. Commands that call Paper-specific methods outside the proxy interface may fail.

## Build from source

Requires JDK 17 and Maven.

```bash
cd deploy/mc-plugin-java
mvn -q package
```

Output:

```text
target/MeonMCBridge-2.2.0.jar
```

Gson is provided by the server and is not bundled. To target another Minecraft version, change `paper-api` in `pom.xml` and rebuild.

## Compatibility

- Paper/Spigot API 1.20.4, Java 17.
- No external database.
- Does not modify the world, players, or server configuration other than the plugin config file.
- Every command from WhatsApp runs as the console; only give bot access to trusted owners.

## Troubleshooting

| Symptom | Common cause |
| --- | --- |
| HTTP 401 | Plugin token differs from `MC_BRIDGE_TOKEN` |
| HTTP 401 with HMAC enabled | `secret` differs or timestamp is older than 5 minutes |
| HTTP 429 | Rate limit; increase `MC_BRIDGE_RATE_LIMIT` |
| Join/leave events missing | `send-join`/`send-leave` is false or `.server join off` was used |
| Command not executed | Bot reports the plugin offline; check the heartbeat |
| Empty output | The command does not send feedback to the sender |
| `/wa` rejected | `allow-player-messages: false` or the sender is not a player |
| Heartbeat interrupted | Wrong `bot-url`, blocked firewall port, or bot offline |

## CurseForge

CurseForge page: **<YOUR_CURSEFORGE_LINK>**

A ready-to-paste description is available in [`CURSEFORGE.md`](CURSEFORGE.md).
