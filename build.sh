#!/bin/sh
# Build Serpentrail to WebAssembly and put it next to the browser page in docs/.
set -eu
cd "$(dirname "$0")"
blood build serpentrail.root -o docs/serpentrail.wasm --release --cdylib --target wasm32-unknown-unknown
echo "built docs/serpentrail.wasm - serve docs/ and open index.html"
