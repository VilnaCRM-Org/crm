#!/usr/bin/env bats

load 'test_helper'

setup() {
  PLATFORM="$BATS_TEST_TMPDIR/platform"
  mkdir -p "$PLATFORM/scripts/ci"
  cp "$PROJECT_ROOT/scripts/platform-module/overlay/scripts/check-packed-exports.mjs" "$PLATFORM/scripts/"
  cp "$PROJECT_ROOT/scripts/ci/import-specifier-classifier.mjs" "$PLATFORM/scripts/ci/"
  ln -s "$PROJECT_ROOT/node_modules" "$PLATFORM/node_modules"
  PKG="$BATS_TEST_TMPDIR/pkg/package"
  TARBALL="$BATS_TEST_TMPDIR/vilnacrm-platform-module-0.1.0.tgz"
  write_valid_package
}

put() {
  mkdir -p "$(dirname "$PKG/$1")"
  printf '%s\n' "$2" > "$PKG/$1"
}

write_valid_package() {
  cat > "$BATS_TEST_TMPDIR/manifest.json" <<'EOF'
{
  "name": "@vilnacrm/platform-module",
  "version": "0.1.0",
  "license": "CC0-1.0",
  "exports": {
    "./di": { "types": "./dist/hooks/use-service.d.ts", "default": "./dist/hooks/use-service.js" },
    "./di/container": {
      "types": "./dist/lib/di/container-provider.d.ts",
      "default": "./dist/lib/di/container-provider.js"
    },
    "./error-handling": {
      "types": "./dist/lib/error-handling/index.d.ts",
      "default": "./dist/lib/error-handling/index.js"
    },
    "./ui/ui-footer": {
      "types": "./dist/components/ui-footer/index.d.ts",
      "default": "./dist/components/ui-footer/index.js"
    },
    "./ui/ui-footer/i18n/*.json": "./dist/components/ui-footer/i18n/*.json",
    "./runtime-config/remote-path-cases": "./dist/config/runtime-config/remote-path-cases.json"
  },
  "peerDependencies": { "react": "19.3.1", "@mui/material": "^9.6.0", "tsyringe": "^4.10.0" }
}
EOF
  mkdir -p "$PKG"
  cp "$BATS_TEST_TMPDIR/manifest.json" "$PKG/package.json"
  put dist/hooks/use-service.js "import { useMemo } from 'react';
import Box from '@mui/material/Box';
import containerProvider from '@vilnacrm/platform-module/di/container';
export { tokenOf } from './token';
export const useService = () => useMemo(() => [Box, containerProvider], []);"
  put dist/hooks/token.js 'export const tokenOf = (token) => token;'
  put dist/hooks/use-service.d.ts "import type { ServiceToken } from './types';
export declare const useService: (token: ServiceToken) => unknown;"
  put dist/hooks/types.d.ts 'export type ServiceToken = symbol;'
  put dist/lib/di/container-provider.js "import { container } from 'tsyringe';
import './errors';
export default { container };"
  put dist/lib/di/errors/index.js 'export const errors = [];'
  put dist/lib/di/container-provider.d.ts 'declare const containerProvider: unknown;
export default containerProvider;'
  put dist/lib/error-handling/index.js "export { default } from '../di/container-provider';"
  put dist/lib/error-handling/index.d.ts "export { default } from '../di/container-provider';"
  put dist/components/ui-footer/index.js "import logo from './vilna-logo.svg';
export default logo;"
  put dist/components/ui-footer/index.d.ts 'declare const footer: string;
export default footer;'
  put dist/components/ui-footer/vilna-logo.svg '<svg xmlns="http://www.w3.org/2000/svg"/>'
  put dist/components/ui-footer/i18n/en.json '{ "footer": "Footer" }'
  put dist/components/ui-footer/i18n/uk.json '{ "footer": "Footer" }'
  put dist/config/runtime-config/remote-path-cases.json '{ "rows": [] }'
}

set_export() {
  node -e '
    const fs = require("fs");
    const [file, key, value] = process.argv.slice(1);
    const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
    manifest.exports[key] = JSON.parse(value);
    fs.writeFileSync(file, JSON.stringify(manifest));
  ' "$PKG/package.json" "$1" "$2"
}

check_pack() {
  tar -czf "$TARBALL" -C "$BATS_TEST_TMPDIR/pkg" package
  run node "$PLATFORM/scripts/check-packed-exports.mjs" "$TARBALL"
}

@test "a tarball whose keys, relative, peer and self-reference imports all resolve passes" {
  check_pack

  [ "$status" -eq 0 ]
  [[ "$output" == *"every key and import of $TARBALL resolves"* ]]
}

@test "a key whose target names a file the tarball lacks fails naming the key" {
  rm "$PKG/dist/hooks/use-service.d.ts"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"exports key ./di types ./dist/hooks/use-service.d.ts is not in the tarball"* ]]
}

@test "a key left at its staging source target fails naming the key" {
  set_export ./error-handling '{"types":"./dist/lib/error-handling/index.d.ts","default":"./src/lib/error-handling/index.ts"}'

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"exports key ./error-handling default ./src/lib/error-handling/index.ts is not in the tarball"* ]]
}

@test "a key with two stars fails naming the key" {
  set_export './ui/*/i18n/*.json' '"./dist/components/*/i18n/*.json"'

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"exports key ./ui/*/i18n/*.json has more than one *"* ]]
}

@test "a pattern key whose target matches no packed file fails naming the key" {
  rm "$PKG/dist/components/ui-footer/i18n/en.json" "$PKG/dist/components/ui-footer/i18n/uk.json"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"exports key ./ui/ui-footer/i18n/*.json default ./dist/components/ui-footer/i18n/*.json is not in the tarball"* ]]
}

@test "a pattern key whose target drops the star fails naming the key" {
  set_export './ui/ui-footer/i18n/*.json' '"./dist/components/ui-footer/i18n/en.json"'

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"exports key ./ui/ui-footer/i18n/*.json default ./dist/components/ui-footer/i18n/en.json is not in the tarball"* ]]
}

@test "a packed JS file that imports an @/ alias fails naming the file and the specifier" {
  put dist/hooks/use-service.js "import x from '@/x';
export default x;"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/hooks/use-service.js: '@/x' names no peerDependency of the packed package.json"* ]]
}

@test "a packed declaration that imports an @/platform alias fails naming the file and the specifier" {
  put dist/hooks/use-service.d.ts "import type { ApiError } from '@/platform/errors';
export declare const useService: () => ApiError;"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/hooks/use-service.d.ts: '@/platform/errors' names no peerDependency of the packed package.json"* ]]
}

@test "a packed JS file that imports a missing relative file fails naming the file and the specifier" {
  put dist/hooks/token.js "export { tokenOf } from './missing.js';"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/hooks/token.js: './missing.js' reaches no file in the tarball"* ]]
}

@test "a packed JS file that imports a package that is not a peer fails naming the file and the specifier" {
  put dist/hooks/token.js "import lodash from 'lodash';
export const tokenOf = lodash.identity;"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/hooks/token.js: 'lodash' names no peerDependency of the packed package.json"* ]]
}

@test "a packed JS file that imports tslib fails, because importHelpers was lost" {
  put dist/hooks/token.js "import { __decorate } from 'tslib';
export const tokenOf = __decorate;"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/hooks/token.js: 'tslib' names no peerDependency of the packed package.json"* ]]
}

@test "a packed JS file whose import is computed fails naming the file and the call" {
  put dist/hooks/token.js 'export const load = (name) => import(name);'

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/hooks/token.js: 'import(name)' is computed and cannot be resolved"* ]]
}

@test "an extensionless JS import with no file, .js file or index.js beside it fails" {
  put dist/lib/di/container-provider.js "import './errors/missing';
export default {};"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/lib/di/container-provider.js: './errors/missing' reaches no file in the tarball"* ]]
}

@test "a declaration import with no .d.ts or index.d.ts beside it fails" {
  rm "$PKG/dist/hooks/types.d.ts"
  put dist/hooks/types.js 'export {};'

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/hooks/use-service.d.ts: './types' reaches no file in the tarball"* ]]
}

@test "a packed manifest that declares a type fails naming the field" {
  node -e '
    const fs = require("fs");
    const manifest = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    fs.writeFileSync(process.argv[1], JSON.stringify({ ...manifest, type: "module" }));
  ' "$PKG/package.json"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *'package.json declares "type"'* ]]
}

@test "a self-reference to a key the packed exports lack fails naming the file and the specifier" {
  put dist/hooks/token.js "export { tokenOf } from '@vilnacrm/platform-module/missing';"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/hooks/token.js: '@vilnacrm/platform-module/missing' names no exports key of the packed package.json"* ]]
}

@test "a footer that imports its logo with no logo packed fails naming the file and the specifier" {
  rm "$PKG/dist/components/ui-footer/vilna-logo.svg"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/components/ui-footer/index.js: './vilna-logo.svg' reaches no file in the tarball"* ]]
}

@test "a footer whose logo is packed only as vilna-logo.svg.js still fails" {
  rm "$PKG/dist/components/ui-footer/vilna-logo.svg"
  put dist/components/ui-footer/vilna-logo.svg.js 'export default "";'

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/components/ui-footer/index.js: './vilna-logo.svg' reaches no file in the tarball"* ]]
}

@test "a tarball with no exports key fails as vacuous" {
  node -e '
    const fs = require("fs");
    const manifest = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    fs.writeFileSync(process.argv[1], JSON.stringify({ ...manifest, exports: {} }));
  ' "$PKG/package.json"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"no exports key or no dist file: the check would pass vacuously"* ]]
}

@test "a tarball with no package/package.json fails naming the missing manifest" {
  rm "$PKG/package.json"

  check_pack

  [ "$status" -ne 0 ]
  [[ "$output" == *"$TARBALL holds no package/package.json"* ]]
}

@test "a file that is not a tarball fails" {
  printf 'not a tarball\n' > "$TARBALL"

  run node "$PLATFORM/scripts/check-packed-exports.mjs" "$TARBALL"

  [ "$status" -ne 0 ]
  [[ "$output" == *"$TARBALL is not a readable tarball"* ]]
}

@test "the checker prints its usage without a tarball" {
  run node "$PLATFORM/scripts/check-packed-exports.mjs"

  [ "$status" -ne 0 ]
  [[ "$output" == *"usage: check-packed-exports.mjs <tarball>"* ]]
}
