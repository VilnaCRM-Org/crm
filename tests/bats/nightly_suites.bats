#!/usr/bin/env bats

# Coverage for the two scripts of nightly-suites.yml (bootstrap-infrastructure#949): the decision whether
# the suites run (scripts/ci/nightly-needed.sh) and the tracking issue (scripts/ci/report-nightly-suites.sh).

load './test_helper.bash'

setup() {
  setup_stub_dir
  cat > "$STUB_BIN_DIR/gh" <<'EOF'
#!/usr/bin/env bash
printf 'gh %s\n' "$*" >> "${COMMAND_LOG:?}"
case "$1 $2" in
  'run list') [ -z "${FAKE_RUN_LIST_FAILS:-}" ] || exit 1; printf '%s\n' "${FAKE_LAST_RUN:-none none}" ;;
  'issue list') printf '%s' "${FAKE_OPEN_ISSUES:-}" ;;
  'api repos/o/r/commits/main') printf '%s\n' "${FAKE_MAIN_TIP:-abc}" ;;
  'issue view') printf 'an older body\n' ;;
  'issue create' | 'issue edit')
    while [ "$#" -gt 0 ]; do
      if [ "$1" = '--body-file' ]; then cat "$2" >> "$COMMAND_LOG"; fi
      shift
    done ;;
esac
EOF
  chmod +x "$STUB_BIN_DIR/gh"
}

needed() {
  run env HEAD_SHA=abc "$@" sh "$PROJECT_ROOT/scripts/ci/nightly-needed.sh"
}

report() {
  run env RUN_URL=https://example.test/run/7 HEAD_SHA=abc GH_REPO=o/r "$@" \
    sh "$PROJECT_ROOT/scripts/ci/report-nightly-suites.sh"
}

assert_log_not_closed() {
  ! grep -qF 'gh issue close' "$COMMAND_LOG"
}

ALL_GREEN='needed=success mutation=success bats=success memory-leak=success load=success'

@test "the suites do not run when main is still at the commit of the last green run" {
  needed FAKE_LAST_RUN='success abc'
  [ "$status" -eq 0 ]
  assert_output_contains 'run=false'
  assert_output_contains 'cold=false'
  assert_log_contains 'gh run list --workflow nightly-suites.yml --branch main --status completed --limit 1'
}

@test "the suites run after a change, after a red or cancelled run, and when there was no run" {
  for last in 'success old' 'failure abc' 'cancelled abc' 'none none'; do
    needed FAKE_LAST_RUN="$last"
    [ "$status" -eq 0 ]
    assert_output_contains 'run=true'
  done
}

@test "mutation testing uses its baseline after a green run and starts from scratch after any other" {
  needed FAKE_LAST_RUN='success old'
  assert_output_contains 'cold=false'

  for last in 'failure old' 'cancelled abc' 'none none'; do
    needed FAKE_LAST_RUN="$last" COLD=false
    assert_output_contains 'cold=true'
  done
}

@test "a run by hand and the weekly cold run do not depend on a change" {
  needed FAKE_LAST_RUN='success abc' FORCE=true
  assert_output_contains 'run=true'

  needed FAKE_LAST_RUN='success abc' COLD=true
  assert_output_contains 'run=false'
  assert_output_contains 'cold=true'
}

@test "an unreadable run list fails the job instead of skipping the suites" {
  needed FAKE_RUN_LIST_FAILS=1
  [ "$status" -ne 0 ]
  [[ "$output" != *'run='* ]]
}

@test "a red run opens one issue with the failed suites and a link to the run" {
  report SUITE_RESULTS='needed=success mutation=failure bats=success memory-leak=cancelled load=success'
  [ "$status" -eq 0 ]
  assert_log_contains 'gh issue create --label nightly-failure'
  assert_log_contains 'Failed: mutation memory-leak'
  assert_log_contains 'Run: https://example.test/run/7'
}

@test "the next red run updates the open issue instead of opening a second one" {
  report FAKE_OPEN_ISSUES=42 SUITE_RESULTS="${ALL_GREEN/bats=success/bats=failure}"
  [ "$status" -eq 0 ]
  assert_log_contains 'gh issue edit 42'
  assert_log_contains 'gh issue comment 42'
  ! grep -qF 'gh issue create' "$COMMAND_LOG"
}

@test "a green run closes the open issue" {
  report FAKE_OPEN_ISSUES=42 SUITE_RESULTS="$ALL_GREEN"
  [ "$status" -eq 0 ]
  assert_log_contains 'gh issue close 42'
}

@test "a repeated old run does not close the issue of a newer commit" {
  report FAKE_OPEN_ISSUES=42 RUN_ATTEMPT=2 FAKE_MAIN_TIP=newer SUITE_RESULTS="$ALL_GREEN"
  [ "$status" -eq 0 ]
  assert_log_not_closed

  report FAKE_OPEN_ISSUES=42 RUN_ATTEMPT=2 FAKE_MAIN_TIP=abc SUITE_RESULTS="$ALL_GREEN"
  assert_log_contains 'gh issue close 42'
}

@test "a night without work leaves the issue alone" {
  report FAKE_OPEN_ISSUES=42 \
    SUITE_RESULTS='needed=success mutation=skipped bats=skipped memory-leak=skipped load=skipped'
  [ "$status" -eq 0 ]
  [ ! -s "$COMMAND_LOG" ]
}

@test "a failed decision and a suite without a result are red" {
  report SUITE_RESULTS='needed=failure mutation=skipped bats=skipped memory-leak=skipped load=skipped'
  assert_log_contains 'Failed: needed'

  reset_command_log
  report SUITE_RESULTS="${ALL_GREEN/load=success/load=}"
  assert_log_contains 'Failed: load'
}
