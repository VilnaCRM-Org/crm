#!/usr/bin/env bats
#
# Coverage for scripts/ci/check-deployed-site.mjs (S18.7, S18.8): a release whose shell, files,
# headers, runtime config or version are wrong must block the serve, and a canary that answers
# from two versions must read as void, not as a pass or a failure of the site. The origin is a real
# HTTP server (tests/fixtures/deployed-site/deployed-site-origin.mjs) that records every method it receives.

load './test_helper.bash'

SCRIPT="$PROJECT_ROOT/scripts/ci/check-deployed-site.mjs"
FIXTURES="$PROJECT_ROOT/tests/fixtures/deployed-site"
COMMIT='614bbbbad2bbdd795c3b65b90de4329ab94720c6'
OTHER='0123456789abcdef0123456789abcdef01234567'

setup() {
  ORIGIN_PID=''
  METHODS="$BATS_TEST_TMPDIR/methods.log"
  : > "$METHODS"
}

teardown() {
  if [ -n "${PREVIOUS_PID:-}" ]; then
    kill "$PREVIOUS_PID" 2> /dev/null || true
    wait "$PREVIOUS_PID" 2> /dev/null || true
  fi
  if [ -n "$ORIGIN_PID" ]; then
    kill "$ORIGIN_PID" 2> /dev/null || true
    wait "$ORIGIN_PID" 2> /dev/null || true
  fi
}

# A jq filter for a shell that is right but not the one of the fixture: without the hash of that one.
OTHER_SHELL='.["/version.json"].body |= (fromjson | del(.indexSha256) | tojson)'

# Serves the healthy site of $1 (test or prod) changed by the jq filter $2, then runs the check
# with the remaining arguments after `--env $1`.
check_site() {
  local environment="$1" filter="$2" config="$BATS_TEST_TMPDIR/site.json" log="$BATS_TEST_TMPDIR/origin.log" port=''
  shift 2
  node "$FIXTURES/deployed-site-healthy.mjs" "$environment" "$COMMIT" | jq "$filter" > "$config"
  node "$FIXTURES/deployed-site-origin.mjs" "$config" "$METHODS" > "$log" 2>&1 &
  ORIGIN_PID=$!
  for _ in $(seq 1 50); do
    port="$(sed -n 's/^PORT=//p' "$log" | head -n 1)"
    [ -n "$port" ] && break
    sleep 0.1
  done
  [ -n "$port" ]
  run node "$SCRIPT" "http://127.0.0.1:${port}" --env "$environment" --samples 3 --timeout 3000 "$@"
}

@test "passes on a healthy test site, with GET and HEAD only" {
  check_site test '.' --commit "$COMMIT"
  [ "$status" -eq 0 ]
  assert_output_contains "PASS http://127.0.0.1:"
  assert_output_contains 'names the expected commit 614bbbbad2bb'
  [ -s "$METHODS" ]
  [ -z "$(cut -d' ' -f1 "$METHODS" | sort -u | grep -vxE 'GET|HEAD')" ]
}

@test "passes on a healthy prod site, which has no robots header" {
  check_site prod '.' --commit "$COMMIT"
  [ "$status" -eq 0 ]
}

@test "passes without a commit and says that none was compared" {
  check_site test '.'
  [ "$status" -eq 0 ]
  assert_output_contains 'no commit given to compare'
}

@test "blocks on another commit than the given one" {
  check_site test '.' --commit "$OTHER"
  [ "$status" -eq 1 ]
  assert_output_contains "names $COMMIT, expected $OTHER"
}

@test "blocks on a runtime config that is not an object" {
  local value
  for value in null false 0 '""' '[]'; do
    check_site test ".[\"/runtime-config.js\"].body = \"document.getElementById(\\\"app-runtime-config\\\").textContent = \" + ($(jq -n --arg value "$value" '$value | tojson')) + \";\""
    kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
    [ "$status" -eq 1 ]
    assert_output_contains 'FAIL /runtime-config.js: the runtime config is not an object'
  done
}

@test "is void, not failed, while two versions answer" {
  check_site test ".[\"/version.json\"].bodies = ([{commit: \"$COMMIT\"}, {commit: \"$OTHER\"}] | map(tojson)) | del(.[\"/version.json\"].body)" --commit "$COMMIT"
  [ "$status" -eq 3 ]
  assert_output_contains 'VOID two commits answered'
  assert_output_contains 'a rollout is running'
  [[ "$output" != *FAIL* ]]
}

@test "is void when the version changes during the run" {
  # Three answers of the expected commit, then the others: the first sample is clean, the last is not.
  check_site test ".[\"/version.json\"].bodies = (([range(0; 3)] | map({commit: \"$COMMIT\"} | tojson)) + ([range(0; 3)] | map({commit: \"$OTHER\"} | tojson))) | del(.[\"/version.json\"].body)" --commit "$COMMIT"
  [ "$status" -eq 3 ]
  assert_output_contains 'VOID the version changed during the run'
}

@test "blocks on a version that Cloudflare could keep" {
  check_site test '.["/version.json"].headers["cache-control"] = "public, max-age=60"'
  [ "$status" -eq 1 ]
  assert_output_contains '/version.json: expected 200'
}

@test "a refusal by Cloudflare fails the check and is named as one" {
  local ray='"cf-ray": "a7027e7a4e282dcd-IAD"' refused
  for refused in \
    "{status: 403, headers: {$ray}}" \
    "{status: 429, headers: {$ray}}" \
    "{status: 503, headers: {$ray, \"cf-mitigated\": \"challenge\", \"cf-cache-status\": \"DYNAMIC\"}}"; do
    check_site prod ".[\"/version.json\"] = $refused"
    kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
    [ "$status" -eq 1 ]
    assert_output_contains 'FAIL Cloudflare refused this check: '
    assert_output_contains 'cf-ray "a7027e7a4e282dcd-IAD"'
    [[ "$output" != *'expected 200'* ]]
  done
  assert_output_contains 'cf-mitigated "challenge"'
}

@test "a refusal by Cloudflare does not hide a failure of the site" {
  check_site prod '.["/version.json"] = {answers: [
    {status: 403, headers: {"cf-ray": "a7027e7a4e282dcd-IAD"}},
    {status: 500, headers: {"cf-ray": "a7027e7a4e282dce-IAD", "cf-cache-status": "DYNAMIC"}},
    {status: 403, headers: {"cf-ray": "a7027e7a4e282dcf-IAD"}}]}'
  [ "$status" -eq 1 ]
  assert_output_contains 'FAIL /version.json: expected 200, JSON with a 40-character commit and no-store, got 500'
  [[ "$output" != *'Cloudflare refused'* ]]
}

@test "a header of a refusal cannot write a command of the runner" {
  check_site prod '.["/version.json"] = {status: 403, headers: {"cf-mitigated": "##[error]x ::error::y"}}'
  [ "$status" -eq 1 ]
  assert_output_contains 'FAIL Cloudflare refused this check: 403 to /version.json, cf-mitigated "# #[error]x ::error::y"'
  [[ "$output" != *'##['* ]]
}

@test "a 403 of the site itself is not blamed on Cloudflare" {
  local headers
  for headers in '{}' '{"cf-ray": "a7027e7a4e282dcd-IAD", "cf-cache-status": "DYNAMIC"}'; do
    check_site prod ".[\"/version.json\"] = {status: 403, headers: $headers}"
    kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
    [ "$status" -eq 1 ]
    assert_output_contains 'FAIL /version.json: expected 200'
    [[ "$output" != *'Cloudflare refused'* ]]
  done
}

@test "blocks on an app route that answers another document than the shell" {
  check_site test '.["/sign-in"] = {headers: .["/"].headers, body: "<html>other</html>"}'
  [ "$status" -eq 1 ]
  assert_output_contains '/sign-in: the document differs from the shell of /'
}

# The filter that puts the script of Cloudflare into the shell of every route, as prod serves it. Each
# answer of /, and each route, has its own request id. $1 changes the text of /sign-in after that.
cloudflare_site() {
  jq -rn --rawfile script "$FIXTURES/cloudflare-script.html" --arg change "$1" '
    ($script | rtrimstr("\n") | tojson) as $text
    | "def ray($id): \($text) | gsub(\"a6fa5438da83e90c\"; $id);
       def with($id): .body |= sub(\"</body>\"; ray($id) + \"</body>\");
       .[\"/\"] |= with(\"a6fa5438da83e90c\")
       | .[\"/sign-in\"] |= with(\"a6fa543d4d242dc9\")
       | .[\"/boards\"] |= with(\"0123456789abcdef\")
       | .[\"$fallback\"] |= with(\"fedcba9876543210\")
       | .[\"/sign-in\"].body |= (\($change))"'
}

@test "passes when only the request id of the Cloudflare script differs between the pages" {
  check_site prod "$(cloudflare_site '.')" --commit "$COMMIT"
  [ "$status" -eq 0 ]
  assert_output_contains 'ok   /sign-in answers the shell'
}

@test "blocks on any other change of the page beside the Cloudflare script" {
  local change
  for change in \
    'sub("</body>"; "<script>alert(1)</script></body>")' \
    'sub("</head>"; "<script>window.x=1</script></head>")' \
    'sub("a.height=1"; "a.height=2")' \
    'sub("/cdn-cgi/challenge-platform/"; "//evil.example/cdn-cgi/challenge-platform/")' \
    'sub("ray=a6fa543d4d242dc9"; "ray=0000000000000000")' \
    'gsub("a6fa543d4d242dc9"; "A6FA543D")' \
    "sub(\"t:'[^']*'\"; \"t:'';alert(1);//'\")" \
    'sub("(?<s><script>[(]function.*</script>)</body>"; .s + .s + "</body>")' \
    'sub("(?<s><script>[(]function.*</script>)</body>"; .s + " </body>")' \
    'sub("(?<h></head>.*)(?<s><script>[(]function.*</script>)</body>"; .s + .h + "</body>"; "s")'; do
    check_site prod "$(cloudflare_site "$change")"
    kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
    [ "$status" -eq 1 ] || { echo "passed with: $change" >&2; return 1; }
    assert_output_contains '/sign-in: the document differs from the shell of /'
  done
}

@test "blocks on the Cloudflare script behind a Service, where no Cloudflare is" {
  check_site prod "$(cloudflare_site '.')" --direct
  [ "$status" -eq 1 ]
  assert_output_contains '/sign-in: the document differs from the shell of /'
}

@test "compares the shell with the SHA-256 that the release names" {
  check_site test '.'
  [ "$status" -eq 0 ]
  assert_output_contains 'ok   the shell has the SHA-256 that /version.json names'
}

@test "passes on the same shell with the Cloudflare script and with letters beyond ASCII" {
  local body='.["/"].body | sub("</body>"; "<p>Вхід</p></body>")' hash
  hash="$(node "$FIXTURES/deployed-site-healthy.mjs" prod "$COMMIT" | jq -rj "$body" | sha256sum | cut -d' ' -f1)"
  check_site prod "map_values(if (.body // \"\" | contains(\"</body>\")) then .body |= sub(\"</body>\"; \"<p>Вхід</p></body>\") else . end)
    | .[\"/version.json\"].body = ({commit: \"$COMMIT\", indexSha256: \"$hash\"} | tojson)
    | $(cloudflare_site '.')"
  echo "$output"
  [ "$status" -eq 0 ]
  assert_output_contains 'ok   the shell has the SHA-256'
}

@test "blocks when every route answers the same shell, but not the one of the release" {
  check_site test 'map_values(if (.body // "" | contains("</body>")) then .body |= sub("</head>"; "<script>window.x=1</script></head>") else . end)'
  [ "$status" -eq 1 ]
  assert_output_contains 'ok   /sign-in answers the shell'
  assert_output_contains 'FAIL the SHA-256 of the shell is '
}

@test "blocks on an indexSha256 that is empty or no hash" {
  local value
  for value in '""' null '"sha256"'; do
    check_site test ".[\"/version.json\"].body |= (fromjson | .indexSha256 = $value | tojson)"
    kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
    [ "$status" -eq 1 ]
    assert_output_contains 'FAIL the SHA-256 of the shell is '
  done
}

@test "says that nothing was compared for an image without the indexSha256" {
  check_site test '.["/version.json"].body |= (fromjson | del(.indexSha256) | tojson)'
  [ "$status" -eq 0 ]
  assert_output_contains 'names no indexSha256: the image is older than the field'
}

@test "blocks when the answer that should name the indexSha256 is an error" {
  # Three samples come first, so the fourth answer is the one that the hash is read from.
  check_site test '.["/version.json"] as $good | .["/version.json"] = {answers:
    [$good, $good, $good, ($good | .status = 503), $good, $good, $good, $good]}' --samples 3
  [ "$status" -eq 1 ]
  assert_output_contains 'FAIL /version.json: expected 200'
  [[ "$output" != *'older than the field'* ]]
}

# Serves the previous release, whose shell names other files, changed by the jq filter $1.
previous_site() {
  local config="$BATS_TEST_TMPDIR/previous.json" log="$BATS_TEST_TMPDIR/previous.log" port=''
  node "$FIXTURES/deployed-site-healthy.mjs" prod "$OTHER" |
    jq 'walk(if type == "string" then gsub("abc12345"; "old67890") else . end)' | jq "$1" > "$config.shell"
  # The hash of its own shell, unless $2 is given instead; `none` leaves the field out.
  jq --arg hash "${2:-$(jq -rj '.["/"].body' "$config.shell" | sha256sum | cut -d' ' -f1)}" \
    'if .["/version.json"] then .["/version.json"].body |= (fromjson
      | if $hash == "none" then del(.indexSha256) else .indexSha256 = $hash end | tojson) else . end' \
    "$config.shell" > "$config"
  node "$FIXTURES/deployed-site-origin.mjs" "$config" > "$log" 2>&1 &
  PREVIOUS_PID=$!
  for _ in $(seq 1 50); do
    port="$(sed -n 's/^PORT=//p' "$log" | head -n 1)"
    [ -n "$port" ] && break
    sleep 0.1
  done
  [ -n "$port" ]
  PREVIOUS="http://127.0.0.1:${port}"
}

KEEPS_PREVIOUS='.["/static/js/index.old67890.js"] = .["/static/js/index.abc12345.js"]
  | .["/static/css/index.old67890.css"] = .["/static/css/index.abc12345.css"]'

@test "passes when the site still has the files that the previous release names" {
  previous_site '.'
  check_site test "$KEEPS_PREVIOUS" --previous "$PREVIOUS/"
  [ "$status" -eq 0 ]
  assert_output_contains 'ok   /static/js/index.old67890.js of the previous release answers'
  assert_output_contains 'ok   /static/css/index.old67890.css of the previous release answers'
  [[ "$output" != *'its shell was not compared'* ]]
}

@test "asks for a file of the previous release at an address that no cache can hold yet" {
  local first second
  previous_site '.'
  check_site test "$KEEPS_PREVIOUS" --previous "$PREVIOUS"
  [ "$status" -eq 0 ]
  first="$(grep -oE 'GET /static/js/index\.old67890\.js\?retained=[0-9a-f]{12}$' "$METHODS")"
  kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  : > "$METHODS"
  check_site test "$KEEPS_PREVIOUS" --previous "$PREVIOUS"
  second="$(grep -oE 'GET /static/js/index\.old67890\.js\?retained=[0-9a-f]{12}$' "$METHODS")"
  [ -n "$first" ] && [ -n "$second" ] && [ "$first" != "$second" ]
  run grep -E 'old67890\.(js|css)$' "$METHODS"
  [ "$status" -ne 0 ]
}

@test "asks another address when it repeats a request whose address is a function" {
  run node --input-type=module -e "
    import { client } from '$PROJECT_ROOT/scripts/ci/deployed-site/http.mjs';
    const asked = [];
    globalThis.fetch = async (url) => {
      asked.push(url);
      if (asked.length === 1) throw new Error('reset');
      return new Response('ok');
    };
    let turn = 0;
    await client({ origin: 'http://x', timeout: 1000 })('GET', () => '/a?' + (turn += 1));
    console.log(asked.join(' '));"
  [ "$status" -eq 0 ]
  [ "$output" = 'http://x/a?1 http://x/a?2' ]
}

@test "blocks on a file of the previous release that Cloudflare answers from its cache" {
  local state
  previous_site '.'
  for state in HIT STALE UPDATING; do
    check_site test "$KEEPS_PREVIOUS
      | .[\"/static/js/index.old67890.js\"].headers[\"cf-cache-status\"] = \"$state\"" --previous "$PREVIOUS"
    kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
    [ "$status" -eq 1 ] || { echo "passed with: $state" >&2; return 1; }
    assert_output_contains 'the answer came from the Cloudflare cache, not the site'
  done

  # Only the answer to HEAD comes from the cache.
  check_site test "$KEEPS_PREVIOUS | .[\"/static/js/index.old67890.js\"] |=
    (.head = {headers: (.headers + {\"cf-cache-status\": \"HIT\"})})" --previous "$PREVIOUS"
  [ "$status" -eq 1 ]
  assert_output_contains 'the answer came from the Cloudflare cache, not the site'
}

@test "says that the shell of a previous release without the indexSha256 was not compared" {
  previous_site '.' none
  check_site test "$KEEPS_PREVIOUS" --previous "$PREVIOUS"
  [ "$status" -eq 0 ]
  assert_output_contains 'names no indexSha256, so its shell was not compared'
}

@test "blocks when a file of the previous release is gone, empty, the shell or not immutable" {
  local broken
  previous_site '.'
  for broken in 'del(.["/static/js/index.old67890.js"])' \
    '.["/static/js/index.old67890.js"].body = ""' \
    '.["/static/js/index.old67890.js"] = .["/"]' \
    '.["/static/js/index.old67890.js"].headers["cache-control"] = "no-cache"'; do
    check_site test "$KEEPS_PREVIOUS | $broken" --previous "$PREVIOUS"
    kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
    [ "$status" -eq 1 ] || { echo "passed with: $broken" >&2; return 1; }
    assert_output_contains 'FAIL /static/js/index.old67890.js of the previous release: '
  done
}

@test "blocks when the previous site does not answer or names no file" {
  local broken
  for broken in '.["/"].status = 503' '.["/"].body = "<html></html>"'; do
    previous_site "$broken"
    check_site test "$KEEPS_PREVIOUS" --previous "$PREVIOUS"
    kill "$ORIGIN_PID" "$PREVIOUS_PID"; wait "$ORIGIN_PID" "$PREVIOUS_PID" 2> /dev/null || true
    [ "$status" -eq 1 ] || { echo "passed with: $broken" >&2; return 1; }
    assert_output_contains "FAIL the previous release at $PREVIOUS"
  done
}

@test "blocks when the previous site serves the same commit, or does not say which" {
  previous_site ".[\"/version.json\"].body |= sub(\"$OTHER\"; \"$COMMIT\")"
  check_site test "$KEEPS_PREVIOUS" --previous "$PREVIOUS"
  [ "$status" -eq 1 ]
  assert_output_contains 'it serves the same commit, so nothing can be compared'
  kill "$ORIGIN_PID" "$PREVIOUS_PID"; wait "$ORIGIN_PID" "$PREVIOUS_PID" 2> /dev/null || true

  previous_site 'del(.["/version.json"])'
  check_site test "$KEEPS_PREVIOUS" --previous "$PREVIOUS"
  [ "$status" -eq 1 ]
  assert_output_contains "FAIL the previous release at $PREVIOUS: /version.json: expected 200"
}

@test "blocks when the previous site answers with the shell of another release than it names" {
  previous_site '.' "$(printf other | sha256sum | cut -d' ' -f1)"
  check_site test "$KEEPS_PREVIOUS" --previous "$PREVIOUS"
  [ "$status" -eq 1 ]
  assert_output_contains "FAIL the previous release at $PREVIOUS: the SHA-256 of the shell is "
}

@test "is void when only the answer with the indexSha256 comes from another release" {
  check_site test ".[\"/version.json\"] as \$good
    | (\$good | .body = ({commit: \"$OTHER\", indexSha256: \"x\"} | tojson)) as \$other
    | .[\"/version.json\"] = {answers: [\$good, \$good, \$good, \$other, \$good, \$good, \$good]}" --samples 3
  [ "$status" -eq 3 ]
  [[ "$output" != *FAIL* ]]
}

@test "refuses a previous site that is no address or has a path" {
  local value
  for value in app.vilnacrm.com ftp://app.vilnacrm.com https://app.vilnacrm.com/sign-in 'https://app.vilnacrm.com/?a=1'; do
    run node "$SCRIPT" http://127.0.0.1:9 --env test --previous "$value"
    [ "$status" -eq 2 ]
    assert_output_contains '--previous must be the address of a site, without a path'
  done
}

@test "blocks on an app route that is a 404" {
  check_site test '.["/settings"] = {status: 404, headers: .["/"].headers, body: "x"}'
  [ "$status" -eq 1 ]
  assert_output_contains '/settings: expected 200, got 404'
}

@test "blocks on a script that answers with the shell" {
  check_site test '.["/static/js/index.abc12345.js"] = .["/"]'
  [ "$status" -eq 1 ]
  assert_output_contains '/static/js/index.abc12345.js:'
  assert_output_contains 'the answer is HTML'
}

@test "blocks on a style with the type of a script, and on a missing file that the shell names" {
  check_site test '.["/static/css/index.abc12345.css"].headers["content-type"] = "text/javascript"
    | del(.["/favicon.ico"])'
  [ "$status" -eq 1 ]
  assert_output_contains '/static/css/index.abc12345.css: type "text/javascript"'
  assert_output_contains '/favicon.ico: expected 200, got 404'
}

@test "blocks on a hashed file that is not immutable and on an empty one" {
  check_site test '.["/static/js/index.abc12345.js"].headers["cache-control"] = "no-cache"
    | .["/static/css/index.abc12345.css"].body = ""'
  [ "$status" -eq 1 ]
  assert_output_contains 'is not immutable for a year'
  assert_output_contains 'empty body'
}

@test "blocks on a missing hashed file that answers 200 with the shell" {
  check_site test '.["$missing"] = .["/"] | .["$fallback"] = .["/"]'
  [ "$status" -eq 1 ]
  assert_output_contains 'first answer is 200, not 404'
  assert_output_contains 'first answer is the shell'
}

@test "blocks on a missing hashed file that is cached for a year" {
  check_site test '.["$missing"].headers["cache-control"] = "public, max-age=31536000, immutable"'
  [ "$status" -eq 1 ]
  assert_output_contains 'which may be stored'
}

@test "blocks on a missing hashed file that Cloudflare answers from its cache" {
  check_site test '.["$missing"].headers["cf-cache-status"] = "HIT"'
  [ "$status" -eq 1 ]
  assert_output_contains 'came from the Cloudflare cache'
}

@test "blocks on a missing hashed file with no cache header at all" {
  check_site test 'del(.["$missing"].headers["cache-control"])'
  [ "$status" -eq 1 ]
  assert_output_contains 'which may be stored'
}

@test "blocks on a policy that names a local address, in connect-src or in img-src" {
  check_site test '.["/"].headers["content-security-policy"] |= sub("(?<a>connect-src [^;]*)"; "\(.a) http://localhost:8080")'
  [ "$status" -eq 1 ]
  assert_output_contains 'the policy names a local address'
  assert_output_contains '/: connect-src is'
  kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  check_site test '.["/"].headers["content-security-policy"] |= sub("(?<a>img-src [^;]*)"; "\(.a) http://127.0.0.1:9000")'
  [ "$status" -eq 1 ]
  assert_output_contains 'the policy names a local address'
}

@test "blocks on a policy that repeats a directive" {
  check_site test '.["/"].headers["content-security-policy"] += "; connect-src https://evil.example"'
  [ "$status" -eq 1 ]
  assert_output_contains 'the policy repeats connect-src'
}

@test "blocks on a policy that lacks an origin of the runtime config" {
  check_site test '.["/"].headers["content-security-policy"] |= gsub(" https://api.vilnacrmtest.com/api/graphql"; "")
    | .["/"].headers["content-security-policy"] |= sub("connect-src '"'"'self'"'"' https://api.vilnacrmtest.com"; "connect-src '"'"'self'"'"'")'
  [ "$status" -eq 1 ]
  assert_output_contains '/: connect-src is'
}

@test "blocks on a missing security header" {
  check_site test 'del(.["/"].headers["strict-transport-security"])'
  [ "$status" -eq 1 ]
  assert_output_contains 'strict-transport-security is ""'
}

@test "blocks on a test site that can be indexed, and on a prod site that cannot" {
  check_site test 'del(.["/"].headers["x-robots-tag"])'
  [ "$status" -eq 1 ]
  assert_output_contains 'test must send X-Robots-Tag: noindex'
  kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  check_site prod '.["/"].headers["x-robots-tag"] = "noindex"'
  [ "$status" -eq 1 ]
  assert_output_contains 'prod must not send X-Robots-Tag'
}

@test "blocks on a page that lets a browser revalidate against an older release" {
  check_site test '.["/"].headers["last-modified"] = "Wed, 21 Oct 2026 07:28:00 GMT"'
  [ "$status" -eq 1 ]
  assert_output_contains 'Last-Modified must be removed'
}

@test "blocks on a shell that browsers may reuse without asking" {
  check_site test '.["/"].headers["cache-control"] = "public, max-age=3600"'
  [ "$status" -eq 1 ]
  assert_output_contains 'lets it be reused unchecked'
}

@test "blocks when the runtime config is missing" {
  check_site test 'del(.["/runtime-config.js"]) | .["$missing"].status = 404'
  [ "$status" -eq 1 ]
  assert_output_contains '/runtime-config.js: expected 200, got 404'
}

@test "blocks when the runtime config answers with the shell, as HTML with status 200" {
  check_site test '.["/runtime-config.js"] = .["/"]'
  [ "$status" -eq 1 ]
  assert_output_contains '/runtime-config.js: expected a JavaScript type'
}

@test "blocks on a runtime config that is cached or not the generated script" {
  check_site test '.["/runtime-config.js"].headers["cache-control"] = "max-age=60" | .["/runtime-config.js"].body = "alert(1)"'
  [ "$status" -eq 1 ]
  assert_output_contains '/runtime-config.js: expected no-store'
  assert_output_contains 'not the generated script'
}

@test "blocks on a runtime config with a local, clear-text, foreign or unknown value" {
  check_site test '.["/runtime-config.js"].body = "document.getElementById(\"app-runtime-config\").textContent = \"{\\\"apiBaseUrl\\\":\\\"http://localhost:8080\\\",\\\"graphqlUrl\\\":\\\"https://api.vilnacrm.com/api/graphql\\\",\\\"notificationEventsUrl\\\":\\\"https://api.vilnacrmtest.com\\\",\\\"flags\\\":{\\\"x\\\":\\\"yes\\\"},\\\"extra\\\":1}\";"'
  [ "$status" -eq 1 ]
  assert_output_contains 'apiBaseUrl must use https'
  assert_output_contains 'apiBaseUrl names a local address'
  assert_output_contains 'graphqlUrl must be a host of vilnacrmtest.com'
  assert_output_contains 'flag x must be true or false'
  assert_output_contains 'unknown key: extra'
}

@test "blocks on a runtime config of the other environment" {
  check_site prod '.["/runtime-config.js"].body |= gsub("vilnacrm\\.com"; "vilnacrmtest.com")'
  [ "$status" -eq 1 ]
  assert_output_contains 'must be a host of vilnacrm.com'
}

@test "blocks on a shell that never loads the runtime config, or loads it after the bundle" {
  check_site test '.["/"].body |= sub("<script src=\"/runtime-config.js\"></script>"; "")'
  [ "$status" -eq 1 ]
  assert_output_contains 'does not load /runtime-config.js'
  kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  check_site test '.["/"].body |= (sub("<script src=\"/runtime-config.js\"></script>"; "") | sub("</head>"; "<script src=\"/runtime-config.js\"></script></head>"))'
  [ "$status" -eq 1 ]
  assert_output_contains 'must come before the first script under /static/'
}

@test "blocks on a shell without a script under /static/" {
  check_site test '.["/"].body |= sub("<script defer src=\"/static/js/index.abc12345.js\"></script>"; "")'
  [ "$status" -eq 1 ]
  assert_output_contains 'names no script under /static/'
}

@test "checks /sign-in/ with the trailing slash by default" {
  check_site test '.'
  [ "$status" -eq 0 ]
  assert_output_contains '/sign-in/ answers the shell'
}

@test "passes an unknown address that answers 404 with the shell, and does not compare its bytes" {
  check_site test '.["$fallback"].body += " "'
  [ "$status" -eq 0 ]
  assert_output_contains '/no/such/route-<random> answers 404 with the shell'
}

@test "blocks on an unknown address that answers 200, 404 being what the image sends" {
  check_site test '.["$fallback"].status = 200'
  [ "$status" -eq 1 ]
  assert_output_contains '/no/such/route-<random>: expected 404, got 200'
}

@test "blocks on an unknown address that has no route headers or can be reused unchecked" {
  check_site test 'del(.["$fallback"].headers["content-security-policy"]) | .["$fallback"].headers["cache-control"] = "public, max-age=3600"'
  [ "$status" -eq 1 ]
  assert_output_contains '/no/such/route-<random>: '
  assert_output_contains 'no Content-Security-Policy'
  assert_output_contains 'lets it be reused unchecked'
}

@test "blocks on an unknown address that answers something else than the shell" {
  check_site test '.["$fallback"].body = "not found" | .["$fallback"].headers["content-type"] = "text/plain"'
  [ "$status" -eq 1 ]
  assert_output_contains 'is not HTML'
  assert_output_contains 'the title is missing'
}

@test "accepts a minified shell whose attributes have no quotes" {
  check_site test "$OTHER_SHELL"' | with_entries(.value.body |= (if type == "string" then gsub("id=\"root\""; "id=root") | gsub("id=\"app-runtime-config\""; "id=app-runtime-config") | gsub("src=\"/runtime-config.js\""; "src=/runtime-config.js") | gsub("href=\"/favicon.ico\""; "href=/favicon.ico") else . end))'
  [ "$status" -eq 0 ]
  assert_output_contains 'the shell holds the #app-runtime-config block'
  assert_output_contains 'the shell loads /runtime-config.js'
}

@test "accepts a shell whose attributes use single quotes" {
  check_site test "$OTHER_SHELL"' | with_entries(.value.body |= (if type == "string" then gsub("id=\"root\""; "id=\u0027root\u0027") | gsub("id=\"app-runtime-config\""; "id=\u0027app-runtime-config\u0027") else . end))'
  [ "$status" -eq 0 ]
}

@test "does not take an id that only starts with root for the root" {
  check_site test 'with_entries(.value.body |= (if type == "string" then gsub("id=\"root\""; "id=rootx") else . end))'
  [ "$status" -eq 1 ]
  assert_output_contains 'the document has 0 #root element(s), expected exactly 1'
}

@test "does not take id=root/, id=root/foo or data-id for the root" {
  local attribute
  for attribute in 'id=root/' 'id=root/foo' 'data-id=\"root\"'; do
    check_site test "with_entries(.value.body |= (if type == \"string\" then gsub(\"id=\\\"root\\\"\"; \"$attribute\") else . end))"
    [ "$status" -eq 1 ]
    assert_output_contains 'the document has 0 #root element(s), expected exactly 1'
    kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  done
}

@test "reads src and href, not the data-src or data-href before them" {
  check_site test "$OTHER_SHELL"' | with_entries(.value.body |= (if type == "string" then gsub("defer src="; "defer data-src=\"/static/js/gone.js\" src=") | gsub("href=\"/favicon.ico\""; "data-href=\"/gone.ico\" href=\"/favicon.ico\"") else . end))'
  [ "$status" -eq 0 ]
  assert_output_contains '/static/js/index.abc12345.js'
  [[ "$output" != *gone* ]]
}

@test "blocks on a blank page: no #root, however well the headers are set" {
  check_site test '.["/"].body |= sub("<div id=\"root\"></div>"; "") | .["/sign-in"].body = .["/"].body'
  [ "$status" -eq 1 ]
  assert_output_contains '/: the document has 0 #root element(s), expected exactly 1'
}

@test "blocks on a page with two #root elements" {
  check_site test '.["/"].body |= sub("<div id=\"root\"></div>"; "<div id=\"root\"></div><div id=\"root\"></div>")'
  [ "$status" -eq 1 ]
  assert_output_contains 'the document has 2 #root element(s)'
}

@test "blocks on a page with another title" {
  check_site test '.["/"].body |= sub("<title>VilnaCRM</title>"; "<title>Welcome to nginx!</title>")'
  [ "$status" -eq 1 ]
  assert_output_contains 'the title is "Welcome to nginx!", expected "VilnaCRM"'
}

@test "prints a title with a line break on one line, so it is no workflow command" {
  check_site test '.["/"].body |= sub("<title>VilnaCRM</title>"; "<title>x\n::error::y##[error]z</title>")'
  [ "$status" -eq 1 ]
  assert_output_contains 'the title is "x\n::error::y# #[error]z", expected "VilnaCRM"'
  ! grep -q '^::' <<< "$output"
}

@test "prints a NUL in a title as an escape, because Bash drops it and joins the command again" {
  check_site test '.["/"].body |= sub("<title>VilnaCRM</title>"; "<title>x#\u0000#[error]z</title>")'
  [ "$status" -eq 1 ]
  assert_output_contains 'the title is "x#\0#[error]z", expected "VilnaCRM"'
  run grep -F '##[' <<< "$output"
  [ "$status" -eq 1 ]
}

@test "prints a config value with a line break on one line, so it is no workflow command" {
  check_site test '.["/runtime-config.js"].body |= sub("https://api.vilnacrmtest.com/api/graphql"; "x\\\\n::error::injected")'
  [ "$status" -eq 1 ]
  assert_output_contains 'graphqlUrl must use https: x\n::error::injected'
  run grep '^::' <<< "$output"
  [ "$status" -eq 1 ]
}

@test "blocks on a page with no title" {
  check_site test '.["/"].body |= sub("<title>VilnaCRM</title>"; "")'
  [ "$status" -eq 1 ]
  assert_output_contains 'the title is missing'
}

@test "blocks, and does not say void, when only the old version answers the first samples" {
  check_site test ".[\"/version.json\"].bodies = ([{commit: \"$OTHER\"}] | map(tojson)) | del(.[\"/version.json\"].body)" --commit "$COMMIT"
  [ "$status" -eq 1 ]
  assert_output_contains "names $OTHER, expected $COMMIT"
  assert_output_contains 'ends or use --direct'
}

@test "is void when the expected commit shows up only after the first samples, a canary at a small weight" {
  check_site test ".[\"/version.json\"].bodies = ([{commit: \"$OTHER\"}, {commit: \"$OTHER\"}, {commit: \"$OTHER\"}, {commit: \"$COMMIT\"}] | map(tojson)) | del(.[\"/version.json\"].body)" --commit "$COMMIT"
  [ "$status" -eq 3 ]
  assert_output_contains 'VOID two commits answered'
}

@test "reports a real fault and one bad final version answer as a failure, not as void" {
  check_site test ".[\"/version.json\"].bodies = ([{commit: \"$COMMIT\"}, {commit: \"$COMMIT\"}, {commit: \"$COMMIT\"}] | map(tojson)) + [\"not json\", \"{}\", \"{}\"] | del(.[\"/version.json\"].body) | .[\"/health\"].status = 503" --commit "$COMMIT"
  [ "$status" -eq 1 ]
  [[ "$output" != *VOID* ]]
  assert_output_contains '/health: GET 503'
  assert_output_contains '/version.json: expected 200'
}

@test "blocks on a health route that is down" {
  check_site test '.["/health"].status = 503'
  [ "$status" -eq 1 ]
  assert_output_contains '/health: GET 503'
}

@test "blocks on a HEAD that disagrees with GET, on the shell, on a file and on the config" {
  check_site test '.["/"].head = {status: 500}'
  [ "$status" -eq 1 ]
  assert_output_contains 'HEAD /: status 500'
  kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  check_site test '.["/static/js/index.abc12345.js"].head = {status: 404}'
  [ "$status" -eq 1 ]
  assert_output_contains 'HEAD answers 404'
  kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  check_site test '.["/runtime-config.js"].head = {status: 404}'
  [ "$status" -eq 1 ]
  assert_output_contains 'HEAD /runtime-config.js: status 404 against 200'
}

@test "does not follow a redirect: it reports the 301 and not the page behind it" {
  check_site test '.["/"] = {status: 301, headers: {location: "/en"}, body: ""}'
  [ "$status" -eq 1 ]
  assert_output_contains '/: expected 200, got 301'
}

@test "--direct leaves out the headers that only the route sets" {
  check_site test 'del(.["/"].headers["content-security-policy"], .["/"].headers["x-robots-tag"]) | .["/static/js/index.abc12345.js"].headers |= del(."x-content-type-options")' --direct --commit "$COMMIT"
  [ "$status" -eq 0 ]
  kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  check_site test 'del(.["/"].headers["content-security-policy"], .["/"].headers["x-robots-tag"])' --commit "$COMMIT"
  [ "$status" -eq 1 ]
}

@test "checks the routes it is given, and always the shell" {
  check_site test '.["/custom"] = .["/"] | .["/other"] = .["/"]' --route /custom --route /other
  [ "$status" -eq 0 ]
  assert_output_contains '/custom answers the shell'
  assert_output_contains '/ answers the shell'
  [[ "$output" != *'/sign-in'* ]]
}

@test "refuses a wrong call before it sends anything" {
  run node "$SCRIPT"
  [ "$status" -eq 2 ]
  run node "$SCRIPT" http://127.0.0.1:1 
  [ "$status" -eq 2 ]
  assert_output_contains '--env must be test or prod'
  run node "$SCRIPT" http://127.0.0.1:1 --env prod --commit abc
  [ "$status" -eq 2 ]
  assert_output_contains '40-character'
  run node "$SCRIPT" ftp://x --env prod
  [ "$status" -eq 2 ]
  run node "$SCRIPT" http://127.0.0.1:1 --env prod --route //evil
  [ "$status" -eq 2 ]
}

@test "reports an unreachable site as a failure and not as a pass" {
  run node "$SCRIPT" http://127.0.0.1:9 --env test --samples 1 --timeout 500
  [ "$status" -eq 1 ]
  assert_output_contains '/version.json: expected 200'
}

# A public address: https with a certificate for $CERT_NAME (default localhost) that lasts
# $CERT_DAYS days (default 90), and a plain http listener that redirects. SITE_HOST=::1 serves on IPv6.
check_public_site() {
  local filter="$1" config="$BATS_TEST_TMPDIR/site.json" log="$BATS_TEST_TMPDIR/origin.log" port='' plain
  local host='localhost' alternative="DNS:${CERT_NAME:-localhost}"
  local name="${CERT_NAME:-localhost}" cert="$BATS_TEST_TMPDIR/cert.pem" key="$BATS_TEST_TMPDIR/key.pem"
  command -v openssl > /dev/null || skip 'needs openssl, which the host of chart-testing.yml has'
  shift
  [ "${SITE_HOST:-}" != '::1' ] || { host='[::1]'; alternative='IP:::1'; }
  openssl req -x509 -newkey rsa:2048 -nodes -keyout "$key" -out "$cert" -days "${CERT_DAYS:-90}" \
    -subj "/CN=$name" -addext "subjectAltName=$alternative" 2> /dev/null
  node "$FIXTURES/deployed-site-healthy.mjs" test "$COMMIT" | jq "$filter" > "$config"
  HOST="${SITE_HOST:-127.0.0.1}" TLS_CERT="$cert" TLS_KEY="$key" node "$FIXTURES/deployed-site-origin.mjs" "$config" "$METHODS" > "$log" 2>&1 &
  ORIGIN_PID=$!
  for _ in $(seq 1 50); do
    port="$(sed -n 's/^PORT=//p' "$log" | head -n 1)"
    [ -n "$port" ] && break
    sleep 0.1
  done
  [ -n "$port" ]
  plain="$(sed -n 's/^HTTP_PORT=//p' "$log" | head -n 1)"
  run env NODE_EXTRA_CA_CERTS="$cert" timeout 60 node "$SCRIPT" "https://${host}:${port}" --env test \
    --samples 3 --timeout 3000 --http-port "$plain" "$@"
}

@test "passes on a public address that redirects, refuses TLS 1.1 and compresses" {
  check_public_site '.' --commit "$COMMIT"
  [ "$status" -eq 0 ]
  assert_output_contains 'plain http redirects for good'
  assert_output_contains 'a client that knows only TLS 1.1 is refused'
  assert_output_contains 'the certificate matches the name and is valid for 89 more days'
  assert_output_contains '/ answers br to a client that asks for it'
  assert_output_contains '/static/js/index.abc12345.js answers gzip to a client that asks for it'
  [ -z "$(cut -d' ' -f1 "$METHODS" | sort -u | grep -vxE 'GET|HEAD')" ]
}

@test "passes on a public address in IPv6" {
  node -e 'require("net").createServer().listen(0, "::1", () => process.exit(0)).on("error", () => process.exit(1))' ||
    skip 'needs IPv6 on the loopback'
  SITE_HOST='::1' check_public_site '.' --commit "$COMMIT"
  [ "$status" -eq 0 ]
  assert_output_contains 'plain http redirects for good'
  assert_output_contains 'the certificate matches the name'
}

@test "ends although the redirect sends a body without an end" {
  check_public_site '."$redirect" = {endless: true}'
  [ "$status" -eq 0 ]
  assert_output_contains 'plain http redirects for good'
}

@test "asks nothing of the transport with --direct" {
  check_public_site '."$encodings" = []' --direct
  [ "$status" -eq 0 ]
  [[ "$output" != *'TLS 1.1'* ]]
}

@test "blocks on a redirect that is not for good, or that leads elsewhere" {
  check_public_site '."$redirect" = {status: 302}'
  [ "$status" -eq 1 ]
  assert_output_contains 'plain http answers 302'
  kill "$ORIGIN_PID"; wait "$ORIGIN_PID" 2> /dev/null || true
  check_public_site '."$redirect" = {origin: "https://elsewhere.test"}'
  [ "$status" -eq 1 ]
  assert_output_contains 'plain http answers 301 to "https://elsewhere.test/sign-in?probe=1"'
}

@test "blocks on a site that accepts TLS 1.1" {
  TLS_MIN=TLSv1 check_public_site '.'
  [ "$status" -eq 1 ]
  assert_output_contains 'the site accepts TLSv1.1, but TLS 1.2 is the least'
}

@test "blocks on a certificate that ends within 14 days" {
  CERT_DAYS=13 check_public_site '.'
  [ "$status" -eq 1 ]
  assert_output_contains 'fewer than 14: its renewal has failed'
}

@test "blocks on a certificate for another name" {
  CERT_NAME=other.test check_public_site '.'
  [ "$status" -eq 1 ]
  assert_output_contains 'ERR_TLS_CERT_ALTNAME_INVALID'
}

@test "blocks on a site that answers gzip but no brotli" {
  check_public_site '."$encodings" = ["gzip"]'
  [ "$status" -eq 1 ]
  assert_output_contains '/: asked for br, got status 200 with encoding ""'
  assert_output_contains '/ answers gzip to a client that asks for it'
}
