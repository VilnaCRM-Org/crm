#!/bin/sh
set -eu

script_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
keep_list="$script_dir/keep.list"
moves_list="$script_dir/notifications-moves.list"
docs_tooling_list="$script_dir/docs-tooling.list"
overlay="$script_dir/overlay"
patches="$script_dir/patches"
installer="scripts/bootstrap/install-git-filter-repo.sh"

fail() {
  printf 'platform-module bootstrap: %s\n' "$1" >&2
  exit 1
}

usage() {
  fail "usage: bootstrap.sh <crm-repository> <target-directory> [<branch>] | --verify-history <repository> | --materialize-overlay <crm-root> <directory>"
}

require_inputs() {
  [ -f "$keep_list" ] || fail "no keep list at $keep_list"
  [ -f "$moves_list" ] || fail "no notifications moves list at $moves_list"
  [ -f "$docs_tooling_list" ] || fail "no docs tooling list at $docs_tooling_list"
  [ -d "$overlay" ] || fail "no overlay at $overlay"
}

require_filter_repo() {
  git filter-repo --version >/dev/null 2>&1 ||
    fail "git-filter-repo is not installed; run $installer first"
}

verify_history() {
  repository=$1
  paths=$(mktemp)
  git -C "$repository" log --all --name-only --format= >"$paths"
  awk -v keep="$keep_list" -v moves="$moves_list" '
    BEGIN {
      while ((getline line < keep) > 0) {
        if (line ~ /\/$/) { folders[++count] = line } else if (line != "") { files[line] = 1 }
      }
      while ((getline line < moves) > 0) { if (line != "") { moved[line] = 1 } }
    }
    $0 == "" || seen[$0]++ { next }
    /(modules|features)\/notifications/ { print "notifications path: " $0; bad = 1; next }
    $0 in moved { print "moved into the notifications module: " $0; bad = 1; next }
    $0 in files { next }
    {
      for (i = 1; i <= count; i++) { if (index($0, folders[i]) == 1) { next } }
      print "not in keep.list: " $0
      bad = 1
    }
    END { exit bad }
  ' "$paths" >&2 || {
    rm -f "$paths"
    fail "the filtered history of $repository holds a path that must not travel"
  }
  rm -f "$paths"
}

patched_file() {
  sed -n 's|^+++ b/||p' "$1" | head -n 1
}

materialize_overlay() {
  base=$1
  out=$2
  [ -d "$overlay" ] || fail "no overlay at $overlay"
  mkdir -p "$out"
  cp -R "$overlay/." "$out/"
  for patch in "$patches"/*.patch; do
    [ -f "$patch" ] || continue
    file=$(patched_file "$patch")
    [ -n "$file" ] && [ -f "$base/$file" ] || fail "$(basename "$patch") names no base file"
    if [ "$base" != "$out" ]; then
      mkdir -p "$(dirname "$out/$file")"
      cp "$base/$file" "$out/$file"
    fi
    (cd "$out" && git apply "$patch") || fail "$(basename "$patch") does not apply to $file"
  done
}

hold_docs_tooling() {
  from=$1
  holding=$2
  while IFS= read -r file; do
    [ -n "$file" ] || continue
    [ -f "$from/$file" ] || fail "docs tooling file $file is not in the source tree"
    mkdir -p "$holding/$(dirname "$file")"
    cp "$from/$file" "$holding/$file"
  done < "$docs_tooling_list"
}

apply_overlay() {
  target=$1
  holding=$2
  git -C "$target" rm -q src/package.json
  materialize_overlay "$target" "$target"
  cp -R "$holding/." "$target/"
  git -C "$target" add -A
  git -C "$target" commit -q -m "chore(#419): apply the platform-module overlay"
}

discard_partial() {
  [ -z "$2" ] || rm -rf "$2"
  [ "$ready" = yes ] || rm -rf "$1"
}

bootstrap() {
  source_repository=$1
  target=$2
  branch=${3:-}
  require_inputs
  require_filter_repo
  [ ! -e "$target" ] || fail "$target already exists"
  if [ -n "$branch" ]; then
    git clone -q --no-local --single-branch --branch "$branch" "$source_repository" "$target"
  else
    git clone -q --no-local --single-branch "$source_repository" "$target"
  fi
  ready=no
  holding=
  trap 'discard_partial "$target" "$holding"' EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM
  holding=$(mktemp -d)
  hold_docs_tooling "$target" "$holding"
  git -C "$target" filter-repo --force --quiet --paths-from-file "$keep_list"
  verify_history "$target"
  git -C "$target" filter-repo --force --quiet --path-rename src/platform/:src/
  apply_overlay "$target" "$holding"
  ready=yes
  printf 'platform-module bootstrap: %s is ready\n' "$target"
}

case "${1:-}" in
  --materialize-overlay)
    [ $# -eq 3 ] || usage
    crm_root=$(CDPATH='' cd -- "$2" && pwd)
    overlay="$crm_root/scripts/platform-module/overlay"
    patches="$crm_root/scripts/platform-module/patches"
    materialize_overlay "$crm_root" "$3"
    ;;
  --verify-history)
    [ $# -eq 2 ] || usage
    require_inputs
    verify_history "$2"
    ;;
  '')
    usage
    ;;
  *)
    [ $# -ge 2 ] && [ $# -le 3 ] || usage
    bootstrap "$@"
    ;;
esac
