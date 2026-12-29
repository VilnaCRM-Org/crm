#!/usr/bin/env bats
#
# Coverage for scripts/ci/check-chart-config.mjs (S18.4): what the chart renders must agree with
# the rules of the app, so a drift of the policy, the runtime config or the flags fails before a
# release. The input is built from the shared rules; each case breaks one thing.

load './test_helper.bash'

SCRIPT="$PROJECT_ROOT/scripts/ci/check-chart-config.mjs"
BUILDER="$PROJECT_ROOT/tests/fixtures/deployed-site/chart-config-input.mjs"

# check_chart <environment> <jq filter>
check_chart() {
  local input="$BATS_TEST_TMPDIR/input.json"
  node "$BUILDER" "$1" | jq "$2" > "$input"
  run node "$SCRIPT" "$1" < "$input"
}

route_set='.docs[1].spec.rules[0].filters[0].responseHeaderModifier.set'

@test "accepts a correct chart of each environment" {
  check_chart test '.'
  [ "$status" -eq 0 ]
  check_chart prod '.'
  [ "$status" -eq 0 ]
}

@test "refuses a script that does not hold the values of runtimeConfig" {
  check_chart prod '.runtimeConfig.apiBaseUrl = "https://other.vilnacrm.com"'
  [ "$status" -eq 1 ]
  assert_output_contains 'does not hold exactly the values of runtimeConfig'
}

@test "refuses a policy that is not derived from the runtime config" {
  check_chart prod "($route_set[] | select(.name == \"content-security-policy\") | .value) |= sub(\"connect-src 'self' https://api.vilnacrm.com\"; \"connect-src 'self'\")"
  [ "$status" -eq 1 ]
  assert_output_contains 'connect-src is'
  assert_output_contains 'not the baseline widened by exactly the runtime origins'
}

@test "refuses a policy that names a local address" {
  check_chart prod "($route_set[] | select(.name == \"content-security-policy\") | .value) |= sub(\"img-src 'self' data:\"; \"img-src 'self' data: http://localhost:8080\")"
  [ "$status" -eq 1 ]
  assert_output_contains 'names a local address'
}

@test "refuses a route without a browser security header" {
  check_chart prod "$route_set |= map(select(.name != \"x-frame-options\"))"
  [ "$status" -eq 1 ]
  assert_output_contains 'the route must set x-frame-options: DENY'
}

@test "refuses noindex in prod and its absence in test" {
  check_chart prod "$route_set += [{name: \"X-Robots-Tag\", value: \"noindex\"}]"
  [ "$status" -eq 1 ]
  assert_output_contains 'prod must not send X-Robots-Tag'
  check_chart test "$route_set |= map(select(.name != \"X-Robots-Tag\"))"
  [ "$status" -eq 1 ]
  assert_output_contains 'test must send X-Robots-Tag: noindex'
}

@test "refuses a route for another host" {
  check_chart prod '.docs[1].spec.hostnames = ["vilnacrm.com"]'
  [ "$status" -eq 1 ]
  assert_output_contains 'the route must list app.vilnacrm.com only'
}

@test "refuses an address outside the zone, even if the schema were bypassed" {
  check_chart prod '.runtimeConfig.graphqlUrl = "https://api.vilnacrmtest.com/api/graphql"
    | .docs[0].data.RUNTIME_CONFIG_JS |= gsub("https://api.vilnacrm.com/api/graphql"; "https://api.vilnacrmtest.com/api/graphql")'
  [ "$status" -eq 1 ]
  assert_output_contains 'graphqlUrl must be a host of vilnacrm.com'
}

@test "refuses a flag that the app does not declare" {
  check_chart prod '.runtimeConfig.flags = {someFlag: true}'
  [ "$status" -eq 1 ]
  assert_output_contains 'flag someFlag is not declared in feature-flag.ts'
}

@test "refuses a missing or hand-written script" {
  check_chart prod '.docs[0].data.RUNTIME_CONFIG_JS = "alert(1)"'
  [ "$status" -eq 1 ]
  assert_output_contains 'not the generated script'
}

@test "refuses a runtime config that is not an object" {
  local value
  for value in null false 0 '""' '[]'; do
    check_chart prod ".docs[0].data.RUNTIME_CONFIG_JS = \"document.getElementById(\\\"app-runtime-config\\\").textContent = \" + ($(jq -n --arg value "$value" '$value | tojson')) + \";\""
    [ "$status" -eq 1 ]
    assert_output_contains 'the runtime config is not an object'
  done
}

@test "refuses a wrong call" {
  run node "$SCRIPT" staging
  [ "$status" -eq 2 ]
}
