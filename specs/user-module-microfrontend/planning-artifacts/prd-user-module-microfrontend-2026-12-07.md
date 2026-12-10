---
status: complete
workflowType: prd
stepsCompleted:
  - step-01-init
  - step-02-discovery
  - step-02b-vision
  - step-02c-executive-summary
  - step-03-success
  - step-04-journeys
  - step-05-domain
  - step-06-innovation
  - step-07-project-type
  - step-08-scoping
  - step-09-functional
  - step-10-nonfunctional
  - step-11-polish
  - step-12-complete
project_name: crm
date: 2026-12-07
revised: 2026-12-09
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
author: 'pm, autonomous run'
inputDocuments:
  - specs/user-module-microfrontend/planning-artifacts/research-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/brief-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md
  - https://github.com/VilnaCRM-Org/crm/issues/419
  - docs/adr/007-user-module-federated-remote.md
  - docs/adr/008-platform-module-package.md
  - .claude/react-sdlc.yml
  - config/performance-budget.json
---

# PRD: the user module as a Module Federation remote

**Author:** pm, autonomous run, 2026-12-07, for [#419][issue-419] on `main` at `cb7b54f2a`.
Inputs: the [research][research] (§N, R1–R11, B1–B12), the [brief][brief] (KPI-1–KPI-12) and the
[run summary][run-summary], whose decisions **D1–D14** and answers **Q-A, Q-E, Q-F** bind this
PRD and override [ADR-007][adr-007] where they differ. Decisions taken here are
`> Assumption:`.

**Revision, 2026-12-08.** @kravalg reviewed the plan and took four binding decisions, recorded in
the run summary's [owner review][owner-review] with the re-plan decisions **RP-1–RP-28**:

- **O1, O2:** notifications leave `src/modules/user` for their own crm module,
  `src/modules/notifications`. They stay in crm; they are not in `user-module`, `platform-module` or
  a remote.
- **O3:** [ADR-008][adr-008] takes option 4. The platform moves to its own repository,
  `VilnaCRM-Org/platform-module`, before the user module is federated.
- **O4:** no Module Federation work on the AWS stack. The remote is served on Kubernetes by crm's
  static-web-server (SWS) pods (crm#417, E18). The AWS hand-off of D14 is superseded.

That section overrides D4, D7, D8, D11, D14 and the path text of M1, and anything below that
conflicts with it. This PRD is edited in place to match; it adds FR-51–FR-55 and NFR-23.

**Source legend.** Issue acceptance criteria in issue order: **AC1** ADRs Approved + bundle +
implementation, **AC2** import boundary, **AC3** runtime manifest, no-rebuild deploy, **AC4**
Lighthouse and budgets, **AC5** remote failure, **AC6** CSP, **AC7** new-repository gates, **AC8**
no gate loosened, **AC9** FR/NFR gate. Tasks: **T1** ADRs, **T2** planning; crm tasks **C1**–**C11**
in issue order (C1 notifications … C11 measurement); new-repository tasks **N1**–**N7** (N1 create
… N7 contract tests); **I1** infrastructure handoff. Each FR names its **Source** and its
**Verify** method; "gate" means a `make` target CI runs.

[issue-419]: https://github.com/VilnaCRM-Org/crm/issues/419
[research]: ./research-user-module-microfrontend-2026-12-07.md
[brief]: ./brief-user-module-microfrontend-2026-12-07.md
[run-summary]: ./run-summary-user-module-microfrontend-2026-12-07.md
[epics]: ./epics-user-module-microfrontend-2026-12-07.md
[owner-review]: run-summary-user-module-microfrontend-2026-12-07.md#owner-review-2026-12-08-re-plan
[adr-007]: ../../../docs/adr/007-user-module-federated-remote.md
[adr-008]: ../../../docs/adr/008-platform-module-package.md

## 1. Executive summary

ADR-001 chose Module Federation; MF 2.9.4 is installed and nothing federates. The user module
(sign-in, sign-up, two-factor, recovery, e-mail confirmation, settings) is compiled into the one
CRM bundle. It holds 662 files once the 48 notification files leave (`src/modules/user` holds 710
today, 48 of them under `features/notifications/`, counted with `find` on `cb7b54f2a`).

This PRD is the capability contract for the **one pull request** of #419, PR #420 (RP-6). Per
D13 it ends with:

- notifications in their own crm module, kept in crm (O1, O2, RP-1–RP-5);
- a platform layer carved out with both import cycles inverted (D4), first as a staging folder,
  then moved to `VilnaCRM-Org/platform-module`, released there and installed by URL (O3, RP-6);
- the session split between shell and remote (D3);
- a synchronous shell router that discovers user routes at navigation (D2);
- the module built **from this repository** as remote `user`, served by the shell image under
  `/remotes/user/<version>/` and found through runtime config with preload hints (D1, D5, D6);
- a composed browser lane (D12);
- the `user-module` repository bootstrapped by a companion pull request (D11);
- written requirements for crm-infrastructure#62, rewritten for Kubernetes as a sub-issue of #417
  (O4, RP-11, RP-18);
- ADR-007 revised and ADR-007 and ADR-008 Approved.

An end user sees no difference in routes, copy, focus or pixels. Project type: brownfield React 19
SPA; a build and delivery topology change, no new feature.

> Assumption: BMAD steps 5 (domain) and 6 (innovation) ran and add nothing: no regulated domain,
> and federating along the Approved ADR-001 is not an innovation.

## 2. Success criteria

| KPI    | Target                                                          | Proven by           |
| ------ | --------------------------------------------------------------- | ------------------- |
| KPI-1  | A remote bump changes no crm source file or Docker build input  | FR-28, FR-55        |
| KPI-2  | Rollback re-renders to a retained version; its files answer 200 | FR-28, FR-55        |
| KPI-3  | `src/modules/user` imports beyond itself, platform, toolkit: 0  | FR-6                |
| KPI-4  | Shell → module imports outside the MF loader: 0 (now 4)         | FR-7                |
| KPI-5  | Lighthouse floors on every audited URL, federated build         | NFR-9               |
| KPI-6  | Edits to `config/performance-budget.json` or a floor: 0         | NFR-9, NFR-10       |
| KPI-7  | Remote down: shell routes render; user routes show route error  | FR-22, FR-37        |
| KPI-8  | crm, `platform-module` and `user-module` gate thresholds equal  | FR-36, FR-42, FR-53 |
| KPI-9  | CSP `script-src` / `connect-src` sources added: 0               | NFR-13              |
| KPI-10 | Changed visual baselines and new end-user i18n keys: 0          | NFR-7, FR-32        |
| KPI-11 | A singleton mismatch fails the composed e2e or the start        | FR-16, FR-54        |
| KPI-12 | The remote artifact passes its own preloaded-auth seed scan     | FR-13               |

KPI-1 is restated per RP-12. A remote bump is a crm values change. It is never met by widening the
`paths-ignore` of #418's publish workflow (critique G6). KPI-1 holds only after the split: while
the remote is still built in crm (D13), a remote change is a crm source change (RP-12). KPI-2
follows the retention design (RP-11): a retained version answers 200; only an unknown version
answers 404. KPI-2 measures rollback only and has no budget side: the byte budgets (NFR-10) trace
KPI-6, and the Lighthouse floors (NFR-9) trace KPI-5 and KPI-6 (readiness R7-6).

> Assumption: KPI-5 covers all 11 URLs `lighthouse/constants.js` audits, not the brief's four:
> four shell URLs plus seven user URLs (`/sign-up`, `/sign-in`, `/password-recovery`,
> `/password-reset`, `/confirm-email`, `/email-change/{confirm,cancel}`); auditing fewer loosens.

## 3. User journeys

- **J1 — End user signs in, refreshes, opens settings, signs out.** `/sign-in` loads the remote's
  routes through preload hints and looks as today. Sign-in establishes the session in the shell;
  the shell's expiry timer asks the remote's renewer to refresh; the user menu (a remote slot) opens
  `/settings`; sign-out lands on `/sign-in` with focus on `<main>`. (FR-8–FR-12, FR-23, FR-30)
- **J2 — End user while the remote is unreachable.** A signed-in user on `/` keeps the header,
  navigation and every shell page. `/settings` shows the accessible route error; a signed-out
  visitor's user route reloads once, then shows it. Never a blank page. (FR-10, FR-22, FR-26,
  FR-37)
- **J3 — Developer adds a page to the remote**: a route in its contract, keys in its catalogs, an
  e2e row the coverage gate demands; the shell does not change. (FR-18, FR-24, FR-31, FR-44)
- **J4 — Team lead deploys and rolls back on Kubernetes.** `user-module` publishes a signed artifact
  image for version `N+1`. A crm values pull request sets `remotes.user.current` to it and keeps
  `N` in `remotes.user.retained[]`. It is promoted like any crm change: a new `deploy/prod`
  commit through the canary, after `deploy/verify` and `deploy/test-e2e` succeed (RP-11, RP-33).
  Rollback sets `current` back to the retained `N`. No shell rebuild, no CSP change.
  (FR-27–FR-30, FR-50, FR-54, FR-55)
- **J5 — A mismatched remote** never runs. A values bump whose `requiredVersion` the shell does
  not provide, by the versions its own federation manifest records, fails the pod start (FR-54,
  RP-13). In the composed lane the strict
  singleton throws, its routes show the route error, the `remote-contract` spec fails, and it is
  not promoted. (FR-16)

## 4. Scope

**In:** FR-1–FR-55, NFR-1–NFR-23.

**Out:**

- deleting `src/modules/user`: a later pull request after the Kubernetes serving issue and the
  first admitted `user-module` release (D13, RP-16);
- Kubernetes cluster and edge changes owned by E18 (#417) or bootstrap-infrastructure: the chart,
  values, init containers, admission, `HTTPRoute`, deploy workflows and CloudFront (RP-11, RP-17,
  RP-18);
- any AWS infrastructure change, and any crm-infrastructure change (O4, RP-11);
- extracting notifications from crm, or notifications as a remote (O1, RP-2);
- other modules; RBAC (#114); toolkit fixes tk#191–#199; new features, copy, visuals.

> Assumption: the companion repositories need an org admin first (D11, RP-6). If `user-module` does
> not exist when this pull request is otherwise ready, FR-41–FR-45 ship as a ready-to-push branch
> plus the bootstrap script, linked from this pull request, and the PR body says so.
> `platform-module` has no such fallback: PR #420 cannot merge before its first release exists, and
> Epic 3 does not federate against the staging folder (RP-6).

## 5. Functional requirements

### 5.1 Platform layer

- **FR-1 — One versioned platform package.** Shell and remote install `@vilnacrm/platform-module`:
  observability, the HTTPS client and deadline, resilience, error handling, security events, the
  locale formatter, runtime config and its jitless `z`, connectivity, the chunk loaders, the DI
  area's three entries (`di`, `di/container`, `di/types`), route-contract and session types, the
  lazy catalog loader and a `ui` entry. In crm it is carved first into the staging folder
  `src/platform/`, behind the `@vilnacrm/platform-module/<entry>` alias; crm never packs or releases
  it (RP-6 phase A). The halves Epic 3 needs (runtime config, `RemoteLoadError`, the
  container-provider mapping and the `ui` catalogs) are staged early by Story 2.22, which traces
  them under their own requirements, FR-2, FR-16, FR-26–FR-28 and FR-31, not under FR-1 (readiness
  R7-minor). Where it is built, released and installed from is FR-51. Source: C2, C3, D4, O3,
  RP-6, RP-20–RP-23, RP-28, Q-A. Verify: depcruise; unit, including the alias-set test and the
  source-import gate below with their must-fail rows; the import-classification policy row; FR-51.
  - **Per-key alias (RP-20, readiness R8 MISSED-1).** The alias has one exact entry per `exports`
    key, mapped to that key's staging target, because the keys do not follow file paths
    (`./di/container` → `di/container-provider.ts`). `tsconfig.paths.json` writes the entries out;
    the rspack, Jest and Storybook configs generate theirs from `src/platform/package.json` at
    config load, through one shared reader that `jest.config.ts` imports with its explicit `.ts`
    extension (RP-24). A wildcard such as `@vilnacrm/platform-module/*` is never used. A tooling
    test holds each config's alias set to the `exports` key → target map, with must-fail rows for a
    missing key and a wildcard entry.
  - **A key for every file an outside file imports (RP-23).** Files that stay outside the platform
    import three moved files that no area entry targets, so each gets a key:
    - `config/zod` (Story 2.5): `src/platform/config/zod.ts`, the `z` with `jitless: true` that the
      CSP needs. The auth and settings `response-schemas.ts` import it.
    - `di/types` (Story 2.5): `src/platform/di/types/index.ts`, a type-only barrel of
      `ModuleRegistrar`, which moves to `src/platform/di/types/`, not `src/platform/config/types/`.
      Story 2.9 adds `RegistrarSource` without changing the target. The shell aggregator, the
      shell's registrar sources and every module `di.ts` import it.
    - `live-region/alternating-mark` (Story 2.8): two settings files import it.

    Any other platform file that an outside file imports gets a key named after its platform
    path, with alias rows and named importers, in the story that moves or creates it. ADR-008
    "Entry granularity" lists the 50 a census of the tree found and the 9 the plan's own code
    needs. The last of the 9 is `reliability/remote-load-error`, the new file of Story 2.22 whose
    `RemoteLoadError` the shell's Story 3.3 loader imports, because the `reliability` entry
    targets `chunk-retry-loader.ts` (readiness R10-2). The epics' key table is the list of record:
    98 code keys and 4 data keys, the fourth being the footer catalog pattern
    `./ui/ui-footer/i18n/*.json` (readiness G15, R11-4). Every code key, a type-only barrel
    included, is a code entry (FR-15).

  - **The platform follows the module shape (RP-37, owner O5; Story 2.23, W22).** The package and
    its repository stay (O6, 2026-12-10, supersedes O5's names only). Story 2.23 reshapes
    `src/platform/` to `config/module-shape.json`: `config/` (`zod.ts`, `env/`, `runtime-config/`),
    `lib/<area>/`, `utils/<area>/`, `hooks/`, `components/` with `components/types/`,
    `types/<area>/`, and `features/` holding the `session`, `notification-outlet` and `connectivity`
    slices. The intra-module dependency-cruiser rules run over both `src/modules/<m>` and the
    platform root, plus one platform-only rule, `platform-shared-layers-no-feature-import`, and the
    platform gets its own generators (FR-34). The `src/platform/<area>` paths this PRD names are the
    staging paths before Story 2.23; the architecture's §4 translation table maps them. Keys name
    areas, not folders: type keys are `./<area>/types`, and Story 2.23 makes the only renames before
    the Story 8.1 key-set freeze: `./errors` → `./api-errors`, `./errors/*` → `./error-parsing/*`,
    `./error/*` → `./error-handling/*`, `./types/<area>` → `./<area>/types`, and `./hooks/types`
    folded into `./notifications/types`, with one new key, `./error-parsing/types`. After it the
    examples above read `config/zod.ts`, `types/di/index.ts` and
    `utils/live-region/alternating-mark.ts`, and `./di/container` targets
    `lib/di/container-provider.ts`.

  - **Imports inside the platform (readiness R8 MISSED-2, RP-28).** A platform file imports
    another only by a relative path inside `src/platform/` or by `@vilnacrm/platform-module/<key>`,
    never by `@/` or another alias, because `tsc` never rewrites an alias in the files it emits.
    The source-import gate's inside rule enforces it (Story 2.4, widened by Story 2.10), and the
    packed-import check of FR-51 catches anything that reaches the tarball.
    - **Interim edges (RP-28, readiness R10-3).** Until its target moves, an import from a
      platform file into a `src/` file that a later story moves is a relative path out of the
      folder. The moving story rewrites it, each story lists its interim edges (the round-10
      census found 18), and `platform-is-leaf` (Story 2.21) proves that none remain.
    - **Moved Storybook stories (RP-28).** The `error-fallback` and `ui-notification-outlet`
      stories that Story 2.10 moves import nothing under `.storybook/`: the outlet story uses a
      decorator local to `src/platform/`, the fallback story a local no-op, and `platform-module`'s
      overlay `preview` supplies the global decorators (FR-53).
  - **A source-import gate, not an ESLint ban (RP-21, readiness R9-1).** ESLint flat config
    replaces `no-restricted-syntax` and `no-restricted-imports` block by block, and crm gives
    type-only files, env, the locale formatter, hooks and components different selector sets, so
    a `src/platform/**` block would drop or break one of them. One Jest tooling test,
    `tests/unit/tooling/platform-import-specifiers.test.ts`, parses every `src/**/*.{ts,tsx,js}`
    and `.storybook/**/*.{ts,tsx}` file with the TypeScript compiler API and reads nine specifier
    forms: `import`, `import type`, `export … from`, `export type … from`, `export * from`,
    dynamic `import()`, `import('x').T`, `import x = require('x')` and a plain CommonJS
    `require('x')` (readiness R10-8).
    - Inside rule (Story 2.4): no `@/` specifier under `src/platform/`. Story 2.10 widens it to
      every `tsconfig.paths.json` alias except `@vilnacrm/platform-module/<key>` (`@`, `@/…`,
      `@auth`, `@auth/…`, `@tests/…`, `@stories/…`, `@scripts/…`) and to any relative specifier
      that resolves outside `src/` (RP-28).
    - Outside rule (Story 2.21): in a `src/` file outside `src/platform/` or a `.storybook/` file,
      no `@/platform`, `@/platform/…`, bare `@vilnacrm/platform-module`, or relative path into
      `src/platform/`.
    - Key rule (Story 2.21): in those outside files, every `@vilnacrm/platform-module/<key>` is a
      key of the `exports` map; Story 8.5 points it at the installed manifest.
    - A must-fail row for each rule and each specifier form, `require('x')` included, for each
      alias the widened inside rule bans and for a relative escape outside `src/`; silent
      corrected rows, a vacuity guard (at least one platform file and one outside file) and a
      passing real tree.
  - **Import classification (RP-22).** Story 2.4 sets `import/internal-regex`
    (`eslint.config.mjs:718`) to `'^@(?:/|stories/|vilnacrm/platform-module/)'`, so
    eslint-plugin-import treats the specifier as internal by name. So
    `import/no-extraneous-dependencies` never reports a module file's import, and `import/order`
    never regroups one after Story 8.5. `@vilnacrm/ui-toolkit` stays external. A must-fail policy
    row pins the setting.

- **FR-2 — DI is inverted.** The shell fills a platform container holder at boot that `useService`
  and the deferred auth actions resolve through; no platform file imports shell code or a module.
  Registrar sources are named and settle on their own: a failed remote `./di` never rejects the
  shell's registrations, only the remote pages that await it. The holder and the `useService`
  bridge are separate platform entries (`di/container` and `di`): auth and the entry file import
  the holder only, and the two DI-bridge depcruise rules target the bridge file. The sources and
  every other step the plan adds at boot are classes in covered, mutated files; `src/index.tsx`,
  which coverage excludes, only calls them. Source: D4, R1, R3, M3; readiness R4-5, R4-9. Verify:
  depcruise rules + must-fail and silent fixtures; unit; a tooling test on the entry file.
- **FR-3 — Error classes live in the platform.** The `ApiError` family and option types move there;
  `ErrorParser` imports them from it, and `instanceof` holds for an error thrown in remote code.
  Source: C2, D4, R2. Verify: unit + integration across the boundary.
- **FR-4 — User-specific code leaves the platform.** The social-callback scrubber and primitives
  with no consumer outside the user module move to the remote. Seams the toolkit cannot take yet
  ship once, from the platform `ui` entry. The rule (D4, amended by RP-2): a file is platform only
  when, at the end state, a crm file outside the user module imports it, or another platform file
  does. Such a crm file is shell code or a file of the notifications module, which is an ordinary
  crm module (RP-2). So `use-abortable-submit`, `use-submit-retry`, `use-once-callback`,
  `use-arrival-notice`, `use-connectivity`, `ui-form-field`, `ui-form-input-field`,
  `ui-link-button` and `ui-offline-notice` move into the user module. `ui-notification-outlet`
  stays a platform `ui` entry: the remote's settings page renders it and the notifications
  module's stories import it (architecture §4 table). Source: D4, O2, RP-2, R7, R11. Verify:
  depcruise; `make lint-dup`; the census test of the platform entries' importers.
- **FR-5 — The three coming-soon settings routes move unchanged to `app-routes.ts`.** Source: R10,
  C3. Verify: route-coverage gate, existing e2e and visual specs.
- **FR-6 — The user module imports only platform and toolkit.** A depcruise rule lets
  `src/modules/user/**` import only itself, the platform, `@vilnacrm/ui-toolkit`, third-party
  packages and its own generated user-service contract `src/api/generated/`, which no other
  `src/**` file may import (FR-7) and which leaves with the module (M6). Source: AC2, C3, C4.
  Verify: `make lint-deps`, must-fail fixture.
- **FR-7 — The shell reaches the module only through federation.** No shell file imports
  `src/modules/user/**`; the DI aggregator and registry get it through the remote loader. Source:
  KPI-4, D1. Verify: depcruise rule + must-fail fixture.

### 5.2 Session

- **FR-8 — The shell owns the session.** A platform API (`token`, `subscribe`, `establish`, `end`,
  `rejected`, `provide(renewer)`) backs the token store, `ProtectedRoute` gating, the `state.from`
  redirect and a generic JWT-`exp` timer. Source: C2, D3. Verify: unit + integration.
- **FR-9 — The remote plugs in its transports**: the single-flight GraphQL refresh renewer and
  sign-out; sign-in, e-mail-token redemption and the sandbox credential match call `establish`;
  sandbox restore stays in the platform. Source: D3. Verify: integration (msw), sign-in/out e2e.
- **FR-10 — No renewer means refused, never broken**: `rejected()` answers `refused`, sign-out
  clears locally, the shell keeps rendering. Source: D3, AC5. Verify: unit; FR-37.
- **FR-11 — Two-factor status leaves `ProtectedOutletContext`** for a remote-internal store;
  settings behaves as today. Source: D3, R4. Verify: unit, integration, settings e2e.
- **FR-12 — The recovery-codes banner** renders through a `shell.banner` slot the remote fills.
  Source: D3, R4. Verify: unit, visual.
- **FR-13 — The preloaded-auth seed never leaves shell source.** The seed method stays in crm (D9).
  `make check-auth-seed-gate` also scans the remote's emitted bundle, with an opted-in control so
  it cannot pass vacuously. The source contract's "no other file names either identifier" scan
  extends to the installed `node_modules/@vilnacrm/platform-module/**`, because the raw env reader
  moves into the package (RP-8). Source: D9, KPI-12, RP-8. Verify: gate,
  `preloaded-auth-seed-gate.test.ts`.

### 5.3 Federation host and shared scope

- **FR-14 — The shell is a federation host**: MF Rsbuild plugin, no static remotes,
  `shareStrategy: 'loaded-first'`, `experiments.asyncStartup`, the external runtime provided to
  remotes, no `getPublicPath` (the remote uses `assetPrefix: 'auto'`, the host keeps `/`),
  `dts: false`; it registers remote `user` at start-up from runtime config and its routes never
  wait on it. Source: C5, D5, D6, AD-7. Verify: `federation-shape.test.ts` (replaces the MF-off pin
  in `auth-runtime-deps.test.ts`); e2e.
- **FR-15 — Shared singletons load once.** One map, `config/federation-shared.mjs`, read by both
  builds, shares `react`, `react-dom` and their used subpaths, `react-router`, `@mui/material/`
  (never the bare barrel), `@mui/system`, `@emotion/react`, `@emotion/styled`, `i18next`,
  `react-i18next`, `tsyringe`, `reflect-metadata`, `zustand`, `@vilnacrm/ui-toolkit/`,
  `react-hook-form` and every platform code entry. Every entry is a strict singleton with an
  explicit `requiredVersion`; `react*`, `tsyringe`, `reflect-metadata` and the platform are
  `import: false` in the remote and listed as explicit keys (`@vilnacrm/platform-module/<entry>`,
  from the package's `exports`). Declaring a key does not provide it.
  - **Code entries only (readiness R8 MISSED-6).** A platform code entry is an `exports` key with
    no `*` whose target is not `.json`; a type-only barrel such as `di/types` is one too (RP-23).
    The two catalog pattern keys and the
    `runtime-config/remote-path-cases` fixture key are package files, never share keys: a pattern
    names no single file, and providing the fixture table would put it in the host bundle.

  On the host each platform code entry carries an `import` that is a path request into the
  installed package, `./node_modules/@vilnacrm/platform-module/<exports default target>` (M1 path
  text per RP-8). A path request is force-included with `version` from the installed manifest
  (RP-8 cites `@module-federation/enhanced` 2.9.4, `ProvideSharedPlugin.js` lines 97-102 and
  185-200). That rspack's native share plugin does the same is UNVERIFIED (A29). The package keys
  stay bare because the shell build imports them. The built shell's share scope must hold every
  key the remote marks `import: false`; not `@apollo/client`. The remote bundles no file under
  `node_modules/@vilnacrm/platform-module/`. Source: D5, B5, B10, AD-8, AD-9, M1, RP-8. Verify: unit
  (map, versions, explicit keys, host path imports; the "a platform export lacks a key" check
  scoped to code entries, with must-fail rows for a share key that holds a `*` and one whose target
  is JSON); `make check-remote-contract` on the built shell with a must-fail fixture; composed
  e2e.

- **FR-16 — A version mismatch is a load failure.** The remote does not run, its routes show the
  route error, the shell keeps working. The e2e console gate fails on errors only, so detection
  rests on `strictVersion` throwing in `loadShare`, the `remote-contract` spec and
  `make check-remote-contract`. A values-only bump on Kubernetes is caught earlier, at pod start
  (FR-54). Source: Q-F, KPI-11, AD-8. Verify: must-fail fixture (mismatched build); unit of the
  error mapping.
- **FR-17 — The federation runtime is a production dependency.** `@module-federation/runtime`
  (already in `bun.lock`, same version as the plugin, which aliases it to its bundled runtime) is
  added to `dependencies` and is the only import of the runtime API. It is the only new Module
  Federation production dependency (M2 as narrowed by RP-7); `@module-federation/enhanced` and
  `@module-federation/rsbuild-plugin` stay build-only devDependencies. crm's `dependencies` also
  gain `@vilnacrm/platform-module` by URL, which is FR-51's, not a Module Federation package (RP-7).
  ADR drift, licence, production Trivy and SBOM gates pass with no allowlist change. Source: D5,
  R8, M2, RP-7. Verify: `make lint-licenses`, `make scan-dependencies`, `make sbom`;
  `federation-shape.test.ts`.

### 5.4 Remote build and serving

- **FR-18 — The module builds here as remote `user`**: `remoteEntry.js` and `mf-manifest.json`
  exposing only `./routes` (lazy pages, `shell.userMenu`, `shell.banner`) and `./di` (loading
  `reflect-metadata` first). Source: C7, D1, N5. Verify: unit of the expose map; FR-40.
- **FR-19 — Remote chunking keeps today's auth splitting.** The `authForms*` and `authPageVendors`
  groups move to the remote build; page chunks stay named. Source: research §4, §7.4. Verify:
  retargeted `performance-serving.test.ts`; bundle-size report.
- **FR-20 — Versioned, immutable remote paths.** While the remote is built in this repository
  (D13), the shell images serve it under `/remotes/user/<version>/`. On Kubernetes the crm SWS
  pods serve it from artifact images (FR-55).
  - Every versioned file is `immutable`, the manifest and `remoteEntry.js` included. The header
    comes from exact file lists, never from a glob, and never applies to an error (RP-14).
  - `index.html` and every error response stay `no-cache`.
  - `<version>` is `<semver>-g<sha7>`. `<semver>` is the root `package.json` version; `<sha7>` is
    stamped from a new `SOURCE_SHA` build argument, because `.dockerignore:1` excludes `.git`
    (RP-12). Each published build therefore gets its own directory.
  - **Order.** Story 3.6 serves the build's version directory, which is plain `<semver>` until
    Story 3.17 adds `SOURCE_SHA` and stamps `-g<sha7>`. From Story 3.17 on, an image build with no
    `SOURCE_SHA` fails, and Story 3.17 re-runs the Story 3.6 probe for the stamped name (readiness
    R7-1).
  - The plain-semver rule is withdrawn. The release commit carries `[skip ci]`
    (`.github/workflows/autorelease.yml:3-6`), so published images come from merge commits that
    still carry the previous version (RP-12).
  - After the split, `user-module`'s build stamps the version the same way.

  Source: D13, RP-11, RP-12, RP-14. Verify: `make check-security-headers` `/remotes/` probe;
  bats; a unit test that fails when the served directory's `<semver>` differs from the root
  version or its suffix from `SOURCE_SHA`.

- **FR-21 — A missing file is a 404.** The floor is server-agnostic (RP-14) and is not relaxed:
  - a missing file under `/static/` or `/remotes/` answers 404, asserted on the status code, never
    a 200 shell;
  - a directory URL under `/remotes/user/` (`/remotes/user/`, `/remotes/user/<version>/`) answers
    no listing;
  - every response that serves the shell document carries the document headers and the CSP.

  It is implemented on whichever server is live when Story 3.6 lands: `serve.json` before #417
  S18.1, the SWS TOML after it, with S18.1 carrying it forward (RP-14).
  - **At merge time the floors are in the SWS TOML.** RP-31 merges PR #420 after #417 S18.6 and
    its soak, which follow S18.1. A `serve.json` form exists only on the branch before that
    rebase (RP-14).
  - **Under `serve`, the 404 floor also covers `/static/**`.** Today `serve -s`
    (`Dockerfile:174`) rewrites every missing path, `/static/**` included, to a 200 shell. This
    tightens FR-21; it does not relax it (RP-14).

  #417 S18.1's own acceptance asks `GET /static/missing.js` for 404 (#418 epics.md:45-90, per the
  k8s map, UNVERIFIED here). On SWS 2.44.x `page-fallback` answers a missing `.js` with 200 HTML,
  which fails this FR. The fix is #417's S18.1 decision, taken before S18.1 is implemented, from
  the three options of RP-36; a miss under `/remotes/` answers 404, never the shell document and
  never `immutable`. If none lands, #419 escalates instead of relaxing FR-21 (RP-14, RP-36).
  Source: B12, RP-14, RP-31, RP-36; readiness R4-1, R5-1. Verify: e2e, bats, the
  `security headers` probe on a missing file and on both directory URLs, each with a must-fail
  fixture, against the server that is live.

### 5.5 Routing

- **FR-22 — The shell router is synchronous.** It is built at boot from shell routes; `/`,
  `/forbidden`, `/server-error` and the not-found page never wait on, or fail with, the remote.
  Source: D2, KPI-7. Verify: unit; FR-37.
- **FR-23 — User routes are discovered at navigation**, through `patchRoutesOnNavigation` or an
  equivalent proven against the `*` route. Deep links, back/forward, the post-login redirect and
  `state.focusMain` work as today. Source: D2, C5. Verify: unit; full composed e2e suite.
- **FR-24 — The remote owns its paths.** User `ROUTE_PATHS` move to the remote; the platform keeps
  only the paths platform and shell code link: home (the `ErrorFallback` homepage link, which
  Story 2.10 points at `PLATFORM_ROUTE_PATHS.home` in the new
  `src/platform/routes/platform-route-paths.ts`, RP-25), sign-in (the `ProtectedRoute` redirect)
  and settings (the shell navigation item); the route-coverage gate reads the composed route set.
  Source: Q-E, R9, RP-25. Verify: `make check-e2e-route-coverage` + must-fail fixture.
- **FR-25 — Remote routes keep their error boundaries.** The composer validates the remote contract
  and gives each route its `errorElement` and landmark; a malformed contract is a route error, not
  a crash. Source: D1. Verify: unit of composer and validator; ESLint #116 selectors.
- **FR-26 — A failed remote load is an accessible route error.** On network failure, 404, script
  error or mismatch, user paths render `RouteError` (focused `<h1>`, `role="alert"`, homepage
  link). The page reloads once via `ReloadOnceGuard` only when no session token is held, never
  with one, because the token is memory-only and the shell cannot tell a public user path from an
  undiscovered one (architecture AD-6). Source: AC5, C10, D2. Verify: unit; FR-37.

> Assumption: with the remote down the shell cannot tell a user path from an unknown one, so an
> unknown path shows the route error (KPI-7's "404 renders" = the shell's 404 page works).

### 5.6 Runtime config and discovery

- **FR-27 — `remotes.user` is runtime config** in the zod schema, where the key is optional, the
  container-free source and the container-start render (`scripts/render-app-config.js` today,
  `APP_CONFIG_REMOTE_USER_ENTRY`), which writes it into the inline block. The committed
  `public/index.html` block carries no `remotes` entry (RP-12, FR-29). A contract test holds the
  layers together. The schema is a platform entry, so the contract is split (RP-2): the platform
  owns the flag union, the defaults and the schema; crm owns the committed block, and its contract
  test reads the installed package. In cluster mode `APP_CONFIG_REQUIRE=true` fails a start
  without the entry (RP-11). Source: C6, D6, AC3, RP-2, RP-11, RP-12. Verify:
  `runtime-config-contract.test.ts`.
- **FR-28 — Validated, switchable without a rebuild.** Only
  `/remotes/user/<semver>/mf-manifest.json` passes, where `<semver>` may carry a prerelease such
  as `-g<sha7>`. An absolute URL, another prefix, `..`, a query or a fragment stops the start, and
  a malformed block fails the browser boot. The shell derives `remoteEntry.js` from the path and
  never fetches the manifest at run time; the render reads it. A served tree holding two versions
  (a pod's current and a retained one, RP-11) serves each, and re-rendering to the earlier one
  rolls back. The container-start render carries its own per-segment rule and requires only Node
  built-ins (`fs`, `path`), because the runtime image ships no `node_modules` (`Dockerfile:157-164`;
  today it requires `fs` alone, `scripts/render-app-config.js:26`). The shared
  `remote-path-cases.json` rows drive its unit and bats tests, never its start (readiness R8
  MISSED-5). Source: AC3, D6, B7, AD-10, RP-11. Verify: unit, bats; a unit assertion that the
  render requires nothing but Node built-ins, with a must-fail row.
- **FR-29 — The version is pinned per render**, never a floating "latest" and never a committed
  literal. The render takes it from `APP_CONFIG_REMOTE_USER_ENTRY`. Where that value comes from
  (RP-12):
  - **Committed files and Jest.** The committed `public/index.html` block carries no `remotes`
    entry; the key is optional in the schema. Jest supplies fixture pins. No committed file holds a
    `/remotes/user/<version>/` literal.
  - **Inside PR #420.** crm has no chart until #417 lands. Compose, e2e and the contract check take
    the pin from the remote build on disk: exactly one version directory under
    `dist/remotes/user/`, or the one `APP_CONFIG_REMOTE_USER_ENTRY` names. Several versions with
    none named and no build-recorded version, or a named version that is absent, fail the
    container start (Story 3.2, RP-32).
    - **Before Story 3.6.** The image does not carry the remote yet. Zero versions write no
      `remotes` entry, which the optional schema key allows, so the prod lanes stay green (Story
      3.2; readiness R7 M-1). `APP_CONFIG_REQUIRE=true` still fails a start without the entry
      (FR-27).
    - **From Story 3.6 on.** The image carries the remote, and zero versions fail the container
      start (Story 3.6).
  - **Dev server (Story 3.7).** The rsbuild dev server runs no container-start render, so Story 3.7
    owns its pin: `APP_CONFIG_REMOTE_USER_ENTRY` when set, otherwise the single version the dev
    remote serves behind the `/remotes/user` proxy. The same rule applies: zero versions, or
    several with none named, fail the dev-server start and never fall through to the remote-down
    path, which every user route under `make start` and `make test-e2e ENV=dev` would otherwise
    take (readiness R7-3).
  - **After D13.** The pin comes from the chart values `remotes.user.current`. Until D13 the
    chart leaves it unset and the render selects the build-recorded version (RP-32).

  KPI-1 holds only after the split (D13, RP-12). Source: D6, D13, RP-12; readiness R7-3, R7 M-1.
  Verify: unit, including a must-fail case for a committed literal; bats on fixture trees for one
  and two version directories with and without the variable and for an absent named version; zero
  versions write no entry in Story 3.2's bats and fail in Story 3.6's; Story 3.6's override boot
  in `scripts/ci/check-security-headers.sh` sets `APP_CONFIG_REMOTE_USER_ENTRY` to the built
  version, so the named-version path runs in the real image (readiness R8 MISSED-5);
  `dev-remote-proxy.test.ts` with must-fail cases for zero versions and for two with none named
  (Story 3.7).

> Assumption: a build-stamped `-g<sha7>` cannot be committed, so no test treats a committed value
> as the version. Story 3.7 owns the dev-server pin; how `rsbuild.config.ts` learns the versions
> the dev remote serves is UNVERIFIED until that story pins it with its tests.

- **FR-30 — Preload hints.** The render reads the pinned manifest from the served tree and writes
  same-origin preload links for `remoteEntry.js` and the `./routes` expose into `index.html`; a
  pinned version with no manifest fails the render. It also reads the shell build's
  `federation/initial-load-set.json` and writes one preload link per shared chunk the start-up
  awaits; a missing set file, or one naming a file the tree lacks, fails the render too. On
  Kubernetes the tree comes from the init-container copies, which run before the render (FR-55).
  These disk reads live in the render's `main()` (`scripts/render-app-config.js:153`), and
  `renderAppConfig()` (`:135`) stays a pure string transform, because Story 3.7's dev plugin calls
  it (RP-24). Source: D6, D10, RP-11, RP-24; readiness R3-11, R4-7. Verify: unit, bats; NFR-9.

### 5.7 Localization

- **FR-31 — The remote owns its catalogs**: its 113 eager and 237 lazy keys register on the shared
  `i18next` via `addResourceBundle`, the eager set before the first user-route render; the shell
  catalog keeps shell keys. Source: C8, R6, Q-G. Verify: unit; composed e2e (no `missingKey`).
- **FR-32 — The parity gate is split, not weakened.** `make lint-i18n` checks shell and remote
  catalogs as two sets with every check of today; no end-user key is added. The platform catalogs
  stay in the shell set; from Story 8.5 the generator and the gate read them from the installed
  package (FR-51). Source: C8, KPI-10; readiness R7 M-3. Verify: gate, a must-fail fixture per
  set and one for a missing installed platform catalog.

### 5.8 Notifications module

- **FR-33 — Notifications become the crm module `src/modules/notifications`.** They leave
  `src/modules/user` and stay in crm. They are never part of the user module, the remote,
  `user-module` or `platform-module`, in code or in history (O1, O2, NFR-23).
  - **Shape (RP-1).** `config/{di,tokens}.ts` is the module composition root and keeps the
    `NotificationsRegistrar` class name. `features/notifications/**` moves with `git mv`. The
    module root also holds `package.json` (`@vilnacrm/notifications`, `private`), `README.md` and
    a type-only `index.ts`. These three are written by hand from the generator templates, because
    `make new-module` refuses an existing destination (`plopfile.ts:394`).
  - **Route id** `notifications.notifications`, the generator's `{{module}}.{{feature}}` form
    (RP-1). Tests mirror the source tree; the `di` and `tokens` tests go to `tests/unit/config/`.
  - **Dependency rule (RP-2).** It is an ordinary crm module under `no-cross-module-imports` and
    the public-API contract. Like every crm module it may import shell code (`@/i18n`,
    `ui-app-header`, `shell-slot`). The outlet store `@/lib/notifications` is not shell code at the
    end state: Epic 2 moves it into the platform, and after Story 8.5 the module imports it as
    `@vilnacrm/platform-module/notifications` (RP-2 addendum). ADR-008's "platform plus toolkit
    only" rule binds a module only when it leaves crm, which is out of scope.
  - **Runtime config (RP-2).** `notificationEventsUrl` stays in the platform runtime-config
    schema (`src/config/runtime/app-config-schema.ts:18` today). A change to that setting needs a
    `platform-module` release; that cost is accepted.
  - **Depcruise (RP-3).** `notifications-feature-self-contained` (`.dependency-cruiser.js:605`)
    becomes a strict subset of `no-cross-module-imports` (`:251`) and is deleted. The same change
    moves the rule count pinned in `depcruise-rules.test.ts` from 52 to 51 and updates its fixture
    and the count CLAUDE.md cites. A must-fail probe proves `no-cross-module-imports` catches a
    notifications → user edge and the reverse.
  - **Test and doc ties (RP-4).** `notification-shell.composed.test.tsx` stops importing
    `@auth/stores`; the three notifications e2e specs stop importing the settings page utilities;
    `seed-copy.test.ts` stops reading the settings catalogs. Every doc naming
    `src/modules/user/features/notifications` is re-pointed: SECURITY.md, the runtime, routes,
    app-shell and user READMEs, AGENTS.md, CLAUDE.md and the architecture skill.
  - **History (RP-5).** The `user-module` keep-list excludes both `src/modules/notifications/**` and
    the pre-move `src/modules/user/features/notifications/**`, with every notifications test path
    under either name, and the extraction check asserts they are absent (FR-41, NFR-23).

  The bell, its copy, focus and pixels are unchanged. Source: C1, D8 (amended), O1, O2,
  RP-1–RP-5. Verify: `make lint-deps` with the must-fail probes; the moved tests; visual (zero
  diffs); `make lint-doc-links`; the Story 6.1 history check.

### 5.9 Gates, tooling and test lanes

- **FR-34 — Every gate naming the user module or the notifications feature is rewritten**,
  equally strict, fixture kept: depcruise, ESLint, DI-collaborator and i18n-catalog policies,
  `jest.config.ts`, `rsbuild.config.ts`, `tsconfig.paths.json`, Storybook, `scripts/ci/*` fixtures
  and the research §5 tooling tests. Source: AC8, C9, R8, RP-3. Verify: fixture tests;
  `gate ratchet` without `gate-relaxation`.
- **FR-35 — Coverage and mutation reach the new code where it lives.** Remote source is in crm's
  `collectCoverageFrom` and `scripts/ci/mutation-scope.mjs` while it lives here. Platform source
  is covered there while it is staged under `src/platform/`, and in `platform-module` at the same
  thresholds after Story 8.5 (FR-53). The exclusion list does not grow. The first run after a move
  is cold, because the mutation cache is keyed by path; if a shard nears its kill switch, raise
  `MUTATION_SHARD_TOTAL`, never `timeout-minutes` or `break` (RP-10). Source: C9, RP-10. Verify:
  ratchet, mutation shards.
- **FR-36 — Gate copies stay equal.** A sync check fails when a policy copied to `user-module` or
  `platform-module` differs from crm's (RP-10). Story 2.24 (W23) brings the gate-policy pack and the
  DI policy split forward, because `platform-module` consumes them at bootstrap (RP-6); it ships
  `config/module-shape.json` with the platform block of Story 2.23 (RP-37). Source: AC7,
  D11, RP-6, RP-10. Verify: gate + must-fail fixture (mechanism: Q-B).
- **FR-37 — Remote-failure Playwright spec.** With a seeded session and `/remotes/user/**` aborted,
  404 or 500: `/` renders with header and navigation usable, `/settings` and `/sign-in` show the
  route error with focus on its heading, shell routes are unaffected; three desktop engines. A
  second spec fails the first `remoteEntry.js` load and lets the retry through: the user route
  renders. Source: AC5, C10, KPI-7. Verify: e2e.
- **FR-38 — Composed browser lane.** E2E, visual, a11y, Lighthouse and memlab run against the
  test-harness image serving the shell plus the pinned remote; every existing spec passes. Source:
  D12, C11. Verify: existing CI checks.
- **FR-39 — The shell publishes its test-harness image** to GHCR by digest on each release,
  through whichever pipeline is live: `autorelease.yml` today, `publish.yml` →
  `service-publish.yml` after #418 T18.9.5 (RP-15). Source: D12, B8, N4, RP-15. Verify: workflow
  contract test, bats.
- **FR-40 — Contract tests both ways.** The shell validates the pinned remote's exposes against the
  platform contract types from the installed package; `user-module` runs the same test against the
  pinned shell harness and platform release. Source: N6, N7, D5, RP-8. Verify: integration.

### 5.10 New repository `user-module` (companion pull request)

- **FR-41 — Bootstrap from history.** `VilnaCRM-Org/user-module` (package `@vilnacrm/user-module`,
  O6) is created with `git filter-repo` (module, tests, user-service contracts, codegen, mocks) plus
  copied tooling, through a companion pull request linked from this one. The installer is the
  pinned, checksum-verified one Story 8.1 creates (RP-6). The keep-list excludes
  `src/modules/notifications/**`, `src/modules/user/features/notifications/**` and every
  notifications test path, and the extraction check asserts they are absent (RP-5, NFR-23). The
  file list has no platform path, because `src/platform/` is gone after Story 8.5. Source: N1,
  D11, RP-5, RP-6. Verify: PR link; history check.
- **FR-42 — Same gates, same thresholds**: coverage 100, Stryker `break` 100, depcruise, ESLint
  policy, rca metrics, jscpd, i18n parity, a11y, visual, Lighthouse, supply chain, CodeQL, the
  release train with SLSA and cosign. `user-module` installs the platform from the `platform-module`
  release URL, never from a crm asset (RP-6 phase E). Its browser and contract lanes need the
  shell harness image and the gate-policy pack, which exist only after crm's first release, so the
  companion pull request stays draft until then (W1 shrinks to these two, run summary). Source:
  AC7, N2, KPI-8, RP-6. Verify: `user-module` CI; FR-36.
- **FR-43 — User-service contracts move.** Codegen, pins, `contract-diff`, drift gates, Mockoon and
  Apollo mocks run in `user-module`; crm keeps its copies until the deletion pull request. Source:
  N3, D13. Verify: `user-module` CI.
- **FR-44 — Standalone harness.** `user-module` runs its browser lanes against the shell harness
  image with its build served at `/remotes/user/<version>/`. Under SWS the harness mounts it under
  `/runtime/dist/remotes/user/<version>/` (RP-15). Its dev server proxies that path. Source: N4,
  D12, RP-15. Verify: `user-module` CI.
- **FR-45 — Versioned, signed remote release.** Each `user-module` build publishes a signed,
  digest-pinned artifact image holding only `/remotes/user/<version>/`, through the org
  `service-publish.yml` (RP-11), with `<version>` stamped as in FR-20. A release also carries
  `mf-manifest.json`, an SBOM, provenance, a cosign signature and its own seed scan. Exposed types
  ship in the `platform-module` package (MF `dts` off). Source: N5, N6, D5, D9, RP-11, RP-12.
  Verify: release workflow; admission in the Kubernetes issue (FR-55).

> Assumption: the issue's "minimal host shell" (N4) is the shell's published harness image, not a
> second hand-written host, because D12 settles it so and a second host would drift.

### 5.11 Documentation, ADRs and Kubernetes requirements

- **FR-46 — ADR-007 is revised, and Approved before merge** (D1–D14 as amended by O1–O4, the
  FR-48 outcome, Deciders @kravalg); ADR-008 records option 4 (O3). Both stay Proposed until
  @kravalg approves them and the FR-48 measurement passes (run summary M5); the status flip is the
  last story. The counts ADR-007 cites are split for notifications (O1):
  - **73 shell paths.** 7 are imported only by notifications; the user module without them
    reaches the other 66 (research §1: 73 rows, of which 7 have every importer under
    `features/notifications`).
  - **4 shell files.** All four still import the user module once notifications leave
    (`src/config/dependency-injection-config.ts:7`, `src/routes/registry.ts:2-3`,
    `src/routes/protected-layout.ts:2`, `src/utils/error/error-parser.ts:3`).
  - **Re-check after Epic 1.** This is an audit item, not an open claim. Story 2.4, the first
    story after Epic 1, writes `module-boundary-census.test.ts` with both lists taken from the
    source as it then stands: 3 shell files once it inverts `error-parser.ts`, and the module's
    shell paths. A missing entry fails, and so does an entry with no matching import (epics Story
    2.4 AC 2).

  Source: T1, AC1, O1, O3. Verify: `make lint-adr`, `make lint-docs`; the census test.

- **FR-47 — Docs follow the code.** CLAUDE.md, AGENTS.md, `.github/copilot-instructions.md`,
  SECURITY.md, CONTRIBUTING.md, and the user, notifications, routes and runtime READMEs describe
  the new layout. Source: C9. Verify: `make lint-docs`, `make lint-md`.
- **FR-48 — The measurement is recorded**: federated Lighthouse medians and transfer bytes per
  audited URL against `main`. If a floor fails without a budget raise, fallback C (ADR-007 option
  C) replaces FR-14–FR-30 and the ADR says so: the shell imports the user module's route registry
  and DI registrar at build time instead of through federation, from source in this PR and from
  the `user-module` package after the split (architecture §9). Source: AC4, C11, D10. Verify: PR
  body, ADR, Lighthouse CI.
- **FR-49 — Planning closes**: readiness PASS first; FR/NFR gate PASS on the head. Source: T2,
  AC1, AC9. Verify: readiness report, gate status.
- **FR-50 — Written requirements for the Kubernetes serving issue.** The team lead implements the
  infrastructure outside this pull request (RP-18). The deliverable is crm-infrastructure#62,
  rewritten in place for Kubernetes and linked as a sub-issue of #417 (E18).
  - Story 7.1 commits the requirements doc the issue links. It lists the FR-55 needs, the
    prerequisites below, the promotion and rollback runbook, and the acceptance recipes.
  - Prerequisites, linked in bootstrap-infrastructure: E6 and E8 admitting an artifact-only
    `user-module` image; E7 S7.8 library-chart support for init containers ordered before the render
    init; E3 CloudFront behaviour, if CloudFront stays on (RP-17, RP-18).
  - The owner reopened #62 on 2026-12-08 and rewrote it in place; its AWS scope (bucket layout,
    `routing.js`, `deploy_content.py`, buildspec) is dropped, and crm#430 is closed as a duplicate
    of it (RP-18 as amended). Assumption: crm-infrastructure is archived under E11, so #62 is
    tracked there until the archive and then moves with the program if needed.
  - This pull request changes no chart, values file, deploy workflow or Terraform. The doc names
    no `make` target that does not exist yet in a code span (critique G7).

  Source: I1, AC3, AC6, O4, RP-11, RP-18. Verify: `make lint-md`, `make lint-doc-links`,
  `make lint-doc-references`; one review item per need; linked from the PR.

> Assumption: the doc is committed as `docs/infrastructure/user-remote-kubernetes.md` (the
> architecture may move it), never left as a PR comment.

### 5.12 Platform repository

- **FR-51 — The platform lives in its own repository.** `VilnaCRM-Org/platform-module` (O6, which
  resolves Q-A) holds `@vilnacrm/platform-module`. crm installs it by release URL, and no crm
  release carries a platform tarball (O3, RP-6, RP-7).
  - **Extraction (Story 8.1).** A bootstrap script extracts `src/platform/**` and its tests with a
    pinned, checksum-verified `git filter-repo` installer and applies a reviewed overlay under
    `scripts/platform-module/overlay/`. It keeps the listed pre-move history of platform files, such
    as `src/modules/user/lib/api-errors/**` (Story 2.4), and no notifications-module path (RP-5,
    NFR-23). The overlay manifest's `exports` keys equal the staging map's keys; its targets are
    Story 8.2's (readiness R7 M-2). The overlay's tsconfig, Jest and Storybook configs carry the
    same per-key alias map as crm's staging (FR-1), rebased from `src/platform/` to `src/`, so a
    self-reference such as `@vilnacrm/platform-module/di/container` resolves in `platform-module`'s
    own build, tests and Storybook (readiness R8 MISSED-1). Its ESLint config carries crm's
    `import/internal-regex` (FR-1, RP-22).
    - **crm does not check the overlay as platform-module (RP-24).** crm runs the unit tests that
      read the overlay's data files; its ESLint ignores `scripts/**` (`eslint.config.mjs:622`), and
      the overlay's `.storybook/` is a dot-directory a `**` include skips. The overlay's own tsc,
      ESLint and Storybook pass is first proven by the Story 8.4 companion pull request. crm's
      `tsconfig.json:32-38` `include` takes `scripts/**/*`, so `make lint-tsc` also compiles the
      overlay's other `.ts` files under crm's settings: an extra check, not the platform-module one,
      with no `exclude` added (R-5), as Story 6.1 AC 6 proves for the `user-module` overlay.
    - **The moved tests' closure (round-10 census).** A helper, builder, setup file or Jest
      environment a moved test needs travels in `keep.list` when it imports nothing from the shell
      or a module (`tests/builders/seed.ts`, `tests/jsdom-fetch-environment.cjs`,
      `tests/__mocks__/svg-stub.ts`, `tests/unit/utils/isolated-module.ts`); otherwise the story
      that moves the test rewrites it to a platform-local helper under `tests/**/platform/`. The
      overlay's integration setup starts a platform-local msw server, and its Jest config drops
      crm's shell-logo mapping.
      - The `tests/utils` helpers that import nothing from the shell or a module travel in
        `keep.list` too: `assert-result`, `config-block` and the three a11y files
        (`expect-no-a11y-violations`, `apply-a11y-exceptions`, `axe-config`), so the Story 8.1
        dry run type-checks the moved tests in its own wave. Story 8.3's `test-utils.list` copies
        nothing; it is a closed-set check. `override-runtime-config.ts` imports
        `@playwright/test` and serves crm's e2e harness, so it and its test stay in crm (RP-29).
      - A moved test that resolves from the shell DI aggregator uses the platform-only child
        container `tests/integration/platform/utils/platform-test-container.ts` (Story 2.4;
        Stories 2.5, 2.6, 2.7 and 2.9 extend it); a
        test of the shell composition keeps that half in crm. A moved test that reads crm's
        merged catalog, `@/i18n` or `tests/i18n/test-i18n.ts` reads the platform catalogs instead.
        Story 8.1 AC 6 has must-fail rows for an aggregator and a merged-catalog import (RP-29).
    - **The overlay closes its own configs (round-10 census).** It carries the local modules the
      copied gate configs import (`scripts/ci/mutation-scope.mjs` and
      `scripts/ci/mutation-related-tests.mjs` for `stryker.config.mjs`,
      `config/typed-boundary-policy.js` for `eslint.config.mjs`), its `tsconfig.build.json` and a
      copy of the `*.svg` declaration (RP-26).
      - The copied mutation script reads `tsconfig.paths.json` by name
        (`scripts/ci/mutation-related-tests.mjs:81`, reached from `packMutateShards`,
        `scripts/ci/mutation-scope.mjs:313`). So the overlay ships a `tsconfig.paths.json` with
        the per-key entries, `@tests/*` and `@/platform/*`, which the overlay `tsconfig.json`
        extends, as crm's does (`tsconfig.json:51`); a Story 8.1 AC 5 row requires it (RP-29).
      - It carries `.storybook/svg-url-loader.cjs`, which crm's Storybook SVG rule loads by
        `path.resolve` (`.storybook/main.ts:73`). Story 8.1 AC 7 resolves every literal
        `path.resolve(import.meta.dirname, …)` and `require.resolve(…)` in the overlay configs,
        with a must-fail row, and requires every bare specifier to name an overlay devDependency
        or peer, with must-fail rows for `@apollo/client` and `@playwright/test` (RP-29).
    - **Ambient declarations (RP-26).** `tsc` never emits a hand-written `.d.ts`. Story 2.10 turns
      the MUI augmentation into the type file `src/platform/ui/theme/types/mui-augmentation.ts`
      (`src/platform/types/theme/mui-augmentation.ts` from Story 2.23, RP-37),
      and each platform file that relies on it carries `export type {} from` that file, which the
      emitted `.d.ts` keeps. crm keeps `src/assets/icons/svg.d.ts`; platform-module's copy comes
      from the overlay, never `keep.list` (RP-29, R11-5), at `.ambient/svg.d.ts`, a dot-directory
      crm's `scripts/**/*` include skips, or the two declarations collide (TS2451). The overlay
      `tsconfig.json` and `tsconfig.build.json` include `.ambient/**/*`; that the build's
      `rootDir: src` admits it is UNVERIFIED until Story 8.4 compiles it. Story 8.1 adds an AC: the
      extracted tree type-checks with no file from outside it, with a must-fail row for a missing
      augmentation.
  - **Release (Story 8.2).** tsc per-file ESM output, one api-extractor report per code key and a
    version rule. Autorelease attaches the tarball, `.sha256` and `.sigstore.json` before the
    release is published as immutable, with SLSA provenance, cosign and an SBOM.
    - **Build config (round-10 census).** crm's compiler options cannot emit as they stand
      (`noEmit`, and `allowImportingTsExtensions`, which TypeScript refuses beside an emit, TS5096),
      so the Story 8.1 overlay adds `tsconfig.build.json` with `noEmit: false`,
      `allowImportingTsExtensions: false`, `emitDecoratorMetadata: true`, `declaration: true`,
      `rootDir: src`, `outDir: dist`, an `include` of `src/**/*` without tests or stories,
      `incremental: false` and `types: ["node"]`; Story 8.2 builds with
      `tsc -p tsconfig.build.json`, and Story 8.1 AC 4 has must-fail rows for it.
    - **Package shape (RP-24).** The overlay's build sets `importHelpers: false` (crm's
      `tsconfig.json:29` sets it true), so no emitted file imports `tslib`. The packed manifest has
      no `"type"` field, so a bundler reads the emitted `.js` as `javascript/auto` and accepts the
      extensionless relative specifiers tsc keeps; a must-fail row rejects `"type": "module"`, under
      which rspack resolves `.js` imports fully specified. That crm's rspack builds the installed
      package is UNVERIFIED until Story 8.5's CI build.
    - **API reports (RP-24).** api-extractor 7.60.2 takes one `mainEntryPointFilePath`, so it runs
      once per code key read from the overlay's `config/source-exports.json`, with one committed
      report per key; a code key without a report fails (must-fail row).
  - **Published `exports` targets (Story 8.2).** The staging map points at `.ts` sources whose
    names do not follow the key (`./di` → `di/use-service.ts`), and the tarball holds tsc output,
    so the staging targets are never published. Each published entry keeps its staging target's
    relative path under `./dist/`: `types` is the `.d.ts` file and `default` the `.js` file. A JSON
    entry maps to its copied file. A check fails when a key of the packed manifest does not
    resolve to a file in the tarball (readiness R7 M-2).
  - **Packed-import check (Story 8.2, readiness R8 MISSED-2).** The pack also fails unless every
    import and export specifier in `dist/**/*.js` and `dist/**/*.d.ts` is relative and reaches a
    file in the tarball, or is bare and names a peerDependency or a self-referenced `exports` key.
    A relative specifier `<s>` resolves as the consumers resolve it (RP-24, readiness R9-2): the
    check tries `<s>`, `<s>.js` and `<s>/index.js`, and also `<s>.d.ts` and `<s>/index.d.ts` from
    a declaration file, so an extensionless import passes and an unresolvable one fails. Must-fail
    fixture tarballs hold an `@/x` import, so an alias import that `tsc` left unrewritten never
    reaches an immutable release (FR-1), an unresolvable relative import, and a `tslib` import,
    which is not a peer.
    - **Non-code assets (RP-27).** `tsc` never copies a non-code file, so the packer copies every
      non-code file an emitted `.js` imports relatively (today the footer's `vilna-logo.svg`) to
      the same relative path under `dist/`, and the check resolves such a specifier only as that
      exact file. A bats row fails a tarball whose `.js` imports an SVG the tarball lacks, and a
      positive row passes with it present.
  - **Version line (RP-9, reversed by O7).** It starts at 0.1.0 (tag `v0.1.0`, tarball
    `vilnacrm-platform-module-0.1.0.tgz`) and stays on 0.x until the owner declares its public API
    stable. `user-module` also starts at 0.1.0 under the same rules.
    - While the base version's major is 0, the version check requires at least a minor bump for a
      breaking change (a removed or renamed `exports` key, a narrowed API report, a `type!:`
      header or a `BREAKING CHANGE:` footer), at least a patch bump for a compatible change (an
      added key, a widened report, a `feat` commit) and a patch bump for a `fix` commit.
    - A bump from 0.x to 1.0.0 or above passes only when a commit in the checked range carries the
      git trailer line `Release-As: <head version>` (for example `Release-As: 1.0.0`), the owner's
      declaration that the API is stable; without it the check fails naming the trailer. From
      1.0.0 on the rules are unchanged: breaking is a major, compatible a minor, a fix a patch.
    - Consequence: `requiredVersion` stays `^<installed version>` with `singleton` and
      `strictVersion`, and `^0.1.0` admits only `0.1.x`. On 0.x every minor (breaking) release is
      a coordinated release in which the shell and every remote move together; patches stay host
      first, the shell taking a patch before any remote built on it. The 1.0.0 start existed to
      avoid this, and the owner accepts the cost until the API is stable.
  - **Manifest (RP-7).** `license: CC0-1.0`, public, not `private`. Every third-party import is a
    peerDependency, so crm's scored production closure gains nothing. `make lint-platform-module`
    fails if the install nests a `node_modules`.
    - **`@apollo/client` is not a peer (round-10 census).** Only the remote uses it (ADR-007).
      Story 2.7 replaces the one platform `import type { ApolloError }`
      (`src/services/observability/unseen-failure-reporter.ts:1`) with a platform type file
      behind `./observability/types`, adding no key, and the Story 2.7 AC 2 must-fail fixture,
      which lands with `platform-is-leaf` in Story 2.21, fails an `@apollo/client` type import
      under `src/platform/` (NFR-15).
    - **Peers (readiness R8 MISSED-3).** `@vilnacrm/ui-toolkit`, which the moved `ui-typography`,
      `ui-container` and `ui-breakpoints` seams import, is a peerDependency at the semver range
      `^0.8.0`, matching the 0.8.0 crm installs by URL (`package.json:14`). `platform-module`'s own
      build installs every peer as a devDependency (FR-53).
    - That bun accepts crm's URL-installed 0.8.0 as satisfying the `^0.8.0` peer without nesting
      a second copy is UNVERIFIED; Story 8.5 AC 4 proves it (FR-52).
  - **Switch (Story 8.5).** crm installs the release URL, deletes `src/platform/**` and removes the
    staging aliases. Every `@vilnacrm/platform-module/<entry>` import stays byte-identical.
    - **Specifiers stay valid.** The source-import gate's key rule reads the installed manifest, so
      every specifier crm imports is a key of the installed package (FR-1, RP-21), and
      `make lint-eslint` passes with no import-order edit, because the specifier was internal by
      name from the first key (RP-22).
    - **Platform catalogs.** The same story points the i18n generator and `make lint-i18n` at the
      installed `error-boundary` and `route-fallback` catalogs, because deleting `src/platform/**`
      removes them from the `src/` walk. `make i18n-generate` then leaves
      `src/i18n/localization.json` byte-unchanged, and a missing installed catalog fails
      (readiness R7 M-3; FR-32).
    - **Packed SVG.** crm's svgr rule sets no `exclude` (`rsbuild.config.ts:126-134`), so the
      SVG the packer copies (RP-27) compiles from `node_modules` after the switch.
    - **Jest resolves through `exports`.** No fixed `dist/$1/index.js` mapper: it would miss the
      per-file targets, for example `./di` and `./error-handling`. Jest resolves each entry
      through the installed `exports` map, directly or through a mapper generated from it
      (architecture §3), and a crm tooling test resolves every key under
      `node_modules/@vilnacrm/platform-module/`, with a must-fail row for a key that does not
      resolve (readiness R7 M-2). The installed jest-resolve 30.5.1 passes Jest's conditions to
      `unrs-resolver` (`jest-resolve/build/index.js:166-249`), and `default` is in every
      condition set Jest builds (`jest-runtime/build/index.js:3428-3433`; crm sets
      `customExportConditions: ['']`, `jest.config.ts:74`). That the published `default` targets
      resolve under crm's config is UNVERIFIED until Story 8.5 runs.
  - **Env folding (RP-8).** The package ships its `process.env.NODE_ENV` and `REACT_APP_*` reads
    unfolded, and crm's `source.define` folds them. Story 8.5 proves that a define reaches a
    `node_modules` module, which nobody has checked yet (UNVERIFIED).
  - **Order (RP-6).** PR #420 (issue #419) cannot merge before the first `platform-module` release
    (Story 8.4). Epic 3 federates only against the installed package; it has no staging-folder
    fallback. ADR-007's fallback C (FR-48) is a different fallback and is unchanged.

  Source: O3, O6, O7, RP-6–RP-9, RP-21, RP-22, RP-24, RP-26, RP-27, Q-A; readiness R7 M-2, M-3,
  R9-2. Verify: `platform-module` CI and release; `make lint-lockfile`; `make lint-platform-module`;
  a unit check on the manifest, with a must-fail row for `"type": "module"`; the Story 8.1
  build-config and extracted-tree type-check rows; the Story 8.2 packed-manifest, packed-import
  (non-code asset rows included) and per-key API report checks, each with must-fail fixtures; the
  Story 8.5 `exports`-resolution, key-rule, catalog and env-folding tests.

- **FR-52 — The platform pin is verified and drift is reported.** RP-7:
  - `make lint-platform-module` (offline) and `make update-platform-module` (networked) check the
    installed bytes against a committed `config/platform-module-checksums.json`. They generalise the
    ui-toolkit verifier behind an injected policy and join `make lint` and `CI_LINT_TARGETS`
    (`Makefile:262`).
  - `make lint-platform-module` also fails when the install nests a `node_modules` under the
    package. That is how Story 8.5 AC 4 proves crm's URL-installed toolkit satisfies the platform's
    `^0.8.0` peer without a second copy (FR-51; UNVERIFIED until then, readiness R8 MISSED-3).
  - The verifier keeps the `release.immutable` and asset-digest rules. It adds the cosign
    `--certificate-identity` and OIDC-issuer check that the toolkit pin gets after #418 S20.2, so
    the platform pin is never checked less strictly than the toolkit pin (critique G3). It also
    requires a named list of check runs to be green on the tagged commit.
  - `scripts/ci/check-lockfile-registries.sh` gains a second exact package/URL pair beside the
    toolkit's (`:43-45`). This is a reviewed growth of an allowlist that the gate-ratchet manifest
    does not cover, so ADR-008 records it and a tooling test pins it.
  - Dependabot cannot bump a URL dependency, so a weekly platform-drift job reports newer releases
    through one tracking issue, following the contract-drift pattern. A lookup failure is red.
  - A routine pin bump takes the existing documented ADR escape hatch, as a ui-toolkit bump does.

  Source: RP-7, O3. Verify: bats and unit with must-fail cases (a mutable release, a digest
  mismatch, a wrong signer identity, a red check on the tag, a rogue lockfile URL, a nested
  `node_modules`); the drift job's tests.

- **FR-53 — Gate parity for `platform-module`.** Moving platform code out of crm removes it from
  crm's coverage, mutation, ESLint, depcruise, CodeQL, jscpd, rust-code-analysis and Storybook
  gates, and the ratchet cannot see that (RP-10).
  - `platform-module` runs the same gate set at the same thresholds, from the gate-policy pack.
    Until crm's first release publishes the pack, it is pinned to the PR #420 head SHA and its
    digests.
  - The pack includes a resolved-severity ESLint snapshot compared with no downgrade allowed, the
    paint-path DI-bridge reach rule, and `config/browser-support.json`.
  - Every crm tooling test that reads a platform-bound path as text gains a non-vacuity assertion
    and a `platform-module` counterpart in the same change.
  - Shared test utilities are copied into `platform-module` as a declared, closed set: a helper that
    imports nothing from the shell or a module travels in `keep.list` (the `tests/utils` ones
    included: `assert-result`, `config-block` and the three a11y files), and any other is
    rewritten to a platform-local helper by the story that moves its test (FR-51, round-10
    census, RP-29). Story 8.3's `test-utils.list` is a closed-set check with no copy step.
  - The overlay carries the local modules its gate configs import (`mutation-scope.mjs`,
    `mutation-related-tests.mjs`, `typed-boundary-policy.js`), the `tsconfig.paths.json` the
    copied mutation script reads (`mutation-related-tests.mjs:81`), the Storybook loader
    `.storybook/svg-url-loader.cjs` and the `*.svg` declaration (RP-29), and its Storybook
    `preview` supplies the global decorators, because the moved stories import nothing under
    crm's `.storybook/` (FR-1, RP-28).
  - Its gate tools run at crm's versions. The Story 8.1 overlay manifest declares every tool the
    gates and the build run as a devDependency at the range crm's `package.json` declares, and a
    unit row fails on any difference; it also carries the gate configs, adapted only where a path
    differs, never in a threshold. Story 8.2's build devDependencies are `typescript` and
    `@microsoft/api-extractor` (NFR-22). `platform-module`'s `bun.lock` is created by the install in
    the Story 8.4 companion pull request (readiness R7-2).
  - Its own build, tests and Storybook need the peers installed (readiness R8 MISSED-3). The same
    overlay `devDependencies` list every peer the platform imports at the range crm's
    `dependencies` declare, with `@vilnacrm/ui-toolkit` at crm's exact release URL, and the unit
    row compares them with crm's `dependencies` ∪ `devDependencies`, keeping its must-fail rows.
    `platform-module`'s lockfile gate admits that one toolkit package/URL pair, as crm's does.
  - The overlay configs carry the per-key alias map rebased to `src/` (FR-51, RP-20, readiness R8
    MISSED-1), never a wildcard, and the overlay ESLint config carries crm's `import/internal-regex`
    with the `vilnacrm/platform-module/` branch (RP-22).
  - crm checks only the overlay's data files (FR-51, RP-24), so the Story 8.4 companion pull
    request is the first run of the overlay's `tsc`, ESLint and Storybook, and it must pass there
    before the first release.
  - Its first CI run reports coverage 100 and MSI 100.

  Source: RP-10, RP-20, RP-22, RP-24, RP-28, AC7, AC8; readiness R7-2, R8 MISSED-3. Verify:
  `platform-module` CI; FR-36's sync check; the non-vacuity assertions; the Story 8.1
  devDependency-range unit test against crm's `dependencies` ∪ `devDependencies`.

### 5.13 Shared-version check and Kubernetes serving

- **FR-54 — A shared-version mismatch fails the start.** The container-start render reads the
  pinned remote's `mf-manifest.json` shared `requiredVersion` for every platform code entry
  (FR-15) and singleton key. It fails the start when the shell does not provide a satisfying
  version, or does not provide the key, so a values-only bump cannot ship a runtime singleton
  mismatch (RP-13).
  - **Where the provided versions come from.** The runtime image has no application
    `node_modules`: `serve-base` copies in only `node`, the `serve` tree, four scripts and
    `config/` (`Dockerfile:157-164`).
    So the render reads the provided versions from the shell build's own Module Federation
    manifest, the `shared` entries of `federation/shell-manifest.json` (architecture §7). Those
    entries hold the versions written from the installed manifests (RP-8).
  - **Unverified.** That the rsbuild manifest carries those versions is UNVERIFIED. Story 3.18
    proves it with a fixture (RP-13).
  - **Where it runs.** Story 3.18 implements it in the render that is live,
    `scripts/render-app-config.js` today; #417's renderer carries it forward. Its manifest reads
    live in the render's `main()` (`:153`), as Story 3.11's do (FR-30), and `renderAppConfig()`
    (`:135`) stays a pure string transform, because Story 3.7's dev plugin calls it (RP-24).
  - **No `semver` package (readiness R8 MISSED-5).** The image ships no `semver`, so the range
    comparison lives in the render file, which requires only Node built-ins (FR-28). It accepts
    exact versions and `^`, `~` and `>=`/`<` ranges, and fails closed on any other form.

  Source: RP-8, RP-13, RP-24, KPI-11. Verify: unit and bats with must-fail fixtures (a remote
  manifest that requires a newer platform version than the shell manifest provides, a minor on 0.x
  and a major from 1.0.0; a key the shell does not provide); unit rows for each accepted range form
  and a must-fail row for an unsupported one; the Story 3.18 fixture that proves the shell manifest
  carries the versions.

- **FR-55 — Kubernetes serving of the remote.** crm's SWS pods serve the remote on the same origin,
  behind the same `HTTPRoute` and CSP: no new origin, Service, route rule or CSP source (RP-11).
  - **Artifact.** Each `user-module` build publishes the signed, digest-pinned artifact image of
    FR-45.
  - **Pins.** crm's chart values pin `remotes.user.current {version, digest}` and
    `remotes.user.retained[]`. Five versions are retained, matching CRM-AD-7.
  - **Init copy.** One init container per pinned version copies its tree into
    `/runtime/dist/remotes/user/<version>/`, before the CRM-AD-2 render. The render then runs
    FR-30 and FR-54 and writes `remotes.user`.
  - **Versions.** Each build has its own `<semver>-g<sha7>` directory (FR-20, RP-12). A retained
    version answers 200; only an unknown version answers 404 (RP-12, Story 3.17 AC4 inverted).
  - **Promotion.** A remote bump is a crm values pull request that reaches production as a new
    `deploy/prod` commit through the canary, after `deploy/verify` and `deploy/test-e2e` succeed.
    #417 CRM-NFR-7 covers `/remotes/` as well as `/static/` (RP-33).
  - **Out of scope.** No S3, CloudFront-behaviour, `routing.js`, `deploy_content.py` or buildspec
    work (RP-11).

  #419 builds the in-repo halves: the version stamp (FR-20), the render (FR-27–FR-30, FR-54) and
  the server floors (FR-21). The team lead builds the rest in the Kubernetes issue (FR-50). PR
  #420 merges after the #417 S18.6 origin switch and the end of its 14-day soak, so production
  already runs on Kubernetes when the federated shell reaches it; there is no waiver (RP-16,
  RP-31). Source: O4, RP-11, RP-12, RP-16, RP-31–RP-33, I1, AC3. Verify: the Story 7.1
  doc review; the doc's acceptance recipes, run in the Kubernetes issue.

## 6. Non-functional requirements

Values are those in force at `cb7b54f2a`. Each is a **raise-only floor or a zero ceiling**
(`.claude/react-sdlc.yml` `quality.*`): met, never lowered, narrowed, allowlisted or suppressed.

### 6.1 Quality gates

- **NFR-1 — Coverage 100 %** for statements, branches, functions and lines, unit and integration,
  measured in the repository where the code lives: crm for the shell, the notifications module,
  the staged platform and the remote while each is here; `platform-module` and `user-module` after
  they leave (FR-53, FR-42; profile `coverage_*: 100`).
- **NFR-2 — Mutation 100 %**: Stryker `break` 100, MSI 100 (profile `mutation_msi`); equivalent
  mutants are removed by a simpler program before any annotation; shards grow, timeouts do not.
- **NFR-3 — Zero duplication**: 0 jscpd clones at `minTokens` 70 (profile `jscpd_clones: 0`).
- **NFR-4 — Zero lint and type findings** (profile): ESLint 0 errors, 0 warnings; `tsc` 0 errors;
  markdownlint 0; the class-naming, no-static, type-only and DI gates cover platform and remote.
- **NFR-5 — Zero depcruise violations** (profile); every rule has a must-fail fixture.
- **NFR-6 — Metrics enforced** (profile `metrics_enforced`): `config/metrics-policy.json` hard-fail
  limits unchanged (cyclomatic 10, cognitive 15, ABC 17, function LLOC 10, file LLOC 120, MI 20).
- **NFR-7 — Zero visual diffs** (profile `visual_diffs: 0`); the 991 baselines are not re-recorded.
- **NFR-8 — No suppression**: no `eslint-disable`, `@ts-ignore`, depcruise ignore, allowlist entry,
  skipped or focused test, or added explanatory code comment.

### 6.2 Performance

- **NFR-9 — Lighthouse floors on the federated build**, median of 3, every URL in
  `lighthouse/constants.js`: mobile performance 0.84, accessibility 0.9, best practices 0.9, SEO
  0.9; desktop performance 0.95, accessibility 0.95, best practices 0.95, SEO 0.9.

> Assumption: profile `lighthouse_mobile: 85` exceeds the CI assertion 0.84; neither drops. The
> FR/NFR gate scores against 0.85; D10's fallback C (ADR-007 option C) triggers only on a CI
> assertion failure.

- **NFR-10 — Byte budgets unchanged** (`config/performance-budget.json`, bytes): raw entry 470,000,
  raw asset 400,000, gzip entry 165,000, gzip asset 130,000, Lighthouse script 265,000, total
  480,000, script count warn 25. The two entry budgets are held on the **initial load set**: the
  entry chunks plus every shared-module or remote chunk the host's start-up awaits before the
  entry runs, taken from the build's stats, never from a list of names. So the MF runtime and the
  shared libraries count toward them wherever the build places them, in every production build
  (raw) and in the `bundle size` report (gzip). Remote assets count per asset, and each user
  route's sum (the initial load set, `remoteEntry.js` and that route's chunks) is held to both
  entry budgets, raw and gzip (readiness R4-6). The set itself is checked: its derivation fails
  closed on an empty or incomplete set, and a spec on the built shell proves that the set is
  enough for React to mount and that no listed file is spare (readiness R4-3). The `bundle size`
  workflow's path filter lists every build input, and a tooling test keeps it so (readiness
  R4-4).
- **NFR-11 — Light paint path**: no tsyringe, Apollo or zod on the eager `/sign-in` path; shell
  routes never block on the remote.

### 6.3 Accessibility, security, reliability, observability, maintainability

- **NFR-12 — WCAG 2.1 AA**: jest-axe, route scans and keyboard specs pass in the composed lane and
  `user-module`, the remote-failure route error included; the mandatory a11y verdict is clean.
- **NFR-13 — CSP unchanged.** `config/security-headers.json` keeps every directive and source: no
  `'unsafe-eval'`, no new source, no `getPublicPath`, no `FEDERATION_ALLOW_NEW_FUNCTION`. The rule
  covers whichever server config is live: `serve.json` before #417 S18.1, the SWS TOML after it
  (critique C13, G5; RP-14). At merge time that is the SWS TOML, because RP-31 merges PR #420 after
  S18.6 and its soak, which follow S18.1; a `serve.json` form exists only on the branch before
  that rebase (RP-14). On either server:
  - every response that serves the shell document carries the document headers and the CSP;
  - a missing file under `/static/` or `/remotes/` is a 404 with `no-cache` (FR-21);
  - a directory URL under `/remotes/user/` answers no listing, and `loadPolicy()` refuses a policy
    that would allow one;
  - `immutable` comes only from exact file lists and never applies to an error.

  On `serve` this needs: dropping `serve -s`, a rewrite that leaves `/remotes/**` and `/static/**`
  unrewritten, `directoryListing: false`, and a document rule naming `/404.html` as well as
  `/index.html`, because `serve` answers a miss with `404.html` (readiness R4-1, R5-1). These parts
  belong to the `serve` implementation only (RP-14). Under `serve`, the 404 floor also covers
  `/static/**`, which `serve -s` rewrites to a 200 shell today (`Dockerfile:174`); this tightens
  FR-21 and does not relax it (RP-14). Verify: the `security headers` probe on a missing file
  under `/static/` and `/remotes/` and on two directory URLs, against the server that is live.

  > Assumption (readiness R5-8, accepted warning, `serve` only): `serve` answers a 404 whose
  > request accepts `application/json` with a bare JSON error and no policy header
  > (`serve-handler/src/index.js:476-486`). It is not a document, and browsers do not send that
  > header for a navigation or a script. Readiness re-runs this check against the pinned SWS
  > when S18.1 lands.

- **NFR-14 — Seed gate on both artifacts**: neither the shell bundle nor the remote bundle contains
  a seed identifier (FR-13).
- **NFR-15 — Supply chain**: licence allowlist unchanged; Trivy, gitleaks, SBOM and lockfile
  provenance pass with the MF packages and the `platform-module` URL package in production. The
  package's licence is CC0-1.0, already allowed, and it adds only peerDependencies (FR-51).
  `@vilnacrm/ui-toolkit` is one of them, at `^0.8.0`, which crm's existing URL install is to
  satisfy without a nested copy (UNVERIFIED until Story 8.5 AC 4; FR-52). The lockfile gate's
  second sanctioned URL is FR-52's reviewed entry, not a new allowlist pattern. No emitted file
  imports `tslib`, because the overlay's build sets `importHelpers: false`, and the packed-import
  check fails any bare import that names no peer, with a `tslib` must-fail row (FR-51, RP-24).
  No platform file imports `@apollo/client`, not even as a type, so it is neither a peer nor a
  `platform-module` devDependency; a must-fail fixture fails a type import of it under
  `src/platform/` (FR-51, round-10 census).
- **NFR-16 — The shell survives the remote**: a remote failure costs only user pages. A page chunk
  retry stays one re-import, one reload on public routes, none on protected ones, none for
  registration. A failed remote load reloads once only when no session token is held, never with
  one, because the shell cannot tell a public user path from an undiscovered one (FR-26, AD-6).
- **NFR-17 — No split singletons**: a second strict-singleton copy never runs silently. Every
  platform file that a file outside the platform imports is reached through an `exports` key,
  which is a shared code entry (FR-1, FR-15, RP-23), and the source-import gate's key rule fails
  any `@vilnacrm/platform-module/<k>` that is not a key (RP-21), so no deep import bundles a second
  copy of a DI token module or a platform singleton. The shell's remote loader reaches
  `RemoteLoadError` through its own key, `reliability/remote-load-error`, so the class it throws
  and the class a boundary tests with `instanceof` are one copy (readiness R10-2).
- **NFR-18 — Single, attributable telemetry**: one observability core, one request-id provider and
  one session correlation id across shell and remote; remote errors carry the remote version and
  symbolicate against its source maps; the PII scrubber covers them; an empty DSN stays a no-op.
- **NFR-19 — No gate loosened**: `gate ratchet` passes unlabelled in crm and in `platform-module`;
  the manifest keeps every entry.
- **NFR-20 — Docs and ADR gates**: `make lint-docs` passes; ADR drift in this pull request is met
  by an ADR, not `[no-adr]`. Only a later routine `platform-module` pin bump takes the documented
  escape hatch, as a ui-toolkit bump does (FR-52, RP-7).
- **NFR-21 — Browser matrix unchanged**: `config/browser-support.json`, `polyfill: "off"` and
  `compat/compat` as today; the MF runtime uses only APIs the matrix supports.
- **NFR-22 — Toolchain unchanged**: Node 24, Bun, React 19.3, MUI 9, react-router 7.18. The
  lockfile changes only for the MF reclassification and the single `platform-module` URL dependency.
  `platform-module` builds with tsc per-file ESM output and api-extractor; both live in
  `platform-module` as its devDependencies, and neither becomes a new crm devDependency (crm's own
  `typescript` and `@microsoft/api-extractor` entries, `package.json:133` and `:54`, are
  unchanged). No esbuild: it cannot emit the `design:paramtypes` metadata tsyringe needs (ADR-008
  Context; RP-7, which supersedes D4's esbuild).
- **NFR-23 — No notifications-module path in `user-module` or `platform-module` history.** Such a
  path is one under `src/modules/notifications/**` or the pre-move
  `src/modules/user/features/notifications/**`, a file Story 1.2 moves into the module, or a test
  of any of these (RP-5).
  - **`user-module` (Story 6.1).** The extraction excludes them, and its check asserts that no
    commit of the extracted history carries one.
  - **`platform-module` (Story 8.1).** The extraction takes `src/platform/**`, its tests and the
    listed pre-move history of platform files, such as `src/modules/user/lib/api-errors/**`
    (Story 2.4). It carries no notifications-module path. Its check therefore fails on a
    notifications-module path or an unlisted path, not on every path under `src/modules/`.
  - **Outlet store.** The outlet store `src/lib/notifications` is a platform file (RP-2 addendum),
    not a notifications-module path, so its history stays.
  - The exact `git filter-repo` syntax for the exclusion is UNVERIFIED.

  Source: O1, RP-2, RP-5.

## 7. Traceability

- **Acceptance criteria.** AC1 → FR-46, FR-49 · AC2 → FR-2, FR-6, FR-7 · AC3 → FR-27–FR-29, FR-50,
  FR-55 · AC4 → FR-48, NFR-9–NFR-11 · AC5 → FR-10, FR-26, FR-37, NFR-16 · AC6 → NFR-13, FR-50,
  FR-55 · AC7 → FR-36, FR-42, FR-53 · AC8 → FR-34, FR-35, FR-53, NFR-1–NFR-8, NFR-19 · AC9 →
  FR-49.
- **Tasks.** T1 → FR-46 · T2 → FR-49 · C1 → FR-33 · C2 → FR-1–FR-3, FR-8, FR-51 · C3 → FR-1,
  FR-4, FR-5 · C4 → FR-6 · C5 → FR-14, FR-22, FR-23 · C6 → FR-27, FR-54 · C7 → FR-18 · C8 →
  FR-31, FR-32 · C9 → FR-34, FR-35, FR-47 · C10 → FR-37 · C11 → FR-38, FR-48 · N1 → FR-41 · N2 →
  FR-42 · N3 → FR-43 · N4 → FR-39, FR-44 · N5 → FR-18, FR-45 · N6 → FR-40, FR-45 · N7 → FR-40 ·
  I1 → FR-50, FR-55.
- **Decisions.** D1 → FR-18 · D2 → FR-22–FR-26 · D3 → FR-8–FR-12 · D4 → FR-1–FR-4 (its esbuild
  superseded by RP-7) · D5 → FR-14–FR-17 · D6 → FR-27–FR-30 · D7 superseded by RP-11 · D8
  amended by RP-1, RP-2 → FR-33 · D9 → FR-13 · D10 → FR-48 · D11 → FR-41, FR-51 · D12 → FR-38,
  FR-39 · D13 → §4, FR-29, FR-43 · D14 superseded by RP-18 · Q-A → FR-1, FR-41, FR-51 · Q-E →
  FR-24 · Q-F → FR-16.
- **Owner decisions.** O1, O2 → FR-4, FR-33, FR-46, NFR-23 · O3 → FR-1, FR-15, FR-51–FR-53,
  NFR-22 · O4 → FR-20, FR-21, FR-50, FR-54, FR-55, NFR-13 · O6 → FR-1, FR-41, FR-51 · O7 →
  FR-51.
- **Re-plan decisions.** RP-1, RP-3, RP-4 → FR-33 · RP-2 → FR-4, FR-27, FR-33, NFR-23 · RP-5 →
  FR-33, FR-41, FR-51, NFR-23 · RP-6 → FR-1, FR-36, FR-51 · RP-7 → FR-17, FR-51, FR-52, NFR-15,
  NFR-20, NFR-22 · RP-8 → FR-13, FR-15, FR-51, FR-54 · RP-9 → FR-51 (reversed by O7) · RP-10 →
  FR-35, FR-36, FR-53 · RP-11 → FR-20, FR-45, FR-55 · RP-12 → KPI-1, FR-20, FR-27, FR-29, FR-55 ·
  RP-13 → FR-54 · RP-14 → FR-21, NFR-13 · RP-15 → FR-39, FR-44 · RP-16 → §4, FR-21, FR-55, NFR-13 ·
  RP-17 → §4 · RP-18 → FR-50 · RP-19 → the story IDs below · RP-20 → FR-1, FR-51, FR-53 ·
  RP-21 → FR-1, FR-51, NFR-17 · RP-22 → FR-1, FR-51, FR-53 · RP-23 → FR-1, FR-15, NFR-17 ·
  RP-24 → FR-1, FR-30, FR-51, FR-53, FR-54, NFR-15 · RP-30 → FR-1, FR-27 · RP-31 → §4, FR-21,
  FR-55, NFR-13 · RP-32 → FR-20, FR-29, FR-55 · RP-33 → FR-55 · RP-34, RP-35 → FR-27 · RP-36 →
  FR-21 · RP-37 → FR-1, FR-34, FR-35, FR-53.

**Requirement → stories.** Regenerated on 2026-12-08 from the **FRs/NFRs** line of every story in
the [epics][epics], and amended on 2026-12-09 for the new Story 2.23 and the renumbered Story 2.24
(RP-37). A row lists each story whose line names the requirement, and nothing else.
Story IDs are the allocated IDs (RP-19). Old Stories 5.1–5.4 are "Moved" stubs: 5.1–5.3 to Story
8.2, 5.4 to Story 2.24 (Story 2.23 until the reshape story took that number on 2026-12-09,
RP-37). Story 2.23 is the platform reshape.

| Requirement | Stories                         | Requirement | Stories                  |
| ----------- | ------------------------------- | ----------- | ------------------------ |
| FR-1        | 2.1, 2.5–2.8, 2.10, 2.23, 8.2   | FR-29       | 3.2, 3.6, 3.7, 3.17      |
| FR-2        | 2.9, 2.22, 3.9                  | FR-30       | 3.11                     |
| FR-3        | 2.4                             | FR-31       | 2.22, 3.13               |
| FR-4        | 1.2, 2.7, 2.8, 2.10–2.12, 2.19  | FR-32       | 3.13                     |
| FR-5        | 2.2                             | FR-33       | 1.1, 1.2                 |
| FR-6        | 2.11, 2.12, 2.18, 2.19, 2.21    | FR-34       | 3.16                     |
| FR-7        | 2.4, 2.20, 3.9, 3.10, 3.12      | FR-35       | 3.16                     |
| FR-8        | 2.14, 2.20                      | FR-36       | 2.24, 6.2, 6.7, 8.3      |
| FR-9        | 2.15                            | FR-37       | 3.14                     |
| FR-10       | 2.15                            | FR-38       | 3.10, 3.16               |
| FR-11       | 2.16                            | FR-39       | 5.5, 6.4                 |
| FR-12       | 2.17                            | FR-40       | 3.4, 3.6, 3.15, 5.5, 6.4 |
| FR-13       | 2.5, 2.14, 3.8                  | FR-41       | 6.1, 6.6                 |
| FR-14       | 3.4                             | FR-42       | 6.2                      |
| FR-15       | 2.3, 3.1, 3.4, 3.5              | FR-43       | 6.3                      |
| FR-16       | 2.22, 3.3, 3.4, 3.6, 3.15, 3.18 | FR-44       | 6.4                      |
| FR-17       | 3.3                             | FR-45       | 6.5                      |
| FR-18       | 3.5                             | FR-46       | 7.2, 7.4, 8.2            |
| FR-19       | 3.5, 3.10                       | FR-47       | 7.3                      |
| FR-20       | 3.6, 3.7, 3.17                  | FR-48       | 4.2, 4.3, 7.4            |
| FR-21       | 3.6                             | FR-49       | 7.5                      |
| FR-22       | 3.10                            | FR-50       | 7.1                      |
| FR-23       | 3.10                            | FR-51       | 7.2, 8.1, 8.2, 8.4, 8.5  |
| FR-24       | 2.13                            | FR-52       | 7.2, 8.5                 |
| FR-25       | 3.10                            | FR-53       | 2.23, 2.24, 8.1–8.4      |
| FR-26       | 2.22, 3.3, 3.10                 | FR-54       | 3.18                     |
| FR-27       | 2.22, 3.2                       | FR-55       | 3.6, 3.17, 6.5, 7.1      |
| FR-28       | 2.22, 3.2, 3.11                 |             |                          |

Story 7.5 traces every NFR ("all NFRs") and is left out of the NFR rows.

| Requirement | Stories                                             |
| ----------- | --------------------------------------------------- |
| NFR-1       | 1.1, 2.4, 2.6, 2.12, 2.24, 3.16, 6.2, 8.3, 8.5      |
| NFR-2       | 1.1, 2.4, 2.6, 2.24, 3.16, 6.2, 8.3                 |
| NFR-3       | 1.1, 1.2, 2.10, 2.11, 8.3                           |
| NFR-4       | 1.1, 2.3, 2.21, 2.23, 3.12, 6.1, 8.3                |
| NFR-5       | 1.1, 2.4, 2.13, 2.21, 2.23, 3.12, 6.1, 8.3, 8.5     |
| NFR-6       | 1.1, 8.3                                            |
| NFR-7       | 1.1, 1.2, 2.2, 2.10, 2.11, 2.17–2.19, 3.10, 8.3     |
| NFR-8       | 1.1, 3.16, 8.3                                      |
| NFR-9       | 3.11, 4.2, 4.3                                      |
| NFR-10      | 2.3, 2.23, 3.4, 3.5, 3.13, 4.1                      |
| NFR-11      | 2.9, 2.14, 2.15, 3.10, 3.11                         |
| NFR-12      | 2.10, 2.17, 2.18, 3.10, 3.14, 6.4, 8.3              |
| NFR-13      | 2.22, 3.2, 3.4, 3.6, 3.7, 3.17, 7.1                 |
| NFR-14      | 2.5, 2.14, 3.8, 5.5, 6.5                            |
| NFR-15      | 2.12, 3.3, 5.5, 6.1, 8.2–8.5                        |
| NFR-16      | 2.8, 2.15, 2.20, 3.9–3.11, 3.14, 3.18               |
| NFR-17      | 2.21, 2.22, 3.1, 3.4–3.6, 3.15, 3.18                |
| NFR-18      | 2.6, 2.7, 3.3, 3.11, 6.5, 8.2                       |
| NFR-19      | 1.1, 2.12, 2.23, 2.24, 3.16, 6.2, 6.7, 8.1, 8.3–8.5 |
| NFR-20      | 8.2, 8.3                                            |
| NFR-21      | 3.4, 8.3                                            |
| NFR-22      | 2.1, 3.3, 8.2, 8.5                                  |
| NFR-23      | 6.1, 8.1, 8.4                                       |

**Gaps not closable here.**

1. FR-41–FR-45 and FR-51–FR-53 wait on an org admin creating `user-module` and `platform-module`
   (§4). `platform-module` blocks the merge; `user-module` does not.
2. Production rollback by re-pointing `remotes.user` is proven on the shell image only (FR-28).
   The Kubernetes half is crm-infrastructure#62, a sub-issue of #417 (FR-50, FR-55).
3. FR-48 is decided only by CI Lighthouse; a failure rewrites §5.3–§5.6.
4. FR-21 on SWS depends on #417's S18.1 decision, taken before S18.1 is implemented; if none
   lands, #419 escalates (RP-14, RP-36). The floors must be in the SWS TOML at merge time (RP-14,
   RP-31).

## 8. Conflicts settled by D1–D14, O1–O4 and RP-1–RP-19

Where the issue, ADR-007 or the brief differ, this PRD follows:

- `./routes` + `./di`, no `./user-menu` (D1, FR-18);
- a synchronous router, not one built after the remote loads (D2, FR-22);
- the D4 pipeline shape runs in `platform-module`, not Rslib and not a crm release (D4 amended,
  FR-51); it builds with tsc per-file ESM output and api-extractor, not esbuild (RP-7, NFR-22);
  the issue's "Rslib-built platform package" is superseded;
- `@apollo/client` not shared (D5, FR-15);
- the same SWS pods and `HTTPRoute`, not a second origin, Deployment or `HTTPRoute`, and no AWS
  change (O4, RP-11, FR-55); this supersedes D7's bucket prefix;
- versioned files `immutable` from exact file lists, not ADR-007's `no-cache` manifest (RP-11,
  RP-14, FR-20);
- `git filter-repo`, not the crm template (D11, FR-41, FR-51);
- the shell harness image, not a "minimal host shell" (D12, FR-44);
- notifications as a crm module of their own, not inside the user module until they become one,
  as the issue body says (O1, O2, FR-33);
- 4 shell files and 73 paths, not 5 and 71; of the 73, 7 are notification-only and 66 belong to
  the user module (research §1, FR-46); Story 2.4's census re-checks both after Epic 1;
- all 11 audited Lighthouse URLs, not `/sign-in` and `/sign-up` or the brief's four (NFR-9);
- profile mobile 85 and CI 0.84 both kept (NFR-9).

CLAUDE.md calls the browser matrix "ADR-003", but `docs/adr/003-*` is now the toolchain ADR and no
matrix ADR exists, so NFR-21 anchors on `config/browser-support.json` and the README "Supported
browsers" table.

## 9. Open questions, dependencies, next step

**Open (architecture).** Q-B gate-copy sync (FR-36); Q-C `requiredVersion` for tarball
dependencies (FR-15, FR-54); Q-D MF snapshot pre-seeding versus preload links (FR-30); Q-G when
the remote registers its eager catalog (FR-31); the discovery mechanism and unknown paths while
the remote is down (FR-23, FR-26); remote releases in Sentry (NFR-18); how the Story 3.7 dev
server learns the versions the dev remote serves (FR-29; Story 3.7 owns the pin); whether the
shell's federation manifest carries the provided versions, which Story 3.18's fixture settles
(FR-54, RP-13); whether bun takes crm's URL-installed toolkit 0.8.0 as the platform's `^0.8.0`
peer without nesting a copy, which Story 8.5 AC 4 settles (FR-51, FR-52); whether crm's rspack
builds the installed package's extensionless relative imports, which Story 8.5's CI build settles
(FR-51, RP-24). The platform package's folder is closed by O3 (FR-51).

**Open (owner; the RP assumptions stand until answered).** RP-15 renumbering #418's planned ADR;
RP-11 who opens the values bump, the retention count of 5, and `user-module` previews.

**Answered (owner, 2026-12-10).** O6: each extracted repository and package is named
`<name>-module` (`platform-module`, `user-module`), which supersedes O5's names and answers Q-A.
O7: platform-module starts at 0.1.0 and stays on 0.x until the owner declares its API stable,
which reverses RP-9 (FR-51).

**Answered (owner, 2026-12-08).** RP-18: crm-infrastructure#62 is rewritten in place for
Kubernetes and linked as a sub-issue of #417, not closed; crm#430 is closed as a duplicate of it
(FR-50).

**Answered (owner, 2026-12-09).** RP-16: no, the merge waits for the S18.6 origin switch and its
soak (RP-31). RP-14: #417 decides it before S18.1 (RP-36). The other 2026-12-09 rulings, RP-30
and RP-32–RP-35, and the platform reshape, RP-37 (owner O5), are traced below.

**Dependencies.**

- An org admin creates `VilnaCRM-Org/platform-module` (public, immutable releases, the release App,
  secrets, branch protection) and `VilnaCRM-Org/user-module` (FR-41, FR-51).
- The first `platform-module` release (Story 8.4) before Story 8.5, Epic 3 and the merge (RP-6).
- #417 S18.1: the SWS image and TOML renderer, and the retirement of `serve` (T18.1.3, T18.1.4);
  its S18.1 decision on FR-21, taken before S18.1 is implemented (RP-14, RP-15, RP-36).
- #417 S18.6, the origin switch, its 14-day soak and the Terraform destroy (E11, which T18.6.4
  follows): PR #420 merges after all three, with no waiver (RP-16, RP-31).
- bootstrap-infrastructure prerequisites for the Kubernetes issue: E6 and E8 admitting an
  artifact-only `user-module` image, E7 S7.8 init-container ordering, and E3 if CloudFront stays on
  (RP-18). bootstrap-infrastructure PR #311, which carries org ADR-27 and ADR-28, is open and not
  approved (critique §2).
- The wave-start check against #417 S18.2 and S18.3 for every Epic 2 story that moves a file both
  plans edit (RP-15).

**Next.** The bundle returns to `in-progress`. The architecture, epics and readiness are revised
for O1–O4, then readiness runs again.
