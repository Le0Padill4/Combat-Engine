#!/usr/bin/env bash
# Compila el motor C++ a WebAssembly (WASI, modo reactor) con wasi-sdk 27.
# Uso: WASI_SDK_PATH=/ruta/wasi-sdk-27.0-x86_64-linux wasm/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."
: "${WASI_SDK_PATH:?Define WASI_SDK_PATH (wasi-sdk 27)}"
OUT=api/_motor/motor.wasm
mkdir -p "$(dirname "$OUT")"
"$WASI_SDK_PATH/bin/clang++" --target=wasm32-wasip1 -std=c++17 -O2 -fexceptions \
  -mexec-model=reactor -Wl,--strip-all -Wl,--export=motor_entrada -Wl,--export=motor_llamar -Wl,--export=motor_salida \
  -Isrc/headers -Isrc/combat -Isrc/integracion \
  wasm/motor_api.cpp wasm/cxa_stubs.cpp \
  src/personajes/personaje.cpp src/personajes/Sexitar.cpp src/personajes/Francois.cpp \
  src/personajes/leo1.cpp src/personajes/leo2.cpp src/combat/turno.cpp src/combat/combate.cpp \
  -o "$OUT"
echo "$OUT $(wc -c < "$OUT") bytes sha256 $(sha256sum "$OUT" | cut -c1-64)"
