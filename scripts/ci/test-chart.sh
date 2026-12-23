#!/usr/bin/env bash
#
# Lint, unit-test and render deploy/chart, then check each render against the admission rules of
# bootstrap-infrastructure and against the rules of the app (S18.4). Nothing is written to the
# repository.
#
# The library chart comes from GHCR at the version in Chart.yaml and must have the digest in
# deploy/chart/vilna-service.digest. While that file says `unpublished` the run FAILS: it never
# skips, so a green run always means the published library was used.
#
# Prod stays off while `missingChunksNotCached` is false in values-prod.yaml: the committed prod
# values must be refused. Once it is true they must render. The case with the switch off is always
# tested through --set.
#
# Environment:
#   VILNA_SERVICE_CHART_DIR   use this unpacked library instead of GHCR (local work only; refused in CI)
#   CHART_ADMISSION_CHECKER   path of platform_chart_admission.py from bootstrap-infrastructure;
#                             required in CI, otherwise its absence is reported and the check is skipped
#   CHART_OUTPUT_DIR          keep the renders here
#   HELM                      helm binary (default: helm), with the helm-unittest plugin installed
set -euo pipefail

helm="${HELM:-helm}"
root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source_chart="$root_dir/deploy/chart"
registry="oci://ghcr.io/vilnacrm-org/charts"
workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT

fail() {
  echo "test-chart: $*" >&2
  exit 1
}

# The `version:` of the library dependency in Chart.yaml.
dependency_version() {
  awk '$1 == "-" && $2 == "name:" { found = ($3 == "vilna-service") }
       found && $1 == "version:" { print $2; exit }' "$source_chart/Chart.yaml"
}

version="$(dependency_version)"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "Chart.yaml must pin an exact vilna-service version, got '$version'"
[ ! -e "$source_chart/charts" ] || fail "deploy/chart/charts must not exist: the library is resolved in a temporary copy"

chart="$workdir/crm"
cp -R "$source_chart" "$chart"

if [ -n "${VILNA_SERVICE_CHART_DIR:-}" ]; then
  [ "${CI:-}" != true ] || fail "VILNA_SERVICE_CHART_DIR is for local work; CI must use the published library"
  local_version="$(awk '$1 == "version:" { print $2; exit }' "$VILNA_SERVICE_CHART_DIR/Chart.yaml")"
  [ "$local_version" = "$version" ] || fail "the local library is $local_version, Chart.yaml pins $version"
  mkdir -p "$chart/charts"
  cp -R "$VILNA_SERVICE_CHART_DIR" "$chart/charts/vilna-service"
  echo "NOT the published library: vilna-service $version from $VILNA_SERVICE_CHART_DIR"
else
  digest="$(cat "$source_chart/vilna-service.digest")"
  [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] ||
    fail "vilna-service $version has no recorded digest ('$digest'). It is not published yet, or deploy/chart/vilna-service.digest was not updated after the publish"
  "$helm" pull "$registry/vilna-service" --version "$version" --destination "$workdir" > "$workdir/pull.log" 2>&1 ||
    { cat "$workdir/pull.log" >&2; fail "cannot pull vilna-service $version from $registry"; }
  grep -qx "Digest: $digest" "$workdir/pull.log" ||
    { cat "$workdir/pull.log" >&2; fail "the registry serves another digest than the recorded $digest"; }
  # Checks Chart.lock against Chart.yaml; the package must be the one with the recorded digest.
  "$helm" dependency build "$chart"
  cmp "$workdir/vilna-service-$version.tgz" "$chart/charts/vilna-service-$version.tgz" ||
    fail "helm dependency build fetched another package than the recorded digest"
fi

if [ -z "${CHART_ADMISSION_CHECKER:-}" ]; then
  [ "${CI:-}" != true ] || fail "CHART_ADMISSION_CHECKER is required in CI"
  echo "SKIPPED: the admission check, CHART_ADMISSION_CHECKER is not set"
fi
python3 -c 'import yaml' 2> /dev/null || fail "python3 with PyYAML is required"

output="${CHART_OUTPUT_DIR:-$workdir/render}"
mkdir -p "$output"
# Stands in for the digest that a release provides.
image=(--set "vilna-service.image.digest=sha256:$(printf 'ab%.0s' $(seq 32))")

# helm-unittest reads the tests from the chart; the packaged chart leaves them out.
"$helm" unittest "$chart"

namespace_of() { # namespace_of <environment>
  if [ "$1" = prod ]; then echo crm; else echo "crm-$1"; fi
}

# A render without a release must fail on the missing digest, never produce an image-less Rollout.
for environment in test prod; do
  if refusal="$("$helm" template crm "$chart" --namespace "$(namespace_of "$environment")" \
    -f "$chart/values-$environment.yaml" --set missingChunksNotCached=true 2>&1)"; then
    fail "$environment renders without an image digest"
  fi
  grep -q "digest" <<< "$refusal" || fail "$environment is refused without a digest, but not for the digest: $refusal"
done

# The cache guard, in both states. With the switch off prod must be refused, by the guard and by
# itself, whatever the committed value is. Then the committed value decides what prod does alone:
# false must be refused until the Cloudflare rule is proven, true must render (the pull request that
# sets it has to be able to pass this check).
committed="$(sed -n 's/^missingChunksNotCached:[[:space:]]*\(true\|false\)[[:space:]]*\(#.*\)\{0,1\}$/\1/p' "$chart/values-prod.yaml")"
case "$committed" in true | false) ;; *) fail "values-prod.yaml must set missingChunksNotCached to true or false" ;; esac
if refusal="$("$helm" template crm "$chart" --namespace crm -f "$chart/values-prod.yaml" "${image[@]}" \
  --set missingChunksNotCached=false 2>&1)"; then
  fail "the cache guard lets prod render with the switch off"
fi
grep -q 'prod stays off' <<< "$refusal" || fail "prod is refused with the switch off, but not by the cache guard: $refusal"
if [ "$committed" = false ]; then
  if refusal="$("$helm" template crm "$chart" --namespace crm -f "$chart/values-prod.yaml" "${image[@]}" 2>&1)"; then
    fail "the committed prod values render: prod must stay off until the Cloudflare rule is proven"
  fi
  grep -q 'prod stays off' <<< "$refusal" || fail "prod is refused, but not by the cache guard: $refusal"
  echo "ok  prod is refused while missingChunksNotCached is false"
else
  "$helm" template crm "$chart" --namespace crm -f "$chart/values-prod.yaml" "${image[@]}" > /dev/null \
    || fail "the committed prod values (missingChunksNotCached: true) do not render"
  echo "ok  prod renders with missingChunksNotCached: true"
fi
if refusal="$("$helm" template crm "$chart" --namespace crm-test --skip-schema-validation \
  -f "$chart/values-test.yaml" "${image[@]}" --set missingChunksNotCached=false \
  --set "vilna-service.httpRoute.hostnames={app.vilnacrm.com}" 2>&1)"; then
  fail "the cache guard lets app.vilnacrm.com render"
fi
grep -q 'prod stays off' <<< "$refusal" || fail "app.vilnacrm.com is refused, but not by the cache guard: $refusal"

for environment in test prod; do
  namespace="$(namespace_of "$environment")"
  # The switch is set here for the renders that follow, so they do not depend on the committed value.
  values=(-f "$chart/values-$environment.yaml" "${image[@]}" --set missingChunksNotCached=true)
  "$helm" lint --strict "$chart" --namespace "$namespace" "${values[@]}"
  "$helm" template crm "$chart" --namespace "$namespace" "${values[@]}" > "$output/$environment.yaml"
  if [ -n "${CHART_ADMISSION_CHECKER:-}" ]; then
    python3 "$CHART_ADMISSION_CHECKER" check "$output/$environment.yaml" --namespace "$namespace"
    echo "ok  $environment passes the admission rules"
  fi
  python3 - "$output/$environment.yaml" "$chart/values-$environment.yaml" << 'PY' |
import json, sys, yaml
docs = [d for d in yaml.safe_load_all(open(sys.argv[1])) if d]
values = yaml.safe_load(open(sys.argv[2]))
print(json.dumps({"docs": docs, "runtimeConfig": values["runtimeConfig"]}))
PY
    node "$root_dir/scripts/ci/check-chart-config.mjs" "$environment"
done

echo "test-chart: passed"
