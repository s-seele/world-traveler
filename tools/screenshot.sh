#!/usr/bin/env bash
# Takes a screenshot of the running app with headless Chrome (software WebGL).
#
#   tools/screenshot.sh <out.png> [query] [WxH] [scale]
#   tools/screenshot.sh shot.png "time=2026-12-06T11:00Z&view=45.4,12.3,1.33" 1400x900 2
#
# Needs `npx vite preview --port 4173` (after `npm run build`) or
# `npx vite --port 4173` running. Uses a fresh browser profile each time,
# because a reused profile can serve a cached old build.
set -euo pipefail

out="$1"
query="${2:-}"
size="${3:-1400x900}"
scale="${4:-1}"
url="${URL:-http://localhost:4173/world-traveler/}"

chrome="/c/Program Files/Google/Chrome/Application/chrome.exe"
[ -x "$chrome" ] || chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
[ -x "$chrome" ] || chrome="$(command -v google-chrome || command -v chromium)"

profile="$(mktemp -d)"
trap 'rm -rf "$profile"' EXIT

"$chrome" --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader \
  --user-data-dir="$profile" --window-size="${size/x/,}" \
  --force-device-scale-factor="$scale" --virtual-time-budget=20000 \
  --screenshot="$out" "$url?$query" >/dev/null 2>&1

echo "$out"
