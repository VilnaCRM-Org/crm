#!/usr/bin/env bats

load 'test_helper'

CHECK="$PROJECT_ROOT/scripts/platform-module/overlay/scripts/check-release-base.sh"

setup() {
  setup_stub_dir
  create_generic_stub make
  export GIT_CONFIG_GLOBAL=/dev/null
  export GIT_CONFIG_NOSYSTEM=1
  REPO="$BATS_TEST_TMPDIR/platform-module"
  git init -q -b main "$REPO"
  git -C "$REPO" -c user.name=f -c user.email=f@example.com \
    commit -q --allow-empty -m 'chore: start the package'
}

check() {
  run sh -c 'cd "$1" && sh "$2" "$3"' _ "$REPO" "$CHECK" "$1"
}

@test "a checkout with no v* tag fails for any version but the first release" {
  check 0.2.0

  [ "$status" -eq 1 ]
  [[ "$output" == *"No earlier v* tag, but 0.2.0 is not the first release 0.1.0"* ]]
  [ ! -s "$COMMAND_LOG" ]
}

@test "a checkout with no v* tag passes the first release, 0.1.0, without a base" {
  check 0.1.0

  [ "$status" -eq 0 ]
  [[ "$output" == *"No earlier release tag: 0.1.0 is the first release."* ]]
  [ ! -s "$COMMAND_LOG" ]
}

@test "a checkout with a v* tag checks the version against that tag" {
  git -C "$REPO" tag v0.1.0
  git -C "$REPO" -c user.name=f -c user.email=f@example.com \
    commit -q --allow-empty -m 'feat: grow the package'

  check 0.1.1

  [ "$status" -eq 0 ]
  [ "$(cat "$COMMAND_LOG")" = "make check-platform-version PLATFORM_VERSION_BASE=v0.1.0" ]
}

@test "a failing version check fails the release" {
  git -C "$REPO" tag v0.1.0
  printf '#!/bin/sh\nexit 2\n' > "$STUB_BIN_DIR/make"

  check 0.1.0

  [ "$status" -ne 0 ]
}

@test "a run without a version prints its usage and runs no check" {
  run sh -c 'cd "$1" && sh "$2"' _ "$REPO" "$CHECK"

  [ "$status" -eq 1 ]
  [[ "$output" == *"usage: check-release-base.sh <version>"* ]]
  [ ! -s "$COMMAND_LOG" ]
}
