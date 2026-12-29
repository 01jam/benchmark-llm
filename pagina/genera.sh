#!/usr/bin/env bash
# Crea la pagina con tabelle e grafici. Uso: genera.sh [cartella dei risultati]   (senza argomenti: quelli pubblicati)
set -euo pipefail
cd "$(dirname "$0")"
RISULTATI=$(realpath "${1:-../risultati}"); export RISULTATI
mkdir -p "$RISULTATI/pagina"
cp observe.css observe.js "$RISULTATI/pagina/"
node observe-gen.ts
echo "$RISULTATI/pagina/index.html"
