#!/usr/bin/env bats
#
# Coverage for scripts/ci/check-public-api.mjs and its make target (issue #417): the check after the
# public API opens must fail for each thing that would stop the CRM, must leave no trace of a person,
# and must never send its sign-in twice. The site and the API are a real HTTP server
# (tests/fixtures/deployed-site/public-api-origin.mjs) that records every request.

load './test_helper.bash'

SCRIPT="$PROJECT_ROOT/scripts/ci/check-public-api.mjs"

setup() {
  ORIGIN_PID=''
  REQUESTS="$BATS_TEST_TMPDIR/requests.log"
  : > "$REQUESTS"
}

stop_origin() {
  [ -n "$ORIGIN_PID" ] || return 0
  kill "$ORIGIN_PID" 2> /dev/null || true
  wait "$ORIGIN_PID" 2> /dev/null || true
  ORIGIN_PID=''
}

teardown() { stop_origin; }

check_api() { # check_api <JSON of the answers that differ from the healthy ones>
  local log="$BATS_TEST_TMPDIR/origin.log" port=''
  stop_origin
  node "$PROJECT_ROOT/tests/fixtures/deployed-site/public-api-origin.mjs" "$1" "$REQUESTS" > "$log" 2>&1 &
  ORIGIN_PID=$!
  for _ in $(seq 1 50); do
    port="$(sed -n 's/^PORT=//p' "$log" | head -n 1)"
    [ -n "$port" ] && break
    sleep 0.1
  done
  [ -n "$port" ]
  run node "$SCRIPT" "http://127.0.0.1:${port}" --env prod --timeout 3000
}

fails_with() { # fails_with <JSON> <text of the FAIL line>
  check_api "$1"
  [ "$status" -eq 1 ]
  grep '^FAIL ' <<< "$output" | grep -qF -- "$2" || { echo "no FAIL with: $2" >&2; echo "$output" >&2; return 1; }
  assert_output_contains 'the CRM cannot use its public API'
}

@test "passes when the CRM reaches its API" {
  check_api '{}'
  [ "$status" -eq 0 ]
  assert_output_contains 'PASS http://127.0.0.1:'
  [ "$(grep -c '^ok ' <<< "$output")" -eq 6 ]
}

@test "sends one sign-in, under a new address that belongs to nobody, and prints no part of it" {
  local first second
  check_api '{}'
  first="$(jq -r 'select(.name == "signIn") | .body | fromjson | .variables.input.email' "$REQUESTS")"
  [[ "$first" =~ ^launch-check-[0-9a-f]{16}@example\.invalid$ ]]
  [[ "$output" != *launch-check-* && "$output" != *Aa1-* ]]
  [ "$(jq -r 'select(.name == "signIn") | .headers | has("cookie") or has("authorization")' "$REQUESTS")" = false ]
  : > "$REQUESTS"
  check_api '{}'
  second="$(jq -r 'select(.name == "signIn") | .body | fromjson | .variables.input.email' "$REQUESTS")"
  [ "$first" != "$second" ]
}

@test "never repeats the sign-in, whatever answers it" {
  fails_with '{"signIn": {"status": 503}}' 'answered 503, expected 200'
  [ "$(grep -c '"name":"signIn"' "$REQUESTS")" -eq 1 ]
  : > "$REQUESTS"
  fails_with '{"signIn": {"hangUp": true}}' 'expected 200'
  [ "$(grep -c '"name":"signIn"' "$REQUESTS")" -eq 1 ]
}

@test "blocks on a sign-in page that is missing or may not call the API" {
  fails_with '{"page": {"status": 404}}' '/sign-in answered 404'
  fails_with '{"page": {"body": "<html></html>"}}' '/sign-in answered without the page'
  fails_with "{\"page\": {\"headers\": {\"content-security-policy\": \"connect-src 'self'\"}}}" 'it must name http://127.0.0.1:'
}

@test "blocks on a page without a script, and on a policy that a browser reads in another way" {
  fails_with '{"page": {"body": "<!doctype html><title>VilnaCRM</title><div id=root></div>"}}' '/sign-in answered without the page'
  fails_with "{\"page\": {\"headers\": {\"content-security-policy\": \"connect-src 'self'; connect-src SELF\"}}}" 'must have one connect-src'
  fails_with "{\"page\": {\"headers\": {\"content-security-policy\": \"connect-src SELF, connect-src 'none'\"}}}" 'must have one connect-src'
  fails_with "{\"page\": {\"headers\": {\"content-security-policy\": \"connect-src SELF , default-src 'none'\"}}}" 'must have one connect-src'
}

@test "blocks on a page that a browser shows as text or cannot start" {
  local script page='<!doctype html><title>VilnaCRM</title><div id=root></div>'
  fails_with '{"page": {"headers": {"content-type": "text/plain"}}}' '/sign-in answered without the page'
  fails_with '{"page": {"headers": {"content-type": null}}}' '/sign-in answered without the page'
  for script in '<link rel="preload" as="script" href="/static/js/index.js">' \
    '<script type="application/json" src="/static/js/index.js"></script>'; do
    fails_with "$(jq -n --arg body "$page$script" '{page: {body: $body}}')" '/sign-in answered without the page'
  done
  check_api "$(jq -n --arg body "$page<script type=module src=/static/js/index.js></script>" '{page: {body: $body}}')"
  [ "$status" -eq 0 ]
}

@test "blocks on an API that is slower than the CRM waits" {
  grep -q '^REACT_APP_REQUEST_TIMEOUT_MS=10000$' "$PROJECT_ROOT/.env.example"
  grep -q "^const CRM_TIMEOUT = '10000';" "$SCRIPT"
  fails_with '{"signIn": {"delay": 3500}}' 'expected 200'
}

@test "asks no API when the page names a wrong address" {
  local url
  for url in https://api.vilnacrm.com/graphql https://api.example.com/api/graphql http://api.vilnacrm.com/api/graphql; do
    : > "$REQUESTS"
    fails_with "$(jq -n --arg url "$url" '{config: {body: ("document.getElementById(\"app-runtime-config\").textContent = " + ({graphqlUrl: $url} | tojson | tojson) + ";")}}')" 'graphqlUrl must'
    [ "$(grep -cE '"name":"(own|stranger|signIn)"' "$REQUESTS")" -eq 0 ]
  done
  fails_with '{"config": {"status": 404}}' '/runtime-config.js answered 404'
  fails_with '{"config": {"body": "alert(1)"}}' 'not the generated script'
}

@test "blocks on a preflight that would stop the browser" {
  fails_with '{"own": {"status": 403}}' 'the preflight of the CRM: answered 403, expected 204'
  fails_with '{"own": {"headers": {"access-control-allow-origin": null}}}' 'access-control-allow-origin is ""'
  fails_with '{"own": {"headers": {"access-control-allow-origin": "*"}}}' 'access-control-allow-origin is "*"'
  fails_with '{"own": {"headers": {"access-control-allow-methods": "GET"}}}' 'POST is not allowed'
  fails_with '{"own": {"headers": {"access-control-allow-headers": "Content-Type"}}}' 'not allowed: authorization, x-correlation-id, x-request-id'
  fails_with '{"own": {"headers": {"access-control-allow-credentials": "true"}}}' 'credentials are allowed'
}

@test "blocks when another site may call the API" {
  fails_with '{"stranger": {"status": 204}}' 'the preflight of another site answered 204'
  fails_with '{"stranger": {"headers": {"access-control-allow-origin": "*"}}}' 'the preflight of another site'
  fails_with '{"stranger": {"body": "blocked"}}' 'expected 403 cors_rejected'
}

@test "blocks on a sign-in that is not refused as it must be" {
  fails_with '{"signIn": {"body": "{\"data\":{\"signInUser\":{\"user\":{\"accessToken\":\"canary-token\"}}}}"}}' 'the answer is not the refusal'
  [[ "$output" != *canary-token* ]]
  fails_with '{"signIn": {"body": "{\"errors\":[{\"message\":\"Internal\",\"extensions\":{\"status\":500}}]}"}}' 'the answer is not the refusal'
  fails_with '{"signIn": {"body": "null"}}' 'the answer is not the refusal'
  fails_with '{"signIn": {"body": "<html>"}}' 'the answer is not the refusal'
  fails_with '{"signIn": {"headers": {"set-cookie": "a=canary-token"}}}' 'a refused sign-in set a cookie: a'
  [[ "$output" != *canary-token* ]]
  fails_with '{"signIn": {"headers": {"set-cookie": "canary-token; path=/"}}}' 'set a cookie: (unnamed)'
  [[ "$output" != *canary-token* ]]
  fails_with '{"signIn": {"headers": {"access-control-allow-origin": null}}}' 'access-control-allow-origin is ""'
}

@test "sends what the CRM sends, and accepts the cookie of Cloudflare" {
  check_api '{"signIn": {"headers": {"set-cookie": "__cf_bm=x; Path=/"}}}'
  [ "$status" -eq 0 ]
  diff <(jq -rj 'select(.name == "signIn") | .body | fromjson | .query' "$REQUESTS") \
    "$PROJECT_ROOT/src/modules/user/features/auth/repositories/sign-in-user.graphql"
  [ "$(jq -c 'select(.name == "signIn") | .body | fromjson | .variables.input | keys' "$REQUESTS")" = '["clientMutationId","email","password","rememberMe"]' ]
}

@test "says when Cloudflare itself refused" {
  fails_with '{"signIn": {"status": 403, "headers": {"cf-ray": "1"}}}' 'Cloudflare probably refused this check itself'
  fails_with '{"page": {"status": 403, "headers": {"cf-ray": "1"}}}' '/sign-in Cloudflare refused this check with 403'
}

@test "refuses any address but the site of the environment" {
  local arguments
  for arguments in '' '--env prod' 'https://app.vilnacrm.com' 'https://app.vilnacrm.com --env dev' \
    'https://app.vilnacrm.com --env test' 'https://example.com --env prod' \
    'https://app.vilnacrm.com.example.com --env prod' 'http://app.vilnacrm.com --env prod' \
    'https://app.vilnacrm.com --env prod --timeout 1' 'https://app.vilnacrm.com --env prod --token x'; do
    run node "$SCRIPT" $arguments
    [ "$status" -eq 2 ]
    assert_output_contains 'usage: check-public-api.mjs'
  done
}

@test "the make target passes the site of the environment, prod only when asked" {
  unset SITE_URL SITE_ENV
  setup_makefile_test_env
  printf '#!/usr/bin/env bash\nprintf "node %%s\\n" "$*" >> "$COMMAND_LOG"\n' > "$STUB_BIN_DIR/node"
  chmod +x "$STUB_BIN_DIR/node"
  run_make_target check-public-api
  [ "$status" -eq 0 ]
  assert_log_contains 'node scripts/ci/check-public-api.mjs https://app.vilnacrmtest.com --env test'
  run_make_target check-public-api SITE_ENV=prod
  assert_log_contains 'node scripts/ci/check-public-api.mjs https://app.vilnacrm.com --env prod'
}
