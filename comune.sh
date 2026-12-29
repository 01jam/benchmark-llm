# Impostazioni e funzioni usate da tutti gli script. Ogni valore si può cambiare da fuori: MODELLI=/dati/modelli ./tutto.sh
RADICE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
MODELLI=${MODELLI:-$HOME/models}                                  # file .gguf, tutti nella stessa cartella
RISULTATI=$(realpath -m "${RISULTATI:-$RADICE/miei-risultati}")   # le misure pubblicate stanno in risultati/ e non si toccano
LLAMA=${LLAMA:-$RADICE/programmi/llama.cpp}                       # sorgenti compilati da prepara.sh
LLAMA_NUOVA=${LLAMA_NUOVA:-$RADICE/programmi/llama-b13642}        # versione già compilata, per le misure del 23 dicembre
BFCL_VENV=${BFCL_VENV:-$RADICE/programmi/bfcl-venv}
PORTA=${PORTA:-8080}
SEARX=${SEARX:-http://127.0.0.1:8888}
export MODELLI RISULTATI
URL=http://127.0.0.1:$PORTA
SERVER_PID=""
trap ferma_server EXIT

nome_modello() { basename "$1" .gguf | sed 's/-0000[0-9]-of-0000[0-9]//'; }

# Due prove insieme falserebbero i tempi e potrebbero esaurire la memoria.
gpu_libera() {
  pgrep -f 'llama-(server|bench|batched-bench) ' >/dev/null || return 0
  echo "!!! c'è già un modello in uso: fermalo e riprova"; exit 1
}

# Avvia llama-server e gli chiede una risposta vera: /health dice "ok" anche quando la GPU è andata persa.
# Uso: avvia_server PROGRAMMA LOG MODELLO [opzioni]
avvia_server() {
  local bin=$1 log=$2 model=$3; shift 3
  LD_LIBRARY_PATH=$(dirname "$bin") "$bin" -m "$MODELLI/$model" --host 127.0.0.1 --port "$PORTA" -ngl 99 -fa on -lm none --jinja "$@" > "$log" 2>&1 < /dev/null &
  SERVER_PID=$!
  for _ in $(seq 1 180); do
    curl -sf "$URL/health" >/dev/null && break
    kill -0 "$SERVER_PID" 2>/dev/null || break
    sleep 5
  done
  python3 -c 'import json; print(json.dumps({"messages":[{"role":"user","content":"Conta le parole. "+"casa albero fiume "*500}],"max_tokens":16}))' \
    | curl -sf -m 600 -H 'Content-Type: application/json' -d @- "$URL/v1/chat/completions" | grep -q '"choices"'
}
ferma_server() {
  [ -n "$SERVER_PID" ] || return 0
  kill "$SERVER_PID" 2>/dev/null; wait "$SERVER_PID" 2>/dev/null; SERVER_PID=""
}
