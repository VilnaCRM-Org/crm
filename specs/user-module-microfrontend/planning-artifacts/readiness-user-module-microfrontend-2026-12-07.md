---
status: complete
workflowType: implementation-readiness
project_name: crm
date: 2026-12-07
revised: 2026-12-09
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
pullRequest: 420
round: 11
verdict: FAIL
stepsCompleted:
  - step-01-document-discovery
  - step-02-prd-analysis
  - step-03-epic-coverage-validation
  - step-04-ux-alignment
  - step-05-epic-quality-review
  - step-06-final-assessment
inputDocuments:
  - specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/research-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/brief-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/prd-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/architecture-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/epics-user-module-microfrontend-2026-12-07.md
  - docs/adr/007-user-module-federated-remote.md
  - docs/adr/008-platform-module-package.md
---

# Implementation readiness: user module as a federated remote (round 11)

Round 11 re-checks the bundle after the fix pass on round 10. Round 10 reported FAIL on R10-1 and
R10-2, and its re-checks added three blockers: the MUI augmentation file (ruled RP-26), the
non-code asset `vilna-logo.svg` (RP-27) and the sequencing of moved stories and forward imports
(RP-28, which also folds R10-3). The main agent ruled on R10-1 and R10-2 as RP-25 and RP-23, ran a
closure census of the extracted platform-module tree (G1–G16) and folded the round-10 warnings. This
run read the brief, PRD, architecture, epics, both ADRs and the run summary as they stand now,
plus the round-10 result JSON, the census output and the first-pass critique (G1–G10). The binding
spec is the run summary section "Owner review, 2026-12-08 (re-plan)" and its "Readiness rulings":
O1–O4 and RP-1 to RP-28. The BMAD `bmad-check-implementation-readiness` steps 1–6 ran
non-interactively.

Each round-10 finding was checked against the files themselves, not against the fix reports.

Short paths: **epics**, **prd**, **arch**, **brief** and **summary** are the bundle files in this
folder; `p/` is `src/platform/`; `nm/` is `node_modules/@vilnacrm/platform-module/`; `u/` is
`src/modules/user/`.

## 1. Verdict

**Verdict: FAIL.** Three blocking findings are open (R11-1 to R11-3). Each is fixed inside the
stories that already own the files, so no wave changes.

- R10-1, R10-2, the three round-10 re-check blockers, R10-3 to R10-8 and the census gaps G1–G16
  are resolved in substance (§3).
- **R11-1.** Fourteen tests that the epics move under `tests/**/platform/` import the shell DI
  aggregator, crm's merged catalog, a shell hook, module catalogs or a module scrubber. No story
  rewrites them, so Story 8.1 AC 7 (`platform-module-closure.test.ts`) fails on the real tree at
  W23, and platform-module's coverage and integration families (Story 8.4) cannot run them.
- **R11-2.** Moved tests and listed helpers reach `@apollo/client` and `@playwright/test`. Neither
  is a platform-module devDependency, and Story 8.1 AC 7 accepts any specifier that "names a
  package", so the gap surfaces only in the companion pull request (Story 8.4), after the key set
  is frozen.
- **R11-3.** Story 3.12's block split says the user variant's `files` "name
  `src/modules/user/**` only". Under flat-config per-block replacement that silently drops two
  import patterns from user `lib`, `hooks`, `store`, `types`, `utils` and `config` files, and AC 4
  has no probe that would notice.
- All 55 FRs and 23 NFRs trace to stories, and every story traces back. The PRD §7 tables match
  the epics: **78 rows, 0 mismatches**.
- **64 stories in 46 waves**, recounted. No story depends on a later wave. No two stories in one
  wave edit the same file.
- **341** numbered acceptance criteria (333 in round 10 plus eight new ones), each naming a
  verification; every story has a Files block (5.1–5.4 are "Moved" stubs under 5.5's block).
- O1–O4 hold. No floor is lowered and no ceiling raised. G1–G10 are handled (§8).
- Every new feasibility claim was re-read in the installed source (§6). The rspack and Jest
  treatment of a packed manifest with no `"type"` field stays UNVERIFIED until Story 8.5 (A80).

Three new warnings (R11-4 to R11-6) and three carried items are recorded (§2).

> **Acceptance note (2026-12-08).** Round 11 was the fifth re-plan iteration, so the guard stopped
> the loop here. The author accepted the plan with R11-1 to R11-3, the three re-check blockers
> and R11-4 to R11-6 folded into the stories that own them (run summary RP-29); a read-only check
> and a fix pass confirmed the fold. No round-12 review runs. This verdict stays FAIL as the
> record of round 11; readiness re-runs on the final head (Story 7.5) before the pull request
> leaves draft.

**Amendment note (2026-12-09).** The owner amended the plan after round 11; no readiness round
ran on the amendments, so this note records them and changes no verdict.

- **crm#417 alignment (owner decisions OD1–OD6, run summary RP-30–RP-36).** Every rebase onto `main`
  re-homes a #417 commit until Story 8.5, after which a #417 change to runtime config, env or
  flags is a `platform-module` release plus a pin bump (RP-30). PR #420 merges after the #417
  S18.6 origin switch and its 14-day soak, with no waiver (RP-31). Until D13 the pin is the
  image's own build-recorded version (RP-32). Promotion is a new `deploy/prod` commit through
  the canary (RP-33). Flags live in the platform behind `./runtime-config/flags` (RP-34, RP-35).
  The FR-21 404 on static-web-server is #417's S18.1 decision (RP-36). "DNS switch" is renamed
  "S18.6 origin switch" across the bundle.
- **Platform reshape (owner O5, RP-37; names superseded by O6).** A new Story 2.23 reshapes
  `src/platform/` to the module shape alone in W22. The gate-policy pack becomes Story 2.24 (W23),
  Epic 8 moves to W24–W27 and Epic 3 onward moves one wave, for 65 stories in 47 waves. Stories
  2.16–2.22 keep their text on today's paths; architecture §4 maps old paths to new. The
  dependency-cruiser rule count after Story 2.23 is 55.
- **Not re-checked.** The counts in §1 and §5 (64 stories, 46 waves, 341 acceptance criteria,
  78 traceability rows) and the wave-collision table are round 11's and were not recounted.
  Every wave number from W22 on in §1, §5 and the wave-collision list is round 11's and moves one
  later under RP-37 (Story 2.24 W23, Epic 8 W24–W27, Epic 3 W28–W37); the epics wave list is
  authoritative. The PRD §7 table was amended by hand for Stories 2.23 and 2.24 from their
  FRs/NFRs lines. Story 2.24 now settles the `config/module-shape.json` question (architecture
  §12): the pack drops the repository-owned `platform` block before the digest and checks which
  consumer must carry it (Story 2.24 AC 8). One point is open for the next round: whether every
  story that named Story 2.23 or a wave from W22 on was renumbered. Readiness still re-runs on
  the final head (Story 7.5).

The check read files and ran `grep`, `sed`, `awk` and parse-only `node` scripts over the bundle,
the tree and installed packages, `prettier --check`, `markdownlint` and
`bun scripts/docs/lint-docs.ts adr|links|references`. No Jest, tsc, build, Storybook, Playwright,
Lighthouse, Stryker or Docker run was made.

## 2. Findings

### Blocking

**R11-1. Fourteen moved platform tests import shell or module code that no story rewrites.**

- Where:
  - epics R-1 (:400-418): the platform-test-helper rule names four crm helpers and the
    `@/platform/<rel>` spelling, but not a test's own direct imports;
  - epics Story 8.1 AC 7 (:5124-5131): the closure test fails any local specifier outside the
    tree, `keep.list` or overlay;
  - census `replan/census5/ts-closure-out.json`, "crm src import" gaps, each re-read in the tree.
- The imports (test:line → target, the story that moves the test):
  - the shell DI aggregator `@/config/dependency-injection-config`, which never moves:
    - `tests/unit/config/runtime/runtime-di.test.ts:15,29` (2.5);
    - `tests/unit/providers/di/use-service.test.ts:6` (2.9);
    - `tests/integration/utils/error/abort-error-detector.integration.test.ts:2` (2.4);
    - `tests/integration/services/error-reporting/boundary-error-reporter.integration.test.ts:3`,
      `…/resilience/request-retry-chain.integration.test.ts:5`,
      `…/security-events/security-event-di.integration.test.ts:3` and
      `…/locale-formatter/locale-formatter-service.integration.test.ts:3`, which also imports
      `@/i18n` at :34 (all 2.6);
  - crm's merged catalog `@/i18n/localization.json`:
    - `tests/unit/components/error-boundary/error-fallback.test.tsx:12` (2.10);
    - `tests/unit/lib/reliability/recovery-strategy-detector.i18n.test.ts:1` (2.8);
    - `tests/i18n/test-i18n.ts:4`, a fifth helper outside R-1's list, used by the moved
      error-fallback, ui-error-boundary and ui-footer-content tests (2.10, 2.19);
  - the shell hook `@/hooks/use-connectivity`:
    `tests/unit/lib/connectivity/use-connectivity-store.test.ts:3` (2.8);
  - module and shell catalogs: `tests/unit/lib/locale-catalog/lazy-catalog-loader.test.ts:3-16`
    (`ui-notification-content`, `ui-password-policy-rules`, settings, and three auth catalogs;
    2.8);
  - the module scrubber: `tests/unit/services/observability/pii-scrubber.test.ts:4` imports
    `two-factor-text-scrubber`, which Story 2.7 moves into the user module (2.7).
- Why it blocks. The Story 2.10 and 2.19 test bullets (:1702-1708, :2217-2220) swap only the four
  R-1 helpers. Nothing rewrites the imports above, so Story 8.1 AC 7 cannot pass at W23 on the
  real tree, and a test that reaches the aggregator cannot run in platform-module at all. Both fail
  closed, so no gate drops silently; the plan just cannot be implemented as written.
- Correction (inside the moving stories; no wave changes):
  1. Story 2.4 creates `tests/integration/platform/utils/platform-test-container.ts`, which builds
     a child container from the platform registrars only; Stories 2.5, 2.6 and 2.9 extend it. The
     seven aggregator tests import it. Where a test checks the shell composition itself
     (`runtime-di`, `use-service`), the shell half stays in crm and a platform counterpart keeps
     platform-module at 100 % coverage.
  2. Stories 2.8, 2.10 and 2.19 replace `@/i18n/localization.json` and `@/i18n` with
     `create-platform-i18n.ts` and the moved platform catalogs, and replace
     `tests/i18n/test-i18n.ts` with that helper; R-1 lists `test-i18n.ts` as a fifth helper.
  3. Story 2.8 keeps the `useConnectivity` half of `use-connectivity-store.test.ts` in crm and
     moves only the store half; `lazy-catalog-loader.test.ts` uses test-local fixture catalogs.
  4. Story 2.7 gives the moved `pii-scrubber.test.ts` a test-local stand-in stage; the
     two-factor ordering row stays module-side.
  5. Story 8.1 AC 7 gains must-fail fixture rows for an aggregator import and a
     `@/i18n/localization.json` import.

**R11-2. platform-module's devDependencies miss two packages that moved tests or helpers import.**

- Where:
  - `tests/unit/services/observability/unseen-failure-reporter.test.ts:3`
    (`import { ApolloError } from '@apollo/client'`, constructed at :20, :24, :48), moved by
    Story 2.7, whose G1 text (:1297, :1320, :2305) says platform-module needs no `@apollo/client`;
  - `tests/utils/override-runtime-config.ts:1` (`import type { Page } from '@playwright/test'`), on
    `test-utils.list` (epics :5357-5359, arch :676); Story 2.5 (:1084) calls its unit test moved;
  - epics Story 8.1 devDependencies (:4975-5014): neither package is listed; crm's
    `package.json:57` has `@playwright/test`;
  - epics Story 8.1 AC 7 (:5128-5129): "each other specifier names a package", and
    `tests/utils/**` is left to Story 8.3 AC 4.
- Why it blocks. AC 7 passes in crm, where both packages are installed. The overlay install in the
  companion pull request (Story 8.4) then fails to resolve them, after Story 8.4 has frozen the
  first-release (0.1.0) key set (RP-6). Adding either package then needs an AC 5 row and a lockfile
  change in a repository whose first release is already cut.
- Correction:
  1. Story 2.7 rewrites the moved `unseen-failure-reporter.test.ts` with plain `LinkFailure`
     literals; an `ApolloError` row stays module-side in crm.
  2. `override-runtime-config.test.ts` stays in crm (it exercises a crm e2e helper, not a platform
     file, R-1), and `override-runtime-config.ts` leaves `test-utils.list` and arch :676. If the
     owner prefers moving it, Story 8.1 adds `@playwright/test` with an AC 5 row instead.
  3. Story 8.1 AC 7 requires every bare specifier in the walked files and the listed helpers to
     name an overlay devDependency or peer, with must-fail rows for `@apollo/client` and
     `@playwright/test`.

**R11-3. Story 3.12's block split can drop two import patterns from user-module files.**

- Where: epics Story 3.12 (:3722-3733); `eslint.config.mjs:502-526` (the `featureBarrel`,
  `authPublicApi` and `moduleFeatureBarrel` patterns), :1343-1348 (all-`src/**`), :1358-1379
  (module-folder `src/modules/*/{store,types,lib,hooks,utils,config}/**`), :1388-1393 (module-root
  `src/modules/*/config/di.ts`).
- Flat config replaces `no-restricted-imports` per file, and the last matching block wins. The
  text gives each user variant "`files` name `src/modules/user/**` only". Read literally, all three
  user variants match every user file, and the module-root variant, placed last, then supplies the
  whole selector set for user `lib`, `hooks`, `store`, `types`, `utils` and `config` files: only
  `featureBarrelImportPattern`. Those files silently lose `authPublicApiImportPattern` (`@auth/*/*`)
  and `moduleFeatureBarrelImportPattern`.
- AC 4's keep-pattern probe imports `@/features/a/b`, which every block carries, so it cannot see
  the loss. That is the per-block-replacement trap R9-1 was about.
- Correction (Story 3.12 only; W35 is unchanged):
  1. Each user variant keeps its original glob with `*` → `user`:
     `src/modules/user/**/*.{ts,tsx,js,jsx}` (all-`src/**`),
     `src/modules/user/{store,types,lib,hooks,utils,config}/**/*.{ts,tsx}` (module-folder) and
     `src/modules/user/config/di.ts` (module-root). Each non-user variant keeps its original glob
     plus `ignores: ['src/modules/user/**']`.
  2. AC 4 adds probes through the resolved config: a user `lib/` file importing `@auth/a/b` and
     `@/modules/x/features/y/z` still fails, and a user `config/di.ts` keeps today's set.

### Warnings (new in round 11)

**R11-4. The data-key count drifts between the epics and the other documents.**

- The epics say 98 code keys and **4** data keys (:809, :2434-2439, :2659, :6267-6268), the fourth
  being `./ui/ui-footer/i18n/*.json` (G15, Story 2.19).
- arch :427 and :502, PRD :216, ADR-008 :304-310 and run-summary RP-23 say 3 data keys and do not
  name G15. Epics :6259 still says 3, and Story 8.2 (:5180) names only two JSON entries.
- Story 7.2 AC 1 reconciles the ADR later, so nothing ships wrong, but the documents disagree
  now. Suggested fix: carry 4 data keys and the footer key into arch, PRD, ADR-008 and RP-23, and
  name every data key in Story 8.2.

**R11-5. The bundle disagrees on where platform-module's `*.svg` declaration comes from.**

- The epics (Story 2.19 :2214-2216, the Story 8.1 `keep.list` and AC 6) copy
  `src/assets/icons/svg.d.ts` through the `keep.list`.
- arch :568-574, :606 and :664, ADR-008 :341-345, PRD :720 and the RP-26 wording put an overlay
  `.ambient/svg.d.ts` there instead.
- Either works, and Story 8.1 AC 6's must-fail type-check fails closed. Suggested fix: pick one,
  align the documents, and record it under RP-26.

**R11-6. Story 2.15's importer list is incomplete.**

- It omits `src/modules/user/features/auth/stores/session-renewal-loader.ts:5`
  (`SessionRefreshKind`), and cites `session-token-provider` at :7, where the import is :9.
- It fails closed in `make lint-tsc`. Suggested fix: add the importer and correct the line.

Minor, pre-existing: Story 2.13 AC 3 compares `PLATFORM_ROUTE_PATHS.settings` with the shell
`ROUTE_PATHS`, while `settings` may become a user-module key in Epic 3. A note in 2.13 would help.

### Carried

- **R7-9 (unchanged, non-gating).** `markdownlint --ignore-path /dev/null` reports 268 MD013
  findings in the research file and 50 in the run summary, all on wide table rows.
  `.markdownlintignore:9` excludes `**/planning-artifacts/`, so `make lint-md` does not gate them.
- **R6-4 (waiver-only).** The `serve` 301, 400 and 304 response classes matter only if the owner
  waives RP-16 and `serve` ships. Under RP-14 the merge head serves the SWS TOML (Story 3.6
  AC 14).
- **R6-7 (accepted, A47 and A54).** The "nothing spare" case and the console patterns are proven
  on the first CI run.

## 3. Resolutions of earlier findings

### Round 10, blocking

**R10-1 → RP-25 (`PLATFORM_ROUTE_PATHS`): resolved.**

- Story 2.10 (W9) creates `p/routes/platform-route-paths.ts` with `home`, and the moved
  `ErrorFallback` imports it relatively in the same commit; AC 7 pins it equal to the shell
  `ROUTE_PATHS.home`.
- Story 2.13 (:1879-1950) adds `signIn` and `settings` to the existing file and exports it
  through `./routes`; its "creates" wording and the old assumption are gone, and AC 3 keeps the
  equality rows. The forward edge `ui-app-shell` → `shell-slot` closes there too.

**R10-2 → RP-23 (`./reliability/remote-load-error`): resolved.**

- Story 2.22 (:2393-2471) adds the code key with its alias rows and an AC 4 row; Story 3.3 imports
  `@vilnacrm/platform-module/reliability/remote-load-error`.
- Every code-key count is now 98: epics :809, A83, the Validation item, arch, ADR-008 and PRD
  FR-1. Recount from the key list: 84 explicit keys, 7 seam keys and 7 reliability per-file keys,
  98 in all, the conditional `./session/sandbox-demo-restore-source` included.

### Round 10, re-check blockers

**MUI augmentation → RP-26: resolved.**

- Story 2.10 turns `src/styles/mui-augmentation.d.ts` into the type file
  `p/ui/theme/types/mui-augmentation.ts`. An `export type {} from` line naming it is carried by
  `theme.ts`, `ui-button/theme.ts`, the `UiButtonProps` type file and the
  `theme/types` barrel, so a consumer that imports any of them gets the module augmentation.
- The gates admit the form:
  - the ESLint type-file block (`eslint.config.mjs:1021-1062`) allows `declare` and type-only
    exports;
  - the TB-1 selectors (`:97`, `:102`) are rooted at `Program > …`, so the interior of a
    `declare module` block is not matched;
  - dependency-cruiser 17.4.3 tags `export type … from` as `["type-only","export"]`
    (`extract-typescript-deps.mjs:41-53`, `:98-106`), which `type-files-imported-as-type-only`
    accepts;
  - `@typescript-eslint/no-useless-empty-export` is only in the `all` config, which crm does not
    extend.
- Story 8.1 AC 6 type-checks the extracted tree with a must-fail dry run (augmentation removed →
  TS2353 on `customColors`).

**Non-code asset → RP-27: resolved.** Story 8.2 copies `vilna-logo.svg` into `dist/`, and AC 9
fails a packed tree missing it. `@rsbuild/plugin-svgr` 2.0.5 (`dist/index.js:62-74`) applies its
rule with no `node_modules` exclude, so the host's SVGR transforms the packaged file.

**Sequencing and forward imports → RP-28 (folds R10-3): resolved.**

- R-1 states the interim spelling: until its target moves, a moved file imports a later-moved file
  by a relative path that stays inside `src/`, and the target's story rewrites it.
- All 18 interim edges are named in their stories: 2.4 → 2.5 (one), 2.6 → 2.7 (eleven),
  2.6 → 2.8 (five) and 2.10 → 2.13 (one).
- Story 2.10 widens the inside rule to every `tsconfig.paths.json` alias (`@/`, `@auth`,
  `@tests/*`, `@stories/*`, `@scripts/*`) and to relative specifiers leaving `src/`, with AC 9.
- The two moved stories are rewritten to platform imports, and the overlay
  `.storybook/preview.ts` supplies the global decorators.

### Round 10, warnings

| Item  | State    | Evidence                                                                |
| ----- | -------- | ----------------------------------------------------------------------- |
| R10-3 | resolved | folded into RP-28 (above)                                               |
| R10-4 | resolved | 3.12 names the three straddling blocks (:3722-3733), but see R11-3      |
| R10-5 | resolved | 2.5 env block keeps `src/config/env/**` and adds `p/env/**`; 2.10 seams |
| R10-6 | resolved | `prettier --check` passes on the run summary                            |
| R10-7 | resolved | ADR-008 cites `tsconfig.json:29`; arch walk scope and nine forms; :5486 |
| R10-8 | resolved | `require('x')` is the ninth form; rows in 2.4 AC 4 and 2.21 AC 8        |

### Closure census G1–G16

| Gap | Placed in                                                                        |
| --- | -------------------------------------------------------------------------------- |
| G1  | 2.7 `LinkFailure` (:1297, :1320) and the 2.21 `@apollo/client` must-fail row     |
| G2  | 2.7 pii-text-scrubber stages and AC 5 (order: two-factor, patterns, tokens, ...) |
| G3  | 2.15 session grant                                                               |
| G4  | 8.1 overlay `tsconfig.build.json`                                                |
| G5  | 8.1 `keep.list`: `svg.d.ts`, builders seed and app-config, notification-draft    |
| G6  | 8.1 `keep.list`: `jsdom-fetch-environment.cjs`, `svg-stub`                       |
| G7  | 8.1 `keep.list`: the `tests/unit/utils` helpers                                  |
| G8  | 8.1 overlay msw server                                                           |
| G9  | 2.5 platform builders (:1079-1084)                                               |
| G10 | 2.8 `create-platform-i18n.ts` and `reset-platform-stores.ts` (:1412-1425)        |
| G11 | 8.1 `keep.list`                                                                  |
| G12 | 8.3 `test-utils.list` (:5357-5359), but see R11-2                                |
| G13 | 8.1 mutation-scope copies                                                        |
| G14 | 8.1 `typed-boundary-policy` and `di-collaborator-paths`                          |
| G15 | 2.19 footer catalog data key (see R11-4)                                         |
| G16 | R-1 `@/platform/<rel>`; 8.1 overlay `tsconfig.json` and `jest.config.ts` mapping |

The census placed every gap. Its "crm src import" class was checked only for helpers; the direct
imports of moved tests are R11-1, and bare packages are R11-2.

### Earlier rounds

R9-1 (RP-21), MISSED-A (RP-22), MISSED-B (RP-23) and the round-9 folds stay resolved; their cited
text was edited this round only to add the ninth form, the widened inside rule and the new key.
The round-8 items MISSED-1 to MISSED-6 and R8-1 to R8-4, R7-1 to R7-8, M-1 to M-3, R7-minor,
R6-1 to R6-3, R6-5, R6-6 and R6-8 stay resolved. R6-4 is carried (waiver-only) and R6-7 is
accepted. The 14 first-pass critique findings [0]–[13] stay fixed.

## 4. Serving floors after the re-plan

RP-14 makes the floors server-agnostic, and Story 3.6 AC 14 puts them in the SWS TOML at merge.
The `serve` response classes describe only the branch before the rebase onto #417 S18.1, or an
RP-16 waiver. Unchanged this round.

| Floor                                          | Proved by (Story 3.6)                   |
| ---------------------------------------------- | --------------------------------------- |
| missing file under `/static/` or `/remotes/`   | AC 2: 404 status, never `immutable`     |
| SWS 2.44 page-fallback shape (200 HTML)        | AC 2: must-fail fixture server          |
| no directory listing                           | AC 11, AC 12                            |
| document headers and CSP on every shell answer | AC 9, both boots                        |
| `immutable` only from exact lists, never error | AC 1, AC 9, AC 10                       |
| floors live on the merge head                  | AC 14: SWS TOML, or no merge            |
| zero version directories fail the start        | AC 15, at the call site (M-1, MISSED-4) |
| a named version starts in the real image       | AC 5, override boot (MISSED-5)          |
| retained version 200, unknown version 404      | Story 3.17 AC 4 (inverted per RP-12)    |

If no option #417 decides before S18.1 (RP-36) lands on SWS, PR #420 escalates rather than
relaxing FR-21 (Story 3.6, RP-14).

## 5. Traceability

### Requirements to stories and back

- **FR and NFR to story.** `prd-trace-check.sh` (scratch `r11rd/`) re-derived every story's
  FRs/NFRs line. FR-1 to FR-55 and NFR-1 to NFR-23 each name at least one of the 64 stories, with
  no `NONE` row. The PRD §7 tables match the epics: **78 rows, 0 mismatches.**
- **Story to requirement.** Every one of the 64 stories names at least one FR or NFR. Story 7.5
  carries "all NFRs" as the final gate.
- **This round's fixes trace:** RP-25 under FR-1 and FR-13 (2.10, 2.13); RP-23 under FR-1 (2.22,
  3.3); RP-26 under FR-1 and FR-51 (2.10, 8.1); RP-27 under FR-51 (8.2); RP-28 under FR-1 and
  FR-6 (2.4–2.13); the census under FR-51 and FR-53 (2.5–2.22, 8.1–8.3).
- **Issue to PRD.** PRD §8 maps AC1–AC9, the decisions and the re-plan decisions to FRs.
- **AD cited.** AD-1 to AD-18 are each cited by at least one story.

### Counts, waves and dependencies

These are round 11's waves, before RP-37; see the amendment note in §1.

| Epic | Stories | Waves                           |
| ---- | ------- | ------------------------------- |
| 1    | 2       | W1, W2                          |
| 2    | 23      | W1–W22                          |
| 8    | 5       | W23–W26                         |
| 3    | 18      | W27–W36                         |
| 4    | 3       | W33, W37, W38                   |
| 5    | 1       | W40 (5.1–5.4 are "Moved" stubs) |
| 6    | 7       | W41–W44                         |
| 7    | 5       | W39, W40, W42, W45, W46         |

- **64 stories and 46 waves.** 68 story headings minus the four stubs, checked against the wave
  list (epics :5668-5795): every story is placed exactly once and every wave holds a story. W1
  holds 3, W2 2, W24 2, and W3–W23 and W25–W26 one each. The bundle's own count (:6267-6268)
  agrees. No fix this round changed a wave, and none of R11-1 to R11-3 needs one.
- **Dependencies.** Every declared dependency sits in an earlier wave. The 18 RP-28 interim edges
  each point from an earlier story to a later one that rewrites them, which is the stated design,
  not a dependency on a later wave.
- **No verification by a later artifact.** This round's new criteria verify against their own
  story's output: 2.7 AC 5 and 2.10 AC 7–9 against fixtures and the moved files; 2.19 AC 4 against
  the regenerated catalog; 8.1 AC 6–7 against the dry-run tree; 8.2 AC 9 against a fixture
  tarball.

### Wave collisions

These are round 11's waves, before RP-37; see the amendment note in §1.

- `platform-import-specifiers.{mjs,test.ts}`: 2.4 (W3), 2.10 (W9, the widening), 2.21 (W20) and
  8.5 (W26), each alone in its wave.
- `eslint.config.mjs`: 2.3 (W1, beside 1.1 and 2.1, which do not edit it); 2.4 (W3, the
  `internal-regex` line); the R-2 re-points of W4–W19, one story per wave; 3.12 (W35, beside 3.13,
  3.14, 3.15 and 3.18, none of which edits it).
- `eslint-policy.test.ts`: 2.3 (W1), 2.4 (W3), 2.21 (W20) and 3.12 (W35).
  `eslint-gate-fixtures.mjs`: 2.3 and 3.12 only.
- The four alias configs: 2.1 (W1), every key-adding story in W3–W21, alone in its wave, and 8.5
  (W26).
- `scripts/user-module/bootstrap.sh` and the platform-module lists: 8.1 (W23) writes them; 8.3 (W25)
  edits the copy step after it.
- The other multi-editor files keep their one-editor-per-wave layout (epics :5800-5900).

### Acceptance criteria and Files

- **341** numbered criteria (an `awk` count over every story's criteria list): 333 in round 10,
  plus 2.7 AC 5, 2.10 AC 7–9, 2.19 AC 4, 8.1 AC 6–7 and 8.2 AC 9. Every story has at least three.
- Every criterion names a verification, except the "#417 wave-start check" items, which point to
  the Epic 2 procedure.
- Every story has a Files block; 5.1–5.4 are "Moved" stubs that share Story 5.5's block (:4290).
- Every new criterion names its home: 2.7 AC 5 the scrubber unit test; 2.10 AC 7 the route-path
  unit test; 2.10 AC 8–9 `platform-import-specifiers.test.ts` and `make lint-tsc`; 2.19 AC 4
  `make lint-i18n`; 8.1 AC 6 the recorded dry run; 8.1 AC 7 `platform-module-closure.test.ts`; 8.2
  AC 9 bats on a fixture tarball.

### Owner decisions

- **O1, O2 (notifications).** Unchanged. Epic 1 makes `src/modules/notifications` a crm module;
  neither keep-list carries a notifications path (Story 6.1 AC 5, Story 8.1 AC 2).
- **O3 (platform first).** crm never packs the staging folder (Story 2.1 AC 4, Story 8.5 AC 10),
  and platform-module releases it (8.2). R11-1 and R11-2 matter here: both surface in the companion
  pull request after the first-release (0.1.0) key set is frozen.
- **O4 (no AWS).** Unchanged. Kubernetes serving is the Story 7.1 hand-off.

## 6. Feasibility checks

New claims this round, each re-read in the installed source (`node_modules` resolves to the
shared `.nm416` install):

- **Augmentation through a type file.** dependency-cruiser 17.4.3
  `extract-typescript-deps.mjs:41-53` and `:98-106` record `export type … from` as
  `["type-only","export"]`. `@typescript-eslint/no-useless-empty-export` appears only in the
  plugin's `all` config, which `eslint.config.mjs` does not extend. The TB-1 selectors
  (`eslint.config.mjs:97`, `:102`) are rooted at `Program > …`. **True.** Whether TypeScript
  carries the augmentation through `export type {}` from every consumer is proven by Story 8.1
  AC 6's must-fail dry run.
- **SVGR on a packaged SVG.** `@rsbuild/plugin-svgr` 2.0.5 `dist/index.js:62-74` adds its rule
  with no `node_modules` exclude. **True.**
- **Scrubber order.** `src/services/observability/pii-text-scrubber.ts` applies two-factor, then
  patterns, then tokens, then the social-callback stage. **True**, as Story 2.7 states.
- **Theme consumers.** `theme.customFonts` is read only by
  `src/components/ui-form-input-field/theme.ts:44,55,111`; `outlinedPill` by `ui-button/theme`,
  `ui-button.stories` and module buttons. **True**, as RP-26 lists.
- **Moved-test closure.** A parse-only script (scratch `replan/census5/`) walked every moved test
  and helper. Its direct shell and module imports are R11-1, and its bare packages (scratch
  `r11rd/pkgs.mjs`) give R11-2. `unseen-failure-reporter.ts:1` itself is `import type`, so only
  the test needs `@apollo/client`.
- **Flat-config replacement for 3.12.** `eslint.config.mjs:1343-1400` read; the block order and
  pattern sets are as R11-3 states.

Round-10 claims that still hold, not re-read this round: the TypeScript compiler API forms,
eslint-plugin-import's `internal-regex` classification, rspack's `javascript/auto` default (A80
UNVERIFIED for rsbuild, proven by Story 8.5), the overlay inside crm's tsc, and the round-9
resolver facts.

## 7. Gates in effect

- **depcruise.** 52 → 51 (1.1) → 54 (2.21) → 53 (8.5) → 54 (3.12). Verdict: holds.
- **Coverage 100 %.** platform-module gates the platform at 100 (8.1 configs, 8.3 families). R11-1's
  correction keeps a platform counterpart for every test that stays in crm. Verdict: holds once
  R11-1 is fixed.
- **Mutation `break` 100.** Unchanged (8.1 mutation-scope copies, 8.3). Verdict: holds.
- **ESLint, sonarjs, class naming.** No platform selector or block is added. The 3.12 split must
  keep each block's glob (R11-3). Verdict: holds once R11-3 is fixed.
- **Platform import specifiers.** Inside rule from W3, widened in W9; outside and key rules from
  W20; nine forms, must-fail rows per form and vacuity guards. Verdict: fails closed.
- **platform-module closure.** New in Story 8.1 AC 7. It must also check bare packages (R11-2).
  Verdict: fails closed for local paths.
- **Published exports and packed imports.** Every packed key resolves, the SVG asset is copied,
  `tslib` and `"type"` have must-fail rows, one API report per code key. Verdict: fails closed.
- **i18n parity, lockfile, pins, licences, serving floors, seed gate, ADR drift, Lighthouse and
  byte budgets.** Unchanged. A83 (98 code share keys fit the budgets) is proven in Stories 3.4 and
  4.1 under unchanged budgets. Verdict: holds.

## 8. Gate safety

- **Ratchet-guarded files.** `jest.config.ts` is the only guarded file a story edits (2.1 and 8.5:
  the generated mapper, the reader import and `transformIgnorePatterns`; 8.5: the
  `collectCoverageFrom` inclusion `scripts/ci/release-pin/**`). **No story needs the
  `gate-relaxation` label.**
- **Flat-config per-block replacement.** Every story that edits `eslint.config.mjs`:

  | Story | Edit                                        | Can it drop a selector set?            |
  | ----- | ------------------------------------------- | -------------------------------------- |
  | 2.3   | `@mui/material` entry, every `src/**` block | no: spread per block, policy must-fail |
  | 2.4   | `import/internal-regex`, one block          | no: a setting in its only block        |
  | 2.5   | env block keeps old glob, adds `p/env/**`   | no: same block, both globs             |
  | 2.6   | locale-formatter block glob                 | no: same block, same selectors         |
  | 2.10  | jsx-a11y, testid, `uiToolkitSeams` paths    | no: same entries re-pointed            |
  | 2.21  | none (policy test row only)                 | no                                     |
  | 3.12  | M6 entry; three blocks split by module      | **yes as written (R11-3)**             |

- **Suppressions and allowlists.** No story adds an `eslint-disable`, depcruise ignore,
  `.trivyignore`, gitleaks allowlist entry, markdownlint ignore or Stryker annotation. The only
  allowlist growth is the RP-7 lockfile pair, plus the toolkit pair in platform-module's own copy.
- **ADR drift.** No story in PR #420 takes `[no-adr]` or `adr:not-required`.
- **The critique's gate risks:**

| Risk | Handled by                                                                          |
| ---- | ----------------------------------------------------------------------------------- |
| G1   | 8.1 tools, peers and configs, 8.3 families, 8.5 AC 3; closure gaps R11-1, R11-2     |
| G2   | 2.24 AC 7, 3.2 AC 5, 8.5 AC 11 and AC 15: non-vacuity plus platform-module rows     |
| G3   | Story 8.5 AC 3: cosign `--certificate-identity` and OIDC issuer                     |
| G4   | Story 8.5: `lockfile-sanctioned-tarballs.test.ts`; 8.3 copy admits the toolkit pair |
| G5   | Story 3.6: floors in SWS at merge (AC 14); escalate, never relax FR-21              |
| G6   | Story 7.1, Story 3.17: KPI-1 never met by widening `paths-ignore`                   |
| G7   | Story 7.1 AC 1: code-span make targets must exist                                   |
| G8   | Story 8.3 AC 3: raise `MUTATION_SHARD_TOTAL`, never the cap or `break`              |
| G9   | Story 1.1 (52 → 51) plus every later count edit (2.21, 8.5, 3.12)                   |
| G10  | Story 6.1 AC 5 (with the Story 1.2 paths) and Story 8.1 AC 2                        |

## 9. External dependencies and owner questions

- **Org admin.** Creates `platform-module` first. This blocks Story 8.4, so Story 8.5, Epic 3 and
  the merge of PR #420 wait behind it (RP-6). It then creates `user-module`, which blocks Story 6.6
  only.
- **platform-module 0.1.0 (O7).** Story 8.5 and Epic 6 install it by URL. Its lockfile, overlay tsc,
  ESLint and Storybook runs, the packed-import check and the per-key API reports first run in the
  companion pull request (Story 8.4). R11-1 and R11-2 must be settled before then.
- **crm's first release after merge.** Provides the gate-policy pack and the harness image.
- **crm#417 and PR #418.** Each shared-file story runs the wave-start check (RP-15, RP-30). Story
  3.6 waits on #417's S18.1 decision for FR-21 on SWS (RP-14, RP-36). PR #420 merges after #417
  S18.6 and its soak, with no waiver (RP-31).
- **Team lead.** Applies the Story 7.1 hand-off after merge, under #417.
- **Maintainer host.** Runs `git filter-repo` through the pinned installer (Stories 8.1, 6.1).
- **First CI runs and implementation.** A29, A47, A54, A65, A68, A70, A71, A73, A80, A83, A87–A94
  and the bun peer behaviour (Story 8.5 AC 4).

**Owner questions.** Non-blocking; each assumption stands until the owner answers (run summary,
"Owner questions"): RP-15 (renumber #418's ADR); RP-11 (values pull request owner, retention 5,
`user-module` previews); the ui-toolkit peer range `^0.8.0` (PRD §9); approval of ADR-007 and
ADR-008 (Story 7.4). RP-16 and RP-14 were answered on 2026-12-09 (RP-31, RP-36). Answered by the
owner on 2026-12-10: Q-A (names, O6: each extracted repository and package is `<name>-module`) and
RP-9 (O7: platform-module starts at 0.1.0 and stays on 0.x until the owner declares its API stable,
which reverses the 1.0.0 start; a breaking change then needs a minor bump, graduation needs a
`Release-As` trailer, and every minor is a coordinated shell-and-remote release while patches stay
host first). New from R11-2: keep `override-runtime-config.test.ts` in crm, or add
`@playwright/test` to platform-module. Answered by the owner on 2026-12-08: RP-18 —
crm-infrastructure#62 is rewritten in place for Kubernetes as a sub-issue of #417, and crm#430 is
closed as a duplicate (run summary, RP-18 as amended).

## 10. BMAD checklist

| Step                        | Result                                                             |
| --------------------------- | ------------------------------------------------------------------ |
| 1. Document discovery       | Pass: one each of brief, PRD, arch, epics; two ADRs; no duplicates |
| 2. PRD analysis             | Pass: 55 FRs and 23 NFRs, each with a source and a verification    |
| 3. Epic coverage validation | Pass: every FR and NFR has a story; PRD tables match (78 rows, 0)  |
| 4. UX alignment             | Pass: no new component, copy, token or visual (arch §15)           |
| 5. Epic quality review      | Fail: R11-1 (test closure), R11-2 (packages), R11-3 (3.12 split)   |
| 6. Final assessment         | **FAIL**: three blocking findings; no wave change needed           |

**Formatting.**

- `prettier --check` passes on the brief, PRD, architecture, epics, research, run summary, this
  file and both ADRs.
- `markdownlint --ignore-path /dev/null` reports zero findings for the brief, PRD, architecture,
  epics, this file and both ADRs. The research file (268) and the run summary (50) show MD013
  table rows only (R7-9).
- `bun scripts/docs/lint-docs.ts adr`, `links` and `references` pass.
