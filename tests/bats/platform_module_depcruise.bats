#!/usr/bin/env bats

load 'test_helper'

OVERLAY="$PROJECT_ROOT/scripts/platform-module/overlay"
LEAF='platform-is-leaf (repository file)'
NESTED='platform-is-leaf (nested @apollo/client copy)'

setup() {
  TREE="$BATS_TEST_TMPDIR/platform-module"
  mkdir -p "$TREE/config" "$TREE/scripts/ci"
  cp "$OVERLAY/.dependency-cruiser.js" "$OVERLAY/package.json" "$TREE/"
  cp "$OVERLAY/config/module-shape.json" "$OVERLAY/config/source-exports.json" \
    "$OVERLAY/config/di-collaborator-paths.js" "$TREE/config/"
  cp "$PROJECT_ROOT/config/module-shape-rules.js" "$PROJECT_ROOT/config/platform-boundary-rules.js" \
    "$PROJECT_ROOT/config/paint-path-bridge-rule.js" "$PROJECT_ROOT/config/di-collaborator-policy.js" \
    "$TREE/config/"
  cp "$PROJECT_ROOT/scripts/ci/depcruise-rule-fixtures.mjs" "$TREE/scripts/ci/"
  cp "$OVERLAY/scripts/check-depcruise-rules.mjs" "$TREE/scripts/"
  ln -s "$PROJECT_ROOT/node_modules" "$TREE/node_modules"
}

@test "every overlay rule fires on its must-fail fixture and stays silent on the corrected one" {
  cd "$TREE"
  run node scripts/check-depcruise-rules.mjs

  [ "$status" -eq 0 ]
  [ "$output" = 'check-depcruise-rules: every rule fires on its fixture and only there' ]
}

@test "the overlay runs crm's graph rules, the platform boundary, the paint-path bridge, the DI rule and the module rules" {
  cd "$TREE"
  run node -e "console.log(require('./.dependency-cruiser.js').forbidden.map((r) => r.name).join(' '))"

  [ "$status" -eq 0 ]
  [ "$output" = 'no-circular no-orphans no-shared-ui-to-http-client components-no-direct-injectable-import type-files-imported-as-type-only type-files-no-runtime-imports platform-is-leaf platform-declared-entries-only no-paint-path-import-di-bridge injectable-classes-no-value-imports feature-hooks-file-convention no-cross-feature-imports no-feature-internal-imports no-components-to-repositories no-components-to-store no-store-to-feature-ui no-lib-to-features platform-shared-layers-no-feature-import module-allowed-folders feature-allowed-folders tests-module-allowed-folders tests-feature-allowed-folders' ]
}

@test "a rule with no must-fail fixture fails the guard, naming it" {
  cd "$TREE"
  sed -i "s|    ...MODULE_SHAPE_RULES.rules(),|    ...MODULE_SHAPE_RULES.rules(),\n    { name: 'unfixtured-rule', severity: 'error', from: { path: '^src/x/' }, to: {} },|" \
    .dependency-cruiser.js
  run node scripts/check-depcruise-rules.mjs

  [ "$status" -eq 1 ]
  [ "$output" = 'check-depcruise-rules: unfixtured-rule: no must-fail fixture' ]
}

@test "a weakened rule that no longer fires fails the guard, naming it" {
  cd "$TREE"
  sed -i "s|    PLATFORM_BOUNDARY.platformIsLeaf(),|    { ...PLATFORM_BOUNDARY.platformIsLeaf(), from: { path: '^nowhere/' } },|" \
    .dependency-cruiser.js
  run node scripts/check-depcruise-rules.mjs

  [ "$status" -eq 1 ]
  [ "$output" = "check-depcruise-rules: $LEAF: must-fail fixture fired []
check-depcruise-rules: $NESTED: must-fail fixture fired []" ]
}

@test "a leaf rule that lets a nested @apollo/client copy through fails the guard, naming it" {
  cd "$TREE"
  node -e '
    const fs = require("fs");
    const file = "config/platform-boundary-rules.js";
    const fixed = "^(?!(?:.*/|)node_modules/@apollo/client/)(?:.*/|)node_modules/";
    const text = fs.readFileSync(file, "utf8");
    if (!text.includes(fixed)) process.exit(1);
    fs.writeFileSync(file, text.replace(fixed, "(?:^|/)node_modules/(?!@apollo/client/)"));
  '
  run node scripts/check-depcruise-rules.mjs

  [ "$status" -eq 1 ]
  [ "$output" = "check-depcruise-rules: $NESTED: must-fail fixture fired []" ]
}

@test "a rule that drops the second platform tests root fails the guard, naming the root" {
  cd "$TREE"
  sed -i 's|MODULE_SHAPE.platform.testsRoots.map(escapeRegExp)|MODULE_SHAPE.platform.testsRoots.slice(0, 1).map(escapeRegExp)|' \
    .dependency-cruiser.js
  run node scripts/check-depcruise-rules.mjs

  [ "$status" -eq 1 ]
  [ "$output" = 'check-depcruise-rules: tests-module-allowed-folders (tests/integration/platform): must-fail fixture fired []
check-depcruise-rules: tests-feature-allowed-folders (tests/integration/platform): must-fail fixture fired []' ]
}

@test "the guard runs its checks from a path that URL-encodes" {
  cp -RP "$TREE" "$BATS_TEST_TMPDIR/platform module"
  cd "$BATS_TEST_TMPDIR/platform module"
  sed -i "s|    PLATFORM_BOUNDARY.platformIsLeaf(),|    { ...PLATFORM_BOUNDARY.platformIsLeaf(), from: { path: '^nowhere/' } },|" \
    .dependency-cruiser.js
  run node scripts/check-depcruise-rules.mjs

  [ "$status" -eq 1 ]
  [ "$output" = "check-depcruise-rules: $LEAF: must-fail fixture fired []
check-depcruise-rules: $NESTED: must-fail fixture fired []" ]
}

@test "a module-shape testsRoots that misses the moved platform tests fails the tree" {
  cp "$OVERLAY/tsconfig.json" "$OVERLAY/tsconfig.paths.json" "$TREE/"
  cd "$TREE"
  mkdir -p tests/unit/platform/lib/sample src/lib/sample
  printf "import x from '../../../../../src/lib/sample/x';\n\nexport default x;\n" \
    > tests/unit/platform/lib/sample/x.test.ts
  printf "export default 1;\n" > src/lib/sample/x.ts
  run ./node_modules/.bin/depcruise --config .dependency-cruiser.js src tests
  [ "$status" -eq 0 ]

  sed -i 's|"tests/unit/platform", "tests/integration/platform"|"tests/unit", "tests/integration"|' \
    config/module-shape.json
  run ./node_modules/.bin/depcruise --config .dependency-cruiser.js src tests
  [ "$status" -ne 0 ]
  [[ "$output" == *"tests-module-allowed-folders: tests/unit/platform/lib/sample/x.test.ts"* ]]
}
