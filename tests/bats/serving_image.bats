#!/usr/bin/env bats

# Coverage for the cluster image (issue #417): the make targets that build, test and gate it, and
# the two scripts that find the previous release for publish.yml.

bats_require_minimum_version 1.5.0

load './test_helper.bash'

DIGEST="sha256:$(printf 'a%.0s' $(seq 64))"
COMMIT="$(printf 'b%.0s' $(seq 40))"

setup() {
  setup_makefile_test_env
  RELEASE_FILE="$BATS_TEST_TMPDIR/release.yaml"
}

released_image() {
  run --separate-stderr bash "$PROJECT_ROOT/scripts/ci/released-image.sh" "$RELEASE_FILE"
}

serving_release() {
  printf '#!/usr/bin/env bash\nprintf "%%s\\n" "$*" >> "%s"\n%s\n' "$COMMAND_LOG" "$1" \
    > "$STUB_BIN_DIR/curl"
  chmod +x "$STUB_BIN_DIR/curl"
  run --separate-stderr env PATH="$STUB_BIN_DIR:$PATH" \
    bash "$PROJECT_ROOT/scripts/ci/serving-release.sh"
}

# --- make targets ---------------------------------------------------------------

@test "ci-publish-gate runs setup, lint, the seed gate and the dev-side tests in that order" {
  run_make_target ci-publish-gate
  [ "$status" -eq 0 ]
  local setup lint seed tests
  setup="$(grep -n 'up -d --no-recreate dev mockoon' "$COMMAND_LOG" | head -n 1 | cut -d: -f1)"
  lint="$(grep -n '^run-parallel-lint.sh ' "$COMMAND_LOG" | cut -d: -f1)"
  seed="$(grep -n -- '--expect absent' "$COMMAND_LOG" | head -n 1 | cut -d: -f1)"
  tests="$(grep -n '^run-parallel-tests.sh ' "$COMMAND_LOG" | cut -d: -f1)"
  [ "$setup" -lt "$lint" ]
  [ "$lint" -lt "$seed" ]
  [ "$seed" -lt "$tests" ]
}

@test "ci-publish-gate fails on an unsatisfied quality target and runs nothing after it" {
  printf '#!/usr/bin/env sh\necho "metrics budget exceeded" >&2\nexit 1\n' \
    > "$MAKEFILE_SANDBOX/scripts/ci/run-parallel-lint.sh"
  run_make_target ci-publish-gate
  [ "$status" -ne 0 ]
  assert_output_contains 'metrics budget exceeded'
  run grep -E -- 'run-parallel-tests.sh|--expect absent' "$COMMAND_LOG"
  [ "$status" -ne 0 ]
}

@test "ci-publish-gate fails on a failing test" {
  printf '#!/usr/bin/env sh\nexit 1\n' > "$MAKEFILE_SANDBOX/scripts/ci/run-parallel-tests.sh"
  run_make_target ci-publish-gate
  [ "$status" -ne 0 ]
}

@test "build-image builds the last stage, as the org workflow does, and names the commit" {
  create_generic_stub git
  run_make_target build-image
  [ "$status" -eq 0 ]
  assert_log_contains 'docker build -t crm-serving:local -f Dockerfile --build-arg COMMIT_SHA='
  run grep -F -- '--target' "$COMMAND_LOG"
  [ "$status" -ne 0 ]
}

@test "test-image hands the image to the container test" {
  printf '#!/usr/bin/env bash\nprintf "test-image.sh %%s\\n" "$*" >> "${COMMAND_LOG:?}"\n' \
    > "$MAKEFILE_SANDBOX/scripts/ci/test-image.sh"
  run_make_target test-image SERVING_IMAGE=crm-serving:other
  [ "$status" -eq 0 ]
  assert_log_contains 'test-image.sh crm-serving:other'
}

@test "test-image-e2e hands the image to the browser test" {
  printf '#!/usr/bin/env bash\nprintf "test-image-e2e.sh %%s\\n" "$*" >> "${COMMAND_LOG:?}"\n' \
    > "$MAKEFILE_SANDBOX/scripts/ci/test-image-e2e.sh"
  run_make_target test-image-e2e SERVING_IMAGE=crm-serving:other
  [ "$status" -eq 0 ]
  assert_log_contains 'test-image-e2e.sh crm-serving:other'
}

# Runs the real script; the suite behind it ends with $1.
image_e2e() {
  local sandbox="$BATS_TEST_TMPDIR/image-e2e"
  mkdir -p "$sandbox/scripts/ci"
  cp "$PROJECT_ROOT/scripts/ci/test-image-e2e.sh" "$sandbox/scripts/ci/"
  printf '#!/usr/bin/env bash\necho "suite $1 on $SITE_URL" >> "%s"\nexit %s\n' "$COMMAND_LOG" "$1" \
    > "$sandbox/scripts/ci/deployed-suite.sh"
  create_generic_stub docker
  printf '#!/usr/bin/env bash\nexit "%s"\n' "${2:-0}" > "$STUB_BIN_DIR/curl"
  chmod +x "$STUB_BIN_DIR/curl"
  run env PATH="$STUB_BIN_DIR:$PATH" COMMAND_LOG="$COMMAND_LOG" \
    bash "$sandbox/scripts/ci/test-image-e2e.sh" crm-serving:other
}

@test "the browser test runs the image as the cluster does, then both suites, and cleans up" {
  image_e2e 0
  [ "$status" -eq 0 ]
  assert_log_contains 'suite flag-relay on http://localhost:18087'
  assert_log_contains '/go-feature-flag --config=/config/relay.yaml'
  assert_log_contains '--read-only --cap-drop ALL --security-opt no-new-privileges:true --network bridge --user 65532:65532'
  assert_log_contains ':/srv/crm/site/runtime-config.js:ro crm-serving:other'
  assert_log_contains 'suite e2e on http://localhost:18087'
  assert_log_contains 'docker rm -f crm-image-e2e-'
}

@test "the browser test is red when the suite is red or the image does not answer" {
  image_e2e 1
  [ "$status" -eq 1 ]
  : > "$COMMAND_LOG"
  image_e2e 0 22
  [ "$status" -eq 1 ]
  assert_output_contains 'does not answer'
  run grep -F 'suite e2e' "$COMMAND_LOG"
  [ "$status" -ne 0 ]
}

# --- released-image.sh ----------------------------------------------------------

@test "the released image is the digest under image, not the one of the chart" {
  printf 'schemaVersion: 1\nchart:\n  digest: sha256:%s\nimage:\n  digest: "%s"\n' \
    "$(printf 'c%.0s' $(seq 64))" "$DIGEST" > "$RELEASE_FILE"
  released_image
  [ "$status" -eq 0 ]
  [ "$output" = "ghcr.io/vilnacrm-org/crm@$DIGEST" ]
}

@test "a placeholder without a digest means that there is no previous release" {
  printf '# Written only by release-pr.yml.\nschemaVersion: 1\nservice: crm\n' > "$RELEASE_FILE"
  released_image
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [[ "$stderr" == *'No release yet'* ]]
}

@test "a missing file, a damaged digest or a digest elsewhere stops the publish" {
  released_image
  [ "$status" -eq 1 ]
  [[ "$stderr" == *'cannot read'* ]]
  printf 'image:\n  digest: sha256:abc\n' > "$RELEASE_FILE"
  released_image
  [ "$status" -eq 1 ]
  [[ "$stderr" == *'is not sha256 and 64 hex characters'* ]]
  printf 'chart:\n  digest: %s\n' "$DIGEST" > "$RELEASE_FILE"
  released_image
  [ "$status" -eq 1 ]
  [[ "$stderr" == *'none under image.digest'* ]]
}

# --- serving-release.sh ---------------------------------------------------------

@test "the serving release is the commit that the public site reports" {
  serving_release "printf '{\"commit\":\"$COMMIT\"}'"
  [ "$status" -eq 0 ]
  [ "$output" = "$COMMIT" ]
  assert_log_contains 'https://app.vilnacrm.com/version.json'
}

@test "a site that is down or names no commit never stops a publish" {
  for answer in 'exit 22' "printf '<html>'" "printf '{\"commit\":\"unknown\"}'" "printf '{}'"; do
    serving_release "$answer"
    [ "$status" -eq 0 ]
    [ -z "$output" ]
    [[ "$stderr" == *'::warning::'* ]]
  done
}
