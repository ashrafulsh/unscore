#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python="${PYTHON:-python3}"
mkdir -p target src/generated
for size in t s; do
  "$python" extract_core.py "models/fe_$size.onnx" "target/$size.onnx"
  "$python" fe_compile.py "target/$size.onnx" --out "src/generated/model_$size" --name "fastenhancer_$size"
done
"$python" prepare_dpdfnet.py models/dpdfnet2.onnx target/d.onnx src/generated/state_d.bin
"$python" fe_compile.py target/d.onnx --out src/generated/model_d --name dpdfnet2 --half
for size in t s d; do
  RUSTFLAGS='-C target-feature=+simd128' cargo build --release --quiet \
    --target wasm32-unknown-unknown --target-dir "target/$size" --features "model_$size"
  cp "target/$size/wasm32-unknown-unknown/release/unscore_engine.wasm" "../extension/engine/$size.wasm"
done
ls -l ../extension/engine
