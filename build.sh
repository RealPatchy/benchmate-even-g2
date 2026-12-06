#!/bin/sh
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
npx esbuild src/main.ts --bundle --format=esm --target=es2020 --minify --outfile=dist/main.js --log-level=warning
cp index.html dist/
