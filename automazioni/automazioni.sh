#!/usr/bin/env bash
# Prova le automazioni su ogni modello, uno alla volta: 20 casi × 3. Riprende da dove era rimasto.
# Uso: automazioni.sh modello1.gguf [modello2.gguf ...]
# Variabili: VERSIONE=nuova usa llama.cpp b13642; EXTRA="..." aggiunge opzioni al server
set -uo pipefail
. "$(dirname "$0")/../comune.sh"
OUT=$RISULTATI/automazioni
SRV=$LLAMA/build-vulkan/bin/llama-server; [ "${VERSIONE:-}" != nuova ] || SRV=$LLAMA_NUOVA/llama-server
gpu_libera; mkdir -p "$OUT"

for model in "$@"; do
  name=$(nome_modello "$model")
  echo ">>> $(date +%H:%M) $name"
  if avvia_server "$SRV" "$OUT/server-$name.log" "$model" -c 32768 -np 1 ${EXTRA:-}; then
    node "$RADICE/automazioni/run.ts" --model "$name" --url "$URL" --out "$OUT" 2>&1 | tee -a "$OUT/$name.log"
  else
    echo "!!! $name: il server non risponde, vedi $OUT/server-$name.log"
  fi
  ferma_server
done
