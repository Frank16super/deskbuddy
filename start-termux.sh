#!/data/data/com.termux/files/usr/bin/bash
# Avvio Desk Buddy Hub su Samsung Galaxy Tab S6 Lite (SM-P613 / lineage_gta4xlveu)
# Prerequisiti Termux: pkg install nodejs git termux-api
set -e

termux-wake-lock || true
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

if [ ! -f .env ]; then
  echo "File .env non trovato. Copia .env.example in .env e inserisci le tue credenziali:"
  echo "  cp .env.example .env && nano .env"
  exit 1
fi

export NODE_ENV=production
if [ ! -d dist ]; then
  npm run build
fi

echo "Avvio Desk Buddy Hub su http://127.0.0.1:${PORT:-3000} ..."
node server.ts &
SERVER_PID=$!
sleep 2

am start -a android.intent.action.VIEW -d "http://127.0.0.1:${PORT:-3000}" >/dev/null 2>&1 || true

wait "$SERVER_PID"
