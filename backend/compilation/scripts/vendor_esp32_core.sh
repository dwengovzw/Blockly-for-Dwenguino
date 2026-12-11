#!/usr/bin/env bash
# Copies the Dwengo ESP32 Arduino core (Dwenguino V3) into this repository.
#
# Usage: backend/compilation/scripts/vendor_esp32_core.sh <path to dwengo_esp32_core>
#
# The core is developed in its own repository (github.com/dwengovzw/dwengo_esp32_core).
# This script builds it there (scripts/release.py build: upstream arduino-esp32 + the
# Dwengo overlay) and copies the result to hardware/dwengo/esp32/<version>/, where the
# backend compiles against it (ARDUINO_DIRECTORIES_USER points at a folder that links
# to hardware/).
#
# Only the platform is vendored. Its toolchain (compiler, esptool, ESP32-S3 libraries)
# is installed at deploy time by deploy/install_compilation_toolchains.sh, which installs
# the published dwengo:esp32 release of the same version.
set -euo pipefail

if [ $# -ne 1 ]; then
    echo "usage: $0 <path to dwengo_esp32_core>" >&2
    exit 2
fi

core="$(cd "$1" && pwd)"
compilation="$(cd "$(dirname "$0")/.." && pwd)"
version="$(python3 -I -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' "$core/release.json")"

python3 -I "$core/scripts/release.py" build

stage="$core/build/dwengo-esp32-$version"
target="$compilation/hardware/dwengo/esp32"

rm -rf "$target"
mkdir -p "$target"
cp -a "$stage" "$target/$version"

{
    echo "repository: $(git -C "$core" remote get-url origin 2>/dev/null || echo unknown)"
    echo "commit: $(git -C "$core" rev-parse HEAD)"
    echo "branch: $(git -C "$core" rev-parse --abbrev-ref HEAD)"
    if [ -n "$(git -C "$core" status --porcelain -- esp32 release.json)" ]; then
        echo "uncommitted changes: yes (the overlay differs from the commit above)"
    fi
    echo "vendored: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
} > "$target/$version/VENDORED_FROM.txt"

echo "Vendored dwengo:esp32 $version into $target/$version"
