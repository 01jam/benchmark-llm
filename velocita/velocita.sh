#!/usr/bin/env bash
# Velocità di lettura e scrittura con llama-bench: stessa configurazione per ogni modello e backend.
# Uso: velocita.sh modello1.gguf [modello2.gguf ...]
# Variabili: BACKENDS="vulkan rocm"  DEPTHS="0,4096,16384"  REPS=3  EXTRA="-ctk q8_0 -ctv q8_0"
#            VERSIONE=nuova usa llama.cpp b13642 (solo Vulkan) e scrive in velocita-b13642
set -uo pipefail
. "$(dirname "$0")/../comune.sh"
BACKENDS=${BACKENDS:-vulkan} DEPTHS=${DEPTHS:-0,4096,16384} REPS=${REPS:-3}
OUT=$RISULTATI/velocita
[ "${VERSIONE:-}" != nuova ] || { OUT=$RISULTATI/velocita-b13642; BACKENDS=vulkan; }
gpu_libera; mkdir -p "$OUT"; cd "$MODELLI" || exit 1
STAMP=$(date +%Y%m%d-%H%M%S)

for model in "$@"; do
  name=$(nome_modello "$model")
  for be in $BACKENDS; do
    bin=$LLAMA/build-$be/bin; [ "${VERSIONE:-}" != nuova ] || bin=$LLAMA_NUOVA
    echo ">>> $(date +%H:%M) $name  [$be]  contesto=$DEPTHS  ripetizioni=$REPS"
    # -ngl 99: tutto su GPU | -fa on: flash attention | -lm none: carica in memoria senza mmap
    # -p 512: lettura prompt | -n 128: scrittura | -d: contesto già occupato
    LD_LIBRARY_PATH=$bin "$bin/llama-bench" -m "$model" -ngl 99 -fa on -lm none -p 512 -n 128 -d "$DEPTHS" -r "$REPS" ${EXTRA:-} \
      -o jsonl 2>"$OUT/$STAMP-$name-$be.log" | sed "s/^{/{\"backend\":\"$be\",/" >> "$OUT/$STAMP.jsonl" \
      || echo "!!! $name [$be] fallito, vedi $OUT/$STAMP-$name-$be.log"
  done
done
echo "Risultati: $OUT/$STAMP.jsonl"
