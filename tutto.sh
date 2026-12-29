#!/usr/bin/env bash
# L'intero benchmark, nell'ordine e con le impostazioni dei risultati pubblicati. Dura più di un giorno.
# Prima: ./prepara.sh (con ROCM=1 per il confronto con ROCm), ./scarica-modelli.sh e SearXNG avviato (vedi README).
set -uo pipefail
cd "$(dirname "$0")"
. ./comune.sh
gpu_libera
Q8=Qwen3-8B-Q4_K_M.gguf Q32=Qwen3-32B-Q4_K_M.gguf LLAMA33=Llama-3.3-70B-Instruct-Q4_K_M.gguf
GLM=GLM-4.5-Air-Q4_K_M-00001-of-00002.gguf Q235=Qwen3-235B-A22B-Instruct-2507-UD-Q2_K_XL-00001-of-00002.gguf
OSS120=gpt-oss-120b-MXFP4.gguf OSS20=gpt-oss-20b-MXFP4.gguf Q4=Qwen4-35B-A3B-UD-Q4_K_M-00001-of-00002.gguf
NANO=NemoChonk-Nano-95B-A7B-Preview-UD-Q4_K_XL-00001-of-00002.gguf FLASH=Qwen3.8-Flash-Next-UD-IQ4_XS-00001-of-00004.gguf
TUTTI="$Q8 $OSS120 $Q32 $GLM $LLAMA33 $Q235 $Q4 $OSS20 $NANO $FLASH"

echo "=== velocità, 0/4k/16k"
if [ -x "$LLAMA/build-rocm/bin/llama-bench" ]; then BACKENDS="vulkan rocm" velocita/velocita.sh $Q8 $OSS120; else velocita/velocita.sh $Q8 $OSS120; fi
velocita/velocita.sh $Q32 $GLM $LLAMA33 $Q235 $Q4 $OSS20 $NANO $FLASH

echo "=== contesto lungo, 32k/64k/128k"
export DEPTHS=32768,65536,131072 REPS=1
velocita/velocita.sh $OSS120 $GLM $LLAMA33 $Q4 $OSS20 $NANO              # Llama 3.3 a 128k esaurisce la memoria
EXTRA="-ctk q8_0 -ctv q8_0" velocita/velocita.sh $Q235 $FLASH           # circa 90 GB di pesi: serve la cache a 8 bit
unset DEPTHS REPS

echo "=== più agenti insieme"
velocita/agenti.sh $TUTTI

echo "=== strumenti (BFCL)"
bfcl/bfcl.sh $TUTTI

echo "=== automazioni"
automazioni/automazioni.sh $OSS20 $Q4 $OSS120 $GLM
VERSIONE=nuova EXTRA='--chat-template-kwargs {"reasoning_effort":"high"}' automazioni/automazioni.sh $NANO

echo "=== chat"
chat/voto.sh $Q4 $OSS120
chat/tutti-i-giri.sh

echo "=== velocità con llama.cpp b13642"
VERSIONE=nuova velocita/velocita.sh $Q4 $NANO $OSS120
VERSIONE=nuova DEPTHS=32768,65536,131072 REPS=1 velocita/velocita.sh $Q4 $NANO $OSS120

pagina/genera.sh "$RISULTATI"
