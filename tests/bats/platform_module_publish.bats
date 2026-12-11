#!/usr/bin/env bats

load 'test_helper'

PUBLISH="$PROJECT_ROOT/scripts/platform-module/overlay/scripts/publish-platform-release.sh"

setup() {
  setup_stub_dir
  create_generic_stub gh
  OUT="$BATS_TEST_TMPDIR/release"
  mkdir -p "$OUT"
  TARBALL="$OUT/vilnacrm-platform-module-0.1.0.tgz"
  SBOM="$OUT/vilnacrm-platform-module-0.1.0.cdx.json"
  printf 'tarball\n' > "$TARBALL"
  (cd "$OUT" && sha256sum vilnacrm-platform-module-0.1.0.tgz > vilnacrm-platform-module-0.1.0.tgz.sha256)
  printf '{"bundle":true}\n' > "$TARBALL.sigstore.json"
  printf '{"bomFormat":"CycloneDX"}\n' > "$SBOM"
}

publish() {
  run "$PUBLISH" v0.1.0 0123abc "$TARBALL" "$SBOM"
}

assert_stays_draft() {
  [ "$status" -ne 0 ]
  grep -q '^gh release create v0.1.0 --draft --target 0123abc --title v0.1.0 --generate-notes$' "$COMMAND_LOG"
  run grep -c -- '--draft=false' "$COMMAND_LOG"
  [ "$output" = 0 ]
}

@test "a release with every asset is created as a draft, filled, then published" {
  publish

  [ "$status" -eq 0 ]
  [[ "$output" == *"published v0.1.0 with every asset attached"* ]]
  local view='gh release view v0.1.0 --json isDraft,targetCommitish'
  local jq='--jq "\(.isDraft) \(.targetCommitish)"'
  local expected
  expected="$(printf '%s\n' "$view $jq" \
    'gh release create v0.1.0 --draft --target 0123abc --title v0.1.0 --generate-notes' \
    "gh release upload v0.1.0 $TARBALL --clobber" \
    "gh release upload v0.1.0 $TARBALL.sha256 --clobber" \
    "gh release upload v0.1.0 $TARBALL.sigstore.json --clobber" \
    "gh release upload v0.1.0 $SBOM --clobber" \
    'gh release edit v0.1.0 --draft=false')"
  [ "$(cat "$COMMAND_LOG")" = "$expected" ]
}

stub_draft_at() {
  cat > "$STUB_BIN_DIR/gh" <<STUB
#!/usr/bin/env bash
printf 'gh %s\\n' "\$*" >> "\${COMMAND_LOG:?}"
[ "\$1 \$2" != "release view" ] || printf 'true %s\\n' "$1"
STUB
  chmod +x "$STUB_BIN_DIR/gh"
}

@test "a rerun after a failed publish resumes the existing draft" {
  stub_draft_at 0123abc

  publish

  [ "$status" -eq 0 ]
  [[ "$output" == *"publish-platform-release: resuming the draft v0.1.0"* ]]
  [ "$(tail -n 1 "$COMMAND_LOG")" = "gh release edit v0.1.0 --draft=false" ]
  run grep -c 'release create' "$COMMAND_LOG"
  [ "$output" = 0 ]
}

@test "a draft left at another commit fails closed and is neither filled nor published" {
  stub_draft_at fedcba9

  publish

  [ "$status" -eq 1 ]
  [[ "$output" == *"the draft v0.1.0 targets fedcba9, not 0123abc; delete the draft and rerun"* ]]
  run grep -cE 'release (create|upload|edit)' "$COMMAND_LOG"
  [ "$output" = 0 ]
}

@test "a missing tarball fails the job and leaves the release a draft" {
  rm "$TARBALL"

  publish

  [[ "$output" == *"missing $TARBALL; v0.1.0 stays a draft"* ]]
  assert_stays_draft
}

@test "a missing sha256 fails the job and leaves the release a draft" {
  rm "$TARBALL.sha256"

  publish

  [[ "$output" == *"missing $TARBALL.sha256; v0.1.0 stays a draft"* ]]
  assert_stays_draft
}

@test "a missing signature bundle fails the job and leaves the release a draft" {
  rm "$TARBALL.sigstore.json"

  publish

  [[ "$output" == *"missing $TARBALL.sigstore.json; v0.1.0 stays a draft"* ]]
  assert_stays_draft
}

@test "a missing SBOM fails the job and leaves the release a draft" {
  : > "$SBOM"

  publish

  [[ "$output" == *"missing $SBOM; v0.1.0 stays a draft"* ]]
  assert_stays_draft
}

@test "a tarball that no longer matches its sha256 leaves the release a draft" {
  printf 'tampered\n' > "$TARBALL"

  publish

  [[ "$output" == *"$TARBALL does not match its .sha256; v0.1.0 stays a draft"* ]]
  assert_stays_draft
}

@test "a run with a missing argument prints its usage and calls no gh command" {
  run "$PUBLISH" v0.1.0 0123abc "$TARBALL"

  [ "$status" -ne 0 ]
  [[ "$output" == *"usage: publish-platform-release.sh <tag> <target-sha> <tarball> <sbom>"* ]]
  [ ! -s "$COMMAND_LOG" ]
}
