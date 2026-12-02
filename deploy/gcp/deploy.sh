#!/usr/bin/env bash
# Deploy Meon Bot ke Google Compute Engine e2-micro (Always Free).
# Prasyarat: gcloud CLI sudah login (gcloud auth login) dan billing aktif.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
CONFIG_FILE="$SCRIPT_DIR/config.env"

if [[ ! -f "$CONFIG_FILE" ]]; then
    cp "$SCRIPT_DIR/config.env.example" "$CONFIG_FILE"
    echo "[deploy] File konfigurasi dibuat: $CONFIG_FILE"
    echo "[deploy] Isi PROJECT_ID dan MC_SERVER_CIDR, lalu jalankan ulang."
    exit 1
fi

# shellcheck disable=SC1090
source "$CONFIG_FILE"

: "${MACHINE_TYPE:=e2-micro}"
: "${DISK_SIZE:=30GB}"
: "${DISK_TYPE:=pd-standard}"
: "${IMAGE_FAMILY:=debian-12}"
: "${IMAGE_PROJECT:=debian-cloud}"
: "${NODE_MAJOR:=22}"

for key in PROJECT_ID REGION ZONE INSTANCE_NAME BRIDGE_PORT MC_SERVER_CIDR APP_DIR APP_USER MACHINE_TYPE DISK_SIZE DISK_TYPE IMAGE_FAMILY IMAGE_PROJECT; do
    if [[ -z "${!key:-}" ]]; then
        echo "[deploy] Variabel $key belum diisi di $CONFIG_FILE" >&2
        exit 1
    fi
done

if [[ "$PROJECT_ID" == "gcp-project-id-kamu" || "$MC_SERVER_CIDR" == "203.0.113.10/32" ]]; then
    echo "[deploy] Ganti PROJECT_ID dan MC_SERVER_CIDR di $CONFIG_FILE terlebih dahulu." >&2
    exit 1
fi

SSH_CMD=(gcloud compute ssh "$INSTANCE_NAME" --zone="$ZONE" --tunnel-through-iap --quiet)

echo "[deploy] Project: $PROJECT_ID"
gcloud config set project "$PROJECT_ID" >/dev/null

echo "[deploy] Enable API compute + IAP..."
gcloud services enable compute.googleapis.com iap.googleapis.com

echo "[deploy] Static IP..."
if ! gcloud compute addresses describe "${INSTANCE_NAME}-ip" --region="$REGION" >/dev/null 2>&1; then
    gcloud compute addresses create "${INSTANCE_NAME}-ip" --region="$REGION"
fi
EXTERNAL_IP="$(gcloud compute addresses describe "${INSTANCE_NAME}-ip" --region="$REGION" --format='get(address)')"
echo "[deploy] IP publik: $EXTERNAL_IP"

ensure_firewall() {
    local name="$1" port="$2" source="$3"
    if gcloud compute firewall-rules describe "$name" >/dev/null 2>&1; then
        gcloud compute firewall-rules update "$name" \
            --allow="tcp:${port}" --source-ranges="$source" \
            --target-tags=meon-bot >/dev/null
    else
        gcloud compute firewall-rules create "$name" \
            --allow="tcp:${port}" --source-ranges="$source" \
            --target-tags=meon-bot --direction=INGRESS --quiet >/dev/null
    fi
    echo "[deploy] Firewall $name: tcp:$port dari $source"
}

ensure_firewall "${INSTANCE_NAME}-ssh" "22" "${SSH_SOURCE_CIDR:-35.235.240.0/20}"
ensure_firewall "${INSTANCE_NAME}-bridge" "$BRIDGE_PORT" "$MC_SERVER_CIDR"

CREATED=0
if ! gcloud compute instances describe "$INSTANCE_NAME" --zone="$ZONE" >/dev/null 2>&1; then
    CREATED=1
    echo "[deploy] Membuat VM $INSTANCE_NAME ($MACHINE_TYPE)..."
    gcloud compute instances create "$INSTANCE_NAME" \
        --zone="$ZONE" \
        --machine-type="$MACHINE_TYPE" \
        --image-family="$IMAGE_FAMILY" \
        --image-project="$IMAGE_PROJECT" \
        --boot-disk-size="$DISK_SIZE" \
        --boot-disk-type="$DISK_TYPE" \
        --address="$EXTERNAL_IP" \
        --tags=meon-bot \
        --scopes=default
else
    echo "[deploy] VM sudah ada, dilewati."
fi

echo "[deploy] Menunggu SSH siap..."
for attempt in $(seq 1 30); do
    if "${SSH_CMD[@]}" --command "true" >/dev/null 2>&1; then
        break
    fi
    if [[ "$attempt" -eq 30 ]]; then
        echo "[deploy] SSH belum siap. Cek firewall/OS Login lalu ulangi." >&2
        exit 1
    fi
    sleep 10
done

echo "[deploy] Upload project + bootstrap..."
SYNC_ARGS=()
[[ "$CREATED" -eq 1 ]] && SYNC_ARGS+=(--full)
INSTANCE_NAME="$INSTANCE_NAME" ZONE="$ZONE" APP_DIR="$APP_DIR" APP_USER="$APP_USER" \
BRIDGE_PORT="$BRIDGE_PORT" NODE_MAJOR="${NODE_MAJOR:-22}" \
    bash "$SCRIPT_DIR/sync.sh" "${SYNC_ARGS[@]}"

echo "[deploy] Set MC_PUBLIC_URL di VM..."
"${SSH_CMD[@]}" --command "sudo sed -i '/^MC_PUBLIC_URL=/d' /etc/meon-bot.env && echo 'MC_PUBLIC_URL=http://$EXTERNAL_IP:$BRIDGE_PORT' | sudo tee -a /etc/meon-bot.env >/dev/null && sudo systemctl restart meon-bot"

cat <<EOF

============================================================
Deploy selesai.
============================================================
IP publik        : $EXTERNAL_IP
Bridge endpoint  : http://$EXTERNAL_IP:$BRIDGE_PORT/api/minecraft/event
Health check     : http://$EXTERNAL_IP:$BRIDGE_PORT/health

Langkah berikutnya:
1. Lihat log & pairing code WhatsApp:
   gcloud compute ssh $INSTANCE_NAME --zone=$ZONE --tunnel-through-iap --command "sudo journalctl -u meon-bot -f"

2. Ambil token untuk plugin Minecraft:
   gcloud compute ssh $INSTANCE_NAME --zone=$ZONE --tunnel-through-iap --command "sudo grep MC_BRIDGE_TOKEN /etc/meon-bot.env"

3. Buka port $BRIDGE_PORT hanya untuk IP server Minecraft:
   sudah diatur via firewall ${INSTANCE_NAME}-bridge ($MC_SERVER_CIDR).

4. Set MC_PUBLIC_URL di /etc/meon-bot.env bila perlu:
   MC_PUBLIC_URL=http://$EXTERNAL_IP:$BRIDGE_PORT

Update kode setelah perubahan:
   bash deploy/gcp/update.sh
============================================================
EOF
