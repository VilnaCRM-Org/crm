#!/usr/bin/env bash
# Runs two browser suites on a built cluster image (S18.1, S28.3; docs/serving.md). The container runs
# the way the cluster runs it, with the runtime configuration mounted as the chart mounts it.
#
#   e2e         the Playwright specs tagged `@deployed`, with the flag relay switched off, as in every
#               environment today. The other lanes use the image `test-harness`, which has another
#               server and the preloaded-auth seed, so a fault of this server would pass them.
#   flag-relay  tests/e2e/flag-relay, with the pinned relay of bootstrap-infrastructure beside the image.
#
# Usage: test-image-e2e.sh <image>
# Environment: SERVING_E2E_PORT (default 18087), FLAG_RELAY_PORT (default 18088)
set -euo pipefail

image="${1:?usage: test-image-e2e.sh <image>}"
port="${SERVING_E2E_PORT:-18087}"
relay_port="${FLAG_RELAY_PORT:-18088}"
root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# addons.flags in platform/versions.yaml of bootstrap-infrastructure. Move the two together.
relay_image='mirror.gcr.io/gofeatureflag/go-feature-flag:v1.59.1@sha256:6491e4ff62e2f9cd6e9d26abb409c4d856ffb24c89977c34da841d42768a0f74'
server="crm-image-e2e-$$"
relay="crm-flag-relay-$$"
work="$(mktemp -d)"
site="http://localhost:${port}"
relay_url="http://localhost:${relay_port}"

cleanup() {
  docker rm -f "$server" "$relay" > /dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

wait_for() { # wait_for <container> <url>
  curl -fsS --retry 30 --retry-delay 1 --retry-all-errors --max-time 5 -o /dev/null "$2" 2> /dev/null && return
  echo "test-image-e2e: $1 does not answer at $2" >&2
  docker logs "$1" >&2 2>&1 || true
  exit 1
}

run_locked() { # run_locked <name> <docker run argument>...
  local name="$1"
  shift
  docker run -d --name "$name" --read-only --cap-drop ALL --security-opt no-new-privileges:true \
    --network bridge "$@" > /dev/null
}

# Nothing listens at the addresses of the API: a stub in the browser answers every request to them.
serve() { # serve <JSON to add to the runtime configuration>
  local config
  config="$(jq -cn --argjson extra "$1" '{apiBaseUrl: "http://localhost:3000/api",
    graphqlUrl: "http://localhost:4000/graphql", notificationEventsUrl: "http://localhost:3000",
    flags: {}} + $extra')"
  printf 'document.getElementById("app-runtime-config").textContent = %s;\n' \
    "$(jq -n --arg config "$config" '$config')" > "$work/runtime-config.js"
  chmod 755 "$work"
  chmod 644 "$work/runtime-config.js"
  docker rm -f "$server" > /dev/null 2>&1 || true
  run_locked "$server" --user 65532:65532 -p "127.0.0.1:${port}:8080" \
    -v "$work/runtime-config.js:/srv/crm/site/runtime-config.js:ro" "$image"
  wait_for "$server" "$site/health"
}

suite() { SITE_URL="$site" bash "$root_dir/scripts/ci/deployed-suite.sh" "$1"; }

serve '{}'
suite e2e

run_locked "$relay" -p "127.0.0.1:${relay_port}:1031" \
  -v "$root_dir/tests/e2e/flag-relay:/config:ro" "$relay_image" /go-feature-flag --config=/config/relay.yaml
wait_for "$relay" "$relay_url/health"
serve "$(jq -cn --arg endpoint "$relay_url" '{flagsEndpoint: $endpoint}')"
suite flag-relay
