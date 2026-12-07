---
status: complete
workflowType: autonomous-planning
project_name: crm
date: 2026-12-07
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
inputDocuments:
  - docs/adr/007-user-module-federated-remote.md
---

# Run summary: the user module as a Module Federation remote in its own repository

## Task framing

Issue [#419](https://github.com/VilnaCRM-Org/crm/issues/419) asks for the user module
(`src/modules/user`: sign-in, sign-up, two-factor, password recovery, e-mail confirmation,
settings, and for now notifications) to become a real microfrontend: its own repository, build
and deployment, loaded by the CRM shell at runtime through Module Federation, as ADR-001 chose.

The work lands in this repository as one pull request carrying the ADRs, this planning bundle and
the implementation. The new repository and crm-infrastructure get companion pull requests that
this one links.

ADR-007 (`docs/adr/007-user-module-federated-remote.md`, Proposed) is the starting decision
record: a route-contract remote, the session core kept with the shell in a platform layer, shared
code moved into `@vilnacrm/ui-toolkit` and a new platform package, runtime discovery through
`app-runtime-config`, same-origin hosting under `/remotes/user/<version>/`, notifications
extracted first, and a build-time package as the fallback if `/sign-in` cannot stay inside the
Lighthouse floors.

Baseline: `main` at `cb7b54f2a`, checked out on branch `feat/419-user-module-microfrontend` in
`crm-worktrees/user-microfrontend-adr`.

This bundle is planning only. It writes no production code.

## Bundle

- Directory: `specs/user-module-microfrontend/planning-artifacts/`
- Naming: `<type>-user-module-microfrontend-2026-12-07.md`

## Surrogate decisions after research

The research contradicted ADR-007 in several places. As the user surrogate, the main agent
settles them here; every later artifact must honour them, and ADR-007 is revised to match before
the pull request.

| #   | Decision                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------- |
| D1  | Route-contract remote exposing `./routes` and `./di` only; the user menu travels in `shell.userMenu` |
| D2  | Shell routes render without the remote; user routes are discovered at navigation time                |
| D3  | Session split: shell owns token, gate, expiry timer; remote supplies renewer and sign-out            |
| D4  | Platform package follows the ui-toolkit pipeline; DI holder and error classes inverted into it       |
| D5  | Shared singletons amended; `shareStrategy: 'loaded-first'`; no `getPublicPath`; MF `dts` off         |
| D6  | `remotes.user` rendered into `app-runtime-config` at deploy time, pinned per shell deploy            |
| D7  | Same origin, `/remotes/user/<version>/` as a prefix in the existing bucket pair; no new origin       |
| D8  | Notifications move to `src/modules/notifications` and stay in the shell for this issue               |
| D9  | The preloaded auth seed stays in shell source; the remote image gets its own seed-gate scan          |
| D10 | Lighthouse floors and budgets hold unchanged on the federated build, or option C applies             |
| D11 | New repository from this repo's history (`git filter-repo`) plus copied tooling                      |
| D12 | Shell keeps a composed browser lane against a pinned remote; remote tests against a shell image      |
| D13 | This pull request ends with the module federated from this repository; deletion follows later        |
| D14 | Infrastructure changes are the team lead's; this work hands over written requirements                |

Details:

- **D1.** Research §2 and §1: `RouteModule.shell.userMenu` already lazy-loads the user menu, so a
  third expose is redundant.
- **D2.** Part B showed that awaiting the remote before `createBrowserRouter` makes `/`, the error
  pages and the 404 fail with the remote, which contradicts ADR-007's own driver. The router is
  built synchronously from the shell's routes; user routes arrive through react-router 7.18.5
  `patchRoutesOnNavigation` (or an equivalent lazy mechanism the architecture proves against the
  `*` not-found route). A remote that fails to load shows the route error for its own paths only.
- **D3.** Research §2: the shell owns the token store, `ProtectedRoute` token gating, the redirect
  state and a generic JWT-expiry timer behind a platform session API (`token`, `subscribe`,
  `establish`, `end`, `rejected`, `provide(renewer)`). The remote provides the GraphQL refresh
  renewer and the sign-out transport. `twoFactorStatus` moves into a remote-internal store, since
  settings is its only reader. The recovery-codes banner moves to a new `shell.banner` slot.
- **D4.** Part B §7.8: the platform package reuses the ui-toolkit pipeline (esbuild, tsc,
  api-extractor, release tarball, sha256 checksum gate), not Rslib. Research §1 and §8 (R1–R3):
  a platform container holder replaces `useService`'s static import of the shell aggregator, and
  the `ApiError` family moves into the platform. Shell-shared seams that the toolkit cannot take
  yet (tk#191–#199) ship from a platform `ui` entry. Primitives with no shell consumer move with
  the remote. The user-specific `social-callback-text-scrubber.ts` leaves the platform.
- **D5.** Part B §7.2: add `@vilnacrm/ui-toolkit`, `react-hook-form`, `@mui/system` and the
  prefix keys `@mui/material/`, `react/`, `react-dom/`. tsyringe is a strict singleton with
  `import: false` in the remote. `@apollo/client` is not shared (only the remote uses it). zustand
  is shared because the platform session store uses it. `publicPath: 'auto'`, because MF evaluates
  `getPublicPath` with `new Function`, which the CSP blocks. Contract types ship in the platform
  package, and MF `dts` is off so `tsc --noEmit` stays hermetic. Both MF packages move to
  `dependencies`, which triggers the ADR drift, licence and production-scan gates, all handled in
  this pull request.
- **D6.** Part B §7.5–7.6: production renders `index.html` at deploy time, so moving to a new
  remote version is a shell config deploy (re-render, upload, invalidate), never a rebuild.
  `render-app-config.js` gains a validator for a same-origin `/remotes/` path. Preload hints for
  the pinned remote are rendered into `index.html` with the config.
- **D7.** Part B §7.6: `deploy_content.py` requires exactly two origins (the blue/green pair), so
  the remote lives under a `remotes/user/<version>/` prefix in both buckets. `routing.js` reserves
  `/remotes`. Versioned paths are immutable, and the local `serve` stack must return 404 for a
  missing remote file to match CloudFront.
- **D8.** Research §3: notifications import nothing from auth or the module's shared folders, so
  extraction is a path move. They stay a shell module, not a second remote.
- **D9.** Research §2 and R5: the seed's dead-code elimination works only in the bundle that
  compiles it, so it cannot live in a prebuilt package.
- **D10.** Part B §7.4 judges the as-written design high risk for the 0.84 mobile floor (about
  three serial requests). D2, D5 and D6 are the mitigations. Phase 2 measures in this repository
  before the split; if the floors fail without raising a budget, ADR-007 option C applies.
- **D11.** Part B §7.7: `frontend-spa-template` is CRA/webpack, React 18, MUI 6, ESLint 8, TS 4.9
  and pnpm, last changed 2025-07-16, so it cannot be the base. An org admin creates the empty
  repository.
- **D12.** Research §6 and part B §7.7: 55 of 61 e2e specs and 16 of 24 visual specs touch user
  routes. The shell keeps a composed e2e, visual and Lighthouse lane against a pinned remote
  build. The shell publishes its test-harness image so the remote repository can run its lanes.
- **D13.** Deleting `src/modules/user` before the remote is deployed would take sign-in out of
  production. This pull request therefore ends with the module built as a federated remote from
  this repository and served under `/remotes/user/<version>/` by the shell image, with the new
  repository bootstrapped through a companion pull request. The deletion follows in a later pull
  request, after the remote's first production release and the team lead's infrastructure change.
- **D14.** Owner statement, 2026-12-07: "ofc im not gonna make an infra PR, that is up to the team
  lead". Issue #419 was edited the same day to make the crm-infrastructure part a written handoff.

Also corrected: the shell reaches into the module from **4** source files, not 5 as ADR-007 and
issue #419 state, and the module imports **73** shell paths (71 static plus 2 dynamic).

## Subagent Execution Log

| Phase    | BMAD command           | Owner           | Artifact                                      | Rounds |
| -------- | ---------------------- | --------------- | --------------------------------------------- | ------ |
| Research | `analyst`              | Opus subagent A | `research-…` §1–6, §8 (code coupling)         | 1      |
| Research | `analyst`              | Opus subagent B | `research-…` §7 (MF, performance, infra)      | 1      |
| Research | review                 | main agent      | merged A and B; corrected install facts       | 1      |
| Brief    | `create-brief`         | Opus subagent   | `brief-…` (KPI-1 to KPI-12)                   | 1      |
| Brief    | review                 | main agent      | accepted; answered Q-A, Q-E, Q-F below        | 1      |
| PRD      | `create-prd`           | Opus subagent   | `prd-…` (FR-1 to FR-50, NFR-1 to NFR-22)      | 1      |
| PRD      | review                 | main agent      | accepted its 8 assumptions; see below         | 1      |
| Arch     | `create-architecture`  | Opus subagent   | `architecture-…` (AD-1 to AD-16)              | 1      |
| Arch     | review                 | main agent      | amendments M1–M5; PRD FR-2, 14–17, 28         | 1      |
| ADRs     | `architect`            | Opus subagent   | ADR-007 revised, ADR-008 drafted              | 1      |
| ADRs     | review                 | main agent      | fixed FR-26, FR-46, AD-16, §17 FR-17 row      | 1      |
| Epics    | `create-epics-stories` | Opus subagent   | `epics-…` (7 epics, 58 stories)               | 1      |
| Epics    | review                 | main agent      | M6; fixed FR-6, FR-24, FR-42, arch §4/§10/§12 | 1      |

PRD review notes: KPI-5 widens to all 11 URLs `lighthouse/constants.js` audits (7 user URLs). The
profile's `lighthouse_mobile: 85` and the CI assertion 0.84 are both kept; the FR/NFR gate scores
against 0.85. A new ADR takes the next free number in `docs/adr/README.md` (008), since the ADR
numbers CLAUDE.md cites (003 browser matrix, 008, 009, 011, 017) predate the ADR purge.

### Surrogate answers to the brief's open questions

- **Q-A, names.** The repository is `VilnaCRM-Org/crm-user` and the platform package is
  `@vilnacrm/crm-platform`. Both are provisional until the owner confirms them; renaming before
  the bootstrap story costs nothing.
- **Q-E, user route paths.** The remote owns its route paths and declares them in its route
  contract. The shell keeps only its own paths plus one platform contract constant, the sign-in
  path that `ProtectedRoute` redirects to. The route-coverage gate reads the composed route set.
- **Q-F, version mismatch.** A shared-singleton mismatch is a load failure: the user routes show
  the accessible `RouteError`, the shell keeps working, and the console error fails the composed
  e2e console gate (KPI-11).
- **Q-B, Q-C, Q-D, Q-G** are technical and go to the architecture: the gate-copy sync mechanism,
  `requiredVersion` for tarball-URL dependencies, pre-seeding the MF snapshot, and when the remote
  registers its eager catalog.

### Architecture review: main-agent amendments

The architecture answers Q-B (AD-15, gate policies pinned by digest to a crm release asset), Q-C
(explicit `version` and `requiredVersion` derived from the installed manifests), Q-D (no snapshot
pre-seeding; the shell registers the pure `remoteEntry.js`) and Q-G (the `./routes` expose
registers the eager catalog before it returns). It proves from the react-router 7.18.5 source that
`patchRoutesOnNavigation` runs on the initial load and for paths that match only `*` (D2 holds).
The main agent accepted AD-1 to AD-16 and the six recorded assumptions, with these amendments,
folded into the architecture and the PRD:

- **M1. Share keys where the remote has no fallback are provided by path (corrected in round 2).**
  Keys whose remote side is `import: false` (`react*`, `tsyringe`, `reflect-metadata`, every
  platform entry) are explicit keys, never prefixes. Round 2 proved the first version of M1 wrong:
  a bare-request provide key is provided only when the providing build resolves that request, and
  only path requests are force-included (`@module-federation/enhanced/dist/src/lib/sharing/
ProvideSharedPlugin.js:94-104, 183-200`). So each platform key gets a host-side `import` that is
  a path request to its source (`./src/platform/<exports target>`, from `src/platform/package.json`
  `exports`); package keys stay bare because the shell imports them. Story 3.4 proves the built
  shell share scope holds every such key, with a must-fail fixture, before discovery lands.
- **M2. `@module-federation/runtime` is the only new production dependency.** The rspack plugin
  aliases `@module-federation/runtime$` to its bundled runtime
  (`@module-federation/rspack/dist/ModuleFederationPlugin.js`), so importing the runtime API from
  it is the same instance. `@module-federation/enhanced` stays a devDependency, because it would
  pull the DTS plugin (`ws`, `undici`, `adm-zip`, `isomorphic-ws`), the CLI and the manifest plugin
  into the closure that `make scan-dependencies` and `make lint-licenses` score. Supersedes D5's
  "both MF packages move to `dependencies`".
- **M3. Named registrar sources.** A failed remote `./di` must not reject the shell's DI
  registrations. `ContainerProvider` sources are named and settle independently; `load('user')`
  rejects with `RemoteLoadError`. On `cb7b54f2a` no file outside `src/providers/di` and the user
  module calls `useService`.
- **M4. Dev port.** The `dev-remote-user` compose service takes a port declared in `.env.example`,
  not a hard-coded 3002.
- **M5. ADR-007 status.** Its content is revised to D1–D14, AD-1 to AD-16 and M1–M4 now; the status
  stays Proposed until the owner approves and the FR-48 measurement passes, which the last story
  records.

Checked against the installed packages: serve-handler keeps a leading `!` in `glob-slash.js` and
falls back to minimatch (`index.js:59`), so the `!/remotes/**` rewrite of AD-12 negates as
designed; the bats 404 case still pins it (risk K3).

The architecture also corrects research §7.2: the e2e console gate fails on `console.error` and
`pageerror` only (`tests/e2e/utils/fixtures.ts:64-65`), so a version mismatch is detected as a thrown
`strictVersion` load error, the `remote-contract` spec and `make check-remote-contract` (FR-16,
KPI-11 amended in the brief and PRD).

### ADR review

ADR-007 is revised in place to D1–D14, AD-1 to AD-16 and M1–M5 and stays Proposed (M5); ADR-008,
"A versioned platform package shared by the shell and every remote", is drafted with four options
(`src/platform` plus the specifier, chosen; a Bun workspace; an `@/platform` alias; a separate
repository from day one) and indexed in `docs/adr/README.md`. Both pass `lint-docs.ts adr`,
`links` and `references` (run against a scratch git index that includes them, because the gates
read only tracked files), markdownlint and Prettier. References to make targets that do not exist
yet are worded as "the `x` target" so `lint-doc-references` stays green until they land.

The ADR pass surfaced three contradictions, fixed in the PRD and architecture:

- FR-46 and AD-16 said "Approved"; they now say Approved before merge, after owner sign-off and
  the FR-48 measurement (M5).
- FR-26 and journey J2 said "a public route reloads once"; they now follow AD-6: reload once only
  when no session token is held, since the shell cannot tell a public user path from an
  undiscovered one.
- The architecture's FR-17 traceability row named `enhanced`; it now names `runtime` (M2).

### Epics review

The epics stage wrote 7 epics and 58 stories in 39 waves (wave 1: Stories 1.1, 2.1 and 2.3), with
every FR and NFR mapped, assumptions A1–A20, and two commit series that are judged green only at
their end: series D (Stories 3.9 → 3.10, because the module's DI tokens are `Symbol('…')`, so user
code may live in one build at a time) and series L (Stories 3.4 → 3.11, Lighthouse assertions only).
It found seven contradictions (C1–C7) and resolved them in the stories; the main agent folded them
back into the upstream artifacts:

- **M6. The generated user-service contract stays at `src/api/` in this pull request.** Moving it
  would re-point the `collectCoverageFrom` exclusion, which the gate ratchet compares as a set with
  `no-grow` (`scripts/ci/gate-ratchet/compare.mjs:42-54`) and reads as "exclusion added", or drop
  it, which would pull 20 generated GraphQL document constants into coverage and the Stryker scope
  under `break: 100`. The FR-6 rule names `src/api/generated/` as the module's one generated
  dependency and FR-7's rule bans every other `src/**` file from it; `crm-user` keeps the same paths,
  and the deletion pull request removes the folder and its exclusion from crm. This replaces the
  epics stage's A1 (drop the exclusion) and the architecture's §4 move. Story 2.12, FR-6, and
  architecture §4, §10 and §12 now say so.
- C2: `PLATFORM_ROUTE_PATHS` carries `settings` as well as `signIn`, because the shell navigation
  links it (`navigation-items.ts:47`); FR-24 and architecture §5 updated.
- C4: the brief's "both MF packages enter `dependencies`" now follows M2.
- C5: the companion's browser and contract lanes need crm release assets that exist only after this
  pull request merges; FR-42 records it, and W1 below carries it to the owner.
- C7: `ui-footer` and `ui-shell-content` become platform `ui` entries and `AppLayout`'s width does
  not change (NFR-7); architecture §4 updated.
- C3 and C6 are ordering constraints already handled by series D and A7.

The planning artifacts sit under `**/planning-artifacts/`, which `.markdownlintignore` excludes from
`make lint-md`; their only markdownlint findings are MD013 on table rows.

## Validation rounds

| Round | Verdict | Blocking                                                                                                                          | Warnings | Action                                      |
| ----- | ------- | --------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------- |
| 1     | FAIL    | R-1 move map, R-2 seed recipe, R-3 platform keys, R-4 pack                                                                        | 17       | correction pass, iteration 1                |
| fix 1 | —       | all 20 findings applied; Story 6.7 added (59 stories, 41 waves)                                                                   | —        | readiness round 2 (Fable medium)            |
| 2     | FAIL    | R2-1 platform keys provided only when the host imports them (M1 premise false)                                                    | 17       | correction pass, iteration 2 (Fable medium) |
| fix 2 | —       | R2-1 to R2-18 applied; Story 3.17 added (60 stories, 41 waves)                                                                    | —        | readiness round 3 (Fable medium)            |
| 3     | FAIL    | R3-1 initial-entrypoint budgets stop counting shared chunks after federation                                                      | 12       | correction pass, iteration 3 (Fable medium) |
| fix 3 | —       | R3-1 to R3-13 applied; initial load set enforced in Story 3.4 (60 stories, 41 waves)                                              | —        | readiness round 4 (Fable medium)            |
| 4     | FAIL    | R4-1 to R4-5: 404 fallback without document headers, a forward verification, the load set unasserted, a path filter, the DI rules | 8        | correction pass, iteration 4 (Fable medium) |
| fix 4 | —       | R4-1 to R4-13 applied; two platform DI entries, load set fails closed (60 stories, 41 waves)                                      | —        | readiness round 5 (Fable medium)            |
| 5     | FAIL    | R5-1 `/remotes/user/` directory URLs fall to serve's listing: 200 HTML with no headers                                            | 9        | correction pass, iteration 5 (Fable medium) |
| fix 5 | —       | R5-1 and seven warnings fixed, three accepted (A52, A54, A55); 60 stories, 41 waves                                               | —        | readiness round 6 (Fable medium)            |
| 6     | PASS    | none                                                                                                                              | 8        | planning complete                           |

Round 1 verified as true against the code and libraries: the react-router 7.18.5
`patchRoutesOnNavigation` proof; MF 2.9.4 `provideExternalRuntime` / `externalRuntime`,
`asyncStartup`, the `new Function` in `getPublicPath`, and pure-entry registration skipping the
snapshot; `@module-federation/runtime` 2.9.4 in `bun.lock`; the `!/remotes/**` negation; decorator
metadata through tsc; settings as the only `useService` caller; the `Symbol` tokens; the i18n key
counts (143 / 113), the 11 Lighthouse URLs and 23 route keys. It found two claims false: the move
map did not close the import graph (R-1), and the seed gate could not cover the remote without a
recipe change (R-2). No story edits a ratchet-guarded value or needs a label.

Main-agent decisions for the iteration-1 correction pass:

- R-1: a piece the module or platform renders directly becomes a platform `ui/*` entry; a shell
  prop or slot only where a platform entry would import shell code.
- R-4: one pack, built by `pack-gate-policies`: repository-agnostic policy files by digest, and the
  extracted threshold values of every ratchet-guarded file, compared in `crm-user` with the
  ratchet's own extractors and per-key direction (equal or stricter passes), so "same thresholds"
  does not require byte-identical repository-specific configs. An Epic 6 story builds the weekly
  drift job.
- R-9 misread M6: the module imports the generated contract from `src/api/generated/` directly.
  The fix adds must-fail fixtures that the FR-6 rule admits it and the FR-7 rule rejects shell use.
- R-10: one name, "fallback C (ADR-007 option C)": the shell imports the user route registry and
  DI registrar at build time instead of through federation; from source in this pull request, from
  the `crm-user` package after the split.

Iteration-1 correction pass (Opus subagent): the move map was rebuilt and re-checked import by
import (none unplaced; 11 boundary edges remain, each removed by a named story). `error-boundary`
splits: `UIErrorBoundary`, `ErrorFallback` and their styles, i18n and types become platform
`ui/error-boundary`, while the route-error family stays shell. `UINotificationOutlet` becomes a
platform `ui/notification-outlet` entry. The pack is (a) repository-agnostic policy files by digest
plus (b) ratchet snapshots of every manifest-guarded file compared with `compareSnapshots`, and
`config/di-collaborator-policy.js` splits its repository paths into
`config/di-collaborator-paths.js`. The generated-contract ban for shell files is an ESLint rule,
because dependency-cruiser excludes `src/api/generated` edges. Story 6.7 builds the drift job.

From round 2 on, the planning stage closes on Fable at medium effort (owner, 2026-12-07).

Round 2 (Fable medium) confirmed round-1 blockers R-1, R-2 and R-4 resolved; R-3 was resolved as
written but rested on M1's false premise, which became R2-1. Main-agent decisions for iteration 2:
platform keys provided by path request (M1 corrected); D4's placement rule applied literally (a
file is platform only if a shell or platform file imports it at the end state); a pinned,
checksum-verified `git-filter-repo` in the bootstrap script; the registry imports the module's
`index.ts` expose from Story 3.5; while the remote builds here its served version is the crm
release version, so every deployed build gets a fresh immutable path; Story 7.4 is marked
externally blocked on the owner's ADR approval; a composed-lane spec covers the one remote retry.

Iteration-2 pass (Fable medium): platform keys carry a host path-request `import`; the rspack
native half could not be read, so assumption A29 makes the Story 3.4 share-scope check on the
built shell the proof, with a lazy share-anchor module as the fallback. The main agent then named
the shell importer of each bare package key in architecture §7, per the
`module-federation-shared-provision` skill. D4 applied literally moves eight module-only files
(five hooks, `ui-form-field`, `ui-form-input-field`, `ui-link-button`) plus `ui-offline-notice`
into the module. Story 3.17 stamps the crm release version into the remote's `package.json` in the
release commit; non-release builds reuse a version, so the handoff asks the sandbox to serve
`/remotes/**` `no-cache` (C10).

Round 3 (Fable medium) found R2-1 to R2-18 resolved and all 41 waves free of same-file collisions
and forward verifications. Its one blocker, R3-1: once the shell federates, non-eager shared
modules leave the entry chunk for async chunks that start-up awaits, while the Rspack raw hint and
`scripts/bundle-size-report.mjs` count the entry only, so the initial-entrypoint budgets would stop
measuring react, MUI, emotion, i18next, the router and the platform: a gate weakened in effect with
no value changed. Main-agent decision for iteration 3: both budgets are enforced on the **initial
load set** (entry chunks plus every shared and remote chunk start-up awaits, read from build stats
or the shell manifest): raw by an rsbuild after-build hook that fails every production build, as
the Rspack hint does today; gzip by the bundle-size report; each with a must-fail fixture, in
Story 3.4 so the fallback-C trigger can fire there. No budget value changes.

Iteration-3 pass (Fable medium): the premise held in the reference source
(`ProvideSharedModule.js:81-83`, `ConsumeSharedModule.js:88-90` wrap non-eager shared modules in
an async block; rsbuild writes async chunks under `static/js/async`, which the report skipped).
Story 3.4 adds `scripts/initial-load-set.js` (from build stats, written to
`dist/federation/initial-load-set.json`, because the manifest's `shared` type cannot tell a
consumed key from a provide-only one), an after-build raw check and the gzip sum, each with
must-fail fixtures sized from the budget file. The ≈ 428 / 138 KB estimate is a floor: shared
packages keep all their exports, so Story 3.4 AC6 decides. The serial-depth claim was wrong (every
URL gains a hop to the awaited shared chunks), so Story 3.11 renders a preload link per awaited
shared chunk. `react/jsx-dev-runtime` is a development-only key. Story 4.1 keeps holding each user
route's summed figure to the gzip entry budget (stricter than report-only; kept). The built-remote
against built-shell share comparison moved to Story 3.6, before the first browser load in 3.10.

Round 4 (Fable medium) found R3-1 to R3-13 resolved in the text and five blockers, each confirmed by
the main agent against the code:

- R4-1: without `serve -s`, a missing `/remotes/**` file is answered with `dist/404.html`, a byte
  copy of the shell (serve-handler `index.js:492-511`), and `serve.json` gives the CSP and the other
  document headers to `/index.html` only.
- R4-2: Story 3.17 (wave 22) is verified by the Story 3.6 probe (wave 25).
- R4-3: no check asserts what the initial load set contains, so an empty set passes.
- R4-4: `bundle-size.yml` is path-filtered and misses the new build inputs.
- R4-5: the two DI-bridge rules target the whole DI folder, which the single `./di` entry puts
  the container holder in.

Main-agent decisions for iteration 4:

- R4-1: `/404.html` gets the same document rule as `/index.html` in the header policy, and the
  `security headers` probe asserts it on a missing remote file, with a must-fail fixture. This
  only adds headers; no floor moves.
- R4-2: Story 3.17 depends on 3.2 and 3.6, moves after wave 25, and is verified by the
  pull-request probe and Bats.
- R4-3: `scripts/initial-load-set.js` fails closed, and an e2e control proves the set against the
  real build.
- R4-4: every path-filtered workflow that builds the shell or the remote lists the new inputs, and
  a tooling test keeps them listed.
- R4-5: the platform gets two entries, `./di` (the `useService` bridge) and `./di/container` (the
  holder). Both rules retarget the bridge file, and the dead `use-service` exemption is removed.
- Two warnings are taken as blockers because each weakens a gate in effect. R4-6: Story 4.1 holds
  each user route's summed figure to the raw budget as well as the gzip one. R4-9: the wiring added
  to `src/index.tsx`, which coverage excludes, moves into covered classes.

Iteration-4 pass (Fable medium; resumed after the weekly limit reset) applied R4-1 to R4-13 with
no warning left open: `/404.html` carries the document rule and a `loadPolicy()` floor; Story 3.17
moved to wave 26; `scripts/initial-load-set.js` fails closed and
`tests/e2e/federation/initial-load-set.spec.ts` proves the set on the built shell; a tooling test
keeps the `bundle-size.yml` filter complete; `./di` and `./di/container` are separate platform
entries; the raw budget holds each user route's sum; the boot wiring lives in
`ShellRegistrarSource`, `SessionSeedSource`, `RemoteRegistrarSource` and
`RemoteModuleLoader.warm`, and `entry-wiring.test.ts` pins that `src/index.tsx` gains no branch.

Main-agent rulings on the three places the pass did not apply a decision as written:

- A44 (accepted): the aggregator import leaves `src/index.tsx` for `ShellRegistrarSource`, so
  `no-di-config-import-outside-composition-root` names that one file where the dead `use-service`
  line was. The edge is the same, still a dynamic `import()`, now under coverage and mutation,
  with fixtures both ways; the list does not grow. Not a loosening.
- A45 (accepted): `dockerfile-performance.yml` lists no bundle input and checks image layers, so
  it keeps its filter; `bundle-size.yml` is the one path-filtered workflow that builds the shell.
- A46 (accepted): the load-set spec cannot use the shared guard, because its second case needs an
  uncaught start-up error and the guard has zero tolerance for `pageerror`. It records both lists
  itself and asserts them in full (an unexpected or a missing line fails), as the mobile specs
  import `test` directly; the shared guard and its allowlist are untouched.

Round 5 (Fable medium) found R4-1 to R4-13 resolved and one blocker, R5-1, confirmed by the main
agent in serve-handler 6.1.7. The `!/remotes/**` rewrite leaves directory URLs under
`/remotes/user/` unrewritten, and `directoryListing` is unset, so they are answered with a 200
HTML listing that is built without `getHeaders` (`index.js:644-672`): no CSP, X-Frame-Options,
nosniff, HSTS or CORP. Today `serve -s` rewrites them to the shell, so the gap is new. Main-agent
decision for iteration 5: `"directoryListing": false` in the header policy and the generated
`serve.json`, a `loadPolicy()` floor that refuses a policy without it, and probe requests for
`/remotes/user/` and `/remotes/user/<version>/` that assert 404 with the document headers, with a
must-fail fixture server that answers with a listing.

The iteration count follows the skill's definition: one iteration is a correction pass plus a
readiness re-run, so round 5 closed iteration 4, and iteration 5 is the last the guard allows.

Iteration-5 pass (Fable medium): Story 3.6 disables directory listing in the policy (schema
`const: false`), the generator, the runtime renderer and `serve.json`, adds the `loadPolicy()`
floor and probes `/remotes/user/` and `/remotes/user/<version>/` in both boots (AC 11-12). A node
check against serve-handler 6.1.7 confirmed the key validates, the three directory URLs now answer
404 with `404.html` and its document headers, and `/`, `/remotes/` and `/static/` still answer the
shell. Accepted warnings: A52 (a JSON 404 carries no headers, reachable only with
`Accept: application/json`, `index.js:554-557`), A54 (provable on the first CI run only), A55 (the
`features/*/stores/index.ts` exemption still serves the scaffold template). Story 3.4 keeps
`tests/e2e/federation/**` out of the local-only `chromium-dev` lane, which gates nothing in CI.

Round 6 (Fable medium) passed with no blocking finding. It reproduced R5-1's fix in process on
serve-handler 6.1.7 (six `/remotes/user/` directory URLs answer 404 with `404.html` and the full
document headers; ajv with `@zeit/schemas` accepts the planned `serve.json`), confirmed R5-2 to
R5-10, enumerated every response class the production server emits, and re-checked traceability
(FR-1–FR-50, NFR-1–NFR-22, AD-1–AD-16), the 41 waves and gate safety: the one guarded-file edit is
the `jest.config.ts` `moduleNameMapper`, which the ratchet does not extract, and no story needs a
`gate-relaxation` or `adr:not-required` label.

## Open questions, warnings, blockers

**Deviations from issue #419's acceptance criteria (readiness R-21).** The plan meets each one in
substance but not as worded; the pull request body and an issue comment must state them.

- **AC1, "ADR-007 with Status Approved".** ADR-007 and ADR-008 stay Proposed until @kravalg
  approves them and the FR-48 measurement passes (M5); the last story flips them.
- **AC2, "imports only the platform layer and the toolkit".** The module also imports its own
  generated user-service contract at `src/api/generated/`, which no shell file may import and which
  leaves with the module (M6).
- **The new repository "from the crm template".** It is created from this repository's history with
  `git filter-repo` plus copied tooling, because `frontend-spa-template` is CRA, React 18 and MUI 6
  (D11).
- **AC7, "the new repository runs the same gates".** Its gate set lands in the companion pull
  request, but its browser and contract lanes need crm release assets (platform tarball, harness
  image, gate-policy pack) that exist only after this pull request merges. The companion stays a
  draft until crm's first release after the merge (**W1**).
- **Infrastructure.** crm-infrastructure changes are a written handoff to the team lead, not a pull
  request (D14); until they land, production keeps serving the remote the shell image builds (D13).

**Warnings carried into implementation (readiness round 6).** None blocks; each is folded into its
story before that story's wave starts.

- **R6-1, Story 3.6 AC 5.** "The probe lists `dist/remotes/user/`" has no mechanism: the probe is
  HTTP-only and listing is now off. Add the container-side listing step and the findings helper to
  the story's files, and start a real `serve` on a fixture tree for the Bats 404 and directory
  cases (`security_headers.bats` stubs `docker` and `curl` today).
- **R6-2, Epic 6 (FR-42, FR-44).** No story names the `crm-user` overlay for coverage, mutation,
  Lighthouse, the byte budget, supply-chain and CodeQL, or the content of `copy.list`. Inert for
  this pull request: the companion repository is externally blocked (W1).
- **R6-3, Story 3.13 AC 2.** Add the mirrored must-fail fixture: a module `t()` whose key exists
  only in the shell catalog set, which a union scan would pass.
- **R6-4 to R6-8.** The pre-existing 301, 400 and 304 response classes are unrecorded (unchanged by
  federation); Story 4.1's dependency line is short (the wave order is right); Story 3.11 may
  re-pin `initial-load-set.spec.ts`; A47 and A54 are provable only on the first CI run; some
  serve-handler line citations are off by one or two.

**External dependencies.** An org admin creates `VilnaCRM-Org/crm-user` with its App, secrets and
branch protection; the team lead applies the handoff after the merge; @kravalg confirms the
provisional names (`crm-user`, `@vilnacrm/crm-platform`, Q-A) and approves both ADRs. No
ui-toolkit release is needed.

## Recommended next step

1. Owner review of the bundle and of ADR-007 and ADR-008 (both Proposed, Deciders @kravalg), plus
   confirmation of the provisional names `crm-user` and `@vilnacrm/crm-platform` (Q-A).
2. Commit the ADRs and the bundle on `feat/419-user-module-microfrontend` and open the one pull
   request; its body states the R-21 deviations above, and an issue comment repeats them.
3. Edit #419's body: the shell reaches the module from 4 files (not 5) and the module imports 73
   shell paths (not 71).
4. Implement with `/fe-sdlc-implement` against `specs/user-module-microfrontend`, wave by wave,
   folding R6-1 to R6-3 into their stories first; Epic 6 stays blocked on the org admin creating
   `VilnaCRM-Org/crm-user`, and the infrastructure handoff goes to the team lead (D14).
