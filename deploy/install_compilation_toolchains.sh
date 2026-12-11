#!/usr/bin/env bash
# Installs the toolchains that the backend needs to compile for the arduino-cli boards.
#
# Usage: deploy/install_compilation_toolchains.sh [<repository root>]
#
# Run it as the user that runs the backend: arduino-cli installs into that user's data
# directory (~/.arduino15 by default, or $ARDUINO_DIRECTORIES_DATA). It is idempotent, so
# it can run on every deploy; only the first run downloads the toolchains (~2 GB).
#
# The board platforms themselves are vendored in backend/compilation/hardware/dwengo/ and
# take precedence over the installed ones. They are installed here only for their tools:
#   - Halberd (dwengo:nrf52): arm-none-eabi-gcc and CMSIS, from adafruit:nrf52.
#   - Dwenguino V3 (dwengo:esp32): the ESP32-S3 compiler, esptool and libraries, from the
#     published dwengo:esp32 release with the same version as the vendored copy.
# The original Dwenguino (AVR) uses the Makefile and the bundled avr-gcc instead.
set -euo pipefail

root="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
compilation="$root/backend/compilation"
arduino_cli="$compilation/bin/linux/arduino-cli"

adafruit_index="https://adafruit.github.io/arduino-board-index/package_adafruit_index.json"
dwengo_esp32_index="https://dwengovzw.github.io/dwengo_esp32_core/package_dwengo_esp32_index.json"
urls="$adafruit_index,$dwengo_esp32_index"

# The vendored ESP32 core lives in hardware/dwengo/esp32/<version>/ (exactly one version).
esp32_versions=("$compilation"/hardware/dwengo/esp32/*/)
if [ "${#esp32_versions[@]}" -ne 1 ] || [ ! -f "${esp32_versions[0]}platform.txt" ]; then
    echo "expected exactly one vendored core in $compilation/hardware/dwengo/esp32/" >&2
    exit 1
fi
esp32_version="$(basename "${esp32_versions[0]}")"

"$arduino_cli" core update-index --additional-urls "$urls"

echo "Installing the toolchain for Halberd (adafruit:nrf52@1.7.0)"
"$arduino_cli" core install adafruit:nrf52@1.7.0 --additional-urls "$urls"

echo "Installing the toolchain for Dwenguino V3 (dwengo:esp32@$esp32_version)"
"$arduino_cli" core install "dwengo:esp32@$esp32_version" --additional-urls "$urls"
