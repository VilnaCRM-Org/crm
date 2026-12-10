#!/usr/bin/env bats

load 'test_helper'

POLICIES="$PROJECT_ROOT/scripts/platform-module/overlay/scripts/gate-policies.sh"
SHA='0123456789abcdef0123456789abcdef01234567'

build_pack() {
  local out=$1
  local content="$BATS_TEST_TMPDIR/pack-content"
  rm -rf "$content"
  mkdir -p "$content/config" "$out"
  printf '{"name":"crm-gate-policies"}\n' > "$content/pack-manifest.json"
  printf '{"hard":{"cyclomatic_max":10}}\n' > "$content/config/metrics-policy.json"
  (cd "$content" && find . -type f | sed 's|^\./||' | LC_ALL=C sort | xargs sha256sum) \
    > "$out/crm-gate-policies-2.0.0.sha256"
  tar -czf "$out/crm-gate-policies-2.0.0.tgz" -C "$content" .
}

pin_pack() {
  mkdir -p "$REPO/gate-policies"
  cp "$BATS_TEST_TMPDIR/built/crm-gate-policies-2.0.0.tgz" "$REPO/gate-policies/crm-gate-policies.tgz"
  cp "$BATS_TEST_TMPDIR/built/crm-gate-policies-2.0.0.sha256" "$REPO/gate-policies/crm-gate-policies.sha256"
  printf 'source=crm-sha:%s\nsha256=%s\n' "$SHA" \
    "$(sha256sum "$REPO/gate-policies/crm-gate-policies.sha256" | cut -d' ' -f1)" \
    > "$REPO/gate-policies/PIN"
}

setup() {
  REPO="$BATS_TEST_TMPDIR/platform-module"
  OUT="$BATS_TEST_TMPDIR/out"
  mkdir -p "$REPO"
  build_pack "$BATS_TEST_TMPDIR/built"
  pin_pack
}

@test "verify extracts a pack whose files and list match the pin" {
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -eq 0 ]
  [[ "$output" == *"gate-policies: crm-sha:$SHA verified into $OUT"* ]]
  [ "$(cat "$OUT/config/metrics-policy.json")" = '{"hard":{"cyclomatic_max":10}}' ]
}

@test "verify fails a sha256 list that the pin does not name" {
  printf 'deadbeef  extra\n' >> "$REPO/gate-policies/crm-gate-policies.sha256"
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [[ "$output" == *"the sha256 list does not match the pin"* ]]
}

@test "verify fails a packed file whose bytes differ from the list" {
  local content="$BATS_TEST_TMPDIR/pack-content"
  printf '{"hard":{"cyclomatic_max":15}}\n' > "$content/config/metrics-policy.json"
  tar -czf "$REPO/gate-policies/crm-gate-policies.tgz" -C "$content" .
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [[ "$output" == *"config/metrics-policy.json: FAILED"* ]]
  [[ "$output" == *"the pack does not match its sha256 list"* ]]
}

@test "verify fails a pack that carries a file its list does not name" {
  local content="$BATS_TEST_TMPDIR/pack-content"
  printf 'smuggled\n' > "$content/extra.json"
  tar -czf "$REPO/gate-policies/crm-gate-policies.tgz" -C "$content" .
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [[ "$output" == *"the pack holds a file its sha256 list does not name: extra.json"* ]]
}

@test "verify fails a pack that carries a symlink its list does not name" {
  local content="$BATS_TEST_TMPDIR/pack-content"
  ln -s pack-manifest.json "$content/link.json"
  tar -czf "$REPO/gate-policies/crm-gate-policies.tgz" -C "$content" .
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [[ "$output" == *"the pack holds a file its sha256 list does not name: link.json"* ]]
}

@test "verify refuses a non-empty directory it did not extract into and leaves it intact" {
  mkdir -p "$OUT"
  printf 'keep\n' > "$OUT/source.ts"
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [[ "$output" == *"$OUT holds files this script did not extract: name a new or empty directory"* ]]
  [ "$(cat "$OUT/source.ts")" = 'keep' ]
}

@test "verify refuses a path that is a file and leaves it intact" {
  printf 'keep\n' > "$OUT"
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [[ "$output" == *"$OUT exists and is not a directory: name a new or empty one"* ]]
  [ "$(cat "$OUT")" = 'keep' ]
}

@test "verify re-extracts into a directory it extracted into before" {
  cd "$REPO"
  run "$POLICIES" verify "$OUT"
  [ "$status" -eq 0 ]
  printf 'stale\n' > "$OUT/stale.json"

  run "$POLICIES" verify "$OUT"

  [ "$status" -eq 0 ]
  [ ! -e "$OUT/stale.json" ]
  [ "$(cat "$OUT/config/metrics-policy.json")" = '{"hard":{"cyclomatic_max":10}}' ]
}

@test "a failed verify leaves the earlier extraction in place" {
  cd "$REPO"
  run "$POLICIES" verify "$OUT"
  [ "$status" -eq 0 ]
  local content="$BATS_TEST_TMPDIR/pack-content"
  printf '{"hard":{"cyclomatic_max":15}}\n' > "$content/config/metrics-policy.json"
  tar -czf "$REPO/gate-policies/crm-gate-policies.tgz" -C "$content" .

  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [ "$(cat "$OUT/config/metrics-policy.json")" = '{"hard":{"cyclomatic_max":10}}' ]
}

@test "verify fails a pin with no source or an unknown source kind" {
  printf 'source=branch:main\nsha256=%s\n' "$(sha256sum "$REPO/gate-policies/crm-gate-policies.sha256" | cut -d' ' -f1)" \
    > "$REPO/gate-policies/PIN"
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [[ "$output" == *"the pin names no crm-sha:<40 hex> or release:<semver> source"* ]]
}

@test "verify fails when no pack is committed" {
  rm "$REPO/gate-policies/crm-gate-policies.tgz"
  cd "$REPO"
  run "$POLICIES" verify "$OUT"

  [ "$status" -ne 0 ]
  [[ "$output" == *"no pack at gate-policies/crm-gate-policies.tgz"* ]]
}

@test "update from a release downloads the asset pair, verifies it and rewrites the pin" {
  rm -rf "$REPO/gate-policies"
  mkdir -p "$BATS_TEST_TMPDIR/releases/v2.0.0"
  cp "$BATS_TEST_TMPDIR/built/"* "$BATS_TEST_TMPDIR/releases/v2.0.0/"
  cd "$REPO"
  GATE_POLICY_RELEASE_BASE="file://$BATS_TEST_TMPDIR/releases" run "$POLICIES" update release:2.0.0

  [ "$status" -eq 0 ]
  [ "$(sed -n 1p gate-policies/PIN)" = 'source=release:2.0.0' ]
  run "$POLICIES" verify "$OUT"
  [ "$status" -eq 0 ]
  [[ "$output" == *"gate-policies: release:2.0.0 verified into $OUT"* ]]
}

@test "update from a release keeps the old pin when the asset pair does not verify" {
  mkdir -p "$BATS_TEST_TMPDIR/releases/v2.0.0"
  cp "$BATS_TEST_TMPDIR/built/crm-gate-policies-2.0.0.tgz" "$BATS_TEST_TMPDIR/releases/v2.0.0/"
  printf 'deadbeef  pack-manifest.json\n' > "$BATS_TEST_TMPDIR/releases/v2.0.0/crm-gate-policies-2.0.0.sha256"
  local pin_before
  pin_before="$(cat "$REPO/gate-policies/PIN")"
  cd "$REPO"
  GATE_POLICY_RELEASE_BASE="file://$BATS_TEST_TMPDIR/releases" run "$POLICIES" update release:2.0.0

  [ "$status" -ne 0 ]
  [[ "$output" == *"the pack does not match its sha256 list"* ]]
  [ "$(cat gate-policies/PIN)" = "$pin_before" ]
}

@test "update from a crm commit packs crm at that commit and pins it" {
  local crm="$BATS_TEST_TMPDIR/crm"
  git init -q -b main "$crm"
  printf '{"version":"2.0.0"}\n' > "$crm/package.json"
  git -C "$crm" add package.json
  git -C "$crm" -c user.name=f -c user.email=f@example.com commit -q -m 'add the manifest'
  local sha
  sha="$(git -C "$crm" rev-parse HEAD)"
  setup_stub_dir
  create_generic_stub bun
  cat > "$STUB_BIN_DIR/make" <<EOF
#!/bin/sh
printf 'make %s\n' "\$*" >> "$COMMAND_LOG"
mkdir -p release
cp "$BATS_TEST_TMPDIR/built/"* release/
EOF
  chmod +x "$STUB_BIN_DIR/make"
  cd "$REPO"
  CRM_REPOSITORY="$crm" run "$POLICIES" update "crm-sha:$sha"

  [ "$status" -eq 0 ]
  [ "$(sed -n 1p gate-policies/PIN)" = "source=crm-sha:$sha" ]
  grep -q '^bun install --frozen-lockfile$' "$COMMAND_LOG"
  grep -q '^make pack-gate-policies GATE_POLICY_NODE=node$' "$COMMAND_LOG"
}

@test "update refuses a crm source that is not a full commit sha" {
  cd "$REPO"
  run "$POLICIES" update crm-sha:main

  [ "$status" -ne 0 ]
  [[ "$output" == *"the pin names no crm-sha:<40 hex> or release:<semver> source"* ]]
}

@test "the script prints its usage without a command" {
  run "$POLICIES"

  [ "$status" -ne 0 ]
  [[ "$output" == *"usage: gate-policies.sh verify <directory> | update <crm-sha:<sha>|release:<version>>"* ]]
}
