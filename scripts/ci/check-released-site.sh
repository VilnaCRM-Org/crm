#!/usr/bin/env bash
# Waits until the test site serves the commit of deploy/chart/release.yaml, then proves that the
# site is whole (issue #417; docs/runbooks/k8s-release-and-rollback.md).
#
# check-deployed-site.mjs judges one moment. After a release the old version answers first, then a
# canary answers beside it, so every result but a pass is repeated until the time is over. The last
# result then counts. The placeholder of a service without a release ends the run at once.
#
# Usage: check-released-site.sh [<release.yaml>]
# Environment:
#   SITE_URL          default https://app.vilnacrmtest.com
#   SITE_ENV          test (default) or prod
#   SITE_WAIT_SECONDS how long to repeat the check, default 3000
#   SITE_DELAY        seconds between two checks, default 60
#   SITE_CHECK_SECONDS how long one check may take, default 300. No check starts after
#                     SITE_WAIT_SECONDS, so the two together stay below the 60 minutes of the job.
set -euo pipefail

release_file="${1:-deploy/chart/release.yaml}"
url="${SITE_URL:-https://app.vilnacrmtest.com}"
environment="${SITE_ENV:-test}"
wait_seconds="${SITE_WAIT_SECONDS:-3000}"
delay="${SITE_DELAY:-60}"
check_seconds="${SITE_CHECK_SECONDS:-300}"
check="$(dirname "${BASH_SOURCE[0]}")/check-deployed-site.mjs"

fail() {
  echo "::error::$*" >&2
  exit 1
}

[ -r "$release_file" ] || fail "cannot read ${release_file}"
[[ "$wait_seconds" =~ ^[0-9]+$ && "$delay" =~ ^[0-9]+$ && "$check_seconds" =~ ^[1-9][0-9]*$ ]] ||
  fail 'SITE_WAIT_SECONDS, SITE_DELAY and SITE_CHECK_SECONDS are whole numbers of seconds'

commit="$(sed -n 's/^source-sha: "\([0-9a-f]\{40\}\)"$/\1/p' "$release_file")"
if [ -z "$commit" ]; then
  ! grep -qE '^source-sha:|sha256:' "$release_file" ||
    fail "${release_file} records a release, but its source-sha is not one full commit SHA"
  echo "No release yet: ${release_file} is the placeholder, so there is no site to check."
  exit 0
fi

echo "Waiting up to ${wait_seconds}s for ${url} to serve ${commit}."
deadline=$((SECONDS + wait_seconds))
while true; do
  status=0
  output="$(timeout -k 10 "$check_seconds" \
    node "$check" "$url" --env "$environment" --commit "$commit" --samples 20 2>&1)" || status=$?
  [ "$status" -ne 0 ] || break
  # Wrong usage cannot become right by waiting.
  [ "$status" -ne 2 ] || break
  [ "$((SECONDS + delay))" -lt "$deadline" ] || break
  grep -m1 -E '^(FAIL|VOID|check-deployed-site)' <<< "$output" || true
  sleep "$delay"
done

printf '%s\n' "$output"
case "$status" in
  0) ;;
  2) fail 'the check was called with wrong arguments' ;;
  # Stopped by timeout: 124 from GNU, 143 from BusyBox, 137 after the kill.
  124 | 137 | 143) fail "the check of ${url} did not end in ${check_seconds}s: the site answers too slowly" ;;
  3) fail "two versions still answered at ${url} after ${wait_seconds}s: look at the rollout" ;;
  *) fail "${url} does not serve ${commit} as it must" ;;
esac
