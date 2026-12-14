---
status: complete
workflowType: architecture
stepsCompleted: [1, 2, 3, 4, 5, 6, 7, 8]
project_name: crm
date: 2026-12-07
revised: 2026-12-09
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
author: 'architect, autonomous run'
inputDocuments:
  - specs/user-module-microfrontend/planning-artifacts/research-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/brief-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/prd-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md
  - docs/adr/007-user-module-federated-remote.md
  - docs/adr/008-platform-module-package.md
---

# Architecture: the user module as a Module Federation remote

**Issue:** [#419](https://github.com/VilnaCRM-Org/crm/issues/419). Inputs: the [research][research]
(§N, R1–R11, B1–B12), the [brief][brief], the [PRD][prd] (FR-1–FR-55, NFR-1–NFR-23) and the
[run summary][run-summary], whose D1–D14 bind this document and override [ADR-007][adr-007] and
[ADR-008][adr-008].

**Owner review, 2026-12-08.** The run summary's section "Owner review, 2026-12-08 (re-plan)"
records the owner's decisions O1–O4 and the re-plan decisions RP-1–RP-28. They override D1–D14
where they conflict, and this revision applies them:

- O1, O2: notifications become their own crm module, `src/modules/notifications`. They stay in crm
  and never enter the user module, `user-module` or `platform-module` (RP-1–RP-5).
- O3: the platform moves to its own repository, `VilnaCRM-Org/platform-module`, before the user
  module is federated (RP-6–RP-10). D4 holds for the pipeline shape, which now runs there.
- O4: no Module Federation work on the AWS stack. crm's static-web-server pods serve the remote on
  Kubernetes (RP-11–RP-18). D7 and D14 are superseded; §13 replaces the AWS hand-off.

**Owner rulings, 2026-12-09.** The run summary's "Owner rulings (2026-12-09)" and "Owner
decisions (2026-12-09)" add RP-30–RP-37, and this revision applies them:

- RP-30–RP-36 align the plan with crm#417 (owner decisions OD1–OD6): every rebase re-homes a
  #417 commit until Story 8.5 (RP-30); PR #420 merges after the #417 S18.6 origin switch and its
  14-day soak, with no waiver (RP-31); until D13 the pin is the image's own build-recorded
  version (RP-32); promotion is a new `deploy/prod` commit through the canary (RP-33); flags
  live in the platform behind `./runtime-config/flags` (RP-34, RP-35); the FR-21 404 on
  static-web-server is #417's S18.1 decision (RP-36). "DNS switch" is renamed "S18.6 origin
  switch".
- RP-37 is the owner's parity directive O5: "the platform follows the module shape; package and
  repository stay" (the names are superseded by O6, 2026-12-10, which names every extracted
  repository and package `<name>-module`). A new Story 2.23 (W22, alone) reshapes `src/platform/` to
  the layout of `config/module-shape.json` (§3 "Internal layout", §4 translation table, §10). The
  gate-policy pack becomes Story 2.24 (W23), Epic 8 moves to W24–W27 and Epic 3 onward shifts by one
  wave. Stories 2.1–2.22 keep their text on today's paths; the §4 table maps them.

Paths below are today's staging paths unless they name Story 2.23. New text that names a platform
folder gives the post-Story-2.23 location and says that before it the path is today's.

Decisions taken here are `AD-n`; decisions taken on the owner's behalf are `> Assumption:`. This
document writes no production code; sketches are illustrative.

[research]: ./research-user-module-microfrontend-2026-12-07.md
[brief]: ./brief-user-module-microfrontend-2026-12-07.md
[prd]: ./prd-user-module-microfrontend-2026-12-07.md
[run-summary]: ./run-summary-user-module-microfrontend-2026-12-07.md
[adr-007]: ../../../docs/adr/007-user-module-federated-remote.md
[adr-008]: ../../../docs/adr/008-platform-module-package.md

**Evidence base.** Worktree `crm-worktrees/user-microfrontend-adr`, `main` at `cb7b54f2a`.
Library behaviour was read from the install that matches `bun.lock` byte for byte
(`crm-worktrees/.nm416/node_modules`): react-router 7.18.5, `@module-federation/*` 2.9.4,
`@rspack/core` 2.3.4, `serve` 14.2.8 / `serve-handler` 6.1.7 (the live server until crm#417
S18.1 retires it, RP-15), `@vilnacrm/ui-toolkit` 0.8.0.
`RR:n` is a line of `react-router/dist/development/chunk-6KYCQHYJ.mjs`; `MF-docs` is
module-federation.io read through Context7. No Jest, tsc, build, Playwright or Docker run was made.

**Re-plan evidence (2026-12-08).** The Kubernetes facts come from two plans:

- the crm#417 (E18) plan in crm PR #418: CRM-AD-1–CRM-AD-10, S18.1–S18.6, K-17;
- the org program in bootstrap-infrastructure PR #311, which is OPEN and not approved.

static-web-server (SWS) behaviour was read from its source at v2.44.3 and v3.0.0-beta.5. The
re-plan maps read all three; this revision did not re-read them, so their line references are as
the maps report them.

## 1. Decisions at a glance

| ID    | Decision                                                                           | §   |
| ----- | ---------------------------------------------------------------------------------- | --- |
| AD-1  | Platform staged in `src/platform/`; only `@vilnacrm/platform-module/*` specifiers  | 3   |
| AD-2  | Platform built and released in `platform-module`; crm installs the release URL     | 3   |
| AD-3  | `ContainerProvider` inverts DI; `useService` and auth actions resolve through it   | 4   |
| AD-4  | Platform owns the session (`SessionStore`); the remote plugs in a renewer          | 5   |
| AD-5  | User routes arrive through `patchRoutesOnNavigation`, proven against `*`           | 6   |
| AD-6  | Remote failure is a `RemoteLoadError` at the root boundary; reload iff signed out  | 6   |
| AD-7  | Host: `asyncStartup`, external runtime, `loaded-first`, no snapshot, `dts: false`  | 7   |
| AD-8  | One shared map in `config/federation-shared.mjs`; `strictVersion` everywhere       | 7   |
| AD-9  | `@mui/material` barrel not shared; prefix `@mui/material/` is                      | 7   |
| AD-10 | Shell registers the pure `remoteEntry.js`; the manifest is read at render time     | 7   |
| AD-11 | Remote built here into `/remotes/user/<semver>-g<sha7>/`, one path per build       | 7   |
| AD-12 | Server-agnostic serving floors; `serve` details apply only before #417 S18.1       | 7   |
| AD-13 | The remote's `./routes` expose registers its eager catalog before it returns       | 8   |
| AD-14 | i18n gate checks catalog sets: shell+platform, and remote `user`                   | 8   |
| AD-15 | Gate policies for `user-module` and `platform-module`, digest-pinned, per consumer | 12  |
| AD-16 | ADR-007 revised, ADR-008 option 4 (O3); Approved after sign-off and FR-48 (M5)     | 14  |
| AD-17 | `VilnaCRM-Org/platform-module` owns the platform: release URL, digests, drift job  | 3   |
| AD-18 | Remote served on Kubernetes by crm's SWS pods from a signed artifact image         | 13  |
| AD-19 | Staging platform follows `config/module-shape.json`; keys name areas, not folders  | 3   |

## 2. Context and constraints

The binding facts, each with its source: the router is built at module evaluation
(`src/routes/routes.tsx:6`); `useService` statically imports the shell aggregator
(`src/providers/di/use-service.ts:4`, R1); the auth store imports the aggregator dynamically
(`@auth/stores/index.ts:18,117`, R3); `ErrorParser` imports `ApiError` from the module (R2);
`ProtectedRoute` mixes session, 2FA status and the banner (`protected-route/index.tsx:22-40`); the
composer fixes shell slots at compose time (`route-composer.tsx:29-31`); `AppLayoutFrame` renders
`outletContext.banner` (`app-layout-frame.tsx:50`); the MF-off pin
(`auth-runtime-deps.test.ts:32-36`); the CSP is `script-src 'self'` (`config/security-headers.json`,
rendered into `serve.json:25` until #417 S18.1 retires it); the e2e
console gate fails on `console.error` and `pageerror` only, **not** on warnings
(`tests/e2e/utils/fixtures.ts:64-65`) — research §7.2 said otherwise, so AD-8 makes every mismatch
a thrown load failure instead of relying on a warning.

## 3. Target structure (AD-1, AD-2, AD-17)

**Decision.** The platform layer is carved out inside crm, then leaves for its own repository
before the user module is federated (O3, RP-6). Every importer, shell and module alike, uses only
the package specifier `@vilnacrm/platform-module/<entry>`, in both phases:

- **Staging (Epic 2, RP-6 phase A).** Source lives under `src/platform/`, a folder with its own
  `package.json`. crm never packs or releases this folder.
- **Installed (Story 8.5 on, RP-6 phase C).** crm installs the `platform-module` release by URL and
  deletes `src/platform/**`. Every `@vilnacrm/platform-module/<entry>` import stays byte-identical.

The manifest is the one `platform-module` publishes (RP-7, O7):

- `"name": "@vilnacrm/platform-module"`, starting at `0.1.0` and staying on `0.x` until the owner
  declares the API stable (O7, which reverses RP-9);
- `license: CC0-1.0`, public, not `private`;
- every third-party import is a `peerDependency`. `@vilnacrm/ui-toolkit` is one, because the
  moved `ui-typography`, `ui-container` and `ui-breakpoints` import it (Story 2.10). Its peer range
  is the semver range `^0.8.0`, from crm's installed `0.8.0`
  (`node_modules/@vilnacrm/ui-toolkit/package.json`), never crm's release URL (MISSED-3);
- an `exports` map with no `.` entry.

> Assumption (UNVERIFIED, MISSED-3): bun accepts crm's URL-installed toolkit (`package.json:14`)
> as satisfying the `^0.8.0` peer, with no nested `node_modules` under the platform package.
> Nobody has run that install. Story 8.5 AC 4 proves it, and `make lint-platform-module` fails a
> nested install (below). ADR-008 records the peer.

**The published `exports` map (readiness R7 M-2).** It is not the staging map copied unchanged.
The staging map in `src/platform/package.json` points each key at a `.ts` source file whose name
need not follow the key, and the release tarball holds compiled output, not source. Before Story
2.23 the examples are `./di` → `di/use-service.ts`, `./error-handling` → `error/…` and `./locale`
→ `locale-formatter/…`; after it (RP-37) they are `./di` → `hooks/use-service.ts`,
`./error-handling` → `lib/error-handling/index.ts`, `./locale` →
`lib/locale-formatter/locale-formatter-core.ts` and `./di/types` → `types/di/index.ts`. Keys
name areas, never folders. The same fact
is why the staging alias is per key, not one path pattern (MISSED-1, "Resolution during staging"
below). So:

- **Keys.** The published keys equal the staging keys. Story 8.1's overlay unit test compares the
  key sets only, with a must-fail row for a drifted key; it never compares targets.
- **Targets.** Story 8.2's packer (`make platform-package`) writes them. Each staging target
  `./<rel>.ts` or `./<rel>.tsx`, relative to the platform root (`src/platform/` in crm, `src/` in
  `platform-module` after the Story 8.1 rename), becomes
  `{ "types": "./dist/<rel>.d.ts", "default": "./dist/<rel>.js" }`, which is where `tsc`'s
  per-file output puts that file. A JSON entry maps to the copy the packer places at
  `./dist/<rel>.json`. The JSON entries are the three single-`*` keys
  `./ui/error-boundary/i18n/*.json`, `./ui/route-fallback/i18n/*.json` and
  `./ui/ui-footer/i18n/*.json` (the footer catalog Story 2.19 creates, census G15) and the key
  `./runtime-config/remote-path-cases` (Story 2.22): four data keys (R11-4, RP-29). A key with
  two `*` is never written: TypeScript accepts one `*` per pattern (R8-2).
- **Packed paths after Story 2.23 (RP-37).** The packer packs the reshaped tree, so `<rel>`
  starts with a module-shape layer: `./dist/lib/https-client/tokens.js`,
  `./dist/hooks/use-service.js`, `./dist/config/runtime-config/app-config-source.js`,
  `./dist/features/session/stores/session-store.js`, and the catalogs under
  `./dist/components/{error-boundary,route-fallback,ui-footer}/i18n/`. The four data keys keep
  their names; `./runtime-config/remote-path-cases` targets
  `config/runtime-config/remote-path-cases.json`. No consumer names a `dist/` folder path; each
  reads a key through the installed `exports` map.
- **Check.** A Story 8.2 bats or unit row reads the packed manifest and fails unless every key's
  `types` and `default` name a file inside the tarball, with a must-fail row for a key whose file
  is missing.
- **Packed-import check (Story 8.2, MISSED-2).** The key check cannot see a broken import inside a
  target file. So a second Story 8.2 check resolves every import and export specifier in
  `dist/**/*.js` and `dist/**/*.d.ts` of the tarball. Each one must be one of three things: a
  relative specifier that reaches a file in the tarball; a bare specifier naming a
  `peerDependency`; or a self-reference `@vilnacrm/platform-module/<key>` to an `exports` key. Any
  other specifier fails, and so does an `@/…` alias. A must-fail fixture tarball holds one
  `@/x` import. The rule that keeps such imports out of the source is in "Platform-internal
  imports" below.
  - **Resolution (RP-24 a, readiness R9-2).** `tsc`'s per-file emit keeps the extensionless
    relative specifiers the sources use. So the check resolves a relative specifier `<s>` as the
    consumers do: from a `.js` file it tries `<s>`, `<s>.js` and `<s>/index.js`; from a `.d.ts`
    file it tries `<s>.d.ts` and `<s>/index.d.ts` as well. A passing fixture holds an
    extensionless import, and a must-fail row holds one that none of the candidates resolves.
  - **No `tslib` (RP-24 b).** crm's `tsconfig.json:29` sets `importHelpers: true`; the overlay
    `tsconfig.json` sets `importHelpers: false`, so the emit inlines its helpers and imports no
    `tslib`. `tslib` is not a peer, so the check rejects a `tslib` import (must-fail row).
  - **No `"type"` field (RP-24 c).** The packed manifest declares no `"type"`. Bundlers then read
    the emitted `.js` as `javascript/auto`, where the extensionless relative specifiers resolve;
    under `"type": "module"` a strict ES module resolution would demand full specifiers. A
    must-fail row holds a manifest with `"type": "module"`.
  - **Assets (RP-27, round 10 toolchain re-check).** `tsc`'s per-file emit keeps a relative
    import of a non-code file, such as the footer's `…/vilna-logo.svg` (Story 2.19,
    `ui-footer.tsx:8`), but never copies the file. So `make platform-package` copies every
    non-code file that an emitted `.js` file imports relatively to the same relative path under
    `dist/`; today that is the one SVG. The check resolves such a specifier as an exact file,
    never by the `.js` or `/index.js` candidates. A bats must-fail row holds a tarball whose JS
    imports a `.svg` that is not packed, and a positive row holds the same tarball with the asset
    present. crm's rsbuild SVG rule has no `node_modules` exclusion
    (`@rsbuild/plugin-svgr` `dist/index.js:62-74`), so the shipped SVG compiles in crm after
    Story 8.5. No emitted `.d.ts` names an SVG: the footer's declaration holds only the component
    signature.

> Assumption (UNVERIFIED, RP-24 c): rspack resolves the extensionless relative imports of the
> installed `dist/**/*.js` under `javascript/auto`. Nobody has built it; Story 8.5's CI build
> proves it.

The host `import` of §7 (`./node_modules/@vilnacrm/platform-module/<exports default target>`) and
Story 3.1's "names an existing installed file" check both read these published targets.

Weighed and rejected: a Bun workspace `packages/platform-module/` (every `src`-scoped gate would
need widening) and `src/platform/` imported as `@/platform` (the specifier would change at the
split, and the MF share key would miss).

Why the specifier:

- During staging, coverage `collectCoverageFrom`, `scripts/ci/mutation-scope.mjs`,
  `tsconfig.stryker.json`, `.jscpd.json` (`path: src`), `make lint-metrics` and the `src/**` ESLint
  blocks already cover `src/platform/**` with no edit. No gate is widened or narrowed.
- After Story 8.5 the platform is covered and mutated in `platform-module` at the same thresholds
  (AD-17, RP-10). crm's gate configs are not edited.
- The imports read the same after the switch, when the specifier resolves to the installed
  package instead.
- MF's ConsumeShared matches the raw request before aliasing. So an explicit shared key per entry
  matches in both builds: `@vilnacrm/platform-module/<entry>` for each key of the installed
  package's `exports` (§7, run summary M1 with RP-8's path text).

The provided `version` is written out by `config/federation-shared.mjs` from the installed
manifest. A path-request provide registers the configured `version` and infers none
(`ProvideSharedPlugin.js:97-102, 185-200`, RP-8; readiness R5-2).

There is no prefix key `@vilnacrm/platform-module/`. A prefix would admit any deep path at run time
and bundle a second copy of an undeclared file into the remote. The dependency-cruiser rule
`platform-declared-entries-only` (§10) rejects an import of any staged platform file that is not
an `exports` target. After Story 8.5 the `exports` map itself rejects one: it has no `.` entry,
and tsc, rspack and Jest (directly or through a mapper generated from it) resolve through it. A
Story 3.1 unit test asserts every `@vilnacrm/platform-module/*` specifier in the module is both an
`exports` key and a shared key (NFR-17).

**Resolution during staging (MISSED-1).** The alias is per key, in the four places that already
carry `@auth`. A path pattern such as `"@vilnacrm/platform-module/*": ["./src/platform/*"]` does not
work: a path mapping never reads `src/platform/package.json` `exports`, and the keys do not follow
the file paths (above). Under such a pattern `@vilnacrm/platform-module/di/container` would map to a
`src/platform/di/container` that does not exist, not to `di/container-provider.ts`. So would
`/error-handling`, `/locale`, and every area entry whose folder has no `index.ts`. lint-tsc, Jest
and the rspack build would fail from W5 on. So each `exports` key gets one exact entry whose
target is that key's staging target:

- `tsconfig.paths.json`: one static exact entry per key, for example
  `"@vilnacrm/platform-module/di/container": ["./src/platform/di/container-provider.ts"]` before
  Story 2.23 and `["./src/platform/lib/di/container-provider.ts"]` after it;
- `rsbuild.config.ts` `tools.rspack.resolve.alias`, `jest.config.ts` `moduleNameMapper` (also used
  by the mutation and integration configs) and `.storybook/main.ts`: each generates its entries
  from `src/platform/package.json` `exports` at config load, one exact entry per key.

A `*` key (the three catalog keys above) gets the one-`*` entry that mirrors it in tsconfig `paths`
and in a `moduleNameMapper` regex. rspack's `resolve.alias` documents only prefix and `$`-exact
matching (`@rspack/core` `dist/config/types.d.ts:512-535`). Storybook's webpack 5.111.1 resolves
through enhanced-resolve 5.26.0, whose alias accepts one `*` (`AliasUtils.js:26-27`), but the
generator treats both bundler aliases alike: it expands the key to one exact entry per file it
matches, with the `$` suffix on rspack keys, and the test below expands the key the same way
before it compares (readiness R9-3).

`tests/unit/tooling/platform-specifier.test.ts` (Story 2.1; rewritten in Stories 2.10 and 2.22)
asserts that each of the four configs' alias set equals the `exports` key → target map. It has
must-fail rows for a missing key and for a wildcard entry that is not an `exports` key, such as
`@vilnacrm/platform-module/*`. Story 2.23 adds the key-form, target-shape and README-table rows of
§10 (RP-37). Every Epic 2 story that adds an `exports` key adds its alias rows and
lists the four configs in its Files. These are one story per wave in W3–W22 (Story 2.23 alone in
W22 rewrites every target and the renamed keys), so no two stories edit the four configs in the
same wave. Story 8.1's overlay `tsconfig.json`, Jest config and
`.storybook/main.ts` carry the same per-key map, rebased from `src/platform/` to `src/` and read
from the overlay's `config/source-exports.json`, so a self-reference
`@vilnacrm/platform-module/<key>` inside `platform-module` resolves in its own build, tests and
Storybook (readiness R9-3).

Story 8.5 removes all four, and a `transformIgnorePatterns` entry lets Jest transform the
package's per-file ES modules (RP-6 phase C; neither key is ratchet-guarded). Jest then resolves
`@vilnacrm/platform-module/<entry>` through the installed `exports` map, never through a fixed path
pattern such as `dist/$1/index.js`, which names files the per-file layout does not have
(readiness R7 M-2). Story 8.5 takes one of two forms:

- **No mapper.** Jest 30 resolves through package `exports`: jest-resolve 30.5.1 passes condition
  names to its resolver (`jest-resolve/build/index.js:205`), and jest-runtime 30.5.2 asks for
  `require`, `node`, `default` and the environment's conditions
  (`jest-runtime/build/index.js:3428-3432`; jsdom's are `['browser']`,
  `@jest/environment-jsdom-abstract/build/index.js:62`). The `default` condition of every
  published target therefore matches without `customExportConditions`.
- **A generated mapper.** If a case needs a mapper, `jest.config.ts` builds it from
  `node_modules/@vilnacrm/platform-module/package.json` `exports`, one exact key per entry, and a
  must-fail row fails for a key whose target does not resolve.

Either way the alias test of Story 2.1, rewritten by Story 8.5, resolves every installed
`exports` target to an existing file, with a non-vacuity count. That Jest resolves the installed
per-file ES modules end to end was read in the installed source, not run; it is UNVERIFIED until
Story 8.5 AC 5 runs the suites.

There is no workspace. `bun.lock` changes for MF and, in Story 8.5, for the one platform URL
dependency (NFR-22, RP-7). Outside the folder no file imports `@/platform`, `@/platform/…`, the
bare `@vilnacrm/platform-module` or a relative path into `src/platform/` during staging. That ban is
the source-import gate below, not an ESLint rule (RP-21).

**Platform-internal imports (standing rule R-1, MISSED-2, RP-28).** A file under `src/platform/`
imports another platform file only by a relative path that stays inside `src/platform/`, or by
`@vilnacrm/platform-module/<key>`. It uses no other alias of `tsconfig.paths.json`: not `@/…` or the
bare `@`, `@auth`, `@auth/…`, `@tests/…`, `@stories/…` or `@scripts/…` (the full alias list,
`tsconfig.paths.json:4-10`). Without this rule a moved file's import is naturally rewritten to
`@/platform/<area>/<file>`, the repository's cross-folder convention, and a moved story keeps its
`@stories/…` decorator import. No other gate objects: `platform-is-leaf` checks only targets under
`src/`, `.storybook/` is outside `src/`, and the outside-in ban above does not cover files inside
`src/platform/`. `platform-module`'s `tsc` per-file emit never rewrites a path alias. So the
released `dist/` would keep `@/platform/…`, and in crm the `@/*` alias would point it at the
`src/platform/` that Story 8.5 deletes; a `@stories/…` import would leave platform-module's own
`tsc` and Storybook with an unresolved file. Two checks hold the rule:

- **Source (Story 2.4, W3, alone in its wave; widened by Story 2.10, W9, alone).** The inside rule
  of the source-import gate below. Story 2.4 bans `@/`. Story 2.10 widens it to every alias above
  except `@vilnacrm/platform-module/<key>`, and to any relative specifier that resolves outside
  `src/` (RP-28).
- **Release (Story 8.2).** The packed-import check above fails a tarball whose emitted files hold
  an `@/…` specifier or any other specifier that does not resolve inside the package.

**Interim edges (RP-28, readiness R10-3).** A platform file sometimes imports a `src/` file that a
later Epic 2 story moves. Until that target moves, the edge is a relative path that leaves
`src/platform/` but stays inside `src/`, which is the only spelling the inside rule admits. The
moving story rewrites it to a relative path inside `src/platform/`, and Story 2.21's
`platform-is-leaf` (W20) proves that none remains. Each story lists its interim edges. The round-10
forward census at `92a9977bc` found 18:

- Story 2.4 → 2.5: `module-registrar` (one edge);
- Story 2.6 → 2.7: observability (eleven edges);
- Story 2.6 → 2.8: `request-deadline` (five edges);
- Story 2.10 → 2.13: `shell-slot` (one edge, the `ui-app-shell` types; §4 move map).

The census of the extracted tree adds Story 2.15's `access-token-expiry-parser` edge, which the
same story moves (§5).

**Source-import gate (RP-21, readiness R9-1).** Neither ban is an ESLint rule. ESLint flat config
replaces `no-restricted-syntax` and `no-restricted-imports` block by block, and
`eslint.config.mjs` gives type-only files (:1022), env (:1148), the locale formatter (:1186),
hooks (:1217) and `.tsx` components different selector sets. Epic 2 moves platform files of every
one of those kinds (W3–W9), so one `src/platform/**` block would either drop a kind's selectors
silently, with the #189 rot guard still green because the selector lives on for other `src` files,
or put the wrong set on a kind and turn lint red. So both bans are one Jest tooling test,
`tests/unit/tooling/platform-import-specifiers.test.ts`, in the shape of
`tests/unit/tooling/performance-serving.test.ts`, which already pins source imports as text:

- **Checker.** A class in `scripts/ci/platform-import-specifiers.mjs`, named by the class-naming
  table (`PlatformImportSpecifierValidator`). It parses every `src/**/*.{ts,tsx,js}` file
  (`src/i18n.js` imports the env reader and the formatter core) and every
  `.storybook/**/*.{ts,tsx}` file (epics A82) with the TypeScript compiler API, and reads nine
  specifier forms: `import`, `import type`, `export … from`, `export type … from`,
  `export * from`, dynamic `import()`, the `import('x').T` type node, `import x = require('x')`,
  and a plain CommonJS `require('x')` call (readiness R10-8; `src/config/i18n-config.js:1-4` uses
  one).
- **Inside rule (Story 2.4, widened by Story 2.10).** A file under `src/platform/` uses no `@/`
  specifier (Story 2.4); from Story 2.10 on it uses no `tsconfig.paths.json` alias other than
  `@vilnacrm/platform-module/<key>`, and no relative specifier that resolves outside `src/` (RP-28).
- **Outside rule (Story 2.21).** A file outside `src/platform/`, or under `.storybook/`, uses no
  `@/platform`, `@/platform/…`, bare `@vilnacrm/platform-module`, or relative specifier that
  resolves into `src/platform/`.
- **Key rule (Story 2.21).** Every `@vilnacrm/platform-module/<k>` specifier in a file the outside
  rule reads (outside `src/platform/`, or under `.storybook/`) is a key of
  `src/platform/package.json` `exports`. Story 8.5 points the rule at
  `node_modules/@vilnacrm/platform-module/package.json`, which is the "every specifier is a key"
  assertion the installed switch needs.
- **Rows.** A must-fail in-memory row for each rule and each of the nine forms; from Story 2.10 a
  must-fail row for each alias the widened inside rule bans and one for a relative escape outside
  `src/`; corrected rows that stay silent (a relative import inside the folder, an interim
  relative edge that stays inside `src/`, `@vilnacrm/platform-module/errors` from outside); a
  vacuity guard (the walk finds at least one platform file and one outside file); and the real tree
  passes.

`eslint.config.mjs`, `scripts/ci/eslint-gate-fixtures.mjs` and `eslint-policy.test.ts` gain no
platform-specifier selector. Apart from the R-2 path re-points of existing blocks, the one ESLint
setting the specifier needs is the import classification below.

**Import classification (RP-22, round 9 re-check MISSED-A).** eslint-plugin-import 2.32.0 decides
whether an import is `internal` or `external` before `no-extraneous-dependencies` (error,
`eslint.config.mjs:757`) and `import/order` (:758-767) read it. `typeTest` in
`lib/core/importType.js` tests `import/internal-regex` first. Without a match it calls a target
outside the linted file's nearest `package.json` folder external, and
`src/modules/user/package.json` (`{}`) is the nearest one for every module file. So a module file's
`@vilnacrm/platform-module/errors`, resolved into `src/platform/`, is external, and
`no-extraneous-dependencies` reports it missing from the root `dependencies` from Story 2.4 on.
A shell file would see the same specifier as internal during staging and as external once Story
8.5 installs the package, and `import/order` would then regroup every shell file that imports it.
`lib/rules/no-extraneous-dependencies.js:194-200` returns early for a non-external type
(`verifyInternalDeps` is off). So Story 2.4 (W3, alone, the first key) changes the setting at
`eslint.config.mjs:718` from `'^@(?:/|stories/)'` to `'^@(?:/|stories/|vilnacrm/platform-module/)'`.
The specifier is internal by name from the first key until after Story 8.5; `@vilnacrm/ui-toolkit`
stays external. Story 2.4 pins the setting in `tests/unit/config/eslint-policy.test.ts`: through
the resolved config, a `src/modules/user/` probe that value-imports
`@vilnacrm/platform-module/errors` lints clean, and the same probe under the old regex reports
`import/no-extraneous-dependencies` (must-fail). Story 8.5 adds the AC that `make lint-eslint`
passes with no import-order edit, and Story 8.1's overlay ESLint config carries the same regex.

**Entries.** One entry per area, as the toolkit does one per value export (module-scope work
defeats DCE in a barrel, research §7.8): `di`, `di/container`, `session`, `routes`, `errors`,
`observability`,
`https-client`, `resilience`, `error-handling`, `error-reporting`, `security-events`, `locale`,
`runtime-config`, `env`, `connectivity`, `reliability`, `notifications`, `locale-catalog`,
`hooks/<hook>`, `ui/<seam>`, `ui/theme`, plus the per-file keys below: `config/zod`, `di/types`,
`live-region/alternating-mark` (RP-23) and the census additions. `import { … } from
'@vilnacrm/platform-module'` (bare) is banned so no barrel is shared whole. Story 2.23 renames
`errors` to `api-errors` before the Story 8.1 key-set freeze (RP-37, "Internal layout" below).

The `notifications` entry is the outlet-store port (`src/lib/notifications`, `use-notifications`,
`notifications-port`). It is not the notifications feature or module, which stays in crm (O1, O2).

A `hooks/*` or `ui/*` entry exists only for a file that a crm file outside the user module or
another platform file imports at the end state (D4, §4). A file only the user module imports is
module code, not a platform entry. The DI area has three entries (readiness R4-5, RP-23):
`./di` targets the `useService` bridge and `./di/container` targets the container holder (§4), so
the paint path and the entry file can import the holder while the two DI-bridge rules of §10 keep
the bridge off them; `./di/types` targets the type-only barrel `src/platform/di/types/index.ts`.
The `./di` target exports `useService` by name as well as by default, because the seven settings
hooks import `{ useService }` through today's `src/providers/di/index.ts` re-export.

**Three keys for files outside importers reach (RP-23, round 9 re-check MISSED-B).** Files that
stay outside the platform import three moved files, so each is a key. Each is a code entry, so a
share key (MISSED-6, §7), and each story adds its alias rows (RP-20) and names every importer's new
specifier:

- `./config/zod` → `src/platform/config/zod.ts`, the jitless `z` (Story 2.5, W4). Outside
  importers: the auth and settings `utils/response-schemas.ts`. Platform `env` and
  `runtime-config` import it relatively. Being one shared module, the `jitless` setting the CSP
  needs (`script-src` has no `'unsafe-eval'`) is applied once in both builds.
- `./di/types` → `src/platform/di/types/index.ts`, a type-only barrel (Story 2.5, W4).
  `src/config/types/module-registrar.ts` moves to `src/platform/di/types/module-registrar.ts`;
  Story 2.9 (W8) adds `RegistrarSource` (`registrar-source.ts`) to the barrel, which changes no
  target and so adds no alias row. Outside importers: `src/config/dependency-injection-config.ts`,
  `src/config/shell-registrar-source.ts`, `src/lib/federation/remote-registrar-source.ts`, the
  user module's `config/di.ts`, the auth and settings `di.ts`, and the notifications module's
  `di.ts`. Platform registrars import it relatively.
- `./live-region/alternating-mark` → `src/platform/live-region/alternating-mark.ts` (Story 2.8,
  W7). Outside importers: settings `profile-form/profile-section-form.tsx:6` and
  `hooks/use-copy-announcement.ts:3`. The platform `notification-raise-builder.ts` imports it
  relatively.

`src/platform/di/types/registrar-source.ts` is still not an `exports` target, because the barrel
is: Story 2.21 keeps it as a must-fail example of a non-target import, and adds silent rows for
the shell aggregator and a module `di.ts` importing `./di/types`.

**Census additions (the RP-23 rule).** The round-9 census (every specifier in `src/**`, `tests/**`
and `.storybook/**` at `92a9977bc`, resolved against the move map) found more moved files that a
crm file staying outside the platform imports and no key covers. The rule that settles each: a
platform file that a shell, user-module, notifications-module or `.storybook/` file imports at the
end state is an `exports` target; if it is not, it gets a key named after its path under
`src/platform/` (no extension), added by the story that moves it, with alias rows and named
importers. The epics' key table ("Platform `exports` keys", Epic 2 intro) lists every key, its
target and its story, 98 code keys and 4 data keys (RP-23, R11-4, with
`./reliability/remote-load-error` from Story 2.22, readiness R10-2), and is authoritative per
story. Four shape decisions follow from the rule:

- **Area targets are fixed.** An area key with no `index.ts` targets the one file that holds the
  area's public surface (Story 2.6's rule): `runtime-config` → `app-config-source.ts`, `env` →
  `env/index.ts`, `https-client` → `tokens.ts` (code outside reaches the client only by token,
  #130), `resilience` → `request-retry-service.ts`, `security-events` →
  `security-event-core.ts`, `locale` → `locale-formatter-core.ts`, `observability` →
  `observability-core.ts`, `reliability` → `chunk-retry-loader.ts`, `connectivity` →
  `use-connectivity-store.ts`, `locale-catalog` → `lazy-catalog-loader.ts`, `notifications` →
  `use-notification-outlet-store.ts`, `session` → `session-store.ts`, `ui/error-boundary` →
  `ui-error-boundary.tsx`, `ui/theme` → `theme.ts`. `errors` (a barrel merging today's
  `u/lib/api-errors/index.ts` and `src/utils/error/index.ts`), `error-handling`
  (`error/index.ts`) and `error-reporting` (`error-reporting/index.ts`) target barrels. Story
  2.23 keeps each file name and moves the folder (§4 translation table): `session` then targets
  `features/session/stores/session-store.ts`, `ui/theme` `lib/theme/theme.ts`, and the renamed
  `api-errors` the barrel `lib/api-errors/index.ts`, which no longer re-exports the
  `ErrorParser` and `ParsedError` types (they move to the new key `./error-parsing/types`).
- **Types go through one type-only barrel per area**, `./<area>/types` (or `./types/<area>` for
  today's `src/services/types/<area>/` until Story 2.23 renames those keys to `./<area>/types`,
  RP-37), as `./di/types` does. A type-only module has no
  module-scope work, and the compiler erases `import type`, so the barrel costs no DCE.
  `./ui/types` targets `src/platform/ui/types/index.ts`, which re-exports `ui-app-shell`,
  `navigation-item` and `ui-sidebar`. `./routes` targets `routes/types/navigation-state.ts` from
  Story 2.8; Story 2.13 retargets it to the barrel `routes/index.ts` (`PLATFORM_ROUTE_PATHS` and
  the route types), editing that key's alias rows. `src/platform/routes/platform-route-paths.ts`
  is created earlier, by Story 2.10, with `PLATFORM_ROUTE_PATHS.home` only and no key; the moved
  `ErrorFallback` imports it by relative path (RP-25, readiness R10-1). Story 2.13 adds `signIn`
  and `settings` to the same file and exports it through the `./routes` barrel.
- **Each area registrar is its own key**, `./<area>/di`, imported only by the shell aggregator.
  No area target re-exports its registrar, so registration code stays off targets that
  `src/index.tsx` imports eagerly (ADR-011).
- **No barrel over eager and lazy files.** `src/index.tsx` imports `mui-theme-shell-loader`,
  `font-face-loader` and `post-load-prefetcher` eagerly, while `theme.ts` belongs to the
  `mui-theme` chunk (ADR-017). So `reliability` and `ui/theme` get per-file keys.

The additions, by the story that adds them (importers are end-state files outside the platform):

- **2.4:** `./errors/tokens` (user `config/di.ts`, `auth-error-factory.ts`,
  `auth-error-handler.ts`), `./errors/abort-error-detector` (user `config/di.ts`,
  `auth-repository-deps.ts`), `./errors/di` (aggregator).
- **2.5:** `./runtime-config/di` (aggregator), `./runtime-config/feature-flag-service` and
  `./runtime-config/types` (`src/hooks/use-feature-flag.ts`), `./runtime-config/tokens` (the
  module's `user-service-api-url.ts` and `get-graphql-url.ts`, which also read
  `./runtime-config/types`), `./env/raw-env` (`src/i18n.js`, `user-service-graphql-client.ts`).
  No key for the env files that stay: `preloaded-auth-token.ts` keeps its type file
  `env/types/preloaded-auth-token.ts` in the shell (D9), and `sandbox-demo-session-provider.ts`
  with `env/types/sandbox-demo-session.ts` stays in `src/config/env/` until Story 2.15 splits it
  (epics A18).
- **2.6:** `./https-client/http-error`, `./https-client/http-error-guard`,
  `./https-client/deadline-fetch-adapter` (module repositories and tests), `./types/https-client`
  (four module repositories), `./error/tokens` (`auth-error-handler.ts`),
  `./security-events/tokens`, `./types/security-events` (auth files), and `./https-client/di`,
  `./error/di`, `./error-reporting/di`, `./locale-formatter/di`, `./resilience/di`,
  `./security-events/di` (aggregator).
- **2.7:** `./observability/di` (aggregator), `./observability/tokens`,
  `./observability/unseen-failure-reporter`, `./observability/correlation-id-provider`,
  `./observability/session-correlation` and `./types/observability` (module files), plus
  `./observability/pii-scrubber` and `./observability/types` (`TextScrubber`), which the module's
  scrubber registration adds (§4 "Observability"). `types/observability/apollo-link-deps.ts`
  moves to the module with `ApolloLinkFactory` (D4).
- **2.8:** `./reliability/page-reload-navigator`, `./reliability/recovery-strategy-detector`,
  `./reliability/font-face-loader`, `./reliability/post-load-prefetcher`,
  `./reliability/reload-once-guard`, `./reliability/reloading-chunk-loader` (shell files),
  `./reliability/request-deadline-factory` (module), `./reliability/types`;
  `./connectivity/browser-connectivity-adapter` (`src/index.tsx`), `./connectivity/types`;
  `./notifications/notification-outlet-actions` (`.storybook/`),
  `./notifications/notification-values-adapter`, `./notifications/types`; `./hooks/types`
  (`notifications-port`).
- **2.10:** `./ui/theme/colors`, `./ui/theme/focus-ring`, `./ui/theme/mui-theme-shell-loader`,
  `./ui/theme/themed-chunk-loader`, `./ui/theme/types`, `./ui/ui-button/phone-media`,
  `./ui/error-boundary/error-fallback`, `./ui/error-boundary/styles`, `./ui/error-boundary/types`.
- **2.14, 2.15, 2.20 (new session files, §5):** `./session/use-session-token`,
  `./session/types`, `./session/use-session-refresh`, `./session/use-sign-out`,
  `./session/sandbox-demo-restore-source` (only while #417 T18.2.6 keeps the sandbox branch) and
  `./session/use-session-redirect-state`.
- **2.22:** `./reliability/remote-load-error` → `src/platform/reliability/remote-load-error.ts`
  (new file; RP-23, readiness R10-2). It is a code entry, so a share key, with a static
  `tsconfig.paths.json` entry and generated alias rows (RP-20) and a row in Story 2.22's alias AC
  (AC 4). Story 2.22 also adds the four data keys (R11-4). The shell's `RemoteModuleLoader`
  (`src/lib/federation/remote-module-loader.ts`, Story 3.3) imports `RemoteLoadError` from
  `@vilnacrm/platform-module/reliability/remote-load-error`: `./reliability` targets
  `chunk-retry-loader.ts`, which does not export the class. The key lands before Story 8.1 freezes
  the key set for the first `platform-module` release (0.1.0), so Epic 3 needs no second platform
  release for it.
- **2.23 (renames, not additions; RP-37):** `./errors` → `./api-errors`;
  `./errors/{di,tokens,abort-error-detector}` → `./error-parsing/{di,tokens,abort-error-detector}`;
  `./error/{di,tokens}` → `./error-handling/{di,tokens}`; `./types/https-client` →
  `./https-client/types`; `./types/security-events` → `./security-events/types`;
  `./types/observability` and `./observability/types` merged into `./observability/types`;
  `./hooks/types` folded into `./notifications/types`; and one new key, `./error-parsing/types`.
  Every other key keeps its name and only its target moves. One merge and one fold remove two
  keys and one is new, so the count falls by one. The epics' key table names keys as each story
  adds them; the §4 translation table maps them to their post-2.23 names.

Three items need a re-point, not a key: `tests/unit/utils/add-test-catalog.ts:3` derives its type
from the `./locale-catalog` target's signature; the three shell tests that
`jest.mock('@/assets/icons/logo/vilna-logo.svg')` follow the file (Story 2.19); and the scaffold
templates `scripts/templates/module/config/di.ts.hbs:3`, `feature/index.tsx.hbs:3` and
`feature/routes/index.ts.hbs:1` are re-pointed under R-2 to `./di/types` (Story 2.5),
`./hooks/use-page-title` (Story 2.8) and `./routes` (Story 2.13).

**Ambient declarations (RP-26, round 10 toolchain re-check).** Two declaration files that moved
files type-check against stay in crm today, and the Story 8.1 tree holds neither:

- **The MUI augmentation.** `src/styles/mui-augmentation.d.ts:6-26` adds `customColors` and
  `customFonts` to `Theme` and `ThemeOptions`, and `outlinedPill` to
  `ButtonPropsVariantOverrides`. Story 2.10 moves it into the type file
  `src/platform/ui/theme/types/mui-augmentation.ts`: the two `declare module` blocks for
  `'@mui/material/styles'` and `'@mui/material/Button'`, with `CustomColors` taken by
  `import type` from the moved `./colors`. The same story deletes the crm `.d.ts`. A copy that
  stayed a hand-written `.d.ts` would never be emitted and so would never reach a consumer of the
  emitted types; a `.ts` type file is emitted into `dist/`.
- **Carriers.** Each platform file whose types rest on the augmentation carries
  `export type {} from '<relative>/types/mui-augmentation'`:
  - `ui/theme/theme.ts`, which passes `customColors` and `customFonts` to `createTheme`
    (`src/styles/theme.ts:16,20`);
  - `ui/ui-button/theme.ts`, which declares the `outlinedPill` variants
    (`src/components/ui-button/theme.ts:52-53`);
  - the moved `UiButtonProps` type file (`src/components/types/ui-button/index.ts` today), whose
    `variant` the module's `outlinedPill` buttons check against. `ui-button/index.tsx`'s emitted
    declaration keeps no import of `./theme`, so `theme.ts` alone would not reach those consumers
    (UNVERIFIED until the Story 8.4 pack);
  - the `ui/theme/types/index.ts` barrel, so an importer of `./ui/theme/types` gets it too.

  Story 2.10 AC 8 runs `make lint-tsc`, `lint-eslint` and `lint-deps` on the result and adds a
  must-fail row for a carrier that lacks the line or holds it as `import type {}` or as a bare
  side-effect import.

  The grep at `92a9977bc` found no other platform file that uses `Theme.customColors`,
  `customFonts` or `outlinedPill`: `colors.ts`, `focus-ring.ts` and `error-boundary/styles.ts`
  read the `customColors` value, which needs no augmentation. The moved `ui-button.stories.tsx`
  (`outlinedPill` args) needs no carrier, because a story is not emitted and platform-module's
  program includes the type file itself.

- **The form.** The main agent's scratch compile, outside the repository with crm's TypeScript
  5.9.3, showed that `export type {} from`
  applies the augmentation, is elided from the emitted `.js` and is kept in the emitted `.d.ts`.
  `import type {}` is elided from the `.d.ts`, and a bare side-effect import ships an empty
  runtime module and is a value edge into a type file. The form passes the gates:
  - ESLint's type-file block (`eslint.config.mjs:1022`) bans runtime statements, and a
    `declare module` block is not one. TB-1's type-file selectors are rooted at top-level
    exports, interfaces and type aliases (`config/typed-boundary-policy.js:70-75`), so the inline
    `customFonts` literal inside a `declare module` block is not matched.
  - In a logic file, `export type {} from` declares no interface or type alias, so the
    `TSInterfaceDeclaration` and `TSTypeAliasDeclaration` selectors (`eslint.config.mjs:97,102`)
    stay silent.
  - dependency-cruiser 17.4.3 classes an `export type … from` as `type-only` and `export`
    (`src/extract/tsc/extract-typescript-deps.mjs:41-54,98-106`), which
    `type-files-imported-as-type-only` admits (`.dependency-cruiser.js:808`).
- **crm's own files.** During staging the type file sits under `src/**/*`, so every crm file sees
  the augmentation. After Story 8.5, a crm shell or module file that relies on it (the module's
  `outlinedPill` buttons, `ui-form-input-field/theme.ts`'s `theme.customFonts`) gets it through
  any program file that imports the platform theme or `UIButton`, whose emitted `.d.ts` carries
  the re-export. The same holds in `user-module`.
- **The `*.svg` declaration.** crm keeps `src/assets/icons/svg.d.ts`, because shell and module
  files import many SVGs. The Story 8.1 overlay adds platform-module's own copy in a dot-directory,
  `.ambient/svg.d.ts`; it comes from the overlay, never from the keep.list (R11-5, RP-29).
  crm's `scripts/**/*` include (`tsconfig.json:34`) skips it, because TypeScript's `**` matches
  no directory whose name starts with a dot (`typescript.js:22319-22322`, TS 5.9.3). So crm's
  program never holds two `declare module '*.svg'` blocks, whose duplicate `ReactComponent` and
  default exports would collide. platform-module's overlay `tsconfig.json` and `tsconfig.build.json`
  name `.ambient/**/*` in `include`. No emitted declaration names an SVG.
- **Census.** `src/components/types/ui-color-theme/palette-augmentation.ts` declared
  `palette.custom`, which no file used and the theme never set, so #419 deleted it with the orphan
  colour theme; the census test now fails any `src/platform` source file nothing imports. It skips
  `.d.ts` files, which are ambient and never imported, and `.stories.tsx` files, which Storybook
  loads by glob.
  `src/components/ui-typography/mui-theme-augmentation.d.ts` moves with its folder in Story 2.10,
  and only moved files use its members.
- **Check (Story 8.1 AC 6).** The extracted tree type-checks with no file outside it, with a
  must-fail row for a tree that lacks `ui/theme/types/mui-augmentation.ts`.
- **After Story 2.23 (RP-37).** The type file is `types/theme/mui-augmentation.ts`, which keeps
  the `export type {} from` form, and the carriers are `lib/theme/theme.ts`,
  `components/ui-button/theme.ts`, `components/types/ui-button/` and the `types/theme/index.ts`
  barrel that `./ui/theme/types` targets. `ui-typography/mui-theme-augmentation.d.ts` stays with
  `components/ui-typography/`. The Story 8.1 must-fail row names the post-2.23 path.

**Internal layout (AD-19; Story 2.23, W22; RP-37, owner O5).** `src/platform/` is the only
shared source tree that no shape rule governs today: 22 top-level folders, `error/` beside
`errors/` beside `error-reporting/`, a `types/` bucket that holds only some area types, and `ui/`
mixing theme, seams and an outlet. Story 2.23 reshapes it to the module shape of
`config/module-shape.json`, so it reads like `src/modules/user`. The package
`@vilnacrm/platform-module` and the repository `VilnaCRM-Org/platform-module` (O3) stay.

- **Root.** `package.json` (the `exports` map, the public API, still no `.` key) and a
  `README.md` holding the key → target table. There is no `index.ts`.
- **`config/`** holds `zod.ts`, `env/` and `runtime-config/` (Story 2.22's
  `remote-path-cases.json` lands there).
- **`lib/<area>/`**, one folder per infrastructure area, the user module's `lib/api-errors` and
  `lib/apollo` precedent: `api-errors`, `error-handling`, `error-reporting`, `https-client`,
  `resilience`, `observability`, `security-events`, `locale-formatter`, `locale-catalog`,
  `reliability` (Story 2.22's `remote-load-error.ts` lands there), `routing`, `di` (the
  `ContainerProvider`) and `theme`.
- **`utils/<area>/`**: `error-parsing` (`ErrorParser`, `AbortErrorDetector` and their
  `ERROR_UTILS_TOKENS` registrar, never split from it) and `live-region`.
- **`hooks/`**: `use-page-title`, `use-arrival-focus`, `use-focus-on-mount` and `use-service`.
- **`components/`**, the old `ui/` seams with their folder names kept, and `components/types/`
  with one folder per component, the user module's precedent.
- **`features/<slice>/`** with feature-allowed folders only, reached only through `exports` keys:
  `session`, `notification-outlet` (a folder name chosen so it never reads as
  `src/modules/notifications`; its keys stay `./notifications*`) and `connectivity`.
- **`types/<area>/`**, the types of `lib`, `config` and `utils` areas, one folder per area.
- **`store/` and `transformers/`** at module level are allowed and stay empty, with no
  placeholder files.

Keys are a public API, an area namespace independent of folders (RP-23 as amended by RP-37):

- A key is `./<area>` or `./<area>/<member>`. Type keys are always `./<area>/types`; no key starts
  with `./types/`. The `./ui/*` keys stay, because `ui` is the area name for `components/`.
- The renames of "Census additions" above are one-time and land in Story 2.23, before Story 8.1
  freezes the key set and before Story 3.1 writes the share map. From the first release (0.1.0,
  Story 8.4) a rename or removal is a breaking release, a minor bump while 0.x and a major from
  1.0.0, and a Module Federation share-key change, caught by the Story 8.2 API report and a
  ratchet that requires a breaking bump when a key's exported symbols narrow.
- Kept on purpose: the `./notifications*` keys and `./hooks/use-notifications` (about 80
  importer files; the package prefix already separates them from `src/modules/notifications`), the
  nine `*/di` registrar keys, `./locale`, `./di`, `./di/container`, `./routes` and `./ui/*`.
- Every stateful or identity-bearing key stays a `strictVersion` singleton share key and never a
  runtime expose: `session`, `di/container`, `di`, `notifications`, `connectivity`, `api-errors`,
  `https-client/http-error`, `observability/session-correlation` and the `*/tokens` keys. Story
  3.1 adds a must-fail test for it.
- Code outside the platform imports only `@vilnacrm/platform-module/<key>`. The five platform files
  that use a self-specifier keep it, so the internal edges are the same in the packed `dist/`.

Four boundary differences from a module are accepted and recorded in ADR-008: an `exports` map
instead of an index barrel; per-area `di.ts` registrars instead of one `config/di.ts`, because
the shell aggregator orders them and the per-area tokens are the injection API; features that
are infrastructure slices without routes; and empty module-level `store/` and `transformers/`.
The gates that make the shape binding are in §10. Rejected: `src/modules/core` (it would need
carve-outs in the rules that define module isolation) and a shell that exposes shared code with
no package (it reverses O3).

**Repository and release (AD-2, AD-17; RP-6–RP-10).** Epic 8 creates `VilnaCRM-Org/platform-module`
and its first release. Its waves come after Epic 2 and before Epic 3.

- **Story 8.1, bootstrap.** `scripts/platform-module/bootstrap.sh` runs on a maintainer host, never
  in CI. It uses `git filter-repo` through a pinned, checksum-verified installer (reused by Story
  6.1). It extracts `src/platform/**` and its tests, renames `src/platform/` to `src/`, and applies
  a reviewed overlay under `scripts/platform-module/overlay/`. It deliberately keeps the listed
  pre-move history of platform files, such as `src/modules/user/lib/api-errors/**`. No
  notifications path enters its tree or history (RP-5, NFR-23). The overlay `package.json`
  carries the staging `exports` keys; its unit test compares keys, not targets (§3, R7 M-2).
  The overlay `tsconfig.paths.json` (which the overlay `tsconfig.json` extends), Jest config and
  `.storybook/main.ts` carry the per-key alias map, rebased to `src/` and read from
  `config/source-exports.json` (MISSED-1, R9-3, RP-29). crm does not lint
  the overlay or type-check it as `platform-module`: `eslint.config.mjs:622` ignores `scripts/**`,
  and TypeScript's wildcards skip dot-directories such as the overlay's `.storybook/`. crm's
  `make lint-tsc` does compile the overlay's other `.ts` files under crm's own settings, because
  the root `tsconfig.json:34` `include` takes `scripts/**/*`. Beyond that crm runs only the unit
  tests that read the overlay's data files. The overlay's own `tsc` (with its
  `importHelpers: false`), ESLint and Storybook pass is first proven by the Story 8.4 companion
  pull request (RP-24 e). The overlay devDependencies hold every peer the platform imports, so its
  own `tsc`, Jest and Storybook can resolve them (MISSED-3). Each is at crm's `dependencies`
  range, and `@vilnacrm/ui-toolkit` is at crm's exact release URL (`package.json:14`), because
  the toolkit is published only as a release tarball and a semver peer range cannot install it.
  Story 8.1 AC 5 compares every overlay devDependency with crm's `dependencies` ∪
  `devDependencies`, at an identical range, and keeps its must-fail rows. The Story 8.3 lockfile
  family of `platform-module` admits the ui-toolkit package/URL pair. The overlay also carries the
  build `tsconfig.build.json`, `tsconfig.paths.json`, platform-module's `.ambient/svg.d.ts`, the
  `.storybook/preview.ts` global decorators, `.storybook/svg-url-loader.cjs` and the test and gate
  files the extracted tree needs ("Closure of the
  extracted tree" below). An AC holds that the tree type-checks with no file outside it (RP-26).
  After Story 2.23 (RP-37) the overlay `config/module-shape.json` sets the platform root to
  `"src"` and its test roots to `tests/unit` and `tests/integration`; the keep-list holds both
  the pre-reshape and the post-reshape `src/platform/` paths, so `git log --follow` reaches
  history before W22, plus the platform generators and their templates; and the overlay
  tsconfig paths are rebased from the post-reshape targets.
- **Story 8.2, release overlay** (old Stories 5.1–5.3):
  - `tsc -p tsconfig.build.json` (the Story 8.1 build config below), with legacy decorators and
    `emitDecoratorMetadata`, emits one ES module per source file. An internal module, a DI token
    `Symbol` or a module singleton therefore exists once, however many entries import it.
  - the packer writes the published `exports` targets, `./dist/<rel>.js` and `./dist/<rel>.d.ts`
    per entry, and checks that every key resolves to a file in the tarball (§3, R7 M-2). After
    Story 2.23 `<rel>` starts with a module-shape layer (`dist/lib/…`, `dist/components/…`,
    `dist/features/…`). It also copies every non-code file an emitted `.js` imports relatively,
    today `vilna-logo.svg`, which sits under `components/ui-footer/` after Story 2.23, to the
    same relative path under `dist/` (RP-27, §3 "Assets");
  - the packed-import check: every specifier in `dist/**/*.js` and `dist/**/*.d.ts` is relative
    and reaches a file in the tarball by the RP-24 resolution rule, names a `peerDependency`, or
    is a self-referenced `exports` key; must-fail fixtures hold an `@/x` import, an unresolvable
    relative import, a `tslib` import, a manifest with `"type": "module"` and a `.svg` import
    whose asset is not packed, and a positive fixture packs the asset (§3, MISSED-2,
    RP-24 a–c, RP-27);
  - `api-extractor` reports, with `ae-forgotten-export` as an error. api-extractor 7.60.2 takes one
    `mainEntryPointFilePath`, so it runs once per code key listed in `config/source-exports.json`
    and commits one report per key; a code key without a committed report fails (must-fail row,
    RP-24 d). Data keys (the JSON and catalog entries) have no report;
  - the version rule (O7, "Version line" below): while the base major is 0, a breaking change
    (a removed or changed export, a `type!:` header, a `BREAKING CHANGE:` footer) needs at least a
    minor bump, a compatible one (an added export, a `feat`) at least a patch bump, and a `fix` a
    patch bump; a bump to 1.0.0 or above needs a `Release-As: <head version>` trailer; from 1.0.0
    a breaking change needs a major, a compatible one a minor and a `fix` a patch, and a ratchet
    over the API reports requires a major when a key's exported symbols narrow or a key is
    renamed or removed (RP-37);
  - an autorelease that attaches the tarball, its `.sha256` and its `.sigstore.json` before the
    release is published as immutable, with SLSA provenance, cosign and an SBOM.
- **Story 8.3, gates overlay** (RP-10, below). It runs the parameterised intra-module rules of
  §10 with the platform root `src` (RP-37).
- **Story 8.4, companion pull request and first release.** It is externally blocked on the org
  admin creating the repository.
- **Story 8.5, the switch** (RP-6 phase C). crm installs the release tarball by URL, commits
  `config/platform-module-checksums.json`, adds `make lint-platform-module` and
  `make update-platform-module`, deletes `src/platform/**` and the moved tests, and removes the
  staging aliases. Jest resolves the installed package through its `exports` map (§3, R7 M-2),
  and the generator and parity gate read the platform catalogs from the installed package through
  that map, never a `dist/` folder path (§8, R7 M-3). It also deletes from crm the
  `module-shape.json` platform block, the platform-only dependency-cruiser rule with its fixtures
  and the platform generators, which would turn vacuous there (§10, RP-37).

**Closure of the extracted tree (round-10 census, RP-26–RP-28).** A read-only census walked the
208 paths the Epic 2 move map sends to `src/platform/` (189 code files parsed, every import form),
then the crm files the Story 8.1 overlay copies and the 142 tests that import only moved files.
Every third-party package the moved files import is a crm `dependency`, no moved code file
imports a JSON, CSS, font or image file other than the footer SVG, and nothing in the tree uses
`declare global`, `import.meta`, a `NodeJS.` type or a bundler global. `process.env` is read only
in `raw-env.ts` and `error-fallback.tsx:61`, which type-check through `types: ["node"]`
(`tsconfig.json:6`) and fold in the consumer's `source.define` (RP-8). The new files of Stories
2.9, 2.14, 2.15 and 2.22 do not exist yet and were not walked (UNVERIFIED). Each gap it found has
a home:

- **Source edges** (§4 "Observability", §5): the type-only `@apollo/client` import of
  `unseen-failure-reporter.ts` (Story 2.7), the two module scrubbers that `pii-text-scrubber.ts`
  creates (Story 2.7), and the auth `SessionRefreshKind` that `session-expiry-handler-deps.ts`
  imports (Story 2.15).
- **Build config.** The overlay `tsconfig.json` is crm's options with `importHelpers: false`, so
  it keeps `noEmit: true` (`tsconfig.json:24`), `allowImportingTsExtensions: true` (:25), which
  cannot be set while emitting (TS5096), `incremental` (:27), which would drop a `.tsbuildinfo`
  into `dist/`, and an `include` wider than `src/` (:32-42), which would break the
  `./dist/<rel>.js` mapping. So the overlay adds `tsconfig.build.json`, extending the overlay
  `tsconfig.json`, with `noEmit: false`, `allowImportingTsExtensions: false`,
  `emitDecoratorMetadata: true`, `declaration: true`, `rootDir: "src"`, `outDir: "dist"`,
  `incremental: false`, `types: ["node"]`, and an `include` of `src/**/*` (which keeps the in-tree
  `ui-typography/mui-theme-augmentation.d.ts`) and `.ambient/**/*`, with tests and stories
  excluded. Story 8.2's `platform-package` runs `tsc -p tsconfig.build.json`. A Story 8.1 AC row
  reads the file, with must-fail rows for `allowImportingTsExtensions: true`, a missing
  `emitDecoratorMetadata` and a `rootDir` other than `src`. That `rootDir` admits the
  `.ambient/` declaration file, which is not emitted, is UNVERIFIED until the Story 8.4 pack.
- **Test files that import nothing from the shell or the module move with the tests:**
  `scripts/platform-module/keep.list` carries
  `tests/builders/{seed,app-config,notification-draft}.ts` (the three Jest setup files import
  `seed.ts`, and the platform builders of Stories 2.5 and 2.8 re-export all three),
  `tests/jsdom-fetch-environment.cjs` (`jest.config.ts:13`, `jest.mutation.config.ts:33`) and
  `tests/__mocks__/svg-stub.ts` (`jest.config.ts:103`). It also carries the clean helpers the moved
  tests import: `tests/unit/utils/isolated-module.ts`,
  `tests/unit/utils/{contrast-ratio,emotion-style-rules,setup-bun-dom}.ts`,
  `tests/utils/{assert-result,config-block}.ts` and
  `tests/utils/a11y/{expect-no-a11y-violations,apply-a11y-exceptions,axe-config}.ts` (RP-29). These
  are the declared, closed set of shared test utilities (RP-10). The two error-test helpers
  `tests/unit/utils/error/{MockResponse,mock-response}.ts` are not in it: Story 2.4 `git mv`s them
  into `tests/unit/platform/errors/` with the tests that use them. `assert-result.ts` and
  `axe-config.ts` import nothing, the other two a11y files import only each other, `jest-axe` and
  `@testing-library/react`, and `config-block.ts:1` imports only the moved `app-config-source`.
  Story 8.3's `scripts/platform-module/test-utils.list` no longer copies anything: it is a
  closed-set check that names these `tests/utils/**` files and fails a platform test that imports an
  unlisted one. `tests/utils/override-runtime-config.ts` and its test stay in crm and leave both
  lists: they serve crm's e2e harness, and `override-runtime-config.ts:1` imports
  `@playwright/test`, which is no platform-module devDependency (R11-2). The overlay
  `jest.config.ts` keeps the `@tests/` mapping and drops crm's shell-logo mapping
  (`jest.config.ts:102`).
- **Test files that import shell or module code are rewritten** by the story that moves their
  tests, to platform-local helpers under `tests/unit/platform/` or `tests/integration/platform/`,
  which keep.list already carries:
  - `utils/builders/index.ts` (Story 2.5 creates it; Story 2.8 adds `notification-draft`), a
    builders barrel holding `seed`, `app-config`, `notification-draft` and primitive
    `buildToken`, `buildEmail`, `buildPassword` and `buildHttpUrl` typed without module types,
    replacing `@tests/builders` in the 21 platform-only tests that import it today (its closure
    reaches `src/modules/user/index.ts` and four module type files); crm's `tests/builders/*`
    keep their module-typed versions;
  - `utils/create-platform-i18n.ts` (Story 2.8 creates it, Stories 2.10 and 2.19 extend it),
    which builds resources only from
    `src/platform/ui/{error-boundary,route-fallback,ui-footer}/i18n/{en,uk}.json` plus the
    resources a test passes in, replacing `create-locale-i18n.ts`, `render-with-providers.tsx`,
    `create-settings-locale-i18n.ts` and the fifth helper `tests/i18n/test-i18n.ts` (its `:4`
    imports `@/i18n/localization.json`), which read crm's merged catalog and the settings
    catalogs (R-1, RP-29);
  - `utils/reset-platform-stores.ts` (Story 2.8 creates it, later stories extend it), a reset
    over the platform stores only (the outlet store, connectivity, and the session store from
    Story 2.14), replacing `tests/utils/reset-client-stores.ts`, which imports the settings and
    auth stores;
  - `tests/integration/platform/utils/platform-test-container.ts` (Story 2.4 creates it; Stories
    2.5, 2.6, 2.7 and 2.9 extend it, Story 2.7 by re-pointing its observability registrar), a
    child container built from the platform registrars only.

  Story 2.23 moves the platform tests to mirror the reshaped tree (`tests/unit/platform/` by
  `config`, `lib/<area>`, `utils/<area>`, `hooks`, `components/<x>` and `features/<f>/<layer>`),
  and moves `tests/integration/platform/utils/`, with `platform-test-container.ts`, to
  `tests/integration/platform/helpers/`, per the tests module shape (RP-37). The keep-list names
  the moved paths.

  **Moved tests that reach crm-only code (R11-1, RP-29).** Fourteen tests the epics move import
  the shell DI aggregator, crm's merged catalog, a shell hook, module catalogs or a module
  scrubber, for example `abort-error-detector.integration.test.ts:2` and
  `locale-formatter-service.integration.test.ts:3,34` (`@/config/dependency-injection-config`,
  `@/i18n`), `error-fallback.test.tsx:12` and `recovery-strategy-detector.i18n.test.ts:1`
  (`@/i18n/localization.json`). The story that moves each one rewrites it. The aggregator tests
  import `platform-test-container.ts`; where a test checks the shell composition
  (`runtime-di.test.ts`, `use-service.test.ts:6`), the shell half stays in crm and gets a platform
  counterpart; `tests/integration/config/runtime.integration.test.ts` (aggregator `:32`, module
  tokens `:34`) is such a shell test and stays in crm, rewritten by key (Story 2.5). Stories 2.8,
  2.10 and 2.19 replace `@/i18n` and the merged catalog with `create-platform-i18n.ts` and the
  moved platform catalogs; `recovery-strategy-detector.i18n.test.ts` stays in crm and Story 2.10
  adds its platform half, because the catalogs move only in 2.10 (A96). Story 2.8 keeps the `useConnectivity`
  half of `use-connectivity-store.test.ts` (`:3` imports `@/hooks/use-connectivity`) in crm and
  gives `lazy-catalog-loader.test.ts` test-local catalogs. Story 2.7 gives the moved
  `pii-scrubber.test.ts` a test-local stage, and its two-factor ordering row (`:4` imports
  `two-factor-text-scrubber`) stays with the module. Story 2.7 also rewrites the moved
  `unseen-failure-reporter.test.ts` with plain link-failure literals, because its `:3` imports
  `ApolloError` from `@apollo/client`, which is no platform-module devDependency; an `ApolloError`
  row stays with the module (R11-2). Story 8.1 AC 6 gains must-fail rows for an aggregator import
  and a `@/i18n/localization.json` import, and AC 7 requires every bare specifier in the walked
  files and listed helpers to name an overlay devDependency or peer, with must-fail rows for
  `@apollo/client` and `@playwright/test`. Each rewrite fails closed: a miss turns AC 6 or AC 7
  red, it does not ship. The other moved tests named in R11-1 were not re-read here (UNVERIFIED).

- **The integration setup.** The overlay `tests/integration/setup.ts` starts a platform-local msw
  server with no user-service handlers, carried in the overlay, instead of crm's
  `tests/integration/mocks/server.ts`, which imports two module URL helpers and the
  `@tests/builders` barrel. A platform integration test that needs a handler registers it.
- **Gate scripts and policies the overlay configs import.** `stryker.config.mjs:1` imports
  `scripts/ci/mutation-scope.mjs`, which imports `scripts/ci/mutation-related-tests.mjs` (:6);
  `eslint.config.mjs:25` imports `config/typed-boundary-policy.js`. The overlay copies all three
  unchanged: `MUTATION_ROOT = 'src'` (`mutation-scope.mjs:8`) is already right after the rename,
  and the TB-1 policy names no repository path. `class-naming-policy.js` and the rules half of the
  DI collaborator policy come from the gate pack (§12). The copied
  `mutation-related-tests.mjs` reads `tsconfig.paths.json` from the working directory
  (`scripts/ci/mutation-related-tests.mjs:81`, called at `:119`), so the overlay ships its own
  `tsconfig.paths.json` holding the per-key entries, `@tests/*` and `@/platform/*` → `./src/*`,
  and the overlay `tsconfig.json` extends it, as crm's does (`tsconfig.json:51`). Story 8.1 AC
  5's "every overlay gate config exists" row names `tsconfig.build.json`, `tsconfig.paths.json`,
  these three files and the three keep.list setup files (RP-29).
- **Storybook (RP-28).** Story 2.10 rewrites the two stories it moves so that they import nothing
  under `.storybook/`: the outlet story uses a story-local decorator in
  `src/platform/ui/notification-outlet/` (the platform outlet store and actions, and the i18next
  default instance), and the fallback story uses a local no-op instead of
  `@stories/story-callbacks`. crm's `.storybook/notification-story-decorators.tsx` imports the
  notifications module and `@/i18n` (:4, :9-10), so it can never enter `platform-module` (RP-5). The
  overlay `.storybook/preview.ts` supplies the global decorators the moved stories need, with no
  shell import. The overlay also carries `.storybook/svg-url-loader.cjs`, because crm's
  `.storybook/main.ts:73` names it through `path.resolve(import.meta.dirname, 'svg-url-loader.cjs')`
  and the overlay `main.ts` keeps that rule (RP-29). Story 8.1 AC 7 resolves every literal
  `path.resolve(import.meta.dirname, …)` and `require.resolve(…)` in the overlay configs against
  the extracted tree, with a must-fail row for a missing target.

**Distribution and supply chain (RP-7, FR-51, FR-52).**

- **No crm release carries a platform tarball.** The shell, `user-module` and issue #123's modules
  install the same release URL (FR-51).
- **Lockfile gate.** `scripts/ci/check-lockfile-registries.sh:42-102` sanctions exactly one
  tarball today. It gains a second exact package/URL pair. This is a reviewed allowlist growth:
  ADR-008 records it, and a tooling test pins it, because `config/gate-thresholds.manifest.json`
  does not cover that script.
- **Pin verifier.** The ui-toolkit verifier is generalised behind an injected policy. It keeps the
  `release.immutable` and asset-digest rules. It adds the cosign `--certificate-identity` and
  OIDC-issuer check the toolkit pin gets after #418 S20.2. It also requires a named list of check
  runs to be green on the tagged `platform-module` commit (FR-52).
- **Make targets.** `lint-platform-module` joins `make lint` and `CI_LINT_TARGETS` (`Makefile:262`),
  like `lint-ui-toolkit` (`Makefile:597`). It fails if the install nests a `node_modules` under the
  package. `update-platform-module` (networked) rewrites the checksums on a reviewed bump.
- **Licences.** `make lint-licenses` (`Makefile:594`) scores the production closure. CC0-1.0 is
  already allowed (`Makefile:592`), and peer-only dependencies add no new package to the closure.
- **Drift.** Dependabot cannot bump a URL dependency, so a weekly platform-drift job reports newer
  releases, the contract-drift pattern (FR-52).
- **ADR drift on bumps.** A routine pin bump takes the existing documented escape hatch, as a
  ui-toolkit bump does.
- **Build tools (RP-7, corrected).** `tsc` (per-file ES module output, Story 8.2 above) and
  `api-extractor` are `platform-module`'s build tools. No bundler is used: the bundler first
  considered cannot emit the `design:paramtypes` metadata tsyringe needs (ADR-008 Context,
  `docs/adr/008-platform-module-package.md:42`), and per-entry bundling would also split tokens and
  singletons (K6). Neither tool becomes a new crm devDependency: `typescript` and
  `@microsoft/api-extractor` are already crm devDependencies (`package.json:133`, `:54`). This
  supersedes the earlier bundler assumption here, in NFR-22 and in D4 (RP-7).

**Version line (RP-9, reversed by O7).** `platform-module` starts at `0.1.0` (tag `v0.1.0`, tarball
`vilnacrm-platform-module-0.1.0.tgz`) and stays on `0.x` until the owner declares its public API
stable; `user-module` also starts at `0.1.0` under the same rules.

- While the base version's major is 0, a breaking change (a removed or renamed `exports` key, a
  narrowed API report, a `type!:` header or a `BREAKING CHANGE:` footer) requires at least a minor
  bump, a compatible change (an added key, a widened report, a `feat` commit) at least a patch
  bump, and a `fix` commit a patch bump.
- A bump from `0.x` to `1.0.0` or above passes only when a commit in the checked range carries the
  git trailer line `Release-As: <head version>` (for example `Release-As: 1.0.0`), the owner's
  declaration that the API is stable; without it the check fails naming the trailer. From `1.0.0`
  on, breaking is a major, compatible a minor and a fix a patch, with the major-bump ratchet.
- Consequence: `requiredVersion` stays `^<installed version>` with `singleton` and `strictVersion`.
  A caret on `0.x` admits only that minor (`^0.1.0` admits `0.1.x`), so on `0.x` every minor
  release, which is a breaking one, is a coordinated release in which the shell and every remote
  move together. Patches stay host first: the shell takes a patch before any remote built on it.
  The `1.0.0` start of RP-9 existed to avoid this; the owner accepts the cost until the API is
  stable.

**Gate parity (RP-10, FR-53).** Moving platform code out of crm removes it from crm's coverage,
mutation, ESLint, dependency-cruiser, CodeQL, jscpd, rust-code-analysis and Storybook gates, and
the ratchet cannot see that. So:

- `platform-module` runs the same gate set at the same thresholds, from the gate-policy pack (§12).
  Until crm's first release publishes the pack, it is pinned to the PR #420 head SHA and its
  digests.
- The pack includes a resolved-severity ESLint snapshot compared with no downgrade, the
  paint-path DI-bridge reach rule, and `config/browser-support.json`.
- Every crm tooling test that reads a platform-bound path as text gains a non-vacuity assertion,
  with a counterpart in `platform-module` in the same change.
- Shared test utilities travel into `platform-module` as a declared, closed set, listed in "Closure
  of the extracted tree" above.
- The mutation cache is keyed by path, so the first run after a move is cold. If a shard nears the
  kill switch, raise `MUTATION_SHARD_TOTAL`, never `timeout-minutes` or `break`.

**Env folding (RP-8).** crm no longer compiles platform code from source. The platform's
`process.env.NODE_ENV` and `REACT_APP_*` reads ship unfolded and fold in crm's `source.define`
(`rsbuild.config.ts:207-212`). Examples of such reads are `error-fallback.tsx:61` and
`sandbox-demo-session-provider.ts:55-62` (critique §2).

> Assumption (UNVERIFIED): a `source.define` reaches a module under `node_modules`. Nobody has
> checked it. Story 8.5 proves it with a test; until then the emitted-bundle seed scan
> (`make check-auth-seed-gate`) stays the authority.

**Module shape.** `config/module-shape.json` gains `components` in `module.allowedFolders` and
`tests.moduleAllowedFolders`, because the remote-only seams shared by auth and settings
(`ui-form`, `ui-password-field`, `ui-server-field-error`, skeleton seams, research §1) need a
module-level home and settings may not import auth (`settings-layer-edges.test.ts`). It is a
reviewed one-word policy edit; `module-shape.test.ts` keeps its single-copy rule.

Story 2.23 (RP-37) adds a platform block, `"platform": { "root": "src/platform", "testsRoots":
["tests/unit/platform", "tests/integration/platform"] }`. It is the RP-10 root constant, and it
now drives the shape rules too: `src/platform` in crm, `src` in the Story 8.1 overlay copy. The
same story widens `tests.moduleAllowedFolders` by `config`, `hooks` and `utils`, which the
platform mirror needs and which `user/hooks` and `user/config` tests also lack a home for today.
That is a reviewed shape change, not a relaxation. `module-shape.test.ts` keeps the single-copy
rule and pins the platform block.

## 4. Platform contents and the two inversions (AD-3)

The paths in this section are today's staging paths, which Stories 2.1–2.22 use. Story 2.23
moves each one to the module-shape layout (RP-37); the translation table at the end of this
section maps old to new. After Story 2.23: `ContainerProvider` is in
`src/platform/lib/di/container-provider.ts`, the `./di/types` barrel in
`src/platform/types/di/index.ts`, `useService` in `src/platform/hooks/use-service.ts`, the
`ApiError` family in `src/platform/lib/api-errors/`, `ErrorParser` in
`src/platform/utils/error-parsing/`, and observability in `src/platform/lib/observability/` with
its types in `src/platform/types/observability/`.

**DI inversion (R1, R3).** `src/platform/di/container-provider.ts`, with the two interfaces in
the type-only `./di/types` barrel (`src/platform/di/types/index.ts`, RP-23): `ModuleRegistrar`
(`module-registrar.ts`, Story 2.5) and `RegistrarSource` (`registrar-source.ts`, Story 2.9):

```ts
// src/platform/di/types/registrar-source.ts, re-exported by ./di/types
interface RegistrarSource {
  load(): Promise<readonly ModuleRegistrar[]>;
}
// src/platform/di/container-provider.ts, the ./di/container target
class ContainerProvider {
  use(name: string, source: RegistrarSource): void; // shell at boot: 'shell', then 'user'
  load(name: string): Promise<DependencyContainer>; // memoized per name; runs that source once
  current(): DependencyContainer; // throws 'container not loaded' before any load
}
```

`useService` becomes `useMemo(() => containerProvider.current().resolve(token), [token])` in
`src/platform/di/use-service.ts`. `DeferredAuthActions.load()` and `AuthProviderLoader` call
`containerProvider.load('shell')` instead of importing `@/config/dependency-injection-config`. The
shell's `src/index.tsx` calls `containerProvider.use(name, source)` twice, for the sources `shell`
and `user` (no chunk is fetched at boot):
`ShellRegistrarSource` (`src/config/shell-registrar-source.ts`), whose `load()` holds the
aggregator import, then `RemoteRegistrarSource` (`src/lib/federation/remote-registrar-source.ts`),
whose `load()` calls `remoteModuleLoader.load('di')`. They are classes, not thunks in the entry,
because `src/index.tsx` is excluded from coverage and so from mutation (`jest.config.ts:70`): every
branch the plan adds at boot lives in a covered class and the entry only calls it (readiness R4-9;
`tests/unit/tooling/entry-wiring.test.ts` pins that the entry gains no branch). The remote's
settings page loaders await `containerProvider.load('shell')` (Story 2.9; `load('user')` from
Story 3.9, when the remote registrar exists) before resolving the page, so a page that calls
`useService` never renders before its registrations; a unit test pins it per settings route.
`load(name)` awaits its source before it awaits `import('tsyringe')`, and the shell source's
aggregator imports `reflect-metadata` first, so the polyfill is evaluated before tsyringe
(readiness R5-7). tsyringe is a strict
singleton, so the tsyringe `container` both registrars write to is one object. The provider is a
module singleton by necessity: it is the cross-build hand-off, and the platform being a strict MF
singleton is what makes it one instance (NFR-17).

**Two DI entries (readiness R4-5).** The holder and the bridge are separate `exports` entries and
separate share keys: `./di/container` → `src/platform/di/container-provider.ts` and `./di` →
`src/platform/di/use-service.ts`. Auth (`DeferredAuthActions`, the auth provider loader) and
`src/index.tsx` import only `./di/container`; code that calls `useService` imports `./di`. The
bridge reaches the holder through the specifier `@vilnacrm/platform-module/di/container`, the same
request every other consumer makes. There is one holder across builds for the reasons §7 gives for
every platform key: the host build provides both keys (each `import` is a path request, so each is
included whether or not a shell file imports it), the remote consumes both with `import: false` and
so holds no copy, and the Story 3.5 plugin fails a remote that bundles any file under
`node_modules/@vilnacrm/platform-module/` (RP-8). The holder names tsyringe by `import type` and
reaches the container by `import('tsyringe')` inside `load`, never by a static value import
(readiness R4-10).

> Assumption: if the first federated build shows the in-platform specifier resolving to a second
> module, the bridge imports `./container-provider` by relative path; the host compiles that file
> once, so it is the same module, and no rule or key changes. From Epic 3 on this is a
> `platform-module` pull request, a release and a pin bump in PR #420 (RP-6 phase D).

Sources are named (`use(name, source)`: `shell`, then `user`) and settle on their own (run summary
M3). `load('shell')` never waits on, or fails with, the remote; `load('user')` rejects with
`RemoteLoadError` when the remote `./di` fails, so only the remote pages that await it fail. On
`cb7b54f2a` no file outside `src/providers/di` and the user module calls `useService`, so today
only remote pages await the container.

**Error inversion (R2).** `src/modules/user/lib/api-errors/*` and
`src/modules/user/types/api-errors/*` move to `src/platform/errors/`; `ErrorParser`
(`src/utils/error/`) moves to `src/platform/errors/` too. `instanceof` holds across builds because
the class is evaluated once, from the shared platform. Story 2.23 splits the folder by role: the
classes to `lib/api-errors/` (key `./api-errors`), `ErrorParser` and `AbortErrorDetector` with
their registrar to `utils/error-parsing/` (keys `./error-parsing/*`), and their types to
`types/{api-errors,error-parsing}/` (RP-37).

**Observability (R11).** `PiiScrubber` gains `use(scrubber: TextScrubber)`; the remote registers
`SocialCallbackTextScrubber` and `TwoFactorTextScrubber` when its `./routes` expose evaluates.
`pii-text-scrubber.ts` moves to `src/platform/observability/` in Story 2.7 too (round-10 census):
today it imports both module scrubbers and creates each with `new`
(`src/services/observability/pii-text-scrubber.ts:1,3,6,10`). It keeps `TokenTextScrubber` and
the three patterns, drops both imports, and applies the scrubbers registered through
`PiiScrubber.use()` at today's positions. `TextScrubber` gains
`readonly stage: TextScrubberStage` (`'before-patterns' | 'after-tokens'`, a type file under
`src/platform/observability/types/`); the module registers the two-factor scrubber at
`before-patterns` and the social-callback scrubber at `after-tokens`, and each stage runs in
registration order (today: two-factor, patterns, tokens, social-callback, :18-27). A unit row
pins that, with both registered, the output equals today's.
`pii-scrubber.two-factor.test.ts` splits between `tests/unit/platform/observability/` and
`tests/unit/modules/user/lib/scrubbing/`.
`ApolloLinkFactory` leaves observability for the remote (`src/modules/user/lib/apollo/`), because
only the remote uses Apollo and Apollo is not shared (D5). `unseen-failure-reporter.ts` moves
with observability (key `./observability/unseen-failure-reporter`), but names `ApolloError` by
`import type` today (:1, :25). Story 2.7 replaces that with a platform type file,
`src/platform/observability/types/link-failure.ts`, which adds no key. Its shape follows TB-1 for
type files: `networkError?: Error | null` and `graphQLErrors?: LinkGraphQLErrorList`, a named
interface with `readonly length: number`. The census's `unknown` and `readonly unknown[]` members
would fail TB-1 rules (d) and (c) (`config/typed-boundary-policy.js:151-184`). The reporter reads
only those two fields. The Story 2.7 check that no `src/platform/observability` file imports
`@apollo/client` counts type-only imports, with a must-fail row for an `import type`, because the
rule `no-apollo-client-outside-data-layer` allows `import type`
(`.dependency-cruiser.js:375-382`). The platform therefore has no Apollo peer, and Story 3.1's "no
`@apollo/client` in the shared map" holds.

**Move map** (directory granularity; research §1 buckets). Every `src/platform/` destination
below is the staging path (AD-1). The Story 8.1 bootstrap renames `src/platform/` to `src/` in
`platform-module`, and Story 8.5 deletes the staged files from crm. Tests under
`tests/{unit,integration}/platform/` leave with them (RP-6).

- `src/config/{runtime,env}` → `src/platform/{runtime-config,env}`, except the seed file with its
  type file (D9) and, until Story 2.15 splits it, `sandbox-demo-session-provider.ts` with its type
  file (§3 "Census additions");
  `src/config/zod.ts` → `src/platform/config/zod.ts` (key `./config/zod`); and
  `src/config/types/module-registrar.ts` → `src/platform/di/types/module-registrar.ts`, not
  `src/platform/config/types/` (key `./di/types`, RP-23). All in Story 2.5.
- `src/services/{https-client,resilience,error,error-reporting,security-events,locale-formatter,types}`
  → `src/platform/<same>`; `src/services/observability` minus three files → same.
- `src/utils/{error,use-focus-on-mount.ts,types/error}` → `src/platform/{errors,hooks}`.
- `src/lib/{reliability,connectivity,live-region,locale-catalog,notifications}` → same names;
  `live-region/alternating-mark.ts` is reached as `./live-region/alternating-mark` (Story 2.8,
  RP-23).
- `src/hooks/{use-page-title,use-arrival-focus,use-notifications}.ts`, with
  `src/hooks/types/notifications-port.ts` → `src/platform/hooks/` (Story 2.8). Each has a shell or
  platform importer. The five hooks only the module imports go to the module (list below).
- `src/providers/{di,mui-theme}`, `src/styles/{theme,colors,focus-ring}.ts`, `src/styles/types/`
  and `src/components/types/providers/` → `src/platform/{di,ui/theme}` (Story 2.10), and
  `src/styles/mui-augmentation.d.ts` → the type file
  `src/platform/ui/theme/types/mui-augmentation.ts`, the crm `.d.ts` deleted (Story 2.10, RP-26,
  §3 "Ambient declarations"). `src/assets/icons/svg.d.ts` stays in crm.
- `src/routes/types/*` minus `protected-layout.ts` → `src/platform/routes/`; this includes
  `navigation-state.ts`, which Story 2.8 moves with its platform importer `use-arrival-focus`
  (export `./routes`).
- `src/components/{ui-button,ui-live-status,ui-link,route-fallback}` → `src/platform/ui/<same>`;
  `@auth` session pieces (§5) → `src/platform/session/`.
- `src/components/{ui-breakpoints,ui-typography,ui-container}` and
  `src/components/render-with-theme.tsx` → `src/platform/ui/<same>`, each its own `ui/*` entry
  (Story 2.10), because moved platform and module files render them.
- `src/components/ui-color-theme/index.ts` and `src/components/types/ui-color-theme` →
  `src/platform/ui/ui-color-theme/` (Story 2.10). It is its own folder, and its one importer is
  `ui-typography/theme.ts`, a platform file, so it is platform-internal and gets no `exports`
  entry.
- `src/components/error-boundary/` splits (Story 2.10): `ui-error-boundary.tsx`,
  `error-fallback.tsx`, `styles.ts`, `i18n/` and `types/error-boundary` →
  `src/platform/ui/error-boundary` (the module's `AuthErrorBoundary` renders them directly); the
  route-error family (`route-error*.tsx`, `error-page-loader.ts`, `error-page-status-detector.ts`)
  stays shell, because only `route-composer.tsx` and `route-mapper.tsx` import it. No error-page
  code enters the platform and no shell prop is needed.
- `src/components/ui-notification-outlet/`, `src/hooks/use-notification-announcement.ts` and their
  types → `src/platform/ui/notification-outlet` (Story 2.10): the module renders the outlet
  (`settings/routes/user-profile/index.tsx:6`), it imports only platform code, and the
  notifications module consumes it from the platform.
- `src/components/types/{ui-app-shell,ui-sidebar}` → `src/platform/ui/types` (export `./ui/types`,
  Story 2.10): type-only. From Story 2.13 (W12) they import only `react` and platform `routes`
  types. From Story 2.10 to Story 2.13 the `ui-app-shell` types reach
  `src/routes/types/shell-slot.ts`, which Story 2.13 moves, by an interim relative path inside
  `src/` (`src/components/types/ui-app-shell/index.ts:1` today; §3 "Interim edges", R10-3).
- `src/components/{ui-footer,ui-shell-content}` → platform `ui` entries, with
  `src/assets/icons/logo/vilna-logo.svg` (Story 2.19), because the remote's public pages use them;
  `AppLayout`'s width does not change (NFR-7). The Story 8.2 packer ships the SVG beside the
  emitted footer (RP-27, §3 "Assets").
- To the module's `lib/`: `src/utils/{user-service-api-url,get-graphql-url}.ts`,
  `apollo-link-factory.ts`, the
  social-callback and two-factor text scrubbers. To module `components/` and feature `assets/`:
  the remote-only `ui-*` seams and the users of `@/assets/{icons,notification}`.
- **D4 applied file by file** (grep at `cb7b54f2a`, with the planned moves of the notifications
  module, `ui-form` and `ui-password-field` taken into account). A file is platform only when a
  crm file that stays in crm or another platform file imports it at the end state. A file that
  stays in crm is a shell file or a file of the notifications module, an ordinary crm module
  (O2, RP-2). Otherwise the file moves into the user module in Story 2.11:

  | File under `src/`                   | End-state importers                     | Destination    |
  | ----------------------------------- | --------------------------------------- | -------------- |
  | `hooks/use-abortable-submit.ts`     | auth and settings hooks only            | `u/hooks/`     |
  | `hooks/use-submit-retry.ts`         | auth and settings only                  | `u/hooks/`     |
  | `hooks/use-once-callback.ts`        | `auth/routes/two-factor` only           | `u/hooks/`     |
  | `hooks/use-arrival-notice.ts`       | `auth/routes/sign-in` only              | `u/hooks/`     |
  | `hooks/use-connectivity.ts`         | `ui-form`, settings                     | `u/hooks/`     |
  | `components/ui-form-field`          | `ui-password-field`, auth, settings     | `u/components` |
  | `components/ui-form-input-field`    | `ui-form-field`, auth                   | `u/components` |
  | `components/ui-link-button`         | `ui-form`, auth, settings               | `u/components` |
  | `components/ui-offline-notice`      | `ui-form` only                          | `u/components` |
  | `components/ui-notification-outlet` | settings; two notifications stories     | platform `ui/` |
  | `hooks/use-arrival-focus.ts`        | `use-frame-focus` (shell), auth         | platform       |
  | `hooks/use-page-title.ts`           | `coming-soon`, `error-page`, `home`     | platform       |
  | `hooks/use-notifications.ts`        | outlet (platform), notifications (crm)  | platform       |
  | `utils/use-focus-on-mount.ts`       | `error-fallback` (platform), error page | platform       |
  | `lib/connectivity`                  | `index.tsx` (shell), the module hook    | platform       |

  Here `u/` is `src/modules/user/`. `ui-form`, `ui-password-field` and `ui-form-field` move to the
  module themselves; `use-frame-focus`, `coming-soon`, `error-page`, `home` and `index.tsx` are
  shell files. The hook types under `src/hooks/types/` follow their hook
  (`u/types/hooks/` for the first three rows), as do the `src/components/types/*` folders of the
  moved seams. The module's `use-connectivity` reads the store from the `connectivity` entry.

> Assumption: `ui-notification-outlet` stays a platform `ui` entry although no file of the shell
> **build** imports it: only `settings/routes/user-profile` renders it in production, but two
> notifications-module stories import it, and a shell file may not import the user module (FR-7).
> It is therefore the platform entry that proves the path-request provide of §7: without it the
> remote would find no provider.

- `src/modules/user/features/notifications`, notification-only hooks, `ui-bell-notice`,
  `ui-notification-history` and `ui-notification-content` (only `ui-bell-notice` imports it) →
  `src/modules/notifications` (Stories 1.1, 1.2). It is an ordinary crm module (O1, O2, RP-1,
  RP-2). It never enters the user module, `user-module` or `platform-module`, in tree or in history
  (RP-5, NFR-23); §12 has the detail.

Stays shell: `src/routes/{routes,registry,app-routes,route-composer,route-mapper,route-validator}`,
`protected-layout*`, `shell-slot-factory`, layouts, `ui-app-*`, `coming-soon`, the route-error
family above, `src/i18n.js`, `src/config/env/preloaded-auth-token.ts` (D9), the DI aggregator and
`src/lib/federation/` (the remote loader and `RemoteEntryUrl`, §7). `src/api/{generated,
contracts}`, `codegen.ts` and the contract scripts stay where they are (run summary M6): the module
owns them through the FR-6 and FR-7 rules, and they leave with it.

**Move-map check.** Every `@/…`, `@auth/…` and relative import target of a file bound for the
platform or the module was resolved at `cb7b54f2a` against this map. No target is unplaced. The
edges that still cross a boundary are each removed by a named story: `use-shell-layout` (2.18),
the DI aggregator and `use-service` (2.9), the seed file (2.14), `@/i18n` (2.21), `error-fallback`'s
home link (2.10, `PLATFORM_ROUTE_PATHS.home`, RP-25), the rest of `ROUTE_PATHS` (2.13), the error
parser's module barrel (2.4), `apollo-link-factory` plus the two scrubbers (2.7), and the auth
`SessionRefreshKind` of `session-expiry-handler-deps.ts` (2.15; round-10 census, §5). The edges
into files a later story moves are the interim edges of §3. Story 2.21's full-tree
`make lint-deps` AC proves the result.

> Assumption: the module story `social-networks-comparison.stories.tsx` imports
> `@/components/layouts/app-layout.styles`; Story 2.19 replaces that with story-local `sx` staging,
> because a module story may not import a shell layout.
>
> Assumption: `RouteValidator` and the `RouteMapper` stay shell, because only the shell composes;
> the remote ships data typed by the platform `routes` entry.

**Translation table (Story 2.23, RP-37).** Stories 2.1–2.22 keep their historical `p/` text,
where `p/` is `src/platform/`; this table maps it to the module-shape layout. Keys keep their
names except in the rows for `errors/`, `error/`, the `https-client`, `security-events` and
observability types, and `hooks/types/`, whose renames §3 lists ("Census additions", Story 2.23).

| Today (`p/` = `src/platform/`)               | After Story 2.23 (`p/`)                         |
| -------------------------------------------- | ----------------------------------------------- |
| `config/zod.ts`                              | `config/zod.ts`                                 |
| `env/`, `env/types/`                         | `config/env/`, `types/env/`                     |
| `runtime-config/`                            | `config/runtime-config/`                        |
| `runtime-config/types/`                      | `types/runtime-config/`                         |
| `errors/` classes (the `ApiError` family)    | `lib/api-errors/`                               |
| `errors/` parser, detector, `di`, `tokens`   | `utils/error-parsing/`                          |
| `errors/types/`                              | `types/{api-errors,error-parsing}/`             |
| `error/`                                     | `lib/error-handling/`                           |
| `types/error/`                               | `types/error-handling/`                         |
| `error-reporting/`                           | `lib/error-reporting/`                          |
| `https-client/`, `resilience/`               | `lib/https-client/`, `lib/resilience/`          |
| `security-events/`, `locale-formatter/`      | `lib/security-events/`, `lib/locale-formatter/` |
| `observability/`                             | `lib/observability/`                            |
| `observability/types/`                       | `types/observability/`                          |
| `locale-catalog/`, `reliability/`            | `lib/locale-catalog/`, `lib/reliability/`       |
| `<area>/types/` of those two areas           | `types/<area>/`                                 |
| `types/<area>/` of the other areas           | `types/<area>/`                                 |
| `routes/`, `routes/types/`                   | `lib/routing/`, `types/routing/`                |
| `di/container-provider.ts`                   | `lib/di/container-provider.ts`                  |
| `di/use-service.ts`                          | `hooks/use-service.ts`                          |
| `di/types/`                                  | `types/di/`                                     |
| `ui/theme/`, `ui/ui-color-theme/index.ts`    | `lib/theme/` (`color-theme.ts`)                 |
| the theme and palette type files             | `types/theme/`                                  |
| `live-region/`                               | `utils/live-region/`                            |
| the three other `hooks/use-*.ts`             | `hooks/`                                        |
| `ui/<seam>/`, `ui/render-with-theme.tsx`     | `components/<seam>/`, `components/`             |
| `ui/types/`, `ui/<seam>/types/`              | `components/types/<seam>/`                      |
| `session/`                                   | `features/session/<layer>/`                     |
| `notifications/`, `ui/notification-outlet/`  | `features/notification-outlet/<layer>/`         |
| `hooks/use-notifications.ts`, `hooks/types/` | `features/notification-outlet/<layer>/`         |
| `connectivity/`                              | `features/connectivity/<layer>/`                |
| `tests/unit/platform/<area>/`                | the mirror of the new source path               |
| `tests/integration/platform/utils/`          | `tests/integration/platform/helpers/`           |

`<layer>` is a feature-allowed folder: `stores`, `hooks`, `utils`, `transformers`, `types` and,
for the outlet, `components`. All 22 folders of today's tree are placed. Story 2.23 moves each
file with `git mv` and edits only import lines, so `git log --follow` keeps its history. The new
files of Stories 2.16–2.22 (`ui-footer`, `ui-shell-content`, `use-session-redirect-state`,
`remote-load-error`, `remote-path-cases.json` and the catalogs) land on today's paths and move
with their area.

## 5. Session split (AD-4, D3)

```ts
// @vilnacrm/platform-module/session — types in session/types/, logic in session/session-store.ts
type SessionEnd = 'signed-out' | 'refused' | 'expired';
interface SessionGrant {
  readonly token: string;
  readonly refreshToken: string | null;
  readonly email?: string | undefined;
}
interface SessionRenewer {
  refresh(): Promise<SessionRefreshKind>; // session/types/session-grant.ts (Story 2.15)
  signOut(token: string): Promise<void>;
}
interface PlatformSession extends ProtectedSession {
  // token(), rejected()
  subscribe(listener: () => void): () => void;
  establish(grant: SessionGrant): void;
  end(reason: SessionEnd): void; // clears, observabilityCore.clearUser(), demo signOut
  provide(renewer: SessionRenewer): void;
  seed(token: string | null): void; // shell boot only (preloaded seed / demo restore)
}
```

`SessionStore` (`*Store`) implements it over a zustand store `{ token, refreshToken, email }`;
`rejected()` and `refresh()` answer `refused` with no renewer (FR-10). Platform hooks:
`useSessionToken`, `useSessionRefresh` (generic JWT `exp` timer: `SessionExpiryHandler` and
`AccessTokenExpiryParser` move unchanged), `useSignOut` (`renewer?.signOut(token)` then
`end('signed-out')`; a renewer failure is captured and still clears locally). Sandbox restore moves
to `session/sandbox-demo-session-provider.ts`; the credential match stays in the remote. #417 also
edits that file: T18.2.6 removes its sandbox branch and T18.2.8 adds `APP_CONFIG_DEMO_LOGIN`
(critique C1). The Epic 2 story that moves it checks the state of #417 when its wave starts. It
carries the final code of #417 if S18.2 and S18.3 have landed, otherwise the current code, and the
tasks of #417 are re-targeted at the new paths in a comment on #417 (RP-15).

**The refresh outcome types (round-10 census).** Story 2.15 moves
`session-expiry-handler-deps.ts` into `src/platform/session/types/`, but its first import,
`SessionRefreshKind` from `@auth/types/session/session-refresh` (:1), names a file that stays in
auth, where other auth files import it (for example
`auth/data-providers/session-token-provider.ts:9`, `graphql-sign-in-provider.ts:8` and
`auth/stores/session-renewal-loader.ts:5`, R11-6). That edge would fail the RP-28 inside rule
(`@auth`), `platform-is-leaf` and platform-module's `tsc`. So Story 2.15 moves the platform half of
the type, `SessionRefreshResult` with its three outcome interfaces and `SessionRefreshKind`, into
`src/platform/session/types/session-grant.ts`, re-exported by the `./session/types` barrel, and
auth's `session-refresh.ts` imports them from `@vilnacrm/platform-module/session/types`. The deps
file's second import, `@auth/utils/access-token-expiry-parser` (:2), moves in the same story and
becomes relative. Story 2.15 lists both under its interim edges.

**Seeding.** `src/index.tsx` calls `sessionStore.seed(sessionSeedSource.read())` before
`root.render`. `SessionSeedSource` (`src/config/env/session-seed-source.ts`, shell source, covered
and mutated) returns the demo-restore token when there is one, otherwise
`preloadedAuthTokenSeed.read()`, so that choice is not a branch in the uncovered entry (readiness
R4-9). The seed method stays the single guarded method in shell source (D9 invariants 1–3
unchanged); `sessionStore` never imports it.

**Shell.** `ProtectedRoute` moves to `src/components/layouts/protected-route.tsx` (re-exported
from `src/routes/protected-layout.ts`, keeping the lazy `protected-layout` chunk), reads
`useSessionToken`, arms `useSessionRefresh`, keeps `useSessionRedirectState`, and redirects to
`PLATFORM_ROUTE_PATHS.signIn` (`src/platform/routes/platform-route-paths.ts`, value `/sign-in`).
Story 2.10 creates that file with `home` only, which the platform `ErrorFallback` imports by
relative path when it moves (`error-fallback.tsx:10` imports the shell `ROUTE_PATHS` today), and a
Story 2.10 unit row asserts `PLATFORM_ROUTE_PATHS.home` equals the shell `ROUTE_PATHS.home` (RP-25,
readiness R10-1). Story 2.13 adds `signIn` and `settings`, which the shell navigation links,
exports the file through the `./routes` barrel, and extends the unit test so each value equals
the shell's `ROUTE_PATHS` value. The module links to `home` through the same barrel.
Outlet contract after the split: `ProtectedSessionContext = { signOut, session }`;
`twoFactorStatus`, `setTwoFactorStatus` and `banner` leave it (FR-11, FR-12).

**Slots.** `RouteModuleShell` gains `banner?: ShellBannerLoad` (`() => Promise<{ default:
ComponentType }>`); `ShellSlotKey` and `ShellChunkSource` gain `banner` / `app-shell:banner`.
`AppLayout` takes a `banner` slot and renders it where `outletContext.banner` renders today. Because
the remote is discovered after compose, the composer hands `ProtectedLayoutLoader` deferred loads,
`remoteRouteLoader.slot('userMenu' | 'banner')`, which load `user/routes` and resolve to the
contract's slot, or to an empty component when the contract declares none. A failed load goes
through the existing `slotFailureReporter`; the header and navigation stay usable (FR-37).

**Remote.** `SessionRenewalAdapter` (`*Adapter`) wraps `SessionTokenProvider` (single-flight
GraphQL refresh) and `RestSignOutRepository` into a `SessionRenewer`; the `./routes` expose calls
`sessionStore.provide(...)` on evaluation with a lazy adapter that loads the DI graph on first use,
so the paint path stays container-free (NFR-11). Sign-in, e-mail-token redemption and the sandbox
match call `establish`. `twoFactorStatus`, `pendingSessionId`, `recoveryCodesRemaining`, loading
and error flags stay in a remote store: `twoFactorStatus` in `src/modules/user/lib/two-factor/`
(module level, since auth writes and settings reads it), cleared through `sessionStore.subscribe`
when the token becomes `null`.

## 6. Routing (AD-5, AD-6, D2)

**Proof that `patchRoutesOnNavigation` fits.** In react-router 7.18.5:

1. Initial load. With the option set, `createRouter` runs `checkFogOfWar` on the initial matches
   (RR:1564-1572); an active fog sets `initialMatches = null` and `initialized = false`
   (RR:1574-1586); `initialize()` then calls `startNavigation(POP, …, { initialHydration: true })`
   (RR:1704-1707), whose `handleLoaders` calls `discoverRoutes` (RR:2307-2324), which awaits
   `patchRoutesOnNavigation({ path, matches, patch, signal })` (RR:3352-3370). **Yes on load.**
2. Paths matching only `*`. `checkFogOfWar` with matches is active when
   `Object.keys(matches[0].params).length > 0` (RR:3325-3350). A splat match sets `params['*']`,
   and `matchRouteBranch` gives every match one accumulated params object (RR:694, 729, 732), so
   `matches[0]` carries `*`. **Yes for `*`-only paths;** `/`, `/forbidden`, `/server-error` and
   the coming-soon paths match without params, so they never call it (FR-22).
3. After patching, a param-free match returns success (RR:3393-3394); an unknown path that matches
   nothing deeper returns its `*` matches as success (RR:3396-3408), so the 404 page renders.
4. A throw returns `{ type: 'error' }` (RR:3377-3378) and the error lands on the nearest boundary
   of the partial matches, or the root (RR:2327-2346) — `RouteError landmark="main"` today.
5. While the initial discovery runs, `renderFallback` is true; without a `hydrateFallbackElement`
   react-router warns "No `HydrateFallback` element" (RR:6396-6402), so the root route gets
   `hydrateFallbackElement: <RouteFallback />` (deferred 150 ms, polite live region; no CLS).

**Design.** `routes.tsx` stays the only `createBrowserRouter` call (issue-#116 selector):
`createBrowserRouter(composed.items, { patchRoutesOnNavigation })`, the option being
`(args) => remoteRouteLoader.discover(args)`.
The composer names three ids (`root`, `protected`, `app-layout`) and always emits the protected
branch. `RemoteRouteLoader` (`src/routes/remote-route-loader.ts`, `*Loader`):

- `discover({ patch, signal })`: return at once when already patched; else await
  `remoteModuleLoader.load('routes')` (a `ChunkRetryLoader`, so one retry), run `routeValidator`
  on the `RouteModuleRegistry`, map with `routeMapper` (landmark `region` under `app-layout`,
  `main` under `root`), then `patch('app-layout', protectedRoutes)` and `patch('root',
publicRoutes)` unless `signal.aborted`; mark patched only after a non-aborted patch.
- Failure: throws `RemoteLoadError` (`*Error`, `src/platform/reliability/remote-load-error.ts`,
  imported by its own key `@vilnacrm/platform-module/reliability/remote-load-error`, §3) carrying
  `recoverable`, `strategy: 'reload'`, `messageKey: 'error_boundary.chunk_load'`, `severity`,
  `cause`;
  `recoverableErrorGuard` accepts it, so `RouteError` renders the existing reload copy (no new
  key, KPI-10) and `onRouteError` reports it with `surface: 'route'`. A malformed contract throws
  the same way (FR-25).
- Reload rule: the loader asks `ReloadOnceGuard` (key `remote:user`) for one document reload
  **only when `sessionStore.token()` is `null`**; with a token it never reloads (the token is
  memory-only). This is the equivalent of "public only", since the shell cannot know whether an
  undiscovered path is public.

`remoteModuleLoader` (`src/lib/federation/remote-module-loader.ts`, `*Loader`) reads
`appConfigSource` lazily on the first `load`, because `routes.tsx` evaluates (and the router starts
its first navigation) before the body of `src/index.tsx` runs.

> Assumption: with the remote down, every undiscovered path, including a mistyped one, shows the
> route error, not the 404 page (PRD FR-26 assumption); `/settings` then renders the route error
> at the root, without the header, because its protected parent is unknown until discovery.

## 7. Federation host, remote and serving (AD-7–AD-12, D5, D6, RP-8, RP-12–RP-14)

**Shared map (AD-8)** — `config/federation-shared.mjs`, read by both rsbuild configs and by the
FR-15 unit test. Every entry is a singleton on both sides. "Provided" means the host build
provides the key; "fallback" means the remote keeps its own copy as a fallback:

| Key                                        | Host                    | Remote          |
| ------------------------------------------ | ----------------------- | --------------- |
| `react`, `react/jsx-runtime`               | provided                | `import: false` |
| `react-dom`, `react-dom/client`            | provided                | `import: false` |
| `react/jsx-dev-runtime` (dev maps only)    | provided                | `import: false` |
| `react-router`, `i18next`, `react-i18next` | provided                | fallback        |
| `@emotion/react`, `@emotion/styled`        | provided                | fallback        |
| `@mui/system`, `@mui/system/`              | provided                | fallback        |
| `@mui/material/`, `@vilnacrm/ui-toolkit/`  | provided                | fallback        |
| `react-hook-form`, `zustand`               | provided                | fallback        |
| `tsyringe`, `reflect-metadata`             | provided                | `import: false` |
| each `@vilnacrm/platform-module/<entry>`   | provided, path `import` | `import: false` |

Keys whose remote side is `import: false` are **explicit** keys, never prefixes (run summary M1): a
provided prefix covers only the deep modules the providing build imports, so a platform entry or a
`react-dom` subpath only the remote imports would have no provider and no fallback. The platform
keys are generated from the installed `node_modules/@vilnacrm/platform-module/package.json`
`exports` (RP-8); Epic 3 starts after Story 8.5, so no federated build reads the staging folder.
Only the code entries become share keys: every `exports` key that has no `*` and whose target is not
`.json`; the two catalog pattern keys and `./runtime-config/remote-path-cases` are data, not
shared modules (MISSED-6). Story 3.1's "lacks a key" check and Story 3.4's share-scope check use
the same scoping, with must-fail rows for a share key that holds `*` and for a JSON-target one.
The `react*` keys are written out in the map (Story 3.1), not found by a grep: `react`, `react-dom`,
`react-dom/client`, `react/jsx-runtime` (the compiler's automatic JSX runtime emits it, and MUI and
Emotion import it from inside the bundles, so no source file names it) and, in development maps
only, `react/jsx-dev-runtime`. There is no `react/` or `react-dom/` prefix key.

**How each `import: false` key gets its provider.** Declaring a key is not enough. A provide whose
request is bare (a package name or `@vilnacrm/platform-module/<entry>`) is provided only when the
host build itself resolves a module with that request; only a provide whose request is a path
(`./`, `../`, `/`) is force-included. Read in the installed packages:

- `@module-federation/enhanced/dist/src/lib/sharing/ProvideSharedPlugin.js:94-104` sorts provides
  into `resolvedProvideMap` (path requests), `prefixMatchProvides` and `matchProvides` (bare);
  `:107-116` acts on `matchProvides` only inside `normalModuleFactory.hooks.module`; `:183-200`
  (`finishMake`) calls `addInclude` for `resolvedProvideMap` entries only.
- `@rspack/core/dist/index.js` `SharePlugin` (the plugin the rsbuild plugin reaches through
  `@module-federation/rspack`, `compiler.webpack.container.ModuleFederationPlugin`) builds each
  provide as `[options.import || key]: { shareKey: options.shareKey || key, … }` and drops a key
  whose `import` is `false`. The native binding carries the same three maps
  (`ProvideSharedPluginInner provides resolved_provide_map match_provides prefix_match_provides`)
  and the `ProvideSharedPlugin:finish_make` and `normal_module_factory_module` hooks.

So the host side of the map is:

- **Platform keys:** `hostShared` gives every `@vilnacrm/platform-module/<entry>` code-entry key
  (above) an `import` that is a path request into the installed package,
  `./node_modules/@vilnacrm/platform-module/<exports default target>` (RP-8, M1 path text amended).
  `config/federation-shared.mjs` takes the platform import root and the installed manifest as
  inputs and holds no repository path itself. A path request is still force-included
  (`ProvideSharedPlugin.js:97-102, 185-200`, RP-8), so the entry is included as its own lazy
  chunk at `finishMake` whether or not a shell file imports it, and it costs the eager entry
  nothing. `version` is written from the installed manifest. The share key stays the specifier, so
  the remote's `import: false` consume matches it.
- **Package keys** (`react`, `react-dom` and their listed subpaths, `tsyringe`,
  `reflect-metadata`) stay bare. They are provided because the shell build imports each one, read
  at `cb7b54f2a`: `react` and `react/jsx-runtime` from every shell component (in a development
  build `react/jsx-dev-runtime`, the only build whose map holds that key); `react-dom` from
  `@mui/material`'s `Portal` and react-router's DOM export, which the shell bundles;
  `react-dom/client` from `src/index.tsx`; `reflect-metadata` and `tsyringe` from the DI aggregator
  `src/config/dependency-injection-config.ts`, whose static imports are what provide the two
  keys. The platform's `ContainerProvider` adds a dynamic `import('tsyringe')` inside `load` and
  an `import type`; it has no static value import of tsyringe, which would put tsyringe in the
  awaited set on every URL and break NFR-11 (readiness R4-10; `paint-path-graph.test.ts` pins
  it). That is proved, not assumed: the Story 3.4 check below fails when a key is missing.

> Assumption (A29, UNVERIFIED): the Rust half of rspack's `ProvideSharedPlugin` could not be read
> (it ships as a native binary), and the rspack docs read through Context7 describe only bare
> `provides`. The JS wrapper and the binding's symbol names match the reference implementation
> line for line, so a path-request `import` is taken to be force-included at `finish_make`, for a
> `node_modules` path as for a source path. The Story 3.4 share-scope check on the **built** shell
> is the proof. If it fails, the fallback is a lazy share-anchor module in the shell that imports
> every platform entry by its installed path, which needs no other change here (RP-8).

**Share-scope check (Story 3.4).** `make check-remote-contract` reads the built shell's share scope
(`federation/shell-manifest.json` `shared`) and fails unless it holds every key that `remoteShared`
marks `import: false` (platform keys scoped to code entries, as above), at a version that satisfies
the remote's `requiredVersion`. Its must-fail fixture is a shell manifest with one such key removed.
It runs in the `e2e testing` job from Story 3.4 on, so a missing provider is found before the remote
first loads in a browser (Story 3.10). That job has no image-build step, so the target depends on
`start-prod` (the build `make test-e2e` then reuses), copies `/app/dist` out of the running `prod`
container and runs the script in the `playwright` service, between the route-coverage step and the
Playwright step (readiness R4-8). The same script fails when `dist/federation/` holds a file other
than the shell manifest, its stats file and `initial-load-set.json`: those files are served on
purpose and hold no secret (readiness R4-11). Two more checks close the list before that load
(readiness R3-4). The remote build fails when it bundles an ordinary copy of a module from an
`import: false` package or any file under `node_modules/@vilnacrm/platform-module/` (Story 3.5,
RP-8): a subpath key the map misses is not shared, so it shows up as exactly such a copy. And from
Story 3.6, when the images first carry the remote, the same target compares the **built** remote's
manifest with the built shell's scope. Story 3.15 adds the exposes shape.

Every entry sets `strictVersion: true` and an explicit `requiredVersion`. A mismatch then throws
in `loadShare`, the remote does not run, and §6's error path applies (Q-F, FR-16); the e2e console
gate cannot see the warning a non-strict singleton would log. Prefix keys keep a fallback in the
remote, because a host provides only the deep modules its own build imports: a toolkit subpath or
MUI component only the remote uses loads from the remote's copy while its own imports still
resolve to the shared singletons. `@apollo/client` is not shared (D5).

**Barrel (AD-9).** `@mui/material` (bare) is **not** shared: a provided module keeps all its
exports, so sharing the barrel would ship all of MUI (MF-docs "shared tree shaking"), and
`runtime-infer` falls back to the full bundle when usage differs. The 37 bare imports in `src` move
to deep imports and an ESLint `no-restricted-imports` entry with a must-fail fixture keeps them
out. The toolkit's prebuilt files import the barrel (335 sites in `build/`); each build tree-shakes
its own barrel copy, and the contexts that must be single live in the shared `@mui/system`,
`@mui/material/styles` and Emotion.

**Q-C.** `requiredVersion` and `version` for URL-spec and aliased dependencies are written out,
never inferred: rspack infers them in native code we cannot read, and the toolkit spec is a URL.
`config/federation-shared.mjs` derives them from the installed manifests
(`node_modules/@vilnacrm/ui-toolkit/package.json` → `version: '0.8.0'`, `requiredVersion:
'^0.8.0'`; `node_modules/@vilnacrm/platform-module/package.json` likewise, RP-8), so a pin bump
moves both builds at once; a unit test pins that each equals the installed version. Platform
patches roll out host first: the shell upgrades, then remotes follow; on `0.x` a minor release
moves the shell and every remote together (O7, which reverses RP-9).

**Host options (AD-7)**, appended to `rsbuild.config.ts` plugins:

```ts
pluginModuleFederation({
  name: 'crm_shell',
  remotes: {},
  shared: hostShared,
  shareStrategy: 'loaded-first',
  dts: false,
  manifest: { fileName: 'federation/shell-manifest.json' },
  experiments: {
    asyncStartup: true,
    provideExternalRuntime: true,
    optimization: { disableSnapshot: true, target: 'web' },
  },
});
```

- `asyncStartup` replaces a manual `import('./bootstrap')` boundary and prevents eager-consumption
  errors (MF-docs `experiments.asyncStartup`); `src/index.tsx` keeps its synchronous body.
- `provideExternalRuntime` (allowed for a pure consumer) lets the remote use the host's runtime:
  MF-docs measure `remoteEntry.js` at 18.0 KB gzip with `disableSnapshot` + `target: 'web'` and
  5.4 KB with `externalRuntime` added.
- No `getPublicPath` (evaluated with `new Function`, `sdk/dist/utils.js:82-83`); the host keeps
  `assetPrefix` `/`. The shell manifest feeds the FR-40 contract test.

**Remote options (AD-11)** — `rsbuild.remote-user.config.ts`, sharing the SWC decorator settings,
the `define` block and the raw budgets with the host through `scripts/rsbuild/shared-config.ts`:

```ts
pluginModuleFederation({
  name: 'user',
  filename: 'remoteEntry.js',
  shared: remoteShared,
  dts: false,
  exposes: { './routes': './src/modules/user/index.ts', './di': './src/modules/user/config/di.ts' },
  shareStrategy: 'loaded-first',
  manifest: { fileName: 'mf-manifest.json' },
  experiments: { externalRuntime: true, optimization: { disableSnapshot: true, target: 'web' } },
});
// output: { assetPrefix: 'auto', distPath: { root: 'dist-remote-user' } }; tools.htmlPlugin: false
// splitChunks.cacheGroups: authFormsVendors, authForms, authPageVendors (moved from the host)
```

`./di` imports `reflect-metadata` first (it is a separate build entry; the "imported once" rule in
CLAUDE.md gains this second sanctioned site, pinned by a test). `./routes` default-exports the
module's `RouteModuleRegistry` (`authRoutes`, `settingsRoutes` with `shell.userMenu` and
`shell.banner`).

**Remote version (RP-12).** The served directory is `<semver>-g<sha7>`:

- `<semver>` is the root `package.json` version while the remote is built here, and `user-module`'s
  own version after the split;
- `<sha7>` is the first seven characters of the source commit, read from a new `SOURCE_SHA`
  build arg.

The arg is needed because `.dockerignore:1` excludes `.git` and the Dockerfile declares no
commit arg today (`Dockerfile:3-6, 46`). Every published image therefore gets its own directory,
and `immutable` stays true for `remoteEntry.js`, which carries no content hash. The `g` prefix
keeps the prerelease identifier non-numeric, and the path rule below already admits prerelease
identifiers (critique C5).

The plain-semver rule is withdrawn. The release commit carries `[skip ci]`
(`.github/workflows/autorelease.yml:3-6`), so published images come from merge commits that still
carry the previous version, and a plain semver would put new bytes under an old immutable path.
No environment needs a `no-cache` exception for `/remotes/**` any more.

`src/modules/user/package.json` `version` and the MF manifest carry the same string. No committed
literal has to equal it. Inside PR #420, compose, e2e and the contract check read the pin from the
remote build on disk; after D13, from the chart values (RP-12, RP-32, "Where the pin comes from"
below). Story 3.17 AC4 is inverted: a retained version
answers 200, and only an unknown version answers 404 (RP-12, §13).

> Assumption: `scripts/build-remote-user.sh` reads `SOURCE_SHA` and fails when it is empty in an
> image build. Outside Docker it falls back to the checkout's own commit. Story 3.17 settles the
> exact fallback.

`scripts/build-remote-user.sh` (Story 3.5) is the single command that builds `dist-remote-user/`
and copies it to `dist/remotes/user/<version>/`. `make build-remote-user` runs it, and so do both
Dockerfile build stages after `bun x rsbuild build` (which covers `make build-out` and
`make start-prod`), the `check-auth-seed-gate` and `perf-budget` recipes, and the `bundle size`
workflow's PR build. `make build` builds the dev container, not a bundle, and is not edited.

**Q-D and AD-10.** No snapshot pre-seeding: `addGlobalSnapshot` is reachable only through the
runtime "helpers" utilities, not the runtime API that
`@module-federation/runtime/dist/index.d.ts:16` exports (`registerRemotes`, `loadRemote`,
`preloadRemote`, …). Instead the shell registers `{ name: 'user', entry: <dir>/remoteEntry.js }`:
an entry without `.json` is a pure remote entry (`runtime-core/dist/utils/tool.js:17-18`), so the
snapshot plugin never fetches a manifest (`plugins/snapshot/index.js:26`), which is what makes
`disableSnapshot` safe. `RemoteEntryUrl` (`*Url`, `src/lib/federation/remote-entry-url.ts`, next
to `remote-module-loader.ts`, shell-only like it) derives the entry from
the configured manifest path; the renderer fails a manifest whose `metaData.remoteEntry.name` is
not `remoteEntry.js`.

**Runtime config (FR-27–FR-30).** Schema: `remotes: z.strictObject({ user: ManifestPath
}).optional()`; `appConfigSource.remotePath('user')` validates with `split('/')` and one
per-segment pattern (a nested-quantifier regex trips `security/detect-unsafe-regex`): exactly
`['', 'remotes', 'user', <semver>, 'mf-manifest.json']`, semver core plus dot-separated non-empty
prerelease identifiers, so `..`, a query, a fragment or an origin cannot pass, and
`<semver>-g<sha7>` can.

The container-start render gains `APP_CONFIG_REMOTE_USER_ENTRY` with the same rule (a shared
fixture table keeps the three layers equal, as for URLs today). The live render is
`scripts/render-app-config.js`, run by `scripts/docker-entrypoint.sh:24`; #417's renderer carries
the step forward (CRM-AD-2, RP-15).

**The render needs Node built-ins only (MISSED-5).** The runtime image ships no `node_modules`:
`serve-base` copies only the entrypoint and three scripts (`Dockerfile:163`). So
`scripts/render-app-config.js` requires only `fs` and `path`; today it requires `fs` alone
(`scripts/render-app-config.js:26`). It carries its own per-segment version and path rule and
never reads `remote-path-cases.json` at start. Those rows can only list examples, and they live
in the installed package. They drive the render's unit and bats tests, which run on the host
where `node_modules` exists. A unit assertion fails when the render requires anything but a Node
built-in, with a must-fail row. No CI lane would otherwise boot the image with the named variable
set, and the chart sets it only after D13 (RP-32). So Story 3.6's override boot in
`scripts/ci/check-security-headers.sh` also sets `APP_CONFIG_REMOTE_USER_ENTRY` to the built
version, and the named-variable path runs in the real image. The render:

- reads the manifest from the served tree (`<dist>/remotes/user/<v>/mf-manifest.json`) and fails
  when it is absent;
- runs the shared-version check below;
- writes preload links before the `app-runtime-config` element:
  `<link rel="preload" as="script">` for `remoteEntry.js` and each
  `exposes[routes].assets.js.sync` file, with no `crossorigin` (MF injects a plain `<script>`,
  and the remote sets no `crossOriginLoading`).

Where the pin comes from (RP-12). No reader takes it from a committed literal:

- **The committed block.** `public/index.html` carries no `remotes` entry; the key is optional in
  the schema (Story 3.2 Files and AC 3). `runtime-config-contract.test.ts` fails when the
  committed `public/index.html`, a compose file or the e2e setup holds a `/remotes/user/<version>/`
  literal, with a must-fail fixture that commits one (Story 3.2 AC 4).
- **Jest.** Tests supply fixture pins (`0.3.0-gabc1234`, `1.2.3-rc.1`, Story 3.2 AC 1), never a
  release version.
- **Compose, e2e and the contract check, inside PR #420.** crm has no chart until #417 lands. The
  container-start render takes the pin from the remote build on disk: exactly one version
  directory under `dist/remotes/user/`, or the one named by `APP_CONFIG_REMOTE_USER_ENTRY`. One
  pure function in the render chooses it (MISSED-4):
  `selectRemoteUserPin({ versions, named, own })`. A named version wins and must be in
  `versions`. Otherwise `own`, the build-recorded version that `scripts/build-remote-user.sh`
  writes to `dist/federation/remote-user-version.json`, wins when given and must be in `versions`
  (RP-32). Otherwise it returns `null` for zero versions, the version for one, and throws for
  several (Story 3.2). From Story 3.6 the render's call site always passes `own` and fails the
  start when the file is missing; Story 3.7's dev plugin passes no `own`. Earlier version
  directories the image serves are never selected. It has no `requireRemote` flag. The
  caller decides what `null` means, and that depends on the story that is live (RP-12 as
  refined, readiness R7 M-1):
  - **Before Story 3.6** (Stories 3.2–3.5, W28–W31), the image does not carry the remote yet.
    The render's call site writes no `remotes` entry on `null` when `APP_CONFIG_REQUIRE` is
    unset, which the optional schema key allows, so `make start-prod` and every prod lane stay
    green. With `APP_CONFIG_REQUIRE=true` the start still fails (Story 3.2 AC 3).
  - **From Story 3.6** (W32), both Dockerfile build stages copy the remote into
    `dist/remotes/user/<version>/`, and the call site fails the start on `null`. Story 3.6 edits
    only that call site and its tests, in `scripts/render-app-config.js` and the entrypoint bats
    file; the function's signature does not change.

  `make check-remote-contract` applies the same rule to the `dist` it copies out of the `prod`
  container (§11). Its Story 3.4 half reads only the shell manifest and needs no pin; the halves
  that read the pin land from Story 3.6 on, when zero versions already fail.

- **Cluster, until D13 (RP-32).** The chart leaves the variable unset; the render selects the
  image's own build-recorded version, and retained directories are served, never selected.
- **Cluster, after D13 (RP-32).** The pin comes from the chart values: `remotes.user.current` sets
  `APP_CONFIG_REMOTE_USER_ENTRY`, and `APP_CONFIG_REQUIRE=true` fails a start without it (#417 §3,
  RP-11). The tree reaches disk through the init containers of §13, which run before the render.
- **Dev server (settled by Story 3.7, RP-12 as refined, readiness R7-3).** The rsbuild dev server
  runs no container-start render, so Story 3.7 owns the dev pin. `rsbuild.config.ts` writes
  `remotes.user` into the `app-runtime-config` block of the dev-served shell: from
  `APP_CONFIG_REMOTE_USER_ENTRY` when it is set, validated by the render's own per-segment rule
  (whose tests the `remote-path-cases.json` rows of Story 2.22 drive), and otherwise from the
  single version the Story 3.7 dev remote serves behind the `/remotes/user` proxy. Story 3.7's
  plugin calls `selectRemoteUserPin` and throws on `null` (MISSED-4). The rule is the same: zero
  versions, or several with none named, fail the dev-server start; they never fall through to the
  remote-down path. Story 3.7 adds the unit case in `dev-remote-proxy.test.ts` and must-fail
  cases for zero versions and for two versions with none named. This keeps `make start` and
  `make test-e2e ENV=dev`, including the `mobile-chrome-dev` sign-in and sign-up specs, on the
  loaded remote after Story 3.10. Story 3.7 shares W32 with Story 3.6, which does not edit
  `rsbuild.config.ts`, so no wave changes.

  > Assumption: how the dev server lists the versions the dev remote serves (the version the
  > remote's dev config stamps, read at dev-server start) is pinned in Story 3.7's Files. The rule
  > above does not depend on it.

`src/index.tsx` then calls `remoteModuleLoader.warm('routes')` at boot, so every
preload is consumed on every page and Chrome never logs an unused-preload warning. The warm-up
never rejects: `RemoteModuleLoader.warm` starts the load and catches the failure, so no unhandled
rejection reaches the e2e console gate's zero-tolerance `pageerror` channel, and discovery
reports the failure once (NFR-18, Story 3.11). The catch is in the loader class, which is
covered and mutated, not in the entry (readiness R4-9).

**Shared-version check at start (RP-13, FR-54, Story 3.18).** A values-only bump could pin a
remote whose `requiredVersion` the crm image does not satisfy. Under `strictVersion` that fails
only in the browser, after deploy (critique C7). So the container-start render checks it first:

- it reads `shared[]` from the pinned remote's `mf-manifest.json`, for every platform key and
  every singleton key;
- it reads the versions the shell provides from the shell build's own MF manifest, the
  `mf-manifest.json` the host build emits as `federation/shell-manifest.json` (§7, Story 3.4).
  Its `shared` entries hold the versions `config/federation-shared.mjs` writes from the installed
  manifests (Q-C, RP-8);
- it fails the start when a provided version does not satisfy a required range, or when a key
  is missing.

Story 3.18 implements it in the render that is live when it lands, `scripts/render-app-config.js`
today, and #417's renderer carries it forward. In the cluster it fails the pod start, so the
canary never goes ready. It has a must-fail fixture: a remote manifest whose `requiredVersion`
the shell manifest does not satisfy.

**The range check is in-file (MISSED-5).** The image ships no `semver` package, so Story 3.18
writes the comparison inside `scripts/render-app-config.js`, never `require('semver')`. It accepts
an exact version, a `^` range, a `~` range, and a `>=` lower bound optionally paired with a `<`
upper bound. Any other form fails the start closed rather than passing unchecked. Each accepted
form has passing and failing unit rows, and an unsupported form (`*`, `x`, `||`) has a must-fail
row. Q-C writes only caret or exact ranges today, so the wider set costs nothing and fails closed
if Q-C ever changes.

> Assumption (UNVERIFIED, RP-13): the runtime image carries no `node_modules` (`serve-base`
> copies only `node` and `serve`), so the provided versions cannot come from installed packages;
> they come from the shell build's own `mf-manifest.json` `shared` entries. That the rsbuild
> manifest carries a `version` on each of those entries was not checked in a build. Story 3.18
> proves it with a fixture taken from a built shell manifest (A65).
>
> **Fail-closed rule (readiness R7-8; the one wording Story 3.18 and A65 use).** The shell
> manifest's `shared` entries are the only source of the provided versions. A provided key with
> no `version`, or no entry at all, fails the start closed. There is no fallback source: the
> check never reads the emitted shell entry's share-scope initialisation data, or anything else,
> in its place. If AC 5 of Story 3.18 shows a missing version, the story stops and the version
> source is re-planned with the owner (RP-13); the check never passes unchecked in the meantime.
> In `@module-federation/manifest` 2.9.4 a provide module enters `shared` only when its
> identifier yields both a name and a version (`dist/ModuleHandler.js:275-283`, `:320-322`), and
> `dist/ManifestManager.js:112-124` copies each entry's `version` as is. So a missing version
> shows up as a missing key, which Story 3.18 AC 3 already fails closed. Read in the installed
> package source on 2026-12-08; still UNVERIFIED for an rspack build.

**Serving floors (AD-12, FR-20, FR-21, RP-14).** Story 3.6 states its floors without naming a
server:

1. A missing file under `/static/` or `/remotes/` answers 404, never the shell (FR-21 is not
   relaxed).
2. There is no directory listing.
3. The document headers and the CSP are on every response that serves the shell.
4. `immutable` comes only from exact file lists: each pinned version's files and the release
   assets. It is never set from a glob and never on an error; errors are `no-cache`.

`config/security-headers.json` stays the one source of truth for all four. The floors are
implemented on whichever server is live when Story 3.6 lands: `serve.json` before #417 S18.1, the
SWS TOML after it, with S18.1 carrying them forward (RP-14). At merge time the floors must be in
the SWS TOML: RP-31 merges PR #420 after #417 S18.6 and its soak, which follow S18.1. A
`serve.json` implementation exists only on the branch before that rebase (RP-14). The
`check-security-headers` probe asserts each floor on `/remotes/user/<v>/` and on `/static/`, with
fixture servers that break each one.

**`serve` only, before #417 S18.1.** These details apply while `serve` is the live server. #417
S18.1 retires `serve` and `serve.json` (T18.1.3, T18.1.4), and T18.2.6 deletes `404.html`
(critique C12, RP-15):

- `serve -s` prepends `{ source: '**', destination: '/index.html' }`
  (`serve/build/main.js:541-550`), which turns a missing remote file, and a missing `/static/**`
  file today, into a 200 HTML page (`Dockerfile:174`). Under `serve` the 404 floor therefore covers
  `/static/**` as well as `/remotes/**`; this tightens FR-21 and does not relax it (RP-14). The
  Dockerfile `CMD` drops `-s`, and the generated `serve.json` carries
  `rewrites: [{ source: '!/{static,remotes}/**', destination: '/index.html' }]`, so the serve-era
  rewrite leaves both trees unrewritten. serve-handler rewrites only when the file is missing
  (`serve-handler/src/index.js:618-620`) and matches `source` with minimatch (`:59`), which
  honours a leading `!` and expands the braces. Checked on 2026-12-08 by calling serve-handler
  6.1.7's `glob-slash`, `path-to-regexp` and minimatch 3.1.5 (the installed copies) the way
  `sourceMatches` does: `/static/js/a.js` and `/remotes/user/1/x.js` do not match, and
  `/settings`, `/sign-in`, `/static` and `/remotes` do. That was a node call, not a served
  request; bats cases pin a 404 for a missing file under each tree.
- **No directory listing (readiness R5-1).** A directory URL below `/remotes/` or `/static/` exists
  on disk and is no file, so the negated rewrite leaves it unrewritten. serve-handler lists a
  directory unless `directoryListing` says otherwise (`:256-275, 336`), and the listing answers 200
  `text/html` without `getHeaders` (`:644-672`), so it would carry no CSP, `X-Frame-Options`,
  `nosniff`, HSTS or CORP. The policy therefore carries `"directoryListing": false`, the generator
  and the runtime renderer write it into `serve.json`, and `loadPolicy()` refuses a policy without
  it. `/remotes` and `/static` do not match the negated tree globs and are still rewritten to the
  shell.
- **The 404 document (readiness R4-1).** serve-handler answers a miss with `dist/404.html`
  (`:492-511`), a byte copy of the shell, and computes the headers for the path `/404.html`. So the
  policy's document rule names both documents (`document.sources`: `/index.html` and
  `/404.html`), `cacheControl` gives `/404.html` `no-cache`, and `loadPolicy()` refuses a policy
  that lacks either path. The answer carries the same headers as the shell (NFR-13).

> Assumption (readiness R5-8, accepted warning, `serve` only): serve-handler sends a 404 as a bare
> JSON error, without `getHeaders`, when the request's `Accept` includes `application/json`
> (`serve-handler/src/index.js:476-486`, `:554-557`). No `serve.json` key reaches that branch. A
> navigation, a script request and a preload do not send that header, and the body is a fixed
> error object, not a document. SWS error pages are HTML, so this limit ends with #417 S18.1.

**SWS, after #417 S18.1** (from the k8s map's reading of SWS source; not re-read here):

- #417's TOML renderer (CRM-AD-3) renders the server config from `config/security-headers.json`.
- On v2.44.3, custom headers apply to every response, errors and the page-fallback included. A
  glob that sets `immutable` would therefore stamp a 404, which is why floor 4 uses exact lists.
- The built-in cache-control defaults are turned off or overridden, so floor 4 holds.
- `directory-listing` defaults to false (`src/settings/cli.rs:330-338`). The renderer still emits
  it, and `loadPolicy()` keeps a floor for it.
- An explicit `page404` is set; no `404.html` ships (#417 T18.2.6).

**FR-21 on SWS (RP-14).** On 2.44.x, page-fallback answers a missing `.js` with 200 HTML
(`src/fallback_page.rs:48-56`), which fails FR-21. v3.0.0-beta.5 keeps the 404 for non-document
requests (`:48-80`), but it is a pre-release. The choice is #417's S18.1 decision, taken before
S18.1 is implemented (RP-36), from three options:

- the v3 missing-asset rule on a pre-release, with an org waiver of the 14-day pin rule;
- a second server, or a location, without fallback for `/static/` and `/remotes/`;
- a fallback scoped by prefix, if the pinned release supports one.

Issue #419 adds a must-pass probe (Story 3.6 AC 2): a miss under `/remotes/` answers 404, its
body is never the shell document, and it never carries `immutable`. If none lands, #419
escalates. FR-21 is never relaxed.

**Dev.** `docker-compose.yml` gains a `dev-remote-user` service on the same bind mount running the
remote config's dev server on a port declared in `.env.example` beside `DEV_PORT`; the host dev
server proxies `/remotes/user/<v>` to it. Same
origin, same dev CSP.

> Assumption: remote HMR through the proxy needs `dev.client` pointed at the proxied path; if it
> does not connect, the remote dev server still rebuilds and a reload picks the change up.

**Telemetry (NFR-18).** `RemoteModuleLoader.load` tags observability with `remote.user.version`.

> Assumption: the remote's source maps are symbolicated by Sentry debug IDs, not by release name,
> because an event carries the shell's release; `user-module`'s release job uploads them.

## 8. Localization (AD-13, AD-14, Q-G)

**Q-G.** `src/modules/user/index.ts` (the `./routes` expose) calls
`lazyCatalogLoader.register(i18next, { en, uk })` with the auth catalog at module evaluation,
before its default export is returned. `RemoteRouteLoader` patches routes only after that module
resolves, so the 113 keys (and every `meta.titleKey`) exist before any user route renders; the
user-menu and banner slots load through the same module. Lazy catalogs (237 keys) keep registering
in their own chunks. The remote uses the shared `i18next` default instance, which the shell's
`src/i18n.js` initialises with the formatters; `@/i18n` imports in the module become `i18next`.

**Gate split (AD-14).** `config/i18n-catalog-policy.json` gains `remoteCatalogSets: { user: {
root: 'modules/user', eager: ['modules/user/features/auth/i18n'], registeredBy:
'modules/user/index.ts' } }`. `scripts/localization-generator.js` merges only the shell set
(every crm catalog outside `modules/user`, the notifications module's included, plus the platform
catalogs `error-boundary` and `route-fallback`) into `src/i18n/localization.json` (143 → 30 keys
plus platform keys). During staging the platform catalogs sit under `src/platform/ui/*/i18n/`,
where Story 2.22 brings the `ui` catalogs forward (RP-6), and from Story 2.23 under
`src/platform/components/*/i18n/` (RP-37); the catalog keys do not change. The work then splits
across two stories (readiness R7 M-3):

- **Story 8.5 (W27), the platform catalog switch.** Today the generator and the parity gate find
  catalogs only by walking `src/` (`scripts/localization-generator.js:11` `modulesPath = 'src'`;
  `scripts/ci/check-i18n-parity.mjs:493` scan root `src`). Story 8.5 deletes `src/platform/**`,
  catalogs included, so in the same story `scripts/localization-generator.js`,
  `scripts/ci/check-i18n-parity.mjs` (and `i18n-key-scan.mjs` where it lists catalog roots),
  `config/i18n-catalog-policy.json` and `tests/unit/scripts/localization-generator.test.js` read
  the platform catalogs through the installed `exports` map: the published targets of the three
  catalog keys, which after Story 2.23 sit under `dist/components/<catalog>/i18n/` of
  `node_modules/@vilnacrm/platform-module/` for `error-boundary`, `route-fallback` and `ui-footer`
  (§3, R8-2, G15, RP-37). No reader names a `dist/` folder path.
  `make i18n-generate` leaves `src/i18n/localization.json` byte-unchanged after the deletion,
  and a must-fail row fails when an installed platform catalog is missing. Without this,
  `make lint-i18n` would fail its freshness check from W27 to W35, or a regeneration would drop
  the keys the platform `ErrorFallback`, `RouteFallback` and `UIFooter` render.
- **Story 3.13 (W36), the remote split.** It keeps only the remote set: `remoteCatalogSets.user`,
  the shell-set-only merge (143 → 30 user keys removed, platform keys kept) and the per-set
  checks below. W27 holds Story 8.5 alone, and `localization-generator.test.js` is next edited in
  W36, so no wave changes.

`make lint-i18n` keeps checks 1–4 per set: a `t()` under `src/modules/user/**` must resolve in
the remote set or the platform catalog, a shell `t()` in the shell set; duplicate keys are checked
across **all** sets, since `addResourceBundle(…, true)` would overwrite silently; a set with no
catalogs or no keys fails. Must-fail fixtures: one per set plus one cross-set duplicate.

## 9. Performance (D10, NFR-9–NFR-11)

**Request chain.** H = `index.html`; E = shell entry chunks; S = the shared-module chunks the
shell's start-up awaits; R = `remoteEntry.js`; X = the `./routes` expose chunk; P = page
chunk(s); F = form sections. "Hinted" is the build served after the Story 3.11 render step.

- `/sign-in`, `/sign-up`:
  - today: H → E → P → F;
  - after, hinted: H → (E ∥ S ∥ R ∥ X) → P → F;
  - after, no hints: H → E → S → R → X → P → F.
- recovery, reset, e-mail × 3:
  - today: H → E → P;
  - after, hinted: H → (E ∥ S ∥ R ∥ X) → P;
  - after, no hints: H → E → S → R → X → P.
- `/` (seeded):
  - today: H → E → P, menu;
  - after, hinted: H → (E ∥ S ∥ R ∥ X) → P, menu from X;
  - after, no hints: H → E → S → P; R → X for menu.
- `/forbidden`, `/server-error`:
  - today: H → E → P;
  - after, hinted: H → (E ∥ S ∥ R ∥ X) → P; R, X unused;
  - after, no hints: H → E → S → P.
- `/definitely-not-a-route`:
  - today: H → E → P;
  - after, hinted: H → (E ∥ S ∥ R ∥ X) → discover → P;
  - after, no hints: H → E → S → R → X → discover → P.

**The S hop (readiness R3-1, R3-11).** `shareStrategy: 'loaded-first'` with `asyncStartup` makes
the entry's start-up await every shared module the entry consumes before the entry module runs,
and a non-eager shared module is its own async chunk: `ProvideSharedModule.js:81-83` and
`ConsumeSharedModule.js:88-90` put it behind an `AsyncDependenciesBlock`. The federated shell
therefore has one hop today's build lacks, E → S, on **every** URL, shell routes included. An
earlier draft said the serial depth matches today on every URL; that held for R and X only. It
holds for S as well once Story 3.11 renders one preload link per S file, read from
`federation/initial-load-set.json`: the parser then fetches S beside E. Between Story 3.4 and
Story 3.11 the hop is serial (series L), and it stays serial wherever no render step runs: the
frozen AWS sandbox, built with `make build-out` (research §7), until crm-infrastructure is retired
(E11, RP-16). On Kubernetes every pod runs the render, `pr-<n>` previews included (org ADR-28,
§13). ADR-007 as written added three hops (research §7.4).

**Bytes.** The two initial-entrypoint budgets are held on the **initial load set**, E + S, not on
E alone. After federation react, react-dom, the router, the MUI deep modules, emotion, i18next and
the platform entries the shell imports sit in S, under `dist/static/js/async/`, where neither the
Rspack hint nor today's `bundle-size-report.mjs` counts them (`bundle-size-report.mjs:14-16,
88-90`). Counting E alone would leave both budgets passing while they measure only the shell's own
code and the MF runtime: a gate weakened in effect with no value edited. So Story 3.4 derives the
set from the build's stats into `federation/initial-load-set.json` (entry chunks plus every
shared-module or build-time-remote chunk that start-up awaits; a key the host only provides is not
in it), fails every production build whose raw sum exceeds `raw.maxInitialEntrypointBytes` in an
rsbuild `onAfterBuild` hook beside the unchanged Rspack hint, and makes the report enforce
`gzip.maxInitialEntrypointBytes` on the same sum. Each has a must-fail fixture.

Estimate for E + S: today's measured entry (388 / 125 KB) + MF runtime (≈ 56 KB raw / 18 KB gzip
after `disableSnapshot` + `target: 'web'`, MF-docs table; research's unoptimised upper bound
108 / 30.7 KB) − the auth catalog (15.7 KB raw / 5.1 KB gzip JSON, measured with `zlib` on
`auth/i18n/{en,uk}.json`) ≈ 428 / 138 KB of the 470 / 165 KB budgets.

> Assumption: ≈ 428 / 138 KB is a floor, not a mid-point. A provided module keeps all its exports
> (AD-9, §7), so `react-router`, `i18next`, `react-i18next` and the other
> whole-package keys lose the export-level tree shaking they have in today's entry, and every S
> chunk adds its own wrapper. The headroom is 42 KB raw / 27 KB gzip and nothing was built to
> size those two terms. Story 3.4 AC 6 decides on the first host build; it is the fallback-C
> trigger and no budget is edited to make room.
>
> Assumption: that non-eager shared modules become separate async chunks was read in
> `@module-federation/enhanced` 2.9.4 and in rsbuild's output layout (`distPath.jsAsync`), not
> seen in a build; rspack's native plugins are taken to mirror the reference. If the libraries
> stay in E, the summed check measures what the hint measures and is kept: it is right either way.

Per URL Lighthouse script transfer: + R (≈ 5.4 KB gzip) + X (route data and
catalog, estimated < 10 KB); `/sign-in` ≈ 196 + 13 + 15 ≈ 224 KB of 265 KB. Remote chunks are
assets under the same 400 KB raw / 130 KB gzip per-asset budgets, enforced by the remote config's
hints and by `bundle-size-report.mjs` over `dist-remote-user/`. All figures except the catalog are
estimates; the measurement below decides.

**Per user route (readiness R4-6).** The estimate above subtracts the auth catalog and the user
route contracts from the entry, yet those bytes still block the first paint of every user URL.
Story 4.1 therefore holds, per user route, the initial load set plus `remoteEntry.js` plus that
route's chunks to both entry budgets, raw and gzip: in the report, and at the end of
`scripts/build-remote-user.sh` for the raw sum, so every build that produces both dists fails on
it. No budget value changes, and each sum has a must-fail fixture.

**The set is asserted, not trusted (readiness R4-3).** A derivation that returned an empty or
one-level set would pass every summed check. `scripts/initial-load-set.js` therefore fails
closed: the set is non-empty, and it holds the provider chunk, as a whole chunk group, of every
shared key the start-up consumes, followed transitively. A spec on the built shell
(`tests/e2e/federation/initial-load-set.spec.ts`) proves it in a browser from both sides: with
every `static/js` request outside the set aborted React still mounts, and with one awaited file
aborted it does not.

**Mitigations**, all in this design: synchronous router (AD-5); `loaded-first`; preload hints plus
boot warm-up; external runtime; `disableSnapshot` + `target: 'web'`; no barrel sharing; no Apollo
sharing; auth cache groups recreated in the remote build (FR-19).

**Measurement and decision rule (FR-48).** Phase 2, before the `user-module` bootstrap: the
`bundle size` workflow reports the initial load set and per-asset raw and gzip for both dists;
Lighthouse CI runs desktop and mobile, median of 3, on all 11 URLs of `lighthouse/constants.js`
against `main` on the same runner (compared by benchmark index). Fallback C applies when, after the
mitigations above, any CI assertion fails: a category floor (mobile 0.84 …), a `resource-summary`
budget, an Rspack hint, the raw initial-load-set check or a gzip budget (the last three already in
Story 3.4). Never a budget or floor edit. The PR body and ADR-007 record the numbers either way.

**Fallback C (ADR-007 option C)** is defined once, here, and used by that name in Story 4.3, PRD
FR-48 and ADR-007: the shell imports the user module's route registry (`./routes`) and DI
registrar (`./di`) at build time instead of through federation — from source in this PR, and from
the `user-module` package after the split. It keeps §3–§5 and §8 and replaces §6–§7; the platform,
the session split, the boundary rules and the catalog split stand unchanged.

## 10. Gates and tooling (FR-34, FR-35, NFR-19)

Every rewrite keeps or adds a must-fail fixture; none is loosened and the gate ratchet runs
unlabelled.

- **`auth-runtime-deps.test.ts`**: the MF-off pin becomes `federation-shape.test.ts`: host has no
  `exposes`, `remotes: {}`, `shareStrategy: 'loaded-first'`, `asyncStartup`,
  `provideExternalRuntime`, `dts: false`, no `getPublicPath`; remote exposes exactly `./routes`
  and `./di`; both read `config/federation-shared.mjs`; every entry strict; no `@apollo/client`,
  no bare `@mui/material`.
- **Dependencies (FR-17, run summary M2).** `@module-federation/runtime` (2.9.4, already in
  `bun.lock`) is added to `dependencies`, and `src` imports the runtime API only from it; the
  rspack plugin aliases `@module-federation/runtime$` to its bundled runtime
  (`@module-federation/rspack/dist/ModuleFederationPlugin.js`), so it is the same instance. Its
  closure (`runtime-core`, `sdk`, `error-codes`) enters the licence, Trivy and SBOM scope.
  `@module-federation/enhanced` and `@module-federation/rsbuild-plugin` stay devDependencies:
  `enhanced` would pull the DTS plugin (`ws`, `undici`, `adm-zip`), the CLI and the manifest
  plugin into the production closure. `federation-shape.test.ts` pins the single import site.
  The ADR drift gate is met by §14.
- **The platform dependency (Story 8.5, RP-7).** `@vilnacrm/platform-module` joins `dependencies`
  as one release-URL entry, verified by `lint-platform-module`, `lint-lockfile`, `lint-licenses` and
  Trivy like the toolkit. No platform build tool becomes a new crm devDependency (§3, RP-7). M2
  holds as narrowed in RP-7: `@module-federation/runtime` is the only new Module Federation
  production dependency, and `@vilnacrm/platform-module` by URL is the one other addition to
  `dependencies`.

- **dependency-cruiser** (each with a fixture in `scripts/ci/depcruise-rule-fixtures.mjs`):
  `platform-is-leaf` (`^src/platform/` → nothing else under `src/`);
  `user-module-platform-toolkit-only` (FR-6: `^src/modules/user/` reaches no repository file
  outside itself, `src/platform/` and `src/api/generated/`, `src/` or not; packages, Node core
  modules and `.storybook/` stay allowed, M6); `user-module-storybook-from-stories-only` (FR-6:
  only a module `*.stories.tsx` may import `.storybook/`; added by the #420 review, 2026-12-10);
  `shell-no-user-module` (FR-7: no `src/**` file outside the module reaches it, no exemption);
  `platform-declared-entries-only` (NFR-17, §3: from `^src/` outside the platform into
  `^src/platform/`, `pathNot` the `exports` target files read from `src/platform/package.json`, so
  an undeclared deep import fails in both builds).
  The two `platform-*` rules guard the staging folder. Story 8.5 re-homes `platform-is-leaf` into
  `platform-module` and keeps the entries boundary in crm through the `exports` map (§3); the
  `src/platform/` path in `user-module-platform-toolkit-only` becomes the installed package.
  **Notifications (RP-3).** `notifications-feature-self-contained`
  (`.dependency-cruiser.js:604-612`) is deleted, not renamed: once notifications is its own
  module, it is a strict subset of `no-cross-module-imports` (`:250-261`). The same change
  updates the rule count that `tests/unit/tooling/depcruise-rules.test.ts` pins through its
  CLAUDE.md rule-count assertion (52 → 51), its fixture and the CLAUDE.md count. A must-fail
  probe proves `no-cross-module-imports` catches a notifications → user edge and the reverse
  edge. Deleting a strict subset weakens nothing;
  `no-paint-path-import-di-bridge` (reachable) and `no-eager-shell-import-di-bridge` (direct
  edge) both retarget the bridge file `src/platform/di/use-service.ts` (from Story 2.23
  `src/platform/hooks/use-service.ts`, RP-37) and keep their `from`; each
  has a must-fail fixture that reaches the bridge and a silent one that reaches the holder
  `container-provider.ts` (readiness R4-5, Story 2.9). After Story 8.5 the bridge is a file of the
  installed package; crm keeps the edge into it, and `platform-module` carries the intra-package
  reach rule from the gate pack (RP-10);
  `no-di-config-import-outside-composition-root` loses its dead `use-service` exemption (the
  bridge no longer imports the aggregator) and names `src/config/shell-registrar-source.ts`, the
  class that now holds that import, in its place, so the list keeps its length;
  `no-routes-import-feature-internals` loses its `protected-route/` exemption (line 573).
- **Platform shape (Story 2.23, RP-37).** The platform gets the same rules as a module, not a
  lookalike set:
  - **Parameterised rules.** `.dependency-cruiser.js` builds one capture constant from
    `MODULE_SHAPE` plus the platform root, `MODULE_ROOT = '(src/modules/[^/]+|src/platform)'`,
    and rewrites in place, with `^${MODULE_ROOT}/…` in `from` and `^$1/…` in `to`:
    `module-allowed-folders`, `feature-allowed-folders`, `no-lib-to-features`,
    `no-cross-feature-imports`, `no-feature-internal-imports`, `feature-hooks-file-convention`,
    `no-components-to-repositories`, `no-components-to-store`, `no-store-to-feature-ui`,
    `tests-module-allowed-folders` and `tests-feature-allowed-folders`. Their count does not
    change. `no-cross-module-imports`, `no-module-internal-imports`,
    `no-composition-root-cross-module-imports` and `no-components-import-modules` stay scoped to
    `src/modules`, so the platform remains a leaf sink that needs no carve-out; its outside
    boundary stays `platform-is-leaf`, `platform-declared-entries-only` and the key rule.
  - **One platform-only rule.** `platform-shared-layers-no-feature-import`: from
    `^<root>/(config|lib|utils|hooks|components|types|store|transformers)/` to
    `^<root>/features/`. Platform features are reached only through `exports` keys, so shared
    platform layers never import them; it passes on today's graph. The count goes from 54 after
    Story 2.21 to 55; `depcruise-rules.test.ts` and CLAUDE.md pin it. Note (2026-12-10): the
    #420 review added `user-module-storybook-from-stories-only`, so the live count is 56.
  - **Fixtures.** Each parameterised rule gains a must-fail row rooted at the platform root and a
    corrected row, as Story 2.21 AC 7 parameterises its own; the new rule gets a must-fail and a
    corrected fixture, and its co-firing with `no-lib-to-features` and
    `no-feature-internal-imports` goes into both `alsoFires` and `DOCUMENTED_SUBSET_OVERLAPS`.
  - **Path constants**, rewritten in the commit that moves each area so nothing is vacuous
    between commits: `DI_COMPOSITION_ROOTS` → `^src/platform/(?:config|lib|utils)/[^/]+/di[.]ts$`;
    `PLATFORM_SERVICES` → the `lib` service areas plus `utils/error-parsing`, and the matching
    `types/<area>` folder of each, because main's `^src/services/` also covered
    `src/services/types/`, so a feature UI layer stays barred from a service area's types as well
    (the `no-feature-ui-to-services/platform-types` variant pins it); the `from` list of
    `no-shared-ui-to-http-client` → `lib/{reliability,locale-catalog,routing,theme,di}`,
    `utils/live-region`, `hooks`, `components` and `features`; the `use-service` rules →
    `^src/platform/hooks/use-service[.]ts$`; the `ui` and `ui/theme` exemptions → `components/`
    and `lib/theme/`.
  - **`config/di-collaborator-policy.js`.** Its platform strings are rewritten.
    `LOGIC_SOURCE_GLOBS` covers the `lib` service areas, `utils/error-parsing` and
    `src/platform/features/*/{stores,utils,transformers}/**`, the user module's feature scope, so
    `session`, `notification-outlet` and `connectivity` are gated for the first time. A
    container-free paint-path singleton such as `session-store.ts` gets an
    `EXEMPT_RENDER_PATH_FILES` entry with its reason; any other finding is fixed by injection.
    `di-collaborator-gate.test.ts` stays green.
  - **ESLint.** The platform paths in `eslint.config.mjs` (the env block, the raw-Intl lift for
    `lib/locale-formatter`, the type-only blocks, the toolkit seams, the internal regex) and in
    `scripts/ci/eslint-gate-fixtures.mjs` are rewritten. A resolved-config diff through
    `scripts/ci/print-eslint-policy-config.mjs`, before and after, for one file of every moved
    kind (a `lib` file, a `config` file, a hook, a component, a feature store, util and
    transformer, a type file, a story) proves no file lost a selector; it is attached to the
    pull request.
  - **Generators.** `make new-platform-area area=<a> layer=lib|utils|config` emits
    `<layer>/<a>/index.ts`, an optional `di.ts` and `tokens.ts` (a `ModuleRegistrar`),
    `types/<a>/index.ts` and the test mirror; `make new-platform-feature feature=<f>` emits only
    feature-allowed folders. Both print, and never rewrite, the `exports` key line, the
    `tsconfig.paths.json` line and the shell aggregator line. `make verify-scaffold` generates a
    throwaway area and feature, applies the printed lines to a temporary copy, runs `lint-deps`,
    `lint-tsc`, `lint-eslint`, `lint-dup`, `lint-metrics` and `platform-specifier.test.ts`, deletes
    them and byte-checks that `package.json` and `tsconfig.paths.json` are restored.
  - **`platform-specifier.test.ts` rows.** A key-form row (every key is `./<area>` or
    `./<area>/<member>` and no key starts with `./types/`; must-fail fixture keys `./types/x` and
    `./error/x`), a target-shape row (every target's first segment is in `module.allowedFolders`,
    and every `features/<f>/` target's next segment is in `feature.allowedFolders`; must-fail
    fixture `misc/x.ts`) and a README-table row (the key → target table in
    `src/platform/README.md` equals the `exports` map), each with must-fail fixtures.
  - **Unchanged.** Coverage `collectCoverageFrom`, `scripts/ci/mutation-scope.mjs`,
    `tsconfig.stryker.json`, `.jscpd.json`, `lint-metrics` and `lint-i18n` already cover
    `src/**`. No threshold moves, so the gate ratchet stays silent.
  - **Lifecycle.** Story 2.24 packs `module-shape.json` without the platform block, which each
    repository owns; its checker fails `platform-module` without the block and `user-module` with
    one (§12). The parameterised rules and the platform generators are not packed: they reach
    `platform-module` through the Story 8.1 keep-list and the Story 8.3 overlay, where the same
    rules run with the root `src`. `user-module` runs its own module rules (Story 6.2) and gets no
    platform rule or generator, because it has no platform tree. Story 8.5 deletes the platform
    block, the platform-only rule and its fixtures, and the platform generators from crm.
- **The generated contract (M6).** dependency-cruiser's `options.exclude.path:
'^src/api/generated/'` drops every edge whose target is the generated contract, so FR-6 admitting
  it is checked by a fixture that stays silent, and FR-7's ban on shell files is ESLint's: a
  `no-restricted-imports` entry for `@/api/generated`, `@/api/generated/*` and relative paths into
  `src/api/generated` in every `src/**` block outside the module, with a shell must-fail case in
  `eslint-policy.test.ts` (Stories 2.21, 3.12). Three blocks straddle the user module and are
  split by Story 3.12 into a `src/modules/user/**` half without the entry and a half with it: the
  all-`src` block (`eslint.config.mjs:1346`) and the two `src/modules/*` blocks (:1374, :1392).
  Story 3.12 AC 4 adds probes under `src/modules/notifications/` (a `lib` and a `hooks` file) and
  `src/routes/`, so a split that drops the entry from either fails (readiness R10-4).
  - **How each block splits (R11-3, RP-29).** Flat config replaces `no-restricted-imports` per
    file, so a user half whose `files` were `src/modules/user/**` would match every user file,
    and the last one, the `config/di.ts` block (:1392, `featureBarrelImportPattern` only), would
    strip `authPublicApiImportPattern` and `moduleFeatureBarrelImportPattern` (:1376-1377) from
    user `lib`, `hooks`, `store`, `types`, `utils` and `config` files. So each user half keeps its
    original glob with the module wildcard replaced by `user`:
    `src/modules/user/**/*.{ts,tsx,js,jsx}`,
    `src/modules/user/{store,types,lib,hooks,utils,config}/**/*.{ts,tsx}` and
    `src/modules/user/config/di.ts`. Each non-user half keeps its original glob and adds
    `ignores: ['src/modules/user/**']`. Story 3.12 AC 4 adds resolved-config probes: in a user
    `lib/` file `@auth/a/b` and `@/modules/x/features/y/z` still fail, and a user `config/di.ts`
    resolves today's pattern set.
- **ESLint**: `no-restricted-imports` for bare `@mui/material` and for `@/api/generated*`
  outside the module (M6); `import/internal-regex` gains `vilnacrm/platform-module/` (Story 2.4, §3
  "Import classification", RP-22); `componentDiGateIgnores` keeps the auth path; messages naming
  `@/modules/user` updated; `eslint-gate-fixtures`, `sonarjs-gate-fixtures` and
  `probe-di-component-gates` probe paths moved where their folders moved. No ESLint rule bans a
  platform specifier, and no `src/platform/**` block is added (RP-21, readiness R9-1). Two R-2
  re-points add a glob rather than replace one (readiness R10-5): the env block
  (`eslint.config.mjs:1148`) keeps `src/config/env/**`, because `preloaded-auth-token.ts` and the
  sandbox provider stay there and read `process.env`, and adds `src/platform/env/**` (Story 2.5);
  Story 2.10 re-points the `uiToolkitSeams` entries for `ui-breakpoints`, `ui-container` and
  `ui-typography` (:530-532) to their `src/platform/ui/` paths and names the list in its Files.
  Story 2.23 moves both to `src/platform/config/env/**` and `src/platform/components/` (RP-37).
- **Platform import specifiers (RP-21)**: `tests/unit/tooling/platform-import-specifiers.test.ts`
  with its checker class `PlatformImportSpecifierValidator` in
  `scripts/ci/platform-import-specifiers.mjs` (§3 "Source-import gate"). Story 2.4 adds the inside
  rule (no `@/` under `src/platform/`), and Story 2.10 widens it to every `tsconfig.paths.json`
  alias but `@vilnacrm/platform-module/<key>` and to relative escapes outside `src/` (RP-28); Story
  2.21 adds the outside rule (no `@/platform`, `@/platform/…`, bare `@vilnacrm/platform-module` or
  relative path into `src/platform/` from outside it) and the key rule (every
  `@vilnacrm/platform-module/<k>` outside `src/platform/` is an `exports` key); Story 8.5 points the
  key rule at the installed manifest. It reads nine specifier forms, type-only ones and plain
  `require('x')` included, with a must-fail row per rule, form and banned alias, silent corrected
  rows, a vacuity guard, and the real tree.
- **`config/di-collaborator-policy.js`**: scope adds `src/platform/{services,utils,…}/**` mirrors
  of today's globs; render-path entries re-pointed; the `@auth` barrel stays the module's public
  barrel; the platform entries join the public-barrel carve-out list.
- **`config/class-naming-policy.js`**: no new suffix (§16 lists the new classes).
- **Seed gate (FR-13, NFR-14)**: Story 3.8 edits the `check-auth-seed-gate` recipe: the production
  image carries `dist/remotes/user/<v>/` through the Dockerfile stages, and the two host builds
  (production and opted-in) run `scripts/build-remote-user.sh` after `$(RSBUILD_BUILD)`. The scan
  covers `dist/remotes/user/*/` in both builds, fails when it scanned no remote file in either, and
  keeps the opted-in shell control. The MF runtime is bundled into the shell eager entry and the
  remote uses `externalRuntime`, so the runtime is scanned through the shell `dist/`.
- **Security headers**: the gate probes `/remotes/user/<v>/remoteEntry.js` (immutable, CORP,
  nosniff), a missing file under `/remotes/` and under `/static/` (404, `no-cache`, never the shell)
  and a directory URL (no listing), per the §7 floors (RP-14). Under `serve` the 404 is the
  `404.html` copy of the shell, so the probe also asserts the full document header set and the exact
  CSP (readiness R4-1). Under SWS it is the built-in error page, which carries no app code (RP-14).
- **Path filters (readiness R4-4)**: `bundle size` is the one path-filtered workflow that builds
  the bundle. Its filter gains `config/federation-shared.mjs`, `scripts/rsbuild/**`,
  `scripts/initial-load-set.js` and `scripts/security-headers.js` (Story 3.4), then
  `rsbuild.remote-user.config.ts` and `scripts/build-remote-user.sh` (Story 4.1).
  `tests/unit/tooling/build-input-path-filters.test.ts` fails when a file either rsbuild config
  imports, transitively, outside `src/` and `node_modules` is missing from such a filter.
  `dockerfile performance` keeps its image-keyed filter (epics A45).
- **The entry file (readiness R4-9)**: `src/index.tsx` stays excluded from coverage, so
  `tests/unit/tooling/entry-wiring.test.ts` pins its count of functions, `catch` clauses and
  branches to today's; the plan adds calls to it and no logic.
- **Initial-entrypoint budgets (NFR-10, readiness R3-1)**: `scripts/initial-load-set.js`, the
  `onAfterBuild` hook `scripts/rsbuild/initial-load-budget-plugin.ts` and the summed check in
  `bundle-size-report.mjs` (§9, Story 3.4), each with a must-fail fixture whose sizes are computed
  from the budget file. The Rspack `performance` block and `config/performance-budget.json` are
  untouched, so the gate ratchet sees no change and both budgets measure more, never less. The
  derivation fails closed and a spec proves the set on the built shell (§9, readiness R4-3); Story
  4.1 adds the raw and gzip sums per user route (readiness R4-6).
- **Coverage, mutation, metrics, jscpd** cover `src/platform` during staging and the moved module
  with no config change; `collectCoverageFrom` exclusions do not grow, and no moved file goes from
  counted to excluded (`src/styles/colors.ts` leaves the `**/styles/**` exclusion and becomes
  counted; Story 2.10 pins it). After Story 8.5 the platform files leave `src/` with their tests and
  are covered and mutated in `platform-module` at the same thresholds (RP-10, FR-53). crm's
  `jest.config.ts` thresholds, `collectCoverageFrom` and `scripts/ci/mutation-scope.mjs:8`
  (`MUTATION_ROOT = 'src'`) are not edited. A crm shell file that reached 100% only through a moved
  platform test gets its own crm test before Story 8.5 lands. The mutation cache is keyed by path,
  so the first run after each move is cold; if a shard nears its kill switch,
  `MUTATION_SHARD_TOTAL` rises, never `timeout-minutes` or `break` (RP-10).
- **Source-text tooling tests (RP-10).** Every crm tooling test that reads a platform-bound path as
  text gains a non-vacuity assertion (the file exists and is non-empty) and a counterpart in
  `platform-module` in the same change. The seed-gate source contract
  (`preloaded-auth-seed-gate.test.ts`, invariant 2) extends its scan to the installed package;
  `make check-auth-seed-gate` over the emitted bundle stays the authority (RP-8).
- **Tooling tests** (research §5): `performance-serving` follows the remote's named chunks and the
  root `hydrateFallbackElement`; `user-module-composition-root` drops tokens that moved to the
  platform; `state-architecture-contract` points at `SessionStore`; `runtime-config-contract`
  covers `remotes.user`; `route-registry-boundary`, `paint-path-graph`, `modules-layer-import`,
  `notification-graphql-only`, `storybook-*` re-pointed; `ci-job-hygiene` covers new jobs.
- **Route coverage (FR-24)**: `make check-e2e-route-coverage` reads shell `route-paths.ts` and the
  remote's `src/modules/user/lib/route-paths.ts`; a key in both sets fails (fixture).
- **Make targets**: `build-remote-user`, `check-remote-contract`, `publish-test-harness-image`,
  `new-platform-area` and `new-platform-feature` (Story 2.23), `pack-gate-policies` (Story
  2.24), `lint-platform-module` and `update-platform-module` (Story 8.5) —
  each with a `tests/bats/make-target-coverage.tsv` row. The platform build, API-report and
  version targets live in `platform-module`, not in crm (RP-7). The edited recipes
  `check-auth-seed-gate` (Story 3.8) and `perf-budget` (Story 4.1) update their existing rows and
  their `tests/bats/makefile_targets.bats` evidence.

## 11. Testing lanes (D12, FR-37–FR-40)

- **Unit and integration.** Platform tests mirror the source under
  `tests/{unit,integration}/platform/` during staging and leave with it for `platform-module` in
  Story 8.5. Module tests stay under `tests/**/modules/user/` (they leave with the module).
  Notifications tests sit under `tests/**/modules/notifications/`, and its `di` and `tokens` tests
  under `tests/unit/config/`, because `config` is not an allowed test module folder (RP-1). Jest
  runs without MF; the per-key staging alias resolves the platform from source, and after Story 8.5
  Jest resolves the installed files through the published `exports` map, or through a mapper
  generated from it (§3, readiness R7 M-2). The router unit test drives
  `createMemoryRouter` with a fake `RemoteModuleLoader`: known shell path never calls it, user path
  patches, `*` path ends at 404, rejection renders `RouteError`, aborted signal does not patch.
- **Composed lane.** `make test-e2e`, `test-visual`, `test-a11y-e2e`, Lighthouse and memlab already
  run against the `test-harness` image; it now serves `/remotes/user/<v>/` built from the same
  commit (a `user-module` release later, digest-verified). The pin is read from the manifest on
  disk, never from a committed literal (RP-12).
- **Remote-down spec.** `tests/e2e/federation/remote-unavailable.spec.ts`, three desktop engines,
  seeded session, `page.route('**/remotes/user/**')` fulfilled with abort, 404 and 500 in turn:
  `/` renders header and navigation; `/settings` and `/sign-in` show the route error with focus on
  its `<h1>`; `/forbidden` is unaffected. The deliberate `console.error`s are allowlisted per test
  through `allowedConsoleErrors`, never globally.
- **Initial-load-set spec.** `tests/e2e/federation/initial-load-set.spec.ts` (Story 3.4) is the
  control of §9. Its second case expects an uncaught start-up error, which the shared console
  guard has no option for, so the spec records `pageerror` and console errors itself and asserts
  both lists in full; it sets no `allowedConsoleErrors` and the guard is not edited.
- **One-retry spec.** `tests/e2e/federation/remote-retry.spec.ts` (Story 3.14) fails the
  `remoteEntry.js` requests until the first script load has failed, lets the next one through, and
  asserts the user route renders with no document reload. It proves the single retry of AD-6
  against the real runtime, not a mock.
- **Contract, shell side.** `make check-remote-contract` (a step of `e2e testing`, before the
  Playwright step; recipe in §7) lands in two halves. From Story 3.4: the built shell's share scope
  holds every key `remoteShared` marks `import: false` (§7). From Story 3.15: against the pinned
  remote `mf-manifest.json`, exposes are exactly `./routes`, `./di`, and every host version
  satisfies the remote's `requiredVersion`. The check never reads the pin from a committed literal:
  inside PR #420 it takes the single version directory of the copied `dist`, or the one
  `APP_CONFIG_REMOTE_USER_ENTRY` names, and fails on zero or several unnamed. Only the halves
  from Story 3.6 on read the pin, when the images already carry the remote; after D13, the
  chart values set it (RP-12, RP-32, §7). The start check of §7 (FR-54) repeats
  the version half on every container start. `tests/e2e/federation/remote-contract.spec.ts` asserts
  zero `[ Federation Runtime ]` console warnings on a user route. A unit test runs `routeValidator`
  on the module's registry from source.
- **Contract, remote side; harness image.** `make publish-test-harness-image` publishes
  `ghcr.io/vilnacrm-org/crm-test-harness:<version>` by digest, attested and signed, through
  whichever publish pipeline is live when Story 5.5 lands (RP-15). Today that is the release job.
  After #418 T18.9.5 removes GHCR login, attestation and cosign from autorelease, it is
  `publish.yml` → `service-publish.yml` (critique C2). `user-module` mounts its build in that image
  and runs the same contract script against the pinned harness and the installed platform. Under
  `serve` the mount is `dist/remotes/user/<v>/`; under SWS it is `/runtime/dist/remotes/user/<v>/`,
  before the render (Story 6.4, RP-15, critique C11).

## 12. Notifications module and the new repositories (O1, O2, D11, Q-B)

**Notifications (FR-33; O1, O2, RP-1–RP-5).** Notifications become an ordinary crm module. They
stay in crm until a notifications module is implemented, and they are not part of the user module,
the remote, `user-module` or `platform-module`. D8 is amended accordingly: a crm module, not "a
shell module".

- **Module shape (RP-1).** `src/modules/notifications/` holds:
  - `config/{di,tokens}.ts`, the module composition root, which keeps the `NotificationsRegistrar`
    class name;
  - `features/notifications/**`, moved with `git mv`;
  - `package.json` (`@vilnacrm/notifications`, `private`), `README.md` and a type-only `index.ts`.
    These are written by hand from the generator templates, because `make new-module` refuses an
    existing destination (`plopfile.ts:394`).
- **Route and tests (RP-1).** The route id is `notifications.notifications`, the generator's
  `{{module}}.{{feature}}` form. Tests mirror the source tree; the `di` and `tokens` tests go to
  `tests/unit/config/`, the precedent being `user-module-composition-root.test.ts`.
- **Moved with it (Story 1.2).** The notification-only `ui-*` components and hooks (research §1
  `platform*` rows), the `i18n-catalog-policy.json` entry, the `.storybook` decorators and 39
  test files (34 unit, 2 integration, 3 e2e; notifications map), plus
  `tests/builders/notification-record.ts`.
- **Dependency rule (RP-2).** It follows the rules every crm module follows today:
  `no-cross-module-imports`, the public-API contract, and the same freedom to import shell code
  (`@/i18n`, `ui-app-header`, `shell-slot`, `@/lib/notifications`). Epic 2 moves the outlet
  store into the platform, so after Story 8.5 the module imports it as
  `@vilnacrm/platform-module/notifications` (RP-2 addendum). ADR-008's "platform plus toolkit only"
  rule binds a module only when it leaves crm; that is out of scope here.
- **Runtime config (RP-2).** `notificationEventsUrl` stays in the runtime-config schema, which
  moves to the platform. Changing a notification-only setting therefore needs a `platform-module`
  release. The four-place runtime-config contract is split: the platform owns the flag union, the
  defaults and the schema; crm owns the committed block, and its contract test reads the installed
  package. After Story 2.23 the runtime config lives in `src/platform/config/runtime-config/**`
  (today `src/platform/runtime-config/**`) and the env reader in `src/platform/config/env/**`,
  with their keys unchanged (RP-37).
- **Flags (RP-34, RP-35).** #417's OpenFeature provider factory, its evaluation context, the
  per-document latch and `waitForFlag` (S18.3) live behind the platform key
  `./runtime-config/flags`, with its token in `./runtime-config/tokens` and its types in
  `./runtime-config/types`. The folder is `src/platform/config/runtime-config/flags/` after Story
  2.23 and `src/platform/runtime-config/flags/` before it; from Story 8.5 it is a `platform-module`
  release. The shell bootstraps the provider from `src/index.tsx`; the remote reads flags through
  the platform token, never calls `setProvider` and never imports `@openfeature/*`, which is a
  platform `peerDependency`, not a share key. A flag the remote gates on leaves the platform only
  after no current or retained remote references it.
- **Depcruise (RP-3).** `notifications-feature-self-contained` is deleted (§10).
- **Ties to the user module (RP-4).** Epic 1 removes them:
  - `tests/unit/routes/notification-shell.composed.test.tsx` stops importing `@auth/stores`;
  - the three notifications e2e specs stop importing the settings page utilities;
  - `seed-copy.test.ts` stops reading the settings catalogs;
  - every doc that names `src/modules/user/features/notifications` is re-pointed, so
    `make lint-doc-links` stays green.
- **History exclusion (RP-5, NFR-23).** The `user-module` keep-list excludes both
  `src/modules/notifications/**` and the pre-move `src/modules/user/features/notifications/**`,
  plus every notifications test path under either name, and the extraction check asserts those
  paths are absent from every commit. The `platform-module` extraction carries no notifications path
  either; it deliberately keeps the listed pre-move history of platform files, such as
  `src/modules/user/lib/api-errors/**`.
- **The one runtime tie.** After federation, the only channel between the remote and the
  notifications module is the outlet store, the platform `notifications` entry (NFR-17; §3).

**Bootstrap (FR-41), companion pull request:**

1. Org admin creates empty `VilnaCRM-Org/user-module` (O6, which resolves Q-A).
2. Fresh clone of crm, then `git filter-repo` (not on any image or on the host today; Story 8.1
   adds an installer that fetches one pinned release and verifies its pinned sha256 first, the
   `scripts/docker/install-bun.sh` pattern, and Story 6.1 reuses it) keeping: `src/modules/user`,
   `tests/unit/modules/user`, `tests/integration/modules/user`, `tests/e2e/modules/user`, the 16
   user visual specs and their snapshot folders, `tests/apollo-server`, `docker/apollo-server`,
   `Mockoon.Dockerfile`, `codegen.ts`, `src/api/{generated,contracts}` (same paths, M6), the user
   builders and utils of research §6, the three user memlab and k6 scenarios,
   `.github/workflows/contract-*.yml`. The keep-list excludes every notifications path, in every
   commit, including `src/modules/user/features/notifications` before the move (RP-5, NFR-23); a
   prefix keep-list alone would carry that history over (notifications map).
3. Copied tooling (not history): Makefile subset, compose files, Dockerfiles, eslint, depcruise,
   jest, stryker, tsconfig, `.jscpd.json`, the `config/` policies, `scripts/ci/*` the gates use,
   commitlint and Husky, `.gitleaks.toml`, the workflows of research §7.7.
4. `package.json` pins `@vilnacrm/platform-module` from the `platform-module` release URL, never
   from a crm asset (RP-6 phase E), and `@vilnacrm/ui-toolkit`, both with digests.
5. CI points its browser lanes at the pinned shell harness image (§11).

**Q-B (AD-15).** Each crm release attaches `crm-gate-policies-<version>.tgz` and its sha256 list,
built by `make pack-gate-policies` (the one target name, in Story 2.24, which was Story 5.4, RP-6,
and Story 2.23 before the reshape story took that number, RP-37). Two repositories consume it,
`user-module` and `platform-module` (RP-10). Each pack item names the consumers it applies to, so
`platform-module` is not compared on budgets it has no counterpart for; an applicable item that is
missing fails. Until crm's first release publishes the pack, `platform-module` pins its copies to
the PR #420 head SHA and their digests (RP-10). The pack has two parts, and this is the one list:

- **(a) Byte for byte** — files that hold no repository path: `config/module-shape.json` without
  its `platform` block (see the note below), `config/class-naming-policy.js`,
  `config/metrics-policy.json`, `config/performance-budget.json`,
  `config/federation-shared.mjs` (made repository-agnostic: it takes the platform and toolkit
  manifests as inputs; crm and `user-module` both pass the installed package's manifest, RP-8),
  `.markdownlint.yaml`, `config/gate-thresholds.manifest.json`, `config/browser-support.json`
  (RP-10), the rules half of the DI collaborator policy (below), the paint-path DI-bridge reach
  rule (RP-10; Story 2.24 settles its packaged form), and the comparison code itself:
  `scripts/ci/gate-ratchet/{extractors,load-extractors,snapshot,compare,extract-cli}.mjs` and
  `scripts/ci/check-gate-copies.mjs`.
- **(b) Extracted values** — `pack-manifest.json`: the gate-ratchet snapshot
  (`{ numeric: { key: { value, direction } }, sets: { key: { items, rule } } }`) of every file
  `config/gate-thresholds.manifest.json` guards, per Jest environment, each entry with a `scope`.
  Repository-specific items carry `scope: "crm"` and are not compared: the k6 endpoints
  `homepage` and `errorPages`, and the Jest inclusions `scripts/localization-generator.js` and
  `scripts/ci/ui-toolkit/**`. Part (b) also carries a resolved-severity snapshot of the `src/**`
  ESLint rule set, compared with no downgrade allowed (RP-10). Part (a) governs the three guarded
  files it also holds (`metrics-policy.json`, `performance-budget.json`,
  `gate-thresholds.manifest.json`), so they stay exact copies a consumer can neither loosen nor
  tighten; the tighten rule applies to the guarded files not copied whole, such as
  `jest.config.ts`, `stryker.config.mjs`, `.jscpd.json` and the `lighthouserc` files.

`user-module` and `platform-module` check both offline in `make lint-gate-copies` (in `make lint`):
(a) by digest, where any byte change is drift; (b) by running the same extractors over its own files
and calling `compareSnapshots(file, packSnapshot, local)` — the ratchet's per-key direction (`min`,
`max`, `no-grow`, `no-shrink`) — so an equal or stricter value passes and a weaker one fails.
`compareSnapshots` has no notion of `scope`, so `check-gate-copies.mjs` itself drops every numeric
key and every set item marked `scope: "crm"` from **both** snapshots before the call; a unit test
pins that a `crm`-scoped difference is ignored and an unscoped one is not. `make update-gate-copies`
(networked) rewrites the copies and pins on a reviewed bump. A weekly drift job in each overlay
(Story 6.7 for `user-module`, Story 8.3 for `platform-module`) opens or updates one
`gate-policy-drift` issue when crm released newer policies. Why not a package import: the gate
ratchet and every gate read local files, and the digest pin is the ui-toolkit precedent. Must-fail
fixtures: an edited (a) copy and a weakened (b) value.

**Not in the pack.** `config/di-collaborator-policy.js` holds about 57 crm `src/` paths, and
`di-collaborator-gate.test.ts` fails on a stale entry, so a byte copy would break `user-module`.
Story 2.24 splits its repository paths into `config/di-collaborator-paths.js`, which each repository
owns, using the platform globs of Story 2.23 (§10); the rules half travels in (a). The paths half
takes everything that names a repository path: the scope (`LOGIC_SOURCE_GLOBS`,
`LOGIC_SOURCE_PATHS`, today `src/services/**` and the like), `EXEMPT_RENDER_PATH_FILES` and the
`path` and `sample` values of `ALLOWED_TARGETS`. The rules half keeps what is path-free: the
file-kind `EXEMPT_PATTERNS`, `ALLOWED_LIBRARIES`, the carve-out kinds and the selector and rule
builders, which read the paths half as input. `eslint.config.mjs`, `config/docs-policy.json` and
`.prettierrc` are repository-specific and stay out; the ESLint snapshot in (b) is what compares the
rule set.

> Assumption: feasibility was checked against `scripts/ci/gate-ratchet/extractors.mjs`, which
> already yields per-file snapshots, and `compare.mjs`, whose `compareSnapshots` takes two
> snapshots of one file; no extractor change is needed.
> Assumption: the ratchet scripts travel in (a) so the comparison code in `user-module` and
> `platform-module` cannot drift from crm's.
>
> Settled in Story 2.24 (RP-37): from Story 2.23 `config/module-shape.json` carries the platform
> block, whose root is a repository path (`src/platform` in crm, `src` in the Story 8.1 overlay
> copy). A byte-for-byte copy of the whole file cannot then match in `platform-module`. The packer
> and the checker drop the `platform` key and digest the rest in one canonical form, so every
> other key and value is still compared exactly; each repository owns its block, as it owns
> `di-collaborator-paths.js`. `pack-manifest.json` names the consumer that must carry the block
> (`platform-module`) and the one that must not (`user-module`), and the checker fails either
> mismatch. Story 8.1's AC pins the overlay value. Nothing else is dropped, so the comparison is not
> loosened.

## 13. Kubernetes serving (O4, RP-11..RP-18)

**Decision (AD-18).** There is no Module Federation work on the AWS stack (O4). On Kubernetes,
crm's static-web-server (SWS) pods serve the remote on the shell's origin, behind the same
`HTTPRoute` on `app.<domain>` and the same CSP (RP-11). There is no new Service, origin, route
rule or CSP source. This supersedes D7 and the AWS hand-off of D14 (RP-11, RP-18).
This pull request changes no chart, values file, deploy workflow or Terraform.

The #417 and bootstrap-infrastructure references below are as the k8s map and the critique report
them (see "Re-plan evidence" above).

1. **Artifact image (RP-11).** Each `user-module` build publishes, through the org
   `service-publish.yml`, a signed, digest-pinned image that holds only
   `/remotes/user/<version>/`. Like the other one-shot images, it runs non-root with a read-only
   rootfs and `HEALTHCHECK NONE`, on a digest-pinned base that has a `cp`. Its name is not decided
   (UNVERIFIED).
2. **Version (RP-12).** `<semver>-g<sha7>`, stamped from `SOURCE_SHA` and unique per published
   image (§7). No environment needs a `no-cache` exception.
3. **Values pin (RP-11, RP-12).** crm's chart values pin `remotes.user.current {version, digest}`
   and `remotes.user.retained[]`. Five versions are retained, matching CRM-AD-7. The values schema
   requires `@sha256` and the version pattern. The pin lives in values, never in a crm source file
   or a Docker build input.
4. **Pod start and init-container order (RP-11, RP-13).** The order is a requirement:
   1. `dist` reaches the emptyDir `/runtime/dist` (CRM-AD-2);
   2. one init container per pinned version copies its tree into
      `/runtime/dist/remotes/user/<version>/`;
   3. the render reads the current version's `mf-manifest.json` from disk (FR-30), runs the
      shared-version check (§7, FR-54) and writes `remotes.user` and the preload hints into the
      inline block.

   The remote copy must come before the render. CRM-AD-2 is a single init that both copies `dist`
   and renders, and org S7.8 defines one runtime-config init without ordering extra ones
   (critique C6). So either #417's render merges into a tree the remote copies already filled, or
   it splits into copy then render. This is a requirement on E7 S7.8 and on #417's renderer, whose
   script does not exist yet (UNVERIFIED). `APP_CONFIG_REQUIRE=true` fails a start without the
   remote entry or its manifest. The emptyDir stays disk-backed.

5. **Server config (RP-14).** #417's TOML renderer applies the §7 floors from
   `config/security-headers.json`: `immutable` only from each pinned version's exact file list,
   `no-cache` on the shell document and on every error, `directory-listing = false` with a
   `loadPolicy()` floor, an explicit `page404` and no `404.html` (#417 T18.2.6). A missing file
   under `/static/` or `/remotes/` answers 404 through #417's S18.1 decision (§7, RP-36); FR-21 is
   not relaxed. These floors are in the SWS TOML when PR #420 merges (RP-14, RP-31).
6. **Promotion (RP-11, RP-12).** A remote bump is a crm values pull request, promoted like any crm
   change: a new `deploy/prod` commit through the canary, after `deploy/verify` and
   `deploy/test-e2e` succeed (RP-33). The composed app is one Rollout (D12).
   - KPI-1 reads: "a remote bump changes no crm source file and no Docker build input" (RP-12).
   - KPI-1 holds only after the split (D13). While the remote is still built in crm, a remote
     change is a crm source change (RP-12).
   - It does not promise an unchanged crm image digest. Under #418 T18.9.2, `publish.yml` runs on
     every push to `main` and ignores only `deploy/chart/release.yaml`, so a values bump may still
     republish the image (critique C3).
   - KPI-1 is never met by widening #418's `paths-ignore` (RP-12).
7. **Canary (RP-11, RP-33).** #417 CRM-NFR-7 (T18.4.2) covers `/remotes/` as well as `/static/`.
   Only canary pods hold a new version, so a document a canary serves must never fetch a remote
   chunk from a stable pod.
8. **Rollback.** CRM-AD-7's forward rollback keeps the version left behind in `retained[]`, so open
   documents still load their chunks: a retained version answers 200, an unknown one 404
   (Story 3.17 AC4, inverted by RP-12). A bare `service-rollback.yml` reset drops that version with
   the packaged values. Documents still open on it then get `RemoteLoadError`, and the shell stays
   usable (AD-6). It stays a failure mode until the org confirms every promotion and rollback adds
   a commit (RP-33).
9. **CloudFront (RP-17).** Org ADR-27 keeps `cloudfront.enabled` as a values switch, ON for
   VilnaCRM prod. The remote design is correct either way: `immutable` comes only from exact file
   lists, and errors are `no-cache`. No `/remotes` behaviour is added. CloudFront's error caching
   and header forwarding belong to E3.
10. **Previews.** `pr-<n>` namespaces (org ADR-28, crm and website only) run the same init render
    with crm's pin, so hints are present. Whether `user-module` pull requests get previews is an
    owner question (RP-11).
11. **The D13 period (RP-16).** While the remote is built in crm, the shell image carries the same
    tree at the same path, and CRM-AD-7's retained-asset lists include `remotes/**`, not only
    `static/` (k8s map). The render selects the image's own build-recorded version; retained
    directories are served, never selected, and the chart leaves the pin unset (RP-32).
    - Federation changes nothing in AWS. The federated shell would run unchanged on the frozen AWS
      pipeline: same origin, `routing.js` never rewrites a dotted path, unhashed files are not
      immutable.
    - O4 is read strictly: PR #420 merges after the #417 S18.6 origin switch, the end of its
      14-day soak and the Terraform destroy (E11, which T18.6.4 follows), with no waiver (RP-31).
    - The deletion pull request of D13 follows the Kubernetes serving issue and the first admitted
      `user-module` release.
12. **Acceptance checks.** Curl recipes run against test:
    - `remoteEntry.js` → 200, `immutable`, `nosniff`, CORP;
    - `mf-manifest.json` → 200;
    - a missing file and an unknown version → 404, `no-cache`, never the shell;
    - a directory → no listing;
    - `/sign-in` → 200, the unchanged CSP, and `remotes.user` at the pinned version;
    - a values-only bump → served with no crm source or build-input change;
    - after a rollback, both versions' chunks → 200;
    - a canary at partial weight → every `/remotes/user/<new>/` request → 200;
    - an unsigned or tag-pinned remote image → rejected at admission;
    - a pinned remote whose `requiredVersion` the shell does not satisfy → the pod does not start.

**Hand-off (RP-18).** The team lead implements this, outside PR #420 (issue #419).

- **Where.** crm-infrastructure#62, rewritten in place for Kubernetes and linked as a sub-issue of
  #417 (E18). The Kubernetes program puts the Dockerfile, the chart, the values and the deploy
  workflows in the service repository.
- **Prerequisites, linked in bootstrap-infrastructure:**
  - E6 and E8 admit an artifact-only `user-module` image;
  - E7 S7.8 supports init containers ordered before the render init (item 4);
  - E3 owns the CloudFront behaviour, if CloudFront stays on.
- **The old issue.** The owner reopened #62 on 2026-12-08 and rewrote it in place (RP-18 as
  amended): its AWS scope (bucket layout, `routing.js`, `deploy_content.py`, buildspec) is dropped,
  and crm#430, the issue first refiled under #417, is closed as a duplicate of #62. Assumption:
  crm-infrastructure is archived under E11, so #62 is tracked there until the archive and then
  moves with the program if needed. crm-infrastructure#61 is still open, with a comment pointing
  to bootstrap-infrastructure#350 (critique §2).
- **Requirements doc.** Story 7.1 writes the Kubernetes requirements doc with the curl recipes. It
  names no #417 make target in a code span until that target exists (critique G7).

Local parity is AD-12 under compose, with the D13 layout; k3d with Tilt (E10) uses the same init
path.

## 14. ADRs (AD-16, FR-46)

**ADR-007 revision.** The content is revised now; the status stays Proposed until the owner
approves and the FR-48 measurement passes, then moves to Approved in the PR (run summary M5).
It records:

- the context counts (4 shell files and 73 paths), with notifications named as leaving first for
  their own crm module (O1, O2). Seven of the 73 paths are imported only by notifications, so the
  user module alone reaches 66 (notifications map, derived from the research table, not
  re-measured);
- exposes `./routes` + `./di` only (D1), and the session split of §5;
- the platform staged in `src/platform`, then released from `platform-module` and installed by URL
  before federation (D4 as amended, O3), not Rslib;
- the amended shared map with `strictVersion`, no barrel and no Apollo;
- navigation-time discovery replacing the async bootstrap (D2), with the RR proof; host
  `asyncStartup` and external runtime; pure `remoteEntry` registration;
- a same-origin path served by crm's SWS pods on Kubernetes, with no new origin, route or CSP
  source, and an immutable per-build version (RP-11, RP-12; D7 superseded);
- the deploy-time render as the runtime discovery (D6), and the start-time shared-version check
  (RP-13);
- D13's order (federate here, bootstrap `user-module`, delete later), with the merge after the S18.6
  origin switch and its soak, with no waiver (RP-16, RP-31);
- crm-infrastructure#62, rewritten for Kubernetes as a sub-issue of #417 (RP-18; D14 superseded);
- the measured FR-48 outcome and the fallback C rule of §9; Deciders @kravalg.

**ADR-008 (new):** "A versioned platform package shared by the shell and every remote". It takes
option 4: a separate repository, `platform-module`, before the user module is federated (O3). It
records the staging folder and specifier, entry granularity, the `platform-module` release and
digest pipeline, the version line from `0.1.0` (O7, which reverses RP-9), the second sanctioned
lockfile URL (RP-7), gate parity and gate-policy distribution (AD-15, RP-10). Issue #123's modules
will build on it independently of the user module. Row added to `docs/adr/README.md`.

**ADR numbers (RP-15).** PR #420 keeps 007 and 008. The "ADR 007" that #418 plans takes the next
free number.

## 15. UI component inventory

- Remote load failure: the existing `RouteError` + `ErrorFallback` (reload strategy).
  `ErrorFallback` is a platform file: `src/platform/ui/error-boundary/` from Story 2.10 and
  `src/platform/components/error-boundary/` from Story 2.23 (RP-37).
- Initial discovery wait: the existing `RouteFallback` as the root `hydrateFallbackElement`,
  under `src/platform/components/route-fallback/` from Story 2.23.
- Recovery-codes banner: the existing markup, moved into the remote's `shell.banner` slot, which
  `AppLayoutFrame` renders where the banner renders today.
- User menu: the existing `shell.userMenu` slot through `ShellSlotFactory`.

No new component, copy, token or visual; the Figma gate has nothing to check.

## 16. Diagrams and new classes

```mermaid
flowchart TB
  subgraph Shell["crm shell build"]
    IDX["index.tsx: seed session, warm remote"] --> RT["routes.tsx: router + patchRoutesOnNavigation"]
    RT --> RRL["RemoteRouteLoader"] --> RML["RemoteModuleLoader"]
    AGG["DI aggregator"] --> CP
    PR["ProtectedRoute, AppLayout, slots"]
  end
  subgraph Platform["@vilnacrm/platform-module (shared singleton)"]
    CP["ContainerProvider"]
    SS["SessionStore"]
    INF["lib/*: http, observability, api-errors, reliability; components/*"]
  end
  subgraph Remote["remote user (/remotes/user/v/)"]
    ROUTES["./routes: registry, catalog, renewer"]
    DI["./di: registrar"]
  end
  RML -->|loadRemote| ROUTES & DI
  PR & ROUTES --> SS
  DI --> CP
  Shell & Remote --> Platform
```

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Shell entry
  participant R as React Router
  participant M as RemoteModuleLoader
  B->>B: index.html, preload remoteEntry + routes chunk
  B->>S: entry chunks (async startup, share scope)
  S->>R: createBrowserRouter (path /sign-in matches only *)
  R->>M: patchRoutesOnNavigation({ path: '/sign-in' })
  M->>B: remoteEntry.js and routes chunk from the preload cache
  M-->>R: patch(root, public routes); catalog registered
  R->>B: sign-in page chunk, then form sections
  Note over S,R: For / the index route matches without params, so no discovery runs;
  Note over S,R: the user-menu slot loads the routes module the boot warm-up started.
```

New classes and suffixes, all from the existing table: `ContainerProvider`, `SessionStore`,
`RemoteLoadError`, `RemoteModuleLoader`, `RemoteRouteLoader`, `RemoteEntryUrl`,
`SessionRenewalAdapter`, and the three shell `*Source` classes that keep boot logic out of the
uncovered entry: `ShellRegistrarSource`, `RemoteRegistrarSource`, `SessionSeedSource`; moved
unchanged: `SessionExpiryHandler`, `AccessTokenExpiryParser`,
`SandboxDemoSessionProvider`, `ApolloLinkFactory`, the scrubbers. Outside `src/`, the tooling
class `PlatformImportSpecifierValidator` (`scripts/ci/platform-import-specifiers.mjs`, RP-21) uses
the `*Validator` suffix. **No new suffix.**

Platform class locations after Story 2.23 (RP-37; before it, the §4 translation table maps them
back): `ContainerProvider` in `lib/di/`, `RemoteLoadError` in `lib/reliability/`, `ErrorParser`
and `AbortErrorDetector` in `utils/error-parsing/`, the `ApiError` family in `lib/api-errors/`,
`SessionStore` in `features/session/stores/`, `SessionExpiryHandler`, the sign-out handler and
the renewal provider in `features/session/utils/`, `AccessTokenExpiryParser` in
`features/session/transformers/`, and `BrowserConnectivityAdapter` in
`features/connectivity/utils/`, each under `src/platform/`. Story 2.23 renames no class, and its
generators emit no class whose suffix is missing from the table.

## 17. FR traceability

| FR    | Component (§)                             | FR    | Component (§)                      |
| ----- | ----------------------------------------- | ----- | ---------------------------------- |
| FR-1  | staging, Epic 8, `platform-module` (3)    | FR-26 | `RemoteLoadError`, reload rule (6) |
| FR-2  | `ContainerProvider` (4)                   | FR-27 | schema, source, renderer (7)       |
| FR-3  | `api-errors`, `error-parsing` (3, 4)      | FR-28 | `remotePath`, renderer, bats (7)   |
| FR-4  | scrubbers, `components/`, `ui/*` (3, 4)   | FR-29 | `<semver>-g<sha7>` path (7)        |
| FR-5  | `app-routes.ts` coming-soon (4)           | FR-30 | preload render + warm-up (7)       |
| FR-6  | `user-module-platform-toolkit-only` (10)  | FR-31 | `./routes` registration (8)        |
| FR-7  | `shell-no-user-module` (10)               | FR-32 | catalog sets (8)                   |
| FR-8  | `SessionStore`, `ProtectedRoute` (5)      | FR-33 | notifications crm module (4, 12)   |
| FR-9  | `SessionRenewalAdapter`, `establish` (5)  | FR-34 | gate rewrites (10)                 |
| FR-10 | no-renewer path (5)                       | FR-35 | `src` scoping (3, 10)              |
| FR-11 | module `lib/two-factor` (5)               | FR-36 | per-consumer gate pack (12)        |
| FR-12 | `shell.banner` slot (5)                   | FR-37 | remote-unavailable spec (11)       |
| FR-13 | seed gate over remotes (10)               | FR-38 | composed lane (11)                 |
| FR-14 | host options (7)                          | FR-39 | harness image publish (11)         |
| FR-15 | `federation-shared.mjs` (7)               | FR-40 | contract checks (11)               |
| FR-16 | `strictVersion`, `RemoteLoadError` (6, 7) | FR-41 | filter-repo bootstrap (12)         |
| FR-17 | `runtime` to `dependencies` (10, M2)      | FR-42 | copied gates (12)                  |
| FR-18 | remote options (7)                        | FR-43 | contracts in `user-module` (12)    |
| FR-19 | remote cache groups (7)                   | FR-44 | harness-image lanes (11, 12)       |
| FR-20 | Docker copy, per-build version (7)        | FR-45 | `user-module` release (12)         |
| FR-21 | serving floors, S18.1 decision (7)        | FR-46 | ADR-007, ADR-008 (14)              |
| FR-22 | synchronous router (6)                    | FR-47 | docs (10, 14)                      |
| FR-23 | `RemoteRouteLoader.discover` (6)          | FR-48 | measurement rule (9)               |
| FR-24 | `route-paths.ts`, coverage gate (10)      | FR-49 | readiness, gate (process)          |
| FR-25 | validator + mapper on patch (6)           | FR-50 | Kubernetes serving issue (13)      |

| Requirement | Component (§)                                                                |
| ----------- | ---------------------------------------------------------------------------- |
| FR-51       | `platform-module` repository, release URL install, no crm tarball (3)        |
| FR-52       | pin verifier with cosign identity and named checks; drift job (3)            |
| FR-53       | gate parity: pack, non-vacuity, copied utilities, shard count (3, 10)        |
| FR-54       | shared `requiredVersion` check at container or pod start (7, 13)             |
| FR-55       | artifact image, values pin, init-container copy, retained[], SHA (7, 13)     |
| NFR-23      | notifications excluded from `user-module` and `platform-module` history (12) |

## 18. Risks

- **K1.** MF runtime and un-shaken shared packages push the initial load set past 470 / 165 KB.
  Handling: Story 3.4 AC 6; fallback C (§9).
- **K12.** Shared chunks add a serial hop after the entry. Handling: Story 3.11 hints (§9).
- **K2.** Toolkit barrel copies duplicate MUI bytes in the remote. Handling: per-asset budgets;
  measured.
- **K3.** The `!/{static,remotes}/**` rewrite misbehaves in serve-handler (`serve` only, before
  #417 S18.1). Handling: bats 404 cases under both trees while `serve` is live on the branch; the
  merge itself rests on the SWS TOML floors (RP-14).
- **K4.** `strictVersion` blocks a one-sided toolkit patch bump. Handling: one shared map; contract
  check.
- **K5.** Prefix sharing provides only what the host imports. Handling: remote keeps fallbacks (§7).
- **K11.** A path-request `import` is not force-included by rspack. Handling: Story 3.4 check; share
  anchor.
- **K6.** Per-entry bundling drops decorator metadata or splits tokens and singletons. Handling: tsc
  per-file output (AD-17).
- **K7.** Remote HMR through the proxy. Handling: assumption §7.
- **K8.** Discovery adds a remote load before the 404 page. Handling: in the 11-URL measurement.
- **K9.** `user-module` not created in time (org admin). Handling: PRD §4 fallback branch.
- **K10.** Profile 0.85 vs CI 0.84 leaves a 0.84–0.85 band. Handling: gate FAIL, not fallback C.
- **K13.** SWS 2.44.x page-fallback answers a missing `.js` with 200 HTML (RP-14). Handling:
  crm#417's S18.1 decision, taken before S18.1 is implemented (RP-36), and the Story 3.6 probe;
  else escalate.
- **K14.** The crm#417 and crm#419 plans edit the same files (RP-15, critique C1). Handling: a
  wave-start check, the RP-30 re-home on every rebase onto `main` (split at Story 8.5), and a
  comment on crm#417.
- **K15.** A `source.define` does not reach the installed package (RP-8). Handling: Story 8.5 test;
  seed scan.
- **K16.** Moves make the next mutation run cold, path-keyed cache (RP-10). Handling: raise
  `MUTATION_SHARD_TOTAL`.
- **K17.** `platform-module` not created or released in time (org admin, RP-6). Handling: no
  staging-folder fallback, since federating against `src/platform/` would contradict O3; Epic 3
  waits, and PR #420 cannot merge before the first `platform-module` release exists. ADR-007's
  fallback C (§9, a build-time import if the Lighthouse floors fail) is a different fallback and is
  unchanged (RP-6).
- **K18.** A values-only bump pins a remote the shell's versions do not satisfy (RP-13). Handling:
  start check, FR-54 (§7).
- **K19.** The library chart cannot order remote copies before the render (critique C6). Handling:
  E7 S7.8 requirement (§13).
- **K20.** Platform code leaves crm's gates, which the ratchet cannot see (RP-10). Handling: gate
  parity, FR-53 (§3).
- **K21.** The Story 2.23 reshape leaves a policy glob pointing at a moved folder, so a gate
  silently matches nothing (RP-37). Handling: each area's gate paths are rewritten in the commit
  that moves it; the resolved-ESLint before/after diff for every moved file kind; the
  parameterised depcruise fixtures over both roots; `di-collaborator-gate.test.ts`'s stale-entry
  check; the `platform-specifier.test.ts` target-shape row (§10).
- **K22.** The reshape moves about 233 source and 165 test files, so the next mutation run is
  close to cold for the whole platform scope (RP-37). Handling: as K16, raise
  `MUTATION_SHARD_TOTAL` if a shard nears the 15-minute kill switch, never `timeout-minutes` or
  `break`; Stryker stays CI-only.
- **K23.** A renamed key reaches a consumer after the key set is frozen (RP-37). Handling: the
  renames land in Story 2.23, before Story 8.1's key-set comparison and Story 3.1's share map;
  from the first release (0.1.0) the API-report ratchet requires a breaking bump, a minor while 0.x
  and a major from 1.0.0 (§3 "Internal layout").

> Assumption (K13): #417 settles the SWS fallback setup in its S18.1 decision before Story 3.6
> targets SWS (RP-36). Until then Story 3.6 lands on `serve.json`, and the floors ride forward
> with S18.1 (RP-14). That `serve.json` form exists only on the branch before the rebase onto
> S18.1: PR #420 merges after S18.6 and its soak (RP-31), so at merge time the floors are in the
> SWS TOML.
>
> Assumption (K14): neither plan blocks the other. Each Epic 2 story that moves a file #417 also
> edits checks #417's state when its wave starts (RP-15), and every rebase onto `main` re-homes a
> #417 commit into this pull request's layout until Story 8.5; from then a #417 change to runtime
> config, env or flags is a `platform-module` release plus a pin bump (RP-30).
>
> Assumption (K15): until the Story 8.5 test proves a define reaches `node_modules`, the platform's
> `NODE_ENV` branches are treated as unproven in the shell build (RP-8).
>
> Assumption (K16): the current shard count may not absorb a cold run after the moves. That is
> measured on the first run, and only `MUTATION_SHARD_TOTAL` moves (RP-10).

## 19. PRD changes this architecture needs

- **FR-15:** drop the bare `@mui/material` key (AD-9); `react-router`, `i18next`, `react-i18next`,
  the prefixes and `zustand` keep a remote fallback; `reflect-metadata` and `react*` join
  `import: false`; every entry `strictVersion`; each platform key gets a host `import` that is a
  path request into `./node_modules/@vilnacrm/platform-module/` (RP-8), and the built shell's share
  scope is checked (§7).
- **FR-20, FR-29:** the served version is `<semver>-g<sha7>`, stamped from `SOURCE_SHA`. The
  committed block carries no `remotes` entry and Jest supplies fixture pins. Inside PR #420 the pin
  is the single version directory under `dist/remotes/user/` or the one
  `APP_CONFIG_REMOTE_USER_ENTRY` names. Several unnamed fail the start unless the build-recorded
  version names one (RP-32); zero versions write no `remotes` entry before Story 3.6 and fail the
  start from Story 3.6 on. The dev server follows the same rule through Story 3.7. After D13 the
  pin comes from the chart values (§7, RP-32, RP-12).
- **FR-16 / KPI-11:** the e2e console gate rejects errors only; a mismatch fails as a thrown load
  failure plus the `remote-contract` spec, not through a warning.
- **FR-17 / D5:** `@module-federation/runtime` is the only new Module Federation production
  dependency (M2 as narrowed in RP-7); crm's `dependencies` also gain `@vilnacrm/platform-module` by
  URL (Story 8.5).
- **FR-28:** unchanged input; the shell derives `remoteEntry.js` and never fetches the manifest.

- **NFR-10:** the two initial-entrypoint budgets are held on the initial load set, the entry
  chunks plus every shared-module or remote chunk start-up awaits (§9); no value changes.
- **FR-33, FR-50:** notifications as an ordinary crm module (§12, RP-1–RP-5);
  crm-infrastructure#62, rewritten for Kubernetes as a sub-issue of #417 (§13, RP-11, RP-18).
- **FR-51–FR-55, NFR-23:** the new requirements of the re-plan, traced in §17.
- **NFR-22:** `tsc` (per-file ES modules) and `api-extractor` are `platform-module`'s build tools,
  and neither becomes a new crm devDependency; crm gains the one platform URL dependency (RP-7).
- **FR-1, FR-34, FR-53 (RP-37):** the PRD's `src/platform/<area>` paths are the staging paths
  before Story 2.23; the PRD names the reshape story, its post-2.23 layout and key renames, and
  renumbers the gate-policy pack to Story 2.24 (§3 "Internal layout", §10).
- **FR-21, FR-55, the merge gate (RP-31–RP-36):** the S18.6 origin switch and its soak, the
  build-recorded pin until D13, promotion as a new `deploy/prod` commit, and #417's S18.1
  decision on the 404 replace the PRD's DNS-switch, fast-forward and T18.1.1 wording.

No FR is infeasible.
