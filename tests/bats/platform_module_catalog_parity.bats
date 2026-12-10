#!/usr/bin/env bats

load 'test_helper'

PARITY="$PROJECT_ROOT/scripts/platform-module/overlay/scripts/check-catalog-parity.mjs"
FIXTURES="$PROJECT_ROOT/scripts/platform-module/overlay/tests/fixtures/gates/i18n"

write_catalog() {
  mkdir -p "$SRC/components/sample/i18n"
  printf '%s\n' "$1" > "$SRC/components/sample/i18n/en.json"
  printf '%s\n' "$2" > "$SRC/components/sample/i18n/uk.json"
}

use_key() {
  printf "export const label = (t: (key: string) => string): string => t('%s');\n" "$1" \
    > "$SRC/components/sample/index.tsx"
}

setup() {
  SRC="$BATS_TEST_TMPDIR/src"
  mkdir -p "$SRC"
}

@test "the real platform catalogs hold en/uk parity and resolve every used key" {
  run node "$PARITY" "$PROJECT_ROOT/src/platform"

  [ "$status" -eq 0 ]
  [ "$output" = 'check-catalog-parity: every catalog holds en/uk parity' ]
}

@test "a key that one locale lacks fails, naming the catalog and the locale" {
  write_catalog '{"sample":{"title":"Title","hint":"Hint"}}' '{"sample":{"title":"Title"}}'
  use_key sample.title

  run node "$PARITY" "$SRC"

  [ "$status" -eq 1 ]
  [ "$output" = 'check-catalog-parity: components/sample/i18n: sample.hint is missing in uk' ]
}

@test "the gate fixture fails on its own missing uk key" {
  cp -R "$PROJECT_ROOT/src/platform/." "$SRC/"
  mkdir -p "$SRC/components/gate-fixture/i18n"
  cp "$FIXTURES/src/components/gate-fixture/i18n/en.json.fixture" "$SRC/components/gate-fixture/i18n/en.json"
  cp "$FIXTURES/src/components/gate-fixture/i18n/uk.json.fixture" "$SRC/components/gate-fixture/i18n/uk.json"

  run node "$PARITY" "$SRC"

  [ "$status" -eq 1 ]
  [ "$output" = 'check-catalog-parity: components/gate-fixture/i18n: gate_fixture.hint is missing in uk' ]
}

@test "a used key that no catalog holds fails, naming the file" {
  write_catalog '{"sample":{"title":"Title"}}' '{"sample":{"title":"Title"}}'
  use_key sample.subtitle

  run node "$PARITY" "$SRC"

  [ "$status" -eq 1 ]
  [ "$output" = 'check-catalog-parity: components/sample/index.tsx: sample.subtitle resolves in neither locale' ]
}

@test "a key bound to a Key constant is resolved like a t() call" {
  write_catalog '{"sample":{"title":"Title"}}' '{"sample":{"title":"Title"}}'
  printf "export const messageKey: string = 'sample.missing';\n" > "$SRC/components/sample/keys.ts"
  use_key sample.title

  run node "$PARITY" "$SRC"

  [ "$status" -eq 1 ]
  [ "$output" = 'check-catalog-parity: components/sample/keys.ts: sample.missing resolves in neither locale' ]
}

@test "an empty translation and a stray locale file fail" {
  write_catalog '{"sample":{"title":" "}}' '{"sample":{"title":"Title"}}'
  printf '{}\n' > "$SRC/components/sample/i18n/de.json"
  use_key sample.title

  run node "$PARITY" "$SRC"

  [ "$status" -eq 1 ]
  [[ "$output" == *'check-catalog-parity: components/sample/i18n/de.json: not a required locale'* ]]
  [[ "$output" == *'check-catalog-parity: sample.title: not a non-empty string'* ]]
}

@test "plural categories are compared as one family" {
  write_catalog '{"sample":{"items_one":"item","items_other":"items"}}' \
    '{"sample":{"items_one":"a","items_few":"b","items_many":"c","items_other":"d"}}'
  use_key sample.items

  run node "$PARITY" "$SRC"

  [ "$status" -eq 0 ]
}

@test "a uk plural family that lacks a CLDR form fails, naming the forms" {
  write_catalog '{"sample":{"items_one":"item","items_other":"items"}}' \
    '{"sample":{"items_one":"a","items_other":"d"}}'
  use_key sample.items

  run node "$PARITY" "$SRC"

  [ "$status" -eq 1 ]
  [ "$output" = 'check-catalog-parity: components/sample/i18n: sample.items lacks the uk plural forms few, many' ]
}

@test "a used key that names one plural form resolves" {
  write_catalog '{"sample":{"items_one":"item","items_other":"items"}}' \
    '{"sample":{"items_one":"a","items_few":"b","items_many":"c","items_other":"d"}}'
  use_key sample.items_one

  run node "$PARITY" "$SRC"

  [ "$status" -eq 0 ]
}

@test "a key declared twice in one locale fails, naming the file and the key" {
  write_catalog '{"sample":{"title":"Title","title":"Other"}}' '{"sample":{"title":"Title"}}'
  use_key sample.title

  run node "$PARITY" "$SRC"

  [ "$status" -eq 1 ]
  [ "$output" = 'check-catalog-parity: components/sample/i18n/en.json: sample.title is declared more than once' ]
}

@test "a tree with no catalog, or no used key, fails as vacuous" {
  run node "$PARITY" "$SRC"
  [ "$status" -eq 1 ]
  [ "$output" = 'check-catalog-parity: no i18n catalog found' ]

  write_catalog '{"sample":{"title":"Title"}}' '{"sample":{"title":"Title"}}'
  run node "$PARITY" "$SRC"
  [ "$status" -eq 1 ]
  [ "$output" = 'check-catalog-parity: no translation key is used; the scan is vacuous' ]
}
