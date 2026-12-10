#!/bin/sh
set -eu

base_ref=${1:-origin/main}
levels="none patch minor major"
required=none
reasons=""

fail() {
  printf 'check-platform-version: %s\n' "$1" >&2
  exit 1
}

rank() {
  printf '%s\n' "$levels" | tr ' ' '\n' | grep -nx "$1" | cut -d: -f1
}

need() {
  if [ "$(rank "$1")" -gt "$(rank "$required")" ]; then
    required=$1
  fi
  reasons="$reasons$2|$1|$3
"
}

effective_level() {
  if [ "$base_major" -ne 0 ]; then
    printf '%s\n' "$1"
  elif [ "$1" = major ]; then
    printf 'minor\n'
  else
    printf 'patch\n'
  fi
}

zero_note() {
  if [ "$base_major" -ne 0 ]; then
    return 0
  fi
  case $1 in
    major) printf ' (breaking on 0.x)\n' ;;
    minor) printf ' (compatible on 0.x)\n' ;;
  esac
}

version_of() {
  node -e 'process.stdout.write(String(JSON.parse(require("fs").readFileSync(0, "utf8")).version))'
}

keys_of() {
  node -e 'const map = JSON.parse(require("fs").readFileSync(0, "utf8"));
if (typeof map !== "object" || map === null || Array.isArray(map)) process.exit(1);
Object.keys(map).forEach((k) => console.log(k))'
}

sorted_keys() {
  keys_of < "$1" > "$work/keys" || fail "$2 is not a valid JSON object"
  LC_ALL=C sort "$work/keys"
}

report_lines() {
  grep -v '^$' "$1" | LC_ALL=C sort
}

slug_of() {
  printf '%s\n' "$1" | sed 's|^\./||; s|/|-|g'
}

bump_between() {
  old_major=${1%%.*}; old_rest=${1#*.}; old_minor=${old_rest%%.*}; old_patch=${old_rest#*.}
  new_major=${2%%.*}; new_rest=${2#*.}; new_minor=${new_rest%%.*}; new_patch=${new_rest#*.}
  if [ "$new_major" -ne "$old_major" ]; then
    [ "$new_major" -gt "$old_major" ] && echo major || echo down
  elif [ "$new_minor" -ne "$old_minor" ]; then
    [ "$new_minor" -gt "$old_minor" ] && echo minor || echo down
  elif [ "$new_patch" -ne "$old_patch" ]; then
    [ "$new_patch" -gt "$old_patch" ] && echo patch || echo down
  else
    echo none
  fi
}

check_graduation() {
  if [ "$base_major" -ne 0 ] || [ "$head_major" -lt 1 ]; then
    return 0
  fi
  git log --format=%B "$merge_base..HEAD" > "$work/bodies"
  if ! grep -Fxq "Release-As: $head_version" "$work/bodies"; then
    fail "the version graduates from $base_version to $head_version without a trailer: \
add the line \"Release-As: $head_version\" to a commit in $merge_base..HEAD to declare \
the public API stable"
  fi
}

check_keys() {
  git show "$merge_base:config/source-exports.json" > "$work/base-exports" 2>/dev/null ||
    fail "cannot read config/source-exports.json at $merge_base"
  sorted_keys "$work/base-exports" "config/source-exports.json at $merge_base" \
    > "$work/base-keys"
  sorted_keys config/source-exports.json config/source-exports.json > "$work/head-keys"
  LC_ALL=C comm -23 "$work/base-keys" "$work/head-keys" | while read -r key; do
    printf 'exports key %s was removed or renamed|major\n' "$key"
  done >> "$work/findings"
  LC_ALL=C comm -13 "$work/base-keys" "$work/head-keys" | while read -r key; do
    printf 'exports key %s was added|minor\n' "$key"
  done >> "$work/findings"
}

check_reports() {
  LC_ALL=C comm -12 "$work/base-keys" "$work/head-keys" | while read -r key; do
    report="api/$(slug_of "$key").api.md"
    git show "$merge_base:$report" > "$work/base-report" 2>/dev/null || continue
    if [ ! -f "$report" ]; then
      printf 'the API report of %s was removed|major\n' "$key"
      continue
    fi
    cmp -s "$work/base-report" "$report" && continue
    report_lines "$work/base-report" > "$work/base-lines"
    report_lines "$report" > "$work/head-lines"
    if [ -n "$(LC_ALL=C comm -23 "$work/base-lines" "$work/head-lines")" ]; then
      printf 'the API report of %s narrows|major\n' "$key"
    else
      printf 'the API report of %s widens|minor\n' "$key"
    fi
  done >> "$work/findings"
}

check_commits() {
  git log --format='%s%n%b' "$merge_base..HEAD" > "$work/messages"
  if grep -Eq '^[a-z]+(\([^)]*\))?!:|^BREAKING[ -]CHANGE:' "$work/messages"; then
    printf 'a breaking-change commit|major\n'
  elif grep -Eq '^feat(\([^)]*\))?:' "$work/messages"; then
    printf 'a feat commit|minor\n'
  elif grep -Eq '^fix(\([^)]*\))?:' "$work/messages"; then
    printf 'a fix commit|patch\n'
  fi >> "$work/findings"
}

merge_base=$(git merge-base "$base_ref" HEAD 2>/dev/null) ||
  fail "no merge base between $base_ref and HEAD: fetch the full history (fetch-depth: 0) first"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
: > "$work/findings"

base_version=$(git show "$merge_base:package.json" | version_of)
head_version=$(version_of < package.json)
base_major=${base_version%%.*}
head_major=${head_version%%.*}
bump=$(bump_between "$base_version" "$head_version")
[ "$bump" != down ] || fail "the version went down from $base_version to $head_version"
check_graduation

check_keys
check_reports
check_commits

while IFS='|' read -r reason level; do
  need "$(effective_level "$level")" "$reason" "$(zero_note "$level")"
done < "$work/findings"

if [ "$(rank "$bump")" -lt "$(rank "$required")" ]; then
  printf '%s' "$reasons" | while IFS='|' read -r reason level note; do
    if [ "$(rank "$bump")" -lt "$(rank "$level")" ]; then
      printf 'check-platform-version: %s: requires a %s release%s, but %s → %s is a %s bump\n' \
        "$reason" "$level" "$note" "$base_version" "$head_version" "$bump" >&2
    fi
  done
  exit 1
fi

printf 'check-platform-version: %s → %s meets the required %s release\n' \
  "$base_version" "$head_version" "$required"
