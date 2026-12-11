#!/usr/bin/env bats

load 'test_helper'

CHECK="$PROJECT_ROOT/scripts/platform-module/overlay/scripts/check-platform-version.sh"

setup() {
  export GIT_CONFIG_GLOBAL=/dev/null
  export GIT_CONFIG_NOSYSTEM=1
  export GIT_AUTHOR_NAME=fixture
  export GIT_AUTHOR_EMAIL=fixture@example.com
  export GIT_COMMITTER_NAME=fixture
  export GIT_COMMITTER_EMAIL=fixture@example.com
  REPO="$BATS_TEST_TMPDIR/platform-module"
  git init -q -b main "$REPO"
  write_manifest 0.1.0
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts"'
  write_report di 'export function useService(token: symbol): unknown;'
  write_report errors 'export class ApiError extends Error {
}

export class AuthenticationError extends ApiError {
}'
  commit "chore: release 0.1.0"
  git -C "$REPO" checkout -q -b head
}

write_manifest() {
  printf '{ "name": "@vilnacrm/platform-module", "version": "%s" }\n' "$1" > "$REPO/package.json"
}

write_keys() {
  mkdir -p "$REPO/config"
  printf '{ %s }\n' "$1" > "$REPO/config/source-exports.json"
}

write_report() {
  mkdir -p "$REPO/api"
  printf '## API Report File for "@vilnacrm/platform-module"\n\n```ts\n%s\n```\n' "$2" > "$REPO/api/$1.api.md"
}

commit() {
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "$1"
}

rebase_at() {
  git -C "$REPO" checkout -q main
  write_manifest "$1"
  commit "chore: release $1"
  git -C "$REPO" checkout -q -B head
}

base_change() {
  git -C "$REPO" checkout -q main
  "$@"
  commit "chore: change the base"
  git -C "$REPO" checkout -q -B head
}

break_exports() {
  printf '{ "./di": \n' > "$REPO/config/source-exports.json"
}

array_exports() {
  printf '[ "./src/hooks/use-service.ts" ]\n' > "$REPO/config/source-exports.json"
}

check() {
  run sh -c 'cd "$1" && sh "$2" main' _ "$REPO" "$CHECK"
}

@test "a head with no API, key or commit change passes at the same version" {
  printf '# platform-module\n' > "$REPO/README.md"
  commit "docs: describe the package"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 0.1.0 meets the required none release"* ]]
}

@test "on 0.x a removed key with a patch bump fails naming the minor" {
  write_keys '"./di": "./src/hooks/use-service.ts"'
  git -C "$REPO" rm -q api/errors.api.md
  write_manifest 0.1.1
  commit "refactor: remove the errors key"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"exports key ./errors was removed or renamed: requires a minor release (breaking on 0.x), but 0.1.0 → 0.1.1 is a patch bump"* ]]
}

@test "on 0.x a removed key passes with a minor bump" {
  write_keys '"./di": "./src/hooks/use-service.ts"'
  git -C "$REPO" rm -q api/errors.api.md
  write_manifest 0.2.0
  commit "refactor: remove the errors key"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 0.2.0 meets the required minor release"* ]]
}

@test "on 0.x a renamed key with a patch bump fails naming the minor" {
  write_keys '"./di": "./src/hooks/use-service.ts", "./api-errors": "./src/lib/errors/index.ts"'
  git -C "$REPO" mv api/errors.api.md api/api-errors.api.md
  write_manifest 0.1.1
  commit "refactor: rename the errors key"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"exports key ./errors was removed or renamed: requires a minor release (breaking on 0.x), but 0.1.0 → 0.1.1 is a patch bump"* ]]
}

@test "on 0.x a narrowed report with a patch bump fails naming the minor" {
  write_report di 'export function useService(token: string): unknown;'
  write_manifest 0.1.1
  commit "refactor: take string tokens"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the API report of ./di narrows: requires a minor release (breaking on 0.x), but 0.1.0 → 0.1.1 is a patch bump"* ]]
}

@test "on 0.x a report that drops one of two identical lines with a patch bump fails" {
  base_change write_report di 'export interface Reader {
    read(): string;
}

export interface Writer {
    read(): string;
}'
  write_report di 'export interface Reader {
    read(): string;
}

export interface Writer {
}'
  write_manifest 0.1.1
  commit "refactor: empty the writer"

  check

  [ "$status" -eq 1 ]
  local reason='the API report of ./di narrows: requires a minor release (breaking on 0.x)'
  [[ "$output" == *"$reason, but 0.1.0 → 0.1.1 is a patch bump"* ]]
}

@test "a base ref with no source-exports.json fails closed instead of skipping the reports" {
  base_change git -C "$REPO" rm -q config/source-exports.json
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts"'
  write_report di 'export function useService(token: string): unknown;'
  write_manifest 0.1.1
  commit "refactor: restore the exports map and take string tokens"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"check-platform-version: cannot read config/source-exports.json at "* ]]
}

@test "a base ref whose source-exports.json is not valid JSON fails closed" {
  base_change break_exports
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts"'
  write_manifest 0.1.1
  commit "refactor: repair the exports map"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"check-platform-version: config/source-exports.json at "* ]]
  [[ "$output" == *" is not a valid JSON object"* ]]
}

@test "a head whose source-exports.json is not valid JSON fails closed" {
  break_exports
  write_manifest 0.2.0
  commit "refactor: break the exports map"

  check

  [ "$status" -eq 1 ]
  local finding='config/source-exports.json is not a valid JSON object'
  [[ "$output" == *"check-platform-version: $finding"* ]]
}

@test "a base ref whose source-exports.json is a JSON array fails closed" {
  base_change array_exports
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts"'
  write_manifest 0.2.0
  commit "refactor: restore the exports map"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"check-platform-version: config/source-exports.json at "* ]]
  [[ "$output" == *" is not a valid JSON object"* ]]
}

@test "a head whose source-exports.json is a JSON array fails closed" {
  array_exports
  write_manifest 0.2.0
  commit "refactor: turn the exports map into an array"

  check

  [ "$status" -eq 1 ]
  local finding='config/source-exports.json is not a valid JSON object'
  [[ "$output" == *"check-platform-version: $finding"* ]]
}

@test "on 0.x a removed report of a kept key with a patch bump fails naming the minor" {
  git -C "$REPO" rm -q api/di.api.md
  write_manifest 0.1.1
  commit "refactor: drop the di report"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the API report of ./di was removed: requires a minor release (breaking on 0.x), but 0.1.0 → 0.1.1 is a patch bump"* ]]
}

@test "on 0.x a narrowed report passes with a minor bump" {
  write_report di 'export function useService(token: string): unknown;'
  write_manifest 0.2.0
  commit "refactor: take string tokens"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 0.2.0 meets the required minor release"* ]]
}

@test "on 0.x an added key with no bump fails naming the patch" {
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts", "./extra": "./src/extra.ts"'
  commit "refactor: expose an extra entry point"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"exports key ./extra was added: requires a patch release (compatible on 0.x), but 0.1.0 → 0.1.0 is a none bump"* ]]
}

@test "on 0.x an added key passes with a patch bump" {
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts", "./extra": "./src/extra.ts"'
  write_manifest 0.1.1
  commit "refactor: expose an extra entry point"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 0.1.1 meets the required patch release"* ]]
}

@test "on 0.x a report that only grows with no bump fails naming the patch" {
  write_report di 'export function useService(token: symbol): unknown;

export function useOptionalService(token: symbol): unknown;'
  commit "refactor: add an optional resolver"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the API report of ./di widens: requires a patch release (compatible on 0.x), but 0.1.0 → 0.1.0 is a none bump"* ]]
}

@test "on 0.x a report that only grows passes with a patch bump" {
  write_report di 'export function useService(token: symbol): unknown;

export function useOptionalService(token: symbol): unknown;'
  write_manifest 0.1.1
  commit "refactor: add an optional resolver"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 0.1.1 meets the required patch release"* ]]
}

@test "on 0.x a feat commit with no bump fails naming the patch" {
  printf 'x\n' > "$REPO/notes.txt"
  commit "feat(di): load a second container source"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"a feat commit: requires a patch release (compatible on 0.x), but 0.1.0 → 0.1.0 is a none bump"* ]]
}

@test "on 0.x a feat commit passes with a patch bump" {
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 0.1.1
  commit "feat(di): load a second container source"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 0.1.1 meets the required patch release"* ]]
}

@test "on 0.x a fix commit with no bump fails naming the patch" {
  printf 'x\n' > "$REPO/notes.txt"
  commit "fix(di): resolve the container once"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"a fix commit: requires a patch release, but 0.1.0 → 0.1.0 is a none bump"* ]]
}

@test "on 0.x a fix commit passes with a patch bump" {
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 0.1.1
  commit "fix(di): resolve the container once"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 0.1.1 meets the required patch release"* ]]
}

@test "on 0.x a breaking-change commit with a patch bump fails naming the minor" {
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 0.1.1
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "fix: change the runtime contract" -m "BREAKING CHANGE: the session renewer is required"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"a breaking-change commit: requires a minor release (breaking on 0.x), but 0.1.0 → 0.1.1 is a patch bump"* ]]
}

@test "on 0.x a breaking-change commit passes with a minor bump" {
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 0.2.0
  commit "feat(di)!: require the session renewer"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 0.2.0 meets the required minor release"* ]]
}

@test "graduating from 0.x to 1.0.0 without the trailer fails naming it" {
  write_manifest 1.0.0
  commit "chore: release 1.0.0"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the version graduates from 0.1.0 to 1.0.0 without a trailer: add the line \"Release-As: 1.0.0\" to a commit in"* ]]
}

@test "graduating from 0.x to 1.0.0 with the Release-As trailer passes" {
  write_manifest 1.0.0
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "chore: release 1.0.0" -m "Release-As: 1.0.0"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 1.0.0 meets the required none release"* ]]
}

@test "graduating from 0.x with a trailer that names another version fails" {
  write_manifest 1.0.0
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "chore: release 1.0.0" -m "Release-As: 2.0.0"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the version graduates from 0.1.0 to 1.0.0 without a trailer: add the line \"Release-As: 1.0.0\" to a commit in"* ]]
}

@test "a Release-As trailer does not excuse a smaller bump than the findings require" {
  write_keys '"./di": "./src/hooks/use-service.ts"'
  git -C "$REPO" rm -q api/errors.api.md
  write_manifest 0.1.1
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "refactor: remove the errors key" -m "Release-As: 1.0.0"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"exports key ./errors was removed or renamed: requires a minor release (breaking on 0.x), but 0.1.0 → 0.1.1 is a patch bump"* ]]
}

@test "graduating from 0.x straight to 2.0.0 without the trailer fails naming it" {
  write_manifest 2.0.0
  commit "chore: release 2.0.0"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the version graduates from 0.1.0 to 2.0.0 without a trailer: add the line \"Release-As: 2.0.0\" to a commit in"* ]]
}

@test "graduating from 0.x straight to 2.0.0 with its trailer passes" {
  write_manifest 2.0.0
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "chore: release 2.0.0" -m "Release-As: 2.0.0"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 2.0.0 meets the required none release"* ]]
}

@test "a Release-As trailer on an earlier commit of the range counts" {
  printf 'x\n' > "$REPO/notes.txt"
  git -C "$REPO" add -A
  git -C "$REPO" commit -q -m "chore: declare the public API stable" -m "Release-As: 1.0.0"
  write_manifest 1.0.0
  commit "chore: release 1.0.0"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.1.0 → 1.0.0 meets the required none release"* ]]
}

@test "on 0.x version parts compare as numbers, so 0.9.0 to 0.10.0 is a minor bump" {
  rebase_at 0.9.0
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 0.10.0
  commit "feat(di)!: require the session renewer"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"0.9.0 → 0.10.0 meets the required minor release"* ]]
}

@test "on 1.x a removed key with a minor bump fails naming the major" {
  rebase_at 1.2.0
  write_keys '"./di": "./src/hooks/use-service.ts"'
  git -C "$REPO" rm -q api/errors.api.md
  write_manifest 1.3.0
  commit "refactor: remove the errors key"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"exports key ./errors was removed or renamed: requires a major release, but 1.2.0 → 1.3.0 is a minor bump"* ]]
}

@test "on 1.x a removed key passes with a major bump and needs no trailer" {
  rebase_at 1.2.0
  write_keys '"./di": "./src/hooks/use-service.ts"'
  git -C "$REPO" rm -q api/errors.api.md
  write_manifest 2.0.0
  commit "refactor: remove the errors key"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.2.0 → 2.0.0 meets the required major release"* ]]
}

@test "on 1.x a renamed key with a minor bump fails naming the major" {
  rebase_at 1.2.0
  write_keys '"./di": "./src/hooks/use-service.ts", "./api-errors": "./src/lib/errors/index.ts"'
  git -C "$REPO" mv api/errors.api.md api/api-errors.api.md
  write_manifest 1.3.0
  commit "refactor: rename the errors key"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"exports key ./errors was removed or renamed: requires a major release, but 1.2.0 → 1.3.0 is a minor bump"* ]]
}

@test "on 1.x a renamed key passes with a major bump" {
  rebase_at 1.2.0
  write_keys '"./di": "./src/hooks/use-service.ts", "./api-errors": "./src/lib/errors/index.ts"'
  git -C "$REPO" mv api/errors.api.md api/api-errors.api.md
  write_manifest 2.0.0
  commit "refactor: rename the errors key"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.2.0 → 2.0.0 meets the required major release"* ]]
}

@test "on 1.x a narrowed report with a minor bump fails naming the major" {
  rebase_at 1.2.0
  write_report di 'export function useService(token: string): unknown;'
  write_manifest 1.3.0
  commit "refactor: take string tokens"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the API report of ./di narrows: requires a major release, but 1.2.0 → 1.3.0 is a minor bump"* ]]
}

@test "on 1.x a narrowed report passes with a major bump" {
  rebase_at 1.2.0
  write_report di 'export function useService(token: string): unknown;'
  write_manifest 2.0.0
  commit "refactor: take string tokens"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.2.0 → 2.0.0 meets the required major release"* ]]
}

@test "on 1.x an added key with a patch bump fails naming the minor" {
  rebase_at 1.2.0
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts", "./extra": "./src/extra.ts"'
  write_manifest 1.2.1
  commit "refactor: expose an extra entry point"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"exports key ./extra was added: requires a minor release, but 1.2.0 → 1.2.1 is a patch bump"* ]]
}

@test "on 1.x an added key passes with a minor bump" {
  rebase_at 1.2.0
  write_keys '"./di": "./src/hooks/use-service.ts", "./errors": "./src/lib/errors/index.ts", "./extra": "./src/extra.ts"'
  write_manifest 1.3.0
  commit "refactor: expose an extra entry point"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.2.0 → 1.3.0 meets the required minor release"* ]]
}

@test "on 1.x a breaking-change commit with a minor bump fails naming the major" {
  rebase_at 1.2.0
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 1.3.0
  commit "feat(di)!: require the session renewer"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"a breaking-change commit: requires a major release, but 1.2.0 → 1.3.0 is a minor bump"* ]]
}

@test "on 1.x a breaking-change commit passes with a major bump and needs no trailer" {
  rebase_at 1.2.0
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 2.0.0
  commit "feat(di)!: require the session renewer"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.2.0 → 2.0.0 meets the required major release"* ]]
}

@test "on 1.x a feat commit with a patch bump fails naming the minor" {
  rebase_at 1.2.0
  printf 'x\n' > "$REPO/notes.txt"
  write_manifest 1.2.1
  commit "feat(di): load a second container source"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"a feat commit: requires a minor release, but 1.2.0 → 1.2.1 is a patch bump"* ]]
}

@test "on 1.x a fix commit passes with a patch bump and fails with none" {
  rebase_at 1.2.0
  printf 'x\n' > "$REPO/notes.txt"
  commit "fix(di): resolve the container once"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"a fix commit: requires a patch release, but 1.2.0 → 1.2.0 is a none bump"* ]]

  write_manifest 1.2.1
  commit "chore: release 1.2.1"

  check

  [ "$status" -eq 0 ]
  [[ "$output" == *"1.2.0 → 1.2.1 meets the required patch release"* ]]
}

@test "a version that goes down fails" {
  write_manifest 0.0.9
  commit "chore: lower the version"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the version went down from 0.1.0 to 0.0.9"* ]]
}

@test "a version that goes down across majors fails" {
  rebase_at 1.2.0
  write_manifest 0.9.0
  commit "chore: lower the version"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"the version went down from 1.2.0 to 0.9.0"* ]]
}

@test "a head with no merge base against the base ref fails closed" {
  git -C "$REPO" checkout -q --orphan unrelated
  commit "chore: start an unrelated history"

  check

  [ "$status" -eq 1 ]
  [[ "$output" == *"no merge base between main and HEAD: fetch the full history (fetch-depth: 0) first"* ]]
}

@test "a shallow clone that lacks the merge base fails closed" {
  printf 'x\n' > "$REPO/notes.txt"
  commit "docs: add notes"
  local shallow="$BATS_TEST_TMPDIR/shallow"
  git clone -q --depth 1 --branch head "file://$REPO" "$shallow"
  git -C "$shallow" fetch -q --depth 1 origin main:main

  run sh -c 'cd "$1" && sh "$2" main' _ "$shallow" "$CHECK"

  [ "$status" -eq 1 ]
  [[ "$output" == *"no merge base between main and HEAD"* ]]
}
