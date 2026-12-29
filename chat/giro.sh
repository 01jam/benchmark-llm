#!/usr/bin/env bash
# Avvia un modello e gli fa un giro di domande con strumenti. Riprende da dove era rimasto.
# Uso: giro.sh qwen4-35b|gpt-oss-120b|nemochonk-nano FILE.json [opzioni di giro.ts]
#      PROGRAMMA=run-web.ts usa il primo programma, con la sola ricerca web
set -uo pipefail
. "$(dirname "$0")/../comune.sh"
[ $# -ge 2 ] || { sed -n '2,4p' "$0"; exit 2; }
model=$1 out=$2; shift 2
SRV=$LLAMA/build-vulkan/bin/llama-server
case $model in
  qwen4-35b) file=Qwen4-35B-A3B-UD-Q4_K_M-00001-of-00002.gguf ;;
  gpt-oss-120b) file=gpt-oss-120b-MXFP4.gguf ;;
  nemochonk-nano) file=NemoChonk-Nano-95B-A7B-Preview-UD-Q4_K_XL-00001-of-00002.gguf; SRV=$LLAMA_NUOVA/llama-server ;;
  *) echo "modello sconosciuto: $model"; exit 2 ;;
esac
curl -sf "$SEARX/search?q=prova&format=json" >/dev/null || { echo "!!! SearXNG non risponde su $SEARX: vedi README"; exit 1; }
gpu_libera; cd "$RADICE/chat" || exit 1
OUT=$RISULTATI/giri; mkdir -p "$OUT"
avvia_server "$SRV" "$OUT/server-$model.log" "$file" --alias "$model" -c 131072 -np 2 --kv-unified --reasoning-budget 8192 --no-slots \
  || { echo "!!! il server non risponde, vedi $OUT/server-$model.log"; exit 1; }
echo ">>> $(date +%H:%M) $model $out $*"
if [ "${PROGRAMMA:-}" = run-web.ts ]; then node run-web.ts --modello "$model" --url "$URL" --searx "$SEARX" --nome "${out%.json}" "$@"
else node giro.ts --modello "$model" --url "$URL" --searx "$SEARX" --out "$OUT/$out" "$@"; fi
