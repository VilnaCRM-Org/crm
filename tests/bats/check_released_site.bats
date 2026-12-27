#!/usr/bin/env bats
#
# Coverage for scripts/ci/check-released-site.sh, which deployed-site.yml runs after a release, and
# for the make targets of the deployed-site check (issue #417). The check itself is covered by
# check_deployed_site.bats; here a stub stands in for it and answers one exit code per call.

load './test_helper.bash'

COMMIT='614bbbbad2bbdd795c3b65b90de4329ab94720c6'
DIGEST="sha256:$(printf 'ab%.0s' $(seq 32))"

setup() {
  # `make test-chart-scripts` exports the variables of the Makefile, and these must be the defaults.
  unset SITE_URL SITE_ENV SITE_COMMIT SITE_SAMPLES PREVIOUS_SITE_URL
  setup_makefile_test_env
  RELEASE_FILE="$BATS_TEST_TMPDIR/release.yaml"
  RESULTS="$BATS_TEST_TMPDIR/results"
  printf '# Written only by release-pr.yml of bootstrap-infrastructure. Do not edit.\nschemaVersion: 1\nservice: crm\nsource-sha: "%s"\nimage:\n  digest: %s\n' \
    "$COMMIT" "$DIGEST" > "$RELEASE_FILE"

  # Records the call, then ends with the first exit code of the file and drops it; the last one stays.
  cat > "$STUB_BIN_DIR/node" <<'STUB'
#!/usr/bin/env bash
printf 'node %s\n' "$*" >> "$COMMAND_LOG"
status="$(head -n 1 "$RESULTS")"
[ "$(wc -l < "$RESULTS")" -le 1 ] || sed -i 1d "$RESULTS"
[ "$status" != slow ] || exec sleep 30
case "$status" in 0) echo 'PASS site' ;; 3) echo 'VOID two commits answered' ;; *) echo "FAIL result $status" ;; esac
exit "$status"
STUB
}

released_site() { # released_site <exit codes, one per call> [NAME=value ...]
  printf '%s\n' $1 > "$RESULTS"
  shift
  run env PATH="$STUB_BIN_DIR:$PATH" RESULTS="$RESULTS" SITE_DELAY=0 SITE_WAIT_SECONDS=30 "$@" \
    bash "$PROJECT_ROOT/scripts/ci/check-released-site.sh" "$RELEASE_FILE"
}

calls() { grep -c '^node ' "$COMMAND_LOG" || true; }

@test "the released commit is checked on the test site" {
  released_site 0
  [ "$status" -eq 0 ]
  assert_output_contains 'PASS site'
  assert_log_contains "check-deployed-site.mjs https://app.vilnacrmtest.com --env test --commit $COMMIT --samples 20"
  [ "$(calls)" -eq 1 ]
}

@test "an old version and a running canary are waited for" {
  released_site '1 3 3 0'
  [ "$status" -eq 0 ]
  [ "$(calls)" -eq 4 ]
}

@test "a release that never serves, or a canary that never ends, is an error" {
  released_site 1 SITE_WAIT_SECONDS=0
  [ "$status" -eq 1 ]
  assert_output_contains 'does not serve'
  released_site 3 SITE_WAIT_SECONDS=0
  [ "$status" -eq 1 ]
  assert_output_contains 'two versions still answered'
}

@test "a check that never ends is stopped and still gives a result" {
  released_site slow SITE_WAIT_SECONDS=0 SITE_CHECK_SECONDS=1
  [ "$status" -eq 1 ]
  assert_output_contains 'did not end in 1s'
}

@test "the longest wait and the last check fit into the time of the job" {
  local script="$PROJECT_ROOT/scripts/ci/check-released-site.sh" wait check minutes
  wait="$(sed -n 's/^wait_seconds=.*:-\([0-9]*\)}"$/\1/p' "$script")"
  check="$(sed -n 's/^check_seconds=.*:-\([0-9]*\)}"$/\1/p' "$script")"
  minutes="$(sed -n 's/^    timeout-minutes: //p' "$PROJECT_ROOT/.github/workflows/deployed-site.yml")"
  [ "$((wait + check + 240))" -le "$((minutes * 60))" ]
}

@test "wrong usage is not repeated" {
  released_site '2 0'
  [ "$status" -eq 1 ]
  assert_output_contains 'wrong arguments'
  [ "$(calls)" -eq 1 ]
}

@test "the committed placeholder asks no site and is green" {
  grep -q 'sha256:' "$PROJECT_ROOT/deploy/chart/release.yaml" && skip 'the org App has written a release'
  cp "$PROJECT_ROOT/deploy/chart/release.yaml" "$RELEASE_FILE"
  released_site 1
  [ "$status" -eq 0 ]
  assert_output_contains 'No release yet'
  [ "$(calls)" -eq 0 ]
}

@test "a missing or damaged release record is an error, not a placeholder" {
  sed -i 's/^source-sha: .*/source-sha: "614bbbb"/' "$RELEASE_FILE"
  released_site 0
  [ "$status" -eq 1 ]
  assert_output_contains 'is not one full commit SHA'
  sed -i '/^source-sha/d' "$RELEASE_FILE"
  released_site 0
  [ "$status" -eq 1 ]
  rm "$RELEASE_FILE"
  released_site 0
  [ "$status" -eq 1 ]
  assert_output_contains 'cannot read'
  [ "$(calls)" -eq 0 ]
}

@test "a wait that is no number is refused" {
  released_site 0 SITE_WAIT_SECONDS=soon
  [ "$status" -eq 1 ]
  [ "$(calls)" -eq 0 ]
}

@test "check-deployed-site asks the host of the environment, with a commit only when one is given" {
  echo 0 > "$RESULTS"
  export RESULTS
  run_make_target check-deployed-site
  [ "$status" -eq 0 ]
  assert_log_contains 'check-deployed-site.mjs https://app.vilnacrmtest.com --env test --samples 20'
  run grep -F -- '--commit' "$COMMAND_LOG"
  [ "$status" -ne 0 ]
  run grep -F -- '--previous' "$COMMAND_LOG"
  [ "$status" -ne 0 ]
  run_make_target check-deployed-site PREVIOUS_SITE_URL=https://app.vilnacrm.com
  [ "$status" -eq 0 ]
  assert_log_contains '--samples 20 --previous https://app.vilnacrm.com'
  run_make_target check-deployed-site SITE_ENV=prod SITE_COMMIT="$COMMIT"
  [ "$status" -eq 0 ]
  assert_log_contains "check-deployed-site.mjs https://app.vilnacrm.com --env prod --samples 20 --commit $COMMIT"
}

@test "check-released-site runs the waiting check" {
  printf '#!/usr/bin/env bash\nprintf "check-released-site.sh %%s %%s\\n" "$SITE_ENV" "$SITE_URL" >> "${COMMAND_LOG:?}"\n' \
    > "$MAKEFILE_SANDBOX/scripts/ci/check-released-site.sh"
  run_make_target check-released-site
  [ "$status" -eq 0 ]
  assert_log_contains 'check-released-site.sh test https://app.vilnacrmtest.com'
}
