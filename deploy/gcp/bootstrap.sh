#!/usr/bin/env bash
# Bootstrap VM Debian 12 untuk Meon Bot.
# Jalankan sebagai root: sudo bash deploy/gcp/bootstrap.sh
# Mode app-only: sudo bash deploy/gcp/bootstrap.sh --app-only
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/meon-bot}"
APP_USER="${APP_USER:-meon}"
NODE_MAJOR="${NODE_MAJOR:-22}"
BRIDGE_PORT="${BRIDGE_PORT:-3000}"
APP_ONLY=0
ENV_FILE="/etc/meon-bot.env"
SERVICE_FILE="/etc/systemd/system/meon-bot.service"

if [[ "${1:-}" == "--app-only" ]]; then
    APP_ONLY=1
fi

if [[ "$(id -u)" -ne 0 ]]; then
    echo "[bootstrap] Jalankan sebagai root (sudo)." >&2
    exit 1
fi

if ! id "$APP_USER" >/dev/null 2>&1; then
    useradd --system --create-home --shell /usr/sbin/nologin "$APP_USER"
    echo "[bootstrap] User sistem dibuat: $APP_USER"
fi

if [[ "$APP_ONLY" -eq 0 ]]; then
    echo "[bootstrap] Install paket sistem..."
    apt-get update
    apt-get install -y --no-install-recommends \
        ca-certificates curl gnupg ffmpeg python3 tini tmux git procps

    NODE_MAJOR_CURRENT="0"
    if command -v node >/dev/null 2>&1; then
        NODE_MAJOR_CURRENT="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
    fi

    if [[ "$NODE_MAJOR_CURRENT" -lt 20 ]]; then
        echo "[bootstrap] Install Node.js ${NODE_MAJOR}.x dari NodeSource..."
        curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
        apt-get install -y nodejs
    fi

    echo "[bootstrap] Node: $(node -v) / npm: $(npm -v)"
fi

mkdir -p "$APP_DIR/sesi" "$APP_DIR/storage" "$APP_DIR/backups" "$APP_DIR/tmp" "$APP_DIR/src/database"

if [[ -f "$APP_DIR/.env" ]]; then
    chown "$APP_USER:$APP_USER" "$APP_DIR/.env"
    chmod 600 "$APP_DIR/.env"
fi

chown -R "$APP_USER:$APP_USER" "$APP_DIR"

if [[ -f "$APP_DIR/package-lock.json" ]]; then
    echo "[bootstrap] npm ci..."
    sudo -u "$APP_USER" bash -lc "cd '$APP_DIR' && npm ci --omit=dev"
fi

if [[ -f "$APP_DIR/scripts/patch-voip-memory.js" ]]; then
    sudo -u "$APP_USER" bash -lc "cd '$APP_DIR' && node scripts/patch-voip-memory.js"
fi

if [[ ! -f "$ENV_FILE" ]]; then
    TOKEN="$(sudo -u "$APP_USER" node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
    cat > "$ENV_FILE" <<EOF
NODE_ENV=production
PORT=${BRIDGE_PORT}
MC_BRIDGE_PORT=${BRIDGE_PORT}
SESSION_PATH=${APP_DIR}/sesi
DATABASE_PATH=${APP_DIR}/src/database
BACKUP_DIR=${APP_DIR}/backups
MC_BRIDGE_TOKEN=${TOKEN}
# MC_BRIDGE_SECRET=
# MC_BRIDGE_RATE_LIMIT=180
# MC_PUBLIC_URL=http://IP_VM:${BRIDGE_PORT}
EOF
    chmod 600 "$ENV_FILE"
    echo "[bootstrap] Token bridge baru dibuat (simpan untuk plugin Minecraft):"
    echo "            MC_BRIDGE_TOKEN=${TOKEN}"
else
    echo "[bootstrap] Environment file sudah ada, token tidak diubah: $ENV_FILE"
fi

if [[ -f "$APP_DIR/deploy/gcp/meon-bot.service" ]]; then
    cp "$APP_DIR/deploy/gcp/meon-bot.service" "$SERVICE_FILE"
else
    cat > "$SERVICE_FILE" <<'EOF'
[Unit]
Description=Meon WhatsApp Bot
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=meon
Group=meon
WorkingDirectory=/opt/meon-bot
EnvironmentFile=/etc/meon-bot.env
ExecStart=/usr/bin/env node index.js
Restart=always
RestartSec=5
KillSignal=SIGTERM
TimeoutStopSec=30
LimitNOFILE=65535
NoNewPrivileges=true
PrivateTmp=false
StandardOutput=journal
StandardError=journal
SyslogIdentifier=meon-bot

[Install]
WantedBy=multi-user.target
EOF
fi

sed -i "s|^User=.*|User=${APP_USER}|; s|^Group=.*|Group=${APP_USER}|; s|^WorkingDirectory=.*|WorkingDirectory=${APP_DIR}|" "$SERVICE_FILE"

systemctl daemon-reload
systemctl enable meon-bot
systemctl restart meon-bot

sleep 2
systemctl --no-pager --lines=15 status meon-bot || true

echo ""
echo "[bootstrap] Selesai."
echo "  Log   : sudo journalctl -u meon-bot -f"
echo "  Token : sudo grep MC_BRIDGE_TOKEN $ENV_FILE"
echo "  Env   : $ENV_FILE"
