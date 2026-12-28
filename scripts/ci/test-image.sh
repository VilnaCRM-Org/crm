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
control="crm-image-test-control-$$"
workdir="$(mktemp -d)"
runtime_config="$workdir/runtime-config.js"

cleanup() {
  docker rm -f "$server" "$mounted" "$control" > /dev/null 2>&1 || true
  rm -rf "$workdir"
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

# The server's log settings come from the config of the image, which a variable cannot override; one in
# deploy/ would claim otherwise. Another config file, named by a variable, by args or command, or
# mounted over the one in the image, would replace them.
if grep -rnE -e 'SERVER_(LOG_|CONFIG_FILE)' -e '--config-file' \
  -e "(^|[][[:space:]\"',])-w($|[][[:space:]\"',=/])" \
  -e "mountPath[\"']?[[:space:]]*:[[:space:]]*[\"']?/etc(/|[\"'[:space:],}]|$)" "$root_dir/deploy"; then
  fail 'deploy/ must not set SERVER_LOG_*, name another config file or mount over the server config'
fi

inspect() { docker image inspect --format "$1" "$image"; }
check 'the image runs as 65532:65532' '65532:65532' "$(inspect '{{.Config.User}}')"
check 'the image is for linux/amd64' 'linux/amd64' "$(inspect '{{.Os}}/{{.Architecture}}')"
check 'the image declares 8080/tcp' 'true' \
  "$(inspect '{{json .Config.ExposedPorts}}' | jq 'has("8080/tcp")')"

# The variables ask for every line; the marker check at the end proves that the config file wins.
run "$server" "$port" -e SERVER_LOG_LEVEL=trace -e SERVER_LOG_REMOTE_ADDRESS=true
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
served_config="$(docker cp "$server:/etc/static-web-server/static-web-server.toml" - | tar -xO)"
for setting in 'log-level = "error"' 'log-remote-address = false' 'log-x-real-ip = false' \
  'log-forwarded-for = false'; do
  grep -qxF "$setting" <<< "$served_config" || fail "the server config lacks: $setting"
  echo "ok  the server config has $setting"
done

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

# Nothing of a request may reach the pod log (docs/serving.md, "Logs"). Every request value here
# carries a marker, and the server is stopped before its log is read, so buffered lines are out.
marker="leak-$$-${RANDOM}"
forwarded_for="203.0.113.$((RANDOM % 254 + 1))"
real_ip="198.51.100.$((RANDOM % 254 + 1))"
# Five headers of 90 kB are more than the server reads; curl refuses a single line of that size.
filler="$(head -c 90000 /dev/zero | tr '\0' a)"
for part in 1 2 3 4 5; do
  printf 'X-Oversized-%s: %s-oversized-%s\n' "$part" "$marker" "$filler"
done > "$workdir/oversized-header"
# An empty or unread log would pass the search below, so a second server of the same image, at
# `warn`, has to show the query marker first.
docker cp "$server:/etc/static-web-server/static-web-server.toml" "$workdir/control.toml" > /dev/null
sed -i 's/^log-level = "error"$/log-level = "warn"/' "$workdir/control.toml"
grep -qxF 'log-level = "warn"' "$workdir/control.toml" || fail 'the control config is not at warn'
chmod 644 "$workdir/control.toml"
docker run -d --name "$control" --read-only --user 65532:65532 --cap-drop ALL \
  --security-opt no-new-privileges:true --network bridge -p 127.0.0.1::8080 \
  -v "$workdir/control.toml:/etc/static-web-server/static-web-server.toml:ro" "$image" > /dev/null
control_url="http://$(docker port "$control" 8080/tcp | head -n 1)"
curl -fsS --retry 30 --retry-delay 1 --retry-all-errors --max-time 5 -o /dev/null \
  "$control_url/health" 2> /dev/null || fail 'the control server did not answer'
curl -s -o /dev/null --max-time 10 "$control_url/$marker-missing?token=$marker-query" || true
docker stop "$control" > /dev/null
docker logs "$control" > "$workdir/control.log" 2>&1 || fail 'the control log cannot be read'
grep -aqF "$marker-query" "$workdir/control.log" ||
  fail 'the log check is blind: a server at warn did not log the query marker'
echo 'ok  a server at warn logs the query marker, so the log check can see a leak'
base="http://127.0.0.1:${port}"
probe() { # probe <path> [<curl argument>...]
  local path="$1"
  shift
  curl -s -o /dev/null -w '%{http_code}' --max-time 10 --path-as-is -A "$marker-user-agent" \
    -e "https://$marker-referer.invalid/" -H "Cookie: session=$marker-cookie" \
    -H "Authorization: Bearer $marker-authorization" -H "X-Forwarded-For: $forwarded_for" \
    -H "X-Real-IP: $real_ip" "$@" "$base$path?token=$marker-query" || true
}
check 'a marked request is 200' '200' "$(probe /)"
check 'a marked request for a missing page is 404' '404' "$(probe "/$marker-missing")"
check 'a marked malformed path is refused' '404' "$(probe "/%ff%zz/$marker-malformed/%00")"
check 'a marked oversized header is refused' '431' "$(probe / -H "@$workdir/oversized-header")"
docker stop "$server" > /dev/null
docker logs "$server" > "$workdir/server.log" 2>&1 || fail 'the server log cannot be read'
leaked="$(grep -aoE -e "$marker-(query|referer|cookie|authorization|user-agent|missing|malformed|oversized)" \
  -e "${forwarded_for//./\\.}" -e "${real_ip//./\\.}" "$workdir/server.log" | sort -u)" || [ "$?" -eq 1 ] || fail 'the server log cannot be searched'
[ -z "$leaked" ] || fail "request data reached the server log: $(xargs <<< "$leaked")"
echo 'ok  no request data reached the server log'

echo "test-image: $image passed"
