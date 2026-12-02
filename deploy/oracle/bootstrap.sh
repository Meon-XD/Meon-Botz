#!/usr/bin/env bash
# Bootstrap Meon Bot di Oracle Cloud Always Free (Ubuntu 22.04/24.04).
# Jalankan di VM sebagai root, dari folder project hasil extract:
#   sudo bash deploy/oracle/bootstrap.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

APP_DIR="${APP_DIR:-/opt/meon-bot}"
APP_USER="${APP_USER:-meon}"
NODE_MAJOR="${NODE_MAJOR:-22}"
BRIDGE_PORT="${BRIDGE_PORT:-3000}"
ENV_FILE="/etc/meon-bot.env"
SERVICE_FILE="/etc/systemd/system/meon-bot.service"

if [[ "$(id -u)" -ne 0 ]]; then
    echo "[bootstrap] Jalankan sebagai root (sudo)." >&2
    exit 1
fi

echo "[bootstrap] Install paket sistem..."
export DEBIAN_FRONTEND=noninteractive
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

# Swap untuk instance RAM kecil (Always Free AMD micro = 1GB).
if [[ ! -f /swapfile ]]; then
    echo "[bootstrap] Membuat swap 2GB..."
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! id "$APP_USER" >/dev/null 2>&1; then
    useradd --system --create-home --shell /usr/sbin/nologin "$APP_USER"
    echo "[bootstrap] User sistem dibuat: $APP_USER"
fi

echo "[bootstrap] Salin project ke $APP_DIR ..."
mkdir -p "$APP_DIR"
if [[ "$ROOT_DIR" != "$APP_DIR" ]]; then
    tar -czf - -C "$ROOT_DIR" \
        --exclude='./node_modules' \
        --exclude='./sesi*' \
        --exclude='./storage' \
        --exclude='./backups' \
        --exclude='./tmp' \
        --exclude='./.git' \
        --exclude='./VEMZO.zip' \
        --exclude='*.log' \
        . \
    | tar -xzf - -C "$APP_DIR"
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
else
    sudo -u "$APP_USER" bash -lc "cd '$APP_DIR' && npm install --omit=dev"
fi

if [[ -f "$APP_DIR/scripts/patch-voip-memory.js" ]]; then
    sudo -u "$APP_USER" bash -lc "cd '$APP_DIR' && node scripts/patch-voip-memory.js" || true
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

sleep 3
systemctl --no-pager --lines=15 status meon-bot || true

cat <<EOF

============================================================
Selesai.
  Log   : sudo journalctl -u meon-bot -f
  Status: sudo systemctl status meon-bot --no-pager
  Env   : $ENV_FILE
============================================================
EOF
