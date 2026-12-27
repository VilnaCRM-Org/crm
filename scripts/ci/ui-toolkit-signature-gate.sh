#!/usr/bin/env bash
# Says whether the pinned ui-toolkit release must be signed (S20.2; docs/ui-toolkit.md). The releases
# up to v0.8.0 are from before the signing and carry no signature. They are named one by one, so a new
# release with a low number, such as v0.7.99, must be signed too. A pin that cannot be read is an error.
#
# Usage: ui-toolkit-signature-gate.sh [<package.json>]
# Prints `required=true` or `required=false`, for $GITHUB_OUTPUT.
set -euo pipefail

manifest="${1:-package.json}"
unsigned_releases=' 0.3.0 0.4.0 0.5.0 0.6.0 0.7.0 0.8.0 '

spec="$(jq -r '.dependencies["@vilnacrm/ui-toolkit"] // ""' "$manifest")"
pattern='^https://github\.com/VilnaCRM-Org/ui-toolkit/releases/download/v([0-9]+\.[0-9]+\.[0-9]+)/vilnacrm-ui-toolkit-([0-9]+\.[0-9]+\.[0-9]+)\.tgz$'
if ! [[ "$spec" =~ $pattern ]] || [ "${BASH_REMATCH[1]}" != "${BASH_REMATCH[2]}" ]; then
  echo "::error::${manifest} does not pin @vilnacrm/ui-toolkit to one release tarball" >&2
  exit 1
fi
version="${BASH_REMATCH[1]}"

if [[ "$unsigned_releases" == *" $version "* ]]; then
  echo "ui-toolkit v${version} is from before the signed releases: no signature to verify" >&2
  echo 'required=false'
else
  echo "ui-toolkit v${version} must be signed" >&2
  echo 'required=true'
fi
