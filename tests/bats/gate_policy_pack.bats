#!/usr/bin/env bats

load './test_helper.bash'

setup() {
  OUT="$BATS_TEST_TMPDIR/release"
  VERSION="$(node -pe "require('$PROJECT_ROOT/package.json').version")"
  TARBALL="$OUT/crm-gate-policies-$VERSION.tgz"
  LIST="$OUT/crm-gate-policies-$VERSION.sha256"
}

workflow_code() {
  grep -n '' "$PROJECT_ROOT/.github/workflows/autorelease.yml" | grep -vE '^[0-9]+:[[:space:]]*#'
}

paths_half_packed() {
  grep -q 'di-collaborator-paths' "$1"
}

names_release_token() {
  printf '%s\n' "$1" | grep -qE 'GH_TOKEN|generate_token'
}

runs_make() {
  printf '%s\n' "$1" | grep -qE '^[0-9]+: +make '
}

step_code() {
  workflow_code | awk -v name="$1" '
    $0 ~ ("^[0-9]+: +- name: " name "$") { inside = 1; print; next }
    inside && /^[0-9]+: +- name: / { exit }
    inside { print }
  '
}

@test "pack-gate-policies writes the versioned tgz and a sha256 list its files verify against (#419, Story 2.24)" {
  run make -C "$PROJECT_ROOT" pack-gate-policies GATE_POLICY_NODE=node RELEASE_DIR="$OUT"

  [ "$status" -eq 0 ]
  [ -f "$TARBALL" ]
  [ -f "$LIST" ]
  tar -tzf "$TARBALL" | grep -qx './pack-manifest.json'
  tar -tzf "$TARBALL" | grep -qx './config/module-shape.json'
  tar -tzf "$TARBALL" | grep -qx './scripts/ci/check-gate-copies.mjs'
  grep -qE '^[0-9a-f]{64}  pack-manifest\.json$' "$LIST"
  grep -qE '^[0-9a-f]{64}  config/di-collaborator-policy\.js$' "$LIST"
  run paths_half_packed "$LIST"
  [ "$status" -ne 0 ]
  mkdir "$BATS_TEST_TMPDIR/unpacked"
  tar -xzf "$TARBALL" -C "$BATS_TEST_TMPDIR/unpacked"
  (cd "$BATS_TEST_TMPDIR/unpacked" && sha256sum -c "$LIST")
  node -e "const s = require('$BATS_TEST_TMPDIR/unpacked/config/module-shape.json'); process.exit('platform' in s ? 1 : 0)"
}

@test "the packed-paths probe finds a list that carries the DI paths half (#419, Story 2.24)" {
  local packed="$BATS_TEST_TMPDIR/packed.sha256"
  local clean="$BATS_TEST_TMPDIR/clean.sha256"
  printf '%064d  config/di-collaborator-policy.js\n%064d  config/di-collaborator-paths.js\n' 0 0 > "$packed"
  printf '%064d  config/di-collaborator-policy.js\n' 0 > "$clean"

  run paths_half_packed "$packed"
  [ "$status" -eq 0 ]

  run paths_half_packed "$clean"
  [ "$status" -ne 0 ]
}

@test "pack-gate-policies fails and leaves no tgz when the packer fails (#419, Story 2.24)" {
  local packer="$BATS_TEST_TMPDIR/packer"
  local log="$BATS_TEST_TMPDIR/packer.log"
  cat > "$packer" <<EOF
#!/bin/sh
[ "\$1" = -e ] && exec node "\$@"
echo packer-ran >> "$log"
exit 1
EOF
  chmod +x "$packer"

  run make -C "$PROJECT_ROOT" pack-gate-policies GATE_POLICY_NODE="$packer" RELEASE_DIR="$OUT"

  [ "$status" -ne 0 ]
  grep -qx packer-ran "$log"
  [ ! -e "$TARBALL" ]
  [ ! -e "$LIST" ]
}

@test "autorelease packs the gate policies and attaches the tgz and its list to the release (#419, Story 2.24)" {
  local pack step
  pack="$(step_code 'Pack the gate policies')"
  step="$(step_code 'Attach the gate-policy pack')"
  [ -n "$pack" ]
  [ -n "$step" ]
  printf '%s\n' "$pack" | grep -qE '^[0-9]+: +make start-dev$'
  printf '%s\n' "$pack" | grep -qE '^[0-9]+: +make pack-gate-policies$'
  run names_release_token "$pack"
  [ "$status" -eq 1 ]
  printf '%s\n' "$step" | grep -qE "^[0-9]+: +if: \\\$\{\{ steps\.changelog\.outputs\.skipped == 'false' \}\}$"
  printf '%s\n' "$step" | grep -qF 'gh release upload "$RELEASE_TAG" "${packs[0]}" "${lists[0]}"'
  printf '%s\n' "$step" | grep -qF 'RELEASE_TAG: ${{ steps.changelog.outputs.tag }}'
  names_release_token "$step"
  run runs_make "$step"
  [ "$status" -eq 1 ]
  local create attach
  create="$(workflow_code | grep -E 'gh release create' | head -n 1 | cut -d: -f1)"
  attach="$(printf '%s\n' "$pack" | head -n 1 | cut -d: -f1)"
  [ "$attach" -gt "$create" ]
  [ "$(printf '%s\n' "$step" | head -n 1 | cut -d: -f1)" -gt "$attach" ]
}
