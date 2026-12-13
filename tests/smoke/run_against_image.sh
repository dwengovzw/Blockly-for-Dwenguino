#!/usr/bin/env bash
# Runs the browser smoke test against a built Docker image (REFACTORING_PLAN.md, B2).
#
#   docker build -t dwenguinoblockly .
#   tests/smoke/run_against_image.sh dwenguinoblockly
#
# It starts the image with a MongoDB next to it, on a Docker network of their own, waits until
# the app answers, runs `npm run test-smoke` against it (with the compile test, which needs
# the toolchains in the image) and removes everything again. Needs: docker, curl, and `npm ci` done.
set -euo pipefail

IMAGE=${1:?"usage: $0 <image> [port]"}
PORT=${2:-12098}
NAME=dwengo-smoke-$$
ROOT=$(cd "$(dirname "$0")/../.." && pwd)

cleanup() {
    docker rm -f "$NAME-app" "$NAME-mongo" > /dev/null 2>&1 || true
    docker network rm "$NAME" > /dev/null 2>&1 || true
}
trap cleanup EXIT

docker network create "$NAME" > /dev/null
docker run -d --name "$NAME-mongo" --network "$NAME" mongo:8 > /dev/null
# Only reachable from this machine. The secrets are made up for this run.
docker run -d --name "$NAME-app" --network "$NAME" -p "127.0.0.1:$PORT:12032" \
    -e SERVER_URL="http://localhost:$PORT" \
    -e CORS_ORIGIN="http://localhost:$PORT" \
    -e MONGODB_URI="mongodb://$NAME-mongo:27017/smoke" \
    -e JWT_SECRET="smoke-$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')" \
    -e COOKIE_SECRET="smoke-$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')" \
    -e COOKIE_NAME=smoke \
    -e COOKIE_SECURE=false \
    -e TRUST_PROXY_HOPS=0 \
    -e LOG_LEVEL=warn \
    "$IMAGE" > /dev/null

# Wait until the app answers; stop waiting when its container has stopped.
up=no
for _ in $(seq 1 90); do
    if curl -fsS -o /dev/null "http://localhost:$PORT/healthz" 2> /dev/null; then up=yes; break; fi
    [ "$(docker inspect --format '{{.State.Running}}' "$NAME-app")" = true ] || break
    sleep 2
done
if [ "$up" != yes ]; then
    echo "The app in $IMAGE did not start. Its log:" >&2
    docker logs "$NAME-app" >&2 || true
    exit 1
fi

cd "$ROOT"
if ! SMOKE_URL="http://localhost:$PORT" npm run test-smoke; then
    echo "The smoke test failed. The app's log:" >&2
    docker logs --tail 200 "$NAME-app" >&2 || true
    exit 1
fi
