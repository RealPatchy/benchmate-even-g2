#!/bin/sh
set -e
cd "$(dirname "$0")"
STT_URL="${STT_URL:-https://benchmate-stt.sven-gobeli.workers.dev/stt}"
rm -rf dist && mkdir -p dist
npx esbuild src/main.ts --bundle --format=esm --target=es2020 --minify --outfile=dist/main.js \
  --define:__STT_URL__="\"$STT_URL\"" --log-level=warning
cp index.html dist/
