#!/usr/bin/env bats
#
# Coverage for the suites on a deployed site (S18.7): the make targets test-deployed-* and
# check-deployed-content with scripts/ci/deployed-suite.sh behind them. A suite that fails must end
# its target red, and an address that is not a crm site must be refused before anything is asked.
# Docker and Node are stubs that record the call and end with STUB_STATUS.

load './test_helper.bash'

TEST_SITE='https://app.vilnacrmtest.com'
PROD_SITE='https://app.vilnacrm.com'
FULL='check-deployed-content test-deployed-e2e test-deployed-visual test-deployed-lighthouse-desktop
  test-deployed-lighthouse-mobile test-deployed-memory-leak test-deployed-load'
SAFE='check-deployed-content-prod-safe test-deployed-e2e-prod-safe test-deployed-visual-prod-safe
  test-deployed-lighthouse-desktop-prod-safe test-deployed-lighthouse-mobile-prod-safe
  test-deployed-memory-leak-prod-safe test-deployed-load-prod-safe'

setup() {
  # `make test-chart-scripts` exports the variables of the Makefile.
  unset SITE_URL SITE_ENV SITE_COMMIT SITE_SAMPLES DEPLOYED_SUITE_HOST CHROME_PATH
  setup_makefile_test_env
  cp "$PROJECT_ROOT/scripts/ci/deployed-suite.sh" "$MAKEFILE_SANDBOX/scripts/ci/"
  cp "$PROJECT_ROOT/Playwright.Dockerfile" "$MAKEFILE_SANDBOX/"
  mkdir -p "$MAKEFILE_SANDBOX/tests/load"
  cp "$PROJECT_ROOT/tests/load/deployed.Dockerfile" "$MAKEFILE_SANDBOX/tests/load/"
  local tool
  for tool in docker node k6; do
    printf '#!/usr/bin/env bash\nprintf "%%s\\n" "%s $*" >> "$COMMAND_LOG"\necho "output of the suite"\nexit "${STUB_STATUS:-0}"\n' \
      "$tool" > "$STUB_BIN_DIR/$tool"
    chmod +x "$STUB_BIN_DIR/$tool"
  done
}

suite() { # suite <target> <site> [NAME=value ...]
  local target="$1" site="$2"
  shift 2
  run env PATH="$STUB_BIN_DIR:$PATH" COMMAND_LOG="$COMMAND_LOG" "$@" \
    make -C "$MAKEFILE_SANDBOX" "$target" SITE_URL="$site"
}

nothing_ran() { ! grep -E 'docker run|k6 run|check-deployed-site|cli\.js' "$COMMAND_LOG"; }

@test "every target and its twin runs one command and passes with it" {
  local target
  for target in $FULL $SAFE; do
    reset_command_log
    suite "$target" "$TEST_SITE"
    [ "$status" -eq 0 ]
    [ "$(grep -c "$TEST_SITE" "$COMMAND_LOG")" -eq 1 ]
  done
}

@test "every target and its twin is red when its suite fails" {
  local target
  for target in $FULL $SAFE; do
    suite "$target" "$TEST_SITE" STUB_STATUS=1
    echo "$target: $status"
    [ "$status" -ne 0 ]
  done
}

@test "every target and its twin refuses an address that is no crm site" {
  local target site
  for target in $FULL $SAFE; do
    for site in 'http://app.vilnacrmtest.com' 'https://vilnacrm.com' 'https://app.vilnacrm.com.evil.test' \
      'https://app.vilnacrm.com@evil.test' 'https://app.vilnacrm.com/x' 'https://localhost.evil.test' \
      'http://localhost:1@evil.test' 'file:///etc' ' '; do
      suite "$target" "$site"
      [ "$status" -ne 0 ]
      assert_output_contains 'must be the https address of a crm site'
    done
  done
  nothing_ran
}

@test "every target and its twin refuses to run without an address, also for prod" {
  local target
  for target in $FULL $SAFE; do
    run env PATH="$STUB_BIN_DIR:$PATH" COMMAND_LOG="$COMMAND_LOG" \
      make -C "$MAKEFILE_SANDBOX" "$target" SITE_ENV=prod
    [ "$status" -ne 0 ]
    assert_output_contains 'must be the https address of a crm site, got ""'
  done
  nothing_ran
}

@test "the address can come from the environment" {
  run env PATH="$STUB_BIN_DIR:$PATH" COMMAND_LOG="$COMMAND_LOG" SITE_URL="$TEST_SITE" \
    make -C "$MAKEFILE_SANDBOX" test-deployed-load
  [ "$status" -eq 0 ]
  assert_log_contains "$TEST_SITE"
}

@test "production takes the prod-safe targets only" {
  local target
  for target in $FULL; do
    reset_command_log
    suite "$target" "$PROD_SITE"
    [ "$status" -ne 0 ]
    assert_output_contains 'takes only the targets that end in -prod-safe'
    nothing_ran
    suite "$target-prod-safe" "$PROD_SITE"
    [ "$status" -eq 0 ]
    assert_log_contains "$PROD_SITE"
  done
}

@test "the content check gets the environment of the address, and the commit when there is one" {
  suite check-deployed-content "$TEST_SITE/"
  assert_log_contains "node scripts/ci/check-deployed-site.mjs $TEST_SITE --env test --samples 20"
  suite check-deployed-content-prod-safe "$PROD_SITE" SITE_COMMIT=abc
  assert_log_contains "$PROD_SITE --env prod --samples 20 --commit abc"
  [ -s "$MAKEFILE_SANDBOX/reports/deployed/content/check.log" ]
}

@test "the browser suites run in the image that recorded the baselines, and never record one" {
  suite test-deployed-visual "$TEST_SITE"
  assert_log_contains "$(sed -n 's/^FROM \([^ ]*playwright:[^ ]*\).*/\1/p' "$PROJECT_ROOT/Playwright.Dockerfile")"
  assert_log_contains '--config=tests/utils/deployed-playwright-config.ts --update-snapshots=none --project=deployed-visual'
  suite test-deployed-e2e-prod-safe "$PROD_SITE"
  assert_log_contains 'DEPLOYED_PROD_SAFE=1'
  assert_log_contains '--project=deployed-e2e --project=deployed-mobile'
}

@test "the k6 suite runs in the pinned image" {
  suite test-deployed-load "$TEST_SITE"
  assert_log_contains "$(sed -n 's/^FROM //p' "$PROJECT_ROOT/tests/load/deployed.Dockerfile") run"
}

@test "the k6 of this machine gets no setting from the environment of the caller" {
  printf '#!/usr/bin/env bash\necho "k6 $*"\nenv\n' > "$STUB_BIN_DIR/k6"
  suite test-deployed-load "$TEST_SITE" DEPLOYED_SUITE_HOST=1 K6_VUS=500 HTTPS_PROXY=http://elsewhere.test
  [ "$status" -eq 0 ]
  assert_output_contains "k6 run -e LOAD_TARGET_URL=$TEST_SITE"
  [[ "$output" != *'K6_VUS'* && "$output" != *'elsewhere.test'* ]]
}

@test "the runner reads no workflow command in what a suite prints" {
  local token
  suite test-deployed-e2e "$TEST_SITE" GITHUB_ACTIONS=true STUB_STATUS=1
  [ "$status" -ne 0 ]
  token="$(sed -n 's/^::stop-commands:://p' <<< "$output")"
  [[ "$token" =~ ^[0-9a-f]{32}$ ]]
  [[ "$output" == *"::stop-commands::$token"*"output of the suite"*"::$token::"* ]]
  suite test-deployed-e2e "$TEST_SITE" GITHUB_ACTIONS=
  ! grep -q 'stop-commands' <<< "$output"
}

@test "the visual suite refuses the fonts of another machine" {
  suite test-deployed-visual "$TEST_SITE" DEPLOYED_SUITE_HOST=1
  [ "$status" -ne 0 ]
  assert_output_contains 'needs the fonts of the Playwright image'
  nothing_ran
}

@test "Lighthouse takes the config of its form factor" {
  suite test-deployed-lighthouse-desktop "$TEST_SITE"
  assert_log_contains '--config=lighthouse/lighthouserc.deployed.desktop.js'
  suite test-deployed-lighthouse-mobile "$TEST_SITE"
  assert_log_contains '--config=lighthouse/lighthouserc.deployed.mobile.js'
}

@test "production gets no Memlab scenario that presses a submit button" {
  suite test-deployed-memory-leak "$TEST_SITE"
  assert_log_contains 'MEMLAB_SCENARIOS=auth-skeleton,error-pages,signup,password-recovery'
  reset_command_log
  suite test-deployed-memory-leak-prod-safe "$PROD_SITE"
  assert_log_contains 'MEMLAB_SCENARIOS=auth-skeleton,error-pages,signup '
}

@test "the load suite runs the smoke with a pinned image and nothing else" {
  suite test-deployed-load "$TEST_SITE"
  assert_log_contains '@sha256:'
  assert_log_contains '/loadTests/deployed-smoke.js'
}

@test "the reports of an older run are gone before a suite starts" {
  mkdir -p "$MAKEFILE_SANDBOX/reports/deployed/load"
  touch "$MAKEFILE_SANDBOX/reports/deployed/load/summary.json"
  suite test-deployed-load "$TEST_SITE" STUB_STATUS=99
  [ "$status" -ne 0 ]
  [ ! -e "$MAKEFILE_SANDBOX/reports/deployed/load/summary.json" ]
}

@test "an unknown suite or argument is refused" {
  run env SITE_URL="$TEST_SITE" bash "$PROJECT_ROOT/scripts/ci/deployed-suite.sh" nothing
  [ "$status" -eq 2 ]
  run env SITE_URL="$TEST_SITE" bash "$PROJECT_ROOT/scripts/ci/deployed-suite.sh" load --prod
  [ "$status" -eq 2 ]
}

@test "the Memlab selection runs the named scenarios and stops on an unknown one" {
  local list='const F = require("./tests/memory-leak/utils/scenario-finder"); console.log(new F().find("./tests/memory-leak/tests").map((f) => require("path").basename(f)).join(" "))'
  rm "$STUB_BIN_DIR/node"
  cd "$PROJECT_ROOT"
  run env MEMLAB_SCENARIOS=signup,error-pages node --require ./tests/memory-leak/utils/select-scenarios.js -e "$list"
  [ "$status" -eq 0 ]
  assert_output_contains 'signup'
  [[ "$output" != *home* ]]
  run env MEMLAB_SCENARIOS=signup,gone node --require ./tests/memory-leak/utils/select-scenarios.js -e "$list"
  [ "$status" -ne 0 ]
  assert_output_contains 'No memory leak scenario: gone'
  run env MEMLAB_SCENARIOS= node --require ./tests/memory-leak/utils/select-scenarios.js -e "$list"
  [ "$status" -ne 0 ]
}

@test "the flag relay suite runs on a local address only" {
  local site
  for site in "$TEST_SITE" "$PROD_SITE"; do
    run env PATH="$STUB_BIN_DIR:$PATH" COMMAND_LOG="$COMMAND_LOG" SITE_URL="$site" \
      bash "$MAKEFILE_SANDBOX/scripts/ci/deployed-suite.sh" flag-relay --prod-safe
    [ "$status" -eq 2 ]
  done
  nothing_ran
  run env PATH="$STUB_BIN_DIR:$PATH" COMMAND_LOG="$COMMAND_LOG" SITE_URL=http://localhost:18087 \
    bash "$MAKEFILE_SANDBOX/scripts/ci/deployed-suite.sh" flag-relay
  [ "$status" -eq 0 ]
  assert_log_contains '--project=flag-relay'
}
