# Meon Bot (`Meon-Botz`)

A modular WhatsApp bot built on **Ourin-MD** and **`@rexxhayanasi/elaina-baileys`**. It includes **93 commands** for downloads, search, information, games, group tools, stickers/conversion, owner controls, Clash of Clans, Minecraft news, and a two-way Minecraft server bridge.

- Runtime: **Node.js 20+**, CommonJS
- Bot version: **2.0.0**
- Author: **MeonRDT**
- Server plugin: **MeonMCBridge 2.2.0** (Java 17, Paper/Spigot 1.20+)
- Plugin CurseForge: **<YOUR_CURSEFORGE_LINK>**

> This bot uses a personal WhatsApp account. Run only one instance per session folder, and never share the `sesi/` folder, `.env`, or API credentials.

## Table of contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Full installation guide](docs/INSTALL.md)
- [Environment configuration](#environment-configuration)
- [Commands](#commands)
- [Clash of Clans](#clash-of-clans)
- [Minecraft and MeonMCBridge](#minecraft-and-meonmcbridge)
- [24/7 deployment](#247-deployment)
- [Security](#security)
- [Troubleshooting](#troubleshooting)
- [Project structure](#project-structure)

## Features

### Downloader and media
TikTok, YouTube (video/audio), Instagram, Facebook, X/Twitter, and other sites supported by yt-dlp. Includes YouTube search, an audio player, public media hosting uploads, and premium-only XNXX commands.

### Search and profiles
Search YouTube, TikTok, Instagram, Facebook, X, GitHub, or the web. View public profiles from TikTok, YouTube, X, GitHub, Facebook, and Instagram.

### Daily information
Weather and a 3-day forecast from Open-Meteo, the latest BMKG earthquakes, and a class schedule with automatic reminders.

### Games
Quick games (slots, dice, coin flip, rock-paper-scissors) and **9 interactive HTML mini apps** inside WhatsApp: chess, Dino Run, Flappy Bird, KJZO, Pinzo, Pixzo, Tic Tac Toe, Zonic, and Zonic V2.

### Group tools
Add/kick/promote/demote members, open/close groups, tag all, hidetag, welcome/goodbye, anti-link/anti-virus, group info, invite links, set name/description, and auto-join.

### Stickers and conversion
Image/video stickers, transparent text, static/animated Brat, memes, watermark changes, sticker to image/GIF/video, video/audio to MP3, audio to voice note, and premium audio sticker + voice note.

### Owner and security
Broadcast, premium users, self/public/group mode, per-group mute, scheduled messages, channel forwarding, owner list, and **AI Call Mode** to reject calls or answer calls with AI text/voice notes.

### Clash of Clans
A **read-only** tracker for clans, members, wars, CWL, raids, donations, leaderboards, inactive members, player profiles, news, and events. Automatic notifications can be sent to a group or the owner.

### Minecraft
Automatic official Minecraft news, server monitoring, online player lists, two-way chat, console command execution from WhatsApp, join/leave notifications, a group status panel, and the in-game `/wa <message>` command.

### Message utilities
`.rvo` opens view-once media from the local cache. New media is cached when received; old media that was already opened or now returns 404 cannot be recovered.

## Requirements

Required:

- **Node.js 20+** and npm
- **Git**
- A WhatsApp account for the pairing code
- An internet connection

Strongly recommended:

- **ffmpeg** — stickers, audio/video conversion, voice notes, Brat, and more.
- **python3** — runs the bundled `bin/yt-dlp` for the YouTube downloader.
- System **yt-dlp** (optional, alternative to `bin/yt-dlp`).

Optional:

- **Linux VPS** for 24/7 operation.
- **JDK 17 + Maven** if building MeonMCBridge from source.
- **Clash of Clans API token** with the bot's public IP allowlisted.
- **Paper/Spigot 1.20+ server** for MeonMCBridge.

Check the environment:

```bash
npm run doctor
```

## Installation

The full guide covers Termux, Linux/VPS, Docker, updates, backups, and troubleshooting: [`docs/INSTALL.md`](docs/INSTALL.md).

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

> If the distribution already provides Node.js >= 20, the `nodejs npm` packages from the distribution can be used.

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

Termux notes:

- Make sure `node -v` reports **v20+**.
- `ffmpeg` is required for sticker/audio/video features.
- The repository includes `bin/yt-dlp`; `python` runs it when system yt-dlp is unavailable. You can also install it with `pkg install -y yt-dlp`.
- If `npm install` fails on native packages, install `pkg install -y clang make pkg-config` and retry `npm install --omit=optional`.
- For long-running use, run the bot under `tmux`/`screen`; a VPS is still more stable for 24/7 operation.
- Keep the `sesi/` folder and `.env` private; never back them up to a public repository.

### Pairing and sessions

On the first run without a session, the bot asks for a **pairing code** for `BOT_NUMBER`. Once connected, credentials are stored in `sesi/` and pairing is not requested again.

Development:

```bash
npm run dev
```

Run only one instance. The bot uses the `storage/bot.lock` lock; a second instance exits automatically to prevent WhatsApp session conflicts (`440`).

To pair again: stop the bot, delete the `sesi/` folder, then start it again.

## Environment configuration

Minimum:

```env
OWNER_NUMBER=6281234567890
OWNER_NAME=MeonRDT
BOT_NUMBER=6281234567890
BOT_PREFIX=!,.
SESSION_PATH=./sesi
DEFAULT_CITY=Jakarta
```

A complete example with dummy values is available in [`.env.example`](.env.example). Never put real tokens in the example file.

| Variable | Description |
| --- | --- |
| `OWNER_NUMBER` | Owner number; separate multiple numbers with commas |
| `OWNER_NAME` | Owner display name |
| `BOT_NUMBER` | Bot number used for the pairing code |
| `BOT_PREFIX` | Command prefix (default `!,.`) |
| `SESSION_PATH` | WhatsApp session folder |
| `DATABASE_PATH` | lowdb database folder |
| `BACKUP_DIR` | Backup folder |
| `PREMIUM_USERS` | Initial premium numbers, comma-separated |
| `BANNED_USERS` | Banned numbers |
| `COMMAND_COOLDOWN` | Default command cooldown in seconds |
| `OWNER_BYPASS_COOLDOWN` | `true` lets the owner bypass cooldowns |
| `DEFAULT_CITY` | Default city for `!cuaca` |
| `JADWAL_ENABLED` | Enable/disable schedule reminders |
| `JADWAL_TIMEZONE` | Schedule timezone (default `Asia/Makassar`) |
| `JADWAL_REMINDER_MINUTES` | Reminder lead time before a schedule |
| `LOGO_URL` / `THUMBNAIL_URL` | HTTPS menu thumbnail |
| `LOGO_FILE` | Local thumbnail |
| `SOURCE_URL` | Source/website shown in bot info |
| `DOWNLOAD_MAX_MB` | Downloader size limit |
| `YTDLP_PATH` | Alternative yt-dlp path |
| `YTDLP_COOKIES` / `YTDLP_COOKIES_B64` | Cookies for login-gated content |
| `YTDLP_YOUTUBE_CLIENT` | yt-dlp YouTube client order |
| `SCRIPTMIND_ENDPOINT` | Primary YouTube media resolver |
| `PYTHON` / `FFMPEG_PATH` | Python/ffmpeg binaries |
| `FONT_PATH` / `FONT_BOLD_PATH` | Text sticker fonts |
| `SEARX_URLS` | SearXNG instances, comma-separated |
| `MEDIA_HOST_MAX_MB` / `MEDIA_HOST_TIMEOUT_MS` | `!tourl` upload limits |
| `XNXX_MAX_MB`, `XNXX_BASE_URL`, `XNXX_TIMEOUT_MS` | XNXX configuration |
| `RVO_CACHE_TTL_MS` | View-once cache lifetime (default 7 days) |
| `RVO_CACHE_MAX_MB` / `RVO_CACHE_TOTAL_MB` | View-once cache limits |
| `MC_BRIDGE_TOKEN` | Required Minecraft plugin token |
| `MC_BRIDGE_SECRET` | Optional; enables HMAC-SHA256 |
| `MC_BRIDGE_PORT` | Bridge HTTP port (default 3000/`PORT`) |
| `MC_BRIDGE_RATE_LIMIT` | Requests per IP per minute |
| `MC_PUBLIC_URL` | Public bridge URL |
| `MC_GROUP_JID` | Default Minecraft notification group |
| `MC_NEWS_URL` / `MC_NEWS_INTERVAL_MINUTES` | Minecraft news source and interval |
| `COC_API_TOKEN` | Official Clash of Clans API JWT |
| `COC_CLAN_TAG` | Default clan tag |
| `COC_NEWS_URL` / `COC_NEWS_INTERVAL_MINUTES` | Clash of Clans news |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | AI Call Mode configuration |
| `AI_STT_MODEL`, `AI_TTS_MODEL`, `AI_VOICE` | Speech-to-text/text-to-speech |
| `CALL_MODE` | Initial call mode |
| `WEBSITE_UPLOAD_API_URL`, `WEBSITE_UPLOAD_SECRET` | Website upload |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Upload storage |

## Commands

Default prefixes are `!` and `.`. Access labels: **Owner**, **Premium**, **Group**, **Admin**, **Bot admin**.

### Downloader (3)

| Command | Purpose | Access |
| --- | --- | --- |
| `download` (`tiktok`, `youtube`, `ytmp4`, `instagram`, `facebook`, `twitter`, `dl`) | Download media from TikTok, YouTube, Instagram, Facebook, X, and yt-dlp | Everyone |
| `play` | Search for one YouTube video and send its audio | Everyone |
| `xnxx` | Download an XNXX video (18+) | Premium |

### Fun (4)

| Command | Purpose |
| --- | --- |
| `dadu [sides]` | Roll dice |
| `koin` | Flip a coin |
| `slot` | Play slots |
| `suit batu\|gunting\|kertas` | Rock-paper-scissors |

### Games (9)

All games are interactive HTML mini apps; add `web` to open the web version.

| Command | Purpose |
| --- | --- |
| `catur` | Mini chess |
| `dinorun` | Dino runner |
| `flappy` | Flappy Bird |
| `kjzo` | VEMZO-themed chase runner |
| `pinzo` | 7-key piano |
| `pixzo` | Pixel maze |
| `xozo` | Tic Tac Toe against a bot |
| `zonic` | Speed adventure |
| `zonicv2` | Zonic with lasers and bosses |

### Info (3)

| Command | Purpose |
| --- | --- |
| `cuaca [city]` | Weather and 3-day forecast |
| `gempa [count]` | Latest BMKG earthquakes |
| `jadwal [day\|status\|test]` | Class schedule and automatic reminders |

### Main (5)

| Command | Purpose |
| --- | --- |
| `menu` | Main menu and per-category menus |
| `infobot` | Full bot information |
| `owner` | Owner contact |
| `ping` | Response time and status |
| `runtime` | Uptime and statistics |

### Search and stalker (4)

| Command | Purpose | Access |
| --- | --- | --- |
| `yts <keywords>` | Search YouTube videos | Everyone |
| `search [platform] <keywords>` | Search YouTube/TikTok/Instagram/Facebook/X/GitHub/web | Everyone |
| `stalk <platform> <username>` | Public social media profile | Everyone |
| `xnxxsearch <keywords>` | Search XNXX videos (18+) | Premium |

### Group (25)

| Command | Purpose |
| --- | --- |
| `add` | Add a member |
| `kick` | Remove a member |
| `promote` / `demote` | Promote/demote an admin |
| `adminlist` | List admins |
| `groupinfo` | Group information |
| `cekidgc` | Current group JID |
| `linkgroup` / `resetlink` | View/reset the invite link |
| `open` / `close` | Open/close the group |
| `setname` | Change the group name |
| `setdesc` | Change the description |
| `tagall` / `hidetag` | Mention all members |
| `delete` | Delete the replied message |
| `welcome` / `goodbye` | Set welcome/goodbye messages |
| `antispam` | Anti-link, anti-virus, anti-virtext, and punishment |
| `setjoin` / `deljoin` / `listjoin` | Manage auto-join targets |
| `create` | Create an auto-join configuration |
| `join` | Join an auto-join group |
| `leavegroup` | Make the bot leave the group (Owner) |

### Owner (17)

Owner plugin category. `sendmsg` and `sendwarn` can be used by **premium users in groups**; other owner control commands are **owner-only**.

| Command | Purpose |
| --- | --- |
| `broadcast <message>` | Broadcast to registered users |
| `setmode <public\|self\|group>` | Change the bot mode |
| `self [on\|off]` | Allow only the bot itself to access commands |
| `mute` / `unmute` | Disable/enable the bot in a group |
| `listmute` | List muted groups |
| `addprem` / `delprem` / `listprem` | Manage premium users |
| `listowner` | List owners |
| `schedule <add\|list\|del\|status>` | Scheduled messages |
| `setchforward` / `getchforward` / `resetchforward` | Media forwarding destination |
| `sendmsg <message>` | Send chat to the Minecraft server |
| `sendwarn <message>` | Send a warning/title to all players |
| `callmode` | Configure AI Call Mode (`reject`, AI text, auto-reject + voice note) |

### Tools and stickers (18)

| Command | Purpose | Access |
| --- | --- | --- |
| `stext` | Turn text into a transparent sticker | Everyone |
| `brat` | Static/animated Brat sticker | Everyone |
| `smeme` | Top/bottom meme sticker | Everyone |
| `swm` | Change a sticker watermark | Everyone |
| `toimg` | Sticker to image | Everyone |
| `tovideo` | Animated sticker to MP4 | Everyone |
| `togif` | Sticker/video to GIF | Everyone |
| `tomp3` | Video/audio to MP3 | Everyone |
| `tovn` | Audio/video to voice note | Everyone |
| `sa` | Audio sticker + voice note | Premium |
| `tourl` | Upload media to public hosting | Everyone |
| `cskin` | Build a `.mcpack` skin pack from skin photos | Everyone |
| `rvo` | Open view-once media | Everyone |
| `cekidch` | Check a channel JID | Everyone |
| `sendvn` / `sendvideo` / `sendch` | Send media to a channel | Owner |
| `upload` | Upload photos/files to the PTI website | Owner |

### Utility (5)

| Command | Purpose | Access |
| --- | --- | --- |
| `profile [@user]` | User profile | Everyone |
| `sticker` | Show the tools/stickers section | Everyone |
| `coc` | Clash of Clans read-only tracker | Everyone/Owner |
| `mc` | Minecraft news and status | Everyone/Owner |
| `server` | Minecraft server monitoring and control | Premium/Owner |

## Clash of Clans

`.coc` is a **read-only** tracker. The bot cannot attack, donate, or change clan data.

Data commands:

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

Owner commands:

```text
.coc set clan <tag>
.coc set group here
.coc set target group|owner|both
.coc set notify group|owner|news on|off
.coc set interval <minutes>
.coc set activeinterval <minutes>
.coc set newsinterval <minutes>
.coc set inactive <days>
.coc set warreminder <hours>
.coc on | .coc off | .coc poll | .coc reset
```

Setup:

1. Create a JWT API token at [developer.clashofclans.com](https://developer.clashofclans.com).
2. Allowlist the bot's **public IP** on that token. The token fails if the IP changes.
3. Set `COC_API_TOKEN` and `COC_CLAN_TAG` in `.env`.
4. Run `.coc set clan #TAG`, `.coc set group here` in the target group, then `.coc on`.

Tracking does not run without a valid clan tag and token. Clan Games is not available in the official API.

## Minecraft and MeonMCBridge

The bot exposes an HTTP bridge for the server plugin. The plugin sends join/leave/status events and polls for commands from WhatsApp.

### Minecraft commands in the bot

| Command | Purpose |
| --- | --- |
| `.mc status` | Notification, group, interval, and bridge status |
| `.mc news` | Latest official Minecraft news |
| `.mc version` | Latest Minecraft version |
| `.mc check` | Check news now |
| `.mc set notif on\|off` | Enable automatic notifications (Owner) |
| `.mc set group here\|<jid>` | News target group (Owner) |
| `.mc set interval <minutes>` | News check interval, minimum 5 minutes (Owner) |
| `.server status` | Server and bridge summary |
| `.server players` | Online players, world, coordinates, ping, health |
| `.server reply <name> <message>` | Send a message to a player |
| `.server chat on\|off` | Enable player messages from the game |
| `.server count on\|off` | Show the player count in the group name |
| `.server commands` | List server commands |
| `.server ping` | Check the bridge and heartbeat |
| `.server stats` | Event/command statistics |
| `.server endpoint` | Plugin endpoint URL |
| `.server token` / `.server token show` | Fingerprint/token (`show` only in the owner's private chat) |
| `.server group` / `.server group off` | Set/remove the target group |
| `.server join on\|off` / `.server leave on\|off` | Join/leave notifications |
| `.server name <name>` | Server name |
| `.server panel on\|off` | Server status in the group name |
| `.server rename on\|off` | Panel alias |
| `.server test join\|leave` | Test notifications |
| `.server cmd <command>` | Run a console command |

`.sendmsg` sends chat to the server; `.sendwarn` sends a warning title to all players.

### Bridge endpoints

Default port `3000` (or `PORT`/`MC_BRIDGE_PORT`):

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check without a token |
| `POST` | `/api/minecraft/event` | Join/leave/status/player message events |
| `GET` | `/api/minecraft/commands` | Plugin command polling |
| `POST` | `/api/minecraft/command-result` | Command results |
| `GET` | `/api/minecraft/status` | Status and statistics (authenticated) |

Authentication:

- Every endpoint except `/health` and `/` requires `Authorization: Bearer <MC_BRIDGE_TOKEN>` or `X-MC-Token`.
- If `MC_BRIDGE_SECRET` is set, POST requests must include `X-MC-Timestamp` and `X-MC-Signature`.
- Signature: `HMAC-SHA256(secret, timestamp + "." + rawBody)`, with a ±5 minute tolerance.
- Events with duplicate IDs within 5 minutes are ignored.

Full contract: [`docs/MC_BRIDGE_API.md`](docs/MC_BRIDGE_API.md).

### MeonMCBridge installation

Plugin: **MeonMCBridge 2.2.0** — **<YOUR_CURSEFORGE_LINK>**

1. Download `MeonMCBridge-2.2.0.jar` from CurseForge or build it from source.
2. Copy the JAR into the `plugins/` folder of a Paper/Spigot 1.20+ server.
3. Restart the server.
4. Open `plugins/MeonMCBridge/config.yml`.
5. Set `bot-url`, `token`, and optionally `secret`.
6. Run `/meonbridge reload`, then `/meonbridge status`.
7. In the owner's WhatsApp: `.server group` in the target group, then `.server test join`.

```yaml
bot-url: "http://YOUR_VM_IP:3000"
token: "TOKEN_FROM_MC_BRIDGE_TOKEN"
secret: ""
server-name: "SMP Meon"
heartbeat-seconds: 30
poll-seconds: 2
send-join: true
send-leave: true
send-player-list: true
allow-player-messages: true
http-timeout-seconds: 10
debug: false
```

Get the token with `.server token show` in the owner's private chat, then:

```text
/meonbridge token <token>
/meonbridge url http://YOUR_VM_IP:3000
/meonbridge reload
/meonbridge status
/meonbridge ping
/meonbridge test
```

Plugin commands:

| Command | Purpose | Permission |
| --- | --- | --- |
| `/meonbridge status` | URL, token, HMAC, heartbeat, and players | `meonbridge.admin` |
| `/meonbridge reload` | Reload config | `meonbridge.admin` |
| `/meonbridge test` | Send a fake join event | `meonbridge.admin` |
| `/meonbridge ping` | Test the connection to the bot | `meonbridge.admin` |
| `/meonbridge token <token>` | Save the token | `meonbridge.admin` |
| `/meonbridge url <url>` | Save the bot URL | `meonbridge.admin` |
| `/wa <message>` | Send a message to WhatsApp | `meonbridge.wa` (default true) |

`.server cmd` output note: the plugin uses a sender proxy that captures `sendMessage`. Most vanilla/common plugin commands are captured, but plugins that write directly to the console/log may produce empty output even when the command succeeds.

Build from source:

```bash
cd deploy/mc-plugin-java
mvn -q package
```

The output is `target/MeonMCBridge-2.2.0.jar`.

Full plugin documentation and the ready-to-paste CurseForge text:
[`deploy/mc-plugin-java/README.md`](deploy/mc-plugin-java/README.md) and
[`deploy/mc-plugin-java/CURSEFORGE.md`](deploy/mc-plugin-java/CURSEFORGE.md).

## 24/7 deployment

### Docker

```bash
docker build -t meon-bot .
docker run -d --name meon-bot --env-file .env \
  -v "$PWD/sesi:/app/data/sesi" \
  -v "$PWD/storage:/app/storage" \
  -p 3000:3000 meon-bot
```

### Google Cloud

Full guide: [`docs/DEPLOY_GCP.md`](docs/DEPLOY_GCP.md).

```bash
cp deploy/gcp/config.env.example deploy/gcp/config.env
bash deploy/gcp/deploy.sh
```

The script provisions an Always Free e2-micro VM, bridge firewall, systemd service, and bridge token. Update the code with:

```bash
bash deploy/gcp/update.sh
```

### Public bridge notes

If the bot and Minecraft server run on different machines, open the bridge port only to the Minecraft server IP. Never expose the bridge without a token. For production, use `MC_BRIDGE_SECRET` (HMAC) and an HTTPS reverse proxy when possible.

## Security

- Never commit `.env`, `sesi/`, `storage/`, `backups/`, `tmp/`, `sesi-lama-*/`, or any file containing tokens.
- Never share the bridge token, AI API key, CoC token, or Supabase service key.
- The bridge token is only for the plugin; show it only in the owner's private chat.
- Use a random token: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- Restrict HTTP bridge access with a firewall.
- Review `.gitignore` before pushing to GitHub.

## Troubleshooting

| Symptom | Common cause |
| --- | --- |
| `Disconnected. Status: 440` | The session is used by another process; stop duplicate instances |
| `Disconnected. Status: 401` | Session logged out; delete `sesi/` and pair again |
| Pairing code does not appear | Wrong `BOT_NUMBER` or an old session still exists |
| Sticker/audio fails | `ffmpeg` is missing; set `FFMPEG_PATH` |
| YouTube downloader fails | yt-dlp/Python is missing or cookies are required |
| `!upload` fails | One of the four upload/Supabase variables is missing |
| CoC error 403 | The token is not allowlisted for the bot's public IP |
| Plugin HTTP 401 | The plugin token differs from `MC_BRIDGE_TOKEN` |
| Plugin HTTP 401 with HMAC enabled | `secret` differs or the timestamp is older than 5 minutes |
| Plugin HTTP 429 | Rate limit; increase `MC_BRIDGE_RATE_LIMIT` |
| Join/leave events missing | `send-join`/`send-leave` is false or `.server join off` was used |
| `.rvo` fails | Old media was already opened/404 or is not cached |
| Empty `.server cmd` output | The command writes directly to the console, not to the sender |

## Project structure

```text
bot/
├── index.js
├── config.js
├── src/
│   ├── connection.js
│   ├── handler.js
│   ├── database/
│   └── lib/
│       ├── plugins.js
│       ├── serialize.js
│       ├── viewOnceCache.js
│       ├── mcBridge.js
│       ├── mcNews.js
│       ├── coc.js
│       ├── downloader.mjs
│       ├── social.mjs
│       ├── info.mjs
│       └── games.mjs
├── plugins/
│   ├── main/
│   ├── download/
│   ├── search/
│   ├── info/
│   ├── fun/
│   ├── game/
│   ├── group/
│   ├── owner/
│   ├── tools/
│   └── utility/
├── deploy/
│   ├── gcp/
│   └── mc-plugin-java/
├── docs/
│   ├── MC_BRIDGE_API.md
│   └── DEPLOY_GCP.md
├── assets/
├── bin/
├── sesi/
├── storage/
├── .env.example
└── package.json
```

## License

ISC — see the `package.json` metadata. MeonMCBridge is distributed for Paper/Spigot 1.20+ servers and requires a running Meon bot.
