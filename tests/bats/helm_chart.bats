#!/usr/bin/env bats
#
# Contract of deploy/chart and its check, scripts/ci/test-chart.sh (S18.4): the check must never
# pass without the published library chart, and prod must stay off while the switch is false.
# What the chart renders is covered by deploy/chart/tests (helm-unittest) and by the real run of
# test-chart.sh in CI.

load './test_helper.bash'

setup() {
  setup_stub_dir
  # A checkout of just what the script reads, so a case can change the recorded digest.
  SANDBOX="$BATS_TEST_TMPDIR/checkout"
  mkdir -p "$SANDBOX/scripts/ci" "$SANDBOX/deploy"
  cp "$PROJECT_ROOT/scripts/ci/test-chart.sh" "$SANDBOX/scripts/ci/"
  cp -R "$PROJECT_ROOT/deploy/chart" "$SANDBOX/deploy/chart"
  DIGEST="sha256:$(printf 'cd%.0s' $(seq 32))"
  export HELM_LIB_DIGEST="$DIGEST"
  LIB_VERSION="$(awk '$2 == "name:" && $3 == "vilna-service" { getline; print $2 }' "$PROJECT_ROOT/deploy/chart/Chart.yaml")"
  export LIB_VERSION

  # Records its calls; `pull` and `dependency build` leave the package helm would download, and
  # `template` refuses what the real chart refuses: no digest, prod while the switch is off.
  cat > "$STUB_BIN_DIR/helm" <<'STUB'
#!/usr/bin/env bash
printf 'helm %s\n' "$*" >> "$COMMAND_LOG"
case "$1" in
  pull)
    [ "${HELM_PULL_FAILS:-0}" = 0 ] || { echo 'not found' >&2; exit 1; }
    while [ "$#" -gt 0 ]; do [ "$1" != --destination ] || destination="$2"; shift; done
    printf 'package' > "$destination/vilna-service-${LIB_VERSION}.tgz"
    printf 'Pulled: x\nDigest: %s\n' "$HELM_LIB_DIGEST"
    ;;
  dependency)
    mkdir -p "$3/charts"
    printf '%s' "${HELM_BUILD_CONTENT:-package}" > "$3/charts/vilna-service-${LIB_VERSION}.tgz"
    ;;
  template)
    [[ "$*" == *vilna-service.image.digest* ]] || { echo "missing property 'digest'" >&2; exit 1; }
    if [[ "$*" == *--skip-schema-validation* ]]; then
      [ "${GUARD_MISSES:-0}" = 0 ] || exit 0
      echo 'crm: prod stays off' >&2; exit 1
    fi
    if [[ "$*" == *values-prod.yaml* && "${PROD_RENDERS:-0}" = 0 ]]; then
      # The switch of the call, else the committed value of values-prod.yaml.
      switch=''
      for argument in "$@"; do
        case "$argument" in missingChunksNotCached=*) switch="${argument#*=}" ;; esac
      done
      [ -n "$switch" ] || switch="$(sed -n 's/^missingChunksNotCached: *\([a-z]*\).*/\1/p' "${CHART_DIR}/values-prod.yaml")"
      [ "$switch" = true ] || { echo 'crm: prod stays off' >&2; exit 1; }
    fi
    ;;
esac
STUB
  chmod +x "$STUB_BIN_DIR/helm"
  CHECKER="$BATS_TEST_TMPDIR/checker.py"
  printf 'import sys\nsys.exit(0)\n' > "$CHECKER"
}

run_check() { # run_check [NAME=value ...]
  run env -u CI -u VILNA_SERVICE_CHART_DIR -u CHART_ADMISSION_CHECKER -u HELM CHART_DIR="$SANDBOX/deploy/chart" "$@" \
    bash "$SANDBOX/scripts/ci/test-chart.sh"
}

@test "the check fails while the library chart has no published digest" {
  printf 'unpublished\n' > "$SANDBOX/deploy/chart/vilna-service.digest"
  run_check CI=true CHART_ADMISSION_CHECKER="$CHECKER"
  [ "$status" -ne 0 ]
  assert_output_contains 'has no recorded digest'
  [ ! -s "$COMMAND_LOG" ]
}

@test "the check fails when the registry serves another digest, another package or nothing" {
  printf 'sha256:%s\n' "$(printf 'ef%.0s' $(seq 32))" > "$SANDBOX/deploy/chart/vilna-service.digest"
  run_check
  [ "$status" -ne 0 ]
  assert_output_contains 'another digest'

  printf '%s\n' "$DIGEST" > "$SANDBOX/deploy/chart/vilna-service.digest"
  run_check HELM_BUILD_CONTENT=other
  [ "$status" -ne 0 ]
  assert_output_contains 'another package'

  run_check HELM_PULL_FAILS=1
  [ "$status" -ne 0 ]
  assert_output_contains "cannot pull vilna-service ${LIB_VERSION}"
}

@test "CI accepts neither a local library nor a run without the admission rules" {
  printf '%s\n' "$DIGEST" > "$SANDBOX/deploy/chart/vilna-service.digest"
  run_check CI=true VILNA_SERVICE_CHART_DIR="$BATS_TEST_TMPDIR"
  [ "$status" -ne 0 ]
  assert_output_contains 'CI must use the published library'

  run_check CI=true
  [ "$status" -ne 0 ]
  assert_output_contains 'CHART_ADMISSION_CHECKER is required in CI'
}

@test "a library version range is refused, because only an exact version can be pinned" {
  sed -i "s/version: ${LIB_VERSION}/version: ^${LIB_VERSION}/" "$SANDBOX/deploy/chart/Chart.yaml"
  run_check
  [ "$status" -ne 0 ]
  assert_output_contains 'must pin an exact vilna-service version'
}

@test "the check fails when the cache guard misses the prod host" {
  python3 -c 'import yaml' 2> /dev/null || skip 'PyYAML is not installed'
  printf '%s\n' "$DIGEST" > "$SANDBOX/deploy/chart/vilna-service.digest"
  run_check GUARD_MISSES=1
  [ "$status" -ne 0 ]
  assert_output_contains 'the cache guard lets app.vilnacrm.com render'
}

@test "the check fails when the committed prod values render while the switch is false" {
  python3 -c 'import yaml' 2> /dev/null || skip 'PyYAML is not installed'
  printf '%s\n' "$DIGEST" > "$SANDBOX/deploy/chart/vilna-service.digest"
  grep -q '^missingChunksNotCached: false' "$SANDBOX/deploy/chart/values-prod.yaml" || skip 'the switch is on'
  # The later render checks need the app's scripts, which the sandbox does not hold: judge the guard.
  run_check
  assert_output_contains 'prod is refused while missingChunksNotCached is false'
  [[ "$output" != *'test-chart: '* ]]
  run_check PROD_RENDERS=1
  [ "$status" -ne 0 ]
  assert_output_contains 'the cache guard lets prod render with the switch off'
}

@test "the check passes once prod commits the switch as true, and still tests the switch off" {
  python3 -c 'import yaml' 2> /dev/null || skip 'PyYAML is not installed'
  printf '%s\n' "$DIGEST" > "$SANDBOX/deploy/chart/vilna-service.digest"
  sed -i 's/^missingChunksNotCached: false/missingChunksNotCached: true/' "$SANDBOX/deploy/chart/values-prod.yaml"
  run_check
  assert_output_contains 'prod renders with missingChunksNotCached: true'
  [[ "$output" != *'test-chart: '* ]]
  # A guard that lets the switch off render fails the check in this state too.
  run_check PROD_RENDERS=1
  [ "$status" -ne 0 ]
  assert_output_contains 'the cache guard lets prod render with the switch off'
}

@test "Chart.lock and Chart.yaml pin the same library" {
  grep -qx "  version: ${LIB_VERSION}" "$PROJECT_ROOT/deploy/chart/Chart.lock"
  grep -qx '  repository: oci://ghcr.io/vilnacrm-org/charts' "$PROJECT_ROOT/deploy/chart/Chart.lock"
  # Helm's own digest over the declared and the locked dependency; `helm dependency build` rejects another.
  run node -e '
    const dependency = [{ name: "vilna-service", version: process.argv[1], repository: "oci://ghcr.io/vilnacrm-org/charts" }];
    const digest = require("crypto").createHash("sha256").update(JSON.stringify([dependency, dependency])).digest("hex");
    process.stdout.write(`digest: sha256:${digest}`);
  ' "$LIB_VERSION"
  grep -qx "$output" "$PROJECT_ROOT/deploy/chart/Chart.lock"
}

@test "the release record is the placeholder, so an unreleased chart cannot run" {
  # Only the release App writes a full record; until then the file names no digest and a render
  # without vilna-service.image.digest fails (the refusal cases of deploy/chart/tests).
  [ -e "$PROJECT_ROOT/deploy/chart/release.yaml" ] || skip 'no placeholder'
  if grep -q 'sha256:' "$PROJECT_ROOT/deploy/chart/release.yaml"; then skip 'the org App has written a release'; fi
  [ "$(grep -vc '^#' "$PROJECT_ROOT/deploy/chart/release.yaml")" -eq 2 ]
  grep -qx 'service: crm' "$PROJECT_ROOT/deploy/chart/release.yaml"
  ! grep -rq 'sha256:[0-9a-f]\{64\}' "$PROJECT_ROOT/deploy/chart/values.yaml" "$PROJECT_ROOT/deploy/chart/values-test.yaml" "$PROJECT_ROOT/deploy/chart/values-prod.yaml"
}
