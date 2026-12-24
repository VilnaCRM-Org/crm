#!/usr/bin/env bats
#
# Contract of docs/runbooks/k8s-release-and-rollback.md (S18.12, T18.12.2): the delivery diagram and
# the steps name files of this repository, and each of them must exist, so the runbook cannot point
# at a values file, a script or a hook that was renamed or never written.

load './test_helper.bash'

RUNBOOK="$PROJECT_ROOT/docs/runbooks/k8s-release-and-rollback.md"

# Paths that belong to other repositories and are named in the runbook as theirs, and the release
# record, which only the org App writes.
EXTERNAL='docs/service-release.md docs/platform-tenancy.md docs/vilna-service-chart.md docs/runbooks/first-serve.md docs/crm-launch.md docs/cloudflare-edge-tls.md scripts/release_pr.py deploy/chart/release.yaml deploy/prod'

@test "every repository path that the runbook names exists" {
  local missing='' path
  while IFS= read -r path; do
    [[ " $EXTERNAL " == *" $path "* ]] && continue
    [ -e "$PROJECT_ROOT/$path" ] || missing+="$path "
  done < <(grep -oE '`(deploy|scripts|docs|tests|config)/[A-Za-z0-9_./-]+`' "$RUNBOOK" | tr -d '`' | sort -u)
  [ -z "$missing" ] || { echo "missing: $missing" >&2; return 1; }
}

@test "the values files and the chart pieces that the runbook names are in the chart" {
  local name
  for name in values.yaml values-test.yaml values-prod.yaml values.schema.json vilna-service.digest; do
    grep -q "\`$name\`" "$RUNBOOK"
    [ -e "$PROJECT_ROOT/deploy/chart/$name" ]
  done
}

@test "every make target that the runbook names exists" {
  local target
  while IFS= read -r target; do
    grep -qE "^${target}:" "$PROJECT_ROOT/Makefile" || { echo "no target: $target" >&2; return 1; }
  done < <(grep -oE '`make [a-z][a-z-]*' "$RUNBOOK" | cut -d' ' -f2 | sort -u)
  grep -q '`make test-chart`' "$RUNBOOK"
}

@test "the runbook names the check and the workflows of the chart as they are" {
  grep -qx '    name: crm chart' "$PROJECT_ROOT/.github/workflows/chart-testing.yml"
  grep -q '`crm chart`' "$RUNBOOK"
  local workflow
  for workflow in publish autorelease chart-testing service-ci deployed-site; do
    grep -q "\`$workflow.yml\`" "$RUNBOOK"
    [ -e "$PROJECT_ROOT/.github/workflows/$workflow.yml" ]
  done
}

@test "one pull request brings the image, the chart and the workflows" {
  run grep -iE '(image|chart|workflows) pull request' "$RUNBOOK"
  [ "$status" -eq 1 ]
}

@test "the runbook has the diagram, both first serves, the way back and the backends" {
  local heading
  for heading in '## Delivery' '## First serve' '## Go back' '## What works without the backends' '## Merge order'; do
    grep -qxF "$heading" "$RUNBOOK"
  done
  grep -qx '```mermaid' "$RUNBOOK"
  grep -q 'A green check does not mean that users can sign in' "$RUNBOOK"
}

@test "every gh workflow run of the runbook names the service crm, because the default is the website" {
  local command
  while IFS= read -r command; do
    [[ "$command" == *'-f service=crm'* ]] || { echo "no service: $command" >&2; return 1; }
  done < <(awk '/gh workflow run/{buf=$0; while (buf ~ /\\$/) { getline nxt; buf = buf " " nxt } print buf}' "$RUNBOOK")
  [ "$(grep -c 'gh workflow run' "$RUNBOOK")" -ge 3 ]
}

@test "the runbook sends the way back to the holding page procedure and not to deploy.prod false" {
  grep -q 'Holding page back' "$RUNBOOK"
  grep -q 'deploy.prod: false` does not stop a release' "$RUNBOOK"
}

@test "the runbook says the cache rule is Pulumi-managed and the unknown address is a 404" {
  grep -q 'edgeCache.app' "$RUNBOOK"
  grep -q '404 with the shell' "$RUNBOOK"
}

# The line number of the first line of the runbook that matches the pattern.
line_of() { grep -n -m1 -F -- "$1" "$RUNBOOK" | cut -d: -f1; }

@test "the first promotion comes before the second release, which comes before the second promotion" {
  local set_switch run_promote second_release canary_ended promote_again
  set_switch="$(line_of 'gh variable set CRM_PROMOTION_AUTOMATION_ENABLED')"
  run_promote="$(line_of 'gh workflow run promote.yml')"
  second_release="$(line_of 'Only then merge the second release')"
  canary_ended="$(line_of 'Wait until its canary has ended')"
  promote_again="$(line_of 'and start **Promote** again')"
  [ -n "$set_switch" ] && [ -n "$run_promote" ] && [ -n "$second_release" ] && [ -n "$canary_ended" ]
  [ "$set_switch" -lt "$run_promote" ]
  [ "$run_promote" -lt "$second_release" ]
  [ "$second_release" -lt "$canary_ended" ]
  [ "$canary_ended" -le "$promote_again" ]
  grep -q 'If the second release came' "$RUNBOOK"
}

@test "the second release is two merges: the prod switch, then its release pull request" {
  local text
  text="$(tr -s '\n ' ' ' < "$RUNBOOK")"
  [[ "$text" == *'First the pull request that sets `missingChunksNotCached: true`'*'and merge the release pull request too'* ]]
}

@test "the platform knows the crm as a service with a predecessor before the crm merges" {
  local platform crm
  platform="$(line_of 'which adds `crm` to `PREDECESSOR_SERVICES`')"
  crm="$(line_of '2. The pull request of issue #417')"
  [ -n "$platform" ] && [ -n "$crm" ] && [ "$platform" -lt "$crm" ]
  run grep 'Not proven' "$RUNBOOK"
  [ "$status" -eq 1 ]
}

@test "the publish switch comes last: rulesets, environment, switch, and one more merge publishes" {
  local rulesets environment switch
  rulesets="$(line_of '(a) The rulesets')"
  environment="$(line_of '(b) The environment `publish`')"
  switch="$(line_of '(c) **Last**')"
  [ -n "$rulesets" ] && [ "$rulesets" -le "$environment" ] && [ "$environment" -le "$switch" ]
  tr -s '\n ' ' ' < "$RUNBOOK" | grep -q 'Never set it before both checks are required on `main`'
  [ "$switch" -le "$(line_of '(d) Then merge one more pull request')" ]
}

@test "the runbook does not claim what only the website's platform list does" {
  run grep -E 'names only the|full set of pods' "$RUNBOOK"
  [ "$status" -eq 1 ]
}
