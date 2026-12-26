#!/usr/bin/env bats
#
# Coverage for scripts/ci/check-prod-site.sh, which uptime-check.yml runs on a schedule (issue #417).
# The check itself is covered by check_deployed_site.bats and the issue helper by release_train.bats;
# here stubs stand in for the check and for gh.

load './test_helper.bash'

setup() {
  # `make test-chart-scripts` exports the variables of the Makefile, and these must be the defaults.
  unset SITE_URL SITE_ENV SITE_COMMIT SITE_SAMPLES
  setup_stub_dir
  export RESULTS="$BATS_TEST_TMPDIR/results" ISSUE_BODY="$BATS_TEST_TMPDIR/body.md"
  export OPEN_ISSUE='' OPEN_BODY='' GH_FAILS=''

  # Records the call, then ends with the first exit code of the file and drops it; the last one stays.
  cat > "$STUB_BIN_DIR/node" <<'STUB'
#!/usr/bin/env bash
printf 'node %s\n' "$*" >> "$COMMAND_LOG"
[ -z "${GH_TOKEN:-}" ] || echo 'node got the token' >> "$COMMAND_LOG"
status="$(head -n 1 "$RESULTS")"
[ "$(wc -l < "$RESULTS")" -le 1 ] || sed -i 1d "$RESULTS"
case "$status" in
  slow) exec sleep 30 ;;
  crash) echo 'Error: Cannot find module'; exit 1 ;;
  many)
    for n in $(seq 1 5000); do echo "FAIL /static/$n: <!-- uptime: 1 --> got 503"; done
    exit 1
    ;;
  0) echo 'PASS site' ;;
  3) echo 'VOID two commits answered' ;;
  *) printf 'ok   /health\nFAIL /sign-in: got 503 @someone %s\nFAIL /boards: got 503\n' "$RANDOM" ;;
esac
exit "$status"
STUB
  cat > "$STUB_BIN_DIR/gh" <<'STUB'
#!/usr/bin/env bash
printf 'gh %s\n' "$*" >> "$COMMAND_LOG"
[ -z "$GH_FAILS" ] || [[ "$*" != "$GH_FAILS"* ]] || exit 1
case "$1 $2" in
  'issue list') [ -z "$OPEN_ISSUE" ] || echo "$OPEN_ISSUE" ;;
  'issue view') printf '%s\n' "$OPEN_BODY" ;;
  'issue create' | 'issue edit')
    while [ "$1" != --body-file ]; do shift; done
    cp "$2" "$ISSUE_BODY"
    ;;
esac
STUB
  chmod +x "$STUB_BIN_DIR/node" "$STUB_BIN_DIR/gh"
}

prod_site() { # prod_site <exit codes, one per call> [NAME=value ...]
  printf '%s\n' $1 > "$RESULTS"
  shift
  : > "$COMMAND_LOG"
  run env GH_REPO=o/r GH_TOKEN=stub RUN_URL=https://example.test/run SITE_DELAY=0 "$@" \
    bash "$PROJECT_ROOT/scripts/ci/check-prod-site.sh"
}

calls() { grep -c "^$1" "$COMMAND_LOG" || true; }

@test "a healthy site is asked once and writes nothing" {
  prod_site 0
  [ "$status" -eq 0 ]
  assert_log_contains 'check-deployed-site.mjs https://app.vilnacrm.com --env prod --samples 3'
  [ "$(calls 'node ')" -eq 1 ]
  [ "$(calls 'node got the token')" -eq 0 ]
  [ "$(calls 'gh ')" -eq 1 ]
  assert_log_contains 'gh issue list --label uptime-alert --state open'
}

@test "a single failure is no outage" {
  prod_site '1 1 1 0'
  [ "$status" -eq 0 ]
  [ "$(calls node)" -eq 4 ]
  [ "$(calls 'gh issue create')" -eq 0 ]
}

@test "a lasting failure opens an issue that names what failed, and the run is red" {
  prod_site 1
  [ "$status" -eq 1 ]
  [ "$(calls node)" -eq 4 ]
  assert_log_contains 'gh issue create --label uptime-alert --title Uptime: the production site fails its check'
  # Indented text is code: no mention and no Markdown of the site is read.
  grep -qE '^    FAIL /sign-in: got 503 @someone' "$ISSUE_BODY"
  grep -qx '    FAIL /boards: got 503' "$ISSUE_BODY"
  run grep -q '/health' "$ISSUE_BODY"
  [ "$status" -eq 1 ]
  grep -qx 'Run: https://example.test/run' "$ISSUE_BODY"
  grep -qF 'https://github.com/o/r/blob/main/docs/runbooks/uptime-alert.md' "$ISSUE_BODY"
}

@test "the same failure stays quiet, and another one updates the issue" {
  prod_site 1
  export OPEN_ISSUE=7 OPEN_BODY
  OPEN_BODY="$(cat "$ISSUE_BODY")"
  prod_site 1
  [ "$status" -eq 1 ]
  [ "$(calls 'gh issue \(create\|edit\|comment\)')" -eq 0 ]
  prod_site slow SITE_ATTEMPTS=1 SITE_CHECK_SECONDS=1
  [ "$status" -eq 1 ]
  assert_log_contains 'gh issue edit 7'
  assert_log_contains 'gh issue comment 7'
  grep -q 'did not end in 1s' "$ISSUE_BODY"
}

@test "a check that breaks is not called a timeout" {
  prod_site crash
  [ "$status" -eq 1 ]
  grep -q 'the check itself broke (exit code 1)' "$ISSUE_BODY"
}

@test "a long list of failures is cut and cannot write the marker" {
  prod_site many
  [ "$status" -eq 1 ]
  [ "$(grep -c '^    FAIL /static/' "$ISSUE_BODY")" -eq 20 ]
  [ "$(grep -c '<!--' "$ISSUE_BODY")" -eq 1 ]
  grep -qE '^<!-- uptime: [0-9]+ -->$' "$ISSUE_BODY"
}

@test "the next pass closes the issue" {
  export OPEN_ISSUE=7
  prod_site 0
  [ "$status" -eq 0 ]
  assert_log_contains 'gh issue close 7 --comment https://app.vilnacrm.com passes its check again: https://example.test/run.'
}

@test "the next pass closes every open issue" {
  OPEN_ISSUE=$'7\n9' prod_site 0
  [ "$status" -eq 0 ]
  assert_log_contains 'gh issue close 7 '
  assert_log_contains 'gh issue close 9 '
}

@test "a canary gives no result and leaves the issue alone" {
  export OPEN_ISSUE=7
  prod_site '1 3'
  [ "$status" -eq 0 ]
  assert_output_contains 'no result'
  [ "$(calls 'gh ')" -eq 0 ]
  # A void result ends the run at once.
  prod_site '3 1'
  [ "$status" -eq 0 ]
  [ "$(calls 'node ')" -eq 1 ]
}

@test "wrong usage is an error of the check and files nothing" {
  prod_site 2
  [ "$status" -eq 1 ]
  assert_output_contains 'wrong arguments'
  [ "$(calls 'gh ')" -eq 0 ]
  prod_site 0 SITE_ATTEMPTS=none
  [ "$status" -eq 1 ]
  [ "$(calls node)" -eq 0 ]
}

@test "an issue that cannot be read or written makes the run red" {
  export GH_FAILS='issue list'
  prod_site 0
  [ "$status" -eq 1 ]
  assert_output_contains 'could not list'
  export GH_FAILS='issue close'
  OPEN_ISSUE=7 prod_site 0
  [ "$status" -eq 1 ]
  assert_output_contains 'could not close'
  export GH_FAILS='issue create'
  prod_site 1
  [ "$status" -eq 1 ]
  assert_output_contains 'could not record'
}
