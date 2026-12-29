#!/usr/bin/env bash
# Uso degli strumenti: i 700 casi BFCL di casi.json su ogni modello, uno alla volta.
# Un giro con troppi errori del server non viene valutato: i risultati finiscono in fallito-*.
# Uso: bfcl.sh modello1.gguf [modello2.gguf ...]
set -uo pipefail
. "$(dirname "$0")/../comune.sh"
export BFCL_PROJECT_ROOT=$RISULTATI/bfcl OPENAI_BASE_URL=$URL/v1 OPENAI_API_KEY=local
P=$BFCL_PROJECT_ROOT B=$BFCL_VENV/bin/bfcl
H=gpt-4o-2024-11-20-FC   # profilo OpenAI generico di BFCL: risponde il modello di llama-server
MAX_ERR=14               # oltre il 2% di 700 casi il punteggio non è attendibile
gpu_libera; mkdir -p "$P"; cp "$RADICE/bfcl/casi.json" "$P/test_case_ids_to_generate.json"
dillo() { echo "$*" | tee -a "$P/suite.log"; }

for model in "$@"; do
  name=$(nome_modello "$model") res=$P/results-$(nome_modello "$model")
  dillo ">>> $(date +%H:%M) $name"
  ok=""
  for attempt in 1 2 3; do
    avvia_server "$LLAMA/build-vulkan/bin/llama-server" "$P/server-$name.log" "$model" -c 32768 -np 4 && { ok=1; break; }
    dillo "    tentativo $attempt: il server non risponde, riavvio"
    cp "$P/server-$name.log" "$P/server-$name.tentativo$attempt.log"; ferma_server; sleep 60
  done
  [ -n "$ok" ] || { dillo "!!! $name: il server non risponde, vedi server-$name.log"; continue; }

  start=$(date +%s)
  "$B" generate --model $H --run-ids --num-threads 4 --temperature 0 --result-dir "$res" > "$P/generate-$name.log" 2>&1
  dillo "    generazione: $(( ($(date +%s)-start)/60 )) min"
  ferma_server

  # "does not match the expected": il server funziona, è il modello che risponde in un formato
  # illeggibile (Llama 3.3 con più chiamate insieme). È un errore suo, non del server.
  all=$(find "$res" -name '*_result.json' -exec cat {} + | grep 'Error during inference')
  fmt=$(grep -c 'does not match the expected' <<< "$all")
  err=$(grep 'Error during inference' <<< "$all" | grep -vc 'does not match the expected')
  [ "$fmt" -eq 0 ] || dillo "    risposte in formato illeggibile: $fmt"
  if [ "$err" -gt "$MAX_ERR" ]; then
    mv "$res" "$P/fallito-$(date +%m%d-%H%M)-results-$name"
    dillo "!!! $name: $err errori del server, risultati non attendibili e non valutati"; continue
  fi
  [ "$err" -eq 0 ] || dillo "    casi in errore: $err"

  "$B" evaluate --model $H --partial-eval --test-category all --result-dir "$res" --score-dir "$P/score-$name" 2>&1 \
    | grep "Accuracy:" | sed 's/^/    /' | tee -a "$P/suite.log"
done
