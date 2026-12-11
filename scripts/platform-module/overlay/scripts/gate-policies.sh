#!/bin/sh
set -eu

pack_dir=gate-policies
pack="$pack_dir/crm-gate-policies.tgz"
list="$pack_dir/crm-gate-policies.sha256"
pin="$pack_dir/PIN"
marker=.gate-policies-extract
release_base="${GATE_POLICY_RELEASE_BASE:-https://github.com/VilnaCRM-Org/crm/releases/download}"
crm_repository="${CRM_REPOSITORY:-https://github.com/VilnaCRM-Org/crm.git}"

fail() {
  printf 'gate-policies: %s\n' "$1" >&2
  exit 1
}

usage() {
  fail "usage: gate-policies.sh verify <directory> | update <crm-sha:<sha>|release:<version>>"
}

check_source() {
  printf '%s\n' "$1" | grep -Eq '^(crm-sha:[0-9a-f]{40}|release:[0-9]+\.[0-9]+\.[0-9]+)$' ||
    fail "the pin names no crm-sha:<40 hex> or release:<semver> source"
}

pin_value() {
  sed -n "s/^$1=//p" "$pin" | head -n 1
}

digest_of() {
  sha256sum "$1" | cut -d' ' -f1
}

check_output() {
  if [ -e "$1" ] && [ ! -d "$1" ]; then
    fail "$1 exists and is not a directory: name a new or empty one"
  fi
  if [ -d "$1" ] && [ -n "$(ls -A "$1")" ] && [ ! -f "$1/$marker" ]; then
    fail "$1 holds files this script did not extract: name a new or empty directory"
  fi
}

extract_verified() {
  tarball=$1
  sums="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
  out=$3
  check_output "$out"
  stage="$work/stage"
  rm -rf "$stage"
  mkdir -p "$stage"
  tar -xzf "$tarball" -C "$stage"
  if ! checked=$(cd "$stage" && sha256sum -c "$sums" 2>&1); then
    printf '%s\n' "$checked" | grep -v ': OK$' >&2
    fail "the pack does not match its sha256 list"
  fi
  extra=$(cd "$stage" && find . ! -type d | sed 's|^\./||' | LC_ALL=C sort |
    while IFS= read -r file; do
      awk -v file="$file" '$2 == file { found = 1 } END { exit !found }' "$sums" || printf '%s\n' "$file"
    done)
  [ -z "$extra" ] || fail "the pack holds a file its sha256 list does not name: $extra"
  rm -rf "$out"
  mkdir -p "$out"
  cp -R "$stage/." "$out/"
  : > "$out/$marker"
}

verify() {
  out=$1
  [ -f "$pack" ] || fail "no pack at $pack"
  [ -f "$list" ] || fail "no sha256 list at $list"
  [ -f "$pin" ] || fail "no pin at $pin"
  source=$(pin_value source)
  check_source "$source"
  [ "$(pin_value sha256)" = "$(digest_of "$list")" ] || fail "the sha256 list does not match the pin"
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  extract_verified "$pack" "$list" "$out"
  printf 'gate-policies: %s verified into %s\n' "$source" "$out"
}

fetch_release() {
  version=$1
  into=$2
  for asset in "crm-gate-policies-$version.tgz" "crm-gate-policies-$version.sha256"; do
    curl -fsSL -o "$into/$asset" "$release_base/v$version/$asset" || fail "cannot download $asset"
  done
}

pack_commit() {
  sha=$1
  into=$2
  git clone -q --no-checkout "$crm_repository" "$into/crm"
  git -C "$into/crm" checkout -q "$sha"
  (cd "$into/crm" && bun install --frozen-lockfile && make pack-gate-policies GATE_POLICY_NODE=node) ||
    fail "cannot pack crm at $sha"
  cp "$into"/crm/release/crm-gate-policies-*.tgz "$into"/crm/release/crm-gate-policies-*.sha256 "$into/"
}

update() {
  source=$1
  check_source "$source"
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  case "$source" in
    release:*) fetch_release "${source#release:}" "$work" ;;
    crm-sha:*) pack_commit "${source#crm-sha:}" "$work" ;;
  esac
  set -- "$work"/crm-gate-policies-*.tgz
  [ $# -eq 1 ] && [ -f "$1" ] || fail "expected exactly one pack from $source"
  extract_verified "$1" "${1%.tgz}.sha256" "$work/check"
  mkdir -p "$pack_dir"
  cp "$1" "$pack"
  cp "${1%.tgz}.sha256" "$list"
  printf 'source=%s\nsha256=%s\n' "$source" "$(digest_of "$list")" > "$pin"
  printf 'gate-policies: pinned %s; review and commit %s\n' "$source" "$pack_dir"
}

case "${1:-}" in
  verify)
    [ $# -eq 2 ] || usage
    verify "$2"
    ;;
  update)
    [ $# -eq 2 ] || usage
    update "$2"
    ;;
  *)
    usage
    ;;
esac
