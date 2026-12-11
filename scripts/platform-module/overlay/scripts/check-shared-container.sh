#!/bin/sh
set -eu

fail() {
  printf 'check-shared-container: %s\n' "$1" >&2
  exit 1
}

[ $# -eq 1 ] || fail 'usage: check-shared-container.sh <dist directory>'
bridge="$1/hooks/use-service.js"
key='@vilnacrm/platform-module/di/container'

[ -f "$bridge" ] || fail "$bridge does not exist"
grep -Eq "from ['\"]${key}['\"]" "$bridge" ||
  fail "$bridge does not import $key, so it would not share the host's container"
if grep -q 'ContainerProvider' "$bridge"; then
  fail "$bridge carries its own ContainerProvider instead of importing $key"
fi
printf 'check-shared-container: %s imports %s\n' "$bridge" "$key"
