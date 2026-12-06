#!/bin/sh
# Kept for convenience on Linux/macOS; the real build is build.mjs (works on Windows too).
cd "$(dirname "$0")" && node build.mjs
