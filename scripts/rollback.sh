#!/usr/bin/env bash
# Run on the CardputerZero as its regular launcher user. Dry-run by default.
# An upgrade rollback restores the previous binary AND its matching game data.
set -euo pipefail
if [[ $# -lt 1 || $# -gt 2 || ! $1 =~ ^[[:digit:]]{8}-[[:digit:]]{6}-[[:digit:]]+$ ]]; then
    echo "Usage: $0 YYYYMMDD-HHMMSS-PID [--apply]" >&2
    exit 2
fi
backup="$HOME/.local/share/pulse-clash-backups/$1"
cd "$backup"
test -s previous.txt
if [[ -s installed.version && $(cat installed.version) != $(dpkg-query -W -f='${Version}' pulse-clash) ]]; then
    echo "A different version is installed. Use the matching backup." >&2
    exit 1
fi
sha256sum -c installed.sha256
if grep -q '^install ok installed ' previous.txt; then
    sha256sum -c previous.deb.sha256
    [[ $(dpkg-deb -f previous.deb Package) == pulse-clash && $(dpkg-deb -f previous.deb Architecture) == arm64 ]]
    version=$(dpkg-deb -f previous.deb Version)
    [[ "install ok installed $version" == $(cat previous.txt) ]]
    echo "Restore pulse-clash $version and preserve current saves"
elif grep -qx 'first installation' previous.txt && ! grep -q '^usr/' files.txt 2>/dev/null; then
    echo "Remove pulse-clash and preserve current saves"
else
    echo "Inspect previous.tar.gz before restoring unmanaged files" >&2
    exit 1
fi
if [[ ${2:-} != --apply ]]; then echo "Preview only"; exit 0; fi
if pgrep -x pulse-clash >/dev/null; then echo "Exit PULSE first." >&2; exit 1; fi
if [[ -n ${version:-} ]]; then
    sudo -n dpkg -i "$backup/previous.deb"
    sha256sum -c previous.sha256
    (cd / && md5sum --quiet -c /var/lib/dpkg/info/pulse-clash.md5sums)
else
    sudo -n dpkg --remove pulse-clash
fi
systemctl --user restart APPLaunch.service
systemctl --user is-active APPLaunch.service
