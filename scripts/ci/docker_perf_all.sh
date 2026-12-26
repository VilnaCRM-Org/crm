#!/bin/bash
#
# docker_perf_all.sh <config.json> - run docker_perf.sh for every image of the config, in order.
#
# Every image is measured even when an earlier one is over its budget; the exit code is 1 when any
# failed. PR_LABELS (a JSON array of label names) turns on the exception of a single image with the
# label "docker-perf-exception:<name>".
#
set -euo pipefail

config="${1:?usage: docker_perf_all.sh <config.json>}"
script="${DOCKER_PERF_SCRIPT:-$(dirname "$0")/docker_perf.sh}"

count="$(jq -er 'if type == "array" and length > 0 then length else error("no images") end' "$config")"
failed=0

for ((i = 0; i < count; i++)); do
  field() { jq -r --argjson i "$i" --arg key "$1" '.[$i][$key] // ""' "$config"; }
  name="$(field name)"
  dockerfile="$(field dockerfile)"
  context="$(field context)"
  image_label="$(jq -r --arg label "docker-perf-exception:$name" 'any(.[]; . == $label)' <<<"${PR_LABELS:-[]}")"

  if ! NAME="$name" DOCKERFILE="$dockerfile" CONTEXT="$context" TARGET="$(field target)" \
    BUDGET_MB="$(field budget_mb)" TOLERANCE_PCT="$(field tolerance_pct)" \
    BASE_DOCKERFILE="base/$dockerfile" BASE_CONTEXT="base/$context" \
    PERF_EXCEPTION_IMAGE_LABEL="$image_label" bash "$script" run </dev/null; then
    failed=1
  fi
done

exit "$failed"
