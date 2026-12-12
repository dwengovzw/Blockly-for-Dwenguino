# Dwenguino Blockly: web IDE, backend and compilers in one image.
#
#   docker build -t dwenguinoblockly .
#   docker run --env-file backend/.env -p 12032:12032 dwenguinoblockly
#
# Configuration comes only from environment variables at run time (see backend/.env.example).
# The image never contains a .env file or other secrets.

# ---- 1. Build: install all dependencies, build frontend bundles and backend ------------------
FROM node:24-bookworm AS build
WORKDIR /app

COPY package.json package-lock.json ./
# --ignore-scripts: skip puppeteer's Chrome download and the other install scripts; none is needed.
RUN npm ci --ignore-scripts

COPY . .
# The frontend build needs ~6 GB of memory. After it, only "dependencies" stay: the server's
# packages. Everything webpack bundles belongs in "devDependencies" (REFACTORING_PLAN.md A10.11).
RUN NODE_OPTIONS=--max-old-space-size=6144 npm run build \
 && npm prune --omit=dev --ignore-scripts \
 && rm -rf Blockly-for-Dwenguino/*/js/dist/*.map

# ---- 2. Runtime: Node, the compile toolchains and the built app ------------------------------
FROM node:24-bookworm-slim AS runtime

# python3: uf2conv.py (Halberd), ca-certificates/curl: arduino-cli.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=12032 \
    DEPLOYED_OS=linux \
    LOG_LEVEL=info \
    ARDUINO_DIRECTORIES_DATA=/opt/arduino15 \
    ARDUINO_DIRECTORIES_DOWNLOADS=/tmp/arduino-downloads \
    ARDUINO_BUILD_CACHE_PATH=/tmp/arduino-cache \
    ARDUINO_BOARD_MANAGER_ADDITIONAL_URLS=https://adafruit.github.io/arduino-board-index/package_adafruit_index.json,https://dwengovzw.github.io/dwengo_esp32_core/package_dwengo_esp32_index.json

WORKDIR /app

# Toolchains for the arduino-cli boards, installed here at build time instead of at every
# container start (see deploy/install_compilation_toolchains.sh):
#   Halberd: the ARM toolchain and CMSIS from adafruit:nrf52.
#   Dwenguino V3: the ESP32-S3 toolchain from dwengo:esp32, same version as the vendored core.
# Only the files the installer needs are copied first, so this layer stays cached until the
# vendored ESP32 core changes.
COPY backend/compilation/bin/linux/arduino-cli backend/compilation/bin/linux/arduino-cli
COPY backend/compilation/hardware/dwengo/esp32 backend/compilation/hardware/dwengo/esp32
COPY deploy/install_compilation_toolchains.sh deploy/install_compilation_toolchains.sh
# At run time the compile user can only read /opt/arduino15; downloads go to /tmp.
RUN bash deploy/install_compilation_toolchains.sh /app \
 && rm -rf /tmp/arduino-downloads \
 && chmod -R a+rX /opt/arduino15

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/views ./backend/views
COPY --from=build /app/backend/compilation ./backend/compilation
COPY --from=build /app/Blockly-for-Dwenguino ./Blockly-for-Dwenguino
COPY --from=build /app/msg ./msg

# Compiling runs as the unprivileged user "compiler": compiled programs cannot read the
# server's environment (/proc/1/environ belongs to root). The web server itself runs as root
# so it can start the compiler as that user; it moves to its own container in A5.4.
RUN groupadd --gid 1001 compiler \
 && useradd --uid 1001 --gid 1001 --create-home --home-dir /home/compiler compiler \
 && chmod -R a+rX /app/backend/compilation
ENV COMPILE_UID=1001 \
    COMPILE_GID=1001 \
    COMPILE_HOME=/home/compiler \
    PATH=/app/backend/compilation/hardware/tools/avr/bin:$PATH

EXPOSE 12032
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||12032)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Started directly (not through npm) so `docker stop` reaches Node and shuts down gracefully.
CMD ["node", "backend/dist/backend/index.js"]
