#!/usr/bin/env bash
# Scarica i modelli di modelli.tsv, riprende i download interrotti e controlla l'impronta di ogni file.
# Uso: ./scarica-modelli.sh [testo ...]   senza argomenti tutti (487 GB), altrimenti solo i file che contengono uno dei testi
set -euo pipefail
. "$(dirname "$0")/comune.sh"
mkdir -p "$MODELLI"
while IFS=$'\t' read -r repo path bytes sha; do
  [[ $repo == \#* ]] && continue
  file=$(basename "$path")
  if [ $# -gt 0 ]; then
    wanted=""; for t in "$@"; do [[ $file == *"$t"* ]] && wanted=1; done
    [ -n "$wanted" ] || continue
  fi
  dest=$MODELLI/$file
  if [ "$(stat -c %s "$dest" 2>/dev/null)" != "$bytes" ]; then
    echo ">>> $repo/$path ($((bytes / 1000000)) MB)"
    curl -fSL -C - --retry 10 --retry-delay 5 -s -o "$dest" "https://huggingface.co/$repo/resolve/main/$path" < /dev/null
  fi
  echo "$sha  $dest" | sha256sum -c --quiet && echo "OK $file"
done < "$RADICE/modelli.tsv"
