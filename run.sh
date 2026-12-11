#!/usr/bin/env bash
# Chạy demo trên macOS / Linux:   ./run.sh   (hoặc: bash run.sh)
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[LOI] Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai."
  exit 1
fi
if ! node -e "process.exit(+process.versions.node.split('.')[0] < 22 ? 1 : 0)"; then
  echo "[LOI] Can Node.js 22 tro len (dang dung $(node -v)). Tai ban LTS moi tai https://nodejs.org"
  exit 1
fi

if [ ! -d node_modules ]; then
  echo ">> Cai thu vien lan dau (chi mat ~1 phut)..."
  npm ci || npm install
fi

PORT="${PORT:-3000}"
( sleep 2; (open "http://localhost:$PORT" || xdg-open "http://localhost:$PORT") >/dev/null 2>&1 ) &
npm start
