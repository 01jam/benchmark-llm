#!/usr/bin/env bash
# Prepara i programmi nelle stesse versioni usate per i risultati: llama.cpp (due versioni) e BFCL.
# Uso: ./prepara.sh            solo Vulkan
#      ROCM=1 ./prepara.sh     anche ROCm, per il confronto tra i due
# Servono: git, cmake, un compilatore C++, libvulkan-dev, glslc, spirv-headers, curl, uv, node >= 24.
set -euo pipefail
. "$(dirname "$0")/comune.sh"
COMMIT=927f2a29acedd486d0fdd1c8802d012ae5078389   # llama.cpp del 21 dicembre 2026
mkdir -p "$RADICE/programmi"

if [ ! -d "$LLAMA/.git" ]; then
  git init -q "$LLAMA"
  git -C "$LLAMA" remote add origin https://github.com/ggml-org/llama.cpp.git
fi
git -C "$LLAMA" fetch -q --depth 1 origin "$COMMIT"
git -C "$LLAMA" checkout -q "$COMMIT"
compila() { # cartella opzioni
  local dir=$LLAMA/$1; shift
  cmake -S "$LLAMA" -B "$dir" -DCMAKE_BUILD_TYPE=Release -DLLAMA_CURL=ON -DLLAMA_BUILD_UI=OFF -DLLAMA_BUILD_MTMD=OFF "$@"
  cmake --build "$dir" -j "$(nproc)" --target llama-bench llama-batched-bench llama-server
}
compila build-vulkan -DGGML_VULKAN=ON
# gfx1151 è la Radeon 8060S; il compilatore è quello dei pacchetti ROCm 7.1 di Ubuntu 26.04.
[ -z "${ROCM:-}" ] || compila build-rocm -DGGML_HIP=ON -DAMDGPU_TARGETS="${GPU:-gfx1151}" -DCMAKE_HIP_COMPILER="${HIP_CLANG:-/usr/lib/llvm-21/bin/clang}"

if [ ! -x "$LLAMA_NUOVA/llama-server" ]; then
  archive=$RADICE/programmi/llama-b13642.tar.gz
  curl -fL -o "$archive" https://github.com/ggml-org/llama.cpp/releases/download/b13642/llama-b13642-bin-ubuntu-vulkan-x64.tar.gz
  echo "67486149d89cde5212721e86f3fb8fa10a6f9355162f908f5e93db69fb76d1bc  $archive" | sha256sum -c
  mkdir -p "$LLAMA_NUOVA"
  tar -xzf "$archive" -C "$LLAMA_NUOVA" --strip-components=1
fi

[ -x "$BFCL_VENV/bin/python" ] || uv venv -q --python 3.12 "$BFCL_VENV"
uv pip install -q -p "$BFCL_VENV" -r "$RADICE/bfcl/requirements.txt" \
  --extra-index-url https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match
echo "=== PRONTO ==="
