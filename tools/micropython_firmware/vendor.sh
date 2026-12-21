#!/usr/bin/env bash
# Copies a built MicroPython firmware for the Dwenguino V3 into the editor (REFACTORING_PLAN.md A18):
#
#   tools/micropython_firmware/vendor.sh [path to the dwengo_esp32_micropython repository]
#
# It takes the firmware that repository's scripts/build.sh made (dist/), the description of
# its dwenguino module (api/) and writes firmware.json next to them. The editor offers the
# .uf2 for download and reads the version from firmware.json. Do not edit the copies by hand.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
source_repo="$(cd "${1:-$here/../../../dwengo_esp32_micropython}" && pwd)"
target="$here/../../Blockly-for-Dwenguino/DwenguinoIDE/firmware/dwenguino_v3_micropython"

version=$(sed -n 's/^version = "\(.*\)"$/\1/p' "$source_repo/boards/DWENGUINO_V3/modules/dwenguino/_version.py")
micropython=$(sed -n 's/^MICROPYTHON_VERSION=//p' "$source_repo/versions.env")
file="dwenguino_v3_micropython-$version.uf2"
if [ ! -f "$source_repo/dist/$file" ]; then
    echo "No $file in $source_repo/dist: run scripts/build.sh there first." >&2
    exit 1
fi
(cd "$source_repo" && python3 -m unittest discover tests >/dev/null 2>&1) || {
    echo "The tests of $source_repo fail: not copied." >&2
    exit 1
}

mkdir -p "$target"
rm -f "$target"/*.uf2
cp "$source_repo/dist/$file" "$target/$file"
cp "$source_repo/api/dwenguino_api.json" "$target/dwenguino_api.json"
cat > "$target/firmware.json" <<JSON
{
    "version": "$version",
    "file": "$file",
    "micropython": "$micropython",
    "bytes": $(stat -c %s "$target/$file"),
    "sha256": "$(sha256sum "$target/$file" | cut -d' ' -f1)"
}
JSON
echo "Copied firmware $version (MicroPython $micropython) to $target"
