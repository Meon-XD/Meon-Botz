#!/usr/bin/env bash
# Upload project ke VM lalu jalankan bootstrap.
# Pemakaian:
#   bash deploy/gcp/sync.sh          # update aplikasi saja
#   bash deploy/gcp/sync.sh --full   # install paket sistem + aplikasi (pertama kali)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
CONFIG_FILE="$SCRIPT_DIR/config.env"
FULL=0
[[ "${1:-}" == "--full" ]] && FULL=1

if [[ -z "${INSTANCE_NAME:-}" ]]; then
    if [[ ! -f "$CONFIG_FILE" ]]; then
        echo "[sync] $CONFIG_FILE tidak ada. Jalankan deploy.sh dulu." >&2
        exit 1
    fi
    # shellcheck disable=SC1090
    source "$CONFIG_FILE"
fi

: "${ZONE:?ZONE belum diisi}"
: "${APP_DIR:=/opt/meon-bot}"
: "${APP_USER:=meon}"
: "${BRIDGE_PORT:=3000}"
: "${NODE_MAJOR:=22}"

SSH_CMD=(gcloud compute ssh "$INSTANCE_NAME" --zone="$ZONE" --tunnel-through-iap --quiet)

echo "[sync] Upload project ke $INSTANCE_NAME:$APP_DIR ..."
tar -czf - -C "$ROOT_DIR" \
    --exclude='./node_modules' \
    --exclude='./sesi' \
    --exclude='./storage' \
    --exclude='./backups' \
    --exclude='./tmp' \
    --exclude='./.git' \
    --exclude='./VEMZO.zip' \
    --exclude='./deploy/gcp/config.env' \
    --exclude='*.log' \
    . \
| "${SSH_CMD[@]}" --command "sudo mkdir -p '$APP_DIR' && sudo tar -xzf - -C '$APP_DIR' --strip-components=1"

echo "[sync] Bootstrap aplikasi..."
if [[ "$FULL" -eq 1 ]]; then
    "${SSH_CMD[@]}" --command "sudo env APP_DIR='$APP_DIR' APP_USER='$APP_USER' BRIDGE_PORT='$BRIDGE_PORT' NODE_MAJOR='$NODE_MAJOR' bash '$APP_DIR/deploy/gcp/bootstrap.sh'"
else
    "${SSH_CMD[@]}" --command "sudo env APP_DIR='$APP_DIR' APP_USER='$APP_USER' BRIDGE_PORT='$BRIDGE_PORT' NODE_MAJOR='$NODE_MAJOR' bash '$APP_DIR/deploy/gcp/bootstrap.sh' --app-only"
fi

echo "[sync] Selesai."
