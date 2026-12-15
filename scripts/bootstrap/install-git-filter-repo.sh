#!/bin/sh
set -eu

version=2.47.0
sha256=4662cbe5918196a9f1b5b3e1211a32e61cff1812419c21df4f47c5439f09e902
asset="git-filter-repo-${version}.tar.xz"
url="https://github.com/newren/git-filter-repo/releases/download/v${version}/${asset}"
prefix="${GIT_FILTER_REPO_PREFIX:-$HOME/.local}"
archive="${GIT_FILTER_REPO_ARCHIVE:-}"

fail() {
  printf 'install-git-filter-repo: %s\n' "$1" >&2
  exit 1
}

if command -v sha256sum >/dev/null 2>&1; then
  checker=sha256sum
elif command -v shasum >/dev/null 2>&1; then
  checker=shasum
else
  fail "neither sha256sum nor shasum is installed, so $asset cannot be verified"
fi

sha256_check() {
  if [ "$checker" = shasum ]; then
    shasum -a 256 -c -
  else
    sha256sum -c -
  fi
}

workdir=$(mktemp -d)
trap 'rm -rf "$workdir"' EXIT

if [ -n "$archive" ]; then
  [ -f "$archive" ] || fail "no archive at $archive"
  cp "$archive" "$workdir/$asset"
else
  curl --retry 5 --retry-delay 2 -fsSL -o "$workdir/$asset" "$url" ||
    fail "could not download $url; set GIT_FILTER_REPO_ARCHIVE to a downloaded copy of it"
fi

printf '%s  %s\n' "$sha256" "$workdir/$asset" | sha256_check >/dev/null 2>&1 ||
  fail "$asset does not match the pinned sha256 $sha256"

tar -xJf "$workdir/$asset" -C "$workdir"
install -d "$prefix/bin"
install -m 0755 "$workdir/git-filter-repo-${version}/git-filter-repo" "$prefix/bin/git-filter-repo"
printf 'install-git-filter-repo: installed git-filter-repo %s into %s/bin\n' "$version" "$prefix"
