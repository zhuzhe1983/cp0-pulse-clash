#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
platform="${1:-desktop}"
options=()
case "$platform" in
  desktop) options+=(-DPULSE_DEVICE=OFF) ;;
  arm64) options+=(-DPULSE_DEVICE=ON)
    # Reproduce the release timestamp embedded by RadioLib (__DATE__, __TIME__).
    export SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-1797122730}"
    if [[ "$(uname -sm)" != "Linux aarch64" ]]; then
      options+=(-DCMAKE_TOOLCHAIN_FILE="$PWD/scripts/arm64.cmake")
    fi ;;
  *) echo "Expected desktop or arm64" >&2; exit 2 ;;
esac
cmake -S . -B "build/$platform" -G Ninja -DCMAKE_BUILD_TYPE=Release "${options[@]}"
cmake --build "build/$platform" --parallel "${JOBS:-8}"
mkdir -p dist
cp "build/$platform/pulse-clash" "dist/pulse-clash-$platform"
if [[ "$platform" == arm64 ]]; then
  if command -v aarch64-linux-gnu-strip >/dev/null; then
    aarch64-linux-gnu-strip dist/pulse-clash-arm64
  else
    strip dist/pulse-clash-arm64
  fi
fi
