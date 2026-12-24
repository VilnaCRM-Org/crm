#!/usr/bin/env bash
# Prints the commit of the release that prod serves, from its public /version.json (issue #417;
# docs/serving.md, "Files of earlier releases").
#
# The build keeps the files of that release, also when a promotion waits for weeks or prod was
# rolled back. Without an answer nothing is printed and the build keeps what its own dates say, so
# a site that is down or not served yet never stops a publish.
#
# Usage: serving-release.sh [<url>]
set -euo pipefail

url="${1:-https://app.vilnacrm.com/version.json}"

skip() {
  echo "::warning::$*; the image keeps earlier files by their dates only" >&2
  exit 0
}

body="$(curl --fail --silent --show-error --proto '=https' --tlsv1.2 --retry 2 --connect-timeout 5 \
  --max-time 15 --max-filesize 4096 "$url")" || skip "cannot read ${url}"
commit="$(jq -er '.commit | strings' <<< "$body" 2> /dev/null)" || skip "${url} names no commit"
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || skip "${url} names no full commit SHA"
echo "$commit"
