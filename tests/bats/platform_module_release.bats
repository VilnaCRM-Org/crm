#!/usr/bin/env bats

load 'test_helper'

OVERLAY="$PROJECT_ROOT/scripts/platform-module/overlay"

setup() {
  ROOT="$BATS_TEST_TMPDIR/platform-module"
  mkdir -p "$ROOT/scripts/ci" "$ROOT/config"
  cp "$OVERLAY/scripts/pack-platform.mjs" "$OVERLAY/scripts/lint-platform-api.mjs" \
    "$OVERLAY/scripts/check-packed-exports.mjs" "$OVERLAY/scripts/check-shared-container.sh" \
    "$ROOT/scripts/"
  cp "$PROJECT_ROOT/scripts/ci/import-specifier-classifier.mjs" "$ROOT/scripts/ci/"
  cp "$OVERLAY/config/api-extractor.json" "$ROOT/config/"
  ln -s "$PROJECT_ROOT/node_modules" "$ROOT/node_modules"
  write_tree
}

put() {
  mkdir -p "$(dirname "$ROOT/$1")"
  printf '%s\n' "$2" > "$ROOT/$1"
}

write_tree() {
  put package.json '{
  "name": "@vilnacrm/platform-module",
  "version": "0.1.0",
  "license": "CC0-1.0",
  "exports": { "./di": "./dist/hooks/use-service.js" },
  "peerDependencies": { "react": "19.3.1" },
  "devDependencies": { "typescript": "5.9.3" }
}'
  put README.md '# platform-module'
  put config/source-exports.json '{
  "./di": "./src/hooks/use-service.ts",
  "./ui/ui-footer": "./src/components/ui-footer/index.tsx",
  "./ui/ui-footer/i18n/*.json": "./src/components/ui-footer/i18n/*.json",
  "./runtime-config/remote-path-cases": "./src/config/runtime-config/remote-path-cases.json"
}'
  put tsconfig.build.json '{ "compilerOptions": { "strict": true, "skipLibCheck": true } }'
  put src/components/ui-footer/vilna-logo.svg '<svg xmlns="http://www.w3.org/2000/svg"/>'
  put src/components/ui-footer/i18n/en.json '{ "footer": "Footer" }'
  put src/components/ui-footer/i18n/uk.json '{ "footer": "Footer" }'
  put src/components/ui-footer/i18n/README.txt 'not a catalog'
  put src/config/runtime-config/remote-path-cases.json '{ "rows": [] }'
  put dist/hooks/use-service.js "import { useMemo } from 'react';
export const useService = (token) => useMemo(() => token, [token]);"
  put dist/hooks/use-service.d.ts 'export declare const useService: (token: symbol) => symbol;'
  put dist/components/ui-footer/index.js "import logo from './vilna-logo.svg';
export default logo;"
  put dist/components/ui-footer/index.d.ts 'declare const footer: string;
export default footer;'
}

packed_manifest() {
  mkdir -p "$BATS_TEST_TMPDIR/unpacked"
  tar -xzf "$ROOT/platform.tgz" -C "$BATS_TEST_TMPDIR/unpacked"
  cat "$BATS_TEST_TMPDIR/unpacked/package/package.json"
}

@test "the packer writes dist targets for code and data keys and packs the imported assets" {
  cd "$ROOT"

  run node scripts/pack-platform.mjs platform.tgz

  [ "$status" -eq 0 ]
  [[ "$output" == *"pack-platform: wrote platform.tgz"* ]]
  run packed_manifest
  [[ "$output" == *'"./di": {
      "types": "./dist/hooks/use-service.d.ts",
      "default": "./dist/hooks/use-service.js"
    }'* ]]
  [[ "$output" == *'"./ui/ui-footer/i18n/*.json": "./dist/components/ui-footer/i18n/*.json"'* ]]
  [[ "$output" == *'"./runtime-config/remote-path-cases": "./dist/config/runtime-config/remote-path-cases.json"'* ]]
  [[ "$output" == *'"peerDependencies": {
    "react": "19.3.1"
  }'* ]]
  [[ "$output" != *devDependencies* ]]
  [[ "$output" != *'"type"'* ]]
  [ -f "$BATS_TEST_TMPDIR/unpacked/package/dist/components/ui-footer/vilna-logo.svg" ]
  [ -f "$BATS_TEST_TMPDIR/unpacked/package/dist/components/ui-footer/i18n/en.json" ]
  [ -f "$BATS_TEST_TMPDIR/unpacked/package/dist/components/ui-footer/i18n/uk.json" ]
  [ ! -e "$BATS_TEST_TMPDIR/unpacked/package/dist/components/ui-footer/i18n/README.txt" ]
  [ -f "$BATS_TEST_TMPDIR/unpacked/package/dist/config/runtime-config/remote-path-cases.json" ]
  [ -f "$BATS_TEST_TMPDIR/unpacked/package/README.md" ]
}

@test "the built DI bridge imports the container key the host shares" {
  cd "$ROOT"
  put dist/hooks/use-service.js "import { useMemo } from 'react';
import containerProvider from '@vilnacrm/platform-module/di/container';
export default function useService(token) {
    return useMemo(() => containerProvider.current().resolve(token), [token]);
}"

  run sh scripts/check-shared-container.sh dist

  [ "$status" -eq 0 ]
  [ "$output" = 'check-shared-container: dist/hooks/use-service.js imports @vilnacrm/platform-module/di/container' ]
}

@test "a DI bridge that reaches the container by a relative path fails, naming the file" {
  cd "$ROOT"
  put dist/hooks/use-service.js "import containerProvider from '../lib/di/container-provider.js';
export default containerProvider;"

  run sh scripts/check-shared-container.sh dist

  [ "$status" -eq 1 ]
  [ "$output" = "check-shared-container: dist/hooks/use-service.js does not import @vilnacrm/platform-module/di/container, so it would not share the host's container" ]
}

@test "a DI bridge that carries its own ContainerProvider fails even beside the key import" {
  cd "$ROOT"
  put dist/hooks/use-service.js "import provider from '@vilnacrm/platform-module/di/container';
class ContainerProvider {}
export default provider ?? new ContainerProvider();"

  run sh scripts/check-shared-container.sh dist

  [ "$status" -eq 1 ]
  [ "$output" = 'check-shared-container: dist/hooks/use-service.js carries its own ContainerProvider instead of importing @vilnacrm/platform-module/di/container' ]
}

@test "a DI bridge whose only key import is commented out fails, naming the file" {
  cd "$ROOT"
  put dist/hooks/use-service.js "// import provider from '@vilnacrm/platform-module/di/container';
import containerProvider from '../lib/di/container-provider.js';
export default containerProvider;"

  run sh scripts/check-shared-container.sh dist

  [ "$status" -eq 1 ]
  [ "$output" = "check-shared-container: dist/hooks/use-service.js does not import @vilnacrm/platform-module/di/container, so it would not share the host's container" ]
}

@test "a DI bridge that imports ContainerProvider from the key across lines passes" {
  cd "$ROOT"
  put dist/hooks/use-service.js "// ContainerProvider is shared with the host.
import {
  ContainerProvider,
} from '@vilnacrm/platform-module/di/container';
export default ContainerProvider;"

  run sh scripts/check-shared-container.sh dist

  [ "$status" -eq 0 ]
  [ "$output" = 'check-shared-container: dist/hooks/use-service.js imports @vilnacrm/platform-module/di/container' ]
}

@test "the shared-container check fails a dist with no DI bridge and a call with no directory" {
  cd "$ROOT"
  rm dist/hooks/use-service.js

  run sh scripts/check-shared-container.sh dist
  [ "$status" -eq 1 ]
  [ "$output" = 'check-shared-container: dist/hooks/use-service.js does not exist' ]

  run sh scripts/check-shared-container.sh
  [ "$status" -eq 1 ]
  [ "$output" = 'check-shared-container: usage: check-shared-container.sh <dist directory>' ]
}

@test "the packed tarball passes the packed-exports and packed-import check" {
  cd "$ROOT"
  node scripts/pack-platform.mjs platform.tgz

  run node scripts/check-packed-exports.mjs platform.tgz

  [ "$status" -eq 0 ]
  [[ "$output" == *"every key and import of platform.tgz resolves"* ]]
}

@test "the packer fails when an emitted file imports an asset the source tree lacks" {
  rm "$ROOT/src/components/ui-footer/vilna-logo.svg"
  cd "$ROOT"

  run node scripts/pack-platform.mjs platform.tgz

  [ "$status" -ne 0 ]
  [[ "$output" == *"dist/components/ui-footer/index.js imports ./vilna-logo.svg, but src/components/ui-footer/vilna-logo.svg does not exist"* ]]
  [ ! -e "$ROOT/platform.tgz" ]
}

@test "the packer fails an emitted import that resolves outside dist" {
  put dist/components/ui-footer/index.js "import logo from '../../../outside.svg';
export default logo;"
  put outside.svg '<svg xmlns="http://www.w3.org/2000/svg"/>'
  cd "$ROOT"

  run node scripts/pack-platform.mjs platform.tgz

  [ "$status" -ne 0 ]
  [ "$output" = 'pack-platform: dist/components/ui-footer/index.js imports ../../../outside.svg, which resolves outside dist/' ]
  [ ! -e "$ROOT/platform.tgz" ]
}

@test "the packer fails a data key whose source folder does not exist" {
  put config/source-exports.json '{
  "./di": "./src/hooks/use-service.ts",
  "./missing/*.json": "./src/missing/i18n/*.json"
}'
  cd "$ROOT"

  run node scripts/pack-platform.mjs platform.tgz

  [ "$status" -ne 0 ]
  [ "$output" = 'pack-platform: ./src/missing/i18n/*.json names the folder src/missing/i18n, which does not exist' ]
  [ ! -e "$ROOT/platform.tgz" ]
}

@test "the packer fails a data key that matches no source file" {
  rm "$ROOT/src/config/runtime-config/remote-path-cases.json"
  cd "$ROOT"

  run node scripts/pack-platform.mjs platform.tgz

  [ "$status" -ne 0 ]
  [ "$output" = 'pack-platform: ./src/config/runtime-config/remote-path-cases.json matches no file under src/config/runtime-config' ]
  [ ! -e "$ROOT/platform.tgz" ]
}

@test "the packer fails a code target that climbs out of ./src" {
  put config/source-exports.json '{
  "./di": "./src/hooks/use-service.ts",
  "./outside": "./src/../outside.ts"
}'
  cd "$ROOT"

  run node scripts/pack-platform.mjs platform.tgz

  [ "$status" -eq 1 ]
  local finding='./src/../outside.ts escapes ./src/ or is not normalized: it normalizes to'
  [ "$output" = "pack-platform: $finding ./outside.ts" ]
  [ ! -e "$ROOT/platform.tgz" ]
}

@test "the packer reports why tar could not start" {
  mkdir -p "$BATS_TEST_TMPDIR/node-only"
  ln -s "$(command -v node)" "$BATS_TEST_TMPDIR/node-only/node"
  cd "$ROOT"

  run env PATH="$BATS_TEST_TMPDIR/node-only" node scripts/pack-platform.mjs platform.tgz

  [ "$status" -ne 0 ]
  [ "$output" = 'pack-platform: tar failed: spawnSync tar ENOENT' ]
}

@test "the API lint fails a code key with no committed report and names no data key" {
  mkdir -p "$ROOT/api"
  printf '# di\n' > "$ROOT/api/di.api.md"
  cd "$ROOT"

  run node scripts/lint-platform-api.mjs

  [ "$status" -ne 0 ]
  [[ "$output" == *"code key ./ui/ui-footer has no committed api/ui-ui-footer.api.md"* ]]
  [[ "$output" != *"remote-path-cases"* ]]
  [[ "$output" != *"i18n"* ]]
}

@test "the API lint fails a committed report whose key was removed" {
  mkdir -p "$ROOT/api"
  printf '# report\n' | tee "$ROOT/api/di.api.md" "$ROOT/api/ui-ui-footer.api.md" "$ROOT/api/removed.api.md" >/dev/null
  cd "$ROOT"

  run node scripts/lint-platform-api.mjs

  [ "$status" -ne 0 ]
  [[ "$output" == *"api/removed.api.md names no code key of config/source-exports.json"* ]]
  [[ "$output" != *"has no committed"* ]]
}

@test "the API lint fails a source map with no code key as vacuous" {
  put config/source-exports.json '{ "./runtime-config/remote-path-cases": "./src/config/runtime-config/remote-path-cases.json" }'
  cd "$ROOT"

  run node scripts/lint-platform-api.mjs

  [ "$status" -ne 0 ]
  [[ "$output" == *"config/source-exports.json holds no code key: the check would pass vacuously"* ]]
}

@test "a local API run writes each report, and a later API change fails the lint" {
  put config/source-exports.json '{ "./di": "./src/hooks/use-service.ts" }'
  cd "$ROOT"

  run node scripts/lint-platform-api.mjs --local
  [ "$status" -eq 0 ]
  [ -f "$ROOT/api/di.api.md" ]
  grep -q 'export const useService: (token: symbol) => symbol;' "$ROOT/api/di.api.md"

  run node scripts/lint-platform-api.mjs
  [ "$status" -eq 0 ]
  [[ "$output" == *"every code key matches its committed API report"* ]]

  put dist/hooks/use-service.d.ts 'export declare const useService: (token: string) => symbol;'
  run node scripts/lint-platform-api.mjs
  [ "$status" -ne 0 ]
  [[ "$output" == *"the API of ./di differs from api/di.api.md or failed to extract"* ]]
}

@test "the API lint fails a source target that is neither a code nor a data target" {
  put config/source-exports.json '{
  "./di": "./src/hooks/use-service.ts",
  "./legacy": "./src/legacy/index.mjs"
}'
  cd "$ROOT"

  run node scripts/lint-platform-api.mjs --local

  [ "$status" -eq 1 ]
  local finding='config/source-exports.json maps ./legacy to ./src/legacy/index.mjs, which is'
  finding="$finding neither a .ts/.tsx code target nor a .json data target under ./src/"
  [ "$output" = "lint-platform-api: $finding" ]
  [ ! -e "$ROOT/api/di.api.md" ]
}

@test "the API lint fails a source target that climbs out of ./src" {
  put config/source-exports.json '{
  "./di": "./src/hooks/use-service.ts",
  "./outside": "./src/../outside.json"
}'
  put outside.json '{}'
  cd "$ROOT"

  run node scripts/lint-platform-api.mjs --local

  [ "$status" -eq 1 ]
  local finding='config/source-exports.json maps ./outside to ./src/../outside.json, which'
  finding="$finding escapes ./src/ or is not normalized: it normalizes to ./outside.json"
  [ "$output" = "lint-platform-api: $finding" ]
  [ ! -e "$ROOT/api/di.api.md" ]
}

@test "a local API run fails a type the entry point uses but does not export" {
  put config/source-exports.json '{ "./di": "./src/hooks/use-service.ts" }'
  put dist/hooks/token.d.ts 'export interface Token {
  id: symbol;
}'
  put dist/hooks/use-service.d.ts "import type { Token } from './token';
export declare const useService: (token: Token) => symbol;"
  cd "$ROOT"

  run node scripts/lint-platform-api.mjs --local

  [ "$status" -eq 1 ]
  local forgotten='(ae-forgotten-export) The symbol "Token" needs to be exported by the entry'
  [[ "$output" == *"$forgotten point use-service.d.ts"* ]]
  [[ "$output" == *"the API of ./di differs from api/di.api.md or failed to extract"* ]]
}

@test "the release checksum falls back to shasum -a 256 where sha256sum is missing" {
  local tools="$BATS_TEST_TMPDIR/no-sha256sum"
  mkdir -p "$tools"
  printf '#!/bin/sh\nprintf "shasum %%s\\n" "$*"\n' > "$tools/shasum"
  chmod +x "$tools/shasum"
  local probe='probe: ; @$(PLATFORM_SHA256SUM) platform.tgz'
  cd "$ROOT"

  run env PATH="$tools" "$(command -v make)" -s -f "$OVERLAY/make/release.mk" --eval "$probe" probe

  [ "$status" -eq 0 ]
  [ "$output" = 'shasum -a 256 platform.tgz' ]

  printf 'tarball\n' > platform.tgz
  run make -s -f "$OVERLAY/make/release.mk" --eval "$probe" probe

  [ "$status" -eq 0 ]
  [ "$output" = "$(sha256sum platform.tgz)" ]
}

@test "a bare make in the package prints the target help instead of running a gate" {
  local package="$BATS_TEST_TMPDIR/package" tools="$BATS_TEST_TMPDIR/help-tools"
  mkdir -p "$package/make" "$tools"
  cp "$OVERLAY/Makefile" "$package/"
  cp "$OVERLAY"/make/*.mk "$package/make/"
  ln -s "$(command -v grep)" "$tools/grep"
  ln -s "$(command -v awk)" "$tools/awk"

  run env PATH="$tools" "$(command -v make)" -s -C "$package"

  [ "$status" -eq 0 ]
  [[ "$output" == *"Usage:"*"make [target]"* ]]
  [[ "$output" == *"help "*"List every target with what it does (the default goal)"* ]]
  [[ "$output" == *"lint "*"Run every static gate family at crm's thresholds"* ]]
  [[ "$output" == *"platform-package "*"Build dist, check the API reports"* ]]
  [[ "$output" != *"No such file or directory"* ]]
}
