#!/usr/bin/env bash
# Update kode bot di VM tanpa mengubah sesi, database, backup, atau token.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$SCRIPT_DIR/sync.sh" "$@"
