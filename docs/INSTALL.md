# Meon Bot Installation Guide

This guide covers installation on **Termux**, **Linux/VPS**, and **Docker**.

## Prerequisites

| Requirement | Required | Purpose |
| --- | --- | --- |
| Node.js 20+ | Yes | Bot runtime |
| npm | Yes | Install dependencies |
| Git | Yes | Clone/update the repository |
| ffmpeg | Strongly recommended | Stickers, audio, video, voice notes, Brat |
| python3 | Strongly recommended | Runs the bundled `bin/yt-dlp` |
| yt-dlp | Optional | Alternative YouTube downloader |
| WhatsApp account | Yes | Pairing code |
| Internet | Yes | All online features |
| Linux VPS | Optional | More stable 24/7 operation |

Check the Node.js version:

```bash
node -v
npm -v
```

Check the environment after installation:

```bash
npm run doctor
```

## Termux installation

### 1. Prepare Termux

```bash
pkg update && pkg upgrade -y
pkg install -y nodejs-lts git ffmpeg python
```

Optional, if you need access to Android storage:

```bash
termux-setup-storage
```

Optional, system YouTube downloader:

```bash
pkg install -y yt-dlp
```

### 2. Clone the repository

```bash
git clone https://github.com/Meon-XD/Meon-Botz.git
cd Meon-Botz
```

If the folder already exists and you want to update it:

```bash
cd Meon-Botz
git pull
```

### 3. Install dependencies

```bash
npm install --omit=optional
```

If native dependencies fail:

```bash
pkg install -y clang make pkg-config
npm install --omit=optional
```

### 4. Create `.env`

```bash
cp .env.example .env
nano .env
```

Minimum values:

```env
OWNER_NUMBER=6281234567890
OWNER_NAME=MeonRDT
BOT_NUMBER=6281234567890
BOT_PREFIX=!,.
SESSION_PATH=./sesi
DEFAULT_CITY=Jakarta
```

Replace the numbers with real numbers. Do not use dummy tokens for paid/API services.

### 5. Check and start

```bash
npm run doctor
npm start
```

On the first run, enter the bot number when prompted, then use the **pairing code** in WhatsApp:

```text
Settings > Linked devices > Link a device > Link with phone number instead
```

### 6. Run long-term on Termux

Use `tmux`:

```bash
pkg install -y tmux
tmux new -s meon
cd ~/Meon-Botz
npm start
```

Detach without stopping the bot: press `Ctrl+b`, then `d`.

Reattach to the session:

```bash
tmux attach -t meon
```

Stop the bot: press `Ctrl+c` inside the session.

## Linux / Ubuntu / Debian / VPS installation

### 1. Install base packages

```bash
sudo apt update
sudo apt install -y git curl ffmpeg python3
```

If Node.js is missing or older than 20:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

Or use Node 22:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

### 2. Clone and install

```bash
git clone https://github.com/Meon-XD/Meon-Botz.git
cd Meon-Botz
npm ci --omit=optional
cp .env.example .env
nano .env
npm run doctor
npm start
```

To use the npm-bundled `ffmpeg-static`/`youtube-dl-exec`:

```bash
npm ci
```

### 3. Run as a systemd service

Example user service:

```bash
mkdir -p ~/.config/systemd/user
nano ~/.config/systemd/user/meon-bot.service
```

Contents:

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

Enable it:

```bash
systemctl --user daemon-reload
systemctl --user enable --now meon-bot.service
systemctl --user status meon-bot.service
journalctl --user -u meon-bot.service -f
```

Replace `/home/USER/Meon-Botz` with the real path.

## Docker installation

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

View logs:

```bash
docker logs -f meon-bot
```

Stop/remove:

```bash
docker stop meon-bot
docker rm meon-bot
```

## Update the bot

```bash
cd Meon-Botz
git pull
npm install --omit=optional
npm run doctor
npm start
```

If using a service:

```bash
systemctl --user restart meon-bot.service
```

If using Docker:

```bash
docker stop meon-bot
docker rm meon-bot
docker build -t meon-bot .
```

Then run the `docker run` command again.

## Backup and server migration

Keep these files/folders:

- `.env`
- `sesi/`
- `src/database/`
- `storage/` if it contains important configuration

Never store `.env` or `sesi/` in a GitHub repository.

## Installation troubleshooting

| Problem | Solution |
| --- | --- |
| `node -v` < 20 | Install Node 20+ (`nodejs-lts` on Termux) |
| `npm install` fails | Install `clang make pkg-config`, then retry with `--omit=optional` |
| `ffmpeg not found` | Install `ffmpeg` or run `npm i ffmpeg-static` |
| `yt-dlp not found` | Install `python` + `yt-dlp`, or keep using `bin/yt-dlp` |
| `Disconnected. Status: 440` | Stop other instances; delete `sesi/` and pair again |
| `Disconnected. Status: 401` | Session logged out; delete `sesi/` and pair again |
| Cannot edit `.env` | Install `nano`, or use another editor |
| Phone sleeps and the bot stops | Disable battery optimization for Termux, or use a VPS |

## Minecraft plugin

To install the Minecraft server plugin, read:

- [`deploy/mc-plugin-java/README.md`](../deploy/mc-plugin-java/README.md)
- [`deploy/mc-plugin-java/CURSEFORGE.md`](../deploy/mc-plugin-java/CURSEFORGE.md)
