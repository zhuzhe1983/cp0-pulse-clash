#!/usr/bin/env bash
# Requires normal device user, sudo -n for dpkg, and a running user session.
# Usage: scripts/deploy.sh pi@DEVICE dist/pulse-clash_VERSION_arm64.deb
set -euo pipefail
if [[ $# != 2 ]]; then echo "Usage: $0 pi@DEVICE PULSE.deb" >&2; exit 2; fi
target=$1
deb=$2
[[ $target != -* && $target =~ ^[a-zA-Z0-9.@_-]+$ ]]
[[ $(dpkg-deb -f "$deb" Package) == pulse-clash && $(dpkg-deb -f "$deb" Architecture) == arm64 ]]
version=$(dpkg-deb -f "$deb" Version)
[[ $version =~ ^[0-9a-zA-Z.+~-]+$ ]]
sha=$(shasum -a 256 "$deb" | cut -d' ' -f1)
binary=$(dpkg-deb --fsys-tarfile "$deb" | tar -xOf - ./usr/share/APPLaunch/bin/pulse-clash | shasum -a 256 | cut -d' ' -f1)
connect=(ssh -o ConnectTimeout=10 -o ServerAliveInterval=10 -o StrictHostKeyChecking=accept-new "$target")
if [[ -n ${SSHPASS:-} ]]; then connect=(sshpass -e "${connect[@]}"); fi
stage=$("${connect[@]}" 'mktemp -d /tmp/pulse-clash.XXXXXXXX')
[[ $stage =~ ^/tmp/pulse-clash\.[a-zA-Z0-9]+$ ]]
cleanup_stage(){ "${connect[@]}" "rm -f '$stage/game.deb'; rmdir '$stage'" || true; }
trap cleanup_stage EXIT
"${connect[@]}" "cat > '$stage/game.deb'" < "$deb"
"${connect[@]}" bash -s -- "$stage/game.deb" "$sha" "$binary" "$version" <<'REMOTE'
set -euo pipefail
pkg=$1; sha=$2; binary=$3; version=$4
[[ $(dpkg --print-architecture) == arm64 ]]
printf '%s  %s\n' "$sha" "$pkg" | sha256sum -c -
sudo -n true
if pgrep -x pulse-clash > /dev/null; then echo "Exit the running PULSE app before upgrade." >&2; exit 1; fi
root=/usr/share/APPLaunch
exe=$root/bin/pulse-clash
backup="$HOME/.local/share/pulse-clash-backups/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p -m 700 "$backup"
echo "Backup $backup"
dpkg-query -W -f='${Status} ${Version}\n' pulse-clash >"$backup/previous.txt" 2>/dev/null || echo 'first installation' >"$backup/previous.txt"
cat "$backup/previous.txt"
printf '%s\n' "$version" > "$backup/installed.version"
printf '%s\n' "$sha" > "$backup/installed.deb.sha256"
paths=()
for f in "$exe" "$root/applications/pulse-clash.desktop" "$root/share/images/pulse-clash.png" "$root/share/pulse-clash" /usr/share/doc/pulse-clash "${XDG_STATE_HOME:-$HOME/.local/state}/pulse-clash"; do
    if [[ -e $f || -L $f ]]; then paths+=("${f#/}"); fi
done
if [[ ${#paths[@]} != 0 ]]; then
    tar -C / -czf "$backup/previous.tar.gz" -- "${paths[@]}"
    tar -tzf "$backup/previous.tar.gz" >"$backup/files.txt"
fi
if [[ -f $exe ]]; then sha256sum "$exe" | tee "$backup/previous.sha256"; fi
# PULSE contains no maintainer scripts or conffiles. Repack only its tracked
# library, executable and assets. Keep user data separate from the .deb.
if grep -q '^install ok installed ' "$backup/previous.txt"; then
    previous="$backup/previous-root"
    mkdir -p "$previous/DEBIAN"
    dpkg-query -s pulse-clash | sed '/^Status:/d' > "$previous/DEBIAN/control"
    cp /var/lib/dpkg/info/pulse-clash.md5sums "$previous/DEBIAN/md5sums"
    cut -c35- "$previous/DEBIAN/md5sums" | (cd / && tar -c --verbatim-files-from -T -) | tar -xC "$previous"
    (cd "$previous" && md5sum --quiet -c DEBIAN/md5sums)
    dpkg-deb --root-owner-group -Zgzip --build "$previous" "$backup/previous.deb"
    (cd "$backup" && sha256sum previous.deb > previous.deb.sha256)
    # The staged previous-root stays next to its archive for inspection.
fi
if [[ -d "${XDG_STATE_HOME:-$HOME/.local/state}/pulse-clash" ]]; then
    find "${XDG_STATE_HOME:-$HOME/.local/state}/pulse-clash" -type f -exec sha256sum {} + >"$backup/settings.sha256"
fi
sudo -n dpkg -i "$pkg"
if [[ -s $backup/settings.sha256 ]]; then sha256sum -c "$backup/settings.sha256"; fi
[[ $(dpkg-query -W -f='${Version}' pulse-clash) == "$version" ]]
printf '%s  %s\n' "$binary" "$exe" | sha256sum -c -
sha256sum "$exe" | tee "$backup/installed.sha256"
(cd / && md5sum -c /var/lib/dpkg/info/pulse-clash.md5sums) > "$backup/verified.txt"
echo "Verified $(wc -l < "$backup/verified.txt") installed files"
systemctl --user restart APPLaunch.service
systemctl --user is-active APPLaunch.service
ldd "$exe" > "$backup/libs.txt"
if grep -q 'not found' "$backup/libs.txt"; then cat "$backup/libs.txt"; exit 1; fi
echo "Installed pulse-clash $version. Check launch on the framebuffer."
REMOTE
