#!/usr/bin/env bats

setup() {
  export WORK="$BATS_TEST_TMPDIR"
  SCRIPT="$BATS_TEST_DIRNAME/../../scripts/ci/docker_perf_all.sh"
  cat >"$WORK/config.json" <<'JSON'
[
  {"name": "one", "dockerfile": "Dockerfile", "context": ".", "target": "production", "budget_mb": 215, "tolerance_pct": 10},
  {"name": "two", "dockerfile": "tests/load/dockerfile", "context": "tests/load", "budget_mb": 80, "tolerance_pct": 5}
]
JSON
  export DOCKER_PERF_SCRIPT="$WORK/docker_perf.sh"
  cat >"$DOCKER_PERF_SCRIPT" <<'SH'
echo "$1|$NAME|$DOCKERFILE|$CONTEXT|$TARGET|$BUDGET_MB|$TOLERANCE_PCT|$BASE_DOCKERFILE|$BASE_CONTEXT|$PERF_EXCEPTION_IMAGE_LABEL" >>"$WORK/calls"
[ "$NAME" != "${RED_IMAGE:-}" ]
SH
}

@test "every image is measured with its own values" {
  run bash "$SCRIPT" "$WORK/config.json"

  [ "$status" -eq 0 ]
  [ "$(sed -n 1p "$WORK/calls")" = "run|one|Dockerfile|.|production|215|10|base/Dockerfile|base/.|false" ]
  [ "$(sed -n 2p "$WORK/calls")" = "run|two|tests/load/dockerfile|tests/load||80|5|base/tests/load/dockerfile|base/tests/load|false" ]
}

@test "a red image fails the run and the next image is still measured" {
  RED_IMAGE=one run bash "$SCRIPT" "$WORK/config.json"

  [ "$status" -eq 1 ]
  [ "$(wc -l <"$WORK/calls")" -eq 2 ]
}

@test "the exception label of one image covers only that image" {
  PR_LABELS='["bug", "docker-perf-exception:two"]' run bash "$SCRIPT" "$WORK/config.json"

  [ "$status" -eq 0 ]
  [ "$(cut -d'|' -f10 "$WORK/calls" | paste -sd' ')" = "false true" ]
}

@test "a missing or empty config is an error, not a green run" {
  echo '[]' >"$WORK/empty.json"

  run bash "$SCRIPT" "$WORK/empty.json"
  [ "$status" -ne 0 ]

  run bash "$SCRIPT" "$WORK/missing.json"
  [ "$status" -ne 0 ]
  [ ! -e "$WORK/calls" ]
}
