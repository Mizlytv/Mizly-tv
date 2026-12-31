#!/bin/bash
# Gets the Mizly that package.json names, and builds its pages and its server part for a TV.
set -euo pipefail
cd "$(dirname "$0")"; want=$(node -p "require('./package.json').mizly")
[ -d mizly ] || git init -q mizly
git -C mizly fetch -q --depth 1 https://github.com/Mizlytv/Mizly "$want"; git -C mizly checkout -qf FETCH_HEAD
npm ci --prefix mizly/ui >/dev/null; npm run build --prefix mizly/ui >/dev/null
mkdir -p go; (cd mizly && GOOS=js GOARCH=wasm go build -trimpath -ldflags "-s -w" -o ../go/mizly.wasm ./server)
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" go/
