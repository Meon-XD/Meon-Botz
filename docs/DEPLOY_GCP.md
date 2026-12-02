# Deploy Meon Bot to Google Cloud (e2-micro Always Free)

This guide uses a **Compute Engine e2-micro** in an Always Free region
(`us-central1`, `us-west1`, or `us-east1`), not Cloud Run, because a WhatsApp
bot needs a long-running process and a persistent session folder.

> Important: a Baileys-based WhatsApp bot is **not suitable** for Cloud Run,
> App Engine, or Cloud Functions. Serverless instances can restart at any time,
> which loses the WhatsApp session and requires pairing again.

---

## 1. Prerequisites

- A Google Cloud account with **active billing** (the free tier still requires a card).
- The `gcloud` CLI is logged in: `gcloud auth login`.
- A GCP project ID.
- The Minecraft server's public IP (to restrict the bridge firewall).

### If you use Termux (Android)

Google Cloud SDK does not officially support Termux/ARM. The most practical way:

1. Open **Cloud Shell**: <https://shell.cloud.google.com> (free, gcloud is preinstalled).
2. Upload the project folder (use the **Upload** menu in Cloud Shell, or drag-and-drop a zip).
3. Extract it and run the deploy script from there:

```bash
unzip bot.zip -d bot
cd bot
bash deploy/gcp/deploy.sh
```

Cloud Shell is already authenticated with your Google account, so you do not need
to run `gcloud auth login` again.

### If you use a PC/Linux/WSL

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
```

---

## 2. Fill in the deploy configuration

```bash
cp deploy/gcp/config.env.example deploy/gcp/config.env
nano deploy/gcp/config.env
```

Required:

| Variable | Example | Description |
|---|---|---|
| `PROJECT_ID` | `meon-bot-123456` | GCP project ID |
| `MC_SERVER_CIDR` | `203.0.113.10/32` | Minecraft server IP allowed to access the bridge |
| `BRIDGE_PORT` | `3000` | Bridge HTTP port |
| `REGION` / `ZONE` | `us-central1` / `us-central1-a` | Must be an Always Free region |

Leave `SSH_SOURCE_CIDR` at `35.235.240.0/20` so SSH only works through IAP
(port 22 is not opened to the internet).

---

## 3. Run the deploy

```bash
bash deploy/gcp/deploy.sh
```

The script will:

1. Enable the Compute and IAP APIs.
2. Create a static IP.
3. Create firewall rules:
   - SSH only from IAP.
   - Bridge port only from `MC_SERVER_CIDR`.
4. Create an `e2-micro` VM with a 30GB `pd-standard` disk and Debian 12.
5. Upload the project (without `node_modules`, `sesi`, `storage`, `backups`, `tmp`).
6. Install Node.js 22, ffmpeg, python3, tini, and tmux.
7. Create the `meon` system user, `/etc/meon-bot.env`, and the `meon-bot`
   systemd service.
8. Start the bot and print a summary.

The bridge token is generated automatically and stored in `/etc/meon-bot.env`
(mode 600).

---

## 4. WhatsApp pairing

After the service starts, view the logs:

```bash
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo journalctl -u meon-bot -f"
```

Look for the **pairing code** line. Then in WhatsApp:

**Linked devices → Link a device → Link with phone number instead**.

Enter the code. Once connected, the session is stored in
`/opt/meon-bot/sesi` and pairing is not needed again.

> Do not run the same bot on your phone and the VM at the same time. Two instances
> with the same session will trigger status `440` (session conflict).

---

## 5. Get the token for the Minecraft plugin

```bash
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo grep MC_BRIDGE_TOKEN /etc/meon-bot.env"
```

Put that token into the Minecraft plugin's `config.yml` (see
`deploy/mc-plugin-java/`), along with the URL:

```text
http://VM_PUBLIC_IP:3000
```

Check the bridge from outside:

```bash
curl http://VM_PUBLIC_IP:3000/health
```

The health check does not need a token, but event/command endpoints need the header:

```text
Authorization: Bearer TOKEN
```

---

## 6. Additional configuration (optional)

Edit `/etc/meon-bot.env` on the VM:

```bash
sudo nano /etc/meon-bot.env
sudo systemctl restart meon-bot
```

| Variable | Purpose |
|---|---|
| `MC_PUBLIC_URL` | Public URL shown by `.server endpoint` |
| `MC_BRIDGE_SECRET` | Enable HMAC-SHA256 for POST requests |
| `MC_BRIDGE_RATE_LIMIT` | Maximum requests per IP per minute (default 180) |
| `MC_BRIDGE_PORT` | Bridge port (default `PORT` or 3000) |

If `MC_BRIDGE_SECRET` is set, the Minecraft plugin must set the same `secret`.
Without a secret, Bearer token authentication is enough.

---

## 7. Update the code

From a machine with `gcloud` access:

```bash
bash deploy/gcp/update.sh
```

Or force a full reinstall of system packages (rarely needed):

```bash
bash deploy/gcp/sync.sh --full
```

Updates do **not** delete `sesi/`, the database, backups, or tokens.

---

## 8. Operational commands

Service status:

```bash
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo systemctl status meon-bot --no-pager"
```

Realtime logs:

```bash
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo journalctl -u meon-bot -f"
```

Restart:

```bash
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "sudo systemctl restart meon-bot"
```

Disk and RAM:

```bash
gcloud compute ssh meon-bot --zone=us-central1-a --tunnel-through-iap \
  --command "df -h / && free -h"
```

---

## 9. Cost and Always Free limits

- `e2-micro` is free in `us-central1`, `us-west1`, and `us-east1`.
- Up to 30GB of `pd-standard` disk is free.
- 1GB/month egress is free from North America (excluding China/Australia).
- A static IP is free **while attached to a running VM**. If the VM is stopped
  or deleted, release the IP to avoid billing:
  `gcloud compute addresses delete meon-bot-ip --region=us-central1`.

Set a budget alert in **Billing → Budgets & alerts** to avoid surprises.

---

## 10. Troubleshooting

**The service keeps restarting**

```bash
sudo journalctl -u meon-bot -n 100 --no-pager
```

Usually caused by a missing `.env` value, a failed `npm ci`, or a corrupt session.

**Status 440 / session conflict**

Stop any other instance using the same session folder. On the VM:
`sudo systemctl stop meon-bot`, then start it again after the other instance is stopped.

**Pairing code does not appear**

Make sure `BOT_NUMBER` is set in `.env`, then restart the service and check the logs.

**The Minecraft plugin cannot connect**

- Make sure `MC_SERVER_CIDR` is correct.
- Check `curl http://VM_IP:3000/health` from the Minecraft server.
- Make sure the token matches the fingerprint in `.server token`.
- If HMAC is enabled, the timestamp and signature must be sent.

**The bot does not send join/leave notifications**

- Run `.server group` in the target group.
- Run `.server join on` and `.server leave on`.
- Check `.server stats` for incoming events and the latest error.
