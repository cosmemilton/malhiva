#!/usr/bin/env bash
set -euo pipefail
image="${1:?image required}"
context=$(mktemp -d)
name="malhiva-web-test-$$"
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  rm -rf "$context"
}
trap cleanup EXIT
cp -a web-artifact "$context/"
cp deploy/k3s/nginx.conf "$context/nginx.conf"
docker build --pull -f deploy/k3s/Dockerfile -t "$image" "$context"
docker run -d --name "$name" --read-only --tmpfs /tmp --user 101:101 --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1::8080 "$image"
port=$(docker port "$name" 8080/tcp | sed 's/.*://')
base="http://127.0.0.1:$port"
for i in {1..30}; do
  if curl -fsS "$base/healthz" >/dev/null; then break; fi
  sleep 1
done
curl -fsS "$base/healthz" | grep -qx ok
for route in / /recursos/ /tutoriais/ /comandos/ /downloads/ /editor/; do
  curl -fsS "$base$route" | cmp - "web-artifact${route}index.html"
done
test "$(curl -s -o /dev/null -w '%{http_code}' "$base/editor")" = 308
test "$(curl -s -o /dev/null -w '%{redirect_url}' "$base/editor")" = "$base/editor/"
test "$(curl -s -o /dev/null -w '%{http_code}' "$base/nao-existe")" = 404
test "$(curl -s -o /dev/null -w '%{http_code}' "$base/editor/assets/ausente.js")" = 404
