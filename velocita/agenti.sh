#!/usr/bin/env bash
# Più agenti sullo stesso modello nello stesso momento (llama-batched-bench).
# Ogni agente: 8k token di contesto proprio + 128 generati; 1, 2, 4, 8 agenti in parallelo.
# Uso: agenti.sh modello1.gguf [modello2.gguf ...]
set -uo pipefail
. "$(dirname "$0")/../comune.sh"
OUT=$RISULTATI/velocita BIN=$LLAMA/build-vulkan/bin
gpu_libera; mkdir -p "$OUT"; cd "$MODELLI" || exit 1
STAMP=$(date +%Y%m%d-%H%M%S)
NPP=8192 NTG=128 NPL=1,2,4,8
CTX=$(( 8 * (NPP + NTG) + 1024 ))   # spazio per 8 agenti con il loro contesto

for model in "$@"; do
  name=$(nome_modello "$model")
  echo ">>> $(date +%H:%M) $name"
  log=$OUT/$STAMP-multi-$name.log
  # Prompt distinti per agente (niente -pps). I risultati escono dal logger di llama.cpp: si estraggono le righe JSON.
  LD_LIBRARY_PATH=$BIN "$BIN/llama-batched-bench" -m "$model" -ngl 99 -fa on -lm none -c "$CTX" -b 2048 -ub 512 \
    -npp $NPP -ntg $NTG -npl $NPL --output-format jsonl > "$log" 2>&1 || echo "!!! $name fallito, vedi $log"
  grep '^{"n_kv_max"' "$log" | sed "s|^{|{\"model\":\"$name\",|" >> "$OUT/multi-$STAMP.jsonl" || echo "!!! $name: nessun risultato nel log"
done
echo "Risultati: $OUT/multi-$STAMP.jsonl"
