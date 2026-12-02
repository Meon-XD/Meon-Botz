# Changelog

All notable changes to OurinAI are recorded in this file.

---

## [Unreleased]

### MC Bridge v2

- Bearer token authentication plus optional HMAC-SHA256 (`MC_BRIDGE_SECRET`).
- Per-IP rate limiting (`MC_BRIDGE_RATE_LIMIT`) and `id`-based event deduplication.
- Automatic command retry up to 3 times when the plugin does not return a result.
- Join/leave events now support `world`, coordinates, ping, and automatic
  session duration when the plugin does not send `sessionSeconds`.
- New `GET /api/minecraft/status` endpoint for status and statistics.
- Bridge statistics, graceful shutdown, and debounced group renames.
- New WhatsApp commands: `.server ping|stats|endpoint|token`; `.mc bridge`.
- Auth diagnostics: the panel shows failed auth counts and the plugin token
  fingerprint, `.server token show` (owner private chat) copies the token, and the
  plugin logs 401/403 rejections to the console.
- Plugin v2.2.0: token/secret trimming, `/meonbridge token|url|ping`, token
  fingerprint in `/meonbridge status`, and a heartbeat of at most 60 seconds.

### Google Cloud Deployment

- Always Free GCE e2-micro deployment kit in `deploy/gcp/` (deploy, sync, update,
  bootstrap, systemd, IAP firewall).
- `docs/DEPLOY_GCP.md` guide.
- Reference Java plugin in `deploy/mc-plugin-java/` and the API contract in
  `docs/MC_BRIDGE_API.md`.
- `scripts/patch-voip-memory.js` is now idempotent (safe to run repeatedly).
- SIGINT/SIGTERM close the bridge and save the database before exiting.

### New Features

- `!tourl` — upload images/videos/files to free hosting (catbox.moe with
  litterbox, qu.ax, uguu.se, and tmpfiles.org fallbacks) and reply with the URL.
- `!togif` — convert animated stickers or videos to GIF.
- `!toimg` and `!tovideo` updated for animated stickers/GIFs.
- `!xnxx <url>` — download XNXX videos (premium).
- `!xnxxsearch <keywords>` — XNXX search (premium, 18+).
- `!addprem` / `!delprem` / `!listprem` — manage premium users by command;
  status is stored in the database.

---

## [1.2.0] - 2025-12-24

### New Features

**Automatic Backup System**
- Database is backed up automatically every 24 hours.
- Old backups are deleted automatically after 7 days.
- Separate backup folder in `backups/`.
- Restore from a backup at any time.

**Automatic Reconnect System**
- The bot reconnects automatically when the connection drops.
- Uses exponential backoff (increasing delay).
- Up to 10 reconnect attempts.
- Clear logs for every attempt.

**Modular Welcome/Goodbye System**
- Separate plugins: `welcome.js` and `goodbye.js`.
- Lively welcome messages with decorations.
- Per-group on/off toggle with `.welcome on/off`.
- Full contextInfo with thumbnail and newsletter.

**Simplified Configuration**
- `config.js` is easier to read and understand.
- Only 2 bot modes: `self` and `public`.
- Required changes are clearly marked.
- Detailed inline comments.

### Changes

- Bot modes simplified: `group` and `private` removed.
- `self` mode now checks `fromMe`, not just the owner.
- The group handler uses modular functions from plugins.
- Package.json version: 1.1.0 → 1.2.0.

### New Files
- `src/lib/reconnect.js` - Automatic reconnect system
- `src/lib/backup.js` - Automatic backup system
- `plugins/group/welcome.js` - Modular welcome message
- `plugins/group/goodbye.js` - Modular goodbye message

### Changed Files
- `config.js` - Simplified and reorganized
- `index.js` - Backup and reconnect integration
- `src/handler.js` - Modular welcome/goodbye and simplified mode check

---

## [1.1.0] - 2025-12-23

### New Features

**LowDB Integration**
- Migrated from custom JSON to LowDB.
- Realtime synchronization.
- Async initialization.

**LID Mapping**
- Automatic @lid to phone number conversion.
- Support for mentions and quoted messages.
- Helper functions in `lidHelper.js`.

**Auto-Owner Detection**
- The bot number is detected automatically on connection.
- Added to the owner list automatically.

**Self Mode**
- `.self on/off` command to toggle.
- Only the bot itself can access commands when enabled.

**Scheduler System**
- Daily limit reset at 00:00.
- Scheduled messages with `.schedule`.
- Persistent storage for schedules.

**EXIF + FFmpeg Integration**
- Stickers with full metadata.
- Video to WebP with contain mode.
- node-webpmux for EXIF injection.

### Added Dependencies
- `lowdb@^7.0.1`
- `node-webpmux@^3.2.1`

---

## [1.0.0] - Initial Release

### Features

- Multi-device WhatsApp connection
- Modular plugin system with hot reload
- Anti-spam and anti-call protection
- Welcome/leave messages for groups
- Owner, premium, and banned user management
- Command limits and cooldowns
- Multiple operating modes
- Custom logger with a futuristic theme

### Initial Plugins
- **main**: menu, ping, runtime, infobot, owner
- **owner**: broadcast, listowner, listprem, setmode
- **utility**: profile, sticker
- **fun**: dice, flip
