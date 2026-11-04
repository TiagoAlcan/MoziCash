#!/usr/bin/env bash
# Sobe o MoziCash em modo desenvolvimento: backend Python (porta 8000) + frontend Vite (porta 5173).
# Uso (na raiz do projeto):  ./scripts/dev.sh        — Ctrl+C encerra os dois.
set -euo pipefail

cd "$(dirname "$0")/.."
VENV_DIR="${VENV_DIR:-.venv}"
API_PORT="${API_PORT:-8000}"

fail() { echo "❌ $1" >&2; exit 1; }

[ -f .env ] || fail "Arquivo .env não encontrado. Rode: cp .env.example .env  e preencha (veja README.md)."
grep -q "SEU-PROJETO\|cole-aqui" .env && fail "O .env ainda tem os valores de exemplo do Supabase. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY."
[ -x "$VENV_DIR/bin/uvicorn" ] || fail "Ambiente Python não encontrado em $VENV_DIR. Rode: python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt"
[ -d node_modules ] || fail "Dependências do frontend ausentes. Rode: npm install"

cleanup() {
  if [ -n "${API_PID:-}" ]; then
    pkill -TERM -P "$API_PID" 2>/dev/null || true   # processo filho do --reload
    kill -TERM "$API_PID" 2>/dev/null || true
    wait "$API_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

echo "▶ Backend em http://127.0.0.1:$API_PORT  (docs da API: /docs)"
"$VENV_DIR/bin/uvicorn" backend.app.main:app --reload --port "$API_PORT" &
API_PID=$!

for _ in $(seq 1 30); do
  curl -sf "http://127.0.0.1:$API_PORT/api/health" >/dev/null 2>&1 && break
  kill -0 "$API_PID" 2>/dev/null || fail "O backend não iniciou — veja o erro acima."
  sleep 0.5
done

echo "▶ Frontend em http://localhost:5173"
API_URL="http://127.0.0.1:$API_PORT" npm run dev
