#!/usr/bin/env bats

load 'test_helper'

RUNNER="$PROJECT_ROOT/scripts/platform-module/overlay/scripts/run-gate-fixtures.sh"
OVERLAY_FIXTURES="$PROJECT_ROOT/scripts/platform-module/overlay/tests/fixtures/gates"

setup() {
  export GIT_CONFIG_GLOBAL=/dev/null
  export GIT_CONFIG_NOSYSTEM=1
  REPO="$BATS_TEST_TMPDIR/repo"
  git init -q -b main "$REPO"
  mkdir -p "$REPO/node_modules/.bin" "$REPO/tests/fixtures/gates"
  printf '%s\n' node_modules > "$REPO/.gitignore"
  printf '%s\n' \
    'strict: ; test ! -e bad.txt && test "$(LEVEL)" != loose' \
    'lenient: ; true' \
    'marked: ; test ! -e marker' \
    'reported: ; @test ! -e bad.txt || { echo "bad.txt is present"; false; }' \
    'unrelated: ; @echo "curl: (6) Could not resolve host" >&2; false' \
    'cached: ; test ! -e node_modules/.cache/rust-code-analysis-0.0.25/bin' \
    'POLICY = node_modules/.cache/gate-policies' \
    'isolated: ; mkdir -p $(POLICY) && touch $(POLICY)/written; false' \
    > "$REPO/Makefile"
  git -C "$REPO" add .gitignore Makefile
  git -C "$REPO" -c user.name=f -c user.email=f@example.com commit -q -m 'add the gates'
}

fixture() {
  mkdir -p "$REPO/tests/fixtures/gates/$1"
  printf 'x\n' > "$REPO/tests/fixtures/gates/$1/bad.txt.fixture"
}

@test "a gate that fails on its fixture passes the run, and the worktree is removed" {
  fixture strict
  cd "$REPO"
  run sh "$RUNNER" strict=strict

  [ "$status" -eq 0 ]
  [[ "$output" == *"gate-fixtures: strict (make strict) failed on its fixture, as it must"* ]]
  [[ "$output" == *"gate-fixtures: every gate failed on its own fixture (1 cases)"* ]]
  [ "$(git -C "$REPO" worktree list | wc -l)" -eq 1 ]
  [ ! -e "$REPO/bad.txt" ]
}

@test "a checkout with no node_modules/.bin still runs every fixture" {
  fixture strict
  rmdir "$REPO/node_modules/.bin"
  cd "$REPO"
  run sh "$RUNNER" strict=strict

  [ "$status" -eq 0 ]
  [[ "$output" == *"gate-fixtures: strict (make strict) failed on its fixture, as it must"* ]]
  [[ "$output" == *"gate-fixtures: every gate failed on its own fixture (1 cases)"* ]]
}

@test "the fixture tree reuses the checkout's rust-code-analysis download" {
  mkdir -p "$REPO/node_modules/.cache/rust-code-analysis-0.0.25" "$REPO/tests/fixtures/gates/cached"
  printf 'x\n' > "$REPO/node_modules/.cache/rust-code-analysis-0.0.25/bin"
  cd "$REPO"
  run sh "$RUNNER" cached=cached

  [ "$status" -eq 0 ]
  [[ "$output" == *"gate-fixtures: cached (make cached) failed on its fixture, as it must"* ]]
}

@test "a gate writing node_modules/.cache/gate-policies never reaches the checkout's copy" {
  mkdir -p "$REPO/node_modules/.cache/gate-policies" "$REPO/tests/fixtures/gates/isolated"
  printf 'x\n' > "$REPO/node_modules/.cache/gate-policies/kept"
  cd "$REPO"
  run sh "$RUNNER" isolated=isolated

  [ "$status" -eq 0 ]
  [[ "$output" == *"gate-fixtures: isolated (make isolated) failed on its fixture, as it must"* ]]
  [ -f "$REPO/node_modules/.cache/gate-policies/kept" ]
  [ ! -e "$REPO/node_modules/.cache/gate-policies/written" ]
}

@test "a gate that passes its must-fail fixture fails the run, naming the family" {
  fixture strict
  fixture lenient
  cd "$REPO"
  run sh "$RUNNER" strict=strict lenient=lenient

  [ "$status" -ne 0 ]
  [[ "$output" == *"gate-fixtures: lenient (make lenient) passed its must-fail fixture"* ]]
  [[ "$output" == *"gate-fixtures: these gates did not fail on their own fixture: lenient"* ]]
}

@test "a gate that fails with the line its expect file names passes the run" {
  fixture reported
  printf 'bad.txt is present\n' > "$REPO/tests/fixtures/gates/reported/expect"
  cd "$REPO"
  run sh "$RUNNER" reported=reported

  [ "$status" -eq 0 ]
  [[ "$output" == *"gate-fixtures: reported (make reported) failed on its fixture, as it must"* ]]
}

@test "a gate that fails without the line its expect file names fails the run" {
  fixture unrelated
  printf 'under breaking threshold 100,\n' > "$REPO/tests/fixtures/gates/unrelated/expect"
  cd "$REPO"
  run sh "$RUNNER" unrelated=unrelated

  [ "$status" -ne 0 ]
  [[ "$output" == *"gate-fixtures: unrelated (make unrelated) failed, but not on its fixture"* ]]
  [[ "$output" == *"curl: (6) Could not resolve host"* ]]
  [[ "$output" == *"these gates did not fail on their own fixture: unrelated"* ]]
  [[ "$output" != *"failed on its fixture, as it must"* ]]
}

@test "an expect file with a blank line fails the run before any gate runs" {
  fixture unrelated
  printf 'under breaking threshold 100,\n\n' > "$REPO/tests/fixtures/gates/unrelated/expect"
  cd "$REPO"
  run sh "$RUNNER" unrelated=unrelated

  [ "$status" -ne 0 ]
  [[ "$output" == *"gate-fixtures: unrelated: the expect file has a blank line"* ]]
  [[ "$output" != *"curl: (6) Could not resolve host"* ]]
  [[ "$output" != *"failed on its fixture, as it must"* ]]
  [ "$(git -C "$REPO" worktree list | wc -l)" -eq 1 ]
}

@test "make.args reach the gate, and setup.sh runs in the throwaway tree" {
  mkdir -p "$REPO/tests/fixtures/gates/strict" "$REPO/tests/fixtures/gates/marked"
  printf 'LEVEL=loose\n' > "$REPO/tests/fixtures/gates/strict/make.args"
  printf '#!/bin/sh\ntouch marker\n' > "$REPO/tests/fixtures/gates/marked/setup.sh"
  cd "$REPO"
  run sh "$RUNNER" strict=strict marked=marked

  [ "$status" -eq 0 ]
  [ ! -e "$REPO/marker" ]
}

@test "case folders each run, and a target file overrides the family target" {
  mkdir -p "$REPO/tests/fixtures/gates/strict/case-file" "$REPO/tests/fixtures/gates/strict/case-marker"
  printf 'x\n' > "$REPO/tests/fixtures/gates/strict/case-file/bad.txt.fixture"
  printf 'marked\n' > "$REPO/tests/fixtures/gates/strict/case-marker/target"
  printf '#!/bin/sh\ntouch marker\n' > "$REPO/tests/fixtures/gates/strict/case-marker/setup.sh"
  cd "$REPO"
  run sh "$RUNNER" strict=strict

  [ "$status" -eq 0 ]
  [[ "$output" == *"gate-fixtures: strict/case-file (make strict) failed on its fixture, as it must"* ]]
  [[ "$output" == *"gate-fixtures: strict/case-marker (make marked) failed on its fixture, as it must"* ]]
  [[ "$output" == *"(2 cases)"* ]]
}

@test "a case whose gate passes fails the run, naming the case" {
  mkdir -p "$REPO/tests/fixtures/gates/strict/case-clean"
  printf 'lenient\n' > "$REPO/tests/fixtures/gates/strict/case-clean/target"
  cd "$REPO"
  run sh "$RUNNER" strict=strict

  [ "$status" -ne 0 ]
  [[ "$output" == *"these gates did not fail on their own fixture: strict/case-clean"* ]]
}

@test "a family with no fixture directory and a malformed pair both fail" {
  cd "$REPO"
  run sh "$RUNNER" strict=strict
  [ "$status" -ne 0 ]
  [[ "$output" == *"gate-fixtures: strict has no fixture directory"* ]]

  run sh "$RUNNER" strict
  [ "$status" -ne 0 ]
  [[ "$output" == *"gate-fixtures: malformed pair: strict"* ]]

  run sh "$RUNNER"
  [ "$status" -ne 0 ]
  [[ "$output" == *"usage: run-gate-fixtures.sh <family>=<make target>..."* ]]
}

@test "the lockfile fixture fails the lockfile gate on its second tarball only" {
  run sh "$PROJECT_ROOT/scripts/ci/check-lockfile-registries.sh" "$OVERLAY_FIXTURES/lockfile/bun.lock.fixture"

  [ "$status" -eq 1 ]
  [[ "$output" == *"https://example.com/left-pad-1.3.0.tgz"* ]]
  [[ "$output" != *"ui-toolkit"* ]]
  [[ "$output" != *"without an integrity value"* ]]
}

@test "every gate family has a fixture directory with at least one file" {
  local family
  for family in $(sed -n 's/^\t\([a-z0-9-]*\)=.*/\1/p' "$PROJECT_ROOT/scripts/platform-module/overlay/make/gates.mk"); do
    [ -n "$(find "$OVERLAY_FIXTURES/$family" -type f)" ]
  done
  [ "$(sed -n 's/^\t\([a-z0-9-]*\)=.*/\1/p' "$PROJECT_ROOT/scripts/platform-module/overlay/make/gates.mk" | wc -l)" -eq 26 ]
}
