#!/usr/bin/env bash
# Gera docs/MoziCash-manual-do-usuario.pdf a partir de docs/manual/manual.html.
# Requer Google Chrome (ou Chromium) e Python 3. Uso (na raiz do projeto): ./scripts/build-manual.sh
set -euo pipefail
cd "$(dirname "$0")/.."

CHROME="$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)"
[ -n "$CHROME" ] || { echo "❌ Chrome/Chromium não encontrado." >&2; exit 1; }

# O Chrome bloqueia fontes abertas via file://, então o manual é servido por HTTP local.
PORT="${PORT:-5399}"
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory docs/manual >/dev/null 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
for _ in $(seq 1 20); do curl -s -o /dev/null "http://127.0.0.1:$PORT/manual.html" && break; sleep 0.25; done

OUT="docs/MoziCash-manual-do-usuario.pdf"
"$CHROME" --headless=new --disable-gpu --no-sandbox --no-pdf-header-footer \
  --virtual-time-budget=10000 --run-all-compositor-stages-before-draw \
  --print-to-pdf="$OUT" "http://127.0.0.1:$PORT/manual.html" 2>/dev/null
echo "✅ $OUT"
