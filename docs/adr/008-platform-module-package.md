# ADR-008: A versioned platform package shared by the shell and every remote

- Status: Proposed
- Deciders: [@kravalg](https://github.com/kravalg)
- Date: 2026-12-08

**Technical Story**: [ADR-007](./007-user-module-federated-remote.md) ships the user module as a
federated remote from its own repository. The code the shell and that remote both need becomes a
versioned package, `@vilnacrm/platform-module`, released from its own repository and installed by
the shell and every remote. The owner chose that home on 2026-12-08: decision O3 in the plan
bundle's run summary, linked under Links, whose RP-1 to RP-29 decisions this ADR applies. RP-20 to
RP-28 are its rulings on readiness rounds 8 to 10, and RP-29 folds the round-11 corrections into the
stories. On 2026-12-09 the owner added O5, "the platform follows the module shape; package and
repository stay", which RP-37 carries out (see "Internal layout"), and RP-34, which puts crm#417's
flag provider in the platform. On 2026-12-10 the owner added O6, which names every extracted
repository and package `<name>-module` and supersedes O5's names, and O7, which starts the
platform at `0.1.0` and reverses RP-9's `1.0.0` start (see "Internal layout" and the "Version line"
below). Issue
[#419](https://github.com/VilnaCRM-Org/crm/issues/419) tracks the work.

## Context and Problem Statement

On `main` at `cb7b54f2a` the user module imports 73 distinct shell paths: observability, the HTTP
client and request deadline, resilience, error handling, security events, the locale formatter,
runtime and environment config, connectivity, the chunk loaders, the DI bridge, the route contract
types, hooks, `ui-*` seams and the theme. Two of those edges are cycles: `useService` statically
imports the shell DI aggregator, which imports the user registrars, and
`src/utils/error/error-parser.ts` imports `ApiError` from the module barrel. The session the
module holds today guards every protected route of every module.

Once the module builds as a remote, that code must exist exactly once at runtime, as federation
`shared` singletons, and the remote's repository must compile against the same contract the shell
provides. Issue #123's Contacts, Deals and Activities modules will need the same contract without
depending on the user module. The questions are where that code lives, how it is imported, how it
is released and versioned, and how the gate policies that every repository enforces stay equal.

## Decision Drivers

- Owner decision O3 (2026-12-08): the platform's release cadence, history and gates belong to the
  repository that owns it. No consumer, crm included, installs it from a crm release or waits for
  one.
- No gate is weakened, in value or in effect. crm's coverage, mutation scope, jscpd,
  `make lint-metrics` and `src/**` ESLint blocks are scoped to `src`, and the gate ratchet guards
  their configs. Code that leaves `src` leaves with its tests and is gated where it lives, at the
  same thresholds, as the user module is when it leaves for `user-module` (PRD FR-42).
- The import a module writes must read the same before and after the split, and must be the key
  federation matches in every build.
- A shared module keeps every export it provides, so one barrel shared whole ships everything.
- Decorators: tsyringe needs `design:paramtypes`, which esbuild cannot emit.
- Supply chain: a release asset is attested and signed like the CRM's other artifacts, and a
  consumer verifies it by digest, as it does `@vilnacrm/ui-toolkit`. The lockfile gate admits the
  npm registry and exact, named tarball URLs only (`scripts/ci/check-lockfile-registries.sh`).
- Notifications stay in crm as their own module, `src/modules/notifications` (O1, O2), so no
  notifications-module file belongs in the platform.
- The toolchain stays as it is: no Bun workspace and no new bundler in crm, and crm's `bun.lock`
  changes only for federation and the one platform URL dependency.

## Considered Options

1. **`src/platform/` imported by package specifier** — source in `src/platform/` with its own
   `package.json` (`@vilnacrm/platform-module`), imported everywhere only as
   `@vilnacrm/platform-module/<entry>`, and released from crm.
2. **A Bun workspace package** — `packages/platform-module/` as a workspace member.
3. **`src/platform/` imported through `@/platform`** — the same folder under the project alias.
4. **A separate repository from day one** — the platform moves to its own repository before the
   user module does. **Chosen (O3).**

## Decision Outcome

Chosen option: **"A separate repository from day one"**, by the owner's decision O3 of
2026-12-08. The ADR stays Proposed until Story 7.4 approves it.

The platform's first release and its first install both come from `VilnaCRM-Org/platform-module`
(name fixed by O6, which resolves Q-A). No crm release ever carries a platform tarball, so the
shell, `user-module` and issue #123's modules install the same artifact from the same place (RP-6,
PRD FR-51). The package name `@vilnacrm/platform-module` and every
`@vilnacrm/platform-module/<entry>` specifier are fixed from the O6 rename on and through every
phase, so no import in the shell or the module changes when the specifier starts resolving to the
installed package.

- **Sequence (RP-6).**
  1. Epic 2 carves the platform into `src/platform/` inside crm, as a staging folder. Story 2.22
     brings forward the platform halves Epic 3 would otherwise add after the platform has left:
     runtime config, `RemoteLoadError`, the container-provider mapping and the `ui` catalogs.
     Story 2.23 (W22) reshapes the folder to the module shape (RP-37, "Internal layout"), and
     Story 2.24 (W23) adds the gate-policy pack and the DI policy split.
  2. Epic 8 creates `platform-module` and cuts its first release (Stories 8.1–8.4, from W24). Story
     8.4 is blocked on an org admin creating the repository.
  3. Story 8.5 (W27) switches crm to the installed release and deletes `src/platform/**`, the
     platform catalogs included. In the same story crm's catalog generator and `make lint-i18n`
     read the `error-boundary` and `route-fallback` catalogs from the installed package, through
     its `exports` map and never a `dist` folder path, so `make i18n-generate` leaves
     `src/i18n/localization.json` byte-unchanged, and a missing installed catalog fails. Story
     3.13 keeps only the remote's catalog split (readiness R7 M-3).
  4. Epic 3 federates against the installed package, and Epic 6's `user-module` installs the
     platform from the `platform-module` release URL.

  PR #420 (issue #419) cannot merge before the first `platform-module` release exists. Epic 3 has no
  staging-folder fallback, because federating against the staging folder would contradict O3.
  ADR-007's fallback C, a build-time package if the FR-48 measurement fails, is a different
  fallback and is unchanged (RP-6).

- **Staging in crm, for the carve-out only.** The code being carved is crm code and the shell must
  stay green at every step, so ADR-007 step 2 runs here.
  - `src/platform/package.json` is a staging manifest (Story 2.1):
    `name: @vilnacrm/platform-module`, `version: 0.0.0`, `private: true`, and the `exports` map,
    which starts empty and never gains a `.` entry. Nothing packs or publishes it.
  - The published manifest is the Story 8.1 overlay's `package.json`, kept in crm under
    `scripts/platform-module/overlay/`: `version: 0.1.0`, `license: CC0-1.0`, not `private`, the
    published `exports` map below, and every third-party import as a `peerDependency` only (see
    "Package manifest" below).
  - **The published `exports` map (readiness R7 M-2).** It keeps the staging map's keys, every one
    and only those, but never its targets: the map is never copied unchanged. A staging target is a
    `.ts` source path whose name need not follow its key, and the tarball holds `tsc` output, not
    source. From Story 2.23 (see "Internal layout") the targets are, for example, `./di` →
    `hooks/use-service.ts`, `./error-handling` → `lib/error-handling/index.ts`, `./locale` →
    `lib/locale-formatter/locale-formatter-core.ts` and `./di/types` → `types/di/index.ts`.
    Before it they were `di/use-service.ts`, `error/index.ts`, `locale-formatter/…` and
    `di/types/index.ts`.
    - Story 8.1's overlay test compares the overlay's keys with the staging keys, never the
      targets.
    - The Story 8.2 packer (`platform-package`) writes each target from the staging one. A target
      `./<path>.ts`, relative to the platform root, becomes
      `{ "types": "./dist/<path>.d.ts", "default": "./dist/<path>.js" }`, where `tsc`'s per-file
      output puts it, so `./di` names `./dist/hooks/use-service.js`, and packed paths read
      `dist/config/…`, `dist/lib/…`, `dist/components/…` and `dist/features/…`. A JSON entry
      names the copy the packer places in the tarball.
    - The pack fails unless every key of the packed manifest resolves to a file inside the
      tarball, with a must-fail row for a key whose file is missing. The check resolves a key the
      way Node, TypeScript and Jest do, where only a key with exactly one `*` is a pattern
      (TypeScript 5.9.3 `hasOneAsterisk`, `lib/typescript.js:46035-46038`; Node 25.2.1 and
      `unrs-resolver` 1.12.2, the Jest 30 resolver, both refuse a two-`*` key when probed).
  - **The staging alias is per key (RP-20, readiness R8 MISSED-1).** The keys above keep their
    names, which deliberately do not follow file paths, and a path mapping never reads the nested
    `exports` map. So one wildcard `@vilnacrm/platform-module/*` → `src/platform/*` would send
    `./di/container` to a file that does not exist. Instead, every `exports` key gets one alias
    entry that maps exactly that key to that key's staging target, in the four places that already
    carry `@auth`:
    - `tsconfig.paths.json` holds static exact entries;
    - `rsbuild.config.ts`, `jest.config.ts` (also read by the integration and mutation configs) and
      `.storybook/main.ts` generate theirs from `src/platform/package.json` at config load, through
      one shared reader, `scripts/platform-staging-aliases.ts`. Jest 30 loads `jest.config.ts`
      natively, so it imports the reader with its explicit `.ts` extension, which
      `allowImportingTsExtensions` admits (`tsconfig.json`); if a loader still refuses it, that
      config inlines the same read, and the test below holds the copy to the map (RP-24);
    - `tests/unit/tooling/platform-specifier.test.ts` asserts that each config's alias set equals
      the `exports` key → target map, with must-fail rows for a missing key and for a wildcard
      entry such as `@vilnacrm/platform-module/*`. A one-`*` key (Story 2.22's catalogs) is mirrored
      by its own pattern, or expanded to one exact entry per matching file where a tool has no
      pattern alias, never by anything broader;
    - every Epic 2 story that adds an `exports` key adds its alias rows in the same change and
      lists the four configs. There is one such story per wave in W3–W22, so no two collide;
      Story 2.23 is alone in W22 and rewrites every target and the renamed keys;
    - the Story 8.1 overlay carries the same per-key map, rebased from `src/platform/` to `src/`,
      with its static entries in its own `tsconfig.paths.json` (see "Extraction"), so a
      self-reference such as `@vilnacrm/platform-module/di/container` resolves in
      `platform-module`'s own build, tests and Storybook.
  - Story 8.5 removes the four staging aliases. From then on `tsc` (`moduleResolution: bundler`,
    `tsconfig.json`), the bundler and Jest resolve the specifier through the installed `exports`
    map. Jest never uses a fixed mapper that guesses the file layout, such as `dist/$1/index.js` (R7
    M-2). Jest 30 matches the `default` condition with no `customExportConditions`
    (`jest-runtime` 30.5.2, `build/index.js:3428-3433`).
  - **The source-import gate (RP-21, readiness R9-1).** No platform specifier rule goes into
    `eslint.config.mjs`. Flat config replaces `no-restricted-syntax` and `no-restricted-imports`
    block by block, and the config gives type-only files, env, the locale formatter, hooks and
    `.tsx` components different selector sets. Epic 2 moves platform files of every one of those
    kinds, so one `src/platform/**` block would either drop a kind's selectors silently, with the
    issue-#189 rot guard still green because the selector lives on for other `src` files, or put
    the wrong set on a kind and turn lint red. Both bans are therefore one Jest tooling test,
    `tests/unit/tooling/platform-import-specifiers.test.ts`, in the shape of
    `tests/unit/tooling/performance-serving.test.ts`, which already pins source imports.
    - Its checker is a class in `scripts/ci/platform-import-specifiers.mjs` named by the
      class-naming table, for example `PlatformImportSpecifierValidator`. It parses every
      `src/**/*.{ts,tsx,js}` and `.storybook/**/*.{ts,tsx}` file with the TypeScript compiler API
      (`src/i18n.js` imports the env reader and the formatter core) and reads nine specifier
      forms: `import`, `import type`, `export … from`, `export type … from`, `export * from`,
      dynamic `import()`, the `import('x').T` type node, `import x = require('x')` and a plain
      CommonJS `require('x')` call (readiness R10-8).
    - **Inside rule (Story 2.4, widened by Story 2.10, RP-28).** From Story 2.4 a file under
      `src/platform/` uses no `@/` specifier (next bullet). Story 2.10 widens the rule to every
      alias of `tsconfig.paths.json` (`:4-10`: `@`, `@/…`, `@auth`, `@auth/…`, `@tests/…`,
      `@stories/…`, `@scripts/…`) except `@vilnacrm/platform-module/<key>`, and to any relative
      specifier that resolves outside `src/`.
    - **Outside rule (Story 2.21).** A file under `src/` outside `src/platform/`, or under
      `.storybook/`, uses no `@/platform`, `@/platform/…` or bare `@vilnacrm/platform-module`
      specifier, and no relative path into `src/platform/`.
    - **Key rule (Story 2.21).** Every `@vilnacrm/platform-module/<key>` specifier in those outside
      files is a key of `src/platform/package.json` `exports`. Story 8.5 points the rule at the
      installed `node_modules/@vilnacrm/platform-module/package.json`, so after the switch it is the
      assertion that every specifier crm imports is a key of the installed package.
    - **Rows.** A must-fail in-memory row for each rule and each specifier form, `require('x')`
      included, for each alias the widened inside rule bans and for a relative escape outside
      `src/`; corrected rows that stay silent (a relative import inside the folder,
      `@vilnacrm/platform-module/errors` from outside, `./api-errors` from Story 2.23); a vacuity
      guard, under which the walk finds at least one platform file and one outside file; and the
      real tree passes.
    - The dependency-cruiser rule `platform-is-leaf` still keeps `src/platform/` from importing
      anything else under `src/`, with its must-fail fixture.
  - **Imports inside the platform (standing rule R-1, readiness R8 MISSED-2).** A file under
    `src/platform/` imports another platform file only by a relative path that stays inside
    `src/platform/`, or by `@vilnacrm/platform-module/<key>`, never by `@/` or another alias.
    `platform-is-leaf` accepts an `@/platform/…` import, because its target stays under
    `src/platform/`, but `tsc`'s per-file emit never rewrites a path alias. Such an import would
    ship in the immutable tarball and, in crm, resolve through crm's own `@/*` alias into the
    `src/platform/` that Story 8.5 deletes. Story 2.4, the first story that moves a file into the
    folder, therefore adds the inside rule of the source-import gate above (RP-21), and Story 2.10
    widens it to every alias (RP-28). Story 8.2's packed-import check (below) catches whatever
    reaches the tarball anyway.
    - **Interim edges (RP-28, readiness R10-3).** Until its target moves, an import from a
      platform file into a `src/` file that a later story moves is a relative path that leaves
      the folder, because no alias is legal there. The moving story rewrites it, each story lists
      its interim edges, and `platform-is-leaf` (Story 2.21, W20) proves that none remain. The
      round-10 census found 18: Story 2.4 to 2.5 (`module-registrar`), Story 2.6 to 2.7
      (observability, 11), Story 2.6 to 2.8 (`request-deadline`, 5) and Story 2.10 to 2.13
      (`shell-slot`). A type that a moved file needs and a module still owns is not an interim
      edge: its platform half moves in the same story, as Story 2.15 does for the session-refresh
      outcome behind `./session/types` (round-10 census).
    - **Moved Storybook stories (RP-28).** Story 2.10 moves `error-fallback.stories.tsx` and
      `ui-notification-outlet.stories.tsx`, which import `.storybook/` files through `@stories/`
      today (`:4` and `:7`), and rewrites both to import nothing under `.storybook/`. The outlet
      story uses a decorator local to
      `src/platform/features/notification-outlet/components/notification-outlet/` over the platform
      outlet store and actions and the i18next default instance, and the fallback story a local
      no-op. The Story 8.1 overlay's `.storybook/preview` supplies the global decorators they need,
      with no shell import.
  - **Import classification (RP-22).** The platform's one ESLint edit is a setting. Story 2.4
    changes the `import/internal-regex` setting in `eslint.config.mjs` from `'^@(?:/|stories/)'` to
    `'^@(?:/|stories/|vilnacrm/platform-module/)'`, so eslint-plugin-import 2.32.0, whose `typeTest`
    tests that regex first (`lib/core/importType.js`), calls the specifier internal by name from
    the first key until after Story 8.5, while `@vilnacrm/ui-toolkit` stays external. Without it,
    a module file, whose nearest manifest is `src/modules/user/package.json` (`{}`), would see a
    target in `src/platform/` as external, and `import/no-extraneous-dependencies`
    (enabled in `eslint.config.mjs`), which returns early only for a non-external type
    (`lib/rules/no-extraneous-dependencies.js:194-200`), would fail every module import of a
    platform key; after Story 8.5, `import/order` would regroup every shell import of one.
    Story 2.4 pins the setting with a must-fail row, Story 8.5 passes `make lint-eslint` with no
    import-order edit, and Story 8.1's overlay ESLint config carries the same regex.
  - crm never packs, releases or tags the folder, and has no release target, API report or version
    check for it.
- **Entry granularity.**
  - **Area entries.** One entry per area: `di`, `di/container`, `session`, `routes`, `errors`,
    `observability`, `https-client`, `resilience`, `error-handling`, `error-reporting`,
    `security-events`, `locale`, `runtime-config`, `env`, `connectivity`, `reliability`,
    `notifications`, `locale-catalog`, `hooks/<hook>`, `ui/<seam>` and `ui/theme`. An area entry
    targets the one file that holds the area's public surface, and its name need not follow the
    path (`error-handling` → `lib/error-handling/index.ts`, `locale` →
    `lib/locale-formatter/…`). Story 2.23 renames `errors` to `api-errors` (RP-37).
  - **Three keys for files that outside importers need (RP-23, round 9 re-check MISSED-B).** Files
    that stay outside the platform import three moved files that no area entry targets, so each
    gets a key:
    - `config/zod` (Story 2.5) targets `src/platform/config/zod.ts`, the `z` that applies
      `z.config({ jitless: true })` (`src/config/zod.ts` before the move), which the CSP needs
      because `script-src` has no `'unsafe-eval'`. The auth and settings `response-schemas.ts`
      import it; the platform's env and runtime-config files import it relatively.
    - `di/types` (Story 2.5) targets `src/platform/di/types/index.ts`, a type-only barrel.
      `src/config/types/module-registrar.ts` moves to `src/platform/di/types/module-registrar.ts`,
      not to `src/platform/config/types/`. Story 2.9 adds `RegistrarSource`
      (`src/platform/di/types/registrar-source.ts`) to the barrel without changing the target. The
      shell aggregator `src/config/dependency-injection-config.ts`, the shell's registrar sources
      (`src/config/shell-registrar-source.ts`, `src/lib/federation/remote-registrar-source.ts`)
      and the user, auth, settings and notifications `di.ts` files import it; the platform's own
      registrars import it relatively.
    - `live-region/alternating-mark` (Story 2.8) targets
      `src/platform/live-region/alternating-mark.ts`. The settings `profile-section-form.tsx`
      and `use-copy-announcement.ts` import it; the platform's `notification-raise-builder.ts`
      imports it relatively.

    The paths in these three bullets are the paths before Story 2.23. From it, `di/types`
    targets `src/platform/types/di/index.ts`, `module-registrar.ts` and `registrar-source.ts`
    sit beside it, and `live-region/alternating-mark` targets
    `src/platform/utils/live-region/alternating-mark.ts`; `config/zod` keeps its target. The
    keys do not change.

  - **Per-file keys (the RP-23 rule).** Any other moved file that a file staying outside the
    platform imports, and that no key targets, gets a key named after its platform path. The story
    that moves the file adds the key, its alias rows (RP-20) and the new specifier of each
    importer. A census of the tree at `92a9977bc` found 50 (the RP-23 additions). The epics' key
    table marks them †, names each target and importer, and is the list of record; this one
    follows it:
    - Story 2.4: `errors/tokens`, `errors/abort-error-detector`, `errors/di`;
    - Story 2.5: `runtime-config/di`, `runtime-config/feature-flag-service`,
      `runtime-config/tokens`, `runtime-config/types`, `env/raw-env`;
    - Story 2.6: `https-client/http-error`, `https-client/http-error-guard`,
      `https-client/deadline-fetch-adapter`, `https-client/di`, `types/https-client`,
      `resilience/di`, `error/tokens`, `error/di`, `error-reporting/di`, `security-events/tokens`,
      `security-events/di`, `types/security-events`, `locale-formatter/di`;
    - Story 2.7: `observability/di`, `observability/tokens`,
      `observability/correlation-id-provider`, `observability/session-correlation`,
      `observability/unseen-failure-reporter`, `types/observability`;
    - Story 2.8: `reliability/page-reload-navigator`, `reliability/recovery-strategy-detector`,
      `reliability/reload-once-guard`, `reliability/reloading-chunk-loader`,
      `reliability/font-face-loader`, `reliability/post-load-prefetcher`,
      `reliability/request-deadline-factory`, `reliability/types`,
      `connectivity/browser-connectivity-adapter`, `connectivity/types`,
      `notifications/notification-values-adapter`, `notifications/notification-outlet-actions`,
      `notifications/types`, `hooks/types`;
    - Story 2.10: `ui/ui-button/phone-media`, `ui/error-boundary/error-fallback`,
      `ui/error-boundary/styles`, `ui/error-boundary/types`, `ui/theme/colors`,
      `ui/theme/focus-ring`, `ui/theme/mui-theme-shell-loader`, `ui/theme/themed-chunk-loader`,
      `ui/theme/types`.

    These are the names the stories add. Story 2.23 renames the confusing ones before Story 8.1
    freezes the key set (RP-37, "Internal layout"): the three `errors/*` keys become
    `error-parsing/*`, `error/*` becomes `error-handling/*`, `types/https-client`,
    `types/security-events` and `types/observability` become `<area>/types`, and `hooks/types`
    folds into `notifications/types`.

    `https-client/tokens.ts` needs no key of its own, because the `https-client` area entry
    targets it. The plan's own new code imports nine more platform files, keyed by the same rule
    (‡ in the table): `observability/pii-scrubber` and `observability/types` (Story 2.7),
    `session/use-session-token` and `session/types` (Story 2.14), `session/use-session-refresh`,
    `session/use-sign-out` and, only while crm#417 has not removed the sandbox branch,
    `session/sandbox-demo-restore-source` (Story 2.15), `session/use-session-redirect-state`
    (Story 2.20), and `reliability/remote-load-error` (Story 2.22, readiness R10-2). The last is a
    new file, `src/platform/reliability/remote-load-error.ts` (`src/platform/lib/reliability/`
    from Story 2.23): the shell's Story 3.3 loader
    imports `RemoteLoadError` from `@vilnacrm/platform-module/reliability/remote-load-error`,
    because the `reliability` entry targets `chunk-retry-loader.ts`, which does not export it. The
    key set is final at Story 8.1, before Epic 3, so a key Story 3.3 found missing would cost a
    second platform release.

    A key, not a wider area target, because after Story 8.5 the installed `exports` map resolves
    nothing else, and because a barrel would mix load times: `index.tsx` imports
    `mui-theme-shell-loader`, `font-face-loader` and `post-load-prefetcher` eagerly, while
    `theme.ts` belongs to the lazy `mui-theme` chunk. Each such key is a shared code entry, so a
    DI token module or a singleton such as `session-correlation` exists once at run time.

  - The `notifications` entry is the shared notification-outlet store (`src/platform/notifications`
    since Story 2.8, the `features/notification-outlet/` slice from Story 2.23). It is not the
    notifications module, which stays in crm (O2). The folder is named `notification-outlet` so it
    never reads as `src/modules/notifications`; the keys keep the `notifications` name. After
    Story 8.5 the notifications module imports it as `@vilnacrm/platform-module/notifications` (RP-2
    addendum).
  - The bare `@vilnacrm/platform-module` import is banned by the outside rule of the source-import
    gate (RP-21), so no barrel is shared whole and module-scope work in one area never lands in a
    page that uses another.
  - A `hooks/*` or `ui/*` entry exists only for a file that a shell file or another platform file
    imports. A file only one module imports stays in that module.
  - These are the code entries, 98 in all (the epics' key table). A type-only barrel such as
    `di/types` or a `*/types` key is one too: it has no `*` and a `.ts` target (readiness R8
    MISSED-6). Beside its one code key, `reliability/remote-load-error`, Story 2.22 adds four data
    keys: the catalog patterns `ui/error-boundary/i18n/*.json`, `ui/route-fallback/i18n/*.json`
    and `ui/ui-footer/i18n/*.json`, one `*` each, and `runtime-config/remote-path-cases`, a JSON
    fixture table. The footer catalog is the `footer` object Story 2.19 moves out of the auth
    catalog with the footer (readiness G15, R11-4). They ship package files that tools and tests
    read; federation never shares them (see "Federation"). From Story 2.23 the catalogs sit under
    `components/<seam>/i18n/` and the fixture table under `config/runtime-config/`; the data keys
    keep their names. At `e53aec66a` the staging map holds 94 keys; the 98 are the count after
    Story 2.22, and Story 2.23's renames net one key fewer, so the 98 code keys become 97: one
    merge and one fold remove two keys, and `./error-parsing/types` is new.
  - The DI area has three entries: `di` is the `useService` bridge, `di/container` is the
    `ContainerProvider` holder and `di/types` is the type-only barrel above. The auth paint path
    and the entry file import the holder only. The two dependency-cruiser rules that keep the
    bridge off them (`no-paint-path-import-di-bridge`, `no-eager-shell-import-di-bridge`) target the
    bridge file, each with a fixture that fails on the bridge and stays silent on the holder.
- **Ambient declarations travel with the platform (RP-26).** `tsc` reads a hand-written `.d.ts`
  but never emits it, so no platform file may rely on one that stays in crm.
  - **The MUI augmentation.** `src/styles/mui-augmentation.d.ts` adds `customColors`,
    `customFonts` and the `outlinedPill` button variant, which `theme.ts` passes to `createTheme`
    (`src/styles/theme.ts:16,20`) and `ui-button/theme.ts` declares (`:52-53`). Story 2.10 turns
    it into the type file `src/platform/ui/theme/types/mui-augmentation.ts`, with the same
    `declare module` blocks for `@mui/material/styles` and `@mui/material/Button` and an
    `import type` of the moved colour types, and deletes the crm file in the same change. Story
    2.23 moves it to `src/platform/types/theme/mui-augmentation.ts` under the unchanged key
    `./ui/theme/types` (RP-37).
  - Each platform file that relies on it carries one type-only re-export,
    `export type {} from '<relative>/types/theme/mui-augmentation'` (from Story 2.23; before it,
    `'<relative>/types/mui-augmentation'` next to `ui/theme/`). A scratch compile with crm's
    TypeScript 5.9.3 showed that this form applies the augmentation, is dropped from the emitted
    `.js` and is kept in the emitted `.d.ts`, so a consumer gets the augmentation with the
    declarations. `import type {}` is dropped from the `.d.ts`, and a bare side-effect import
    would ship an empty runtime module and fail `type-files-imported-as-type-only`.
  - The form fits the gates, read from their source. dependency-cruiser 17.4.3 marks an
    `export type … from` edge `type-only` (`src/extract/tsc/extract-typescript-deps.mjs:41-54`,
    `:105-107`), which that rule admits (`type-files-imported-as-type-only` in
    `.dependency-cruiser.js`). The logic-file selectors (`typeDeclarationSelectors` in
    `eslint.config.mjs`) ban only `TSInterfaceDeclaration` and `TSTypeAliasDeclaration`, and the
    type-only-files override (issue #88) bans runtime statements,
    not `declare module` blocks or type-only imports.
  - crm's shell and module files that read `customColors` get the augmentation through any
    program file that imports the platform theme. In staging the type file is in crm's program;
    after Story 8.5, `theme.d.ts` carries it to every program that imports
    `@vilnacrm/platform-module/ui/theme`, as the user module's `ui-form-input-field/theme.ts` does
    (`@/styles/theme` before the move, `src/components/ui-form-input-field/theme.ts:5`).
  - **The `*.svg` declaration.** crm keeps `src/assets/icons/svg.d.ts`, because the shell and the
    module import many SVGs; the platform imports one, the footer logo
    (`src/components/ui-footer/ui-footer-content/ui-footer.tsx:8`). `platform-module` gets its own
    copy from the Story 8.1 overlay, never from `keep.list` (readiness R11-5), outside crm's
    program, so the ambient module is never declared twice: in one program the two
    `declare module '*.svg'` blocks would merge and their exported `ReactComponent` would collide
    (TypeScript 5.9.3 `lib/typescript.js:52309-52312`, TS2451). crm's `include` takes
    `scripts/**/*` (`tsconfig.json`), so the copy stays outside only at a path that wildcard
    skips, a dot-directory, as the overlay's `.storybook/` is: `.ambient/svg.d.ts`, which the
    overlay's `tsconfig.json` and `tsconfig.build.json` name as `.ambient/**/*` in `include`.
    That the build's `rootDir: src` admits the unemitted `.ambient/` file is UNVERIFIED until the
    Story 8.4 companion pull request compiles it. Emitted declarations never name an SVG.
  - Story 8.1 adds an AC: the extracted tree type-checks with no file from outside it, with a
    must-fail row for a missing augmentation.
- **Extraction (RP-6, RP-5, D11).** `scripts/platform-module/bootstrap.sh` (Story 8.1) runs on a
  maintainer host, never in CI.
  - It runs `git filter-repo`, through a pinned, checksum-verified installer, with a keep-list
    (`scripts/platform-module/keep.list`) of `src/platform/**`, the platform tests and a declared,
    closed list of shared test utilities, and renames `src/platform/` to `src/`.
  - **The shared test utilities travel in the keep-list (RP-29).** The `tests/utils` helpers that
    import nothing from the shell or a module are on it: `assert-result.ts` (no imports),
    `config-block.ts` (one platform-file import, `:1`) and
    `a11y/{expect-no-a11y-violations,apply-a11y-exceptions,axe-config}.ts` (only each other,
    `@testing-library/react` and `jest-axe`). The Story 8.1 dry run (W24), whose overlay
    `tsconfig.json` keeps crm's `tests/**/*` include, therefore type-checks the moved tests that
    import them without waiting for a later wave. Story 8.3's `test-utils.list` copies nothing: it
    is a closed-set check that follows a platform test's imports through both shared roots,
    `tests/utils/**` and `tests/unit/utils/**`, and fails when a helper it reaches is not in that
    declared set, which also lists the `tests/unit/utils` helpers the platform tests use,
    `{contrast-ratio,emotion-style-rules,isolated-module,setup-bun-dom}.ts`.
    `tests/utils/override-runtime-config.ts` imports `@playwright/test` (`:1`) and serves
    crm's e2e harness, so it and its test stay in crm (readiness R11-2).
  - The keep-list also carries the listed pre-move path of every platform file, read with
    `git log --follow`, such as `src/modules/user/lib/api-errors/**`, so history from before the
    Epic 2 moves survives (RP-5). It holds both the pre-reshape and the post-reshape
    `src/platform/` paths, so Story 2.23's renames keep their history, plus the platform
    generators and templates of Story 2.23 (RP-37).
  - It applies a reviewed overlay kept in crm under `scripts/platform-module/overlay/`.
  - **The moved tests' closure (round-10 census).** A helper, builder, setup file or Jest
    environment that a moved test needs travels with it in the keep-list when it imports nothing
    from the crm shell or a module, for example `tests/builders/seed.ts`,
    `tests/jsdom-fetch-environment.cjs`, `tests/__mocks__/svg-stub.ts` and
    `tests/unit/utils/isolated-module.ts`. Otherwise the story that moves the test rewrites it to
    a platform-local helper under `tests/**/platform/`: a builders barrel typed without module
    types, an i18n helper built only from the platform catalogs, and a store reset over the
    platform stores. The overlay's integration setup starts a platform-local msw server with no
    user-service handlers, and its `jest.config.ts` drops crm's shell-logo mapping.
  - **Moved tests never reach the shell's composition (readiness R11-1, RP-29).** A moved test
    that resolves from the shell DI aggregator (`@/config/dependency-injection-config`) uses a
    child container built from the platform registrars only,
    `tests/integration/platform/utils/platform-test-container.ts`, which Story 2.4 creates and
    Stories 2.5, 2.6, 2.7 and 2.9 extend, and which Story 2.23 moves to
    `tests/integration/platform/helpers/`. Where
    a test checks the shell composition itself (`runtime-di`, `use-service`,
    `runtime.integration`), that half stays in
    crm and the platform half gets its own test. A moved test that reads crm's merged catalog,
    `@/i18n` or `tests/i18n/test-i18n.ts` (a fifth crm-bound helper) reads the moved platform
    catalogs through the platform i18n helper instead, and a test that leans on a shell hook, a
    module catalog or a module scrubber keeps that half in crm or uses test-local fixtures. Story
    8.1 AC 6 has must-fail rows for an aggregator import and a merged-catalog import.
  - **The overlay closes its own configs (round-10 census).** It carries the local modules the
    copied gate configs import: `scripts/ci/mutation-scope.mjs` with
    `scripts/ci/mutation-related-tests.mjs` for `stryker.config.mjs` (`:1`), and
    `config/typed-boundary-policy.js` for `eslint.config.mjs` (`:25`). It also carries
    `tsconfig.build.json` (see "Build and release") and the `*.svg` declaration (RP-26).
    - **The copied mutation script reads `tsconfig.paths.json` (readiness R11, RP-29).**
      `loadAliases` opens that file by name (`scripts/ci/mutation-related-tests.mjs`), on
      the path `buildImporterIndex` (`:118-119`) ← `relatedTestCounts` (`:159-160`) ←
      `packMutateShards` (`scripts/ci/mutation-scope.mjs`), which the merge job runs too
      (`scripts/ci/merge-mutation-reports.ts`). So the overlay ships its own
      `tsconfig.paths.json`, holding the per-key entries, `@tests/*` and `@/platform/*`, and the
      overlay `tsconfig.json` extends it, as crm's does (`tsconfig.json`). The copies stay
      byte copies, and a Story 8.1 AC 5 row fails when the file is missing.
    - **The Storybook SVG loader (readiness R11, RP-29).** crm's Storybook SVG rule loads a
      repository-local webpack loader by absolute path,
      `path.resolve(import.meta.dirname, 'svg-url-loader.cjs')` (`.storybook/main.ts`), which
      no import walk sees. The overlay carries `.storybook/svg-url-loader.cjs`, which requires
      only `node:crypto` and `node:path` (`:1-2`). Story 8.1 AC 7 resolves every literal
      `path.resolve(import.meta.dirname, …)` and `require.resolve(…)` in the overlay configs to a
      file in the extracted tree, with a must-fail row for a missing loader.
    - **Every bare specifier names a declared package (readiness R11-2, RP-29).** Story 8.1 AC 7
      requires each bare specifier in the walked files and the listed helpers to name an overlay
      devDependency or peer, with must-fail rows for `@apollo/client` and `@playwright/test`.
  - **crm does not check the overlay as platform-module (RP-24).** crm runs the unit tests that read
    the overlay's data files. Its ESLint never sees an overlay file (the global `ignores` in
    `eslint.config.mjs` name `scripts/**`), and the overlay's `.storybook/` is a dot-directory
    that a `**` include skips (TypeScript 5.9.3, `lib/typescript.js:22319-22322`). The overlay's
    own `tsc` (with `importHelpers: false`), ESLint and Storybook pass is first proven by the
    Story 8.4 companion pull request. crm's `tsconfig.json` `include` does take `scripts/**/*`,
    so `make lint-tsc` (`bun check`) also compiles the overlay's other `.ts`
    files under crm's settings. That is an extra check, not the platform-module one, and no
    `exclude` is added (R-5); Story 6.1 AC 6's seeded type error proves the include reaches the
    `user-module` overlay beside it.
  - The keep-list carries no path of the notifications module or feature. No
    `src/modules/notifications/**` file, no pre-move `src/modules/user/features/notifications/**`
    file and no notifications test under either name enters `platform-module` history, and the
    extraction check asserts they are absent (RP-5, PRD NFR-23). The outlet store behind the
    `notifications` entry (`src/lib/notifications` before the move) is a platform file, not a
    notifications-module path.
  - The result lands in `platform-module` as a companion pull request under that repository's own CI
    (Story 8.4).
- **Build and release in `platform-module` (RP-6, Story 8.2).** Story 8.2 absorbs the old Stories
  5.1–5.3.
  - `tsc` with legacy decorators and `emitDecoratorMetadata` emits one ES module per source file,
    with no per-entry bundling. A DI token `Symbol` or a module singleton therefore exists once,
    however many entries import it, and Story 8.2 fails a build that emits one source file into two
    entries.
  - **A build config of its own (round-10 census).** The overlay's `tsconfig.json` keeps crm's
    compiler options, which cannot emit as they stand: `noEmit` (`tsconfig.json`),
    `allowImportingTsExtensions` (`:25`), which TypeScript 5.9.3 refuses beside an emit (TS5096,
    `lib/typescript.js:10385`), `incremental` (`:27`) and an `include` wider than `src/`
    (`:32-42`). The Story 8.1 overlay therefore adds `tsconfig.build.json`, which extends it with
    `noEmit: false`, `allowImportingTsExtensions: false`, `emitDecoratorMetadata: true`,
    `declaration: true`, `rootDir: src`, `outDir: dist`, `include: ["src/**/*"]` without tests or
    stories, `incremental: false` and `types: ["node"]`. Story 8.2's `platform-package` runs
    `tsc -p tsconfig.build.json`. Story 8.1 AC 4 reads the file, with must-fail rows for
    `allowImportingTsExtensions: true`, a missing `emitDecoratorMetadata` and a `rootDir` other
    than `src`.
  - `process.env.NODE_ENV` and `REACT_APP_*` reads ship unfolded, for the shell build to fold
    (RP-8).
  - **No helper library (RP-24).** crm's `tsconfig.json` sets `importHelpers: true`. The
    overlay's build config sets `importHelpers: false`, so no emitted file imports `tslib`, which
    is not a peer.
  - **No `"type"` field (RP-24).** The packed manifest declares no `"type"`, so a bundler reads the
    emitted `.js` as `javascript/auto` and accepts the extensionless relative specifiers `tsc`
    keeps as written. Under `"type": "module"` rspack would read it as `javascript/esm` with
    `fullySpecified` (`@rspack/core` 2.3.4 `dist/index.js:8206-8240`) and reject them. Story 8.2
    has a must-fail row for `"type": "module"`. That the installed package builds under crm's
    rspack is UNVERIFIED until Story 8.5's CI build.
  - **One API report per code key (RP-24).** api-extractor 7.60.2 takes a single
    `mainEntryPointFilePath`, so it runs once per code key, read from the overlay's
    `config/source-exports.json`, with one committed report per key. A code key without a report
    fails, with a must-fail row. `ae-forgotten-export` is an error. The overlay's
    `platform-api-reports` target writes the reports for review; its `platform-package` target
    only checks them before it packs.
  - **Packed-import check (readiness R8 MISSED-2).** Beside the `exports` check, the pack fails
    unless every import and export specifier in `dist/**/*.js` and `dist/**/*.d.ts` is relative and
    reaches a file inside the tarball, or is bare and names a `peerDependency` or a self-referenced
    key of the packed `exports` map (`@vilnacrm/platform-module/<key>`).
    - A relative specifier `<s>` resolves the way the consumers resolve it (RP-24, readiness R9-2):
      the check tries `<s>`, `<s>.js` and `<s>/index.js` from a `.js` file, and `<s>.d.ts` and
      `<s>/index.d.ts` as well from a declaration file. An unresolvable one fails, with a must-fail
      row, and an extensionless import that resolves passes.
    - A must-fail fixture tarball with an `@/x` import fails it, so an alias import that slipped
      past the source-import gate cannot reach an immutable release. Another with a `tslib` import
      fails it, because `tslib` is not a peer.
    - **Non-code assets (RP-27).** `tsc` never copies a non-code file, so the packer copies every
      non-code file that an emitted `.js` imports relatively to the same relative path under
      `dist/`. Today that is `vilna-logo.svg`, which the footer imports as svgr's named
      `ReactComponent`. The check resolves such a specifier only as that exact file. A bats row
      fails a tarball whose `.js` imports an SVG the tarball lacks, and a positive row passes with
      it present. crm's svgr rule sets no `exclude` (`rsbuild.config.ts`), and
      `@rsbuild/plugin-svgr` 2.0.5 excludes nothing without one (`dist/index.js:62-74`), so the
      packed SVG compiles in crm after Story 8.5.
  - The release train follows the `@vilnacrm/ui-toolkit` precedent. The tarball, its `.sha256` and
    its cosign `.sigstore.json` bundle are attached in the release-create step, before the release
    is published as immutable, because an immutable release refuses later uploads
    (`docs/ui-toolkit.md`). The release also carries SLSA build provenance and a CycloneDX
    SBOM.
  - A release is cut only from a commit whose main verification passed every gate, the pattern of
    crm's own release (`.github/workflows/autorelease.yml`).
  - The build tools are `tsc` and `api-extractor`, both `platform-module` devDependencies. Neither
    becomes a new crm devDependency. esbuild is not used, because it cannot emit
    `design:paramtypes` (Decision Drivers). This supersedes the esbuild assumption of D4 (RP-7).
- **Version line (RP-9, reversed by O7).** `platform-module` starts at `0.1.0` and stays on `0.x`
  until the owner declares its public API stable (owner decision O7, 2026-12-10). The first
  release is tag `v0.1.0` and tarball `vilnacrm-platform-module-0.1.0.tgz`. RP-9 had chosen `1.0.0`
  so that a `0.x` line would not turn minor releases into lockstep releases; O7 reverses that and
  accepts the cost recorded below. `user-module` also starts at `0.1.0` under the same rules.
  - **Version rule while the base version's major is 0.** The per-key API reports and the
    conventional-commit rule of `check-platform-version` require at least a minor bump for a
    breaking change (a removed or renamed `exports` key, a narrowed API report, a `type!:` header
    or a `BREAKING CHANGE:` footer), at least a patch bump for a compatible change (an added
    `exports` key, a widened API report, a `feat` commit) and a patch bump for a `fix` commit. The
    check fails closed without a merge base.
  - **Graduation.** A bump from `0.x` to `1.0.0` or above passes only when a commit in the checked
    range carries the git trailer line `Release-As: <head version>` (for example
    `Release-As: 1.0.0`), the owner's explicit declaration that the public API is stable. Without
    it the check fails naming the trailer.
  - **From `1.0.0` on** the rules are unchanged: a breaking change needs a major bump, a compatible
    change a minor bump and a `fix` a patch bump, with the major-bump ratchet over the API reports.
  - **Consequence.** Federation shares every platform code entry as a `strictVersion` singleton
    whose `requiredVersion` stays `^<installed version>`. A caret on `0.x` admits only that minor
    (`^0.1.0` admits `0.1.x` only). So on `0.x` every minor release, which is a breaking one, is a
    coordinated release in which the shell and every remote move together, and a remote built on
    a new minor cannot run on an older shell. Patches stay host first: the shell takes a patch
    before any remote built on it, so the shell's provided version satisfies every remote's
    `requiredVersion`. The `1.0.0` start existed to avoid exactly this lockstep; the owner accepts
    the cost until the API is stable. After graduation a minor release rolls out host first too.
  - At container start, the live config render (`scripts/render-app-config.js` today, carried
    forward by #417's renderer) reads the pinned remote's `mf-manifest.json` shared
    `requiredVersion` for every platform code entry and singleton key. It fails the start when the
    shell does not provide a satisfying version, so a values-only remote bump cannot ship a
    mismatch (RP-13, PRD FR-54, Story 3.18).
  - The runtime image has no application `node_modules`: `serve-base` copies in only `node`, the
    `serve` tree, four scripts and `config/` (`Dockerfile`), and the runtime stages add
    `dist` (`Dockerfile`). The provided versions therefore come from the shell build's own
    `mf-manifest.json` shared entries, which hold the versions written from the installed
    manifests (RP-8). That the rsbuild manifest carries them is UNVERIFIED; Story 3.18 proves it
    with a fixture.
  - For the same reason the render requires only Node built-ins (`fs`, `path`; today it requires
    `fs` alone, `scripts/render-app-config.js`), and the range comparison lives in the render
    file. It accepts exact versions and `^`, `~` and `>=`/`<` ranges and fails closed on any other
    form, with a unit row for each (readiness R8 MISSED-5, Story 3.18).
- **Distribution and supply chain (RP-7, PRD FR-51, FR-52).**
  - **Tarball by URL.** The platform ships as a GitHub release tarball installed by URL, the
    ui-toolkit precedent. It is the only shape the lockfile gate admits:
    `scripts/ci/check-lockfile-registries.sh` allows only `registry.npmjs.org`, sanctions one
    exact toolkit pair, and rejects `github:`, `git`, `file:` and `link:` specifiers.
  - **Reviewed allowlist growth.** That gate gains one more exact package/URL pair:
    `@vilnacrm/platform-module` and its release URL. This ADR records the growth.
    `config/gate-thresholds.manifest.json` does not cover the script, so the gate ratchet cannot
    see it. A tooling test therefore pins the sanctioned set to exactly the toolkit pair and the
    platform pair (Story 8.5).
  - **Pin verification.** The ui-toolkit verifier (`scripts/ci/ui-toolkit/*.mjs`) is generalised
    behind an injected policy and gains a `platform-module` policy, with
    `config/platform-module-checksums.json` and the `lint-platform-module` and
    `update-platform-module` targets in `make lint` and `CI_LINT_TARGETS`. The refresher keeps the
    `release.immutable` rule (`scripts/ci/ui-toolkit/ui-toolkit-checksums-builder.mjs`) and
    the rule that the asset's server-side digest equals the tarball's sha256 (same file, lines
    162-179). It adds:
    - the cosign `--certificate-identity` and OIDC-issuer check the toolkit pin gets from #418
      S20.2 (UNVERIFIED: S20.2 has not landed);
    - a named list of check runs that must be green on the tagged `platform-module` commit.
  - **Package manifest.** The published manifest, the Story 8.1 overlay's, not the private
    staging one, has `license: CC0-1.0`, which `ALLOWED_LICENSES` already carries
    (`Makefile`), and is public, not `private`, so `make lint-licenses` scores it instead of
    skipping it (`scripts/ci/check-licenses.mjs`). Every third-party import is a
    peerDependency, so crm's scored production closure gains no package. `lint-platform-module`
    fails if the install nests a `node_modules`, which would mean a second React, tsyringe or MUI.
    - **`@apollo/client` is not a peer (round-10 census).** Only the remote uses it (ADR-007), and
      the shared map leaves it out (Story 3.1 AC 2). The one platform file that names it,
      `import type { ApolloError }` in `src/services/observability/unseen-failure-reporter.ts:1`,
      would make it a peer by the rule above and a `platform-module` devDependency for `tsc`. Story
      2.7 replaces that import with a new type file, `link-failure.ts`, re-exported by the
      `./observability/types` barrel that the same story adds for `TextScrubber`. The file takes
      no key of its own; the barrel's key is one of the nine new-code keys (‡) of "Entry
      granularity". The must-fail fixture of Story 2.7 AC 2, which lands with `platform-is-leaf` in
      Story 2.21, fails an `import type` from `@apollo/client` under `src/platform/`, because
      `no-apollo-client-outside-data-layer` in `.dependency-cruiser.js` admits type imports.
      Its test value-imports `ApolloError` (`unseen-failure-reporter.test.ts:3`, used at `:20`,
      `:24` and `:48`), so Story 2.7 also rewrites the moved test with plain link-failure
      literals, and the `ApolloError` row stays in crm with the module (readiness R11-2).
    - **The peers' own installs (readiness R8 MISSED-3).** `platform-module`'s `tsc` build, Jest
      suites and Storybook need every peer installed. The overlay's `devDependencies` (Story 8.1)
      therefore list every peer the platform imports, at the range crm's `dependencies` declare,
      beside the gate and build tools at crm's `devDependencies` ranges. Story 8.1 AC 5 compares
      the overlay with crm's `dependencies` ∪ `devDependencies` and keeps its must-fail rows.
    - **`@vilnacrm/ui-toolkit` is a peer.** The `ui-typography`, `ui-container` and
      `ui-breakpoints` seams that move into the `ui` entries import it
      (`src/components/ui-typography/index.tsx:1`). Its peerDependency is the semver range
      `^0.8.0`, matching the 0.8.0 crm installs (`package.json`). The toolkit is not published
      to a registry (`docs/ui-toolkit.md`), so nothing can fetch it from that range:
      `platform-module`'s devDependency names crm's exact release URL, and `platform-module`'s
      lockfile family (Story 8.3) runs crm's own `scripts/ci/check-lockfile-registries.sh`,
      carried by the keep-list. Its sanctioned set is the toolkit pair today and, once Story 8.5
      adds it, the toolkit pair plus the `@vilnacrm/platform-module` pair. Only the toolkit pair
      can match in the platform's lockfile, which never resolves `@vilnacrm/platform-module`,
      the package it builds, so the platform's run admits exactly that one URL.
    - That bun accepts crm's URL-installed 0.8.0 as satisfying the `^0.8.0` peer, without nesting
      a second copy under `node_modules/@vilnacrm/platform-module/`, is UNVERIFIED. Story 8.5 AC 4,
      the nesting check of `lint-platform-module`, proves it.
    - **The OpenFeature SDK is a platform dependency (RP-34).** If crm#417 S18.3 lands, its
      provider factory, evaluation context, per-document latch and `waitForFlag` live behind the
      platform key `./runtime-config/flags`. `@openfeature/*` is then a platform
      `peerDependency` that crm installs. It is not a Module Federation share key, the remote
      neither bundles nor imports it, and the shell bootstraps the provider. M2 counts Module
      Federation dependencies only, so the SDK does not breach it.
  - **Public.** The repository and its releases are public, because the image build installs
    anonymously (`Dockerfile`).
  - **Drift.** Dependabot cannot bump a URL dependency (`docs/ui-toolkit.md`). A weekly
    platform-drift job in crm and `user-module` follows the `contract drift` pattern. It takes the
    latest version as the maximum of `releases/latest` and the highest semver tag, upserts one
    tracking issue through `scripts/ci/upsert-audit-issue.sh`, and turns red on a lookup failure.
  - **ADR drift on bumps.** A pin bump changes the `dependencies` map, which trips the ADR drift
    gate (`config/docs-policy.json`). Inside PR #420 this ADR meets it. A later routine bump
    takes the documented escape hatch, `[no-adr]` or `adr:not-required`, as a ui-toolkit bump does
    (`docs/ui-toolkit.md`). A bump that changes this decision updates this ADR instead.
- **Federation (RP-8, M1).**
  - Share keys are unchanged: `@vilnacrm/platform-module/<entry>`, explicit keys only, never a
    prefix or the bare barrel.
  - **Only code entries are shared (readiness R8 MISSED-6).** A code entry is an `exports` key with
    no `*` whose target is not `.json`. The data keys of "Entry granularity" are not: a pattern key
    names no single file to provide, and nothing at run time imports the fixture table, so a
    provide would put it in the host bundle for nothing. Story 3.1's map factory takes code
    entries only, and its "a platform export lacks a key" check is scoped to them, with must-fail
    rows for a share key that holds a `*` and for one whose target is JSON. The Story 3.4
    share-scope check uses the same scoping.
  - On the host, each shared key's `import` is a path request into the installed package,
    `./node_modules/@vilnacrm/platform-module/<exports default target>`, generated by
    `config/federation-shared.mjs` from the installed `exports` map. That target is the published
    `./dist/<path>.js` file (see "Staging in crm"), never a staging `.ts` path.
  - `@module-federation/enhanced` 2.9.4 force-includes a path request whether or not the host
    imports it, so an entry only a remote imports is still provided
    (`dist/src/lib/sharing/ProvideSharedPlugin.js:97-102, 185-200`).
  - A provide by path registers the configured version and infers none (`ProvideSharedPlugin.js`
    line 100), so `version` is written from the installed manifest.
  - That rspack's native share plugin force-includes a path request the same way is UNVERIFIED
    (A29). The share-anchor fallback now names installed paths.
  - The remote marks every platform code entry `import: false`, with `requiredVersion` from its own
    installed manifest under `strictVersion`.
  - The Story 3.4 share-scope check keeps its intent and its must-fail fixture. Its clause "the
    remote bundles no `src/platform` file" becomes "the remote bundles no file under
    `node_modules/@vilnacrm/platform-module/`", and the Story 3.5 check changes the same way.
  - **Env folding.** crm no longer compiles platform code from source. The platform's unfolded
    `process.env.NODE_ENV` and `REACT_APP_*` reads fold in crm's `source.define`
    (`rsbuild.config.ts`). That a define reaches a `node_modules` module is UNVERIFIED, so
    Story 8.5 proves it with a test.
- **Gate parity (RP-10, PRD FR-53).** Moving the platform out of crm takes it out of crm's
  coverage, mutation, ESLint, dependency-cruiser, CodeQL, jscpd, rust-code-analysis and Storybook
  gates, and the gate ratchet cannot see that.
  - `platform-module` runs the same gate set at the same thresholds (Story 8.3): coverage 100 for
    unit and integration, Stryker `break` 100 with the TypeScript checker, jscpd, rust-code-analysis
    metrics, class naming, the DI collaborator rules, dependency-cruiser, the `src/**` ESLint
    blocks, `compat/compat`, i18n parity, jest-axe, Storybook, CodeQL `security-extended`,
    gitleaks, Trivy, licences, commitlint, actionlint, zizmor and its own gate ratchet.
  - The policies come from the gate-policy pack below. The pack also carries a resolved-severity
    ESLint snapshot, produced by `scripts/ci/print-eslint-policy-config.mjs` and compared with no
    downgrade allowed, the paint-path DI-bridge reach rule, and `config/browser-support.json`.
  - Its dependency-cruiser config keeps every crm rule that checks edges inside
    `src/platform/**` today, with paths rebased to `src/`: `no-circular`, `no-orphans`,
    `no-shared-ui-to-http-client`, `components-no-direct-injectable-import` and both type-file
    rules, with a must-fail fixture for every source and target alternative in
    `scripts/check-depcruise-rules.mjs`. Three crm rules name `src/platform` paths but guard an
    edge between the platform and crm's own code: `no-components-import-feature-internals` and
    `no-providers-import-feature-internals` (platform into `src/modules/`) and
    `no-eager-shell-import-di-bridge` (crm's shell into the platform DI bridge). platform-module
    has no `src/modules/` and no crm shell, and `platform-is-leaf` already rejects any edge out
    of the package, so they stay in crm.
  - In crm, no coverage exclusion, coverage threshold, `coveragePathIgnorePatterns` entry,
    `stryker.config.mjs` value or `scripts/ci/mutation-scope.mjs` root is edited.
    `collectCoverageFrom` may only gain inclusions, such as the generalised verifier's path beside
    `scripts/ci/ui-toolkit/**` (`jest.config.ts`). Platform files leave `src/` with their tests
    and are measured where they live.
  - Every crm tooling test that reads a platform-bound path as text gains a non-vacuity assertion,
    and a counterpart in `platform-module`, in the same change.
  - Shared test utilities are copied into `platform-module` as a declared, closed set: the helpers
    the moved tests need that import nothing from the shell or a module, while the rest are
    rewritten to platform-local helpers (see "Extraction").
  - The mutation cache is keyed by path, so the first run after a move is cold. If a shard nears
    the kill switch, `MUTATION_SHARD_TOTAL` rises; `timeout-minutes` and `break` never move.
- **Gate-policy distribution (AD-15, Story 2.24, the old Story 2.23).** Each crm release attaches
  `crm-gate-policies-<version>.tgz` and its sha256 list (the `pack-gate-policies` target), attests
  the tarball with SLSA build provenance and signs it with keyless cosign into a
  `crm-gate-policies-<version>.tgz.sigstore.json` bundle uploaded beside it.
  - Part (a) holds the files that name no repository path, compared byte for byte:
    `module-shape.json` without its `platform` block, `class-naming-policy.js`,
    `metrics-policy.json`, `performance-budget.json`, a repository-agnostic
    `federation-shared.mjs`, `.markdownlint.yaml`, `gate-thresholds.manifest.json`,
    `browser-support.json`, the rules half of the DI collaborator policy, and the gate-ratchet
    scripts with the copy checker.
  - The `platform` block names a repository path (`src/platform` in crm, `src` in the Story 8.1
    overlay copy, none in `user-module`), so each repository owns it, as it owns
    `di-collaborator-paths.js` (RP-37). The packer and the copy checker drop that one key and
    digest the rest in one canonical form, so every other key and value is still compared
    exactly. `pack-manifest.json` names the consumer that must carry the block (`platform-module`)
    and the one that must not (`user-module`), and the checker fails on either mismatch. Story 8.1
    pins the overlay block's value.
  - The parameterised dependency-cruiser rules and the platform generators are not in the pack:
    they live in `.dependency-cruiser.js` and `plopfile.ts`, which name repository paths. They
    reach `platform-module` through the Story 8.1 keep-list and the Story 8.3 overlay, which runs
    the rules with the root `src`. `user-module` has no platform tree and gets neither.
  - Part (b) holds the gate-ratchet snapshot of every file `config/gate-thresholds.manifest.json`
    guards, plus the ESLint snapshot, compared by per-key direction. A copy may equal or tighten a
    threshold, never loosen it.
    - Three guarded files are also in part (a): `metrics-policy.json`, `performance-budget.json`
      and `gate-thresholds.manifest.json`. Part (a) governs them, so they stay exact copies that a
      consumer can neither loosen nor tighten, and each repository they apply to keeps crm's
      values. The tighten rule applies to the guarded files that are not copied whole, such as
      `jest.config.ts`, `stryker.config.mjs`, `.jscpd.json` and the `lighthouserc` files.
  - Each item names the repositories it applies to, so `platform-module` is not compared on budgets
    it has no counterpart for, and an applicable item that is missing fails.
  - The DI collaborator policy's repository paths move to a per-repository
    `di-collaborator-paths.js`, because a byte copy of crm's paths would fail the consumer's own
    stale-entry test.
  - A consumer checks both parts offline with its `lint-gate-copies` target, rewrites them only by
    a reviewed run of its `update-gate-copies` target, and runs a weekly drift job.
  - The consumer's trust anchor is the sha256 of the list that its committed `gate-policies/PIN`
    records: `lint-gate-copies` fails when the list differs from it or the pack from the list, and
    a new pin lands only through review. `update-gate-copies` downloads only the tarball and the
    list; it does not yet check the provenance or the cosign bundle. Verifying them there
    (`cosign verify-blob --bundle` against the identity of crm's `autorelease.yml`) is a
    follow-up, so the signature binds the pack to crm's release workflow for anyone who checks it
    but no consumer enforces it yet.
  - Until the first crm release after PR #420 merges publishes the pack, `platform-module` pins its
    copies to the head SHA of PR #420 and their digests, then moves to the pack by a reviewed
    update (RP-10).
  - The gates keep reading local files, which is why the policies are copied and pinned rather
    than imported from a package.
  - In crm, `scripts/ci/pack-gate-policies.mjs` writes `pack-manifest.json` and the part (a)
    copies, `make pack-gate-policies` packs them with the sha256 list, and `autorelease.yml`
    attaches both to the release, then attests and signs the tarball. A consumer runs
    `node scripts/ci/check-gate-copies.mjs --pack <dir> --consumer <name>`; an unknown consumer
    fails closed. Each snapshot entry carries a scope: `shared`, `app` (the Lighthouse and k6
    files, which `platform-module` skips) or, item by item, `crm` (the k6 `homepage` and
    `errorPages` endpoints and two crm-only Jest inclusions, which both consumers skip). The
    paint-path DI-bridge rule travels as `config/paint-path-bridge-rule.js`, a builder that takes
    the repository's paint-path roots and bridge file.
- **Notifications and the platform (RP-2, RP-5).**
  - No file of the notifications module (`src/modules/notifications/**`, O2), and no file under
    its pre-move path `src/modules/user/features/notifications/**`, enters the platform or its
    history (RP-5).
  - `notificationEventsUrl` stays in the platform's runtime-config schema
    (`src/platform/config/runtime-config/app-config-schema.ts`), because the schema moves
    whole. The accepted cost: changing a notification-only setting needs a `platform-module`
    release and a pin bump in crm.
  - The four-place runtime-config contract splits. The platform owns the flag union, the defaults
    and the schema. crm owns the committed block in `public/index.html`, and
    `tests/unit/tooling/runtime-config-contract.test.ts` reads the installed package. That block
    carries no `remotes` entry, because the key is optional in the schema; Jest supplies fixture
    pins, the container-start render writes the real one, and under the dev server Story 3.7 does
    (RP-12 as refined, ADR-007 part 4).
- **Module shape.** `config/module-shape.json` gains `components` in `module.allowedFolders` and
  `tests.moduleAllowedFolders`. The remote-only seams that auth and settings share (the form,
  password-field and server-field-error seams and the skeleton seams) leave `src/components/` and
  need a module-level home, because settings may not import auth. This grows an allowed-folder list
  by one reviewed word; it is recorded here and named in the pull-request body, and
  `module-shape.test.ts` keeps the single-copy rule.
  - **The platform root (RP-37, Story 2.23).** The file also gains a `platform` block, `root`
    (`src/platform` in crm, `src` in the Story 8.1 overlay copy) and `testsRoots`. The same
    constant drives the platform's shape rules (RP-10). `tests.moduleAllowedFolders` gains
    `config`, `hooks` and `utils`, which the platform test mirror needs and which give the user
    module's `hooks/` and `config/` a sanctioned test home. Both are reviewed shape changes, not
    relaxations, and `module-shape.test.ts` pins the block. Story 8.5 deletes the block from crm,
    where it would turn vacuous.
- **Who builds on it.** The shell, the `user-module` remote of ADR-007 and issue #123's modules.
  - A module that leaves crm depends on the platform and the toolkit, never on another module.
  - The notifications module stays an ordinary crm module under crm's existing module rules
    (`no-cross-module-imports` in `.dependency-cruiser.js`, and the public-API contract), so it
    may import shell code. It meets the platform-and-toolkit rule only when its own extraction is
    planned, which is out of scope here (RP-2). Once Story 8.5 lands, it imports the outlet store
    as `@vilnacrm/platform-module/notifications` (RP-2 addendum).

### Internal layout

The owner's decision O5 of 2026-12-09 reads "the platform follows the module shape; package and
repository stay" (RP-37). The package and the repository (O3) stay, and so does their separation
from crm; O6 below supersedes only the names O5 used. The inside of `src/platform/` changes:
Story 2.23
(W22, alone in its wave, after Story 2.22) reshapes it to `config/module-shape.json`, so it reads
like `src/modules/user`. Stories 2.1 to 2.22 keep their text on the earlier paths, and the plan's
architecture §4 maps those paths to the ones below. After Story 8.1 this tree is `src/` of
`platform-module`.

**Naming (O6, 2026-12-10).** The owner's decision O6 supersedes O5 for the names only. VilnaCRM
uses Module Federation, and each extracted repository and package is named `<name>-module`:
`VilnaCRM-Org/platform-module` with package `@vilnacrm/platform-module`, and
`VilnaCRM-Org/user-module` with package `@vilnacrm/user-module`. O5's "package and repository
stay" still holds for keeping the platform a separate package in its own repository; the earlier
names `crm-platform` and `crm-user` are superseded. The Module Federation container identifiers
(`crm_shell`, `user`) are not renamed by O6. Every `@vilnacrm/platform-module/<entry>` specifier
is fixed from this rename on.

```text
src/platform/
├── package.json        the exports map, the public API; still no "." key
├── README.md           the key → target table
├── config/             zod.ts, env/, runtime-config/
├── lib/                api-errors/, error-handling/, error-reporting/, https-client/,
│                       resilience/, observability/, security-events/, locale-formatter/,
│                       locale-catalog/, reliability/, routing/, di/, theme/
├── utils/              error-parsing/, live-region/
├── hooks/              use-page-title, use-arrival-focus, use-focus-on-mount, use-service
├── components/         ui-button/, ui-link/, ui-live-status/, ui-container/, ui-breakpoints/,
│                       ui-typography/, route-fallback/, error-boundary/, ui-footer/,
│                       ui-shell-content/, render-with-theme.tsx, types/<component>/
├── features/
│   ├── session/                stores/, hooks/, utils/, transformers/, types/
│   ├── notification-outlet/    stores/, hooks/, utils/, transformers/, components/, types/
│   └── connectivity/           stores/, utils/, types/
└── types/              one folder per config, lib or utils area, such as api-errors/,
                        error-parsing/, https-client/, observability/, di/, runtime-config/,
                        theme/
```

Module-level `store/` and `transformers/` are allowed and stay empty, with no placeholder files.
All 22 folders of today's tree are placed. Tests mirror the tree under
`tests/unit/platform/` and `tests/integration/platform/`, whose `utils/` becomes `helpers/`.

**Keys and their targets.** The `README.md` table is generated, and
`platform-specifier.test.ts` holds it equal to the `exports` map.

| Keys                                            | Target from Story 2.23                    |
| ----------------------------------------------- | ----------------------------------------- |
| `./config/zod`                                  | `config/zod.ts`                           |
| `./env`, `./env/raw-env`                        | `config/env/`                             |
| `./runtime-config` and its members              | `config/runtime-config/`                  |
| `./api-errors` (was `./errors`)                 | `lib/api-errors/index.ts`                 |
| `./error-parsing/*` (was `./errors/*`)          | `utils/error-parsing/`                    |
| `./error-handling` and its members              | `lib/error-handling/`                     |
| `./error-reporting`, `./resilience`             | `lib/error-reporting/`, `lib/resilience/` |
| `./https-client` and its members                | `lib/https-client/`                       |
| `./observability` and its members               | `lib/observability/`                      |
| `./security-events` and its members             | `lib/security-events/`                    |
| `./locale`, `./locale-formatter/di`             | `lib/locale-formatter/`                   |
| `./locale-catalog`                              | `lib/locale-catalog/`                     |
| `./reliability` and its members                 | `lib/reliability/`                        |
| `./routes`                                      | `lib/routing/index.ts`                    |
| `./di/container`                                | `lib/di/container-provider.ts`            |
| `./di`                                          | `hooks/use-service.ts`                    |
| `./hooks/<hook>`                                | `hooks/<hook>.ts`                         |
| `./ui/theme` and its non-type members           | `lib/theme/`                              |
| `./ui/theme/types`                              | `types/theme/`                            |
| `./live-region/alternating-mark`                | `utils/live-region/alternating-mark.ts`   |
| `./ui/<seam>`, `./ui/types`                     | `components/<seam>/`, `components/types/` |
| `./ui/<seam>/i18n/*.json`                       | `components/<seam>/i18n/`                 |
| `./<area>/types` of a config, lib, utils one    | `types/<area>/`                           |
| `./session` and its members                     | `features/session/`                       |
| `./notifications*`, `./hooks/use-notifications` | `features/notification-outlet/`           |
| `./ui/notification-outlet`                      | `features/notification-outlet/`           |
| `./connectivity` and its members                | `features/connectivity/`                  |

A feature's `types` key (`./session/types`, `./notifications/types`, `./connectivity/types`)
targets its feature's `types/` folder, and a `./ui/<seam>/types` key targets
`components/types/`, except `./ui/theme/types`, which targets `types/theme/`.
If crm#417 S18.3 lands, `./runtime-config/flags` (RP-34) targets `config/runtime-config/flags/`.

**Key forms and renames.** A key is a public API name for an area, not a folder path. Its form
is `./<area>` or `./<area>/<member>`, a type key is always `./<area>/types`, and no key starts
with `./types/`. The `./ui/*` keys stay, because `ui` is the area name for `components/`. Story
2.23 makes these renames, the only ones, before Story 8.1 freezes the key set and before Story
3.1 builds the share map from keys:

- `./errors` → `./api-errors`;
- `./errors/{di,tokens,abort-error-detector}` →
  `./error-parsing/{di,tokens,abort-error-detector}`;
- a new `./error-parsing/types` for the `ErrorParser` and `ParsedError` types the `./errors`
  barrel used to re-export;
- `./error/{di,tokens}` → `./error-handling/{di,tokens}`;
- `./types/https-client` → `./https-client/types`;
- `./types/security-events` → `./security-events/types`;
- `./types/observability` and `./observability/types` merge into `./observability/types`;
- `./hooks/types` folds into `./notifications/types`.

Kept on purpose: the `./notifications*` keys and `./hooks/use-notifications` (about 80
importer files, and the package prefix already separates them from `src/modules/notifications`), the
nine `*/di` registrar keys (collapsing them would change the aggregator order and the share-key
list), `./locale`, `./di`, `./di/container`, `./routes` and `./ui/*`. The set is frozen from Story
8.1; from the first release (0.1.0, Story 8.4) a rename or removal is a breaking release, a minor
bump while 0.x and a major from 1.0.0, and a share-key change, which the Story 8.2 API reports
and the breaking-bump ratchet catch. `platform-specifier.test.ts` gains a
key-form row (must-fail keys `./types/x` and `./error/x`), a target-shape row (each target's first
segment is a module-allowed folder, and a `features/<f>/` target's next segment a feature-allowed
one, must-fail `misc/x.ts`) and the `README.md` table row.

**Boundary differences from a module.** Four are accepted and recorded here:

- an `exports` map instead of an `index.ts` barrel, because keys keep eager and lazy files in
  separate share keys (ADR-017) and a bare import is banned (RP-21);
- per-area `di.ts` registrars instead of one `config/di.ts`, because the shell aggregator orders
  them and the per-area tokens are the injection API; the user module's `features/auth/di.ts`,
  `features/settings/di.ts` and `lib/apollo/di.ts` are the precedent;
- features are infrastructure slices without routes, reached only through `exports` keys;
- module-level `store/` and `transformers/` are empty.

**The same gates as a module.** The intra-module dependency-cruiser rules (`module-allowed-folders`,
`feature-allowed-folders`, `no-lib-to-features`, `no-cross-feature-imports`,
`no-feature-internal-imports`, `feature-hooks-file-convention`, `no-components-to-repositories`,
`no-components-to-store`, `no-store-to-feature-ui`, `tests-module-allowed-folders`,
`tests-feature-allowed-folders`) are rewritten in place over one capture constant,
`(src/modules/[^/]+|src/platform)`. The inter-module rules (`no-cross-module-imports`,
`no-module-internal-imports`, `no-composition-root-cross-module-imports`,
`no-components-import-modules`) stay on `src/modules` only, so the platform stays a leaf with no
carve-outs, bounded by Story 2.21's `platform-is-leaf`, `platform-declared-entries-only` and the key
rule. One platform-only rule, `platform-shared-layers-no-feature-import`, keeps `config`, `lib`,
`utils`, `hooks`, `components`, `types`, `store` and `transformers` from importing a platform
feature; it passes on today's graph. That takes the rule count from 54 to 55; the #420 review
then added `user-module-storybook-from-stories-only` and
`no-module-registrar-import-outside-module-root`, so the live count is 57. Every parameterised
rule gets a must-fail fixture rooted at the platform, and the platform feature globs join
`LOGIC_SOURCE_GLOBS` in `config/di-collaborator-paths.js`. Two new generator targets,
`new-platform-area` and `new-platform-feature`, print the `exports`, `tsconfig.paths.json` and
aggregator lines, never rewrite them, and `make verify-scaffold` round-trips both. Coverage,
mutation scope, jscpd, metrics and i18n already cover `src/**`, so no threshold moves.

**Why identity-bearing keys are singleton share keys.** Three runtime facts, verified on 2026-12-09,
decide it:

- `@module-federation/rsbuild-plugin` 2.9.4 deletes `optimization.runtimeChunk`, so a module the
  shell exposed from its own `remoteEntry` would be a second copy beside the one its chunks
  already hold;
- the DI tokens are non-global `Symbol('X')` values, so a token from a second copy never matches
  a registration made with the first;
- the `ApiError` and `HttpError` families are checked with `instanceof`, which fails across
  copies.

So every stateful or identity-bearing key is one `strictVersion` singleton share key that the
host provides and the remote consumes with `import: false`, never a runtime expose:
`./session`, `./di/container`, `./di`, `./notifications`, `./connectivity`, `./api-errors`,
`./https-client/http-error`, `./observability/session-correlation` and every `*/tokens` key.
Story 3.1 gains a must-fail test for it.

**Layouts not chosen (2026-12-09).**

- **`src/modules/core`, still published as a package.** It gets the module rules for free, but
  every shell and module edge into it fires `no-cross-module-imports`,
  `no-module-internal-imports`, `no-composition-root-cross-module-imports` and
  `no-components-import-modules`. It would need carve-outs in exactly the rules that define a
  module, and a broad path exemption would admit deep imports and a second bundled copy in the
  remote. It would also split `AbortErrorDetector` from its registrar.
- **No package; the shell exposes the shared code.** It reverses O3, runs `user-module`'s unit,
  integration and mutation suites on hand-written doubles, and depends on a fetched type archive
  crm has never emitted and on the unverified path provide (A29). The runtime facts above also
  rule out a shell expose for any identity-bearing key, and the shell's own folders are not
  governed by `config/module-shape.json`, so it would not deliver module parity either.
- **Rename-only in the flat layout.** It fixes the confusing names for much less churn but gives
  no shape parity. It stays the fallback if the move is declined.

## Positive Consequences

- The platform has one home, one release history and its own cadence from its first release. No
  crm release waits for it or carries it, and a platform fix a remote needs waits only for a
  platform release.
- Every consumer, crm included, installs and verifies the same signed, attested, immutable bytes by
  digest. No crm test can pass against platform source that no released tarball contains.
- The package boundary is physical. An undeclared subpath or the bare specifier fails to resolve in
  `tsc` and the bundler, and the platform cannot import shell code, because the shell is not in its
  repository.
- Per-file `tsc` output keeps `design:paramtypes` and one instance of every token and singleton,
  with no esbuild anywhere (RP-7). crm adds no build devDependency, build config, API report or
  release target for the platform.
- The two inversions still break both cycles: the `ContainerProvider` holder in `di/container`
  replaces `useService`'s static import of the shell aggregator, and the `ApiError` family moves
  into the `api-errors` entry (`errors` until Story 2.23), so `instanceof` holds across builds.
- The platform reads like a module: the same folder shape, dependency-cruiser rules, generator
  and must-fail fixtures as `src/modules/user`, so a reader and a gate need no second set of
  rules (RP-37).
- Share keys and import specifiers are final from Story 2.23, which makes the one-time key renames,
  and from the O6 package rename. After that they never change, so the switch from staging to the
  installed package touches configuration and pins, not source.
- `platform-module` is held to crm's thresholds by copied policies, a no-downgrade ESLint snapshot
  and a named-check verification of every pinned release, so the move removes no check in effect.
- A values-only remote bump cannot ship a shared-version mismatch past container start (FR-54).
- New modules depend on a contract that does not move when the user module does.

## Negative Consequences

- Every platform change during federation and measurement becomes a `platform-module` pull request,
  CI run and release, then a pin bump in crm. Story 2.22 brings the known platform halves forward,
  but Epics 3 and 4 can still find more.
- From Epic 3 on, PR #420 is blocked until an org admin creates `platform-module` and its first
  release exists, and there is no staging-folder fallback (RP-6). The repository is requested
  now, so the wait runs in parallel with Epics 1 and 2.
- A third repository carries the full gate set. Equality rests on the copied pack, the ESLint
  snapshot, the drift jobs and the release-from-verified-commit rule. A copied threshold is a
  second place a threshold lives: the digest pin and the snapshot comparison make a loosening
  visible, not impossible.
- The platform leaves crm's coverage, mutation, CodeQL and Storybook runs. A crm shell file that
  only a moved platform test covered, or a mutant that only a moved test killed, fails closed and
  needs a new crm test before Story 8.5 lands.
- The lockfile allowlist grows by one URL outside the gate ratchet's sight. The tooling test and
  this record are what make that growth visible.
- Pin bumps are manual, and each one trips the ADR drift gate and takes the escape hatch.
- Shared test utilities exist in three repositories and can drift. jscpd scans only `src`, so
  nothing flags that drift automatically.
- Env folding moves from a source compile to crm's define over a `node_modules` package, which
  stays unverified until Story 8.5's test.
- During staging the alias is a per-key map in four configs: every new `exports` key costs a
  static `tsconfig.paths.json` row, and the three generated configs must follow it, which the
  tooling test holds. A wildcard would be shorter and wrong.
- Every platform file an outside file imports needs its own key (RP-23), so the `exports` map
  holds 98 code keys after Story 2.22, 62 of them beyond the 36 area entries: the three named
  ones, the 50 the census found and the 9 the plan's own code needs. Story 2.23's merge, fold and
  new `./error-parsing/types` leave 97. Each key costs alias rows during staging, a
  share key, a host provide and an API report, and a key once published can only leave in a breaking
  release (a minor while 0.x, a major from 1.0.0).
- The source-import gate is a Jest test rather than an ESLint rule (RP-21), so an editor shows no
  inline error for a banned specifier; it fails in the unit suite instead.
- Until their targets move, 18 platform imports leave the folder by relative path (RP-28). Both
  failure modes fail closed: a moving story that forgets one leaves a path that no longer
  resolves, which fails its `make lint-tsc`, and an edge to a file that never moves fails
  `platform-is-leaf` in Story 2.21.
- The boundary costs two ambient-declaration workarounds (RP-26): every platform file that
  relies on the MUI augmentation carries a type-only re-export of it, and the `*.svg`
  declaration exists in both repositories, with the overlay copy at a path crm's `include` skips.
- `@vilnacrm/ui-toolkit` is both a peer and a URL devDependency of `platform-module`. Whether bun
  satisfies the peer from crm's URL install without nesting stays unverified until Story 8.5.
- A strict-singleton mismatch between a host and a remote fails at runtime as a load error.
  Host-first patch upgrades, the container-start `requiredVersion` check and the contract checks of
  ADR-007 must catch it before promotion.
- While `platform-module` is on `0.x` (O7), `^0.1.0` admits only `0.1.x`, so every minor release,
  which is a breaking one, is a coordinated release in which the shell and every remote move
  together. Patches stay host first. The `1.0.0` start of RP-9 existed to avoid this; the owner
  accepts the cost until the API is declared stable with a `Release-As` trailer.
- A notification-only runtime setting needs a platform release (RP-2). So does any new runtime flag
  or URL setting, because the platform owns the flag union, the defaults and the schema.
- The first mutation run after each move is cold; a shard near the kill switch is answered with
  more shards, never a longer timeout. Story 2.23 moves the whole platform scope at once, so its
  incremental run is close to a cold run of all of it.
- Folders and keys diverge on purpose (RP-37): a key names an area, not a folder, so `./di`
  targets `hooks/use-service.ts`, `./ui/*` targets `components/`, and `./notifications*`
  targets `features/notification-outlet/`. A reader maps them through the `README.md` table,
  which the tooling test holds equal to the `exports` map.
- Story 2.23 is wide: about 233 source files, 165 test files, about 80 importer files of renamed
  keys (about 109 counted per key) and about 60 gate path strings move in one story. A
  mis-globbed policy path would weaken a gate silently, which the resolved-ESLint before/after
  diff and the must-fail fixtures over both roots are there to catch.
- The platform's `ui` seam stories leave crm's Storybook and its published catalogue. Whether
  `platform-module` publishes its own catalogue, or crm composes it, is still open (UNVERIFIED).

## Pros and Cons of the Options

### `src/platform/` imported by package specifier

Source under `src/platform/`, imported only as `@vilnacrm/platform-module/<entry>` and released from
crm.

#### Good (specifier)

- Every `src`-scoped gate covers it unchanged.
- The import specifier and the federation share key are the same here, in the remote and after
  the split.
- No workspace, so `bun.lock` does not change for the layout.
- It is the staging layout the chosen option uses during the carve-out.

#### Bad (specifier)

- An alias in four configs makes a folder look like an installed package, which a reader has to
  know.
- The folder is versioned independently of the repository around it.
- The platform is released from crm, so a platform fix a remote needs waits for a crm release, and
  every crm release carries the platform tarball. O3 rejects this.
- The platform's build and release tooling joins crm: a `tsconfig.build.json`, api-extractor and
  its API report, and four make targets.
- One specifier resolves to source here and to a tarball elsewhere, so a test here can pass
  against code no released tarball contains.

### A Bun workspace package

`packages/platform-module/` as a workspace member that the shell depends on.

#### Good (workspace)

- The package boundary is physical, and the package manager resolves it.

#### Bad (workspace)

- Coverage, mutation scope, `tsconfig.stryker.json`, `.jscpd.json`, `make lint-metrics` and the
  ESLint blocks are scoped to `src`, so every one of them would need widening under the gate
  ratchet.
- Adds a workspace to the toolchain and the lockfile.

### `src/platform/` imported through `@/platform`

The same folder under the existing project alias.

#### Good (`@/platform`)

- No new alias.

#### Bad (`@/platform`)

- Every import changes at the split, when the module has to use the package name.
- The federation share key would differ between the host, which writes `@/platform`, and the
  remote after the split, so the singleton would not match.

### A separate repository from day one (chosen)

The platform moves to its own repository before the user module is federated.

#### Good (separate repository)

- The final ownership from the start, with its own release cadence and history.
- The carve-out still runs in crm as staging, and Story 2.22 lands the platform halves federation
  needs before the extraction.
- Every consumer installs the same verified release; there is no crm-only source path.
- crm gains no platform build tooling.
- ADR-007's fallback C (option C) still consumes the installed package, so the outcome of the
  measurement does not change where the platform lives.

#### Bad (separate repository), accepted with mitigations

- Every platform change after the extraction, during federation and measurement, becomes a
  cross-repository release before the contract has settled. Mitigation: Story 2.22 brings the
  known halves forward. While the platform is on `0.x` (O7), a breaking release is a minor release
  and a coordinated one for the shell and every remote; patches stay host first, and the owner
  accepts the cost until the API is declared stable.
- A third repository carries the full gate set while the measurement that may select ADR-007's
  fallback C is still open. Mitigation: the gate-policy pack with the ESLint snapshot, the
  named-check verification of each tag, and the release-from-verified-commit rule (RP-7, RP-10).
- PR #420 is blocked on an org admin and on the first platform release, with no staging-folder
  fallback (RP-6). Mitigation: the repository is requested now, in parallel with Epics 1 and 2.
- The lockfile allowlist grows outside the gate ratchet's sight. Mitigation: this record, plus a
  tooling test that pins the sanctioned set.
- Dependabot cannot bump the pin. Mitigation: the weekly platform-drift job.

## Links

- [Issue #419: the user module microfrontend](https://github.com/VilnaCRM-Org/crm/issues/419)
- [ADR-007: Ship the user module as a federated remote](./007-user-module-federated-remote.md)
- [ADR-001: Module Federation vs Single-SPA](./001-module-federation-vs-single-spa.md)
- [The `@vilnacrm/ui-toolkit` URL-install precedent](../ui-toolkit.md)
- [Plan bundle: run summary, owner review of
  2026-12-08](../../specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md#owner-review-2026-12-08-re-plan)
- [Plan bundle:
  architecture](../../specs/user-module-microfrontend/planning-artifacts/architecture-user-module-microfrontend-2026-12-07.md)
- [Plan bundle:
  PRD](../../specs/user-module-microfrontend/planning-artifacts/prd-user-module-microfrontend-2026-12-07.md)
- [Plan bundle:
  epics](../../specs/user-module-microfrontend/planning-artifacts/epics-user-module-microfrontend-2026-12-07.md)
- [Issue #123: three real CRM modules](https://github.com/VilnaCRM-Org/crm/issues/123)
- [API Extractor](https://api-extractor.com/)
- [Module Federation: shared dependencies](https://module-federation.io/configure/shared.html)
