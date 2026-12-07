---
status: complete
workflowType: epics-and-stories
stepsCompleted:
  - step-01-validate-prerequisites
  - step-02-design-epics
  - step-03-create-stories
  - step-04-final-validation
project_name: crm
date: 2026-12-07
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
author: 'pm + sm, autonomous run'
inputDocuments:
  - specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/prd-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/architecture-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/brief-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/research-user-module-microfrontend-2026-12-07.md
---

# Epics and stories: the user module as a Module Federation remote

**Author:** pm + sm, autonomous run, 2026-12-07, for
[#419](https://github.com/VilnaCRM-Org/crm/issues/419). Inputs: the [run summary][run-summary]
(D1–D14, Q-A to Q-G, M1–M6, which override everything else), the [PRD][prd] (FR-1–FR-50,
NFR-1–NFR-22, KPI-1–KPI-12), the [architecture][arch] (AD-1–AD-16, §3–§19), the [brief][brief] and
the [research][research] (R1–R11, B1–B12, file inventories). Requirement ids are the PRD's, `§n` is
a section of the architecture. Decisions this stage took on the owner's behalf are marked
`> Assumption:` and indexed at the end.

[run-summary]: ./run-summary-user-module-microfrontend-2026-12-07.md
[prd]: ./prd-user-module-microfrontend-2026-12-07.md
[arch]: ./architecture-user-module-microfrontend-2026-12-07.md
[brief]: ./brief-user-module-microfrontend-2026-12-07.md
[research]: ./research-user-module-microfrontend-2026-12-07.md

**Evidence base.** Worktree `crm-worktrees/user-microfrontend-adr`, branch
`feat/419-user-module-microfrontend`, base `main` at `cb7b54f2a`, read on 2026-12-07. Facts
re-checked at that commit for this stage because they change the order of work:

- `src/modules/user/config/tokens.ts` declares every token with `Symbol('…')`, not `Symbol.for`, so
  user code must exist in exactly one build at a time (series D below).
- `src/components/ui-app-shell/navigation-items.ts:47` links `ROUTE_PATHS.settings` from shell code.
- `jest.config.ts:58` excludes `!<rootDir>/src/api/generated/**`, and the gate ratchet compares
  `collectCoverageFrom` exclusions as a set with a `no-grow` rule
  (`scripts/ci/gate-ratchet/compare.mjs:42-54`), so re-pointing that string is an "exclusion added".
- `tests/unit/tooling/performance-serving.test.ts` names both the notifications feature path and
  the coming-soon loaders, so Story 1.1 and Story 2.2 cannot run in the same wave.
- `docs/adr/008-crm-platform-package.md` is already drafted (Proposed) by a parallel agent, and
  `docs/adr/README.md` already lists it.
- No file under `src/modules/user/features/notifications` imports `@mui/material` bare; the 37 bare
  imports are 21 under `src/components/` and 16 under `features/auth/`.

No Jest, tsc, build, Storybook, Playwright, Lighthouse, Stryker or Docker run was made.

**Short paths** used throughout:

- `u/` is `src/modules/user/`; `auth/` is `src/modules/user/features/auth/`; `settings/` is
  `src/modules/user/features/settings/`;
- `n/` is `src/modules/notifications/`; `p/` is `src/platform/`;
- `@platform/<entry>` abbreviates the import specifier `@vilnacrm/crm-platform/<entry>` in prose
  only; code always spells the full specifier.

## Overview

Seven epics and 60 stories, in the order D13 and the ADR phases fix:

1. **Epic 1** extracts notifications into a shell module (D8), so nothing notification-shaped
   travels with the remote.
2. **Epic 2** carves the platform out inside this repository: the specifier alias, the moves, the
   DI and error inversions, the session split, the `shell.banner` slot, and the depcruise seal.
3. **Epic 3** federates the module from this repository: the shared map, runtime config, the
   host and remote builds, serving, discovery at navigation, remote-down handling, the i18n split,
   the seed scan, and the composed and contract lanes.
4. **Epic 4** measures the federated build (FR-48) and applies the fallback C decision rule (D10).
5. **Epic 5** releases the platform package, the gate-policy pack and the test-harness image.
6. **Epic 6** bootstraps `crm-user` as a companion pull request, or as a ready-to-run script plus
   overlay when the org admin has not created the repository (PRD §4).
7. **Epic 7** writes the infrastructure handoff (D14), reconciles ADR-008, brings the docs in line,
   moves ADR-007 and ADR-008 to Approved (M5) and closes planning with the FR/NFR gate.

`src/modules/user` is **not** deleted in this pull request (D13); no crm-infrastructure pull request
is opened (D14).

### UI work: no new component

The SDLC rule splits UI work component-first: one story per new component or new kit variant, then
a composition story. Architecture §15 settles that this feature adds **no new component, no new
copy, no new token and no new visual**: the remote-load failure reuses `RouteError` and
`ErrorFallback` (reload strategy), the discovery wait reuses `RouteFallback`, and the recovery-codes
banner and the user menu keep their existing markup. There are therefore no component stories. The
three UI-touching stories are **composition-only** and have **no Figma surface**, so the
`figma-design-check` gate has nothing to verify and records "Not applicable: no visual change":

- Story 2.17 moves the recovery-codes banner into the new `shell.banner` slot;
- Story 2.18 lets the user menu read its layout from the slot props it already receives;
- Story 2.19 moves the footer and content-width seams into platform `ui` entries.

Each of them keeps the 991 visual baselines byte-identical (NFR-7) and the jest-axe, route-scan and
keyboard lanes green (NFR-12).

## Requirements Inventory

### Functional Requirements

Full text in [PRD §5][prd]; titles only here.

- FR-1 One versioned platform package. FR-2 DI is inverted. FR-3 Error classes live in the
  platform. FR-4 User-specific code leaves the platform. FR-5 The coming-soon settings routes move
  to `app-routes.ts`. FR-6 The user module imports only platform and toolkit. FR-7 The shell reaches
  the module only through federation.
- FR-8 The shell owns the session. FR-9 The remote plugs in its transports. FR-10 No renewer means
  refused. FR-11 Two-factor status leaves `ProtectedOutletContext`. FR-12 The recovery-codes banner
  renders through `shell.banner`. FR-13 The preloaded-auth seed never leaves shell source.
- FR-14 The shell is a federation host. FR-15 Shared singletons load once. FR-16 A version mismatch
  is a load failure. FR-17 The federation runtime is a production dependency.
- FR-18 The module builds here as remote `user`. FR-19 Remote chunking keeps the auth splitting.
  FR-20 The shell images serve the remote. FR-21 A missing remote file is a 404.
- FR-22 The shell router is synchronous. FR-23 User routes are discovered at navigation. FR-24 The
  remote owns its paths. FR-25 Remote routes keep their error boundaries. FR-26 A failed remote
  load is an accessible route error.
- FR-27 `remotes.user` is runtime config. FR-28 Validated, switchable without a rebuild. FR-29 The
  version is pinned per render. FR-30 Preload hints.
- FR-31 The remote owns its catalogs. FR-32 The parity gate is split, not weakened.
- FR-33 Notifications become shell module `src/modules/notifications`.
- FR-34 Every gate naming the user module is rewritten. FR-35 Coverage and mutation reach the new
  code. FR-36 Gate copies stay equal. FR-37 Remote-failure Playwright spec. FR-38 Composed browser
  lane. FR-39 The shell publishes its test-harness image. FR-40 Contract tests both ways.
- FR-41 Bootstrap from history. FR-42 Same gates, same thresholds. FR-43 User-service contracts
  move. FR-44 Standalone harness. FR-45 Versioned release.
- FR-46 ADR-007 revised and Approved, further ADRs Approved. FR-47 Docs follow the code. FR-48 The
  measurement is recorded. FR-49 Planning closes. FR-50 A written handoff for the team lead.

### NonFunctional Requirements

Full text in [PRD §6][prd]. Every one is a raise-only floor or a zero ceiling.

- NFR-1 coverage 100 %; NFR-2 mutation 100 % (Stryker `break` 100); NFR-3 zero jscpd clones;
  NFR-4 zero ESLint/tsc/markdownlint findings; NFR-5 zero depcruise violations, each rule with a
  must-fail fixture; NFR-6 metrics policy unchanged; NFR-7 zero visual diffs; NFR-8 no suppression.
- NFR-9 Lighthouse floors on all 11 audited URLs (mobile 0.84 CI, profile 0.85); NFR-10 byte
  budgets unchanged; NFR-11 light paint path.
- NFR-12 WCAG 2.1 AA; NFR-13 CSP unchanged; NFR-14 seed gate on both artifacts; NFR-15 supply
  chain; NFR-16 the shell survives the remote; NFR-17 no split singletons; NFR-18 single,
  attributable telemetry; NFR-19 no gate loosened; NFR-20 docs and ADR gates; NFR-21 browser matrix
  unchanged; NFR-22 toolchain unchanged.

### Additional Requirements

From the run summary and architecture, binding on every story:

- D1–D14 and M1–M6 (M6: `src/api/{generated,contracts}` stay in place, admitted for the module by
  the FR-6 rule and banned for shell files by the FR-7 rule); AD-1–AD-16 and the §19 PRD changes.
- **Fallback C (ADR-007 option C):** the shell imports the user module's route registry and DI
  registrar at build time instead of through federation, from source in this PR and from the
  `crm-user` package after the split (architecture §9).
- New classes only from architecture §16 (`ContainerProvider`, `SessionStore`, `RemoteLoadError`,
  `RemoteModuleLoader`, `RemoteRouteLoader`, `RemoteEntryUrl`, `SessionRenewalAdapter`) plus the
  `TwoFactorStatusStore` this document adds under the existing `*Store` suffix, and the three
  shell classes that keep added logic out of the uncovered `src/index.tsx` (readiness R4-9):
  `ShellRegistrarSource` (Story 2.9), `SessionSeedSource` (Story 2.14) and `RemoteRegistrarSource`
  (Story 3.9), all under the existing `*Source` suffix. No new suffix, so
  `config/class-naming-policy.js` does not change.
- Host resource rules for implementers: Jest only with `--maxWorkers=2` in path chunks, Playwright
  with `--workers=1`, never two heavy tools at once, and no host build, Storybook build,
  Lighthouse, Stryker, image build or visual baseline run; those are CI-only and CI is
  authoritative for them.

### UX Design Requirements

None. There is no UX artifact and architecture §15 rules out any visible change (see "UI work: no
new component" above).

### FR Coverage Map

Every FR maps to at least one story; the first story listed is the one that delivers it.

- FR-1: 2.1, 2.5, 2.6, 2.7, 2.8, 2.10, 5.1, 5.2, 5.3
- FR-2: 2.9, 3.9
- FR-3: 2.4
- FR-4: 2.7, 2.11, 2.19, 1.2 (rule checked by the 2.11 census)
- FR-5: 2.2
- FR-6: 2.21 (prepared by 2.11, 2.12, 2.13, 2.18, 2.19)
- FR-7: 3.12 (census shrinks in 2.4, 2.20, 3.9, 3.10)
- FR-8: 2.14, 2.20
- FR-9: 2.15
- FR-10: 2.15
- FR-11: 2.16
- FR-12: 2.17
- FR-13: 2.14, 3.8
- FR-14: 3.4
- FR-15: 3.1, 3.4 (built share scope), 3.5 (no bundled copy), 3.6 (built remote); prepared by 2.3
- FR-16: 3.3, 3.4, 3.6, 3.15
- FR-17: 3.3
- FR-18: 3.5
- FR-19: 3.5, 3.10
- FR-20: 3.6, 3.2 and 3.17 (version)
- FR-21: 3.6
- FR-22: 3.10
- FR-23: 3.10
- FR-24: 2.13
- FR-25: 3.10
- FR-26: 3.3, 3.10
- FR-27: 3.2
- FR-28: 3.2, 3.11
- FR-29: 3.2, 3.17
- FR-30: 3.11
- FR-31: 3.13
- FR-32: 3.13
- FR-33: 1.1, 1.2
- FR-34: every story (standing rule R-2), audited by 3.16
- FR-35: 3.16
- FR-36: 5.4, 6.2, 6.7
- FR-37: 3.14
- FR-38: 3.10, 3.16
- FR-39: 5.5
- FR-40: 3.4 (share-scope half), 3.6 (built-remote half), 3.15, 6.4
- FR-41: 6.1, 6.6
- FR-42: 6.2
- FR-43: 6.3
- FR-44: 6.4
- FR-45: 6.5
- FR-46: 7.2, 7.4
- FR-47: 7.3 (link fixes in every story, standing rule R-3)
- FR-48: 4.2, 4.3, 7.4
- FR-49: 7.5
- FR-50: 7.1

### NFR Coverage Map

- NFR-1: every story; audited by 3.16
- NFR-2: every story; audited by 3.16 (shard count raised there if needed)
- NFR-3: every story; 1.2, 2.11 shrink duplicated seams
- NFR-4: every story; 2.3, 2.21 add the import bans
- NFR-5: 1.1, 2.21, 3.12 (new rules with fixtures); 2.9 (the two DI-bridge rules retargeted,
  each with a must-fail and a silent fixture); every move re-points rules (R-2)
- NFR-6: every story
- NFR-7: 2.10, 2.11, 2.17, 2.18, 2.19, 3.10
- NFR-8: every story; audited by 3.16
- NFR-9: 3.11 (remote and shared-chunk hints), 4.2, 4.3
- NFR-10: 2.3, 3.4 (both entry budgets on the initial load set, proved on the built shell),
  3.5, 3.13, 4.1 (raw and gzip per user route)
- NFR-11: 2.9, 2.14, 2.15, 3.10, 3.11
- NFR-12: 2.10, 2.17, 2.18, 3.10, 3.14, 6.4
- NFR-13: 3.4, 3.6 (the `404.html` fallback carries the document headers and the CSP)
- NFR-14: 2.14, 3.8, 6.5
- NFR-15: 3.3, 5.3, 6.5
- NFR-16: 2.15, 3.10, 3.14
- NFR-17: 3.1, 2.21, 3.4, 3.5, 3.6, 3.15
- NFR-18: 2.7, 3.3, 6.5
- NFR-19: every story; audited by 3.16
- NFR-20: 7.2, 7.3, 7.4
- NFR-21: 3.4
- NFR-22: 2.1, 3.3, 5.1

**Unplaced requirements: none.** Two requirements are only partly closable inside this pull
request, as PRD §7 already says: FR-41–FR-45 depend on the org admin and on crm's first release
after merge (see "Contradictions and infeasibilities", C5), and FR-48's production half belongs to
the team lead (FR-50). Both are mapped; their verification is staged, not missing.

## Epic List

| Epic | Title                                                  | Stories | FRs                |
| ---- | ------------------------------------------------------ | ------- | ------------------ |
| 1    | Notifications live in their own shell module           | 2       | FR-33, FR-4        |
| 2    | A platform layer the shell and the module both own     | 21      | FR-1–FR-13, FR-24  |
| 3    | The user module loads as a federated remote            | 17      | FR-14–FR-38, FR-40 |
| 4    | The federated build is measured and decided            | 3       | FR-48              |
| 5    | Platform, gate policies and harness ship with releases | 5       | FR-1, FR-36, FR-39 |
| 6    | `crm-user` is bootstrapped from history                | 7       | FR-36, FR-40–FR-45 |
| 7    | Handoff, ADRs, docs and the final gate                 | 5       | FR-46–FR-50        |

## Standing rules for every story

These apply to every story below and are not repeated in each "Gates" line.

- **R-1 Moves.** A move is a `git mv`. Tests move to mirror the source: `tests/unit/platform/…`
  and `tests/integration/platform/…` for `p/`, `tests/**/modules/notifications/…` for `n/`. Every
  import is rewritten to the new specifier, no re-export shim stays at the old path, and story
  files move with their component and keep their `title`. No moved file goes from counted to
  excluded by a `collectCoverageFrom` pattern (a move may take a file out of an exclusion, never
  into one); `tests/unit/platform/platform-specifier.test.ts` asserts it over `p/`.
- **R-2 Gate scope never shrinks.** Every path regex or glob that matched a moved file in
  `.dependency-cruiser.js`, `eslint.config.mjs`, `config/di-collaborator-policy.js`,
  `config/i18n-catalog-policy.json`, `config/module-shape.json`, `scripts/ci/*-fixtures.mjs`,
  `scripts/ci/probe-di-component-gates.mjs` and the tooling tests of research §5 is re-pointed in
  the same story so it matches the file at its new path. The depcruise rule-rot guard, the ESLint
  and sonarjs gate fixtures and the DI probes stay green. A renamed rule keeps its fixture.
- **R-3 Docs follow in the same story.** Every relative link, heading anchor and documented
  `make`/`bun run` command the story affects is fixed in the same story, so `make lint-docs` stays
  green; the narrative rewrite waits for Story 7.3.
- **R-4 Platform exports.** `p/package.json` `exports` gains one entry per platform area in the
  story that creates the area; the bare specifier `@vilnacrm/crm-platform` never gets an entry.
  One area has two entries (readiness R4-5): `./di` is the `useService` bridge and
  `./di/container` is the container holder, so the paint path can import the holder without
  reaching the bridge (Story 2.9).
- **R-5 No suppression, no threshold edit.** No `eslint-disable`, `@ts-ignore`, `@ts-expect-error`,
  depcruise ignore, allowlist entry, skipped or focused test, added code comment, edit to
  `config/performance-budget.json`, a Lighthouse floor, Stryker `thresholds`, a
  `collectCoverageFrom` addition, or `[no-adr]` / `adr:not-required`. The gate ratchet runs without
  the `gate-relaxation` label.
- **R-6 Standing gates.** `make format`, then `make lint` (every member, including `lint-eslint`,
  `lint-tsc`, `lint-deps`, `lint-dup`, `lint-metrics`, `lint-md`, `lint-prettier`, `lint-i18n`,
  `lint-docs`, `lint-licenses`, `lint-lockfile`, `lint-security-headers`, `check-env-sync`); the
  unit and integration suites at 100 % coverage (locally `--maxWorkers=2`, in path chunks); in CI
  the mutation shards at `break` 100, `gate ratchet`, `eslint suppressions`, `dependency cruiser`,
  `bats testing`, and, for any story that changes what renders, the e2e, visual (zero diffs, never
  re-recorded), accessibility and `storybook testing` lanes.
- **R-7 Visual baselines.** No baseline is re-recorded. A visual spec that moves with its feature
  moves its snapshot folder with `git mv`, bytes unchanged.

### Commit series

Two documented series are the only places where a story may end with a CI check red:

- **Series D (3.9 → 3.10), all checks.** User code must live in one build (tokens are `Symbol()`):
  the remote `./di` source and navigation-time discovery change together. Story 3.9's commits are
  never pushed without Story 3.10's; every check is green at the end of 3.10.
- **Series L (3.4 → 3.11), Lighthouse assertions only.** Members, in order: 3.4, 3.5, 3.6, 3.7, 3.8,
  3.9, 3.10, 4.1, 3.11. In 3.4 the MF runtime enters the eager entry and the shared libraries leave
  it for chunks that start-up awaits (one serial hop more until they are preloaded); the last
  mitigation (preload hints for those chunks and the remote, and the warm-up) lands in 3.11. Between
  them only the `performance testing` Lighthouse (`lhci`) assertions may be red; every other check,
  including `bundle size`, is green at the end of each story. The assertions are judged once, in
  Story 4.2, and never by editing a budget.

crm merges by squash only, so no intermediate state of either series reaches `main`.

## Epic 1: Notifications live in their own shell module

Shell developers get a self-contained `src/modules/notifications` that stays in the shell (D8),
so the user module that later becomes a remote carries no notification code. Users see the bell,
the toasts and the history exactly as today. FRs: FR-33, FR-4 (platform shrinks).

### Story 1.1: Move the notifications feature into `src/modules/notifications`

As a shell developer,
I want the notifications feature in its own shell module with its own DI root, barrel and README,
so that extracting the user module carries no notification code and the bell keeps working.

**Dependency:** independent.

**FRs/NFRs:** FR-33; NFR-1–NFR-8, NFR-19.

**Files:**

- `u/features/notifications/**` → `n/features/notifications/**` (`git mv`); new
  `n/{package.json,README.md,index.ts}`; the feature `di.ts`/`tokens.ts` → `n/config/{di,tokens}.ts`
  (depcruise `DI_MODULE_COMPOSITION_ROOT` shape);
- `src/config/dependency-injection-config.ts` (registrar import), `src/routes/registry.ts`
  (contract import; route id `user.notifications` → `notifications`);
- `config/i18n-catalog-policy.json` (the notifications lazy catalog path);
- `.dependency-cruiser.js` (`notifications-feature-self-contained` →
  `notifications-module-self-contained`, line 605) and `scripts/ci/depcruise-rule-fixtures.mjs`;
- `.storybook/preview.tsx` and the notification story decorators;
- the 39 test files under `tests/{unit,integration,e2e}/modules/user/features/notifications/` →
  `tests/{…}/modules/notifications/features/notifications/`; the 12 other tests and
  `tests/builders/notification-record.ts` re-pointed; in `tests/unit/routes/`:
  `registry.test.ts`, `route-composer.test.tsx`, `notification-shell.composed.test.tsx`; in
  `tests/unit/tooling/`: `notification-graphql-only`, `performance-serving`,
  `storybook-provider-story-isolation`, `di-collaborator-gate`, `modules-layer-import`;
- `tests/e2e/route-coverage.tsv` spec paths, `.github/CODEOWNERS`, and the lines of `CLAUDE.md`,
  `AGENTS.md` and `u/README.md` that name the moved path.

**Acceptance criteria:**

1. (positive) **Given** the moved module **When** `make lint-deps` runs **Then**
   `notifications-module-self-contained` and `no-cross-module-imports` report nothing between
   `src/modules/notifications` and `src/modules/user`. Verified by: gate; rule-rot fixture in
   `tests/unit/tooling/depcruise-rules.test.ts`.
2. (positive) **Given** a seeded user on `/` **When** the bell opens and a broadcast arrives
   **Then** the badge, the history and the toast behave as on `main`. Verified by: the moved
   `bell-history` e2e spec in three desktop engines; visual lane with zero diffs.
3. (negative) **Given** a fixture file under `n/` that imports `@auth` **When** the depcruise
   fixtures run **Then** `notifications-module-self-contained` fires and nothing else does.
   Verified by: must-fail fixture.
4. (edge) **Given** the route id `notifications` **When** the registry composes **Then** the four
   contracts keep unique ids and the `notifications` shell slot still reaches `AppLayout`.
   Verified by: unit `registry.test.ts`, `route-composer.test.tsx`,
   `notification-shell.composed.test.tsx`.
5. (edge) **Given** the lazy notifications catalog at its new path **When** `make i18n-generate`
   runs **Then** `src/i18n/localization.json` is unchanged and `make lint-i18n` passes; **and**
   `make lint-doc-coverage` finds `n/README.md`. Verified by: gates.

**Gates:** standing set, plus `make verify-scaffold`, `module-shape.test.ts`, `storybook testing`.

### Story 1.2: Move the notification-only shell hooks and components into the module

As a shell developer,
I want the hooks and `ui-*` components that only notifications use to live in the notifications
module,
so that the platform package does not carry them and the shell keeps one copy of each.

**Dependency:** dependent on 1.1.

**FRs/NFRs:** FR-33, FR-4; NFR-3, NFR-7.

**Files:**

- from `src/hooks/`: `use-shown-notifications.ts`, `use-notification-views.ts`,
  `use-retiring-notification-views.ts`, `use-notification-focus.ts` and
  `use-notification-focus-return.ts` → `n/features/notifications/hooks/`, each with its test
  (`tests/unit/hooks/use-notification-focus-return.test.tsx` among them, R-1). The last hook
  imports `./use-notification-focus` and its only importer is
  `use-retiring-notification-views.ts`; left in the shell it would import a module internal and
  trip `no-module-internal-imports` (R3-2);
- `src/components/ui-{notification-history,bell-notice,notification-content}` →
  `n/features/notifications/components/`, with their prop types, stories and tests
  (`ui-notification-content` moves because only `ui-bell-notice` imports it);
- `src/components/ui-notification-outlet` does **not** move here: the user module renders it
  (`settings/routes/user-profile/index.tsx:6`) and it imports only platform code, so Story 2.10
  moves it to the platform `ui/notification-outlet` entry, from which this module consumes it;
- the importers inside `n/` and the notification story decorators;
- `tests/unit/tooling/storybook-story-coverage.test.ts` if it lists the moved stories.

**Acceptance criteria:**

1. (positive) **Given** the moved files **When** `depcruise --reaches` is run on each **Then** every
   importer lives under `n/`. Verified by: `make lint-deps` (`no-components-import-modules` would
   fire on a shell importer).
2. (negative) **Given** a moved file that a non-notification shell file still imports **When** the
   story is implemented **Then** that file stays in the shell and is named in the pull-request
   note. Verified by: `no-components-import-modules` must-fail fixture keeps firing.
3. (edge) **Given** the bell and the history **When** the visual and a11y lanes run **Then** zero
   baselines change and jest-axe passes on the moved components. Verified by: CI visual; unit a11y.

> Assumption: the readiness check named the outlet for this story; it stays in the shell until
> Story 2.10 because a module file renders it, and a shell module may not be imported by the user
> module (FR-6).

**Gates:** standing set, plus `storybook testing`.

## Epic 2: A platform layer the shell and the module both own

The shell and the user module stop importing each other's internals: shared infrastructure moves
to `src/platform` behind the `@vilnacrm/crm-platform/*` specifier, the DI and error cycles are
inverted, the session is split between a shell-owned store and a remote-supplied renewer, and
depcruise seals both boundaries. Users see no difference. FRs: FR-1–FR-13, FR-24; prepares FR-15.

The moves (2.4–2.13) run as a chain because their importer sets overlap; the session and
composition stories (2.14–2.20) depend on the moved paths; Story 2.21 seals the boundary.

### Story 2.1: Create the platform package root and the specifier alias

As a shell or remote developer,
I want `src/platform/` to exist as package `@vilnacrm/crm-platform` resolvable by one specifier in
every tool,
so that every later move can import the platform the way the remote will after the split.

**Dependency:** independent.

**FRs/NFRs:** FR-1 (AD-1); NFR-22.

**Files:**

- new `p/package.json` (`name: @vilnacrm/crm-platform`, `version: 0.1.0`, `exports: {}`) and
  `p/README.md`;
- `tsconfig.paths.json` (`"@vilnacrm/crm-platform/*": ["./src/platform/*"]`),
  `rsbuild.config.ts` (`tools.rspack.resolve.alias`), `jest.config.ts` (`moduleNameMapper`, also
  read by the integration and mutation configs), `.storybook/main.ts`;
- new `tests/unit/tooling/platform-specifier.test.ts`.

**Acceptance criteria:**

1. (positive) **Given** the four config files **When** the tooling test reads them **Then** each
   maps `@vilnacrm/crm-platform/*` to `src/platform/*` and none maps the bare specifier. Verified
   by: unit.
2. (negative) **Given** a copy of one config with the alias missing or pointing elsewhere **When**
   the test's checker runs on it **Then** it fails naming the file. Verified by: must-fail table
   in the same test.
3. (edge) **Given** the nested `p/package.json` **When** `make lint-deps` and `make lint-licenses`
   run **Then** both pass unchanged (`combinedDependencies` is already true; the licence scan reads
   `node_modules` only), and `bun.lock` does not change. Verified by: gates; `make lint-lockfile`.

**Gates:** standing set, plus `make check-adr-drift` in CI (satisfied by the ADR files of this pull
request).

### Story 2.2: Move the coming-soon settings sub-routes into the shell route contract

As a shell developer,
I want `/settings/{integrations,webhooks,billing}` declared in `src/routes/app-routes.ts`,
so that the user module no longer imports `@/components/coming-soon` and those pages never wait on
the remote.

**Dependency:** dependent on 1.1 (both edit `tests/unit/tooling/performance-serving.test.ts`).

**FRs/NFRs:** FR-5; NFR-7.

**Files:**

- `src/routes/app-routes.ts` (three protected routes with the existing named `coming-soon` loader);
- `settings/routes/index.ts` (three routes removed);
- `tests/unit/routes/app-routes.test.ts`, the settings route-contract unit test, and
  `performance-serving.test.ts` and `coming-soon-contract.test.ts` under `tests/unit/tooling/`
  (loader counts 5 → 8 in `app-routes.ts`, 3 → 0 in the settings contract).

**Acceptance criteria:**

1. (positive) **Given** a seeded user **When** they open each of the three paths **Then** the
   coming-soon page renders under `AppLayout` as today. Verified by: existing e2e and visual specs;
   `make check-e2e-route-coverage`.
2. (negative) **Given** the settings contract **When** the performance-serving test reads it
   **Then** it holds no static or dynamic import of `@/components/coming-soon`. Verified by: unit.
3. (edge) **Given** a signed-out visitor on `/settings/billing` **When** the guard runs **Then** it
   redirects to `/sign-in` with `state.from` and returns after sign-in. Verified by: unit
   `route-composer.test.tsx`; existing post-login e2e.

**Gates:** standing set.

### Story 2.3: Replace bare `@mui/material` imports with deep imports

As a shell or remote developer,
I want no source file to import the `@mui/material` barrel,
so that the shared scope can share `@mui/material/` by prefix without shipping all of MUI (AD-9).

**Dependency:** independent.

**FRs/NFRs:** FR-15 (prerequisite, AD-9); NFR-4, NFR-10.

**Files:**

- the 37 files that import `@mui/material` bare: 21 under `src/components/` and 16 under `auth/`;
- `eslint.config.mjs`: a `no-restricted-imports` entry for the exact path `@mui/material`, added to
  every `src/**` block that sets the rule (flat config replaces it per block);
- `tests/unit/config/eslint-policy.test.ts`; a must-fail case run through the resolved config.

**Acceptance criteria:**

1. (positive) **Given** the rewritten files **When** `make lint-eslint` runs **Then** it reports
   nothing, and `@mui/material/Box`, `@mui/material/styles` still pass. Verified by: gate.
2. (negative) **Given** a probe `import { Box } from '@mui/material'` in `src/` **When** the policy
   test lints it **Then** it fails with the new message; `import type` from the barrel fails too.
   Verified by: unit must-fail case.
3. (edge) **Given** the production build **When** the bundle-size report runs **Then** the eager
   entry is not larger than on `main` and no visual baseline changes. Verified by: CI
   `bundle size`; CI visual.

**Gates:** standing set.

### Story 2.4: Invert the error classes into the platform

As a remote developer,
I want the `ApiError` family and `ErrorParser` in the platform,
so that the shell's error parser no longer imports the user module and `instanceof` holds across
builds.

**Dependency:** dependent on 1.2, 2.1, 2.2, 2.3.

**FRs/NFRs:** FR-3, FR-7 (census 4 → 3); NFR-1, NFR-2, NFR-5.

**Files:**

- `u/lib/api-errors/*`, `u/lib/is-api-error.ts`, `u/types/api-errors/*` and
  `u/types/lib/is-api-error.ts` (the type file `u/lib/is-api-error.ts` imports) → `p/errors/`
  (types in `p/errors/types/`); `src/utils/error/*` and `src/utils/types/error/*` → `p/errors/`;
  `src/utils/error/{di,tokens}.ts` → `p/errors/{di,tokens}.ts`; aggregator import;
- `u/index.ts` (the `ApiError` re-export goes; module importers use `@platform/errors`);
- `config/di-collaborator-policy.js` (the error-class carve-out re-pointed to `p/errors/**`);
- new `tests/unit/tooling/module-boundary-census.test.ts`: two shrink-only lists, the shell files
  that import `src/modules/user/**` (KPI-4, now 3: aggregator, registry, `protected-layout.ts`) and
  the shell paths the module imports (KPI-3).

**Acceptance criteria:**

1. (positive) **Given** an `AuthenticationError` constructed in module code **When** `ErrorParser`
   handles it **Then** `instanceof ApiError` is true and the mapped `UiError` equals today's.
   Verified by: integration test across the boundary under `tests/integration/platform/errors/`.
2. (negative) **Given** a shell file that imports `src/modules/user/**` and is not on the census
   list **When** the census test runs **Then** it fails; a list entry with no matching import also
   fails, so the list can only shrink. Verified by: unit with fixture inputs.
3. (edge) **Given** the DI-collaborator gate **When** a logic class value-imports an error class
   from `@platform/errors` **Then** the carve-out admits it, and `ApiErrorCodes` still passes as a
   constant map. Verified by: `tests/unit/tooling/di-collaborator-gate.test.ts`.

**Gates:** standing set.

### Story 2.5: Move the configuration layer into the platform

As a shell or remote developer,
I want runtime config, the env reader, zod and the config types in the platform,
so that both builds read configuration through one shared module while the preloaded seed stays in
shell source.

**Dependency:** dependent on 2.4.

**FRs/NFRs:** FR-1, FR-13 (invariants kept); NFR-14.

**Files:**

- `src/config/runtime/**` → `p/runtime-config/**` (with its `{di,tokens}.ts` and `README.md`);
  `src/config/env/**` except `preloaded-auth-token.ts` → `p/env/`; `src/config/zod.ts` and
  `src/config/types/**` (including `ModuleRegistrar`) → `p/config/`;
- `src/config/env/preloaded-auth-token.ts` stays and imports `@platform/env`;
- `src/config/dependency-injection-config.ts`, `rsbuild.config.ts` (only if it imports a moved
  file); `tests/unit/tooling/{runtime-config-contract,preloaded-auth-seed-gate}.test.ts` paths;
- doc links to the runtime README in `CLAUDE.md`, `docs/feature-flags.md` (R-3).

**Acceptance criteria:**

1. (positive) **Given** the inline `app-runtime-config` block **When** the app boots **Then**
   `appConfigSource.load()` reads it and `useFeatureFlag('forgotPassword')` answers as before.
   Verified by: moved unit tests; `runtime-config-contract.test.ts` four-place flag contract.
2. (negative) **Given** a malformed block **When** the boot path runs **Then** it throws before
   `createRoot`, and an `APP_CONFIG_FLAG_*` naming an unknown flag still stops the container.
   Verified by: moved unit test; existing bats for `render-app-config.js`.
3. (edge) **Given** the production image **When** the seed gate scans it **Then** neither seed
   identifier appears, and only `src/config/env/preloaded-auth-token.ts` names them in `src/`.
   Verified by: CI `preloaded-auth seed gate`; `preloaded-auth-seed-gate.test.ts`.

**Gates:** standing set, plus `make check-env-sync` and the CI
`security testing / preloaded-auth seed gate` job.

### Story 2.6: Move the infrastructure services into the platform

As a shell or remote developer,
I want the HTTPS client, resilience, error handling, error reporting, security events, the locale
formatter and the service types in the platform,
so that the remote calls the same single instance of each service the shell uses.

**Dependency:** dependent on 2.5.

**FRs/NFRs:** FR-1; NFR-1, NFR-2, NFR-18.

**Files:**

- `https-client`, `resilience`, `error`, `error-reporting`, `security-events`, `locale-formatter`
  and `types` under `src/services/` → `p/<same>`, each with its `{di,tokens}.ts`; exports
  `./https-client`, `./resilience`, `./error-handling`, `./error-reporting`, `./security-events`,
  `./locale`;
- `src/config/dependency-injection-config.ts`, `src/i18n.js` (formatter core import);
- R-2 rewrites: `config/di-collaborator-policy.js` scope (`src/services/**` mirrored under `p/`) and
  `EXEMPT_RENDER_PATH_FILES`; `.dependency-cruiser.js` `components-no-direct-injectable-import`,
  `no-feature-direct-http-client`, `no-store-direct-http-client`; `eslint.config.mjs`
  `noRawIntlSelectors` lifted only inside `p/locale-formatter/`.

**Acceptance criteria:**

1. (positive) **Given** a REST call and an Apollo operation **When** they run **Then** each carries
   `X-Request-Id` and the one session `X-Correlation-Id`, and deadline and retry behave as before.
   Verified by: moved unit and integration tests (msw).
2. (negative) **Given** a logic class that value-imports `FetchHttpsClient` from the platform
   **When** the DI-collaborator gate runs **Then** it fails as it did for `src/services/**`.
   Verified by: re-pointed fixture in `di-collaborator-gate.test.ts`.
3. (edge) **Given** `1234.5` in `uk` and `en` **When** the currency formatter runs **Then** the
   outputs stay `1 234,50 ₴` and `₴1,234.50`, and a raw `Intl.NumberFormat` outside
   `p/locale-formatter/` still fails ESLint. Verified by: moved unit tests; ESLint fixture.

**Gates:** standing set.

### Story 2.7: Move observability and invert the user-specific scrubbers

As an operator,
I want one observability core shared by shell and remote, with the user-specific scrubbers and the
Apollo link factory owned by the module,
so that telemetry stays single and attributable while the platform carries no user-service code.

**Dependency:** dependent on 2.6.

**FRs/NFRs:** FR-1, FR-4; NFR-18.

**Files:**

- `src/services/observability/**` → `p/observability/**`, except `apollo-link-factory.ts` →
  `u/lib/apollo/` and the social-callback and two-factor text scrubbers → `u/lib/scrubbing/`;
- `p/observability/pii-scrubber.ts` gains `use(scrubber: TextScrubber)`; `TextScrubber` in
  `p/observability/types/`;
- the module registers its two scrubbers when its route-contract entry evaluates: today
  `auth/routes/index.ts`, from Story 3.5 the `./routes` expose `u/index.ts`;
- `u/config/{di,tokens}.ts` takes the `ApolloLinkFactory` registration; R-2 rewrite of
  `no-apollo-client-outside-data-layer`.

**Acceptance criteria:**

1. (positive) **Given** the user route contract has evaluated **When** Sentry `beforeSend` gets an
   event with a social-callback `code` and a password **Then** both are scrubbed. Verified by:
   unit under `tests/unit/platform/observability/` and `tests/unit/modules/user/lib/scrubbing/`.
2. (negative) **Given** `p/observability/**` **When** depcruise runs **Then** no file imports
   `@apollo/client`. Verified by: `make lint-deps` (a dedicated must-fail fixture lands with
   `platform-is-leaf` in Story 2.21).
3. (edge) **Given** an empty `REACT_APP_SENTRY_DSN` **When** the app boots **Then** observability is
   a no-op and no SDK chunk loads. Verified by: moved unit test; `paint-path-graph.test.ts`.

**Gates:** standing set.

### Story 2.8: Move the shared libraries and generic hooks into the platform

As a shell or remote developer,
I want the reliability, connectivity, live-region, locale-catalog and notification-outlet
libraries and the generic hooks in the platform,
so that chunk recovery, offline state and the outlet store stay single instances across builds.

**Dependency:** dependent on 2.7.

**FRs/NFRs:** FR-1, FR-4 (D4 rule); NFR-16.

**Files:**

- `src/lib/{reliability,connectivity,live-region,locale-catalog,notifications}` → `p/<same>`;
- the hooks that a shell or platform file imports at the end state (D4, architecture §4 table):
  `use-page-title`, `use-arrival-focus`, `use-notifications` with
  `src/hooks/types/notifications-port.ts`, and `src/utils/use-focus-on-mount.ts` → `p/hooks/`;
  exports `./hooks/<hook>`;
- **not moved here:** `use-abortable-submit`, `use-submit-retry`, `use-once-callback`,
  `use-arrival-notice` and `use-connectivity`, with their `src/hooks/types/*` files. Only module
  files import them at the end state, so Story 2.11 moves them into the module; until then they
  stay in `src/hooks/`. `use-async-list` and `use-feature-flag` stay shell;
- `src/routes/types/navigation-state.ts` → `p/routes/types/navigation-state.ts`, because the
  platform hook `use-arrival-focus` imports it; this story creates the `./routes` export
  (Story 2.13 adds the rest of the route types to it);
- R-2 rewrites: `no-shared-ui-to-http-client` (`^src/(components|hooks|providers|routes|lib)/`)
  extended to the matching `p/` folders; `tests/unit/tooling/performance-serving.test.ts` import
  paths of `ChunkRetryLoader`.

**Acceptance criteria:**

1. (positive) **Given** a page chunk that fails once **When** the route loads **Then** it re-imports
   once and renders. Verified by: moved `route-mapper.test.tsx`; `performance-serving.test.ts`.
2. (negative) **Given** a protected route whose chunk fails twice **When** it loads **Then** it never
   reloads the document and shows the route error. Verified by: moved unit tests.
3. (edge) **Given** offline then online **When** a form is shown **Then** `UIOfflineNotice`
   announces both states as today. Verified by: moved unit tests; jest-axe.

**Gates:** standing set.

### Story 2.9: Invert DI through `ContainerProvider`

As a remote developer,
I want `useService` and the deferred auth actions to resolve through a platform container holder
that the shell fills,
so that the platform never imports the shell aggregator and a failed remote registrar never breaks
the shell's DI.

**Dependency:** dependent on 2.8.

**FRs/NFRs:** FR-2 (AD-3, M3); NFR-11.

**Files:**

- new `p/di/container-provider.ts`, the **holder** (`ContainerProvider`: `use(name, source)`,
  `load(name)`, `current()`), and `p/di/types/registrar-source.ts`. The holder names tsyringe by
  `import type` only and reaches the container through `import('tsyringe')` inside `load`, so it
  adds no tsyringe to the eager graph (R4-10);
- `src/providers/di/use-service.ts` and its barrel → `p/di/use-service.ts`, the **bridge**
  (`useMemo` over `containerProvider.current().resolve(token)`). It imports the holder as
  `@vilnacrm/crm-platform/di/container`, the specifier every other consumer uses;
- **two `exports` entries (R4-5):** `./di` → `p/di/use-service.ts` and `./di/container` →
  `p/di/container-provider.ts`. Only code that calls `useService` imports `./di`.
  `src/index.tsx`, `auth/stores/index.ts` (`DeferredAuthActions.load()`) and the auth provider
  loader import `./di/container`; none imports `./di`. The entry only registers the source with
  `use` and loads no chunk at boot; the other two call `containerProvider.load('shell')`;
- **import order inside `load` (R5-7).** `load(name)` awaits the source first and only then
  awaits `import('tsyringe')`. The shell source's `load()` imports the aggregator, whose first
  import is `reflect-metadata` (`src/config/dependency-injection-config.ts:1`), so the polyfill
  is evaluated before anything evaluates tsyringe, as it is today;
- new `src/config/shell-registrar-source.ts` (`ShellRegistrarSource`, existing `*Source` suffix;
  shell code, covered and in the mutation scope): its `load()` holds the dynamic import of
  `@/config/dependency-injection-config`. New `tests/unit/config/shell-registrar-source.test.ts`.
  `src/index.tsx` gains one call, `containerProvider.use('shell', shellRegistrarSource)`, and no
  thunk (R4-9);
- new `tests/unit/tooling/entry-wiring.test.ts` (R4-9). `src/index.tsx` is excluded from coverage
  (`jest.config.ts:70`), so nothing in it is mutated either. The test pins the file's count of
  functions, `catch` clauses, `if` statements, conditional and logical expressions, optional
  chains and `import()` calls to the counts at `cb7b54f2a` (two arrow functions, one `catch`, two
  `if`, one conditional, none of the rest). A story may add calls to the file, never a branch;
- every route contract whose page calls `useService` awaits `containerProvider.load('shell')` in its
  loader (settings routes today);
- `.dependency-cruiser.js` and `scripts/ci/depcruise-rule-fixtures.mjs` (R4-5):
  `no-paint-path-import-di-bridge` keeps its `from` and `reachable: true`, and
  `no-eager-shell-import-di-bridge` keeps its `from` and its direct edge; both now target the
  bridge file, `^src/platform/di/use-service[.]ts$`, not the folder. Each keeps its must-fail
  fixture, re-pointed at the bridge, and gains a silent fixture in which the same importer
  reaches `src/platform/di/container-provider.ts`;
- `no-di-config-import-outside-composition-root` (`.dependency-cruiser.js:434-439`): the
  exemption `'^src/providers/di/use-service[.]ts$'` is deleted, because the bridge no longer
  imports the aggregator. `'^src/config/shell-registrar-source[.]ts$'` takes its place, because
  that file is now the one importer of the aggregator; the list keeps its length;
- R-2 rewrites: `scripts/ci/probe-di-component-gates.mjs`,
  `tests/unit/tooling/component-di-gate.test.ts`, and the `use-service` path that
  `tests/unit/tooling/performance-serving.test.ts:968` names.

> Assumption (R4-5): the bridge reaches the holder through the package specifier, not a relative
> path. In the host build that request is a consume of the `./di/container` share key, and in the
> Story 5.1 tarball it stays a reference to the sibling entry, never an inlined second holder.
> There is one holder across builds because the host build is the only provider of both keys
> (each has a path-request `import`, architecture §7), the remote consumes both with
> `import: false`, and the Story 3.5 plugin fails a remote that bundles any `src/platform/**`
> module. If the first federated build (Story 3.4) shows the in-platform specifier resolving to
> a second module, the bridge imports `./container-provider` relatively instead: the host
> compiles that file once, so the module is the same, and nothing else changes.
>
> Assumption (R4-5, R4-9): swapping the dead `use-service` exemption for the
> `shell-registrar-source` one is not a widening. The rule lists the sanctioned importers of the
> aggregator; R4-9 moves that import out of the uncovered `src/index.tsx` into a covered class,
> and the list names the class file in place of the importer that stopped importing. A fixture
> pins both directions (AC 5).

**Acceptance criteria:**

1. (positive) **Given** `load('shell')` has resolved **When** a settings page calls
   `useService(AUTH_TOKENS.AuthRepository)` **Then** it gets the registered instance. Verified by:
   unit; one loader test per settings route asserting the await.
2. (negative) **Given** no load yet **When** `current()` is called **Then** it throws
   `container not loaded`; **and given** a `user` source that rejects **When** `load('shell')`
   runs **Then** it resolves while `load('user')` rejects. Verified by: unit (M3).
3. (edge) **Given** three concurrent `load('shell')` calls **When** they settle **Then** the source
   ran once; **and** tsyringe and the aggregator stay off the eager `/sign-in` graph, the holder
   holding no static value import of tsyringe; **and** (R5-7) a recording source and a mocked
   `tsyringe` module show the source settled before the tsyringe module was evaluated, and a
   holder copy that imports tsyringe first fails that assertion. Verified by: unit with a
   counting source; `paint-path-graph.test.ts`.
4. (negative, R4-5) **Given** a fixture in which an auth file reaches `p/di/use-service.ts`
   through a shared component, and one in which `src/routes/x.ts` imports it **When** the
   depcruise fixtures run **Then** `no-paint-path-import-di-bridge` and
   `no-eager-shell-import-di-bridge` fire, each alone; **and given** the same two importers
   reaching `p/di/container-provider.ts` **Then** both rules stay silent. Verified by:
   `depcruise-rules.test.ts`; `component-di-gate.test.ts`.
5. (negative, R4-5) **Given** fixtures in which `src/platform/di/use-service.ts` and
   `src/components/x.ts` each import the aggregator **When** the depcruise fixtures run **Then**
   `no-di-config-import-outside-composition-root` fires for both, while
   `src/config/shell-registrar-source.ts` importing it stays silent. Verified by:
   `depcruise-rules.test.ts`.
6. (edge, R4-9) **Given** `ShellRegistrarSource` with a mocked aggregator module **When** `load()`
   runs **Then** it resolves that module's registrars and a rejected import rejects; **and given**
   a copy of `src/index.tsx` with one more arrow function, `catch`, `??`, `?.`, conditional or
   `import()` **When** `entry-wiring.test.ts` runs **Then** each copy fails. Verified by: unit;
   must-fail rows.

**Gates:** standing set.

### Story 2.10: Move the shell-shared UI seams and the theme into platform `ui` entries

As a shell or remote developer,
I want the `ui-*` seams that both the shell and the module use, and the theme, served once from the
platform,
so that no seam is duplicated while toolkit blockers tk#191–#199 stay open (D4).

**Dependency:** dependent on 2.9.

**FRs/NFRs:** FR-1, FR-4; NFR-3, NFR-7, NFR-12.

**Files:**

- `ui-button`, `ui-live-status`, `ui-link`, `route-fallback`, `ui-breakpoints`, `ui-typography`,
  `ui-container` and `render-with-theme.tsx` under `src/components/`, with their
  `src/components/types/*`, → `p/ui/<same>`; exports `./ui/<seam>`. Each has a shell or platform
  importer at the end state (architecture §4 table);
- `src/components/ui-color-theme/index.ts` and `src/components/types/ui-color-theme` →
  `p/ui/ui-color-theme/`: it is its own folder, not part of `ui-typography`; its one importer is
  `ui-typography/theme.ts`, so it is platform-internal and gets no `exports` entry;
- **not moved here:** `ui-link-button`, `ui-form-field` and `ui-form-input-field`. Their importers
  are `ui-form`, `ui-password-field` and module files, all module code at the end state, so
  Story 2.11 moves them into the module (D4);
- `src/components/error-boundary/` is split: `ui-error-boundary.tsx`, `error-fallback.tsx`,
  `styles.ts`, `i18n/` and `src/components/types/error-boundary` → `p/ui/error-boundary/` (export
  `./ui/error-boundary`); the route-error family (`route-error*.tsx`, `error-page-loader.ts`,
  `error-page-status-detector.ts`) stays in the shell next to its only importers,
  `src/routes/route-composer.tsx` and `src/routes/route-mapper.tsx`;
- `src/components/ui-notification-outlet/`, `src/hooks/use-notification-announcement.ts` and their
  types → `p/ui/notification-outlet/` (export `./ui/notification-outlet`); `n/` and
  `settings/routes/user-profile/index.tsx` import it from there;
- `src/components/types/{ui-app-shell,ui-sidebar}` → `p/ui/types/` (export `./ui/types`): they are
  type-only and import only `react` and platform `routes` types, and the settings user-menu types
  import them;
- `src/providers/mui-theme/**`, `src/components/types/providers/`, `src/styles/types/` and
  `src/styles/{theme,colors,focus-ring}.ts` → `p/ui/theme/`; export `./ui/theme`;
- `tests/unit/platform/platform-specifier.test.ts` gains the coverage-placement assertion of
  standing rule R-1 and the error-boundary import assertion of AC 5;
  `tests/unit/styles/{colors,focus-ring}.test.ts` move to `tests/unit/platform/ui/theme/`;
- stories move (R-1); `tests/unit/tooling/storybook-story-coverage.test.ts`;
- R-2 rewrites in `no-shared-ui-to-http-client`, the jsx-a11y and testid scopes, and
  `tests/unit/a11y/**` imports.

**Acceptance criteria:**

1. (positive) **Given** every page **When** the visual and a11y lanes run **Then** zero baselines
   change and jest-axe passes on the moved seams. Verified by: CI visual, accessibility; unit a11y.
2. (negative) **Given** a fixture under `p/ui/` that imports the HTTPS client **When** the depcruise
   fixtures run **Then** `no-shared-ui-to-http-client` fires. Verified by: re-pointed must-fail
   fixture.
3. (edge) **Given** the submit button in its busy state **When** it renders **Then** the
   `&&.Mui-disabled` grey `#E1E7EA` and the white spinner are unchanged, and the `mui-theme` chunk
   stays off the eager path. Verified by: moved unit tests; `performance-serving.test.ts`.
4. (edge, coverage) **Given** every file this story moves **When** its old and new paths are matched
   against `jest.config.ts` `collectCoverageFrom` **Then** no file goes from counted to excluded;
   `src/styles/colors.ts` and `src/styles/focus-ring.ts` (both counted at `p/ui/theme/` once they
   leave `**/styles/**`; `theme.ts` stays excluded by the existing `**/theme.ts` pattern) are
   each covered by their direct test, moved with them; and coverage stays 100 %. Verified by:
   `platform-specifier.test.ts`; `tests/unit/platform/ui/theme/{colors,focus-ring}.test.ts`; unit
   coverage.
5. (negative, R3-8) **Given** every file under `p/ui/error-boundary/` **When**
   `platform-specifier.test.ts` reads its import specifiers **Then** none is an `@/` alias or a
   relative path that leaves `p/`, so no platform file imports the shell route-error family or
   `@/components/error-page`; a must-fail row holding such an import fails. Verified by: the unit
   assertion committed in this story; `platform-is-leaf` joins it in Story 2.21 and the assertion
   stays.

> Assumption: `ui/notification-outlet` is a platform entry although the shell build never imports
> it (two notifications-module stories and the settings page do). Its provider in the share scope
> comes from the host's path-request `import` (architecture §7), which Story 3.4 proves.
>
> Assumption: the error-boundary split keeps every error-page import in the shell, so no shell
> injection prop is needed: the module's `AuthErrorBoundary` renders the platform `UIErrorBoundary`
> and `ErrorFallback` directly, and only the shell route composer and mapper render `RouteError`.

**Gates:** standing set, plus `storybook testing`.

### Story 2.11: Move the remote-only UI seams and assets into the user module

As a remote developer,
I want the `ui-*` seams, hooks and assets that only the user module uses to live in the module,
so that they leave with the remote and the platform stays small (D4, research §1 assumption).

**Dependency:** dependent on 2.10.

**FRs/NFRs:** FR-4, FR-6 (prerequisite); NFR-3, NFR-7.

**Files:**

- `config/module-shape.json`: `components` added to `module.allowedFolders` and
  `tests.moduleAllowedFolders` (AD-1 §3, reviewed one-word edit); `module-shape.test.ts`. The folder
  is justified: `ui-form`, `ui-password-field`, `ui-server-field-error` and the skeleton seams are
  shared by `auth` and `settings`; settings may not import auth (`settings-layer-edges.test.ts`) and
  a cross-feature import is banned, so the only legal home is module level;
- `scripts/ci/depcruise-rule-fixtures.mjs`: a corrected fixture `u/components/x.tsx` that
  `module-allowed-folders` admits, beside the existing must-fail `u/widgets/x.ts`;
- under `src/components/`: `ui-form`, `ui-password-field`, `ui-server-field-error`,
  `ui-password-policy-rules`, `ui-checkbox`, `ui-pin-input`, `skeletons`, `ui-back-to-main`,
  `ui-text-link`, `ui-status-badge`, `ui-outlined-small-button`, and, by the D4 rule (a file is
  platform only when a shell or platform file imports it at the end state; architecture §4
  table), `ui-form-field`, `ui-form-input-field`, `ui-link-button` and `ui-offline-notice`, each
  with its `src/components/types/*` folder → `u/components/`;
- from `src/hooks/`: `use-abortable-submit`, `use-submit-retry`, `use-once-callback`,
  `use-arrival-notice` and `use-connectivity` → `u/hooks/` (`hooks` is already an allowed module
  folder); `src/hooks/types/{use-abortable-submit,use-once-callback,use-submit-retry}.ts` →
  `u/types/hooks/`. `use-connectivity` reads the store from `@platform/connectivity`, and
  `use-arrival-notice` the navigation-state types from `@platform/routes`;
- `module-boundary-census.test.ts` gains the D4 check: every `./hooks/*` and `./ui/*` key of
  `p/package.json` `exports` has at least one importer under `src/` outside `u/` (a shell file,
  the notifications module, or another platform file; stories count, tests do not);
- the module users of `@/assets/{icons,notification}` → feature `assets/` (the shared
  `shell/chevron-left.svg` is copied, research §1);
- `config/i18n-catalog-policy.json` (the `ui-password-policy-rules` and `ui-offline-notice`
  catalog paths).

**Acceptance criteria:**

1. (positive) **Given** sign-in, sign-up, recovery and settings **When** the visual and a11y lanes
   run **Then** zero baselines change. Verified by: CI visual, accessibility.
2. (negative) **Given** a fixture `u/widgets/x.ts` **When** the depcruise fixtures run **Then**
   `module-allowed-folders` still fires, **and** the corrected fixture `u/components/x.tsx` stays
   silent. Verified by: must-fail and corrected fixtures in `depcruise-rules.test.ts`.
3. (edge) **Given** settings importing `u/components/ui-form` **When** `settings-layer-edges.test.ts`
   runs **Then** settings still never imports auth; **and** `make verify-scaffold` passes with the
   widened shape. Verified by: unit; scaffold gate.
4. (negative, D4) **Given** a fixture `exports` map with a `./ui/x` or `./hooks/x` entry whose only
   importers are files under `u/` **When** the census test runs **Then** it fails naming the entry;
   on the real tree it passes, with `ui/notification-outlet` admitted through its
   notifications-module importers. Verified by: unit with fixture inputs.
5. (edge) **Given** the five hooks and four seams this story moves **When** `make lint-deps` runs
   **Then** no shell or platform file imports them, and the census KPI-3 list drops their old
   paths. Verified by: gate; unit.

**Gates:** standing set, plus `make verify-scaffold`, `storybook testing`.

### Story 2.12: Give the module its user-service helpers; keep the generated contract in place

As a remote developer,
I want the user-service URL helpers in the module and the generated contract owned by it in place,
so that the remote owns its backend contract and the platform names no user-service type.

**Dependency:** dependent on 2.11.

**FRs/NFRs:** FR-4, FR-6 (prerequisite); NFR-1, NFR-15, NFR-19.

**Files:**

- `src/utils/{user-service-api-url,get-graphql-url}.ts` → `u/lib/`, with their tests;
- `src/api/{generated,contracts}`, `codegen.ts`, `scripts/codegen.sh` and the contract scripts
  **do not move** (run summary M6); `src/api/README` or `src/api/contracts/README.md` gains one
  line saying the folder is the user module's generated contract and leaves with it.

> Assumption (M6): moving `src/api/generated` would either re-point the `collectCoverageFrom`
> exclusion, which the gate ratchet's set `no-grow` reads as "exclusion added", or drop it, which
> pulls 20 generated GraphQL document constants into coverage and the Stryker mutate scope under
> `break: 100`. Keeping the folder where it is changes no exclusion, no `.gitleaks.toml` path, no
> codegen or contract-script path. The FR-6 rule (Story 2.21) names `src/api/generated/` as the
> module's one generated dependency, and FR-7's ban on every other `src/**` file (Story 3.12) keeps
> it the module's, so the module owns it in fact. The `crm-user` bootstrap keeps the same paths
> (Stories 6.1, 6.3), and the later deletion pull request removes the folder and its exclusion
> from crm, a strengthening.

**Acceptance criteria:**

1. (positive) **Given** the moved helpers **When** `make codegen-check` runs **Then** the generated
   files are fresh and the pins agree, with no codegen path changed. Verified by: gate (also in
   `main verification`).
2. (negative) **Given** a shell file outside the module importing `u/lib/user-service-api-url`
   **When** the census test runs **Then** `module-boundary-census.test.ts` fails, because the file
   is not on the shrink-only list. Verified by: unit. (The ban on shell imports of
   `src/api/generated/` is Story 3.12's AC, where the FR-7 rule lands, M6.)
3. (edge) **Given** this story's diff **When** the gate ratchet runs **Then** it reports no
   exclusion added, unlabelled, and `.gitleaks.toml` is unchanged. Verified by: CI `gate ratchet`;
   `supply-chain-gates.test.ts`.

**Gates:** standing set, plus `make codegen-check`, CI `contract testing`, `supply-chain security`.

### Story 2.13: Split route types and route paths between platform, shell and module

As a remote developer,
I want the module to own its route paths and the platform to own the route-contract types,
so that the shell keeps only its own paths and the route-coverage gate reads the composed set
(Q-E).

**Dependency:** dependent on 2.12.

**FRs/NFRs:** FR-24; NFR-5.

**Files:**

- `src/routes/types/*` except `protected-layout.ts` and `navigation-state.ts` → `p/routes/types/`;
  exports `./routes`;
- new `p/routes/platform-route-paths.ts` (`PLATFORM_ROUTE_PATHS`: `signIn`, `settings`, `home`);
  the module's three `ROUTE_PATHS.home` reads and the platform `ErrorFallback` switch to it;
- the user keys of `src/routes/route-paths.ts` → new `u/lib/route-paths.ts` (`USER_ROUTE_PATHS`);
  shell keys stay; `src/components/ui-app-shell/navigation-items.ts` links
  `PLATFORM_ROUTE_PATHS.settings`;
- `scripts/ci/check-e2e-route-coverage.ts` reads both sets, fails on a key present in both, and
  recognises `path: USER_ROUTE_PATHS.<key>` bindings for the allowlist expiry scan;
  `tests/unit/scripts/check-e2e-route-coverage.test.ts`; e2e helpers that import user paths.

> Assumption: `PLATFORM_ROUTE_PATHS` carries `settings` as well as `signIn`, because the shell's
> navigation links `/settings` (`navigation-items.ts:47`). The platform constants are hrefs the
> shell links to, not route keys, so the coverage gate does not count them as a third set.
> Assumption: `home` joins it here, not in Story 2.8 as the readiness check suggested, because this
> story creates the constant; `ErrorFallback` reads the shell `ROUTE_PATHS.home` between 2.10 and
> 2.13, which no rule forbids before Story 2.21 turns `platform-is-leaf` on.

**Acceptance criteria:**

1. (positive) **Given** 23 keys across shell and module **When** `make check-e2e-route-coverage`
   runs **Then** every key maps to its existing manifest row and it passes. Verified by: gate.
2. (negative) **Given** a fixture where `signIn` appears in both sets **When** the gate runs **Then**
   it fails naming the key. Verified by: must-fail fixture in the gate's unit test.
3. (edge) **Given** `PLATFORM_ROUTE_PATHS.signIn` and `USER_ROUTE_PATHS.signIn` **When** a unit test
   compares them **Then** they are equal, so the guard's redirect target cannot drift; **and**
   `PLATFORM_ROUTE_PATHS.settings` and `.home` equal the shell `ROUTE_PATHS` values. Verified by:
   unit.

**Gates:** standing set, plus `make check-e2e-route-coverage`.

### Story 2.14: Give the shell a platform session store

As an end user,
I want my session held by one shell-owned store that every protected route reads,
so that a protected page never depends on the user module being loaded to know I am signed in.

**Dependency:** dependent on 2.13.

**FRs/NFRs:** FR-8 (store and seeding; AD-4), FR-13; NFR-11, NFR-14.

**Files:**

- new `p/session/session-store.ts` (`SessionStore` over a zustand store of
  `{ token, refreshToken, email }`: `token`, `subscribe`, `establish`, `end`, `seed`),
  `p/session/use-session-token.ts`,
  `p/session/types/*`; export `./session`;
- `auth/stores/use-auth-store.ts`: the token slice delegates to `sessionStore`; 2FA, pending
  session, loading and error flags stay;
- `auth/stores/use-auth-token.ts` removed; its callers (the guard, `use-post-login-redirect`,
  `use-session-refresh`) use `useSessionToken`;
- new `src/config/env/session-seed-source.ts` (`SessionSeedSource`, existing `*Source` suffix;
  shell source beside the seed file, covered and in the mutation scope): `read()` returns the
  sandbox demo-restore token when there is one, otherwise `preloadedAuthTokenSeed.read()`. New
  `tests/unit/config/env/session-seed-source.test.ts`. `src/index.tsx` gains one call,
  `sessionStore.seed(sessionSeedSource.read())`, before `root.render`; the `?.` and `??` live in
  the class, not in the uncovered entry (R4-9). `use-auth-store.ts` stops importing the seed
  file, so `session-seed-source.ts` is its only importer;
- `tests/unit/tooling/{state-architecture-contract,preloaded-auth-seed-gate}.test.ts`,
  `tests/utils/reset-client-stores.ts`.

**Acceptance criteria:**

1. (positive) **Given** a seeded token in the test-harness build **When** `/` loads **Then** the
   user is signed in, and a successful sign-in calls `establish` once. Verified by: unit; existing
   seeded e2e and the seeded Lighthouse audit path.
2. (negative) **Given** the production image **When** the seed gate scans it **Then** it holds no
   seed identifier, and `SessionStore` never imports `preloaded-auth-token.ts`. Verified by: CI
   `preloaded-auth seed gate`; source contract in `preloaded-auth-seed-gate.test.ts`.
3. (edge) **Given** `seed(null)` **When** a subscriber is attached **Then** the user stays signed
   out, and `end('signed-out')` notifies once and calls `observabilityCore.clearUser()`. Verified
   by: unit.
4. (edge, R4-9) **Given** a demo-restore token, then none with a preloaded seed, then neither
   **When** `sessionSeedSource.read()` runs **Then** it returns the restore token, the seed and
   `null` in turn; **and** `entry-wiring.test.ts` (Story 2.9) still passes, so the entry gained a
   call and no branch. Verified by: unit; the tooling test.

**Gates:** standing set, plus the CI seed gate.

### Story 2.15: Let the remote plug in its renewer; move the expiry timer and sign-out

As an end user,
I want my session refreshed before it expires and signed out cleanly, with the shell still working
when the user module cannot load,
so that a remote outage costs me its pages, never the shell.

**Dependency:** dependent on 2.14.

**FRs/NFRs:** FR-9, FR-10 (AD-4); NFR-11, NFR-16.

**Files:**

- `p/session/types/{session-renewer,session-grant,session-end}.ts`; `SessionStore` gains
  `provide`, `rejected`, `refresh`;
- `auth/utils/{session-expiry-handler,access-token-expiry-parser}.ts` → `p/session/` unchanged;
  new `p/session/use-session-refresh.ts` and `p/session/use-sign-out.ts`;
- the sandbox restore half of `sandbox-demo-session-provider.ts` → `p/session/`; the credential
  match stays in auth;
- new `auth/data-providers/session-renewal-adapter.ts` (`SessionRenewalAdapter`, lazy: loads the
  DI graph on first use) wrapping `SessionTokenProvider` and `RestSignOutRepository`; registered
  with `sessionStore.provide(…)` when the user route-contract entry evaluates (as in Story 2.7);
- sign-in submit, e-mail-token redemption and the sandbox match call `establish`;
  `auth/stores/{session-renewal-loader,use-sign-out}.ts` removed.

**Acceptance criteria:**

1. (positive) **Given** a token near its `exp` and two concurrent expiry triggers **When** the
   timer fires **Then** one `RefreshTokenUser` request is sent and the new token is established.
   Verified by: integration (msw); unit of `useSessionRefresh`.
2. (negative) **Given** no renewer **When** `rejected()` or `refresh()` runs **Then** each answers
   `refused`, sign-out clears locally, and the shell keeps rendering; a renewer whose `signOut`
   rejects is captured and still clears. Verified by: unit.
3. (edge) **Given** `/sign-in` **When** the eager graph is computed **Then** it holds no tsyringe,
   Apollo or zod, and the adapter loads the DI graph only on its first call; sign-out lands on
   `/sign-in` with focus on `<main>`. Verified by: `paint-path-graph.test.ts`; unit with a counting
   loader; existing sign-out e2e.

**Gates:** standing set.

### Story 2.16: Move two-factor status out of the outlet context

As a settings user,
I want my two-factor status kept by the user module itself,
so that the shell's outlet context carries only the session and settings behaves as today.

**Dependency:** dependent on 2.15.

**FRs/NFRs:** FR-11.

**Files:**

- new `u/lib/two-factor/two-factor-status-store.ts` (`TwoFactorStatusStore`), cleared through
  `sessionStore.subscribe` when the token becomes `null`;
- the auth writers; `settings/routes/user-profile/index.tsx` and
  `settings/hooks/use-two-factor-settings.ts` read the store;
- `p/routes/types/protected-outlet-context.ts` drops `twoFactorStatus` and `setTwoFactorStatus`;
  the guard stops providing them.

**Acceptance criteria:**

1. (positive) **Given** a signed-in user **When** they enable and disable two-factor in settings
   **Then** the page shows each state as today. Verified by: integration; existing settings e2e.
2. (negative) **Given** a known status **When** the user signs out **Then** the store is cleared and
   a new sign-in does not see the old value. Verified by: unit.
3. (edge) **Given** a deep link to `/settings` after a reload with a seeded token **When** the page
   loads **Then** the status is fetched as before. Verified by: integration.

**Gates:** standing set.

### Story 2.17: Render the recovery-codes banner through the `shell.banner` slot

As a signed-in user with few recovery codes left,
I want the reminder banner exactly where it is today,
so that moving its owner into the remote changes nothing I see.

**Dependency:** dependent on 2.16.

**FRs/NFRs:** FR-12; NFR-7, NFR-12. Composition-only; no Figma surface.

**Files:**

- `p/routes/types/{route-module,shell-slot}.ts`: `RouteModuleShell.banner?: ShellBannerLoad`,
  `ShellSlotKey` and `ShellChunkSource` gain `banner` / `app-shell:banner`;
- `src/routes/{shell-slot-factory,protected-layout-loader}.ts`;
  `src/components/layouts/{app-layout,app-layout-frame}.tsx` render the slot where
  `outletContext.banner` renders today;
- `settings/routes/index.ts` declares `shell.banner`; the existing banner markup and
  `use-recovery-codes-banner.ts` move into the slot component; the guard stops producing `banner`.

**Acceptance criteria:**

1. (positive) **Given** a user whose `recoveryCodesRemaining` is low **When** `/` renders **Then**
   the banner appears in the same place with the same markup. Verified by: CI visual (zero diffs);
   unit of `AppLayoutFrame`.
2. (negative) **Given** a contract with no `banner` **When** the slot resolves **Then** nothing
   renders and the layout does not shift. Verified by: unit `shell-slot-factory`.
3. (edge) **Given** a banner chunk that fails to load **When** `/` renders **Then**
   `slotFailureReporter` reports it and the header and navigation stay usable. Verified by: unit;
   jest-axe on the frame.

**Gates:** standing set.

### Story 2.18: Let the user menu read its layout from its slot props

As a signed-in user,
I want the user menu to behave exactly as today on desktop and mobile,
so that it no longer needs the shell's internal layout hook.

**Dependency:** dependent on 2.17.

**FRs/NFRs:** FR-6 (prerequisite), D1; NFR-7, NFR-12. Composition-only; no Figma surface.

**Files:**

- the user-menu slot component under `settings/` and its tests: `useShellLayout` from
  `@/components/ui-app-shell` is replaced by the `layout` prop `ShellSlotHostProps` already passes;
- `module-boundary-census.test.ts` drops the `ui-app-shell` entry.

**Acceptance criteria:**

1. (positive) **Given** both layouts **When** the user menu opens **Then** it renders as today.
   Verified by: unit with each `layout` value; CI visual (zero diffs).
2. (negative) **Given** the module **When** the census test runs **Then** no module file imports
   `@/components/ui-app-shell`. Verified by: unit.
3. (edge) **Given** keyboard-only use **When** the menu is opened and closed **Then** focus order
   and return are unchanged. Verified by: `app-shell-keyboard.a11y.spec.ts` (CI).

**Gates:** standing set.

### Story 2.19: Serve the footer and content-width seams from the platform

As an end user on the public auth pages and on settings,
I want the footer and the page width unchanged,
so that the module can stop importing shell-only components.

**Dependency:** dependent on 2.18.

**FRs/NFRs:** FR-4, FR-6 (prerequisite); NFR-7. Composition-only; no Figma surface.

**Files:**

- `src/components/ui-footer` (with `src/assets/icons/logo/vilna-logo.svg`, which only it imports)
  and `src/components/ui-shell-content` → `p/ui/` entries;
  `src/components/layouts/footer-loader.ts` imports the platform entry;
- the module's three `ui-shell-content` importers and its `ui-footer` importer;
  `module-boundary-census.test.ts`;
- `social-networks-comparison.stories.tsx` (module story) stops importing
  `@/components/layouts/app-layout.styles` and stages its width with story-local `sx`.

> Assumption: the module story's shell-layout import is replaced with story-local `sx` staging,
> because a module file, stories included, may not import a shell layout once Story 2.21 seals the
> module; the story's rendered width is unchanged and `storybook testing` checks it.
>
> Assumption: architecture §4 lets `AppLayout` own the content width instead. Doing so would wrap
> shell pages that are not wrapped today and risk NFR-7, so both seams become platform `ui`
> entries, which §4 names as the alternative.

**Acceptance criteria:**

1. (positive) **Given** every audited page **When** the visual lane runs **Then** zero baselines
   change. Verified by: CI visual.
2. (negative) **Given** the module **When** the census test runs **Then** it imports neither
   `@/components/ui-footer` nor `@/components/ui-shell-content`. Verified by: unit.
3. (edge) **Given** the public auth pages **When** they load **Then** the footer still loads lazily
   through `ThemedChunkLoader`. Verified by: `performance-serving.test.ts`.

**Gates:** standing set.

### Story 2.20: Make `ProtectedRoute` a shell guard over the platform session

As a shell developer,
I want the route guard to live in the shell and read only the platform session,
so that protected routes of every module work without the user module and `protected-layout.ts` no
longer imports it.

**Dependency:** dependent on 2.19.

**FRs/NFRs:** FR-8 (AD-4), FR-7 (census 3 → 2); NFR-16.

**Files:**

- `auth/components/protected-route/index.tsx` → `src/components/layouts/protected-route.tsx`,
  re-exported from `src/routes/protected-layout.ts` (the lazy `protected-layout` chunk stays);
- it reads `useSessionToken`, arms `useSessionRefresh`, keeps `useSessionRedirectState` (moved to
  `p/session/`) and redirects to `PLATFORM_ROUTE_PATHS.signIn`; outlet context
  `ProtectedSessionContext = { signOut, session }`;
- `.dependency-cruiser.js`: `no-routes-import-feature-internals` loses its `protected-route/`
  exemption (line 573); fixture updated; census entry removed.

**Acceptance criteria:**

1. (positive) **Given** a signed-out visitor on `/settings` **When** the guard runs **Then** it
   redirects to `/sign-in` with `state.from`, and after sign-in returns to `/settings` with focus
   on `<main>`. Verified by: unit; existing post-login e2e.
2. (negative) **Given** a fixture in `src/routes/` importing a feature's `components/protected-route`
   **When** the depcruise fixtures run **Then** the rule fires with no exemption. Verified by:
   must-fail fixture.
3. (edge) **Given** sign-out from a protected page **When** `/sign-in` renders **Then**
   `state.focusMain` focuses `<main>` once and is cleared so Back never refocuses. Verified by:
   existing `use-arrival-focus` unit tests; sign-out e2e.

**Gates:** standing set.

### Story 2.21: Seal the platform and module boundaries

As a remote developer,
I want depcruise and ESLint to prove that the platform imports nothing from the shell and that the
module imports only itself, the platform, the toolkit and third-party packages,
so that the boundary cannot regress before the module leaves the repository.

**Dependency:** dependent on 2.20.

**FRs/NFRs:** FR-6, KPI-3; NFR-4, NFR-5, NFR-17.

**Files:**

- `.dependency-cruiser.js`: `platform-is-leaf` (`^src/platform/` reaches nothing else under
  `src/`) and `user-module-platform-toolkit-only` (`^src/modules/user/` reaches only itself,
  `src/platform/` and the generated contract `src/api/generated/` under `src/`, run summary M6);
  `platform-declared-entries-only` (NFR-17, architecture §3: from `^src/` outside `^src/platform/`
  into `^src/platform/`, `pathNot` the target files of `src/platform/package.json` `exports`, read
  when the config loads, so an import of an undeclared platform file fails and no second copy can
  be bundled into the remote); fixtures in `scripts/ci/depcruise-rule-fixtures.mjs`, overlaps in
  `alsoFires` and `DOCUMENTED_SUBSET_OVERLAPS` when one co-fires;
- `eslint.config.mjs`: `no-restricted-imports` for `@/platform`, `@/platform/*`, the bare
  `@vilnacrm/crm-platform` and relative paths into `src/platform`; `eslint-policy.test.ts`;
- module `@/i18n` imports become `i18next` (the shared default instance);
- `tests/unit/tooling/eslint-policy.test.ts` (or `eslint-gate-fixtures.mjs`): a module file
  importing `@/api/generated/graphql` lints clean (M6, FR-6 admits it);
- `config/di-collaborator-policy.js`: the platform entries join the public-barrel carve-out;
- `module-boundary-census.test.ts`: the KPI-3 list is empty.

**Acceptance criteria:**

1. (positive) **Given** the tree **When** `make lint-deps` and `make lint-eslint` run **Then** both
   report nothing and the census KPI-3 list is empty. Verified by: gates; unit.
2. (negative) **Given** a module fixture importing `src/components/x`, a platform fixture importing
   `src/routes/x`, and a shell file importing `@/platform/x` **When** the fixtures run **Then**
   each fails its rule and nothing else fires. Verified by: must-fail fixtures.
3. (edge) **Given** a module fixture importing `@vilnacrm/ui-toolkit/ui-button` and `react-hook-form`
   **When** the fixtures run **Then** it passes; **and** no platform entry re-exports an
   `@injectable()` class. Verified by: corrected fixture; `di-collaborator-gate.test.ts`.
4. (negative, NFR-17) **Given** a module fixture importing a platform file that is not an `exports`
   target (for example `src/platform/di/types/registrar-source.ts`, which neither DI entry
   targets) **When** the depcruise fixtures run **Then** `platform-declared-entries-only` fires
   and nothing else does; the corrected fixtures importing the `./di` entry file
   (`use-service.ts`) and the `./di/container` entry file (`container-provider.ts`) stay silent
   (R4-5: both are `exports` targets since Story 2.9). Verified by: must-fail and corrected
   fixtures in `depcruise-rules.test.ts`.
5. (positive, M6) **Given** a fixture `u/x.ts` importing `src/api/generated/graphql.ts` **When** the
   depcruise fixtures run **Then** `user-module-platform-toolkit-only` stays silent (its `pathNot`
   names the folder), **and** a module file importing `@/api/generated/graphql` lints clean.
   Verified by: corrected fixture; `eslint-policy.test.ts`.
6. (positive, full tree) **Given** the whole tree with every new rule on **When** `make lint-deps`
   runs **Then** it reports zero violations; the architecture §4 move-map check found no unplaced
   import target, and the eleven crossing edges it listed are removed by Stories 2.4, 2.7, 2.9,
   2.13, 2.14, 2.18 and this story (`@/i18n`). Verified by: `make lint-deps`; CI
   `dependency cruiser`.

> Assumption: the shell-side half of M6 is ESLint's (Story 3.12), because the depcruise
> `options.exclude.path: '^src/api/generated/'` drops every edge into the folder. Switching it to
> `doNotFollow` was rejected: the edges would then reach `injectable-classes-no-value-imports`
> through the `*-mutation.ts` value re-exports and could need a DI-policy carve-out, a widening.

**Gates:** standing set, plus `make verify-scaffold`.

## Epic 3: The user module loads as a federated remote

The user module builds from this repository as remote `user`, is served by the shell images under
`/remotes/user/<version>/`, is found through runtime config, and its routes are discovered at
navigation while the shell's own routes never wait for it. A remote failure shows the accessible
route error and leaves the shell working. FRs: FR-7, FR-13–FR-32, FR-34, FR-35, FR-37, FR-38,
FR-40.

### Story 3.1: Declare the shared scope in one map both builds read

As a shell or remote developer,
I want one `config/federation-shared.mjs` with every shared singleton, its version and its
`requiredVersion`,
so that both builds agree on the shared scope and a mismatch is impossible to configure silently.

**Dependency:** dependent on 2.21.

**FRs/NFRs:** FR-15 (AD-8, AD-9, M1, Q-C); NFR-17.

**Files:**

- new `config/federation-shared.mjs` with **one** export, the factory
  `createFederationShared({ platformManifest, packageManifests, platformImportRoot, development })`,
  which returns `{ hostShared, remoteShared }`. `platformManifest` is the parsed platform
  `package.json`; `packageManifests` maps each shared package name to its installed manifest
  (for `version` and `requiredVersion`); `platformImportRoot` is the path request prefix of the
  platform source (`./src/platform` in crm); `development` is a boolean that adds the one key
  only development builds request (below). The file holds no repository path and reads no file
  itself, so Story 5.4 can ship it byte for byte; the two rsbuild configs call it with crm's
  inputs through `scripts/rsbuild/federation-shared-inputs.ts`, and `crm-user`, which builds only
  a remote, passes the installed package's manifest and no import root;
- **host imports (M1 as corrected, architecture §7):** for every platform key
  `@vilnacrm/crm-platform/<entry>`, `hostShared` sets `import` to
  `<platformImportRoot>/<exports target>`, a path request, so the host build force-includes the
  entry. The share plugin provides a bare request only when the host build resolves it
  (`ProvideSharedPlugin.js:94-116, 183-200`), so declaring the key alone would leave an entry that
  only the remote imports without a provider. Package keys (`react`, `react-dom` and their
  subpaths, `tsyringe`, `reflect-metadata`) keep a bare request, because the shell build imports
  them; Story 3.4 proves both on the built shell;
- **explicit `react*` keys (R3-4):** the map writes them out; none is found by a grep. They are
  `react` and `react-dom`; `react/jsx-runtime`, which no source file names: the compiler's
  automatic JSX runtime emits it for every component, and `@mui/material`, `@mui/system`,
  `@mui/styled-engine`, `@mui/private-theming` and `@emotion/react` import it from inside the
  bundles; `react-dom/client` (`src/index.tsx`); and, in development maps only,
  `react/jsx-dev-runtime`, which the compiler emits in development builds. Read at `cb7b54f2a` in
  the installed packages: no shared or bundled package imports another `react/…` or
  `react-dom/…` subpath (`@apollo/client` names `react-dom/server` and `react-dom/test-utils`,
  but only in entry points the browser bundle never imports);
- new `tests/unit/config/federation-shared.test.ts`;
- new `tests/unit/tooling/platform-specifier-shared.test.ts` (NFR-17): scans the module source
  for `@vilnacrm/crm-platform/*` specifiers.

> Assumption (R3-4): `react/jsx-dev-runtime` is a key only when `development` is true. A
> production shell never resolves that request, so as a production key it would have no provider
> and the Story 3.4 share-scope check would fail; in development both builds compile JSX to it,
> so the host's development build provides it.

**Acceptance criteria:**

1. (positive) **Given** the map **When** the test reads it **Then** every entry is a singleton with
   `strictVersion: true` and an explicit `requiredVersion` equal to the installed major range, and
   `react*`, `tsyringe`, `reflect-metadata` and each platform entry are explicit keys with
   `import: false` on the remote side; **and** on the host side every platform key has an `import`
   that starts with `./`, equals `<platformImportRoot>/<exports target>` and names an existing
   file, while no package key has one; **and** (R5-2) every host platform key has an explicit
   `version` equal to the `version` of `src/platform/package.json`, because a path-request
   provide registers the configured `version` and infers none
   (`ProvideSharedPlugin.js:98-101, 193`). Verified by: unit.
2. (negative) **Given** inputs where a platform export lacks a key, or `@apollo/client` or the bare
   `@mui/material` appears **When** the checker runs **Then** it fails. Verified by: must-fail table
   in the same test.
3. (edge, R3-4) **Given** the map **When** the test reads it **Then** its `react*` keys are exactly
   `react`, `react-dom`, `react/jsx-runtime` and `react-dom/client`, plus `react/jsx-dev-runtime`
   when `development` is true, and there is no `react/` or `react-dom/` prefix key; **and** a grep
   of `u/` and `p/` finds no other `react/…` or `react-dom/…` specifier (a new one fails until it
   is a key). The list is written out because a source grep cannot see a request the compiler
   emits or one a bundled third-party package makes. Verified by: unit, with must-fail rows for a
   map without `react/jsx-runtime` and for a production map holding `react/jsx-dev-runtime`; the
   proof on the artifacts is Story 3.5 AC 6 and Story 3.6 AC 7.
4. (negative, NFR-17) **Given** every `@vilnacrm/crm-platform/*` specifier under `u/` **When**
   `platform-specifier-shared.test.ts` runs **Then** each is both a key of
   `src/platform/package.json` `exports` and a `remoteShared` key, and there is no prefix key
   `@vilnacrm/crm-platform/`; a must-fail row with an undeclared specifier makes it fail. Verified
   by: unit (the build-time half is Story 2.21's `platform-declared-entries-only`).
5. (negative, R2-1) **Given** a factory call with no `platformImportRoot` **When** `hostShared` is
   read **Then** it throws, so a host can never be configured with bare platform keys; **and** a
   platform key whose host `import` is the bare specifier fails the checker. Verified by: must-fail
   rows in `federation-shared.test.ts`.
6. (edge, R2-13) **Given** the module's source text **When** the test reads it **Then** it holds no
   `src/` path literal and no `readFileSync`, and its only export is the factory. Verified by:
   unit.

**Gates:** standing set.

### Story 3.2: Add `remotes.user` to runtime config with one validation rule in three layers

As the team lead,
I want the remote's manifest path to be validated runtime config,
so that a deploy can point at any published version without a rebuild and a bad value stops the
container before it serves.

**Dependency:** dependent on 2.21.

**FRs/NFRs:** FR-27, FR-28 (validation), FR-29 (AD-10: the shell derives the pure
`remoteEntry.js`); NFR-13.

**Files:**

- `p/runtime-config/app-config-schema.ts` (`remotes` is an optional strict
  object `{ user: ManifestPath }`), `p/runtime-config/app-config-source.ts`
  (`remotePath('user')` by `split('/')` and one per-segment pattern), new
  `src/lib/federation/remote-entry-url.ts` (`RemoteEntryUrl`, shell-only, next to the
  `remote-module-loader.ts` Story 3.3 adds; architecture §4 and §7);
- `u/package.json` gains `version`, set to the root `package.json` `version` (`0.3.0` at
  `cb7b54f2a`): while the remote is built here its version is the crm release version;
- `public/index.html` committed block pins `/remotes/user/<root version>/mf-manifest.json`;
  `scripts/render-app-config.js` (`APP_CONFIG_REMOTE_USER_ENTRY`); one shared fixture table read
  by all three layers;
- `tests/unit/tooling/runtime-config-contract.test.ts` (also: the pinned path version, the root
  version and `u/package.json` `version` are equal); bats for the entrypoint.

**Acceptance criteria:**

1. (positive) **Given** `/remotes/user/0.3.0/mf-manifest.json` or `…/1.2.3-rc.1/…` **When** each
   layer validates it **Then** it passes, and `RemoteEntryUrl` yields
   `/remotes/user/0.3.0/remoteEntry.js`. Verified by: unit; bats.
2. (negative) **Given** an absolute URL, another prefix, `..`, a query, a fragment, `latest`, a
   double slash or a missing version **When** the container starts or the browser boots **Then**
   the entrypoint exits non-zero and the boot throws, from the same fixture rows. Verified by:
   bats; unit.
3. (edge) **Given** a block with no `remotes` **When** it is parsed **Then** it is valid, and the
   pattern stays at star height 1 so `security/detect-unsafe-regex` passes. Verified by: unit;
   `make lint-eslint`.
4. (negative, R2-7, R2-8) **Given** the committed `public/index.html` pin, the root `package.json`
   and `u/package.json` **When** the contract test compares them **Then** the served path version
   equals the root version and the module version; a fixture where any one of the three differs
   fails naming the file. Verified by: unit must-fail table in `runtime-config-contract.test.ts`.

**Gates:** standing set, plus `bats testing`.

### Story 3.3: Add the federation runtime, `RemoteLoadError` and `RemoteModuleLoader`

As an end user,
I want a remote that fails to load, or loads with a mismatched shared library, to become one
recoverable error,
so that only its pages fail and the shell reports it once.

**Dependency:** dependent on 3.2.

**FRs/NFRs:** FR-16 (error mapping), FR-17 (M2), FR-26 (error; AD-6), AD-10 (pure-entry
registration); NFR-15, NFR-18, NFR-22.

**Files:**

- `package.json`: `@module-federation/runtime` (2.9.4, already in `bun.lock`) moves into
  `dependencies`; `bun.lock`; `enhanced` and `rsbuild-plugin` stay devDependencies;
- new `p/reliability/remote-load-error.ts` (`RemoteLoadError`, strategy `reload`, messageKey
  `error_boundary.chunk_load`, `cause`), accepted by `recoverableErrorGuard`;
- new `src/lib/federation/remote-module-loader.ts` (`RemoteModuleLoader`: reads
  `appConfigSource.remotePath('user')` lazily, `registerRemotes` once, `loadRemote` behind a
  `ChunkRetryLoader`, tags `remote.user.version`), the only runtime-API import site;
- new `tests/unit/tooling/federation-shape.test.ts` (single import site).

**Acceptance criteria:**

1. (positive) **Given** a mocked runtime **When** `load('routes')` runs twice **Then** the remote is
   registered once with the derived `remoteEntry.js`, loaded once, and observability is tagged
   with the version. Verified by: unit.
2. (negative) **Given** a load that rejects twice, a `strictVersion` error from `loadShare`, or no
   configured path **When** `load` runs **Then** it rejects with `RemoteLoadError` after one retry
   (none without a path), and no new i18n key exists. Verified by: unit; `make lint-i18n`.
3. (edge) **Given** the production closure **When** the licence, Trivy and SBOM gates run **Then**
   they pass with no allowlist change. Verified by: `make lint-licenses`, `make lint-lockfile`; CI
   `supply-chain security / dependency scan` and `sbom / generate`.

**Gates:** standing set, plus CI `supply-chain security` and `sbom`. The ADR drift gate is met by
the ADR files of this pull request.

### Story 3.4: Make the shell a federation host

As a shell developer,
I want the shell build to be a Module Federation host with no static remotes,
so that it can load the remote at run time under the unchanged CSP.

**Dependency:** dependent on 3.1, 3.3. Opens series L.

**FRs/NFRs:** FR-14 (AD-7), FR-15 (built share scope), FR-16, FR-40 (share-scope half); NFR-10,
NFR-13, NFR-17, NFR-21.

**Files:**

- `rsbuild.config.ts`: `pluginModuleFederation` with `name: 'crm_shell'`, `remotes: {}`,
  `shared: hostShared`, `shareStrategy: 'loaded-first'`, `dts: false`,
  `manifest.fileName: 'federation/shell-manifest.json'`, `asyncStartup`,
  `provideExternalRuntime`, `disableSnapshot`, `target: 'web'`, no `getPublicPath`;
- `tests/unit/tooling/auth-runtime-deps.test.ts`: the MF-off pin is removed and replaced by the
  host assertions in `federation-shape.test.ts`;
- new `scripts/ci/check-remote-contract.mjs` with its **shell-side share-scope half**, and Makefile
  `check-remote-contract` (row in `tests/bats/make-target-coverage.tsv`). It reads the built
  shell's share scope from `dist/federation/shell-manifest.json` `shared` and the expected keys
  from `remoteShared`, and fails unless the scope holds every key the remote marks
  `import: false`, at a version that satisfies the remote's `requiredVersion`. Story 3.6 adds the
  built-remote comparison and Story 3.15 the exposes shape, both to the same script and target;
- **how the check gets the built `dist/` (R4-8).** The `e2e testing` job has no image-build step:
  `make test-e2e` builds the test-harness image through its `start-prod` prerequisite. The recipe
  is therefore `check-remote-contract: start-prod`, which builds and starts the same stack
  (`up -d --no-recreate`, so the `make test-e2e` that follows reuses the image and the containers
  and nothing is built twice). It then copies the built tree out of the running container with
  `docker compose cp prod:/app/dist $(REMOTE_CONTRACT_PROBE_DIR)`
  (`./dist-remote-contract-probe`, removed first, and added to `.gitignore` and `.dockerignore`
  unless a pattern already covers it), and runs
  `node scripts/ci/check-remote-contract.mjs --dir $(REMOTE_CONTRACT_PROBE_DIR)` through
  `$(PLAYWRIGHT_DOCKER_CMD)`: the `playwright` service bind-mounts the checkout at `/app` and
  holds the installed packages whose manifests the shared map reads. In
  `.github/workflows/e2e-testing.yml` the step sits after "Verify every route has e2e/visual
  coverage" and before "Run Playwright tests"; `tests/bats/makefile_targets.bats` pins the recipe;
- **served files (R4-11).** `dist/federation/` is part of the deployable image and of the release
  tarball, so its files are public on purpose: `shell-manifest.json`, the
  `shell-manifest-stats.json` the manifest plugin writes beside it, and `initial-load-set.json`.
  They hold chunk names, share keys and versions and no secret, they get the `**` response
  headers, and the seed gate scans them like every non-map file. `check-remote-contract.mjs`
  fails when the built `dist/federation/` holds any other file;
- new `tests/unit/scripts/check-remote-contract.test.ts` with fixture manifests;
  `ci-job-hygiene.test.ts` if it pins the job's steps;
- **initial load set (R3-1).** With `asyncStartup` and a non-eager `shared` map, every shared
  module the entry consumes leaves the entry chunks for async chunks that start-up awaits before
  the entry module runs: a non-eager shared module sits behind an `AsyncDependenciesBlock`
  (`ProvideSharedModule.js:81-83`, `ConsumeSharedModule.js:88-90`). rsbuild writes those chunks
  under `dist/static/js/async/`, which neither the Rspack hint nor `bundle-size-report.mjs`
  counts as the entrypoint. This story therefore measures the **initial load set**: the entry
  chunks plus every shared-module chunk, and every chunk of a build-time remote, that the host's
  start-up awaits before the entry runs. A shared key the host only provides (a platform entry
  only the remote imports) is not in it;
- new `scripts/initial-load-set.js` (dependency-free CommonJS, like
  `scripts/security-headers.js`): it derives the set from the build's stats, never from a list
  of names, and reads and validates the emitted `dist/federation/initial-load-set.json`
  (`{ entry: [...], awaited: [...] }`, paths relative to `dist/`);
- **the derivation fails closed (R4-3).** It takes the host `shared` map beside the stats and
  throws unless `entry` is non-empty; `awaited` is non-empty whenever the map is; and, for every
  shared key that an entry chunk or an awaited chunk consumes, the set holds the provider chunk
  of that key and every other chunk of its chunk group. The closure is transitive: the keys a
  provider chunk consumes are followed until no chunk is added. A consumed key with no provider
  chunk in the stats is an error, not an omission. The reader that the report and the Story 3.11
  renderer call rejects a set file with an empty `entry` or `awaited` list as well;
- new `tests/e2e/federation/initial-load-set.spec.ts` (R4-3): the control on the **built** shell,
  in the `e2e testing` lane against the test-harness image, three desktop engines. It reads
  `/federation/initial-load-set.json` from the served app and opens `/forbidden`, a shell route
  that needs no remote, twice:
  - **the set is enough:** every `static/js` request outside `entry ∪ awaited` and every
    `/remotes/**` request is aborted. React still mounts: the route fallback's status region or
    the route error's `<h1>` is visible (one `locator.or`, no conditional);
  - **the set holds nothing spare:** only the first `awaited` file is aborted. React does not
    mount: `#root` stays empty after the entry script has loaded;
- that spec and the console gate: it sets no `allowedConsoleErrors`, and
  `tests/e2e/utils/fixtures.ts` is not edited. It imports `test` from `@playwright/test`, as the
  mobile-lane specs do, records every `pageerror` and every `console` error itself, and asserts
  both lists in full. First case: no `pageerror`; the page chunk's failed load is in the console
  list and every other line names a chunk the test aborted. Second case: at least one
  `pageerror`, and every one names the aborted file. An unexpected line fails the test, and so
  does a missing expected one. `tests/e2e/route-coverage.tsv` needs no row: no route is added,
  and the gate checks that each row names an existing spec, not that each spec has a row. Local
  runs use `--workers=1`;
- `playwright.config.ts` (R5-5): the dev server emits no `/federation/initial-load-set.json`,
  so the spec cannot pass under `make test-e2e ENV=dev`, and `test.skip` is banned. The
  `chromium-dev` project therefore ignores the folder: a new constant
  `DEV_DESKTOP_LANE_IGNORE = [DESKTOP_LANE_IGNORE, '**/e2e/federation/**']` is its
  `testIgnore`. `mobile-chrome-dev` matches `**/e2e/mobile/**` only and is not edited, and the
  five production projects are not edited, so CI still runs every federation spec in the three
  desktop engines. `tests/unit/tooling/mobile-playwright-lane.test.ts` (line 47 pins the
  `chromium-dev` `testIgnore`) follows: it pins the new constant and both of its patterns;
- new `scripts/rsbuild/initial-load-budget-plugin.ts`, added to `rsbuild.config.ts` `plugins`: in
  `onAfterBuild` of every production build (exactly the builds the Rspack hint fails today) it
  derives the set, writes the JSON, sums the raw bytes of its files and throws when the sum
  exceeds `raw.maxInitialEntrypointBytes`, read through the same `requireBudget` call the hint
  uses. The Rspack `performance` block is not edited;
- `scripts/bundle-size-report.mjs`: the "initial entrypoint" row and the
  `gzip.maxInitialEntrypointBytes` check sum the gzip size of the same set, read from
  `<dir>/federation/initial-load-set.json`. The head side (`--dir`) fails when the file is
  missing, names a file that is not on disk, or leaves out a JS file that sits directly under
  `static/js` (today's definition, so the measured set can only grow). The base side
  (`--base-dir`, `main` before this pull request) may lack the file and keeps today's definition;
- new `tests/unit/scripts/{initial-load-set,initial-load-budget-plugin,bundle-size-report}.test.ts`;
- `.github/workflows/bundle-size.yml` `paths` (R4-4): `config/federation-shared.mjs`,
  `scripts/rsbuild/**` (the shared inputs, the budget plugin and, from Story 3.5, the shared
  config and the remote's plugin), `scripts/initial-load-set.js` and `scripts/security-headers.js`
  join the filter. The last is an existing import of `rsbuild.config.ts` that the filter misses
  today; the new test below requires it;
- new `tests/unit/tooling/build-input-path-filters.test.ts` (R4-4). It selects every workflow that
  has a `paths` filter and whose steps run `rsbuild build`, `scripts/build-remote-user.sh` or a
  make target whose recipe runs one of them, and fails when it selects none. At `cb7b54f2a` that
  is `bundle-size.yml` alone. For each it asserts that every file `rsbuild.config.ts` imports,
  transitively, outside `src/` and `node_modules` matches an entry of the filter, and that every
  entry without a wildcard names an existing file. Story 4.1 adds the remote config as a second
  root.

`config/performance-budget.json` is not edited, and neither budget value changes.

> Assumption (R4-4): four workflows carry a `paths` filter at `cb7b54f2a`. `bundle-size.yml`
> builds the shell and is corrected here and in Story 4.1. `storybook-testing.yml` builds
> Storybook with its own webpack config and `image-optimization.yml` builds nothing.
> `dockerfile-performance.yml` builds the image, and so the bundle inside it, but its filter is
> keyed to the image definition: it lists no `src/**` and no `rsbuild.config.ts` today, so the
> new inputs would not make it consistent, and the bytes they move are gated by `bundle size`.
> It is left as it is and stays outside the test's selection; the image itself is also built by
> the unfiltered `security testing`, `supply-chain security`, `sbom` and `e2e testing` jobs.
>
> Assumption (R5-5): the whole `tests/e2e/federation/` folder leaves the dev lane, not this spec
> alone. The specs later stories add there (3.6, 3.11, 3.14, 3.15) all assert the built image:
> its 404, its rendered hints, its manifests. The dev lane is local and not CI-gating, and its
> federated flows stay covered by the existing e2e specs through the Story 3.7 proxy.
>
> Assumption (R4-3): the console text of a failed chunk load differs per engine and comes from
> React's caught-error log and react-router's boundary. The spec's expected patterns are pinned
> from the first CI run; the rule does not change: every line expected, every expected line seen.
>
> Assumption (R4-3): the shared console guard has no option for an expected `pageerror`, and the
> second case needs exactly one. The spec therefore asserts its own listeners, which is stricter
> than the guard (it also fails when the error is missing), and adds no option to the guard.
>
> Assumption (R4-8): the `playwright` image installs the whole lockfile
> (`Playwright.Dockerfile:29`), so the package manifests are there. If a manifest is missing the
> recipe runs the script in the `dev` service, as `check-auth-seed-gate` does; the step and the
> checks do not change.
>
> Assumption (R4-11): the manifest plugin names its stats file after `manifest.fileName`. If the
> first build shows another name, the allowed list names that file; it stays a closed list.
>
> Assumption: rspack's native `ProvideSharedPlugin` force-includes a path-request `import` at
> `finish_make` as the JS reference does (architecture §7; the Rust source could not be read).
> AC 4 is the proof on the built artifact. If it fails for the platform keys, this story adds a
> lazy share-anchor module in the shell that imports every platform entry, and the check stays.
>
> Assumption: the shell manifest's `shared` list names provide-only entries. If it does not, the
> script reads the share-scope initialisation data of the emitted shell entry instead; the AC and
> the must-fail fixture do not change.
>
> Assumption (R3-12): the round-3 readiness check confirmed the path-request provide in the JS
> reference plugin and in rspack's JS wrapper, not in the Rust code that runs. AC 4 and AC 5 stay
> as written; they are what catches a miss before a browser load.
>
> Assumption (R3-1): the premise was read, not built. In the installed
> `@module-federation/enhanced` 2.9.4 a non-eager provided or consumed shared module is wrapped
> in an async block, and `@rsbuild/core` 2.3.5 emits async chunks under `static/js/async`
> (`distPath.jsAsync`). rspack's native share plugins are taken to mirror the reference. If a
> build shows the shared libraries still inside the entry chunks, the summed check measures the
> same bytes as the hint and stays: it is correct either way.
>
> Assumption (R3-1): rspack's stats JSON marks `consume-shared-module` modules and the chunks of
> their fallbacks as the reference does. If it does not, the hook reads the same edges from the
> compilation it is handed; the JSON file, the budgets and the fixtures do not change.
>
> Assumption (R3-1): the estimate of architecture §9 (≈ 428 / 138 KB) is a floor. A provided
> module keeps all its exports (AD-9), so the whole-package keys lose today's tree shaking, and
> nothing was built to size that. AC 6 decides; no story reserves headroom by editing a budget.

**Acceptance criteria:**

1. (positive) **Given** the config **When** `federation-shape.test.ts` reads it **Then** every host
   option above holds; **and** the production build passes its Rspack raw-size hints and every
   existing e2e spec passes. Verified by: unit; CI build and e2e.
2. (negative) **Given** a config copy with `getPublicPath`, `dts: true` or a non-strict shared entry
   **When** the shape checker runs **Then** it fails. Verified by: must-fail table.
3. (edge) **Given** the served pages **When** the security-header and e2e lanes run **Then** the
   CSP is byte-identical, no `'unsafe-eval'` is needed, the console gate sees no CSP error, and
   `config/browser-support.json` is untouched while the three engines and both mobile projects
   pass. Verified by: `make lint-security-headers`; CI `security headers`, e2e.
4. (positive, R2-1) **Given** the shell built in CI **When** `make check-remote-contract` runs
   **Then** the built share scope holds every key `remoteShared` marks `import: false`: each
   `react*` key, `tsyringe`, `reflect-metadata` and every platform entry, including
   `ui/notification-outlet`, which no file of the shell build imports, and both DI entries, `di`
   and `di/container` (R4-5). Verified by: the `check-remote-contract` step of CI `e2e testing`.
5. (negative, R2-1, must-fail) **Given** a fixture shell manifest with one `import: false` key
   removed, and one whose version does not satisfy the `requiredVersion` **When** the script runs
   **Then** each fails naming the key; a fixture with every key passes. Verified by:
   `check-remote-contract.test.ts`.
6. (edge, R2-14, R3-1, fallback-C trigger) **Given** the host build with the MF runtime,
   `disableSnapshot` and `target: 'web'` **When** the raw bytes of the initial load set exceed
   `raw.maxInitialEntrypointBytes` (470 000), or its gzip bytes exceed
   `gzip.maxInitialEntrypointBytes` (165 000) **Then** the production build fails in the
   `onAfterBuild` check (raw) or `bundle size` fails (gzip), the story stops, and the Story 4.3
   rule is applied at once: `correct-course` toward fallback C. The Rspack hint stays as it is and
   still fails on the entry chunks alone. No budget is edited and no check is relaxed; this red is
   outside series L, which covers Lighthouse assertions only. Verified by: CI build; CI
   `bundle size`; `gate ratchet` unlabelled.
7. (positive, R3-1) **Given** the shell built in CI **When** the hook and the report run **Then**
   `dist/federation/initial-load-set.json` lists every entry chunk and, under `awaited`, the
   chunks of each shared module the entry consumes (`react`, `react-dom`, the router, the MUI deep
   modules, emotion, i18next and the platform entries the shell imports); both sums are within the
   unchanged budgets; and the "initial entrypoint" row of the sticky comment is that sum. Verified
   by: the fail-closed derivation in the CI build (AC 11) and the control on the built shell
   (AC 12, AC 13), which is what proves the content; CI `bundle size` for the sums.
8. (negative, R3-1, must-fail raw) **Given** a stats fixture whose entry chunks are under
   `raw.maxInitialEntrypointBytes` on their own and whose awaited shared chunk under
   `static/js/async/` pushes the sum over it **When** the hook runs **Then** it throws naming the
   sum and the budget; the same fixture with that chunk provided but consumed by no entry chunk
   passes. Verified by: `initial-load-budget-plugin.test.ts`; `initial-load-set.test.ts`.
9. (negative, R3-1, must-fail gzip) **Given** a fixture dist whose set file lists an awaited chunk
   that pushes the gzip sum over `gzip.maxInitialEntrypointBytes` **When** the report runs
   **Then** it exits non-zero naming the initial load set; fixtures with no set file, with a
   listed file missing, and with an eager `static/js` file left out of `entry` each fail too.
   Verified by: `bundle-size-report.test.ts`.
10. (edge, R3-1) **Given** the fixtures of AC 8 and AC 9 **When** the tests build them **Then**
    their sizes are computed from `config/performance-budget.json`, so no test holds a budget
    literal and a stricter budget needs no fixture edit. Verified by: unit.
11. (negative, R4-3, must-fail) **Given** stats fixtures whose derived set is empty under a
    non-empty `shared` map, holds one level only (a provider chunk whose own consumed key has no
    chunk in the set), or holds a provider chunk without the other chunk of its chunk group, and
    one whose consumed key has no provider chunk at all **When** `scripts/initial-load-set.js`
    runs **Then** each throws naming the key or the chunk, and the complete fixture passes; a set
    file with an empty `entry` or `awaited` list fails the reader. Verified by:
    `initial-load-set.test.ts`; `bundle-size-report.test.ts`.
12. (positive, R4-3, built shell) **Given** the test-harness image **When**
    `initial-load-set.spec.ts` aborts every `static/js` request outside `entry ∪ awaited` and
    every `/remotes/**` request and opens `/forbidden` **Then** React mounts (the route fallback
    or the route error is visible), no `pageerror` is recorded, and every console error names an
    aborted chunk. Verified by: CI `e2e testing`, three engines.
13. (negative, R4-3, built shell) **Given** the same image **When** the spec aborts one `awaited`
    file only **Then** `#root` stays empty and the recorded `pageerror` list is non-empty and
    names only that file, so the set lists no file start-up does not wait for. Verified by: CI
    `e2e testing`.
14. (negative, R4-4, must-fail) **Given** a filter copy without `config/federation-shared.mjs`, a
    config fixture importing an unlisted `scripts/x.ts`, a filter entry naming a file that does
    not exist, and a workflow set in which no filtered workflow builds **When**
    `build-input-path-filters.test.ts` runs **Then** each fails naming the file or the empty
    selection; the real workflow passes. Verified by: unit.
15. (edge, R4-8, R4-11) **Given** a fixture `dist/federation/` holding a fourth file **When**
    `check-remote-contract.mjs` runs **Then** it fails naming the file; **and given** a recipe
    copy that does not depend on `start-prod`, or runs the script before the copy **When** the
    bats suite runs **Then** the row fails. Verified by: `check-remote-contract.test.ts`;
    `makefile_targets.bats`.
16. (edge, R5-5) **Given** `playwright.config.ts` **When** `mobile-playwright-lane.test.ts` reads
    it **Then** `chromium-dev` ignores `**/mobile/**` and `**/e2e/federation/**`, and
    `chromium`, `firefox` and `webkit` keep `testIgnore: DESKTOP_LANE_IGNORE` unchanged; **and
    given** a config copy whose `chromium-dev` lacks the federation pattern, or whose
    production project gains it **Then** the test fails. Verified by: unit.

**Gates:** standing set, plus the `bats` make-target contract and CI `bundle size`; Lighthouse
assertions deferred inside series L.

### Story 3.5: Build the user module as remote `user`

As a remote developer,
I want `rsbuild.remote-user.config.ts` to build the module into `remoteEntry.js` and
`mf-manifest.json` exposing only `./routes` and `./di`,
so that the module ships as its own artifact with today's auth chunk splitting.

**Dependency:** dependent on 3.4, 3.2 (the module version).

**FRs/NFRs:** FR-18 (D1, AD-11), FR-19, FR-15 (no bundled copy); NFR-10, NFR-17.

**Files:**

- new `rsbuild.remote-user.config.ts` and `scripts/rsbuild/shared-config.ts` (SWC decorators,
  `define`, raw budgets shared with the host); `rsbuild.config.ts` reads the shared config;
- the remote gets the `authFormsVendors`, `authForms` and `authPageVendors` cache groups from
  `scripts/auth-forms-chunk-group.ts`; the host keeps its copies until Story 3.10;
- `u/index.ts` default-exports the `RouteModuleRegistry` (`authRoutes`, `settingsRoutes` with
  `shell.userMenu` and `shell.banner`) and becomes the scrubber and renewer registration site;
  `u/config/di.ts` imports `reflect-metadata` first;
- `src/routes/registry.ts` imports the user registry from `u/index.ts` (`@/modules/user`), no
  longer the two feature route contracts, so the module evaluated in-repo is the same expose
  module the remote serves, registrations included, from this story until Story 3.10 removes the
  import; `tests/unit/routes/registry.test.ts`, `route-registry-boundary` and
  `module-boundary-census.test.ts` (the registry keeps one entry, two edges become one);
- new `scripts/build-remote-user.sh`: the single command that runs the remote build into
  `dist-remote-user/` and copies it to `dist/remotes/user/<version>/` (version read from
  `u/package.json`, which Story 3.2 set to the root version; the script exits non-zero when the
  two differ); Makefile `build-remote-user` runs it; `make lint-shell` covers it; new
  `tests/bats/build_remote_user.bats` with a stubbed `bun`; `tests/bats/make-target-coverage.tsv`;
- `federation-shape.test.ts` (remote shape and the second `reflect-metadata` site); a unit test on
  `scripts/rsbuild/shared-config.ts` for the shared raw-size hints;
- new `scripts/rsbuild/bundled-singleton-plugin.ts`, in the remote config's `plugins` only: in
  `onAfterBuild` it fails the remote build when the compilation holds an ordinary (bundled)
  module from a package or platform entry that `remoteShared` marks `import: false` (`react`,
  `react-dom`, `tsyringe`, `reflect-metadata`, `src/platform/**`). A subpath the map misses is
  not shared, so it shows up as exactly such a private copy (R3-4); new
  `tests/unit/scripts/bundled-singleton-plugin.test.ts`.

**Acceptance criteria:**

1. (positive) **Given** the remote config **When** the shape test reads it **Then** `name: 'user'`,
   `filename: 'remoteEntry.js'`, exposes exactly `./routes` and `./di`, `assetPrefix: 'auto'`,
   `externalRuntime`, `dts: false` and `shared: remoteShared` hold; **and** the bats test shows
   `build-remote-user.sh` runs the remote build, then copies into `dist/remotes/user/<version>/`,
   and exits non-zero when the build fails, `u/package.json` has no version, or that version
   differs from the root `package.json` version. Verified by: unit; `build_remote_user.bats`; the
   make-target row.
2. (negative) **Given** a third expose or a missing `reflect-metadata` first import **When** the
   shape test runs **Then** it fails. Verified by: must-fail table.
3. (edge) **Given** a remote asset over 400,000 raw bytes **When** the remote builds **Then** the
   shared Rspack hints fail the build. Verified by: unit on the shared hint config (`hints: 'error'`,
   `maxAssetSize` and `maxEntrypointSize` read from `config/performance-budget.json`, the same
   object both configs use).
4. (positive, R2-4) **Given** the host build of this story **When** the registry composes **Then**
   the user routes come from `u/index.ts`, the two scrubbers and the renewer are registered
   exactly once, and the eager `/sign-in` graph holds no tsyringe, Apollo or zod. Verified by:
   unit `registry.test.ts` (registration counted through spies on `piiScrubber.use` and
   `sessionStore.provide`); `paint-path-graph.test.ts`; CI `bundle size` (eager entry not larger).
5. (negative, R2-4) **Given** a registry that imports a feature route contract directly **When**
   `route-registry-boundary` runs **Then** it fails. Verified by: unit must-fail case.
6. (negative, R3-4, must-fail) **Given** a stats fixture in which the remote bundles
   `react/jsx-runtime` as an ordinary module (its key missing from the map) **When** the plugin
   runs **Then** it throws naming the request; a fixture in which every such request is a
   consumed share passes, and so does the remote build itself. Verified by:
   `bundled-singleton-plugin.test.ts`; the first CI build of the remote (the image builds of
   Story 3.6), two waves before Story 3.10 loads it in a browser.

**Gates:** standing set, plus the `bats` make-target contract and `make lint-shell`.

### Story 3.6: Serve the remote from the shell images; a missing file is a 404

As the team lead,
I want the production and test-harness images to serve `/remotes/user/<version>/` immutably and to
answer 404 for a missing remote file,
so that local and CI serving matches what CloudFront will do (D7).

**Dependency:** dependent on 3.5.

**FRs/NFRs:** FR-20, FR-21 (AD-12, D13), FR-16, FR-40 (built-remote half); NFR-13, NFR-17.

**Files:**

- `Dockerfile` build stages `build` and `build-test-harness` (lines 54-56 and 73-75 at `cb7b54f2a`;
  each chains `bun x rsbuild build && cp -a dist dist-production && find … -delete`):
  `sh scripts/build-remote-user.sh` runs **between** `bun x rsbuild build` and
  `cp -a dist dist-production` in both stages (R3-5), so `dist/remotes/user/<version>/` is inside
  the tree the copy takes and the runtime stages serve. A remote built after the copy would never
  reach `dist-production`. `CMD` drops `serve -s`. `make build-out` and `make start-prod` build
  these stages, so they need no recipe edit; `make build` builds the dev container, not a bundle,
  and is not edited;
- `config/security-headers.json`: `cacheControl` `/remotes/**` →
  `public, max-age=31536000, immutable`, and a `rewrites` entry from
  `!/remotes/**` to `/index.html`; `config/security-headers.schema.json` admits `rewrites` (its
  top level is `additionalProperties: false`); `scripts/security-headers.js` renders it;
  `scripts/render-security-headers.js` carries `rewrites` through to the served `/app/serve.json`;
  `serve.json` regenerated with `make security-headers-generate`;
- **no directory listing (R5-1).** The rewrite `!/remotes/**` leaves every directory URL below
  `/remotes/` unrewritten (`/remotes/user/`, `/remotes/user/<version>/` and any folder under
  it, with or without the trailing slash), and `serve.json` sets no `directoryListing`, so
  serve-handler 6.1.7 would answer each with a 200 HTML listing that it builds without a
  `getHeaders` call (`serve-handler/src/index.js:644-672`): no CSP and none of the
  every-response headers. Under `-s` those URLs returned the shell with the full policy.
  Therefore:
  - `config/security-headers.json` gains the top-level key `"directoryListing": false`;
    `config/security-headers.schema.json` admits it as `const: false` and requires it;
  - `scripts/security-headers.js` renders the key into `serve.json`, and `loadPolicy()` refuses
    a policy whose `directoryListing` is not exactly `false` (a floor added, none moved);
  - `scripts/render-security-headers.js` carries the key through to the served
    `/app/serve.json`;
  - `serve.json` is regenerated. With the key `false` a directory request falls through to the
    404 path (`:675-694`) and is answered with `404.html` under the `/404.html` document rule;
- **the 404 document carries the document headers (R4-1).** Without `-s`, serve-handler answers
  a missing `/remotes/**` file with `dist/404.html` (`serve-handler/src/index.js:492-511`), a
  byte copy of the shell that `scripts/ci/check-auth-seed-gate.mjs` requires, and computes that
  response's headers for the path `/404.html`. Today the document rule (the CSP,
  `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) and `no-cache` name `/index.html`
  only, so the miss would return a bootable copy of the app with no CSP. Therefore:
  - `config/security-headers.json`: `document.source` becomes `document.sources`,
    `["/index.html", "/404.html"]`, and `cacheControl` gains `/404.html` → `no-cache`;
    `config/security-headers.schema.json` follows;
  - `scripts/security-headers.js` renders one document rule per source, with identical headers,
    and `loadPolicy()` refuses a policy whose `document.sources` lacks either path;
  - `scripts/render-security-headers.js` extends `connect-src` and `img-src` on every document
    rule, so a runtime override reaches the 404 document too;
  - `serve.json` is regenerated; `SECURITY.md` names the second source in the sentence
    `security-headers-contract.test.ts` pins (R-3);
- `scripts/ci/check-security-headers.mjs` probes `remoteEntry.js` and a missing
  `/remotes/user/<version>/…` file. On the miss it asserts status 404, the every-response
  headers, the full document header set, `Cache-Control: no-cache` and the exact CSP of `/`,
  compared as it compares `/`, in both boots (with and without the `APP_CONFIG_*` overrides).
  It fetches the directory URLs `/remotes/user/` and `/remotes/user/<version>/` as well and
  holds each to the same assertions, in both boots (R5-1);
  `tests/unit/scripts/check-security-headers.test.ts` gains the must-fail fixture servers of
  AC 9 and AC 11;
- new `tests/e2e/federation/remote-serving.spec.ts`; `tests/bats/security_headers.bats` (the 404
  case, risk K3, and the two directory URLs of AC 11);
  `tests/unit/tooling/{image-hardening,security-headers-contract}.test.ts`,
  `tests/unit/tooling/performance-serving.test.ts` (it pins the Dockerfile `CMD` text at line 205,
  with `-s`; the pin moves to the new `CMD`, still byte-exact; it also gains the build-order pin
  of AC 8, since no test pins the two `RUN` lines at `cb7b54f2a`). The other Dockerfile
  golden-text tests that read the build stages are re-run and edited only where a pin moves:
  `tests/unit/tooling/{supply-chain-gates,bun-migration,preloaded-auth-seed-gate}.test.ts`;
- `scripts/ci/check-remote-contract.mjs` gains the **built-remote share comparison** (R3-4, moved
  here from Story 3.15): it reads `dist/remotes/user/<version>/mf-manifest.json` `shared` beside
  the shell manifest and fails unless every share the **built remote** consumes without a
  fallback, whether or not the shared map lists it, is in the built shell's share scope at a
  version that satisfies the remote's `requiredVersion`. From this story on a missing remote
  manifest fails the check. The Makefile target and the `e2e testing` step exist since Story 3.4
  and are not edited; `tests/unit/scripts/check-remote-contract.test.ts` gains the fixture rows.

> Assumption (R3-4): the built remote's manifest tells a share without a fallback from one with a
> fallback. If it cannot, the script requires every remote `shared` key to which `remoteShared`
> gives no fallback, and fails on any remote `shared` key that `remoteShared` does not hold.
>
> Assumption (R5-1): `directoryListing` is a key of the config schema `serve` validates
> `serve.json` against (`@zeit/schemas/deployment/config-static.js:62`, boolean or array), and
> `false` is accepted. A `node` run of serve-handler 6.1.7 with the planned rewrite confirmed
> the rest: with the key unset `/remotes/user/` and `/remotes/user/<version>/` answer 200 with a
> listing and no policy header; with it `false` both answer 404 with `404.html` and the
> `/404.html` headers. `/remotes` and `/remotes/` do not match `/remotes/**`, so they are still
> rewritten to the shell with the full policy, as are `/` and `/static/`; the key changes no
> other response. Nothing was built or served from the image for this check.
>
> Assumption (R5-8, accepted warning): serve-handler answers a 404 with a JSON body and
> `Content-Type` only, without `getHeaders`, when the request's `Accept` header includes
> `application/json` (`serve-handler/src/index.js:476-486`, read at `:554-557`). No
> `serve.json` key changes that branch, and a navigation, a script request and a preload do not
> send that header. The body is a fixed error object: it is not a document and holds no
> application code. It is recorded here and in the Story 7.1 handoff as a known limit of
> `serve`; no server change is invented for it.

**Acceptance criteria:**

1. (positive) **Given** the production image **When** `/remotes/user/<version>/remoteEntry.js` (the
   root `package.json` version) is fetched **Then** it is 200 with the immutable `Cache-Control`,
   CORP `same-origin` and `nosniff`, while `/index.html` stays `no-cache` and `/settings` still
   serves the shell. Verified by: CI `security headers`; bats.
2. (negative, R2-10) **Given** `/remotes/user/<version>/missing.js` or
   `/remotes/user/9.9.9/remoteEntry.js` **When** it is fetched **Then** the **status code** is 404.
   The miss is told from the shell by the status, not the body: `serve-handler` answers it with
   `dist/404.html` (`src/index.js:492`), a byte copy of `index.html`. AC 9 holds that document to
   the document headers. Verified by: bats; e2e `remote-serving.spec.ts`; the CI probe.
3. (edge) **Given** the generated `serve.json` **When** `make lint-security-headers` runs **Then**
   it matches the policy, no CSP directive or source changes, and the document rule is emitted
   for `/index.html` and for `/404.html` with the same headers; **and** the dive gate's wasted
   bytes stay under its limit. Verified by: gate; CI `dockerfile performance`.
4. (negative) **Given** a policy whose `rewrites` entry has an extra property, or a runtime render
   that drops `rewrites` **When** the schema test and the render test run **Then** both fail.
   Verified by: `security-headers-contract.test.ts`; `tests/unit/scripts/security-headers.test.ts`.
5. (edge, R2-7) **Given** the image **When** the probe lists `dist/remotes/user/` **Then** it holds
   exactly one directory, named by the root `package.json` version, so the immutable path is tied
   to the release version that every release bumps (Story 3.17). Verified by: CI
   `security headers` probe; bats.
6. (edge, R2-16) **Given** the Dockerfile **When** `performance-serving.test.ts` runs **Then** it
   pins the new `CMD` without `-s` byte for byte, and a copy that restores `-s` fails. Verified by:
   unit.
7. (positive, R3-4) **Given** the image built in CI **When** `make check-remote-contract` runs in
   `e2e testing`, before the Playwright step **Then** every share the built remote consumes
   without a fallback, `react/jsx-runtime` among them, is in the built shell's share scope at a
   satisfying version. Verified by: that CI step, two waves before Story 3.10 loads the remote
   in a browser.
8. (negative, R3-4, R3-5) **Given** fixture manifests with a remote requiring React 18, a remote
   consuming a key the shell scope lacks, and no remote manifest at all **When** the script runs
   **Then** each fails naming the key or the missing file; **and** a Dockerfile copy that runs the
   remote build after `cp -a dist dist-production`, in either stage, fails the order pin. Verified
   by: `check-remote-contract.test.ts`; `performance-serving.test.ts`.
9. (negative, R4-1) **Given** the production image **When** the probe fetches a missing
   `/remotes/user/<version>/…` file **Then** the answer is 404 with `nosniff`, HSTS and CORP,
   `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-cache` and a CSP
   equal to the one on `/`, directive by directive, in the plain boot and in the boot with
   `APP_CONFIG_*` overrides. **And given** fixture servers that answer the miss with 404 and no
   CSP, with a CSP that drops `frame-ancestors`, without `X-Frame-Options`, and with 200
   **Then** the probe fails each, naming the header or the status. Verified by: CI
   `security headers`; `check-security-headers.test.ts`.
10. (negative, R4-1) **Given** a policy whose `document.sources` lacks `/404.html` or
    `/index.html`, and a runtime render that extends `connect-src` on one document rule only
    **When** `loadPolicy()` and the render test run **Then** each fails. Verified by:
    `tests/unit/scripts/security-headers.test.ts`; `security-headers-contract.test.ts`.
11. (negative, R5-1) **Given** the production image **When** the probe fetches `/remotes/user/`
    and `/remotes/user/<version>/` **Then** each answer is 404 with the header set of AC 9 and a
    CSP equal to the one on `/`, in the plain boot and in the boot with `APP_CONFIG_*`
    overrides. **And given** a fixture server that answers either URL with 200 and an HTML
    listing, and one that answers it with 404 and no CSP **Then** the probe fails each, naming
    the URL and the status or the header. Verified by: CI `security headers`;
    `check-security-headers.test.ts`; bats.
12. (negative, R5-1) **Given** a policy without `directoryListing`, one with `true` and one with
    an array, and a runtime render that drops the key **When** `loadPolicy()`, the schema test
    and the render test run **Then** each fails; **and** the generated `serve.json` holds
    `"directoryListing": false`, and `make lint-security-headers` fails on a copy without it.
    Verified by: `tests/unit/scripts/security-headers.test.ts`;
    `security-headers-contract.test.ts`; gate.

**Gates:** standing set, plus CI `security testing`, `dockerfile performance`.

### Story 3.7: Run the remote's dev server behind the shell dev server

As a developer,
I want `make start` to serve the remote same-origin under `/remotes/user/<version>/`,
so that local development and `make test-e2e ENV=dev` match production paths and CSP.

**Dependency:** dependent on 3.5.

**FRs/NFRs:** M4, FR-20 (dev parity); NFR-13.

**Files:**

- `docker-compose.yml`: a `dev-remote-user` service on the same bind mount;
  `.env.example`: its port beside `DEV_PORT`; `.devcontainer/devcontainer.json` run services;
- `rsbuild.config.ts`: `server.proxy` for `/remotes/user` to that service; Makefile `start`;
- new `tests/unit/tooling/dev-remote-proxy.test.ts` (the proxy entry, its target read from the
  environment, no port literal) and new `tests/bats/dev_remote_user.bats` (the compose service,
  its bind mount and its port variable) (R4-13). Neither file is edited by Story 3.6.

**Acceptance criteria:**

1. (positive) **Given** `make start` **When** `/remotes/user/<version>/remoteEntry.js` is requested
   from port 3000 **Then** the dev server proxies it. Verified by: `dev-remote-proxy.test.ts`;
   `dev_remote_user.bats`.
2. (negative) **Given** the config files **When** a test searches them **Then** no port literal is
   hard-coded and `make check-env-sync` fails when `.env` lacks the new key. Verified by:
   `dev-remote-proxy.test.ts`; gate.
3. (edge) **Given** the compose files **When** `make lint-compose` runs **Then** interpolation and
   keys are valid. Verified by: gate.

> Assumption: if remote HMR does not connect through the proxy (architecture §7, K7), the remote
> dev server still rebuilds and a reload picks the change up; the story does not add a second
> origin to make HMR work.

**Gates:** standing set, plus `make lint-compose`.

### Story 3.8: Scan the remote bundle in the preloaded-auth seed gate

As a security reviewer,
I want the seed gate to scan the remote's emitted files in both images,
so that the remote can never carry the preloaded-auth seam (D9).

**Dependency:** dependent on 3.6.

**FRs/NFRs:** FR-13, KPI-12; NFR-14.

**Files:**

- Makefile `check-auth-seed-gate` recipe (lines 468-479 at `cb7b54f2a`) **is edited**: step [1/3]
  copies `/app/dist` from the production image, which already contains `dist/remotes/user/<v>/`
  once Story 3.6's Dockerfile stages land; steps [2/3] and [3/3] run
  `$(RSBUILD_BUILD) && sh scripts/build-remote-user.sh && node $(AUTH_SEED_GATE_SCRIPT) …`, so both
  host builds contain the remote too;
- `scripts/ci/check-auth-seed-gate.mjs`: scans `<dir>/remotes/user/*/` in every run, requires the
  seed to be absent from remote files even under `--expect present` (only the shell carries the
  seam), and fails with "scanned no remote file" when the remote directory is empty or missing, in
  every build; its unit test and `preloaded-auth-seed-gate.test.ts`;
- the script's sandbox-support check covers **both artifacts**: after Story 3.10 the demo
  credential match lives only in remote files, so `SANDBOX_DEMO_MARKERS` are searched in the union
  of the shell files and `<dir>/remotes/user/*/`, and the `404.html` byte-copy check stays on the
  shell root, where `serve` and the sandbox read it;
- `tests/bats/makefile_targets.bats` (row at line 99) gains the remote build command in steps 2
  and 3; `tests/bats/make-target-coverage.tsv` (line 21) evidence names the remote scan.

> Assumption (R-18): the MF runtime is bundled into the shell eager entry, and the remote is built
> with `externalRuntime`, so no runtime copy sits in the remote directory; the scan covers the
> runtime through the shell `dist/` it already reads.
>
> Assumption (R3-13): the sandbox this check supports is built in crm-infrastructure with
> `make build-out` and no render step, so it carries no preload hints. The readiness report files
> that note here; the hints are rendered in Story 3.11, which states it in full.

**Acceptance criteria:**

1. (positive) **Given** the production image and both host builds **When** `make
check-auth-seed-gate` runs in CI **Then** each step scans at least one remote file and passes.
   Verified by: CI `preloaded-auth seed gate`; bats row.
2. (negative) **Given** a fixture remote directory containing a seed identifier, or an empty or
   missing one, under `--expect absent` and under `--expect present` **When** the script runs
   **Then** it fails naming the file or "scanned no remote file". Verified by: unit must-fail
   fixtures.
3. (edge) **Given** the opted-in build **When** it is scanned **Then** the shell still contains the
   seam (the control) and the remote still does not. Verified by: unit; CI.
4. (negative) **Given** a recipe copy whose step 2 or 3 omits the remote build **When** the bats
   suite runs **Then** the row at `makefile_targets.bats:99` fails. Verified by: bats.
5. (positive, R2-9) **Given** a build whose sandbox demo markers sit only in remote files, with
   `404.html` a byte copy of `index.html` at the shell root **When** the sandbox-support check runs
   **Then** it passes. Verified by: unit fixture.
6. (negative, R2-9) **Given** a build where a marker is in neither artifact, or `404.html` is
   missing or differs from `index.html` **When** the check runs **Then** it fails naming the marker
   or the file. Verified by: unit must-fail fixtures.

**Gates:** standing set, plus CI `security testing` and the `bats` make-target contract.

### Story 3.9: Register the remote `./di` as the named `user` container source

As a remote developer,
I want the user registrar to arrive from the remote's `./di`,
so that the shell aggregator holds no user code and a failed remote `./di` fails only the pages
that await it (M3).

**Dependency:** dependent on 3.6, 3.7. Series D: never pushed without Story 3.10.

**FRs/NFRs:** FR-2, FR-7 (census 2 → 1); NFR-16.

**Files:**

- new `src/lib/federation/remote-registrar-source.ts` (`RemoteRegistrarSource`, existing
  `*Source` suffix; covered and in the mutation scope): its `load()` returns
  `remoteModuleLoader.load('di')`. New
  `tests/unit/lib/federation/remote-registrar-source.test.ts`. `src/index.tsx` gains one call,
  `containerProvider.use('user', remoteRegistrarSource)`, and no thunk (R4-9);
- `src/config/dependency-injection-config.ts` drops the user registrar;
- `p/di/container-provider.ts` maps a failed `user` source to `RemoteLoadError`;
- settings route loaders and `DeferredAuthActions.load()` await `containerProvider.load('user')`;
- new test double `tests/unit/utils/remote-module-loader-double.ts` resolving `routes` and `di`
  from source; `tests/unit/config/{dependency-injection-config,user-module-composition-root}`
  tests.

**Acceptance criteria:**

1. (positive) **Given** the double **When** `load('user')` runs **Then** the module tokens are
   registered and a settings page resolves its repository. Verified by: integration.
2. (negative) **Given** a `./di` that rejects **When** both sources load **Then** `load('shell')`
   resolves, `load('user')` rejects with `RemoteLoadError`, and shell DI consumers keep working.
   Verified by: unit.
3. (edge) **Given** concurrent `load('user')` calls **When** they settle **Then** the remote `./di`
   ran once. Verified by: unit.
4. (edge, R4-9) **Given** `RemoteRegistrarSource` with a loader double **When** `load()` runs
   **Then** it asks the loader for `di` once and passes a rejection through unchanged; **and**
   `entry-wiring.test.ts` (Story 2.9) still passes. Verified by: unit; the tooling test.

**Gates:** standing set, judged at the end of series D.

### Story 3.10: Discover the user routes at navigation; the shell router stays synchronous

As an end user,
I want every user page reachable by deep link, back and forward, and the post-login redirect, while
`/`, the error pages and the 404 never wait on the remote,
so that the shell keeps working whatever happens to the remote (D2).

**Dependency:** dependent on 3.9. Closes series D.

**FRs/NFRs:** FR-7 (census 1 → 0), FR-19, FR-22, FR-23 (AD-5), FR-25, FR-26 (AD-6), FR-38;
NFR-7, NFR-11, NFR-12, NFR-16.

**Files:**

- new `src/routes/remote-route-loader.ts` (`RemoteRouteLoader`: `discover`, `slot`);
- `src/routes/routes.tsx`: `createBrowserRouter(composed.items, { patchRoutesOnNavigation })`;
- `src/routes/route-composer.tsx`: ids `root`, `protected`, `app-layout`; the protected branch is
  always emitted; `hydrateFallbackElement: <RouteFallback />` on the root; deferred
  `userMenu`/`banner` slot loads; `src/routes/protected-layout-loader.ts`;
- `src/routes/registry.ts` holds only `appRoutes` and notifications (the `u/index.ts` import of
  Story 3.5 goes); the host drops the auth cache groups (they live in the remote since 3.5);
- reload rule: `ReloadOnceGuard` key `remote:user`, only when `sessionStore.token()` is `null`;
- tests: `tests/unit/routes/{remote-route-loader,routes,route-composer,registry}.test.*` with
  `createMemoryRouter`; `tests/unit/utils/render-app-shell.tsx` uses the double;
  `performance-serving`, `route-registry-boundary`, `paint-path-graph` tooling tests.

**Acceptance criteria:**

1. (positive) **Given** `/sign-in` on first load **When** the router initialises **Then** discovery
   patches the public routes once and the page renders; deep links, back/forward, `state.from` and
   `state.focusMain` behave as on `main`. Verified by: unit; the full composed e2e, visual,
   accessibility and memlab lanes against the test-harness image (CI).
2. (negative) **Given** a loader that rejects **When** a user path is opened **Then** the root
   `RouteError` renders with `landmark="main"` and its `ErrorFallback` uses the `reload` strategy:
   a focused `<h1>` with `error_boundary.title`, a `role="alert"` message with
   `error_boundary.chunk_load`, the `error_boundary.reload` button and the `error_boundary.go_home`
   link; signed out it reloads once, signed in never; a malformed contract and an aborted signal
   patch nothing. Verified by: unit (queries by role and by the localized strings of those keys).
3. (edge) **Given** `/`, `/forbidden`, `/server-error` and `/settings/integrations` **When** they
   are opened **Then** discovery is never called; an unknown path is discovered once and then shows
   the 404 page; a second user navigation does not call discovery again. Verified by: unit;
   existing not-found e2e.

**Gates:** standing set; every check green at the end of this story except the series-L
Lighthouse assertions.

### Story 3.11: Render preload hints and warm the remote at boot

As an end user on a slow phone,
I want the remote's entry and route module fetched in parallel with the shell entry,
so that `/sign-in` keeps today's serial request depth (D10).

**Dependency:** dependent on 3.10. Closes series L.

**FRs/NFRs:** FR-28 (derive, never fetch; switch and roll back; AD-10), FR-30; NFR-9, NFR-11,
NFR-16, NFR-18; KPI-1, KPI-2.

**Files:**

- `scripts/render-app-config.js`: read `<dist>/remotes/user/<version>/mf-manifest.json` from the
  served tree, fail when absent or when `metaData.remoteEntry.name` is not `remoteEntry.js`, and
  write `<link rel="preload" as="script">` for `remoteEntry.js` and each
  `exposes[routes].assets.js.sync` file before `#app-runtime-config`, with no `crossorigin`;
- the same script reads `<dist>/federation/initial-load-set.json` (Story 3.4) and writes one
  `<link rel="preload" as="script">` per `awaited` file, so the shared chunks that start-up awaits
  are fetched beside the entry, not one hop after it (R3-11); it fails when the file is absent or
  names a file the tree lacks;
- `scripts/docker-entrypoint.sh`; bats and unit tests;
- `src/lib/federation/remote-module-loader.ts`: `RemoteModuleLoader` gains `warm(name): void`
  (R4-9). It starts `load(name)`, which registers the remote on first use (Story 3.3), and
  swallows a rejection, so the warm-up never rejects; discovery reports the failure once
  (NFR-18). The catch lives in this covered, mutated class. `src/index.tsx` gains one call,
  `remoteModuleLoader.warm('routes')`, and nothing else: the preload links are HTML that the
  entrypoint renders, so the entry holds no preload code, and this call is what consumes them;
- new `tests/e2e/federation/remote-warm-up.spec.ts` (three desktop engines).

**Acceptance criteria:**

1. (positive) **Given** one image rendered with its built version and then with a second fixture
   version **When** each is served **Then** each version's preload links and entry are used, and
   re-rendering to the first rolls back with no rebuild. Verified by: bats (KPI-1, KPI-2).
2. (negative) **Given** a pinned version with no manifest, or a manifest naming another entry file
   **When** the container starts **Then** the entrypoint exits non-zero. Verified by: bats.
3. (edge) **Given** any page **When** it loads **Then** every preload is consumed (no unused-preload
   warning), no link carries `crossorigin`, and the browser never requests `mf-manifest.json`.
   Verified by: unit of the renderer; e2e network assertion; CI Lighthouse best practices.
4. (negative) **Given** a loader whose load rejects **When** `warm('routes')` runs **Then** it
   returns, no unhandled rejection is raised, and observability receives nothing from the warm-up
   (discovery reports the failure once); a load that resolves is started once. Verified by: unit
   on `RemoteModuleLoader.warm`; `entry-wiring.test.ts` (Story 2.9) still passes, so the entry
   gained a call and no `catch` (R4-9).
5. (negative) **Given** `page.route('**/remotes/**')` aborted **When** `/forbidden` loads **Then** it
   renders and the e2e console gate records zero `pageerror`, with no `allowedConsoleErrors` entry
   beyond the per-test `^Failed to load resource:` lines the gate already ignores. Verified by:
   `remote-warm-up.spec.ts`.
6. (positive, R3-11) **Given** the rendered `index.html` **When** any page loads **Then** every
   `awaited` shared chunk has a preload link, its request starts before the entry script has
   run, and start-up consumes it on every URL (no unused-preload warning). Verified by: unit of
   the renderer; the `remote-warm-up.spec.ts` network assertion; the request depth Story 4.2
   records.
7. (negative, R3-11) **Given** a tree with no `federation/initial-load-set.json`, or one naming a
   file the tree lacks **When** the container starts **Then** the entrypoint exits non-zero.
   Verified by: bats.

> Assumption (R3-13): the sandbox is built in crm-infrastructure with `make build-out` and has no
> render step, so it serves neither the remote hints nor the shared-chunk hints. It works; every
> load there takes the extra serial hops, so a sandbox timing is never read as production's.
> Adding the render step is a handoff item (Story 7.1), not a change in this repository (D14).

**Gates:** standing set, plus `bats testing` and CI `e2e testing`; the series-L Lighthouse
assertions are judged in Story 4.2.

### Story 3.12: Prove the shell reaches the module only through federation

As a shell developer,
I want a depcruise rule that no shell file reaches `src/modules/user/**`,
so that KPI-4 stays at zero until the module is deleted.

**Dependency:** dependent on 3.11.

**FRs/NFRs:** FR-7 (with M6), KPI-4; NFR-4, NFR-5.

**Files:**

- `.dependency-cruiser.js` `shell-no-user-module` (no exemption), its fixture in
  `scripts/ci/depcruise-rule-fixtures.mjs`, `module-boundary-census.test.ts` (KPI-4 list empty);
- `eslint.config.mjs`: a `no-restricted-imports` entry for `@/api/generated`, `@/api/generated/*`
  and relative paths into `src/api/generated`, spread into every `src/**` block outside
  `src/modules/user/**` (run summary M6: the generated contract stays at `src/api/` and belongs to
  the module); `tests/unit/config/eslint-policy.test.ts` and `scripts/ci/eslint-gate-fixtures.mjs`
  gain its must-fail case.

> Assumption (M6): this ban is ESLint's, not depcruise's, because `.dependency-cruiser.js`
> `options.exclude.path: '^src/api/generated/'` drops every edge into the folder, so a depcruise
> fixture for it could never fire (see Story 2.21).

**Acceptance criteria:**

1. (positive) **Given** the tree **When** `make lint-deps` runs **Then** the rule reports nothing.
   Verified by: gate.
2. (negative) **Given** a fixture under `src/routes/` importing `src/modules/user/x` **When** the
   fixtures run **Then** the rule fires and nothing else does. Verified by: must-fail fixture.
3. (edge) **Given** the seven `.storybook/` support files **When** the rule runs **Then** they are
   outside its `src/**` scope and Storybook still builds. Verified by: CI `storybook testing`.
4. (negative, M6) **Given** a shell file `src/routes/x.ts` importing `@/api/generated/graphql` (and
   a relative-path variant) **When** ESLint runs **Then** the new entry fails it, while a module
   file importing the same specifier lints clean. Verified by: must-fail case in
   `eslint-policy.test.ts`; Story 2.21's corrected case.
5. (positive) **Given** the tree **When** `make lint-eslint` runs **Then** no shell file imports the
   generated contract (the shell needs none after Story 2.12). Verified by: gate.

**Gates:** standing set.

### Story 3.13: Let the remote own its catalogs and split the parity gate

As a remote developer,
I want the remote to register its eager auth catalog before any user route renders, and the parity
gate to check shell and remote catalogs as two sets,
so that the shell's eager catalog shrinks and no key is ever missing (Q-G).

**Dependency:** dependent on 3.11.

**FRs/NFRs:** FR-31, FR-32 (AD-13, AD-14), KPI-10; NFR-10.

**Files:**

- `u/index.ts` calls `lazyCatalogLoader.register(i18next, { en, uk })` with the auth catalog
  before its default export;
- `config/i18n-catalog-policy.json` `remoteCatalogSets.user`; `scripts/localization-generator.js`
  merges only the shell set and the platform catalogs under `p/ui/*/i18n/` (`error-boundary`,
  `route-fallback`; there is no `p/i18n/` folder); regenerated `src/i18n/localization.json`
  (143 → 30 user keys removed, platform keys kept);
- `scripts/ci/{check-i18n-parity,i18n-key-scan}.mjs` per set; fixtures;
  `tests/unit/scripts/localization-generator.test.js`.

**Acceptance criteria:**

1. (positive) **Given** a first visit to `/sign-in` **When** it renders **Then** every string and
   the `meta.titleKey` title are Ukrainian and no `missingKey` reaches the console. Verified by:
   composed e2e console gate (CI); unit of the registration order.
2. (negative) **Given** fixtures with a key in one remote locale only, a shell `t()` resolving only
   in the remote set, a key duplicated across sets, and an empty set **When** `make lint-i18n` runs
   **Then** each fails. Verified by: must-fail fixtures.
3. (edge) **Given** the 237 lazy keys **When** their chunks evaluate **Then** they still register
   in their own chunks, and `make i18n-generate` refuses to write while a set is unhealthy.
   Verified by: unit; existing generator test.

**Gates:** standing set.

### Story 3.14: Prove the shell survives the remote in three engines

As an end user,
I want the shell to keep working when the remote is unreachable, missing or broken,
so that a remote outage costs only the user pages (KPI-7).

**Dependency:** dependent on 3.11.

**FRs/NFRs:** FR-37 (AD-6); NFR-12, NFR-16.

**Files:** new `tests/e2e/federation/remote-unavailable.spec.ts` (chromium, firefox, webkit),
seeded session, `page.route('**/remotes/user/**')` answered by abort, 404 and 500 in turn, with
per-test `allowedConsoleErrors` (never a global allowlist); new
`tests/e2e/federation/remote-retry.spec.ts` (same engines) for the one retry of
`RemoteModuleLoader` (Story 3.3, AD-6), which Story 3.3 verifies with a mocked runtime only;
`tests/e2e/route-coverage.tsv` is not edited (no new route). Local runs of either spec use
`--workers=1`; CI is authoritative.

**Acceptance criteria:**

1. (positive) **Given** each failure mode **When** `/` is opened **Then** the header and the
   navigation render and are usable. Verified by: e2e.
2. (negative) **Given** each failure mode **When** `/settings` or `/sign-in` is opened **Then** the
   route error shows with focus on its `<h1>` and no axe violation. Verified by: e2e with
   `expectNoAxeViolations`.
3. (edge) **Given** a signed-out visitor on `/sign-in` with the remote down **When** the page loads
   **Then** it reloads the document exactly once, then shows the route error; `/forbidden` is
   unaffected throughout. Verified by: e2e counting navigations.
4. (positive, R2-18, composed lane) **Given** a seeded session and a `page.route` handler that fails
   every `remoteEntry.js` request until one script load has failed (the preload hint's request
   included) and fulfils the next **When** `/settings` is opened **Then** the settings page
   renders, the document was loaded once (no reload), and `remoteEntry.js` was requested again
   after the failure. Verified by: `remote-retry.spec.ts`, with the failed-request console line
   allowed for that test only.
5. (negative, R2-18) **Given** the same handler failing two script loads in a row **When**
   `/settings` is opened **Then** the route error shows, so the loader retries once, not twice.
   Verified by: `remote-retry.spec.ts`.

**Gates:** standing set; Playwright liveness rules (`no-conditional-in-test`, `expect-expect`).

### Story 3.15: Check the host–remote contract on the shell side

As a release owner,
I want a mismatched or malformed remote to fail CI before it can be pinned,
so that a split singleton or a missing provider never reaches users (Q-F, KPI-11).

**Dependency:** dependent on 3.11.

**FRs/NFRs:** FR-16, FR-40 (shell side); NFR-17.

**Files:**

- `scripts/ci/check-remote-contract.mjs` gains its **remote-manifest half**. The script, the
  Makefile target, its coverage row and the share-scope half already exist and run in
  `e2e testing` since Story 3.4, so this story edits no Makefile and no coverage row;
- the new half reads the pinned `mf-manifest.json`: it exposes exactly `./routes` and `./di`, and
  `metaData.remoteEntry.name` is `remoteEntry.js`. The built-remote share comparison is not added
  here: it runs since Story 3.6 (R3-4), before the first browser load in Story 3.10;
- `tests/unit/scripts/check-remote-contract.test.ts` (new fixture rows), new
  `tests/e2e/federation/remote-contract.spec.ts`, and a unit test that runs `routeValidator` on
  `u/index.ts`'s registry from source; `ci-job-hygiene.test.ts`.

**Acceptance criteria:**

1. (positive) **Given** the composed build **When** the contract check runs **Then** it passes, and
   a user route logs no `[ Federation Runtime ]` warning. Verified by: CI; e2e.
2. (negative) **Given** fixture manifests with a third expose, a missing `./di` expose and another
   entry file name **When** the check runs **Then** each fails naming the expose or the field (the
   version and missing-key fixtures live in Stories 3.4 and 3.6). Verified by: must-fail fixtures.
3. (edge) **Given** the module registry from source **When** `routeValidator` runs **Then** it
   accepts every route, and an invalid one is rejected with the composer's message. Verified by:
   unit.

**Gates:** standing set, plus `bats testing`, CI `e2e testing`.

> Assumption: the share-scope half moved to Story 3.4 (readiness R2-1), because a missing provider
> stops the remote at Story 3.10 and must be caught before it. For the same reason the
> built-remote comparison moved to Story 3.6 and the bundled-copy check to Story 3.5 (R3-4).

### Story 3.16: Audit gate parity, coverage and mutation across the move

As a reviewer,
I want one pass that proves no gate was narrowed and that coverage and mutation reach the moved
code,
so that the carve-out and federation leave every gate as strict as on `main`.

**Dependency:** dependent on 3.8, 3.12, 3.13, 3.14, 3.15.

**FRs/NFRs:** FR-34, FR-35, FR-38; NFR-1, NFR-2, NFR-8, NFR-19.

**Files:** the research §5 tooling tests not yet touched; `scripts/ci/mutation-scope.mjs` (confirm
`src/platform/**` and the module are in scope); `MUTATION_SHARD_TOTAL` and the matrix index lists
in the mutation workflows if a shard nears its kill switch; the pull-request audit table.

**Acceptance criteria:**

1. (positive) **Given** the head **When** CI runs **Then** unit and integration coverage are 100 %,
   the mutation shards meet `break` 100, `gate ratchet` passes unlabelled, and every renamed or new
   depcruise rule has a fixture. Verified by: CI; `depcruise-rules.test.ts`.
2. (negative) **Given** the diff against the merge base **When** `eslint suppressions` and the
   liveness rules run **Then** no disable directive, skipped or focused test, new allowlist entry
   or threshold edit exists. Verified by: CI `eslint suppressions`; `make lint-eslint`.
3. (edge) **Given** a shard whose wall clock exceeds 80 % of `timeout-minutes` **When** the audit
   runs **Then** the shard count is raised, never the timeout. Verified by: CI timings;
   `ci-job-hygiene.test.ts`.

**Gates:** standing set, plus `make verify-scaffold`.

### Story 3.17: Stamp the remote version in the release commit

As the team lead,
I want every crm release to move the remote's version, its served path and the committed pin
together,
so that each released build is served from a new immutable path and `remoteEntry.js`, which has
no content hash, is never served stale (readiness R2-7, R2-8).

**Dependency:** dependent on 3.2 (the three version places) and 3.6 (the served directory and
its probe, which verify AC 4). It lands in wave 26, after both (R4-2).

**FRs/NFRs:** FR-20, FR-29 (D6, D7, D13); NFR-13.

**Files:**

- `.github/workflows/autorelease.yml`, the changelog step: `version-file` lists `package.json` and
  `src/modules/user/package.json`, and `pre-commit` names new
  `scripts/ci/stamp-remote-version.cjs`, a dependency-free CommonJS file exporting `preCommit({
version })` that rewrites the `/remotes/user/<version>/` pin in `public/index.html`. All three
  land in the one release commit, which keeps its `[skip ci]` marker;
- `tests/unit/scripts/stamp-remote-version.test.ts`; `tests/unit/tooling/main-verification.test.ts`
  (the two inputs of the changelog step); `tests/bats/release_train.bats`;
- `scripts/ci/check-release-version.sh` is not edited: it reads the root version only, and Story
  3.2's contract test holds the other two places to it.

> Assumption: `TriPSs/conventional-changelog-action` v6.5.0, the pinned release, accepts a
> comma-separated `version-file` list and a `pre-commit` CommonJS hook that receives `version`
> (its README, read through Context7). The action is pinned by commit SHA and is not bumped here.
>
> Assumption: builds between two releases reuse the last release version with different content.
> They are served to CI and local browsers with empty caches; the sandbox rule is in the handoff
> (Story 7.1). After the split `crm-user`'s own release train owns the remote version, and this
> stamp is removed with the module in the deletion pull request.

**Acceptance criteria:**

1. (positive) **Given** a fixture tree at version `0.3.0` **When** `preCommit({ version: '0.4.0' })`
   runs **Then** the `public/index.html` pin reads `/remotes/user/0.4.0/mf-manifest.json`, nothing
   else in the file changes, and Story 3.2's contract check passes once both manifests read
   `0.4.0`. Verified by: unit.
2. (negative) **Given** an `index.html` with no pin, with two pins, or a `version` that is not a
   semver **When** the hook runs **Then** it throws and writes nothing, so the release stops before
   its commit. Verified by: unit must-fail rows.
3. (negative) **Given** a workflow copy whose changelog step omits `src/modules/user/package.json`
   from `version-file`, or omits `pre-commit` **When** `main-verification.test.ts` runs **Then** it
   fails. Verified by: unit; `release_train.bats`.
4. (edge, R4-2) **Given** a tree after a release commit, with the root version, the module
   version and the pin all at the new version **When** an image is built from it and
   `/remotes/user/<new version>/remoteEntry.js` and the previous version's path are fetched
   **Then** the first is 200 and immutable and the second is 404 (status code). Verified by: the
   pull-request `security headers` probe of Story 3.6 (its AC 1, AC 2 and AC 5: one directory,
   named by the root version it reads from `package.json`, so it follows every bump with no
   edit), which runs on the first pull request after each release; and `release_train.bats`,
   which pins that the three places move in the one release commit. `autorelease.yml` runs no
   probe, and none is added to it.
5. (edge) **Given** `make lint-actionlint`, `make lint-zizmor` and `ci-job-hygiene.test.ts` **When**
   they read the workflow **Then** all pass with no new permission. Verified by: gates; CI
   `workflow security`.

**Gates:** standing set, plus `bats testing`, CI `workflow security`.

## Epic 4: Measure the federated shell and apply the fallback C rule

The byte budgets cover both dists, the composed build is measured on the eleven audited URLs
against the unchanged floors, and the D10 decision rule is applied to the result. FRs: FR-48;
NFR-9, NFR-10.

### Story 4.1: Hold the byte budgets over the shell and the remote together

As a performance owner,
I want the entry budgets, raw and gzip, and the bundle-size report to read both dists,
so that moving code into the remote can never hide bytes from a budget.

**Dependency:** dependent on 3.6, 3.7.

**FRs/NFRs:** NFR-10; KPI-2 (budget side).

**Files:**

- `scripts/bundle-size-report.mjs` and its unit test. The initial-load-set sum and both
  initial-entrypoint budgets are enforced since Story 3.4 (R3-1); this story adds the remote. The
  report reads `dist/remotes/user/<version>/` as well, holds every remote asset to the per-asset
  budgets, and reports per user route the Story 3.4 initial load set plus `remoteEntry.js` plus
  that route's chunks (the route module's sync assets), held to the same
  `gzip.maxInitialEntrypointBytes` **and**, on raw bytes, to `raw.maxInitialEntrypointBytes`
  (R4-6). The auth catalog and the user route contracts leave the entry for the remote, so
  without the raw sum the raw entry budget would stop seeing bytes that still block the first
  paint of the user URLs;
- `scripts/build-remote-user.sh` ends with the same raw per-route check
  (`node scripts/bundle-size-report.mjs --dir dist --check raw-user-routes`), so every build that
  produces both dists fails on it, as the Rspack hint and the Story 3.4 hook fail the shell
  build: both Dockerfile stages, `perf-budget`, the seed-gate builds and the `bundle size` step.
  The check needs the shell build's `federation/initial-load-set.json` and fails when it is
  absent, so Makefile `build-remote-user` becomes
  `$(RSBUILD_BUILD) && sh scripts/build-remote-user.sh`; `tests/bats/build_remote_user.bats` and
  the target's `make-target-coverage.tsv` row follow;
- Makefile `perf-budget` recipe: `$(RSBUILD_BUILD) && sh scripts/build-remote-user.sh && node
scripts/bundle-size-report.mjs --dir dist`; `tests/bats/makefile_targets.bats` row (line 98) and
  `tests/bats/make-target-coverage.tsv` evidence (line 123) updated;
- `.github/workflows/bundle-size.yml` "Build PR bundle" step runs `scripts/build-remote-user.sh`
  after `bun x rsbuild build`, before `mv dist dist-head`; the base build is unchanged (`main` has
  no remote yet); `tests/unit/tooling/ci-job-hygiene.test.ts` if it pins the step;
- the same workflow's `paths` filter gains `rsbuild.remote-user.config.ts` and
  `scripts/build-remote-user.sh` (R4-4): from this story the workflow builds the remote, so its
  config and build script are build inputs. `tests/unit/tooling/build-input-path-filters.test.ts`
  (Story 3.4) takes `rsbuild.remote-user.config.ts` as a second root and requires the build
  script by name.

`config/performance-budget.json` is not edited.

**Acceptance criteria:**

1. (positive) **Given** the composed build **When** `make perf-budget` runs in CI **Then** every
   gzip budget passes and the sticky comment lists shell and remote chunks. Verified by: CI
   `bundle size`.
2. (negative) **Given** a fixture remote asset over `gzip.maxAssetBytes` **When** the report runs
   **Then** it fails naming the remote file. Verified by: unit must-fail fixture.
3. (edge) **Given** a remote directory missing from the head dist **When** the enforcing report
   runs (`make perf-budget`, the head side of `bundle size`) **Then** it fails rather than reporting
   a smaller total; the base side of the diff may lack it and is reported as "no remote". Verified
   by: unit; bats row.
4. (negative, R4-6, must-fail) **Given** a fixture in which the initial load set, `remoteEntry.js`
   and the route's chunks are each under every per-asset budget and the gzip sum is under
   `gzip.maxInitialEntrypointBytes`, while their raw sum is over `raw.maxInitialEntrypointBytes`
   **When** the report runs, and when `--check raw-user-routes` runs **Then** both exit non-zero
   naming the route, the sum and the budget; the same fixture one byte under passes. Sizes are
   computed from `config/performance-budget.json`. Verified by: `bundle-size-report.test.ts`;
   `build_remote_user.bats`.
5. (negative, R4-4, must-fail) **Given** a filter copy without `rsbuild.remote-user.config.ts` or
   without `scripts/build-remote-user.sh`, and a remote-config fixture importing an unlisted
   file **When** `build-input-path-filters.test.ts` runs **Then** each fails naming the file.
   Verified by: unit.

**Gates:** standing set, plus CI `bundle size` and the `bats` make-target contract; `gate ratchet`
sees no budget change.

### Story 4.2: Measure the composed build on the eleven audited URLs

As the owner,
I want desktop and mobile Lighthouse, the serial request depth and the transfer sizes recorded for
every audited URL against `main`,
so that the D10 decision rests on numbers, not expectation.

**Dependency:** dependent on 3.16, 4.1.

**FRs/NFRs:** FR-48; NFR-9; KPI-1, KPI-2.

**Files:** the pull-request measurement table only (CI `performance testing` artefacts, the
request-depth figures from the e2e network assertion of Story 3.11). No `lighthouserc` file and no
budget is edited.

**Acceptance criteria:**

1. (positive) **Given** CI on the head **When** `performance testing` runs **Then** every audited
   URL meets the unchanged desktop and mobile floors and resource budgets, and the table is posted.
   Verified by: CI `performance testing`.
2. (negative) **Given** a URL below a floor **When** the table is posted **Then** the row is marked
   FAIL, the floor stays as it is, and Story 4.3 decides. Verified by: `gate ratchet` (no
   relaxation); table review.
3. (edge) **Given** run-to-run variance **When** a score is within noise of a floor **Then** it is
   compared by `benchmarkIndex` against a `main` run on the same runner class, never re-run until
   green. Verified by: the table records both runs.

**Gates:** standing set, plus CI `performance testing` (the series-L assertions are judged here).

### Story 4.3: Apply the fallback C decision rule

As the owner,
I want a written verdict on whether the remote-only auth paint path holds the floors,
so that the pull request either proceeds or changes course by a recorded decision (D10).

**Dependency:** dependent on 4.2.

**FRs/NFRs:** FR-48 (decision), D10; NFR-9.

**Files:** the pull-request decision note; the FR-48 outcome is carried into ADR-007 by Story 7.4.

> Assumption: if a floor fails and preloading cannot recover it, the run stops and the BMAD
> `correct-course` workflow re-plans to fallback C (ADR-007 option C): the shell imports the user
> module's route registry and DI registrar at build time instead of through federation, from
> source in this PR and from the `crm-user` package after the split (architecture §9). This file
> does not pre-write fallback C stories.

**Acceptance criteria:**

1. (positive) **Given** every floor held **When** the rule is applied **Then** the verdict
   "option A (the federated remote) holds" is recorded with the measured margins. Verified by:
   decision note.
2. (negative) **Given** a floor missed **When** the rule is applied **Then** no floor or budget is
   raised and `correct-course` is triggered toward fallback C. Verified by: `gate ratchet`;
   decision note.
3. (edge) **Given** a pass that depends on preload hints **When** the verdict is written **Then** it
   names the hints as load-bearing, so the handoff (Story 7.1) keeps them. Verified by: review of
   the note and Story 7.1.

**Gates:** standing set.

## Epic 5: Publish the platform package and the gate-policy pack

crm builds `@vilnacrm/crm-platform` as a tarball with a reviewed API report, versions it, releases
it with provenance and a signature, and publishes the gate-policy pack and the test-harness image
the remote repository consumes. FRs: FR-36, FR-39, FR-46 (inputs).

### Story 5.1: Build the platform tarball and its API report

As a remote developer,
I want `make platform-package` to emit a typed tarball and an API report that CI compares,
so that every change to the platform's public surface is a reviewed diff.

**Dependency:** dependent on 3.16.

**FRs/NFRs:** FR-1 (AD-2: build pipeline, API report, tarball, per-file digests); NFR-4, NFR-20,
NFR-22.

**Files:** Makefile `platform-package` and `lint-platform-api` (in `make lint` and
`CI_LINT_TARGETS`); `scripts/platform/build.sh` (tsc with `emitDecoratorMetadata`, esbuild per
entry, api-extractor, tarball plus sha256, the ui-toolkit pipeline);
`config/platform/api-extractor.json`; committed `config/platform/crm-platform.api.md`;
`package.json` and `bun.lock` (`esbuild` becomes a direct devDependency, architecture §3);
`make-target-coverage.tsv`; bats.

**Acceptance criteria:**

1. (positive) **Given** the tree **When** `make platform-package` runs **Then** it writes
   `dist-platform/vilnacrm-crm-platform-<version>.tgz` and `platform-checksums.json`, every
   `exports` entry has JS and `.d.ts`, and
   `make lint-platform-api` passes. Verified by: bats; gate.
2. (negative) **Given** an exported symbol removed from an entry **When** `make lint-platform-api`
   runs **Then** it fails with the report diff; an `ae-forgotten-export` is an error. Verified by:
   bats must-fail fixture.
3. (edge) **Given** a decorated injectable in a platform entry **When** it is built **Then** the
   emitted JS keeps its `design:paramtypes` metadata. Verified by: bats grep on the build output.
4. (edge, R4-5) **Given** the built `di` entry **When** its JS is read **Then** it references the
   sibling entry `@vilnacrm/crm-platform/di/container` and holds no copy of `ContainerProvider`
   (esbuild keeps the package's own specifier external), so an installed package has one holder.
   Verified by: bats grep on the build output.

**Gates:** standing set, plus `bats testing`.

### Story 5.2: Version the platform package

As a release owner,
I want `make check-platform-version` to fail when the API report changes without a version bump,
so that a breaking platform change can never ship under an old version.

**Dependency:** dependent on 5.1.

**FRs/NFRs:** FR-1 (versioning), FR-46 (semver policy); NFR-20.

**Files:** `scripts/ci/check-platform-version.sh`, Makefile target, `static testing` step,
`make-target-coverage.tsv`, bats.

**Acceptance criteria:**

1. (positive) **Given** an unchanged report, or a changed report with a matching bump **When** the
   check runs **Then** it passes. Verified by: bats.
2. (negative) **Given** a removed export with a minor bump only, or any report change with no bump
   **When** the check runs **Then** it fails naming the required bump. Verified by: bats.
3. (edge) **Given** a pull request with no merge base (shallow clone) **When** the check runs
   **Then** it fails closed rather than passing. Verified by: bats.

**Gates:** standing set, plus `bats testing`.

### Story 5.3: Release the platform tarball with provenance and a signature

As the remote repository,
I want each crm release to carry the platform tarball attested and signed,
so that `crm-user` installs a package it can verify.

**Dependency:** dependent on 5.2.

**FRs/NFRs:** FR-1 (AD-2: release asset), FR-45 (inputs), FR-46; NFR-14, NFR-18.

**Files:** `.github/workflows/autorelease.yml` (build and upload the tarball, SLSA attestation,
keyless cosign `--bundle`); `make check-release-health` checks the asset;
`tests/unit/tooling/main-verification.test.ts`; `tests/bats/release_train.bats`.

**Acceptance criteria:**

1. (positive) **Given** the release job **When** a release is cut **Then** the tarball, its
   `.sha256` and its `.sigstore.json` bundle are release assets and attested. Verified by: unit
   on the workflow shape; bats.
2. (negative) **Given** a release missing the tarball **When** `release health` runs **Then** it
   files the `release-broken` issue. Verified by: bats.
3. (edge) **Given** `actionlint` and `zizmor` **When** they read the changed workflow **Then** both
   pass with no new permission beyond `id-token: write` in the signing job. Verified by:
   `make lint-actionlint`; CI `workflow security`.

**Gates:** standing set, plus CI `workflow security`.

### Story 5.4: Publish the gate-policy pack and check its copies

As a remote developer,
I want crm to publish one pack of gate policies and a checker that fails when a copy drifts,
so that `crm-user` runs the same gates at the same thresholds (AD-15).

**Dependency:** dependent on 5.3.

**FRs/NFRs:** FR-36; NFR-1, NFR-2, NFR-19.

**Files** (the one list, copied from architecture §12):

- Makefile `pack-gate-policies` (the one target name) builds `crm-gate-policies-<version>.tgz` and
  its sha256 list with two parts:
  - **(a) byte for byte:** `config/module-shape.json`, `config/class-naming-policy.js`,
    `config/metrics-policy.json`, `config/performance-budget.json`, `config/federation-shared.mjs`,
    `.markdownlint.yaml`, `config/gate-thresholds.manifest.json`, the rules half of the DI
    collaborator policy, `scripts/ci/gate-ratchet/{extractors,load-extractors,snapshot,compare,
extract-cli}.mjs` and `scripts/ci/check-gate-copies.mjs`;
  - **(b) extracted values:** `pack-manifest.json`, the gate-ratchet snapshot of every file
    `config/gate-thresholds.manifest.json` guards (both `lighthouserc` files, `stryker.config.mjs`,
    `jest.config.ts` per environment, `config/metrics-policy.json`, `.jscpd.json`,
    `config/performance-budget.json`, `tsconfig.json`, `tests/load/config.json.dist`,
    `tests/load/utils/thresholds-builder.js`, the manifest itself), each entry with a `scope`;
    `scope: "crm"` marks the items not compared (k6 endpoints `homepage` and `errorPages`; Jest
    inclusions `scripts/localization-generator.js` and `scripts/ci/ui-toolkit/**`);
- `config/di-collaborator-policy.js` is split: its repository paths (about 57 crm `src/` paths) move
  to a new `config/di-collaborator-paths.js` that each repository owns, and the rules half travels
  in (a). The **paths half** takes everything that names a repository path: the scope globs and
  regexes (`LOGIC_SOURCE_GLOBS`, `LOGIC_SOURCE_PATHS`, the crm-shaped `src/services/**` and the
  like), `EXEMPT_RENDER_PATH_FILES`, the `path` and `sample` values of `ALLOWED_TARGETS`, and (R3-6)
  the three specifier constants whose regexes carry crm's aliases: `PROJECT_SPECIFIER` (`@/`,
  `@auth`), `REPOSITORIES` and `FEATURE_UTILS` (`@auth/…`, `@/modules/…`), with every `specifier`
  value built from them or holding an alias literal. The **rules half** keeps what is path-free: the
  file-kind `EXEMPT_PATTERNS`, `ALLOWED_LIBRARIES`, the carve-out kinds and the selector and rule
  builders, which take the paths half as input; `di-collaborator-gate.test.ts` and the two layers
  that read the policy are re-pointed, with no entry added or removed;
- `scripts/ci/check-gate-copies.mjs` and its unit test: (a) by digest; (b) by running the
  extractors over the local files and calling `compareSnapshots(file, packSnapshot, local)`.
  `compareSnapshots` (`scripts/ci/gate-ratchet/compare.mjs`) has no notion of `scope`, so
  `check-gate-copies.mjs` drops every numeric key and set item marked `scope: "crm"` from both
  snapshots **before** the call; `compare.mjs` is not edited;
- the release attaches the pack; `make-target-coverage.tsv`; bats.

`eslint.config.mjs`, `config/docs-policy.json` and `.prettierrc` stay out: they name
repository-specific paths.

> Assumption: the DI policy is not repository-agnostic, so a byte copy would fail `crm-user`'s
> `di-collaborator-gate.test.ts` on stale crm paths; splitting the paths out keeps the rules equal
> and lets each repository own its own carve-outs.
> Assumption: the ratchet scripts travel in (a) so `crm-user` compares with crm's exact code.

**Acceptance criteria:**

1. (positive) **Given** the pack **When** `check-gate-copies` runs against unmodified (a) copies and
   (b) files equal to the pack **Then** it passes. Verified by: unit.
2. (negative) **Given** an (a) copy with any byte changed or deleted, or a (b) file with a relaxed
   threshold, a grown exclusion set or a shrunk strictness set **When** the checker runs **Then**
   it fails naming the file and key. Verified by: unit must-fail fixtures.
3. (edge) **Given** a (b) file stricter than the pack (a higher floor, a lower ceiling) **When** the
   checker runs **Then** it passes, because `compareSnapshots` flags only a weaker value; an (a)
   copy that differs at all is still drift. Verified by: unit.
4. (edge) **Given** the split DI policy **When** `di-collaborator-gate.test.ts` and `make lint`
   run **Then** both pass with the same carve-outs as before the split. Verified by: unit; gate.
5. (edge, R2-11) **Given** a pack and a local snapshot that differ only in a `scope: "crm"` key or
   set item **When** the checker runs **Then** it passes; the same difference on an unscoped key
   fails. Verified by: unit.
6. (negative, R2-12, R3-6) **Given** the rules half **When** a unit test reads its text **Then** it
   holds no `src/` path, glob or regex literal and no alias literal (`@/`, `@auth`, `@/modules`);
   a fixture copy with `src/services/**` in it fails, and so does one with `^@auth/repositories/`.
   Verified by: unit.

**Gates:** standing set.

### Story 5.5: Publish the test-harness image the remote tests against

As a remote developer,
I want crm to publish its test-harness image per release,
so that `crm-user` runs the composed e2e and contract lanes against the real shell (FR-39).

**Dependency:** dependent on 5.4.

**FRs/NFRs:** FR-39, FR-40 (inputs); NFR-14.

**Files:** Makefile `publish-test-harness-image` (push to GHCR under the version tag, record the
digest, cosign sign); `autorelease.yml`; bats; `main-verification.test.ts`.

**Acceptance criteria:**

1. (positive) **Given** a release **When** it is cut **Then** the harness image is pushed by digest
   and signed. Verified by: bats; unit on the workflow shape.
2. (negative) **Given** a push that returns no digest **When** the script runs **Then** it fails and
   signs nothing. Verified by: bats.
3. (edge) **Given** the harness image **When** the seed gate's opted-in control runs **Then** the
   seam is present in it and absent from `production`. Verified by: CI `preloaded-auth seed gate`.

**Gates:** standing set, plus `bats testing`.

## Epic 6: Bootstrap the `crm-user` repository

A ready-to-push companion for the new repository: one bootstrap script that copies the module and
its tests, overlays the configuration, and wires the gates, contracts, lanes, release and the
gate-policy drift job. FRs: FR-36, FR-40–FR-45.

### Story 6.1: Write the bootstrap script, its file lists and its overlay

As the owner,
I want `scripts/crm-user/bootstrap.sh` to produce the first commit of `crm-user` from this tree,
so that the new repository starts from the exact code this pull request proved.

**Dependency:** dependent on 4.3, 5.4.

**FRs/NFRs:** FR-41 (with M6: `src/api/{generated,contracts}` and `codegen.ts` are kept at the
same paths); NFR-4, NFR-5, NFR-15.

**Files:** `scripts/crm-user/bootstrap.sh` (a fresh clone of crm, then `git filter-repo` with
`--paths-from-file scripts/crm-user/keep.list`, authors and dates preserved, then the copy list and
the overlay), `scripts/crm-user/{keep,copy}.list`,
`scripts/crm-user/overlay/**` (package manifest depending on the platform tarball, rsbuild remote
config, jest and stryker configs, `commitlint.yml`, CODEOWNERS); `make lint-shell`, actionlint and
zizmor scopes widened to the overlay workflows; `tests/unit/tooling/ci-config-gates.test.ts`,
which pins the zizmor arguments, follows the widened scope in this story (R3-7: the scope grows
and no pin is dropped); `tests/bats/crm_user_bootstrap.bats`;
`tests/unit/tooling/ci-job-hygiene.test.ts` widened once, here, to read
`scripts/crm-user/overlay/.github/workflows/*.yml` as well (a scope growth), so Stories 6.2–6.5
and 6.7 add workflows without editing the test.

`git filter-repo` is on no image, in no script and not on the host today. New
`scripts/crm-user/install-git-filter-repo.sh`, written like `scripts/docker/install-bun.sh`,
downloads one pinned release of `git-filter-repo` (version `<pinned at implementation>`), checks
it against a sha256 pinned in the script from that release, and only then puts it on `PATH` for
the run; `bootstrap.sh` calls it first. It is a maintainer-run script on the host, never a CI
step; `make lint-shell` covers it, and the bats tests stub the download.

The overlay sits under `scripts/**`, which the root `tsconfig.json` `include` already covers, so
`make lint-tsc` and ESLint check its TypeScript and JavaScript files; no exclusion is added.
Overlay files import only packages crm installs plus overlay-relative paths, so they compile in
crm. The Stryker checker compiles `tsconfig.stryker.json` (`src/**/*` only) and is unaffected.

> Assumption: no branch is pushed to crm with the overlay's workflows at the root, because they
> would run with crm's secrets. The companion is the script plus the overlay, inert inside crm.

**Acceptance criteria:**

1. (positive) **Given** a scratch directory **When** the script runs **Then** it holds the module,
   its unit, integration and e2e tests, the overlay, and no file outside the keep list. Verified
   by: bats.
2. (negative) **Given** a keep-list path that no longer exists, or a non-empty target **When** the
   script runs **Then** it exits non-zero before writing. Verified by: bats.
3. (edge) **Given** the overlay workflows **When** `make lint-actionlint` and `make lint-zizmor` run
   **Then** both pass. Verified by: gates.
4. (negative) **Given** the filtered history **When** the script finishes **Then** it runs a
   full-history gitleaks scan with the digest-pinned `GITLEAKS_IMAGE` and `GITLEAKS_ARGS` and
   exits non-zero on a finding or a scanner failure (fail closed). Verified by: bats with a stubbed
   scanner that reports a finding, and one that exits with an error.
5. (negative) **Given** the filtered history **When** the path check runs **Then** every path in
   every commit (`git log --all --name-only`) matches `keep.list`, and a path outside it fails the
   script; authors and committer dates equal crm's for the kept commits. Verified by: bats on a
   fixture repository with one stray path.
6. (edge) **Given** an overlay TypeScript file with a type error **When** `make lint-tsc` runs in
   crm **Then** it fails, proving the overlay sits inside the root `include`. Verified by: gate
   (must-fail checked once in the pull-request note).
7. (negative, R2-3) **Given** an install script with no pinned version or no pinned digest, a
   download whose sha256 does not match, or a failed download **When** `bootstrap.sh` runs **Then**
   it exits non-zero before `git filter-repo` is run and before anything is written; a matching
   download proceeds. Verified by: bats with a stubbed `curl` serving a good and a tampered file.
8. (edge, R2-17) **Given** an overlay workflow with a job lacking `timeout-minutes`, or a literal
   `node-version` **When** `ci-job-hygiene.test.ts` runs **Then** it fails naming the overlay file.
   Verified by: unit must-fail fixture.

**Gates:** standing set, plus `bats testing`, `make lint-shell`.

### Story 6.2: Wire the gates into the overlay

As a remote developer,
I want `make/gates.mk` in the overlay to run the same lint, metrics, duplication, i18n, depcruise
and gate-copy checks crm runs,
so that the remote cannot be merged under looser gates.

**Dependency:** dependent on 6.1.

**FRs/NFRs:** FR-42, FR-36; NFR-1, NFR-2, NFR-19.

**Files:** `scripts/crm-user/overlay/make/gates.mk` (the overlay Makefile includes `make/*.mk` by
wildcard, so no story edits a shared Makefile), its `static testing` workflow,
`tests/bats/crm_user_gates.bats` on a bootstrapped tree; the overlay `config/di-collaborator-paths.js`
for the module's own paths (Story 5.4 split).

**Acceptance criteria:**

1. (positive) **Given** a bootstrapped tree **When** the targets are listed **Then** every crm lint
   target that applies to the module exists, and `lint-gate-copies` (running
   `check-gate-copies.mjs`) is in `lint`, with `update-gate-copies` beside it. Verified by: bats.
2. (negative) **Given** an (a) copy edited after bootstrap, or a (b) threshold weakened **When**
   `make lint` runs there **Then** it fails; a (b) threshold made stricter passes. Verified by:
   bats.
3. (edge) **Given** the coverage and Stryker configs **When** they are read **Then** coverage is
   100 % and `break` is 100. Verified by: bats grep.
4. (edge, R2-17) **Given** the overlay `static testing` workflow **When** `ci-job-hygiene.test.ts`
   (widened in Story 6.1), `make lint-actionlint` and `make lint-zizmor` read it **Then** all
   pass: every job has `timeout-minutes` and reads `node-version-file`. Verified by: unit; gates.

**Gates:** standing set, plus `bats testing`.

### Story 6.3: Wire the contract checks into the overlay

As a remote developer,
I want `make/contracts.mk` to run codegen, the contract diff and the contract-drift check against
user-service,
so that the remote owns its API contracts as crm did.

**Dependency:** dependent on 6.1.

**FRs/NFRs:** FR-43 (M6).

**Files:** `scripts/crm-user/overlay/make/contracts.mk`, the contract workflow,
`tests/bats/crm_user_contracts.bats`. `codegen.ts` and `src/api/{generated,contracts}` keep crm's
paths (run summary M6), so the copied codegen and contract scripts run unchanged.

**Acceptance criteria:**

1. (positive) **Given** a bootstrapped tree **When** `make codegen-check` runs **Then** the
   generated GraphQL documents match. Verified by: bats in a bootstrapped tree.
2. (negative) **Given** a pin that moves without an approval line **When** `make contract-diff`
   runs **Then** it fails as in crm. Verified by: bats.
3. (edge) **Given** no pin change **When** the diff runs **Then** each half fast-exits 0. Verified
   by: bats.
4. (edge, R2-17) **Given** the overlay contract workflow **When** `ci-job-hygiene.test.ts`,
   `make lint-actionlint` and `make lint-zizmor` read it **Then** all pass. Verified by: unit;
   gates.

**Gates:** standing set, plus `bats testing`.

### Story 6.4: Wire the browser lanes and the remote-side contract check

As a remote developer,
I want the remote's e2e, visual, accessibility and contract lanes to run against crm's published
test-harness image with the remote under test pinned in,
so that a remote change is proven against the real shell before it is released.

**Dependency:** dependent on 6.1, 5.5.

**FRs/NFRs:** FR-44, FR-40 (remote side), FR-39; NFR-12.

**Files:** `scripts/crm-user/overlay/docker-compose.test.yml`, `make/lanes.mk`, the lane
workflows, the overlay's copy of `check-remote-contract` pointed at the harness's shell manifest
by a flag (crm's script is not edited),
`tests/bats/crm_user_lanes.bats`.

**Acceptance criteria:**

1. (positive) **Given** the harness image and a fresh remote build **When** the lanes run **Then**
   they serve the build under `/remotes/user/<version>/` and run the moved specs. Verified by: bats
   on the compose config.
2. (negative) **Given** a remote whose `requiredVersion` the harness cannot meet **When** the
   contract check runs **Then** it fails. Verified by: bats with fixture manifests.
3. (edge) **Given** a harness tag that does not exist yet **When** the lanes start **Then** they
   fail with a message naming the missing crm release (C5). Verified by: bats.
4. (edge, R2-17) **Given** the overlay lane workflows **When** `ci-job-hygiene.test.ts`,
   `make lint-actionlint` and `make lint-zizmor` read them **Then** all pass. Verified by: unit;
   gates.

**Gates:** standing set, plus `bats testing`.

### Story 6.5: Wire the remote release

As a release owner,
I want the remote release to publish an attested, signed artifact with a seed-free bundle,
so that the team lead can pin a verified version (FR-45).

**Dependency:** dependent on 6.1.

**FRs/NFRs:** FR-45; NFR-14, NFR-18.

**Files:** the overlay `autorelease.yml`, `make/release.mk` (tarball, SLSA attestation, cosign,
seed scan), `tests/bats/crm_user_release.bats`.

**Acceptance criteria:**

1. (positive) **Given** a release run **When** it completes **Then** the remote tarball is attested
   and signed. Verified by: bats on the workflow shape.
2. (negative) **Given** a bundle containing a seed identifier **When** the release scans it **Then**
   it fails before publishing. Verified by: bats.
3. (edge) **Given** `zizmor --persona pedantic` **When** it reads the release workflow **Then** it
   passes. Verified by: `make lint-zizmor`.
4. (edge, R2-17) **Given** the overlay `autorelease.yml` **When** `ci-job-hygiene.test.ts` and
   `make lint-actionlint` read it **Then** both pass. Verified by: unit; gate.

**Gates:** standing set, plus CI `workflow security`.

### Story 6.6: Prepare the companion hand-off

As the owner,
I want the companion ready to push the moment the org admin creates `crm-user`,
so that the new repository opens with a pull request instead of a hand copy.

**Dependency:** dependent on 6.2, 6.3, 6.4, 6.5, 6.7.

**FRs/NFRs:** FR-41.

**Files:** `scripts/crm-user/README.md` (steps: create repository, run bootstrap, push, open the
draft pull request, mark it ready after crm's first release after merge).

> Assumption: the companion pull request stays draft until crm's first post-merge release
> publishes the platform tarball, the gate pack and the harness image (C5).

**Acceptance criteria:**

1. (positive) **Given** `crm-user` exists **When** the README steps run **Then** a draft pull
   request opens with the bootstrapped tree. Verified by: dry run of the script into a scratch
   repository (bats).
2. (negative) **Given** `crm-user` does not exist **When** the steps are read **Then** they stop at
   step 1 and name the org admin as owner. Verified by: README review.
3. (edge) **Given** the README **When** `make lint-docs` runs **Then** every command and link
   resolves. Verified by: gate.

**Gates:** standing set, plus `make lint-docs`.

### Story 6.7: Report gate-policy drift weekly in the overlay

As a remote developer,
I want a weekly job in `crm-user` that opens one tracking issue when crm has released newer gate
policies than the pinned pack,
so that the remote's gates never silently fall behind crm's (architecture §12, AD-15).

**Dependency:** dependent on 6.2.

**FRs/NFRs:** FR-36; NFR-19.

**Files:**

- `scripts/crm-user/overlay/.github/workflows/gate-policy-drift.yml` (`schedule` weekly and
  `workflow_dispatch`, never `pull_request`; `timeout-minutes`; least permissions:
  `contents: read`, `issues: write`);
- `scripts/crm-user/overlay/make/drift.mk` target `check-gate-policy-drift`, running
  `scripts/crm-user/overlay/scripts/ci/check-gate-policy-drift.sh`;
- the script takes the latest crm release as the maximum of `releases/latest` and the highest
  semver tag (the `check-contract-drift.sh` rule), compares it with the pinned pack version, and
  upserts one `gate-policy-drift` issue through the shared `scripts/ci/upsert-audit-issue.sh`;
- `tests/bats/crm_user_gate_policy_drift.bats` with a stubbed `gh`.

**Acceptance criteria:**

1. (positive) **Given** a pinned pack equal to crm's latest release **When** the job runs **Then** it
   exits 0 and opens no issue. Verified by: bats.
2. (negative) **Given** crm's highest tag newer than `releases/latest` and newer than the pin
   **When** the job runs **Then** it upserts one `gate-policy-drift` issue naming both versions,
   and a second run with the same gap comments nothing new. Verified by: bats (stubbed `gh`).
3. (negative) **Given** the release lookup fails **When** the job runs **Then** the run is red and
   no issue is written. Verified by: bats.
4. (edge) **Given** the workflow **When** `make lint-actionlint`, `make lint-zizmor` and
   `ci-job-hygiene.test.ts` read it **Then** all pass. Verified by: gates.

**Gates:** standing set, plus `bats testing`, CI `workflow security`.

## Epic 7: Handoff, ADRs, docs and the final gate

The infrastructure change is handed to the team lead in writing, ADR-007 and ADR-008 are
reconciled and approved, the documentation describes the federated shell, and the FR/NFR gate
passes. FRs: FR-46, FR-47, FR-49, FR-50.

### Story 7.1: Write the infrastructure handoff

As the team lead,
I want one document listing every infrastructure change the remote needs,
so that I can apply it after merge without reading the pull request (D14).

**Dependency:** dependent on 3.16, 4.3.

**FRs/NFRs:** FR-50; NFR-13.

**Files:** `docs/infrastructure/user-remote-handoff.md`: CloudFront behaviour for
`/remotes/user/*` (immutable caching, no SPA fallback, 404 passes through), the
`APP_CONFIG_REMOTE_USER_ENTRY` variable and its validation, the preload rendering, rollback by
re-pinning, which hints Story 4.3 called load-bearing (the remote hints and the shared-chunk
hints of Story 3.11), and two sandbox items: a sandbox build reuses the last release version, so
the sandbox serves `/remotes/**` with `no-cache`; and the sandbox is built with `make build-out`
and has no render step today, so until crm-infrastructure adds one it serves no preload hints
and its timings are not production's (R3-13). It also records two serving facts: a prefix under
`/remotes/user/` is not a document on CloudFront, and the local image matches that with
`directoryListing: false` (R5-1); and `serve` answers a 404 whose request accepts
`application/json` with a bare JSON error that carries no policy header, a known limit of the
local server that CloudFront does not share (R5-8).

**Acceptance criteria:**

1. (positive) **Given** the handoff **When** `make lint-docs` runs **Then** links and commands
   resolve. Verified by: gate.
2. (negative) **Given** the handoff **When** it is reviewed **Then** it changes no Terraform and no
   workflow (D14). Verified by: diff review.
3. (edge) **Given** a rollback **When** the steps are followed **Then** only the variable changes.
   Verified by: Story 3.11 bats (rollback case).

**Gates:** standing set, plus `make lint-docs`.

### Story 7.2: Reconcile the ADR-008 draft

As a reviewer,
I want ADR-008 to describe the platform package as built,
so that its entries, versioning and release match Stories 5.1–5.4.

**Dependency:** dependent on 5.4.

**FRs/NFRs:** FR-46.

**Files:** `docs/adr/008-crm-platform-package.md` (status stays Proposed), `docs/adr/README.md`.

> Assumption: ADR-008 is already drafted in this worktree; this story reconciles it, not rewrites
> it.

**Acceptance criteria:**

1. (positive) **Given** the ADR **When** `make lint-adr` runs **Then** it passes, and its entry list
   equals `src/platform/package.json` `exports`. Verified by: gate; review.
2. (negative) **Given** an entry named in the ADR but not exported **When** it is reviewed **Then**
   it is removed. Verified by: review.
3. (edge) **Given** the Deciders line **When** it is read **Then** it names @kravalg. Verified by:
   `make lint-adr`.

**Gates:** standing set, plus `make lint-docs`.

### Story 7.3: Update the documentation

As a contributor,
I want CLAUDE.md, the module READMEs and the architecture docs to describe the federated shell,
so that no document still sends work into `src/modules/user` as shell code.

**Dependency:** dependent on 6.6, 7.1, 7.2.

**FRs/NFRs:** FR-47.

**Files:** `CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `SECURITY.md`,
`CONTRIBUTING.md`, `src/routes/README.md`, `src/modules/user/README.md`,
`src/modules/notifications/README.md` (created by Story 1.1), the runtime-config README
(`src/config/runtime/README.md` at `cb7b54f2a`; under `p/runtime-config/` after Story 2.5),
`src/platform/README.md` and `docs/state-architecture.md`. FR-47 names every one of them (R3-9).

**Acceptance criteria:**

1. (positive) **Given** the docs **When** `make lint-docs` and `make lint-md` run **Then** both
   pass. Verified by: gates.
2. (negative) **Given** a documented command or path that no longer exists **When** the gates run
   **Then** they fail. Verified by: `make lint-doc-references`, `make lint-doc-links`.
3. (edge) **Given** `src/platform/` **When** `make lint-doc-coverage` runs **Then** it has a README.
   Verified by: gate.

**Gates:** standing set, plus `make lint-docs`.

### Story 7.4: Approve ADR-007 and ADR-008 with the measured outcome

As the owner,
I want both ADRs moved to Approved with the FR-48 result recorded,
so that the decision is closed on evidence (M5).

**Dependency:** dependent on 4.3, 7.2. **Externally blocked: owner approval of ADR-007 and
ADR-008** (@kravalg). No implementer can close this story alone; it waits in its wave until the
approval is recorded on the pull request, and Story 7.5 waits with it.

**FRs/NFRs:** FR-46 (AD-16), FR-48 (record); M5.

**Files:** `docs/adr/007-user-module-federated-remote.md`, `docs/adr/008-crm-platform-package.md`,
`docs/adr/README.md`.

**Acceptance criteria:**

1. (positive) **Given** owner approval **When** the status changes **Then** both read Approved and
   ADR-007 records the Story 4.3 verdict with its margins. Verified by: `make lint-adr`; review.
2. (negative) **Given** no owner approval **When** the story is reached **Then** both stay Proposed
   and the story is reported as blocked on the approval. Verified by: `make lint-adr` and a read
   of both Status lines.
3. (edge) **Given** a `correct-course` outcome **When** ADR-007 is updated **Then** it records the
   superseding decision (fallback C) instead of approving option A. Verified by: review.

**Gates:** standing set, plus `make lint-docs` and the CI ADR drift gate.

### Story 7.5: Pass readiness and the FR/NFR gate

As the owner,
I want the BMAD readiness check and the FR/NFR gate to pass on the final head,
so that the pull request is done by the repository's definition (FR-49).

**Dependency:** dependent on 7.3, 7.4.

**FRs/NFRs:** FR-49; all NFRs.

**Files:** none in the tree; the gate matrix is posted to the pull request as its last comment.

**Acceptance criteria:**

1. (positive) **Given** CI green and both AI reviewers approved on the head **When** the gate runs
   **Then** every FR and NFR row passes. Verified by: `fe-sdlc-fr-nfr-review`.
2. (negative) **Given** a failing row **When** the gate reports **Then** the finding goes back to
   implementation and the gate re-runs. Verified by: gate iteration count.
3. (edge) **Given** `src/modules/user` **When** the gate checks D13 **Then** the module still exists
   in this pull request. Verified by: gate row for D13.

**Gates:** every check in CI.

## Dependency graph

```mermaid
graph LR
  E1[Epic 1 notifications] --> E2[Epic 2 platform]
  E2 --> E3[Epic 3 federation]
  E3 --> E4[Epic 4 measurement]
  E3 --> E5[Epic 5 platform release]
  E4 --> E6[Epic 6 crm-user]
  E5 --> E6
  E3 --> E7[Epic 7 handoff and gate]
  E4 --> E7
  E5 --> E7
  E6 --> E7
```

No two stories in one wave edit the same file. All 41 waves were re-checked file by file after the
round-4 and round-5 corrections, against each story's **Files** list. No story was added (60
stories) and the wave count is unchanged (41); Story 3.17 moved from wave 22 to wave 26 (R4-2),
and round 5 moved no story. The table lists,
per wave, the files each story edits and the shared file that made a neighbouring story wait.

| Wave   | Stories                 | Files each story edits (shared files that forced the order)                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| W1     | 1.1, 2.1, 2.3           | none shared: 1.1 `.dependency-cruiser.js`, DI aggregator, `registry.ts`, i18n policy, `performance-serving.test.ts`; 2.1 `tsconfig.paths.json`/`rsbuild.config.ts`/`jest.config.ts`/`.storybook/main.ts`; 2.3 `eslint.config.mjs`, `eslint-policy.test.ts`, 37 source files outside the notifications feature                                                                                                                                                                                                                  |
| W2     | 1.2, 2.2                | none shared: 1.2 notification hooks (with `use-notification-focus-return.ts`) and `ui-*` folders, `storybook-story-coverage.test.ts`; 2.2 `app-routes.ts`, settings route contract, `performance-serving.test.ts` (after 1.1), `coming-soon-contract.test.ts`                                                                                                                                                                                                                                                                  |
| W3     | 2.4                     | `module-boundary-census.test.ts` created here; `config/di-collaborator-policy.js`, DI aggregator, `u/index.ts`                                                                                                                                                                                                                                                                                                                                                                                                                 |
| W4–W20 | 2.5 → 2.21              | one story per wave: `.dependency-cruiser.js` + depcruise fixtures, `eslint.config.mjs` + `eslint-policy.test.ts`, `config/di-collaborator-policy.js`, `src/index.tsx`, `module-boundary-census.test.ts`, `p/package.json` `exports`; 2.9 also `shell-registrar-source.ts` and `entry-wiring.test.ts` (created); 2.10 also `platform-specifier.test.ts` and the two moved theme tests; 2.14 also `session-seed-source.ts`                                                                                                       |
| W21    | 3.1, 3.2                | none shared: 3.1 `config/federation-shared.mjs`, `scripts/rsbuild/federation-shared-inputs.ts`, two tests (the explicit `react*` key list); 3.2 `p/runtime-config/*`, `render-app-config.js`, `src/lib/federation/`, `public/index.html`, `u/package.json`, `runtime-config-contract.test.ts`                                                                                                                                                                                                                                  |
| W22    | 3.3                     | `package.json`, `bun.lock`, `p/reliability/`, `remote-module-loader.ts`, `federation-shape.test.ts` created (3.17 left this wave, R4-2)                                                                                                                                                                                                                                                                                                                                                                                        |
| W23    | 3.4                     | `rsbuild.config.ts`, `federation-shape.test.ts`, `auth-runtime-deps.test.ts`, `check-remote-contract.mjs` created, Makefile and its two bats files, `.gitignore`/`.dockerignore`, the `e2e testing` workflow, `initial-load-set.js`, `initial-load-budget-plugin.ts`, `bundle-size-report.mjs` and its test (created here), `bundle-size.yml` path filter, `build-input-path-filters.test.ts` (created), `initial-load-set.spec.ts` (created), `playwright.config.ts`, `mobile-playwright-lane.test.ts` (R5-5); opens series L |
| W24    | 3.5                     | `rsbuild.config.ts`, `federation-shape.test.ts`, Makefile, `make-target-coverage.tsv`, `u/index.ts`, `registry.ts`, `module-boundary-census.test.ts`, `scripts/rsbuild/bundled-singleton-plugin.ts` and its test                                                                                                                                                                                                                                                                                                               |
| W25    | 3.6, 3.7                | none shared: 3.6 `Dockerfile`, security-header files (policy, schema, generator, runtime renderer, `serve.json`, `check-security-headers.mjs` and its test, `SECURITY.md`), `performance-serving.test.ts`, `security_headers.bats`, `check-remote-contract.mjs` and its test (after 3.4; no Makefile edit); 3.7 compose, `.env.example`, `rsbuild.config.ts`, Makefile `start`, `dev-remote-proxy.test.ts`, `dev_remote_user.bats`                                                                                             |
| W26    | 3.8, 3.9, 3.17          | none shared: 3.8 Makefile + `makefile_targets.bats` + `make-target-coverage.tsv` + `check-auth-seed-gate.mjs`; 3.9 `src/index.tsx`, DI aggregator, `container-provider.ts`, `remote-registrar-source.ts`; 3.17 `autorelease.yml`, `stamp-remote-version.cjs`, `main-verification.test.ts`, `release_train.bats` (after 3.6, whose probe verifies it); 3.9 opens series D                                                                                                                                                       |
| W27    | 3.10, 4.1               | none shared: 3.10 `src/routes/*`, `rsbuild.config.ts`, `performance-serving.test.ts`; 4.1 Makefile, `makefile_targets.bats`, `make-target-coverage.tsv` (after 3.8), `bundle-size-report.mjs` and its test, `bundle-size.yml` and `build-input-path-filters.test.ts` (after 3.4), `build-remote-user.sh` and `build_remote_user.bats` (after 3.5); 3.10 closes series D                                                                                                                                                        |
| W28    | 3.11                    | `src/index.tsx`, `remote-module-loader.ts` (after 3.3), `render-app-config.js`, `docker-entrypoint.sh` (3.9, 3.2), reads the Story 3.4 `initial-load-set.json`; closes series L                                                                                                                                                                                                                                                                                                                                                |
| W29    | 3.12, 3.13, 3.14, 3.15  | none shared: 3.12 `.dependency-cruiser.js`/`eslint.config.mjs`/census test; 3.13 `u/index.ts`, i18n policy and scripts; 3.14 two e2e specs; 3.15 `check-remote-contract.mjs` and its test (after 3.6), one e2e spec, `ci-job-hygiene.test.ts` (no Makefile edit since 3.4 owns the target)                                                                                                                                                                                                                                     |
| W30    | 3.16                    | the tooling tests every Epic 3 story touched; mutation workflows                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| W31    | 4.2, 5.1                | 5.1 Makefile, `package.json`, `bun.lock`, `make-target-coverage.tsv`; 4.2 edits no file                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| W32    | 4.3, 5.2                | 5.2 Makefile, `make-target-coverage.tsv`, `static testing` workflow; 4.3 edits no file                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| W33    | 5.3, 7.1                | none shared: 5.3 `autorelease.yml`, `main-verification.test.ts`, `release_train.bats` (after 3.17 in W26); 7.1 one new doc                                                                                                                                                                                                                                                                                                                                                                                                     |
| W34    | 5.4                     | Makefile, `autorelease.yml`, `config/di-collaborator-policy.js`, `di-collaborator-gate.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                |
| W35    | 5.5, 7.2                | none shared: 5.5 Makefile + `autorelease.yml` + `main-verification.test.ts`; 7.2 ADR-008, `docs/adr/README.md`                                                                                                                                                                                                                                                                                                                                                                                                                 |
| W36    | 6.1                     | Makefile `lint-shell`/zizmor scopes (shared with 5.5), `ci-job-hygiene.test.ts` (widened once, for 6.2–6.5 and 6.7), `ci-config-gates.test.ts`                                                                                                                                                                                                                                                                                                                                                                                 |
| W37    | 6.2, 6.3, 6.4, 6.5, 7.4 | none shared: each 6.x has its own `make/*.mk` (wildcard include), its own overlay workflow and its own bats file, and none edits `ci-job-hygiene.test.ts`; 7.4 the ADRs and `docs/adr/README.md` (after 7.2), externally blocked                                                                                                                                                                                                                                                                                               |
| W38    | 6.7                     | depends on 6.2 (`lint-gate-copies` pin); own `drift.mk`, workflow and bats file                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| W39    | 6.6                     | depends on every 6.x; one README                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| W40    | 7.3                     | `CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `SECURITY.md`, `CONTRIBUTING.md`, READMEs (user, notifications, routes, runtime config, platform)                                                                                                                                                                                                                                                                                                                                                                 |
| W41    | 7.5                     | none (gate run); waits for 7.4's external approval                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

Files more than one story edits, kept to one story per wave: `.dependency-cruiser.js` and
`scripts/ci/depcruise-rule-fixtures.mjs`; `eslint.config.mjs` and `eslint-policy.test.ts`;
`tsconfig.paths.json`, `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts`;
`performance-serving.test.ts`; `src/index.tsx`; the Makefile, `tests/bats/makefile_targets.bats`
and `tests/bats/make-target-coverage.tsv`; `autorelease.yml`, `main-verification.test.ts` and
`release_train.bats`; `scripts/render-app-config.js`; `module-boundary-census.test.ts`;
`federation-shape.test.ts`; `scripts/ci/check-remote-contract.mjs` and its test;
`src/routes/registry.ts`; `u/index.ts`; `ci-job-hygiene.test.ts`; `docs/adr/README.md`; `CLAUDE.md`
and `AGENTS.md` (the link fixes of standing rule R-3); `scripts/bundle-size-report.mjs`, its test
and `.github/workflows/bundle-size.yml` (3.4 in W23, then 4.1 in W27); the `Dockerfile` and
`preloaded-auth-seed-gate.test.ts` (3.6 in W25 reads the latter, 3.8 in W26 edits it);
`tests/unit/tooling/build-input-path-filters.test.ts` (3.4 in W23, then 4.1 in W27);
`scripts/build-remote-user.sh` and `tests/bats/build_remote_user.bats` (3.5 in W24, then 4.1 in
W27); `src/lib/federation/remote-module-loader.ts` (3.3 in W22, then 3.11 in W28);
`p/di/container-provider.ts` (2.9, then 3.9 in W26).

Round-4 collision check, file by file. Wave 23 holds Story 3.4 alone. In wave 25 the
security-header files, `SECURITY.md` and `check-security-headers.test.ts` are Story 3.6's only;
Story 3.7's two new test files are its own (R4-13). In wave 26 Story 3.17 edits the release
workflow, its hook, `main-verification.test.ts` and `release_train.bats`; Story 3.8 edits the
Makefile, two bats files, the seed script and its tests; Story 3.9 edits `src/index.tsx`, the
aggregator and two DI files: no file in common, and Story 5.3 (wave 33) still follows 3.17. In
wave 27 Story 4.1's new edits (the build script, its bats file, the path-filter test) touch
nothing Story 3.10 edits; 4.1 only reads `rsbuild.config.ts`.

Round-5 collision check. Story 3.6 (wave 25) adds no file to its list: the `directoryListing`
key, its floor, the two directory probes and their fixtures live in the policy, the schema, the
generator, the runtime renderer, `serve.json`, the probe script, its test, the two header unit
tests and `security_headers.bats`, all of which were already Story 3.6's only. Story 3.7, its
wave neighbour, edits compose, `.env.example`, `rsbuild.config.ts`, the Makefile `start` recipe
and its own two tests; it reads `scripts/security-headers.js` through the dev server and edits
none of those files. Story 3.4 (wave 23, alone) gains `playwright.config.ts` and
`mobile-playwright-lane.test.ts`, which no other story edits in any wave. Stories 2.9, 3.1, 7.1
and 7.4 changed wording or an assertion inside files they already owned.

No story verifies itself with a later story's artifact: the Story 3.4 summed checks and its e2e
control read the Story 3.4 build; the Story 3.5 bundled-copy check and the Story 3.6 comparison
and 404 probe read the remote those stories build; Story 3.17 (wave 26) is verified by the Story
3.6 probe (wave 25) and by its own unit and bats tests (R4-2); Story 3.11 reads the set file
Story 3.4 emits; Stories 2.14, 3.9 and 3.11 rely on the `entry-wiring.test.ts` Story 2.9
commits; and Story 2.10 AC 5 is a unit assertion committed in Story 2.10.

## External dependencies

- **Org admin:** creates `crm-user`, installs the release App on it, adds the Codecov and Sentry
  secrets and branch protection. Blocks Story 6.6 only.
- **Team lead:** owns the infrastructure change after merge from the Story 7.1 handoff (D14).
- **Owner @kravalg:** confirms the Q-A names (`crm_shell`, `user`, `@vilnacrm/crm-platform`) and
  approves ADR-007 and ADR-008. Story 7.4 is externally blocked on that approval, and Story 7.5
  waits behind it.
- **Maintainer host:** `git filter-repo` for the Story 6.1 bootstrap, installed by the pinned,
  checksum-verified script of that story; never a CI step.
- **ui-toolkit:** no release is needed; tk#191–#199 do not block any story.
- **crm's first release after merge:** provides the platform tarball, the gate pack and the
  harness image that Epic 6 consumes (C5).
- **CI runners:** every heavy lane (builds, e2e, visual, Lighthouse, Stryker, image scans) runs in
  CI only, never on the host.

## Assumptions index

| Id  | Story | Assumption                                                                        |
| --- | ----- | --------------------------------------------------------------------------------- |
| A1  | 2.12  | `src/api/generated` stays in place, owned by the module (M6); no exclusion edit   |
| A2  | 2.13  | `PLATFORM_ROUTE_PATHS` carries `settings` and `home` as well as `signIn`          |
| A3  | 2.19  | footer and content width become platform `ui` entries; AppLayout width is kept    |
| A4  | 2.4   | the census test is a shrink-only ratchet                                          |
| A5  | 2.7   | scrubbers and the renewer register when the route-contract entry evaluates        |
| A6  | R-7   | series D (3.9→3.10) and series L (3.4→3.11) are the only commit series            |
| A7  | 3.5   | host auth cache groups are removed in 3.10, not 3.5                               |
| A8  | 6.1   | the companion is a script plus an inert overlay; no crm branch carries it         |
| A9  | 6.6   | the companion pull request stays draft until crm's first post-merge release       |
| A10 | 4.3   | a missed floor triggers `correct-course` toward fallback C (ADR-007 option C)     |
| A11 | 2.9   | settings loaders await `containerProvider.load` from 2.9 onward                   |
| A12 | 2.x   | the module keeps a module-level `components` folder                               |
| A13 | 7.2   | ADR-008 is already drafted; 7.2 reconciles it                                     |
| A14 | 6.2   | overlay make fragments are split per story                                        |
| A15 | 3.8   | superseded (R-2): the seed-gate change edits the recipe and the script            |
| A16 | 3.6   | a serving e2e spec is added in 3.6                                                |
| A17 | 2.x   | visual snapshots move with `git mv`, never re-recorded                            |
| A18 | 2.5   | the sandbox provider moves in 2.5; its restore half moves to session in 2.15      |
| A19 | 2.x   | the bare-MUI import story sits in Epic 2                                          |
| A20 | 3.7   | remote HMR through the proxy is best effort; no second dev origin                 |
| A21 | 1.2   | `UINotificationOutlet` stays shell until 2.10 moves it to the platform            |
| A22 | 2.10  | the error boundary splits; the route-error family stays shell, no shell prop      |
| A23 | 2.13  | `home` joins `PLATFORM_ROUTE_PATHS` in 2.13, the story that creates it            |
| A24 | 2.19  | the module story drops its shell-layout import for story-local `sx` staging       |
| A25 | 2.21  | the shell-side M6 ban is ESLint's; depcruise `doNotFollow` was rejected           |
| A26 | 3.8   | the MF runtime is scanned through the shell `dist/` (R-18)                        |
| A27 | 5.4   | the DI policy splits into rules (packed) and per-repository paths                 |
| A28 | 5.4   | the gate-ratchet scripts travel in the byte-for-byte half of the pack             |
| A29 | 3.4   | rspack force-includes a path-request `import`; the built-scope check proves it    |
| A30 | 3.4   | the shell manifest lists provide-only entries, else the entry's scope data does   |
| A31 | 2.10  | `ui/notification-outlet` stays platform: notifications stories import it          |
| A32 | 3.17  | the pinned changelog action takes a `version-file` list and a `pre-commit` hook   |
| A33 | 3.17  | between releases the version repeats; the sandbox serves `/remotes/**` no-cache   |
| A34 | 3.15  | the share-scope half of the contract check runs from Story 3.4 (R2-1)             |
| A35 | 6.1   | `git-filter-repo` version and digest are pinned at implementation, fail closed    |
| A36 | 3.4   | non-eager shared modules are async chunks (read, not built); the sum holds anyway |
| A37 | 3.4   | the initial load set comes from stats, else from the compilation the hook gets    |
| A38 | 3.4   | the §9 byte estimate is a floor: shared packages lose tree shaking; AC 6 decides  |
| A39 | 3.1   | `react/jsx-dev-runtime` is a key in development maps only                         |
| A40 | 3.6   | the remote manifest marks fallback-less shares, else the map decides              |
| A41 | 3.11  | the sandbox has no render step, so no hints; a handoff item, not a change here    |
| A42 | 3.4   | R3-12: the path-request provide stays an assumption proved by AC 4 and AC 5       |
| A43 | 2.9   | the bridge imports the holder by package specifier; relative import as fallback   |
| A44 | 2.9   | the dead `use-service` exemption is swapped for the registrar-source file         |
| A45 | 3.4   | `dockerfile-performance.yml` keeps its image-keyed filter; reason in the story    |
| A46 | 3.4   | the load-set spec asserts its own error listeners; the shared guard is not edited |
| A47 | 3.4   | console patterns of a failed chunk load are pinned from the first CI run          |
| A48 | 3.4   | the contract check runs in the `playwright` service, else in `dev`                |
| A49 | 3.4   | the manifest stats file is named after `manifest.fileName`; the list stays closed |
| A50 | 3.6   | `document.sources` replaces `document.source`; both documents share one rule body |
| A51 | 3.6   | `directoryListing: false` is a valid `serve` key and 404s a directory (`node`)    |
| A52 | 3.6   | accepted warning: a JSON 404 (`Accept: application/json`) has no policy header    |
| A53 | 3.4   | `chromium-dev` ignores `tests/e2e/federation/`; the CI projects are unchanged     |
| A54 | 3.4   | accepted warning (R5-6): the "nothing spare" case is proved on the first CI run   |
| A55 | 2.9   | accepted warning (R5-10): two unused aggregator-import exemptions are left as is  |

**Round-4 warnings.** R4-6 and R4-9 were taken as blocking and are applied (Stories 4.1; 2.9,
2.14, 3.9, 3.11). R4-7, R4-8, R4-10, R4-11, R4-12 and R4-13 are each closed by a text change
(PRD FR-30 and ADR-007; Story 3.4; architecture §7 and Story 2.9; Story 3.4; ADR-008; Story 3.7).
No round-4 warning is left open, so none is recorded here as accepted.

**Round-5 findings.** R5-1 (blocking) is applied in Story 3.6 (A51), with the PRD, architecture
and ADR-007 wording. R5-2, R5-3, R5-4, R5-5, R5-7 and R5-9 are each closed by a text change
(architecture §3 and ADR-008, Story 3.1 AC 1; architecture §4; Story 2.9; Story 3.4 AC 16;
Story 2.9 AC 3; Story 7.4 AC 2). Three warnings are accepted, with the reason:

- **R5-6 (A54).** The second case of `initial-load-set.spec.ts` aborts one `awaited` file, and
  the console patterns are pinned from the first CI run (A47). Nothing can be built here to
  prove it earlier. A set that lists too much makes the budget stricter, so the risk is a red
  first run, never a weak gate.
- **R5-8 (A52).** `serve-handler/src/index.js:476-486` sends a JSON 404 without `getHeaders`
  when `Accept` includes `application/json` (`:554-557`). No `serve.json` key reaches that
  branch; the body is a fixed error object, not a document, and browsers do not send that
  header on a navigation, a script request or a preload. It goes into the Story 7.1 handoff.
- **R5-10 (A55).** After Story 2.9 nothing in `src/` uses two entries of the
  `no-di-config-import-outside-composition-root` list: `src/index.tsx` and
  `features/*/stores/index.ts`. The second is still what the scaffold emits
  (`scripts/templates/feature/stores/index.ts.hbs:7` imports the aggregator), so removing it
  would turn `make verify-scaffold` red unless the template changes too, which is outside this
  plan. Both entries are left; they admit nothing that is not admitted today.

## Contradictions and infeasibilities

- **C1 (architecture §4, NFR-19):** moving `src/api/generated` and re-pointing its
  `collectCoverageFrom` exclusion adds a new entry, which the ratchet's set `no-grow` rejects.
  Resolved by M6 (main agent, replacing this stage's first answer): the generated contract does
  not move in this pull request, so no exclusion changes.
- **C2 (architecture §5, §10; PRD FR-24):** "the platform exposes only the sign-in path" conflicts
  with `src/components/app-shell/navigation-items.ts:47`, which links `ROUTE_PATHS.settings`.
  Resolved by A2.
- **C3 (architecture §4, §6):** the module tokens are `Symbol('…')`, so a remote `./di` and the
  host's static route imports would hold different symbols; remote DI (3.9) and discovery (3.10)
  cannot land in separate green commits. Resolved by series D.
- **C4 (architecture §17 FR-17 row; brief §7):** "`@module-federation/enhanced` moves to
  dependencies" contradicts M2 (only `@module-federation/runtime`). Story 3.3 follows M2.
- **C5 (PRD FR-39, FR-44, FR-45):** the remote's lanes need crm release assets that exist only
  after this pull request merges, so `crm-user` CI cannot be green before merge. Resolved by A9.
- **C6 (architecture §7):** removing the auth cache groups from the host in the remote-config step
  breaks host chunking while the host still bundles the module. Resolved by A7.
- **C7 (architecture §4):** "AppLayout owns the content width" would wrap shell pages that are not
  wrapped today and risks NFR-7. Resolved by A3.
- **C8 (architecture §7, PRD FR-15, run summary M1; readiness R2-1):** "an explicit key is provided
  whether or not the host imports it" is false for a bare request. Resolved by host path-request
  imports for the platform keys and the Story 3.4 check on the built shell (A29, A30).
- **C9 (run summary D4 against architecture §4; readiness R2-2):** D4 sends primitives with no
  shell consumer to the remote, while the first move map kept eight of them in the platform.
  Resolved by the architecture §4 table and Stories 2.8, 2.10 and 2.11. The readiness report
  counted six such files; the grep at `cb7b54f2a` finds eight (`use-arrival-notice` and
  `use-connectivity` as well) plus `ui-offline-notice`, and one platform entry no shell-build
  file imports, `ui/notification-outlet` (A31).
- **C10 (FR-20 `immutable` against a per-commit build; readiness R2-7):** the release version
  repeats between releases, so a pull-request or sandbox build serves new content under an old
  path. Released builds are safe (Story 3.17); the sandbox rule is a handoff item (A33), which
  the team lead owns (D14).
- **C11 (architecture §9, PRD NFR-10; readiness R3-1):** "the shared libraries stay in the eager
  entry" contradicts the share plugin: a non-eager shared module is an async chunk that start-up
  awaits, so the two initial-entrypoint budgets would have passed while measuring only the
  shell's own code. Resolved by the initial load set of Story 3.4 (A36–A38): both budgets are
  held on the entry plus the awaited chunks, with no value edited.
- **C12 (architecture §9; readiness R3-11):** "the serial depth matches today on every URL"
  omitted the hop from the entry to those chunks. Resolved by the shared-chunk preload hints of
  Story 3.11; without a render step (the sandbox) the hop stays (A41).
- **C13 (readiness R3-11, R3-13 against this plan):** the report places the preload hints in
  Story 3.8. Story 3.8 is the seed gate; the hints are rendered in Story 3.11, so both notes are
  applied there, with a pointer in Story 3.8.
- **C14 (readiness R3-4 against Story 3.4 AC 4):** listing `react/jsx-dev-runtime` as an
  `import: false` key in every map would fail the share-scope check on a production shell, which
  never resolves it. Resolved by A39.
- **C15 (PRD NFR-13 against AD-12; readiness R4-1):** "CSP unchanged" was false for one response:
  without `serve -s` a missing remote file is answered with `404.html`, a copy of the shell, and
  the document rule named `/index.html` only. Resolved in Story 3.6 (A50): both documents carry
  the rule, and the probe asserts it on the miss.
- **C16 (one `./di` entry against the two DI-bridge rules; readiness R4-5):** with the holder
  behind the bridge's entry, either rule shape broke: the folder target fired on the sanctioned
  holder imports, and a file target was reached through the entry. Resolved by the two entries of
  Story 2.9 (A43).
- **C17 (run-summary decisions R4-5 and R4-9 against each other):** R4-5 deletes the
  `use-service` exemption of `no-di-config-import-outside-composition-root`; R4-9 moves the
  aggregator import out of `src/index.tsx` into a covered class, which that rule would then
  reject. Resolved by A44: the list names the class file in place of the deleted line and keeps
  its length, with a fixture for both directions.
- **C18 (run-summary decision R4-4 against `dockerfile-performance.yml`):** the decision gives the
  new build inputs to every path-filtered workflow that builds the shell. That workflow builds
  the image but lists no bundle input at all today. Resolved by A45: it is left unchanged and the
  reason is recorded.
- **C19 (PRD NFR-13, architecture §7, ADR-007 part 5; readiness R5-1):** "dropping `serve -s`
  creates one new document response" was false: the directory URLs under `/remotes/user/` would
  have been answered with a 200 listing that carries no header at all. Resolved in Story 3.6
  (A51): `directoryListing: false` turns each into the `404.html` answer the policy already
  covers, a `loadPolicy()` floor keeps the key, and the probe fetches two directory URLs.

## Validation

- Every FR-1–FR-50 and NFR-1–NFR-22 maps to at least one story (coverage maps above); none is
  unplaced.
- Every story names its dependency, FRs/NFRs, files, at least three Given/When/Then criteria with
  a verification, and its gates.
- The readiness findings R-1–R-20 are applied (R-21 needs no plan change), and so are the round-2
  findings R2-1–R2-18 and the round-3 findings R3-1–R3-13 (R3-12 needs no plan change); the 41
  waves above share no file within a wave, re-checked for every wave.
- The round-4 findings R4-1–R4-13 are applied: 60 stories and 41 waves, as before; Story 3.17
  moved to wave 26. Each new check has a must-fail fixture (Story 2.9 AC 4–6, Story 3.4 AC 11–15,
  Story 3.6 AC 9–10, Story 4.1 AC 4–5), and none edits a budget, a floor or a threshold. The one
  exemption-list edit is the like-for-like swap of A44.
- The round-5 findings are applied or accepted as listed under the assumptions index: 60 stories
  and 41 waves, as before, and no story moved. The new checks have must-fail fixtures (Story 2.9
  AC 3, Story 3.4 AC 16, Story 3.6 AC 11–12). The one policy edit, `directoryListing: false`
  with its `loadPolicy()` floor, adds a floor and moves none.
- AD-1–AD-16 are each cited by number in the story that implements them.
- No story edits a threshold, a budget, a Lighthouse floor or an allowlist, and none adds a
  suppression. Stryker `break` stays 100 and coverage 100 %.
- `src/modules/user` is not deleted (D13); infrastructure is a handoff only (D14).
- No story adds a component, copy, token or visual (architecture §15); 2.17–2.19 are
  composition-only.
