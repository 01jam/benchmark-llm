#!/usr/bin/env bash
# Raccoglie le risposte alle 20 domande di chat-domande.md, senza web, poi crea la pagina per votare alla cieca.
# Uso: voto.sh modello1.gguf [modello2.gguf ...]      Senza modelli: ricrea solo la pagina.
set -uo pipefail
. "$(dirname "$0")/../comune.sh"
OUT=$RISULTATI/chat; mkdir -p "$OUT"
[ $# -eq 0 ] || gpu_libera

for model in "$@"; do
  name=$(nome_modello "$model")
  echo ">>> $(date +%H:%M) $name"
  if avvia_server "$LLAMA/build-vulkan/bin/llama-server" "$OUT/server-$name.log" "$model" -c 32768 -np 1; then
    node "$RADICE/chat/run.ts" --model "$name" --url "$URL" --out "$OUT" 2>&1 | tee -a "$OUT/$name.log"
  else
    echo "!!! $name: il server non risponde, vedi $OUT/server-$name.log"
  fi
  ferma_server
done
node "$RADICE/chat/build.ts" --answers "$OUT" --out "$RISULTATI/voto/index.html"
