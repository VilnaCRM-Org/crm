#!/usr/bin/env bash
# Runs a built cluster image the way the cluster does and probes it (issue #417; docs/serving.md):
# read-only root, user 65532, no capabilities, no new privileges. One container runs as built, a
# second one gets the runtime configuration mounted, as the chart mounts it.
#
# Usage: test-image.sh <image>
# Environment: SERVING_TEST_PORT (default 18085), SERVING_MOUNTED_PORT (default 18086),
# SERVING_IMAGE_MAX_BYTES fails an image whose uncompressed files take more; unset means no limit.
set -euo pipefail

image="${1:?usage: test-image.sh <image>}"
port="${SERVING_TEST_PORT:-18085}"
mounted_port="${SERVING_MOUNTED_PORT:-18086}"
root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
policy="$root_dir/config/serving-policy.json"
server="crm-image-test-$$"
mounted="crm-image-test-mounted-$$"
runtime_config="$(mktemp)"

cleanup() {
  docker rm -f "$server" "$mounted" > /dev/null 2>&1 || true
  rm -f "$runtime_config"
}
trap cleanup EXIT

fail() {
  echo "test-image: $*" >&2
  docker logs "$server" >&2 2>&1 || true
  exit 1
}

check() { # check <description> <expected> <actual>
  [ "$2" = "$3" ] || fail "$1: expected '$2', got '$3'"
  echo "ok  $1"
}

run() { # run <name> <port> [<docker run argument>...]
  local name="$1" host_port="$2"
  shift 2
  docker run -d --name "$name" --read-only --user 65532:65532 --cap-drop ALL \
    --security-opt no-new-privileges:true --network bridge -p "127.0.0.1:${host_port}:8080" \
    "$@" "$image" > /dev/null
}

wait_for() {
  curl -fsS --retry 30 --retry-delay 1 --retry-all-errors --max-time 5 -o /dev/null "$1" 2> /dev/null ||
    fail "$1 did not answer"
}

base="http://127.0.0.1:${port}"
status() { curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$base$1"; }
header() { # header <name> <path> [<curl argument>...]
  local name="$1" path="$2"
  shift 2
  curl -s -o /dev/null -w "%header{$name}" --max-time 10 "$@" "$base$path"
}

inspect() { docker image inspect --format "$1" "$image"; }
check 'the image runs as 65532:65532' '65532:65532' "$(inspect '{{.Config.User}}')"
check 'the image is for linux/amd64' 'linux/amd64' "$(inspect '{{.Os}}/{{.Architecture}}')"
check 'the image declares 8080/tcp' 'true' \
  "$(inspect '{{json .Config.ExposedPorts}}' | jq 'has("8080/tcp")')"

run "$server" "$port"
# The size in `docker image inspect` depends on the image store and can include the compressed layers,
# so this is the size of the exported file system.
if [ -n "${SERVING_IMAGE_MAX_BYTES:-}" ]; then
  size="$(docker export "$server" | wc -c)"
  [ "$size" -le "$SERVING_IMAGE_MAX_BYTES" ] ||
    fail "the image has $size bytes uncompressed, more than the budget of $SERVING_IMAGE_MAX_BYTES"
  echo "ok  the image has $size bytes uncompressed, at most $SERVING_IMAGE_MAX_BYTES"
fi
wait_for "$base/health"
echo 'ok  /health answers'

shell="$(curl -fsS --max-time 10 "$base/")"
while read -r route; do
  for path in "${route/\*/google}" "${route/\*/google}/"; do
    [ "$(status "$path")" = 200 ] || fail "$path does not answer 200"
    [ "$(curl -s --max-time 10 "$base$path")" = "$shell" ] || fail "$path is not the app shell"
  done
done < <(jq -r '.shellRoutes[]' "$policy")
echo 'ok  every route of the app answers with the app shell'
check 'the shell is revalidated' 'no-cache' "$(header cache-control /sign-in)"
check 'an unknown address is 404' '404' "$(status /no/such/page)"
check 'an unknown address shows the app' "$shell" "$(curl -s --max-time 10 "$base/no/such/page")"

script="$(grep -oE '/static/js/[A-Za-z0-9._-]+\.js' <<< "$shell" | head -n 1)"
[ -n "$script" ] || fail 'the app shell loads no script below /static/js/'
# Deferred scripts run in document order, and the mounted one replaces the text of the block.
order="$(grep -oE 'app-runtime-config|src="?/(runtime-config\.js|static/)' <<< "$shell" | sed -E 's/^src="?//')"
check 'the shell holds the block, then the runtime configuration, then the bundle' \
  'app-runtime-config /runtime-config.js /static/' "$(head -n 3 <<< "$order" | xargs)"
check 'a hashed file is kept for a year' 'public, max-age=31536000, immutable' \
  "$(header cache-control "$script")"
for path in /static/js/missing.0123abcd.js /static/ /static/missing/; do
  check "$path is 404" '404' "$(status "$path")"
  check "$path is not stored" 'no-store' "$(header cache-control "$path")"
done
for encoding in br gzip; do
  for path in / "$script"; do
    check "$path is sent as $encoding" "$encoding" \
      "$(header content-encoding "$path" -H "Accept-Encoding: $encoding")"
    check "$path as $encoding varies by encoding" 'accept-encoding' \
      "$(header vary "$path" -H "Accept-Encoding: $encoding" | tr '[:upper:]' '[:lower:]')"
  done
done

while IFS=$'\t' read -r name value; do
  check "the shell has $name" "$value" "$(header "$name" /sign-in)"
done < <(jq -r '(.response.headers + .document.headers)[] | [.key, .value] | @tsv' \
  "$root_dir/config/security-headers.json")
check 'the Content-Security-Policy is left to the route' '' "$(header content-security-policy /)"

check '/version.json is not stored' 'no-store' "$(header cache-control /version.json)"
check '/version.json names a full commit' 'true' \
  "$(curl -fsS --max-time 10 "$base/version.json" | jq '.commit | test("^[0-9a-f]{40}$")')"
for path in /retention-manifest.json /404.html /serve.json /static-web-server.toml; do
  check "$path is not served" '404' "$(status "$path")"
done
check 'without a mount the runtime configuration is 404' '404' "$(status /runtime-config.js)"

echo '/* mounted by the test */' > "$runtime_config"
chmod 644 "$runtime_config"
run "$mounted" "$mounted_port" -v "$runtime_config:/srv/crm/site/runtime-config.js:ro"
base="http://127.0.0.1:${mounted_port}"
wait_for "$base/health"
for encoding in identity 'gzip, br, zstd'; do
  check "the mounted runtime configuration is sent for $encoding" '/* mounted by the test */' \
    "$(curl -fsS --max-time 10 -H "Accept-Encoding: $encoding" "$base/runtime-config.js")"
done
check 'the runtime configuration is not stored' 'no-store' "$(header cache-control /runtime-config.js)"

echo "test-image: $image passed"
