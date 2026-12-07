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
  - .claude/react-sdlc.yml
  - config/performance-budget.json
---

# PRD: the user module as a Module Federation remote

**Author:** pm, autonomous run, 2026-12-07, for [#419](https://github.com/VilnaCRM-Org/crm/issues/419)
on `main` at `cb7b54f2a`. Inputs: the [research][research] (§N, R1–R11, B1–B12), the
[brief][brief] (KPI-1–KPI-12) and the [run summary][run-summary], whose decisions **D1–D14** and
answers **Q-A, Q-E, Q-F** bind this PRD and override [ADR-007][adr-007] where they differ.
Decisions taken here are `> Assumption:`.

**Source legend.** Issue acceptance criteria in issue order: **AC1** ADRs Approved + bundle +
implementation, **AC2** import boundary, **AC3** runtime manifest, no-rebuild deploy, **AC4**
Lighthouse and budgets, **AC5** remote failure, **AC6** CSP, **AC7** new-repository gates, **AC8**
no gate loosened, **AC9** FR/NFR gate. Tasks: **T1** ADRs, **T2** planning; crm tasks **C1**–**C11**
in issue order (C1 notifications … C11 measurement); new-repository tasks **N1**–**N7** (N1 create
… N7 contract tests); **I1** infrastructure handoff. Each FR names its **Source** and its
**Verify** method; "gate" means a `make` target CI runs.

[research]: ./research-user-module-microfrontend-2026-12-07.md
[brief]: ./brief-user-module-microfrontend-2026-12-07.md
[run-summary]: ./run-summary-user-module-microfrontend-2026-12-07.md
[adr-007]: ../../../docs/adr/007-user-module-federated-remote.md

## 1. Executive summary

ADR-001 chose Module Federation; MF 2.9.4 is installed and nothing federates. The user module
(sign-in, sign-up, two-factor, recovery, e-mail confirmation, settings; 710 files) is compiled into
the one CRM bundle. This PRD is the capability contract for the **one pull request** of #419, which
per D13 ends with: notifications extracted into a shell module (D8); a platform layer carved out
with both import cycles inverted (D4); the session split between shell and remote (D3); a
synchronous shell router that discovers user routes at navigation (D2); the module built **from
this repository** as remote `user`, served by the shell image under `/remotes/user/<version>/` and
found through runtime config with preload hints (D1, D5–D7); a composed browser lane (D12); the new
repository bootstrapped by a companion pull request (D11); a written infrastructure handoff (D14);
ADR-007 revised and Approved. An end user sees no difference in routes, copy, focus or pixels.
Project type: brownfield React 19 SPA; a build and delivery topology change, no new feature.

> Assumption: BMAD steps 5 (domain) and 6 (innovation) ran and add nothing: no regulated domain,
> and federating along the Approved ADR-001 is not an innovation.

## 2. Success criteria

| KPI    | Target                                                              | Proven by     |
| ------ | ------------------------------------------------------------------- | ------------- |
| KPI-1  | A new remote version needs no shell rebuild                         | FR-28         |
| KPI-2  | Rollback re-renders to the previous version; versions never deleted | FR-28, FR-50  |
| KPI-3  | `src/modules/user` imports outside itself, platform, toolkit: 0     | FR-6          |
| KPI-4  | Shell → module imports outside the federation loader: 0 (now 4)     | FR-7          |
| KPI-5  | Lighthouse floors on every audited URL, federated build             | NFR-9         |
| KPI-6  | Edits to `config/performance-budget.json` or a floor: 0             | NFR-9, NFR-10 |
| KPI-7  | Remote down: shell routes render; user routes show the route error  | FR-22, FR-37  |
| KPI-8  | crm and `crm-user` gate thresholds equal                            | FR-36, FR-42  |
| KPI-9  | CSP `script-src` / `connect-src` sources added: 0                   | NFR-13        |
| KPI-10 | Changed visual baselines and new end-user i18n keys: 0              | NFR-7, FR-32  |
| KPI-11 | A singleton mismatch fails the composed e2e as a thrown load error  | FR-16         |
| KPI-12 | The remote artifact passes its own preloaded-auth seed scan         | FR-13         |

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
- **J4 — Team lead deploys and rolls back.** Version `N+1` is published under `/remotes/user/N+1/`;
  `index.html` is re-rendered with `APP_CONFIG_REMOTE_USER_ENTRY` pointing at it and invalidated.
  Rollback re-renders to `N`, never deleted. No shell rebuild, no CSP change. (FR-27–FR-30, FR-50)
- **J5 — A mismatched remote** fails to load in the composed lane: the strict singleton throws,
  its routes show the route error, the `remote-contract` spec fails, and it is not promoted. (FR-16)

## 4. Scope

**In:** FR-1–FR-50. **Out:** deleting `src/modules/user` (a later pull request after the remote's
first production release, D13); any crm-infrastructure pull request (D14); other modules, or
notifications as a remote (D8); RBAC (#114); toolkit fixes tk#191–#199; new features, copy, visuals.

> Assumption: the companion repository needs an org admin first (D11). If `crm-user` does not exist
> when this pull request is otherwise ready, FR-41–FR-45 ship as a ready-to-push branch plus the
> bootstrap script, linked from this pull request, and the PR body says so.

## 5. Functional requirements

### 5.1 Platform layer

- **FR-1 — One versioned platform package.** Shell and remote install `@vilnacrm/crm-platform`:
  observability, the HTTPS client and deadline, resilience, error handling, security events, the
  locale formatter, runtime config, connectivity, the chunk loaders, `useService` and its container
  holder (two entries, `di` and `di/container`), route-contract and session types, the lazy
  catalog loader and a `ui` entry, built with the ui-toolkit pipeline (esbuild, tsc,
  api-extractor, tarball, sha256 digests checked offline).
  Source: C2, C3, D4, Q-A. Verify: gate (pack + digest check), API report, unit.

> Assumption: here the package is a crm workspace released as a crm release asset, installed by
> `crm-user` by tarball URL plus digests like ui-toolkit; D4 fixes the pipeline, not the folder.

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
  with no shell consumer move to the remote; shell-shared seams the toolkit cannot take yet ship
  once, from the platform `ui` entry. The rule (D4): a file is platform only when, at the end
  state, a shell file (the notifications module counts as shell) or another platform file imports
  it. So `use-abortable-submit`, `use-submit-retry`, `use-once-callback`, `use-arrival-notice`,
  `use-connectivity`, `ui-form-field`, `ui-form-input-field`, `ui-link-button` and
  `ui-offline-notice` move into the module, and `ui-notification-outlet` stays a platform `ui`
  entry because notifications-module stories import it (architecture §4 table). Source: D4, R7,
  R11. Verify: depcruise; `make lint-dup`; the census test of the platform entries' importers.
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
- **FR-13 — The preloaded-auth seed never leaves shell source.** `make check-auth-seed-gate` also
  scans the remote's emitted bundle, with an opted-in control so it cannot pass vacuously. Source:
  D9, KPI-12. Verify: gate, `preloaded-auth-seed-gate.test.ts`.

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
  `react-hook-form` and every platform entry. Every entry is a strict singleton with an explicit
  `requiredVersion`; `react*`, `tsyringe`, `reflect-metadata` and the platform are `import: false`
  in the remote and listed as explicit keys (the platform's from its `package.json` exports).
  Declaring a key does not provide it: on the host each platform key carries an `import` that is a
  path request to its source file (`./src/platform/<exports target>`), which the build
  force-includes, and the package keys stay bare because the shell build imports them. The built
  shell's share scope must hold every key the remote marks `import: false`; not `@apollo/client`.
  Source: D5, B5, B10, AD-8, AD-9, M1. Verify: unit (map, versions, explicit keys, host path
  imports); `make check-remote-contract` on the built shell with a must-fail fixture; composed
  e2e.
- **FR-16 — A version mismatch is a load failure.** The remote does not run, its routes show the
  route error, the shell keeps working. The e2e console gate fails on errors only, so detection
  rests on `strictVersion` throwing in `loadShare`, the `remote-contract` spec and
  `make check-remote-contract`. Source: Q-F, KPI-11, AD-8. Verify: must-fail fixture (mismatched
  build); unit of the error mapping.
- **FR-17 — The federation runtime is a production dependency.** `@module-federation/runtime`
  (already in `bun.lock`, same version as the plugin, which aliases it to its bundled runtime) is
  added to `dependencies` and is the only import of the runtime API; `@module-federation/enhanced`
  and `@module-federation/rsbuild-plugin` stay build-only devDependencies. ADR drift, licence,
  production Trivy and SBOM gates pass with no allowlist change. Source: D5, R8, M2. Verify:
  `make lint-licenses`, `make scan-dependencies`, `make sbom`; `federation-shape.test.ts`.

### 5.4 Remote build and serving

- **FR-18 — The module builds here as remote `user`**: `remoteEntry.js` and `mf-manifest.json`
  exposing only `./routes` (lazy pages, `shell.userMenu`, `shell.banner`) and `./di` (loading
  `reflect-metadata` first). Source: C7, D1, N5. Verify: unit of the expose map; FR-40.
- **FR-19 — Remote chunking keeps today's auth splitting.** The `authForms*` and `authPageVendors`
  groups move to the remote build; page chunks stay named. Source: research §4, §7.4. Verify:
  retargeted `performance-serving.test.ts`; bundle-size report.
- **FR-20 — The shell images serve the remote** under `/remotes/user/<version>/`, every versioned
  file immutable, manifest and `remoteEntry.js` included; `index.html` stays `no-cache`. While the
  remote is built in this repository `<version>` is the crm release version (the root
  `package.json` `version`, also stamped into `src/modules/user/package.json` and the MF
  manifest), which the release train bumps on every release, so each released build gets a new
  immutable path; after the split `crm-user`'s release train owns it. Source: D7, D13. Verify:
  `make check-security-headers` `/remotes/` probe; bats; a unit test that fails when the served
  path version and the root version differ.
- **FR-21 — A missing remote file is a 404**, as on CloudFront, asserted on the status code (the
  local 404 body is `404.html`, a byte copy of the shell). Because that body is a bootable
  document, it carries the same document headers and CSP as `/index.html`: the header policy
  names both documents, and the `security headers` probe asserts the full set on a missing
  `/remotes/user/<version>/…` file, with a must-fail fixture. A directory URL under
  `/remotes/user/` is a 404 with the same document as well, never a file listing: the policy
  sets `directoryListing: false`, and the probe fetches `/remotes/user/` and
  `/remotes/user/<version>/` with a must-fail fixture that answers with a listing. Source: D7,
  B12; readiness R4-1, R5-1. Verify: e2e, bats, the CI probe.

### 5.5 Routing

- **FR-22 — The shell router is synchronous.** It is built at boot from shell routes; `/`,
  `/forbidden`, `/server-error` and the not-found page never wait on, or fail with, the remote.
  Source: D2, KPI-7. Verify: unit; FR-37.
- **FR-23 — User routes are discovered at navigation**, through `patchRoutesOnNavigation` or an
  equivalent proven against the `*` route. Deep links, back/forward, the post-login redirect and
  `state.focusMain` work as today. Source: D2, C5. Verify: unit; full composed e2e suite.
- **FR-24 — The remote owns its paths.** User `ROUTE_PATHS` move to the remote; the platform keeps
  only the paths shell code links: sign-in (the `ProtectedRoute` redirect) and settings (the shell
  navigation item); the route-coverage gate reads the composed
  route set. Source: Q-E, R9. Verify: `make check-e2e-route-coverage` + must-fail fixture.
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

- **FR-27 — `remotes.user` is runtime config** in the zod schema, the container-free source, the
  committed `public/index.html` block and `render-app-config.js` (`APP_CONFIG_REMOTE_USER_ENTRY`),
  held together by a contract test. Source: C6, D6, AC3. Verify: `runtime-config-contract.test.ts`.
- **FR-28 — Validated, switchable without a rebuild.** Only `/remotes/user/<semver>/mf-manifest.json`
  passes; an absolute URL, other prefix, `..`, query or fragment stops the container start, and a
  malformed block fails the browser boot. The shell derives `remoteEntry.js` from the path and
  never fetches the manifest at run time; the renderer reads it. One image rendered with two
  versions serves each; re-rendering to the earlier one rolls back. Source: AC3, D6, B7, AD-10.
  Verify: unit, bats.
- **FR-29 — The version is pinned per render**, never a floating "latest". The committed default
  in `public/index.html` is the root `package.json` version, and the release commit moves both
  together. Source: D6. Verify: unit (pin equals root version); release-train bats.
- **FR-30 — Preload hints.** The render reads the pinned manifest from the served tree and writes
  same-origin preload links for `remoteEntry.js` and the `./routes` expose into `index.html`; a
  pinned version with no manifest fails the render. It also reads the shell build's
  `federation/initial-load-set.json` and writes one preload link per shared chunk the start-up
  awaits; a missing set file, or one naming a file the tree lacks, fails the render too. Source:
  D6, D10; readiness R3-11, R4-7. Verify: unit, bats; NFR-9.

### 5.7 Localization

- **FR-31 — The remote owns its catalogs**: its 113 eager and 237 lazy keys register on the shared
  `i18next` via `addResourceBundle`, the eager set before the first user-route render; the shell
  catalog keeps shell keys. Source: C8, R6, Q-G. Verify: unit; composed e2e (no `missingKey`).
- **FR-32 — The parity gate is split, not weakened.** `make lint-i18n` checks shell and remote
  catalogs as two sets with every check of today; no end-user key is added. Source: C8, KPI-10.
  Verify: gate, a must-fail fixture per set.

### 5.8 Notifications extraction

- **FR-33 — Notifications become shell module `src/modules/notifications`** (own DI root, barrel,
  README, route id `notifications`, notification-only hooks and components), unchanged, not in the
  remote. Source: C1, D8. Verify: moved tests, visual, `notifications-module-self-contained`.

### 5.9 Gates, tooling and test lanes

- **FR-34 — Every gate naming the user module is rewritten**, equally strict, fixture kept:
  depcruise, ESLint, DI-collaborator and i18n-catalog policies, `jest.config.ts`, `rsbuild.config.ts`,
  `tsconfig.paths.json`, Storybook, `scripts/ci/*` fixtures and the research §5 tooling tests.
  Source: AC8, C9, R8. Verify: fixture tests; `gate ratchet` without `gate-relaxation`.
- **FR-35 — Coverage and mutation reach the new code.** Platform and remote source are in
  `collectCoverageFrom` and `scripts/ci/mutation-scope.mjs`; the exclusion list does not grow.
  Source: C9. Verify: ratchet, mutation shards.
- **FR-36 — Gate copies stay equal.** A sync check fails when a policy copied to `crm-user` differs
  from crm's. Source: AC7, D11. Verify: gate + must-fail fixture (mechanism: Q-B).
- **FR-37 — Remote-failure Playwright spec.** With a seeded session and `/remotes/user/**` aborted,
  404 or 500: `/` renders with header and navigation usable, `/settings` and `/sign-in` show the
  route error with focus on its heading, shell routes are unaffected; three desktop engines. A
  second spec fails the first `remoteEntry.js` load and lets the retry through: the user route
  renders. Source: AC5, C10, KPI-7. Verify: e2e.
- **FR-38 — Composed browser lane.** E2E, visual, a11y, Lighthouse and memlab run against the
  test-harness image serving the shell plus the pinned remote; every existing spec passes. Source:
  D12, C11. Verify: existing CI checks.
- **FR-39 — The shell publishes its test-harness image** to GHCR by digest on each release.
  Source: D12, B8, N4. Verify: workflow contract test, bats.
- **FR-40 — Contract tests both ways.** The shell validates the pinned remote's exposes against the
  platform contract types; `crm-user` runs the same test against the pinned shell harness and
  platform. Source: N6, N7, D5. Verify: integration.

### 5.10 New repository (companion pull request)

- **FR-41 — Bootstrap from history.** `VilnaCRM-Org/crm-user` (provisional, Q-A) is created with
  `git filter-repo` (module, tests, user-service contracts, codegen, mocks) plus copied tooling,
  through a companion pull request linked from this one. Source: N1, D11. Verify: PR link; history.
- **FR-42 — Same gates, same thresholds**: coverage 100, Stryker `break` 100, depcruise, ESLint
  policy, rca metrics, jscpd, i18n parity, a11y, visual, Lighthouse, supply chain, CodeQL, the
  release train with SLSA and cosign. Source: AC7, N2, KPI-8. Verify: `crm-user` CI; FR-36.
  Its browser and contract lanes need crm release assets (platform tarball, harness image, gate
  policies) that exist only after this pull request merges, so the companion pull request stays
  draft and its CI turns green after crm's first release (run summary W1).
- **FR-43 — User-service contracts move.** Codegen, pins, `contract-diff`, drift gates, Mockoon and
  Apollo mocks run in `crm-user`; crm keeps its copies until the deletion pull request. Source: N3,
  D13. Verify: `crm-user` CI.
- **FR-44 — Standalone harness.** `crm-user` runs its browser lanes against the shell harness image
  with its build at `/remotes/user/<version>/`; its dev server proxies that path. Source: N4, D12.
  Verify: `crm-user` CI.
- **FR-45 — Versioned release** of an artifact for `/remotes/user/<version>/` with
  `mf-manifest.json`, SBOM, provenance, cosign signature and its own seed scan; exposed types ship
  in the platform package (MF `dts` off). Source: N5, N6, D5, D9. Verify: release workflow.

> Assumption: the issue's "minimal host shell" (N4) is the shell's published harness image, not a
> second hand-written host, because D12 settles it so and a second host would drift.

### 5.11 Documentation, ADRs and infrastructure handoff

- **FR-46 — ADR-007 is revised, and Approved before merge** (D1–D14, 4 shell files and 73 paths,
  the FR-48 outcome, Deciders @kravalg); ADR-008 records the platform package. Both stay Proposed
  until @kravalg approves them and the FR-48 measurement passes (run summary M5); the status flip is
  the last story. Source: T1, AC1. Verify: `make lint-adr`, `make lint-docs`.
- **FR-47 — Docs follow the code.** CLAUDE.md, AGENTS.md, `.github/copilot-instructions.md`,
  SECURITY.md, CONTRIBUTING.md, and the user, notifications, routes, runtime and platform READMEs
  describe the new layout. Source: C9. Verify: `make lint-docs`, `make lint-md`.
- **FR-48 — The measurement is recorded**: federated Lighthouse medians and transfer bytes per
  audited URL against `main`. If a floor fails without a budget raise, fallback C (ADR-007 option
  C) replaces FR-14–FR-30 and the ADR says so: the shell imports the user module's route registry
  and DI registrar at build time instead of through federation, from source in this PR and from
  the `crm-user` package after the split (architecture §9). Source: AC4, C11, D10. Verify: PR
  body, ADR, Lighthouse CI.
- **FR-49 — Planning closes**: readiness PASS first; FR/NFR gate PASS on the head. Source: T2,
  AC1, AC9. Verify: readiness report, gate status.
- **FR-50 — A written handoff for the team lead** lists what crm-infrastructure needs: a
  `remotes/user/<version>/` prefix in both blue/green buckets, no third origin; `/remotes` reserved
  in `routing.js` with tests (a missing chunk is a 404); immutable versioned caching set by a remote
  deploy that writes both pairs and never deletes; `APP_CONFIG_REMOTE_USER_ENTRY` and the manifest
  available to the render step; the sandbox; the rollback runbook; `headers.tf` CSP unchanged;
  acceptance checks. No crm-infrastructure PR is opened. Source: I1, D7, D14, AC3, AC6. Verify:
  `make lint-md`, `make lint-doc-links`, one review item per need; linked from the PR.

> Assumption: the handoff is committed as `docs/infrastructure/user-remote-handoff.md` (the
> architecture may move it), never left as a PR comment.

## 6. Non-functional requirements

Values are those in force at `cb7b54f2a`. Each is a **raise-only floor or a zero ceiling**
(`.claude/react-sdlc.yml` `quality.*`): met, never lowered, narrowed, allowlisted or suppressed.

### 6.1 Quality gates

- **NFR-1 — Coverage 100 %** for statements, branches, functions and lines, unit and integration,
  platform and remote code included (profile `coverage_*: 100`).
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
  `crm-user`, the remote-failure route error included; the mandatory a11y verdict is clean.
- **NFR-13 — CSP unchanged** in `config/security-headers.json` and `serve.json`: no `'unsafe-eval'`,
  no new source, no `getPublicPath`, no `FEDERATION_ALLOW_NEW_FUNCTION`; `headers.tf` untouched.
  Every document the server emits carries it. Dropping `serve -s` exposes two kinds of response
  under `/remotes/**` that `-s` used to rewrite to the shell. A missing remote file is answered
  with `404.html`, so the document rule covers `/404.html` as well as `/index.html`, with the same
  headers and `no-cache` (readiness R4-1). A directory under `/remotes/user/` would be answered
  with a file listing that carries no header, so the policy sets `directoryListing: false`,
  `loadPolicy()` refuses a policy without it, and a directory becomes the same 404 (readiness
  R5-1). Verify: the `security headers` probe on a missing file and on two directory URLs.

  > Assumption (readiness R5-8, accepted warning): `serve` answers a 404 whose request accepts
  > `application/json` with a bare JSON error and no policy header
  > (`serve-handler/src/index.js:476-486`). It is not a document, browsers do not send that
  > header for a navigation or a script, and no `serve.json` key changes it.

- **NFR-14 — Seed gate on both artifacts**: neither the shell bundle nor the remote bundle contains
  a seed identifier (FR-13).
- **NFR-15 — Supply chain**: licence allowlist unchanged; Trivy, gitleaks, SBOM and lockfile
  provenance pass with the MF packages and the digest-pinned platform tarball in production.
- **NFR-16 — The shell survives the remote**: a remote failure costs only user pages; chunk retry
  stays one re-import, one reload on public routes, none on protected ones, none for registration.
- **NFR-17 — No split singletons**: a second strict-singleton copy never runs silently.
- **NFR-18 — Single, attributable telemetry**: one observability core, one request-id provider and
  one session correlation id across shell and remote; remote errors carry the remote version and
  symbolicate against its source maps; the PII scrubber covers them; an empty DSN stays a no-op.
- **NFR-19 — No gate loosened**: `gate ratchet` passes unlabelled; the manifest keeps every entry.
- **NFR-20 — Docs and ADR gates**: `make lint-docs` passes; ADR drift is met by an ADR, not `[no-adr]`.
- **NFR-21 — Browser matrix unchanged**: `config/browser-support.json`, `polyfill: "off"` and
  `compat/compat` as today; the MF runtime uses only APIs the matrix supports.
- **NFR-22 — Toolchain unchanged**: Node 24, Bun, React 19.3, MUI 9, react-router 7.18; the
  lockfile changes only for the MF reclassification and the platform package.

## 7. Traceability

- **Acceptance criteria.** AC1 → FR-46, FR-49 · AC2 → FR-2, FR-6, FR-7 · AC3 → FR-27–FR-29, FR-50
  · AC4 → FR-48, NFR-9–NFR-11 · AC5 → FR-10, FR-26, FR-37, NFR-16 · AC6 → NFR-13, FR-50 · AC7 →
  FR-36, FR-42 · AC8 → FR-34, FR-35, NFR-1–NFR-8, NFR-19 · AC9 → FR-49.
- **Tasks.** T1 → FR-46 · T2 → FR-49 · C1 → FR-33 · C2 → FR-1–FR-3, FR-8 · C3 → FR-1, FR-4, FR-5
  · C4 → FR-6 · C5 → FR-14, FR-22, FR-23 · C6 → FR-27 · C7 → FR-18 · C8 → FR-31, FR-32 · C9 →
  FR-34, FR-35, FR-47 · C10 → FR-37 · C11 → FR-38, FR-48 · N1 → FR-41 · N2 → FR-42 · N3 → FR-43
  · N4 → FR-39, FR-44 · N5 → FR-18, FR-45 · N6 → FR-40, FR-45 · N7 → FR-40 · I1 → FR-50.
- **Decisions.** D1 → FR-18 · D2 → FR-22–FR-26 · D3 → FR-8–FR-12 · D4 → FR-1–FR-4 · D5 →
  FR-14–FR-17 · D6 → FR-27–FR-30 · D7 → FR-20, FR-21 · D8 → FR-33 · D9 → FR-13 · D10 → FR-48 ·
  D11 → FR-41 · D12 → FR-38, FR-39 · D13 → §4, FR-43 · D14 → FR-50 · Q-A → FR-1, FR-41 · Q-E →
  FR-24 · Q-F → FR-16.

**Gaps not closable here.** (1) FR-41–FR-45 wait on an org admin (§4). (2) Production rollback by
re-pointing `remotes.user` is proven on the shell image only (FR-28); the CloudFront half is the
team lead's (FR-50). (3) FR-48 is decided only by CI Lighthouse; a failure rewrites §5.3–§5.6.

## 8. Conflicts settled by D1–D14

Where the issue, ADR-007 or the brief differ, this PRD follows: `./routes` + `./di`, no
`./user-menu` (D1, FR-18); a synchronous router, not one built after the remote loads (D2, FR-22);
the ui-toolkit pipeline, not Rslib (D4, FR-1); `@apollo/client` not shared (D5, FR-15); a bucket
prefix, not a second CloudFront origin (D7, FR-50); an immutable versioned manifest, not ADR-007's
`no-cache` one (D7, FR-20); `git filter-repo`, not the crm template (D11, FR-41); the shell
harness image, not a "minimal host shell" (D12, FR-44); 4 shell files and 73 paths, not 5 and 71
(FR-46); all 11 audited Lighthouse URLs, not `/sign-in` and `/sign-up` or the brief's four
(NFR-9); profile mobile 85 and CI 0.84 both kept (NFR-9). CLAUDE.md calls the browser matrix
"ADR-003", but `docs/adr/003-*` is now the toolchain ADR and no matrix ADR exists, so NFR-21
anchors on `config/browser-support.json` and the README "Supported browsers" table.

## 9. Open questions, dependencies, next step

Architecture: Q-B gate-copy sync (FR-36); Q-C `requiredVersion` for tarball and workspace
dependencies (FR-15); Q-D MF snapshot pre-seeding versus preload links (FR-30); Q-G when the
remote registers its eager catalog (FR-31); the platform package's folder (FR-1); the discovery
mechanism and unknown paths while the remote is down (FR-23, FR-26); remote releases in Sentry
(NFR-18). Org admin: `crm-user`, secrets, branch protection, required checks (FR-41). Team lead:
the FR-50 change, after this pull request. ui-toolkit: no release needed (D4). Next:
`create-architecture` answers these, then epics and readiness.
