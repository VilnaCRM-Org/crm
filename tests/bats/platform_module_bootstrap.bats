#!/usr/bin/env bats

load 'test_helper'

BOOTSTRAP="$PROJECT_ROOT/scripts/platform-module/bootstrap.sh"

setup() {
  export GIT_CONFIG_GLOBAL=/dev/null
  export GIT_CONFIG_NOSYSTEM=1
  export GIT_AUTHOR_NAME=fixture
  export GIT_AUTHOR_EMAIL=fixture@example.com
  export GIT_COMMITTER_NAME=fixture
  export GIT_COMMITTER_EMAIL=fixture@example.com
  FIXTURE="$BATS_TEST_TMPDIR/crm"
  git init -q -b main "$FIXTURE"
}

commit_file() {
  mkdir -p "$(dirname "$FIXTURE/$1")"
  printf '%s\n' "${2:-content}" > "$FIXTURE/$1"
  git -C "$FIXTURE" add "$1"
  git -C "$FIXTURE" commit -q -m "add $1"
}

hide_filter_repo() {
  local real_git
  real_git="$(command -v git)"
  setup_stub_dir
  cat > "$STUB_BIN_DIR/git" <<EOF
#!/bin/sh
if [ "\$1" = filter-repo ]; then
  exit 1
fi
exec "$real_git" "\$@"
EOF
  chmod +x "$STUB_BIN_DIR/git"
}

@test "the bootstrap refuses to run without git-filter-repo and touches no repository" {
  commit_file src/platform/lib/sample.ts
  hide_filter_repo
  local head_before
  head_before="$(git -C "$FIXTURE" rev-parse HEAD)"

  run "$BOOTSTRAP" "$FIXTURE" "$BATS_TEST_TMPDIR/platform-module"

  [ "$status" -ne 0 ]
  [[ "$output" == *"git-filter-repo is not installed; run scripts/bootstrap/install-git-filter-repo.sh first"* ]]
  [ ! -e "$BATS_TEST_TMPDIR/platform-module" ]
  [ "$(git -C "$FIXTURE" rev-parse HEAD)" = "$head_before" ]
  [ -z "$(git -C "$FIXTURE" status --porcelain)" ]
}

@test "the bootstrap refuses a target that already exists" {
  commit_file src/platform/lib/sample.ts
  mkdir "$BATS_TEST_TMPDIR/platform-module"
  setup_stub_dir
  printf '#!/bin/sh\nexit 0\n' > "$STUB_BIN_DIR/git-filter-repo"
  chmod +x "$STUB_BIN_DIR/git-filter-repo"

  printf 'kept\n' > "$BATS_TEST_TMPDIR/platform-module/owned.txt"

  run "$BOOTSTRAP" "$FIXTURE" "$BATS_TEST_TMPDIR/platform-module"

  [ "$status" -eq 1 ]
  [[ "$output" == *"already exists"* ]]
  [ "$(cat "$BATS_TEST_TMPDIR/platform-module/owned.txt")" = kept ]
}

@test "the bootstrap prints its usage without arguments" {
  run "$BOOTSTRAP"

  [ "$status" -ne 0 ]
  [[ "$output" == *"usage: bootstrap.sh <crm-repository> <target-directory>"* ]]
}

@test "the history check fails a path a listed file was renamed to but the keep list does not name" {
  commit_file src/modules/user/lib/api-errors/api-error.ts
  git -C "$FIXTURE" mv src/modules/user/lib/api-errors/api-error.ts src/modules/user/lib/api-errors/moved.ts
  git -C "$FIXTURE" commit -q -m "rename inside the module"
  git -C "$FIXTURE" rm -q src/modules/user/lib/api-errors/moved.ts
  git -C "$FIXTURE" commit -q -m "drop the rename"
  commit_file src/platform/lib/api-errors/api-error.ts
  commit_file src/lib/notifications/use-notification-outlet-store.ts
  commit_file tests/unit/platform/lib/api-errors/api-error.test.ts

  run "$BOOTSTRAP" --verify-history "$FIXTURE"

  [ "$status" -ne 0 ]
  [[ "$output" == *"not in keep.list: src/modules/user/lib/api-errors/moved.ts"* ]]
}

@test "the history check accepts a history made only of travelling paths" {
  commit_file src/modules/user/lib/api-errors/api-error.ts
  mkdir -p "$FIXTURE/src/platform/errors" "$FIXTURE/src/platform/lib/api-errors"
  git -C "$FIXTURE" mv src/modules/user/lib/api-errors/api-error.ts src/platform/errors/api-error.ts
  git -C "$FIXTURE" commit -q -m "invert the error classes into the platform"
  git -C "$FIXTURE" mv src/platform/errors/api-error.ts src/platform/lib/api-errors/api-error.ts
  git -C "$FIXTURE" commit -q -m "reshape the platform"
  commit_file src/lib/notifications/use-notification-outlet-store.ts
  commit_file tests/unit/platform/lib/api-errors/api-error.test.ts

  run "$BOOTSTRAP" --verify-history "$FIXTURE"

  [ "$status" -eq 0 ]
  [ -z "$output" ]
}

@test "the history check fails a seeded notifications feature path" {
  commit_file src/platform/lib/sample.ts
  commit_file src/modules/user/features/notifications/x.ts

  run "$BOOTSTRAP" --verify-history "$FIXTURE"

  [ "$status" -ne 0 ]
  [[ "$output" == *"notifications path: src/modules/user/features/notifications/x.ts"* ]]
}

@test "the history check fails a seeded notifications module path" {
  commit_file src/platform/lib/sample.ts
  commit_file src/modules/notifications/x.ts

  run "$BOOTSTRAP" --verify-history "$FIXTURE"

  [ "$status" -ne 0 ]
  [[ "$output" == *"notifications path: src/modules/notifications/x.ts"* ]]
}

@test "the history check fails an unlisted user-module path" {
  commit_file src/platform/lib/sample.ts
  commit_file src/modules/user/features/auth/x.ts

  run "$BOOTSTRAP" --verify-history "$FIXTURE"

  [ "$status" -ne 0 ]
  [[ "$output" == *"not in keep.list: src/modules/user/features/auth/x.ts"* ]]
  [[ "$output" == *"holds a path that must not travel"* ]]
}

@test "the history check fails the old path of a file Story 1.2 moved into the notifications module" {
  commit_file src/platform/lib/sample.ts
  commit_file src/hooks/use-notification-focus.ts

  run "$BOOTSTRAP" --verify-history "$FIXTURE"

  [ "$status" -ne 0 ]
  [[ "$output" == *"moved into the notifications module: src/hooks/use-notification-focus.ts"* ]]
}

INSTALLER="$PROJECT_ROOT/scripts/bootstrap/install-git-filter-repo.sh"

commit_patched_configs() {
  mkdir -p "$FIXTURE/.storybook"
  cp "$PROJECT_ROOT/eslint.config.mjs" "$FIXTURE/eslint.config.mjs"
  cp "$PROJECT_ROOT/.storybook/main.ts" "$FIXTURE/.storybook/main.ts"
  git -C "$FIXTURE" add eslint.config.mjs .storybook/main.ts
  git -C "$FIXTURE" commit -q -m "add the lint and storybook configs"
}

stage_bootstrap() {
  STAGE="$BATS_TEST_TMPDIR/stage"
  mkdir -p "$STAGE"
  local source="$PROJECT_ROOT/scripts/platform-module"
  cp "$BOOTSTRAP" "$source/notifications-moves.list" "$STAGE/"
  cp -R "$source/overlay" "$source/patches" "$STAGE/"
  cp "$1" "$STAGE/keep.list"
  cp "$2" "$STAGE/docs-tooling.list"
}

checksum_free_path() {
  TOOLS="$BATS_TEST_TMPDIR/tools"
  mkdir -p "$TOOLS"
  for tool in mktemp cp rm; do
    ln -s "$(command -v "$tool")" "$TOOLS/$tool"
  done
}

install_filter_repo() {
  GIT_FILTER_REPO_PREFIX="$BATS_TEST_TMPDIR/filter-repo" "$INSTALLER" >/dev/null
  export PATH="$BATS_TEST_TMPDIR/filter-repo/bin:$PATH"
}

@test "the installer refuses an archive whose digest does not match and installs nothing" {
  printf 'not the release\n' > "$BATS_TEST_TMPDIR/forged.tar.xz"

  GIT_FILTER_REPO_ARCHIVE="$BATS_TEST_TMPDIR/forged.tar.xz" \
    GIT_FILTER_REPO_PREFIX="$BATS_TEST_TMPDIR/prefix" run "$INSTALLER"

  [ "$status" -ne 0 ]
  [[ "$output" == *"git-filter-repo-2.47.0.tar.xz does not match the pinned sha256 4662cbe5918196a9f1b5b3e1211a32e61cff1812419c21df4f47c5439f09e902"* ]]
  [ ! -e "$BATS_TEST_TMPDIR/prefix" ]
}

@test "the installer refuses a local archive that does not exist" {
  GIT_FILTER_REPO_ARCHIVE="$BATS_TEST_TMPDIR/missing.tar.xz" \
    GIT_FILTER_REPO_PREFIX="$BATS_TEST_TMPDIR/prefix" run "$INSTALLER"

  [ "$status" -ne 0 ]
  [[ "$output" == *"no archive at $BATS_TEST_TMPDIR/missing.tar.xz"* ]]
  [ ! -e "$BATS_TEST_TMPDIR/prefix" ]
}

@test "the installer names GIT_FILTER_REPO_ARCHIVE when the download fails" {
  setup_stub_dir
  printf '#!/bin/sh\nexit 6\n' > "$STUB_BIN_DIR/curl"
  chmod +x "$STUB_BIN_DIR/curl"

  GIT_FILTER_REPO_ARCHIVE='' GIT_FILTER_REPO_PREFIX="$BATS_TEST_TMPDIR/prefix" run "$INSTALLER"

  [ "$status" -ne 0 ]
  local url='https://github.com/newren/git-filter-repo/releases/download/v2.47.0'
  [[ "$output" == *"could not download $url/git-filter-repo-2.47.0.tar.xz;"* ]]
  [[ "$output" == *"; set GIT_FILTER_REPO_ARCHIVE to a downloaded copy of it"* ]]
  [ ! -e "$BATS_TEST_TMPDIR/prefix" ]
}

@test "the installer verifies the archive with shasum where sha256sum is not installed" {
  checksum_free_path
  cat > "$TOOLS/shasum" <<STUB
#!/bin/sh
printf 'shasum %s\n' "\$*" >> "$BATS_TEST_TMPDIR/shasum.log"
[ "\$1" = -a ] && [ "\$2" = 256 ] && shift 2
exec "$(command -v sha256sum)" "\$@"
STUB
  chmod +x "$TOOLS/shasum"
  printf 'not the release\n' > "$BATS_TEST_TMPDIR/forged.tar.xz"

  GIT_FILTER_REPO_ARCHIVE="$BATS_TEST_TMPDIR/forged.tar.xz" \
    GIT_FILTER_REPO_PREFIX="$BATS_TEST_TMPDIR/prefix" run env PATH="$TOOLS" "$INSTALLER"

  [ "$status" -ne 0 ]
  [[ "$output" == *"git-filter-repo-2.47.0.tar.xz does not match the pinned sha256"* ]]
  grep -qx 'shasum -a 256 -c -' "$BATS_TEST_TMPDIR/shasum.log"
  [ ! -e "$BATS_TEST_TMPDIR/prefix" ]
}

@test "the installer refuses to run without sha256sum or shasum" {
  checksum_free_path
  printf 'not the release\n' > "$BATS_TEST_TMPDIR/forged.tar.xz"

  GIT_FILTER_REPO_ARCHIVE="$BATS_TEST_TMPDIR/forged.tar.xz" \
    GIT_FILTER_REPO_PREFIX="$BATS_TEST_TMPDIR/prefix" run env PATH="$TOOLS" "$INSTALLER"

  [ "$status" -ne 0 ]
  [[ "$output" == *"neither sha256sum nor shasum is installed, so git-filter-repo-2.47.0.tar.xz"* ]]
  [[ "$output" == *"git-filter-repo-2.47.0.tar.xz cannot be verified"* ]]
  [ ! -e "$BATS_TEST_TMPDIR/prefix" ]
}

@test "the history check ignores a keep list named in the environment" {
  commit_file src/platform/lib/sample.ts
  commit_file src/modules/user/features/auth/x.ts
  printf 'src/\n' > "$BATS_TEST_TMPDIR/permissive.list"

  PLATFORM_MODULE_KEEP_LIST="$BATS_TEST_TMPDIR/permissive.list" \
    run "$BOOTSTRAP" --verify-history "$FIXTURE"

  [ "$status" -ne 0 ]
  [[ "$output" == *"not in keep.list: src/modules/user/features/auth/x.ts"* ]]
}

@test "the bootstrap extracts the platform under src with its pre-move history and the overlay" {
  install_filter_repo
  commit_file src/modules/user/lib/api-errors/api-error.ts 'export class ApiError {}'
  commit_file src/app.tsx 'export const app = 1;'
  mkdir -p "$FIXTURE/src/platform/errors" "$FIXTURE/src/platform/lib/api-errors"
  git -C "$FIXTURE" mv src/modules/user/lib/api-errors/api-error.ts src/platform/errors/api-error.ts
  git -C "$FIXTURE" commit -q -m "invert the error classes into the platform"
  git -C "$FIXTURE" mv src/platform/errors/api-error.ts src/platform/lib/api-errors/api-error.ts
  git -C "$FIXTURE" commit -q -m "reshape the platform"
  commit_file src/platform/package.json '{}'
  commit_patched_configs
  printf '%s\n' src/platform/ eslint.config.mjs .storybook/main.ts \
    src/modules/user/lib/api-errors/api-error.ts > "$BATS_TEST_TMPDIR/keep.list"
  : > "$BATS_TEST_TMPDIR/docs.list"
  local target="$BATS_TEST_TMPDIR/platform-module"

  stage_bootstrap "$BATS_TEST_TMPDIR/keep.list" "$BATS_TEST_TMPDIR/docs.list"
  run "$STAGE/bootstrap.sh" "$FIXTURE" "$target"

  [ "$status" -eq 0 ]
  [[ "$output" == *"platform-module bootstrap: $target is ready"* ]]
  [ -f "$target/src/lib/api-errors/api-error.ts" ]
  [ ! -e "$target/src/platform" ]
  [ ! -e "$target/src/package.json" ]
  [ ! -e "$target/src/app.tsx" ]
  [ -z "$(git -C "$target" log --all --format= --name-only -- src/app.tsx)" ]
  grep -q '"name": "@vilnacrm/platform-module"' "$target/package.json"
  grep -q "file: 'src/components/ui-breakpoints/index.ts'" "$target/eslint.config.mjs"
  grep -q 'new SourceExportAliasReader' "$target/.storybook/main.ts"
  run git -C "$target" log --follow --format=%s -- src/lib/api-errors/api-error.ts
  [[ "$output" == *"add src/modules/user/lib/api-errors/api-error.ts"* ]]
  [[ "$output" == *"invert the error classes into the platform"* ]]
  [ -z "$(git -C "$target" status --porcelain)" ]
}

@test "the bootstrap copies the docs tooling unchanged, without its history" {
  install_filter_repo
  commit_file src/platform/package.json '{}'
  commit_file src/platform/lib/sample.ts 'export const sample = 1;'
  commit_file scripts/docs/lint-docs.ts 'export const first = 1;'
  commit_file scripts/docs/lint-docs.ts 'export const second = 2;'
  commit_file scripts/ci/violation-table.ts 'export const table = 1;'
  commit_patched_configs
  printf '%s\n' src/platform/ eslint.config.mjs .storybook/main.ts > "$BATS_TEST_TMPDIR/keep.list"
  printf '%s\n' scripts/docs/lint-docs.ts scripts/ci/violation-table.ts > "$BATS_TEST_TMPDIR/docs.list"
  local target="$BATS_TEST_TMPDIR/platform-module"

  stage_bootstrap "$BATS_TEST_TMPDIR/keep.list" "$BATS_TEST_TMPDIR/docs.list"
  run "$STAGE/bootstrap.sh" "$FIXTURE" "$target"

  [ "$status" -eq 0 ]
  [ "$(cat "$target/scripts/docs/lint-docs.ts")" = 'export const second = 2;' ]
  [ "$(cat "$target/scripts/ci/violation-table.ts")" = 'export const table = 1;' ]
  [ "$(git -C "$target" log --format=%s -- scripts/docs/lint-docs.ts)" = 'chore(#419): apply the platform-module overlay' ]
  [ -z "$(git -C "$target" status --porcelain)" ]
}

@test "the bootstrap fails when a docs tooling file is missing from the source tree" {
  install_filter_repo
  commit_file src/platform/package.json '{}'
  commit_patched_configs
  printf '%s\n' src/platform/ eslint.config.mjs .storybook/main.ts > "$BATS_TEST_TMPDIR/keep.list"
  printf '%s\n' scripts/docs/absent.ts > "$BATS_TEST_TMPDIR/docs.list"
  local target="$BATS_TEST_TMPDIR/platform-module"

  stage_bootstrap "$BATS_TEST_TMPDIR/keep.list" "$BATS_TEST_TMPDIR/docs.list"
  run "$STAGE/bootstrap.sh" "$FIXTURE" "$target"

  [ "$status" -eq 1 ]
  [[ "$output" == *"docs tooling file scripts/docs/absent.ts is not in the source tree"* ]]
  [ ! -e "$target" ]
}

stub_blocking_filter_repo() {
  setup_stub_dir
  cat > "$STUB_BIN_DIR/git-filter-repo" <<STUB
#!/bin/sh
[ "\$1" != --version ] || exit 0
: > "$BATS_TEST_TMPDIR/filtering"
for _ in \$(seq 200); do
  [ ! -e "$BATS_TEST_TMPDIR/release" ] || exit 0
  sleep 0.05
done
exit 1
STUB
  chmod +x "$STUB_BIN_DIR/git-filter-repo"
}

wait_for_file() {
  for _ in $(seq 200); do
    [ ! -e "$1" ] || return 0
    sleep 0.05
  done
  return 1
}

@test "a bootstrap terminated mid-filter removes the clone it made" {
  commit_file src/platform/lib/sample.ts
  printf '%s\n' src/platform/ > "$BATS_TEST_TMPDIR/keep.list"
  : > "$BATS_TEST_TMPDIR/docs.list"
  stub_blocking_filter_repo
  local target="$BATS_TEST_TMPDIR/platform-module"
  stage_bootstrap "$BATS_TEST_TMPDIR/keep.list" "$BATS_TEST_TMPDIR/docs.list"

  "$STAGE/bootstrap.sh" "$FIXTURE" "$target" > "$BATS_TEST_TMPDIR/run.log" 2>&1 3>&- &
  local pid=$!
  wait_for_file "$BATS_TEST_TMPDIR/filtering"
  [ -d "$target/.git" ]
  kill -TERM "$pid"
  : > "$BATS_TEST_TMPDIR/release"
  local rc=0
  wait "$pid" || rc=$?

  [ "$rc" -eq 143 ]
  [ ! -e "$target" ]
}

@test "a failed history check removes the clone it made, so a rerun starts clean" {
  install_filter_repo
  commit_file src/platform/package.json '{}'
  commit_file src/modules/notifications/x.ts
  commit_patched_configs
  printf '%s\n' src/platform/ src/modules/notifications/ eslint.config.mjs .storybook/main.ts \
    > "$BATS_TEST_TMPDIR/keep.list"
  : > "$BATS_TEST_TMPDIR/docs.list"
  local target="$BATS_TEST_TMPDIR/platform-module"

  stage_bootstrap "$BATS_TEST_TMPDIR/keep.list" "$BATS_TEST_TMPDIR/docs.list"
  run "$STAGE/bootstrap.sh" "$FIXTURE" "$target"

  [ "$status" -eq 1 ]
  [[ "$output" == *"notifications path: src/modules/notifications/x.ts"* ]]
  [ ! -e "$target" ]

  git -C "$FIXTURE" rm -q src/modules/notifications/x.ts
  git -C "$FIXTURE" commit -q -m "drop the notifications file"
  printf '%s\n' src/platform/ eslint.config.mjs .storybook/main.ts > "$STAGE/keep.list"
  run "$STAGE/bootstrap.sh" "$FIXTURE" "$target"

  [ "$status" -eq 0 ]
  [[ "$output" == *"platform-module bootstrap: $target is ready"* ]]
}

@test "the bootstrap removes the clone it made when the overlay step fails" {
  install_filter_repo
  commit_file src/platform/lib/sample.ts 'export const sample = 1;'
  commit_patched_configs
  printf '%s\n' src/platform/ eslint.config.mjs .storybook/main.ts > "$BATS_TEST_TMPDIR/keep.list"
  : > "$BATS_TEST_TMPDIR/docs.list"
  local target="$BATS_TEST_TMPDIR/platform-module"

  stage_bootstrap "$BATS_TEST_TMPDIR/keep.list" "$BATS_TEST_TMPDIR/docs.list"
  run "$STAGE/bootstrap.sh" "$FIXTURE" "$target"

  [ "$status" -eq 128 ]
  [[ "$output" == *"pathspec 'src/package.json' did not match any files"* ]]
  [ ! -e "$target" ]
}

write_patch_root() {
  ROOT="$BATS_TEST_TMPDIR/root"
  mkdir -p "$ROOT/scripts/platform-module/overlay" "$ROOT/scripts/platform-module/patches"
  printf 'overlay\n' > "$ROOT/scripts/platform-module/overlay/README.md"
  printf 'first\nsecond\n' > "$ROOT/config.txt"
  printf '%s\n' '--- a/config.txt' '+++ b/config.txt' '@@ -1,2 +1,2 @@' ' first' '-second' '+changed' \
    > "$ROOT/scripts/platform-module/patches/config.patch"
}

@test "the overlay materializes with every patch applied to the crm file it names" {
  write_patch_root

  run "$BOOTSTRAP" --materialize-overlay "$ROOT" "$BATS_TEST_TMPDIR/out"

  [ "$status" -eq 0 ]
  [ "$(cat "$BATS_TEST_TMPDIR/out/README.md")" = overlay ]
  [ "$(cat "$BATS_TEST_TMPDIR/out/config.txt")" = "$(printf 'first\nchanged')" ]
  [ "$(cat "$ROOT/config.txt")" = "$(printf 'first\nsecond')" ]
}

@test "the overlay fails to materialize when the crm file a patch names has drifted" {
  write_patch_root
  printf 'first\nrewritten\n' > "$ROOT/config.txt"

  run "$BOOTSTRAP" --materialize-overlay "$ROOT" "$BATS_TEST_TMPDIR/out"

  [ "$status" -ne 0 ]
  [[ "$output" == *"config.patch does not apply to config.txt"* ]]
}

@test "the overlay fails to materialize when a patch names a crm file that does not exist" {
  write_patch_root
  rm "$ROOT/config.txt"

  run "$BOOTSTRAP" --materialize-overlay "$ROOT" "$BATS_TEST_TMPDIR/out"

  [ "$status" -ne 0 ]
  [[ "$output" == *"config.patch names no base file"* ]]
}
