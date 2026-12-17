#!/usr/bin/env bash
# Exercise an installed ARM64 build. No physical peripheral is opened.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $# != 1 || $1 == -* || ! $1 =~ ^[a-zA-Z0-9.@_-]+$ ]]; then
    echo "Usage: scripts/check-device.sh pi@DEVICE" >&2
    exit 2
fi
target=$1
connect=(ssh -T -o ConnectTimeout=10 -o ServerAliveInterval=10 "$target")
if [[ -n ${SSHPASS:-} ]]; then connect=(sshpass -e "${connect[@]}"); fi
scripts/build.sh desktop
scripts/build.sh arm64
digest=$(shasum -a 256 dist/pulse-clash-arm64 | cut -d' ' -f1)
exe=/usr/share/APPLaunch/bin/pulse-clash
printf '%s  %s\n' "$digest" "$exe" | "${connect[@]}" 'sha256sum -c -'
# Send only fixture scripts and mock-bus tests. Test saves are managed by
# Python TemporaryDirectory inside this session's directory on the device.
tools=(test-st25 test-worker test-cc test-cc-registers test-pinctrl test-sx1262)
COPYFILE_DISABLE=1 tar --no-xattrs -czf - -C "$PWD/build/arm64" "${tools[@]}" \
        -C "$PWD/tests" native.py smoke.py | "${connect[@]}" '
    set -eu
    scratch=$(mktemp -d /tmp/pulse-check.XXXXXXXX)
    cleanup() {
        cd /
        rm -f "$scratch"/test-* "$scratch/native.py" "$scratch/smoke.py"
        rmdir "$scratch"
    }
    trap cleanup EXIT
    cd "$scratch"
    tar -xzf -
    for name in test-st25 test-worker test-cc test-cc-registers test-pinctrl test-sx1262; do
        timeout 15 "./$name"
        echo "$name PASS"
    done
    TMPDIR="$scratch" python3 -B - << "PY"
from smoke import binding, saves
exe = "/usr/share/APPLaunch/bin/pulse-clash"
binding(exe)
saves(exe)
print("ARM64 temporary save and recovery tests passed.")
PY
'
python3 tests/smoke.py --remote "$target"
python3 tests/native.py --remote "$target"
"${connect[@]}" 'systemctl --user is-active APPLaunch.service'
