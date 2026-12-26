#!/usr/bin/env sh
# Decide which nightly suites have work to do (bootstrap-infrastructure#949). Prints `run=` and `cold=` for
# $GITHUB_OUTPUT. The suites run when main changed since the last finished run, or when that run was not
# green, so a red suite is repeated every night until it is fixed. A run that skipped every suite is green
# at the commit that the last real run proved, so it counts as well.
#
# Inputs (env):
#   HEAD_SHA   the commit of this run                                   (required)
#   FORCE      `true` runs every suite, whatever the last run said
#   COLD       `true` also runs mutation testing without its baseline
#   GH_TOKEN, GH_REPO   for the GitHub CLI
set -eu

: "${HEAD_SHA:?HEAD_SHA is required}"

last="$(gh run list --workflow nightly-suites.yml --branch main --status completed --limit 1 \
  --json conclusion,headSha --jq '.[0] // {} | "\(.conclusion // "none") \(.headSha // "none")"')"

run=true
if [ "${FORCE:-false}" != 'true' ] && [ "$last" = "success $HEAD_SHA" ]; then
  run=false
fi

printf 'nightly suites: last finished run "%s", this commit %s\n' "$last" "$HEAD_SHA" >&2
printf 'run=%s\ncold=%s\n' "$run" "${COLD:-false}"
