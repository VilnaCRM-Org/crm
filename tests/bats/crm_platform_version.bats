#!/usr/bin/env bats

load 'test_helper'

CHECK="$PROJECT_ROOT/scripts/crm-platform/overlay/scripts/check-platform-version.sh"

setup() {
  export GIT_CONFIG_GLOBAL=/dev/null
  export GIT_CONFIG_NOSYSTEM=1
  export GIT_AUTHOR_NAME=fixture
  export GIT_AUTHOR_EMAIL=fixture@example.com
  export GIT_COMMITTER_NAME=fixture
  export GIT_COMMITTER_EMAIL=fixture@example.com
  REPO="$BATS_TEST_TMPDIR/crm-platform"
  git init -q -b main "$REPO"
  write_manifest 1.0.0
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts"'
  write_report di 'export function useService(token: symbol): unknown;'
  write_report errors 'export class ApiError extends Error {
}

export class AuthenticationError extends ApiError {
}'
  commit "chore: release 1.0.0"
  git -C "$REPO" checkout -q -b head
}

write_manifest() {
  printf '{ "name": "@vilnacrm/crm-platform", "version": "%s" }\n' "$1" > "$REPO/package.json"
}

write_keys() {
  mkdir -p "$REPO/config"
  printf '{ %s }\n' "$1" > "$REPO/config/source-exports.json"
}

write_report() {
  mkdir -p "$REPO/api"
  printf '## API Report File for "@vilnacrm/crm-platform"\n\n```ts\n%s\n```\n' "$2" > "$REPO/api/$1.api.md"
}

commit() {
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "$1"
}

check() {
  run sh -c 'cd "$1" && sh "$2" main' _ "$REPO" "$CHECK"
}

@test "a head with no API, key or commit change passes at the same version" {
  printf '# crm-platform\n' > "$REPO/README.md"
  commit "docs: describe the package"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.0.0 → 1.0.0 meets the required none release"* ]]
}

@test "an exported symbol removed with only a minor bump fails naming the major" {
  write_report errors 'export class ApiError extends Error {
}'
  write_manifest 1.1.0
  commit "refactor: drop the authentication error"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"the API report of ./errors narrows: requires a major release, but 1.0.0 → 1.1.0 is a minor bump"* ]]
}

@test "a report that only grows needs a minor bump and fails with none" {
  write_report di 'export function useService(token: symbol): unknown;

export function useOptionalService(token: symbol): unknown;'
  commit "refactor: add an optional resolver"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"the API report of ./di widens: requires a minor release, but 1.0.0 → 1.0.0 is a none bump"* ]]
}

@test "a report that only grows passes with a minor bump" {
  write_report di 'export function useService(token: symbol): unknown;

export function useOptionalService(token: symbol): unknown;'
  write_manifest 1.1.0
  commit "feat: add an optional resolver"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.0.0 → 1.1.0 meets the required minor release"* ]]
}

@test "a renamed key with a minor bump fails naming the key and the major" {
  write_keys '"./di": "./src/hooks/use-service.ts", "./api-errors": "./src/lib/errors/index.ts"'
  git -C "$REPO" mv api/errors.api.md api/api-errors.api.md
  write_manifest 1.1.0
  commit "refactor: rename the errors key"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"exports key ./errors was removed or renamed: requires a major release, but 1.0.0 → 1.1.0 is a minor bump"* ]]
}

@test "a removed key with a minor bump fails naming the key and the major" {
  write_keys '"./di": "./src/hooks/use-service.ts"'
  git -C "$REPO" rm -q api/errors.api.md
  write_manifest 1.1.0
  commit "refactor: remove the errors key"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"exports key ./errors was removed or renamed: requires a major release, but 1.0.0 → 1.1.0 is a minor bump"* ]]
}

@test "a narrowed key with a minor bump fails naming the key and the major" {
  write_report di 'export function useService(token: string): unknown;'
  write_manifest 1.1.0
  commit "refactor: take string tokens"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"the API report of ./di narrows: requires a major release, but 1.0.0 → 1.1.0 is a minor bump"* ]]
}

@test "the renamed, removed and narrowed heads pass with a major bump" {
  write_keys '"./di": "./src/hooks/use-service.ts", "./api-errors": "./src/lib/errors/index.ts"'
  git -C "$REPO" mv api/errors.api.md api/api-errors.api.md
  write_report di 'export function useService(token: string): unknown;'
  write_manifest 2.0.0
  commit "feat!: rename the errors key and take string tokens"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.0.0 → 2.0.0 meets the required major release"* ]]
}

@test "a breaking-change commit with no API change still needs a major bump" {
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 1.0.1
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "fix: change the runtime contract" -m "BREAKING CHANGE: the session renewer is required"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"a breaking-change commit: requires a major release, but 1.0.0 → 1.0.1 is a patch bump"* ]]
}

@test "a feat commit with no API change needs a minor bump" {
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 1.0.1
  commit "feat(di): load a second container source"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"a feat commit: requires a minor release, but 1.0.0 → 1.0.1 is a patch bump"* ]]
}

@test "a version that goes down fails" {
  write_manifest 0.9.0
  commit "chore: lower the version"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"the version went down from 1.0.0 to 0.9.0"* ]]
}

@test "a head with no merge base against the base ref fails closed" {
  git -C "$REPO" checkout -q --orphan unrelated
  commit "chore: start an unrelated history"

  check

  [ "$status" -ne 0 ]
  [[ "$output" == *"no merge base between main and HEAD: fetch the full history (fetch-depth: 0) first"* ]]
}

@test "a shallow clone that lacks the merge base fails closed" {
  printf 'x\n' > "$REPO/notes.txt"
  commit "docs: add notes"
  local shallow="$BATS_TEST_TMPDIR/shallow"
  git clone -q --depth 1 --branch head "file://$REPO" "$shallow"
  git -C "$shallow" fetch -q --depth 1 origin main:main

  run sh -c 'cd "$1" && sh "$2" main' _ "$shallow" "$CHECK"

  [ "$status" -ne 0 ]
  [[ "$output" == *"no merge base between main and HEAD"* ]]
}
