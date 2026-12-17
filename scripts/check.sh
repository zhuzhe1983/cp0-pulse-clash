#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/build.sh desktop
ctest --test-dir build/desktop --output-on-failure --parallel 4
node tests/game.cjs
node tests/link.cjs "${PULSE_MATCHES:-50}"
node tests/air.cjs "${PULSE_AIR_MATCHES:-10}"
python3 tests/smoke.py
python3 tests/native.py
SDL_VIDEODRIVER=dummy PULSE_DIAGNOSTICS=1 dist/pulse-clash-desktop --lang zh --seed 42 \
    --keys x,x,ok,x,ok,ok --capture build/sdl-aim.png
dist/pulse-clash-desktop --headless --lang zh --seed 42 \
    --keys x,x,ok,x,ok,ok --capture build/headless-aim.png
cmp build/sdl-aim.png build/headless-aim.png
echo "SDL and headless LVGL frames match."
