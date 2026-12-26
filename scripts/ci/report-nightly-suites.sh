#!/usr/bin/env sh
# Keep one tracking issue for the nightly suites (bootstrap-infrastructure#949): a red run opens it or
# updates it with a link to the run, and the next green run closes it.
#
# Inputs (env):
#   SUITE_RESULTS   `suite=result` pairs, separated by white space       (required)
#   RUN_URL         link to the workflow run                             (required)
#   HEAD_SHA        the commit that was tested                           (required)
#   RUN_ATTEMPT     attempt of that run                                  (default 1)
#   GH_TOKEN, GH_REPO   for the GitHub CLI
set -eu

LABEL='nightly-failure'

: "${SUITE_RESULTS:?SUITE_RESULTS is required}"
: "${RUN_URL:?RUN_URL is required}"
: "${HEAD_SHA:?HEAD_SHA is required}"

red=''
green=0
for pair in $SUITE_RESULTS; do
  suite="${pair%%=*}"
  case "${pair#*=}" in
    success) [ "$suite" = 'needed' ] || green=$((green + 1)) ;;
    skipped) ;;
    # Everything else is red, an empty result included: a suite without a verdict is not verified.
    *) red="$red $suite" ;;
  esac
done

if [ -n "$red" ]; then
  body_file="$(mktemp)"
  trap 'rm -f "$body_file"' EXIT
  marker="nightly-run:$RUN_URL#${RUN_ATTEMPT:-1}"
  {
    printf 'The nightly suites failed on `%s`.\n\nFailed:%s\n\nRun: %s\n\n' "$HEAD_SHA" "$red" "$RUN_URL"
    printf 'These suites do not run on a pull request. They run again every night until they are\n'
    printf 'green, and the next green run closes this issue.\n\n<!-- %s -->\n' "$marker"
  } > "$body_file"
  AUDIT_ISSUE_LABEL="$LABEL" \
  AUDIT_ISSUE_TITLE='The nightly suites are red' \
  AUDIT_ISSUE_BODY_FILE="$body_file" \
  AUDIT_ISSUE_MARKER="$marker" \
  AUDIT_ISSUE_COMMENT="Red again. Failed:$red. Run: $RUN_URL" \
  AUDIT_ISSUE_LABEL_DESC='A nightly suite failed on main' \
    sh "$(dirname "$0")/upsert-audit-issue.sh"
  exit 0
fi

if [ "$green" -eq 0 ]; then
  printf 'nightly suites: nothing ran, the tracking issue stays as it is\n'
  exit 0
fi

# A second attempt of an old run says nothing about a newer commit, whose failure the issue may record.
if [ "${RUN_ATTEMPT:-1}" != '1' ] && [ "$(gh api "repos/$GH_REPO/commits/main" --jq .sha)" != "$HEAD_SHA" ]; then
  printf 'nightly suites: green, but not on the newest commit, the tracking issue stays as it is\n'
  exit 0
fi

open="$(gh issue list --label "$LABEL" --state open --json number --jq '.[].number')"
for number in $open; do
  gh issue close "$number" --comment "The nightly suites are green again on \`$HEAD_SHA\`. Run: $RUN_URL"
done
printf 'nightly suites: green\n'
