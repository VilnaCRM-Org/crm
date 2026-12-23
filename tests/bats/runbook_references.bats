#!/usr/bin/env bats
#
# Contract of docs/runbooks/k8s-release-and-rollback.md (S18.12, T18.12.2): the delivery diagram and
# the steps name files of this repository, and each of them must exist, so the runbook cannot point
# at a values file, a script or a hook that was renamed or never written.

load './test_helper.bash'

RUNBOOK="$PROJECT_ROOT/docs/runbooks/k8s-release-and-rollback.md"

# Paths that belong to other repositories and are named in the runbook as theirs, and the release
# record, which only the org App writes.
EXTERNAL='docs/service-release.md docs/platform-tenancy.md docs/vilna-service-chart.md docs/runbooks/first-serve.md docs/crm-launch.md docs/cloudflare-edge-tls.md deploy/chart/release.yaml deploy/prod'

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

@test "the runbook names no command that does not exist yet as a make target" {
  # The Makefile is outside this change, so a `make <target>` in a code span would fail lint-docs.
  ! grep -qE '`[^`]*\bmake [a-z]' "$RUNBOOK"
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
