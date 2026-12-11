#!/usr/bin/env bats

setup() {
  REPO_ROOT="$(cd "$BATS_TEST_DIRNAME/../.." && pwd)"
  SANDBOX="$(mktemp -d)"
  STUBS="$SANDBOX/.stubs"
  mkdir -p "$SANDBOX/scripts/ci" "$SANDBOX/.github" "$SANDBOX/src/platform" "$STUBS"
  cp "$REPO_ROOT/scripts/ci/verify-scaffold.sh" "$SANDBOX/scripts/ci/verify-scaffold.sh"
  printf 'lint-deps:\n\t@true\n' >"$SANDBOX/Makefile"
  printf '* @owner\n' >"$SANDBOX/.github/CODEOWNERS"
  printf '{ "exports": {} }\n' >"$SANDBOX/src/platform/package.json"
  printf '{ "compilerOptions": { "paths": {} } }\n' >"$SANDBOX/tsconfig.paths.json"
  printf '# Platform\n' >"$SANDBOX/src/platform/README.md"

  cat >"$STUBS/make" <<'EOF'
#!/usr/bin/env sh
if [ "$1" = "new-module" ] && [ -n "${CORRUPT_FILE:-}" ]; then
  printf 'applied line\n' >>"$CORRUPT_FILE"
fi
exit 0
EOF

  cat >"$STUBS/docker" <<'EOF'
#!/usr/bin/env sh
while [ "$#" -gt 0 ] && [ "$1" != "dev" ]; do shift; done
[ "$#" -gt 0 ] && shift
[ "${1:-}" = "sh" ] || exit 0
case "${FAKE_RESTORE:-run}" in
  skip) exit 0 ;;
  corrupt)
    case "$3" in
      *'cat >'*) cat >/dev/null; printf 'wrong bytes\n' >"$5"; exit 0 ;;
    esac
    ;;
esac
exec "$@"
EOF
  chmod +x "$STUBS/make" "$STUBS/docker"
}

teardown() {
  rm -rf "$SANDBOX"
}

run_verify() {
  run env PATH="$STUBS:$PATH" SCAFFOLD_VERIFY_TARGETS=lint-deps "$@" \
    sh -c 'cd "$1" && sh scripts/ci/verify-scaffold.sh' _ "$SANDBOX"
}

@test "verify-scaffold passes when every applied file is restored byte for byte (#419, Story 2.23)" {
  run_verify CORRUPT_FILE="$SANDBOX/src/platform/package.json"

  [ "$status" -eq 0 ]
  [[ "$output" == *"cleared lint-deps"* ]]
  [ "$(cat "$SANDBOX/src/platform/package.json")" = '{ "exports": {} }' ]
}

@test "verify-scaffold fails when a restore is skipped, naming the file (#419, Story 2.23)" {
  for file in src/platform/package.json tsconfig.paths.json src/platform/README.md; do
    cp "$SANDBOX/$file" "$SANDBOX/$file.orig"
    run_verify FAKE_RESTORE=skip CORRUPT_FILE="$SANDBOX/$file"

    [ "$status" -eq 1 ]
    [[ "$output" == *"verify-scaffold: $file was not restored"* ]]
    mv "$SANDBOX/$file.orig" "$SANDBOX/$file"
  done
}

@test "verify-scaffold fails when a restore writes other bytes (#419, Story 2.23)" {
  run_verify FAKE_RESTORE=corrupt

  [ "$status" -eq 1 ]
  [[ "$output" == *"verify-scaffold: src/platform/package.json was not restored"* ]]
  [[ "$output" == *"verify-scaffold: tsconfig.paths.json was not restored"* ]]
}
