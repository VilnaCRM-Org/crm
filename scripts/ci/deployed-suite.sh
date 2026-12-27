#!/usr/bin/env bash
# Runs one suite against a deployed crm site (S18.7; docs/serving.md, "The suites on a deployed site").
# The Makefile targets check-deployed-content and test-deployed-* call it, and deployed-verify.yml of
# bootstrap-infrastructure calls those. A suite that fails, misses a floor or lacks a baseline ends
# with its own exit code; a refused address or a wrong call ends with 2.
#
# Usage: deployed-suite.sh <suite> [--prod-safe]
#   suite: content, e2e, visual, lighthouse-desktop, lighthouse-mobile, memory-leak, load
#   --prod-safe  only what reads. The production host accepts nothing else.
#
# Environment:
#   SITE_URL             https://app.vilnacrmtest.com, https://app.vilnacrm.com, or a local address
#   SITE_ENV             test or prod: whose rules a local address must meet, default test
#   SITE_COMMIT          the commit that the content check expects, optional
#   SITE_SAMPLES         how often the content check asks for the version, default 10
#   DEPLOYED_SUITE_HOST  1 runs the browser of this machine (CHROME_PATH) and its k6 instead of the
#                        pinned images. For a proof by hand; the visual suite refuses it, because
#                        its baselines need the fonts of the image.
#
# Reports go to reports/deployed/<suite>.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LANGUAGES=(REACT_APP_MAIN_LANGUAGE=uk REACT_APP_FALLBACK_LANGUAGE=en)

refuse() {
  echo "deployed-suite: $*" >&2
  exit 2
}

suite="${1:-}"
safe=0
case "${2:-}" in
  '') ;;
  --prod-safe) safe=1 ;;
  *) refuse "unknown argument: $2" ;;
esac
[ "$#" -le 2 ] || refuse 'one suite and at most --prod-safe'

url="${SITE_URL:-}"
url="${url%/}"
network=()
case "$url" in
  https://app.vilnacrmtest.com) site_env='test' ;;
  https://app.vilnacrm.com)
    site_env='prod'
    [ "$safe" -eq 1 ] || refuse 'the production site takes only the targets that end in -prod-safe'
    ;;
  *)
    [[ "$url" =~ ^https?://(localhost|127\.0\.0\.1)(:[0-9]{1,5})?$ ]] ||
      refuse "SITE_URL must be the https address of a crm site, got \"${url}\""
    site_env="${SITE_ENV:-test}"
    network=(--network host)
    ;;
esac

reports="reports/deployed/${suite}"
on_host="${DEPLOYED_SUITE_HOST:-0}"
cd "$root"

in_container() {
  docker run --rm --init "${network[@]}" --user "$(id -u):$(id -g)" "$@"
}

# The command after the environment runs in the Playwright image, whose browser and fonts recorded the
# baselines, with the dependencies of this checkout.
in_browser_image() {
  local image
  if [ "$on_host" = 1 ]; then
    env "$@"
    return
  fi
  image="$(sed -n 's/^FROM \(mcr\.microsoft\.com\/playwright:[^ ]*\).*/\1/p' Playwright.Dockerfile)"
  [ -n "$image" ] || refuse 'Playwright.Dockerfile names no Playwright image'
  in_container --ipc=host -e HOME=/tmp -e "CI=${CI:-}" -v "$root:/app" -w /app "$image" env "$@"
}

# Lighthouse and Memlab start a browser themselves: the full Chromium of the image.
with_chromium() {
  local settings=()
  while [[ "$1" == *=* ]]; do
    settings+=("$1")
    shift
  done
  # shellcheck disable=SC2016
  in_browser_image "${settings[@]}" sh -c '
    CHROME_PATH="${CHROME_PATH:-$(node -p "require(\"playwright\").chromium.executablePath()")}"
    export CHROME_PATH PUPPETEER_EXECUTABLE_PATH="$CHROME_PATH"
    exec "$@"' sh "$@"
}

run_playwright() {
  in_browser_image "${LANGUAGES[@]}" "DEPLOYED_SITE_URL=$url" "DEPLOYED_PROD_SAFE=$safe" \
    "DEPLOYED_REPORTS=$reports" node node_modules/@playwright/test/cli.js test \
    --config=tests/utils/deployed-playwright-config.ts \
    --update-snapshots=none "$@"
}

run_lighthouse() {
  with_chromium "DEPLOYED_SITE_URL=$url" "DEPLOYED_REPORTS=$reports" \
    node node_modules/@lhci/cli/src/cli.js autorun \
    "--config=lighthouse/lighthouserc.deployed.$1.js" \
    '--collect.settings.chromeFlags=--no-sandbox --disable-dev-shm-usage --disable-gpu --headless=new'
}

# The scenarios without a session. Password recovery presses the submit button of an incomplete form,
# which sends nothing as long as the form is right, so production does not get it.
run_memlab() {
  local scenarios=auth-skeleton,error-pages,signup
  [ "$safe" -eq 1 ] || scenarios+=,password-recovery
  with_chromium "${LANGUAGES[@]}" NODE_ENV=production "REACT_APP_PROD_CONTAINER_API_URL=$url" \
    MEMLAB_SKIP_WARMUP=true "MEMLAB_SCENARIOS=$scenarios" \
    node --require ./tests/memory-leak/utils/select-scenarios.js tests/memory-leak/run-memlab-tests.js 2>&1 |
    tee "$reports/memlab.log"
}

run_k6() {
  if [ "$on_host" = 1 ]; then
    # Without the environment of the caller: a K6_* variable changes the load, and a proxy the server.
    env -i "PATH=$PATH" "HOME=$HOME" k6 run -e "LOAD_TARGET_URL=$url" -e "RESULTS_DIR=$root/$reports" tests/load/deployed-smoke.js
    return
  fi
  local image
  image="$(sed -n 's/^FROM \(grafana\/k6:[^ ]*\)$/\1/p' tests/load/deployed.Dockerfile)"
  [ -n "$image" ] || refuse 'tests/load/deployed.Dockerfile names no k6 image'
  in_container -v "$root/tests/load:/loadTests:ro" -v "$root/$reports:/results" "$image" \
    run -e "LOAD_TARGET_URL=$url" -e RESULTS_DIR=/results /loadTests/deployed-smoke.js
}

run_content() {
  local commit=()
  [ -z "${SITE_COMMIT:-}" ] || commit=(--commit "$SITE_COMMIT")
  node scripts/ci/check-deployed-site.mjs "$url" --env "$site_env" \
    --samples "${SITE_SAMPLES:-10}" "${commit[@]}" 2>&1 | tee "$reports/check.log"
}

case "$suite" in
  content) run=(run_content) ;;
  e2e) run=(run_playwright --project=deployed-e2e --project=deployed-mobile) ;;
  # The app with a flag relay beside it (S28.3). No public site has one, so only a local image is asked.
  flag-relay)
    [ "${#network[@]}" -gt 0 ] || refuse 'the suite flag-relay runs only on a local address'
    run=(run_playwright --project=flag-relay)
    ;;
  visual)
    [ "$on_host" != 1 ] || refuse 'the visual suite needs the fonts of the Playwright image'
    run=(run_playwright --project=deployed-visual)
    ;;
  lighthouse-desktop | lighthouse-mobile) run=(run_lighthouse "${suite#lighthouse-}") ;;
  memory-leak) run=(run_memlab) ;;
  load) run=(run_k6) ;;
  *) refuse "unknown suite: \"${suite}\"" ;;
esac

rm -rf "$reports"
mkdir -p "$reports"
echo "Suite ${suite} against ${url}, reports in ${reports}"
# The tools quote the site. The runner must not read a line of theirs as a workflow command.
if [ "${GITHUB_ACTIONS:-}" = true ]; then
  resume_token="$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
  echo "::stop-commands::${resume_token}"
  # On a line of its own, even when the suite ended without a line break.
  trap 'printf "\n::%s::\n" "$resume_token"' EXIT
fi
"${run[@]}"
