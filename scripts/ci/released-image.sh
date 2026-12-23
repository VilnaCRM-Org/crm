#!/usr/bin/env bash
# Prints the released image, `<name>@sha256:<digest>`, which is the predecessor of the next one
# (issue #417; docs/serving.md, "Files of earlier releases").
#
# The digest is `image.digest` of deploy/chart/release.yaml. A file that names no digest at all is
# the placeholder of a service without a release; then nothing is printed and the next image holds
# only its own files. A missing file, or anything else that is not a digest, stops the publish.
#
# Usage: released-image.sh [<release.yaml>]
set -euo pipefail

release_file="${1:-deploy/chart/release.yaml}"
image=ghcr.io/vilnacrm-org/crm

fail() {
  echo "::error::$*" >&2
  exit 1
}

[ -r "$release_file" ] || fail "cannot read ${release_file}, so the predecessor of this image is unknown"

digest="$(awk '
  /^[^[:space:]#]/ { in_image = ($1 == "image:") }
  in_image && $1 == "digest:" { gsub(/["\047]/, "", $2); print $2; exit }
' "$release_file")"

if [ -z "$digest" ]; then
  ! grep -q 'sha256:' "$release_file" ||
    fail "${release_file} names a digest, but none under image.digest, so the predecessor is unknown"
  echo "No release yet: the image holds only its own files." >&2
  exit 0
fi
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] ||
  fail "image.digest of ${release_file} is not sha256 and 64 hex characters: ${digest}"

echo "${image}@${digest}"
