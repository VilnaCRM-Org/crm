#!/usr/bin/env bash
# Asks whether https://app.vilnacrm.com is up and whole, and keeps one issue about it (issue #417;
# docs/runbooks/uptime-alert.md). uptime-check.yml runs it on a schedule.
#
# The check is check-deployed-site.mjs, which sends GET and HEAD only. A failure is repeated, so one
# lost connection is no outage. While two versions answer (a canary), the result is void: it is not
# reported, and an open issue stays as it is.
#
# Environment:
#   GH_REPO, GH_TOKEN   for gh                                (required)
#   RUN_URL             link recorded in the issue            (required)
#   SITE_URL            default https://app.vilnacrm.com
#   SITE_ATTEMPTS       how often a failure is asked, default 4
#   SITE_DELAY          seconds between two checks, default 15
#   SITE_CHECK_SECONDS  how long one check may take, default 120
set -euo pipefail

: "${GH_REPO:?GH_REPO is required}" "${RUN_URL:?RUN_URL is required}"
url="${SITE_URL:-https://app.vilnacrm.com}"
attempts="${SITE_ATTEMPTS:-4}"
delay="${SITE_DELAY:-15}"
check_seconds="${SITE_CHECK_SECONDS:-120}"
scripts="$(dirname "${BASH_SOURCE[0]}")"
label='uptime-alert'

fail() {
  echo "::error::$*" >&2
  exit 1
}

[[ "$attempts" =~ ^[1-9][0-9]*$ && "$delay" =~ ^[0-9]+$ && "$check_seconds" =~ ^[1-9][0-9]*$ ]] ||
  fail 'SITE_ATTEMPTS, SITE_DELAY and SITE_CHECK_SECONDS are whole numbers'

for ((attempt = 1; attempt <= attempts; attempt += 1)); do
  [ "$attempt" -eq 1 ] || sleep "$delay"
  status=0
  # Only gh needs the token, and the check reads what the site answers.
  output="$(env -u GH_TOKEN timeout -k 10 "$check_seconds" \
    node "$scripts/check-deployed-site.mjs" "$url" --env prod --samples 3 --timeout 10000 2>&1)" ||
    status=$?
  printf '%s\n' "$output"
  case "$status" in
    0 | 3) break ;;
    # Wrong usage says nothing about the site.
    2) fail 'the check was called with wrong arguments' ;;
  esac
done

if [ "$status" -eq 3 ]; then
  echo "::notice::Two versions answer at ${url}, so this run has no result."
  exit 0
fi

if [ "$status" -eq 0 ]; then
  existing="$(gh issue list --label "$label" --state open --limit 100 --json number --jq '.[].number')" ||
    fail "could not list open ${label} issues"
  # A person may have opened a second one, and upsert-audit-issue.sh refuses to choose between two.
  for number in $existing; do
    gh issue close "$number" --comment "${url} passes its check again: ${RUN_URL}." ||
      fail "could not close issue #${number}"
  done
  exit 0
fi

if ! problems="$(grep -m 20 -E '^(FAIL|check-deployed-site)' <<< "$output" | cut -c1-300)"; then
  case "$status" in
    # Stopped by timeout: 124 from GNU, 143 from BusyBox, 137 after the kill.
    124 | 137 | 143) problems="FAIL the check did not end in ${check_seconds}s" ;;
    *) problems="FAIL the check itself broke (exit code ${status}), see the log of the run" ;;
  esac
fi
# The site must not be able to write the marker below.
problems="${problems//<!--/<! --}"
# What failed, without what it answered: the answer can differ each time.
marker="<!-- uptime: $(cut -d: -f1 <<< "$problems" | cksum | cut -d' ' -f1) -->"
body="$(mktemp)"
trap 'rm -f "$body"' EXIT
{
  printf 'The scheduled check of %s failed %s times in a row.\n\n' "$url" "$attempts"
  # Indented, so that nothing the site answered is read as Markdown or as a mention.
  while IFS= read -r problem; do printf '    %s\n' "$problem"; done <<< "$problems"
  printf '\nRun: %s\n\n' "$RUN_URL"
  printf 'Start with [the runbook](https://github.com/%s/blob/main/docs/runbooks/uptime-alert.md).\n\n' "$GH_REPO"
  printf '%s\n' "$marker"
} > "$body"

AUDIT_ISSUE_LABEL="$label" \
  AUDIT_ISSUE_TITLE='Uptime: the production site fails its check' \
  AUDIT_ISSUE_BODY_FILE="$body" \
  AUDIT_ISSUE_MARKER="$marker" \
  AUDIT_ISSUE_COMMENT="Other parts of the site fail now; see the updated issue body. Run: ${RUN_URL}" \
  AUDIT_ISSUE_LABEL_DESC='The scheduled check of the production site fails' \
  AUDIT_ISSUE_LABEL_COLOR='B60205' \
  sh "$scripts/upsert-audit-issue.sh" || fail "could not record that ${url} fails its check"

fail "${url} fails its check"
