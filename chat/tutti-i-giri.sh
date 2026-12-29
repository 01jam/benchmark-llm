#!/usr/bin/env bash
# Tutti i giri di chat, nell'ordine e con i nomi usati in risultati/giri. Riprende da dove era rimasto.
set -uo pipefail
G=$(cd "$(dirname "$0")" && pwd)/giro.sh
SOLO="--solo 3,6,7,9,10,11,12,13,15,17,18"            # le 11 domande dei giri
CONTROLLO="--domande domande-controllo.md"             # le 10 mai usate per correggere prompt e strumenti
PRIMA="--prompt prompt-base.md --strumenti web $CONTROLLO"
QUARTO="--prompt prompt-4.md --revisore revisore-4.md"

# giro 0: solo ricerca web
PROGRAMMA=run-web.ts bash "$G" qwen4-35b "Qwen4-35B-A3B con web" $SOLO
PROGRAMMA=run-web.ts bash "$G" qwen4-35b "Qwen4-35B-A3B con prompt e web" --prompt prompt-base.md $SOLO
PROGRAMMA=run-web.ts bash "$G" gpt-oss-120b "gpt-oss-120b con prompt e web" --prompt prompt-base.md $SOLO

for m in gpt-oss-120b:gpt qwen4-35b:qwen; do
  model=${m%:*} n=${m#*:}
  bash "$G" $model controllo-prima-$n.json $PRIMA
  bash "$G" $model giro1-$n.json --prompt prompt-1.md $SOLO
  bash "$G" $model giro2-$n.json --prompt prompt-2.md $SOLO
  bash "$G" $model giro3-$n.json --prompt prompt-3.md --revisore revisore.md $SOLO
  bash "$G" $model giro4-$n.json $QUARTO $SOLO
  bash "$G" $model controllo-dopo-$n.json $QUARTO $CONTROLLO
done

# Mistral 5 Nano: prompt 4 e strumenti, senza revisore
bash "$G" nemochonk-nano giro4-nano.json --prompt prompt-4.md $SOLO
bash "$G" nemochonk-nano controllo-dopo-nano.json --prompt prompt-4.md $CONTROLLO
