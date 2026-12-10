#!/bin/sh
set -eu

[ $# -eq 1 ] || {
  printf 'check-release-base: usage: check-release-base.sh <version>\n' >&2
  exit 1
}
version=$1

previous="$(git describe --tags --abbrev=0 --match 'v*' 2> /dev/null || true)"
if [ -n "$previous" ]; then
  make check-platform-version PLATFORM_VERSION_BASE="$previous"
elif [ "$version" = "0.1.0" ]; then
  echo 'No earlier release tag: 0.1.0 is the first release.'
else
  echo "No earlier v* tag, but $version is not the first release 0.1.0" >&2
  exit 1
fi
