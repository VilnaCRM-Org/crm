#!/usr/bin/env bats
#
# Coverage for scripts/ci/ui-toolkit-signature-gate.sh (S20.2): only the releases from before the
# signing go without a signature, and a pin that cannot be read stops the check.

load './test_helper.bash'

GATE="$PROJECT_ROOT/scripts/ci/ui-toolkit-signature-gate.sh"
RELEASES='https://github.com/VilnaCRM-Org/ui-toolkit/releases/download'

gate() { # gate <spec>
  jq -n --arg spec "$1" '{dependencies: {"@vilnacrm/ui-toolkit": $spec}}' > "$BATS_TEST_TMPDIR/package.json"
  run bash "$GATE" "$BATS_TEST_TMPDIR/package.json"
}

@test "asks for no signature of the releases from before the signing" {
  local version
  for version in 0.3.0 0.7.0 0.8.0; do
    gate "$RELEASES/v$version/vilnacrm-ui-toolkit-$version.tgz"
    [ "$status" -eq 0 ]
    assert_output_contains 'required=false'
  done
}

@test "asks for the signature of every other release, also one with a low number" {
  local version
  for version in 0.7.99 0.08.0 0.2.0 0.8.1 0.9.0 0.10.0 1.0.0 10.0.0; do
    gate "$RELEASES/v$version/vilnacrm-ui-toolkit-$version.tgz"
    [ "$status" -eq 0 ]
    assert_output_contains 'required=true'
  done
}

@test "stops on a pin that is no release tarball, or names two versions" {
  local spec
  for spec in '' '^0.8.0' "$RELEASES/v0.8.0/vilnacrm-ui-toolkit-0.9.0.tgz" \
    "$RELEASES/v0.8.0-rc.1/vilnacrm-ui-toolkit-0.8.0-rc.1.tgz" \
    'https://example.com/v0.8.0/vilnacrm-ui-toolkit-0.8.0.tgz'; do
    gate "$spec"
    [ "$status" -eq 1 ]
    assert_output_contains 'does not pin @vilnacrm/ui-toolkit'
    [[ "$output" != *required=* ]]
  done
}

@test "reads the pin of this repository" {
  run bash "$GATE" "$PROJECT_ROOT/package.json"
  [ "$status" -eq 0 ]
}
