#!/bin/sh
set -eu

root=$(pwd)
fixtures="$root/tests/fixtures/gates"
work=$(mktemp -d)
tree="$work/tree"

fail() {
  printf 'gate-fixtures: %s\n' "$1" >&2
  exit 1
}

cleanup() {
  git -C "$root" worktree remove --force "$tree" >/dev/null 2>&1 || true
  rm -rf "$work"
}

trap cleanup EXIT INT TERM

[ $# -gt 0 ] || fail "usage: run-gate-fixtures.sh <family>=<make target>..."

link_dependencies() {
  mkdir "$tree/node_modules"
  for entry in "$root"/node_modules/* "$root"/node_modules/.bin; do
    [ -e "$entry" ] && ln -s "$entry" "$tree/node_modules/"
  done
}

place_fixture() {
  dir=$1
  (cd "$dir" && find . -type f ! -name setup.sh ! -name make.args ! -name target) |
    while read -r file; do
      relative=${file#./}
      destination="$tree/${relative%.fixture}"
      mkdir -p "$(dirname "$destination")"
      cp "$dir/$relative" "$destination"
    done
}

prepare_tree() {
  dir=$1
  git -C "$root" worktree add -q --detach "$tree" HEAD
  link_dependencies
  place_fixture "$dir"
  if [ -f "$dir/setup.sh" ]; then
    (cd "$tree" && sh "$dir/setup.sh") || fail "$dir: the fixture setup failed"
  fi
}

run_gate() {
  dir=$1
  target=$2
  args=""
  [ ! -f "$dir/make.args" ] || args=$(tr '\n' ' ' < "$dir/make.args")
  (cd "$tree" && make "$target" $args) > "$work/gate.log" 2>&1
}

cases_of() {
  family_dir=$1
  found=$(find "$family_dir" -mindepth 1 -maxdepth 1 -type d -name 'case-*' | LC_ALL=C sort)
  if [ -n "$found" ]; then printf '%s\n' "$found"; else printf '%s\n' "$family_dir"; fi
}

held=""
count=0
for pair in "$@"; do
  family=${pair%%=*}
  family_target=${pair#*=}
  [ -n "$family" ] && [ -n "$family_target" ] && [ "$family" != "$pair" ] || fail "malformed pair: $pair"
  [ -d "$fixtures/$family" ] || fail "$family has no fixture directory"
  for dir in $(cases_of "$fixtures/$family"); do
    label=$family
    [ "$dir" = "$fixtures/$family" ] || label="$family/$(basename "$dir")"
    target=$family_target
    [ ! -f "$dir/target" ] || target=$(cat "$dir/target")
    prepare_tree "$dir"
    if run_gate "$dir" "$target"; then
      printf 'gate-fixtures: %s (make %s) passed its must-fail fixture\n' "$label" "$target" >&2
      cat "$work/gate.log" >&2
      held="$held $label"
    else
      printf 'gate-fixtures: %s (make %s) failed on its fixture, as it must\n' "$label" "$target"
    fi
    count=$((count + 1))
    git -C "$root" worktree remove --force "$tree"
  done
done

[ -z "$held" ] || fail "these gates passed a must-fail fixture:$held"
printf 'gate-fixtures: every gate failed on its own fixture (%s cases)\n' "$count"
