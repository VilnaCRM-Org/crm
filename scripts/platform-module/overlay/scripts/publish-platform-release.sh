#!/bin/sh
set -eu

fail() {
  printf 'publish-platform-release: %s\n' "$1" >&2
  exit 1
}

[ $# -eq 4 ] || fail "usage: publish-platform-release.sh <tag> <target-sha> <tarball> <sbom>"
tag=$1
target=$2
tarball=$3
sbom=$4

draft=$(gh release view "$tag" --json isDraft,targetCommitish \
  --jq '"\(.isDraft) \(.targetCommitish)"' 2>/dev/null || true)
case $draft in
  "true $target")
    printf 'publish-platform-release: resuming the draft %s\n' "$tag"
    ;;
  "true "*)
    fail "the draft $tag targets ${draft#true }, not $target; delete the draft and rerun"
    ;;
  *)
    gh release create "$tag" --draft --target "$target" --title "$tag" --generate-notes
    ;;
esac

missing=""
for asset in "$tarball" "$tarball.sha256" "$tarball.sigstore.json" "$sbom"; do
  if [ -s "$asset" ]; then
    gh release upload "$tag" "$asset" --clobber
  else
    missing="$missing $asset"
  fi
done
[ -z "$missing" ] || fail "missing$missing; $tag stays a draft"

(cd "$(dirname "$tarball")" && sha256sum -c "$(basename "$tarball").sha256" >/dev/null) ||
  fail "$tarball does not match its .sha256; $tag stays a draft"

gh release edit "$tag" --draft=false
printf 'publish-platform-release: published %s with every asset attached\n' "$tag"
