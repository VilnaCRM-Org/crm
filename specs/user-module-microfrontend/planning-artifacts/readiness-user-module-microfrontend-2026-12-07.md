---
status: complete
workflowType: implementation-readiness
project_name: crm
date: 2026-12-07
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
round: 6
inputDocuments:
  - specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/research-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/brief-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/prd-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/architecture-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/epics-user-module-microfrontend-2026-12-07.md
  - docs/adr/007-user-module-federated-remote.md
  - docs/adr/008-crm-platform-package.md
  - .claude/skills/module-federation-shared-provision/SKILL.md
---

# Implementation readiness: user module as a federated remote (round 6)

## 1. Verdict

**Verdict: PASS**

No blocking finding. The round-5 blocker R5-1 is resolved, and the fix was reproduced here
against serve-handler 6.1.7 in process: with the planned `serve.json` every directory URL under
`/remotes/user/` answers 404 with `404.html`, the document headers and the CSP of `/`.

All 50 FRs and 22 NFRs name a story, AD-1 to AD-16 are cited, the 41 waves share no file within
a wave, every declared dependency sits in an earlier wave, and no story edits a threshold, a
budget, a floor or an allowlist. Eight warnings are recorded. None meets a blocking criterion;
the first three should be folded into the stories before their waves start.

The check read files and ran `grep` and `node` one-liners (package files, a scripted parse of the
epics file, and serve-handler in process over a scratch tree). No Jest, tsc, build, Storybook,
Playwright, Lighthouse, Stryker or Docker run was made.

## 2. Findings

| Id   | Severity | Where                                                                                                                             | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Required correction                                                                                                                                                                                                                                                                                                                                                                     |
| ---- | -------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R6-1 | warning  | epics Story 3.6 AC 5 (:1997-2000), Files (:1934-1947); Story 3.17 AC 4 (:2515-2523); `scripts/ci/check-security-headers.{sh,mjs}` | AC 5 has "the probe lists `dist/remotes/user/`" and finds exactly one directory. The probe is HTTP only (`check-security-headers.mjs:64`), and the same story now disables listing, so no HTTP request can list the folder. The only route is the container's file system, from the runner `check-security-headers.sh`, which no artifact names. `security_headers.bats` stubs `docker` and `curl` (`:17, 33-34`), so "bats" for AC 2, AC 5 and AC 11 pins invocations unless it starts a real `serve`. `scripts/ci/security-headers-findings.mjs` holds the assertions and is not listed either.                                            | Story 3.6 Files: add `scripts/ci/check-security-headers.sh` (one `docker exec "$CONTAINER" ls /app/dist/remotes/user`, passed to the gate as the expected version list) and `scripts/ci/security-headers-findings.mjs`. State that the bats 404 and directory cases start the pinned `serve` binary on a fixture tree with the committed `serve.json`. No wave changes: 3.7 edits none. |
| R6-2 | warning  | epics Stories 6.1-6.7 (:2867-3118) against PRD FR-42 (:320-326), FR-44 (:329-331), issue task N2/N4                               | FR-42 maps to Story 6.2, whose files cover lint, metrics, duplication, i18n, depcruise and gate copies. Story 6.4 wires e2e, visual, a11y and contract lanes; 6.5 the release. No Epic 6 story names an overlay file for the unit and integration coverage workflow, the mutation workflow, the Lighthouse lane (issue N4), the byte-budget report (which needs the shell's `federation/initial-load-set.json` from the harness image), the supply-chain scans or CodeQL. `copy.list` may carry them, but its content is not stated. The companion is externally blocked and inert inside crm, so nothing in this pull request builds on it. | Story 6.1: state which crm workflows `copy.list` carries unchanged. Story 6.2 or 6.4: name the overlay workflow and `make/*.mk` file for each FR-42 gate not copied, and say where the remote's per-route budget check reads the shell load set. Add a bats row per gate.                                                                                                               |
| R6-3 | warning  | epics Story 3.13 AC 2 (:2352-2354) against architecture §8 (:709-713)                                                             | The architecture has a module `t()` resolve in the remote set or the platform catalog. AC 2's fixtures cover a shell `t()` that resolves only in the remote set, not the mirror: a module `t()` that resolves only in the shell set. At run time that call works (one `i18next`), so only the gate can catch it; without the fixture the per-set scan could be built as a union and pass.                                                                                                                                                                                                                                                    | Story 3.13 AC 2: add the must-fail fixture "a `t()` under `src/modules/user/**` whose key exists only in the shell set".                                                                                                                                                                                                                                                                |
| R6-4 | warning  | epics Story 3.6 assumptions (:1962-1978); PRD NFR-13 (:432-449); `serve-handler/src/index.js:121-143, 467-524, 585-592, 760-765`  | Three response classes are not in the plan's account: the `cleanUrls` 301 (no header at all, `Location` only), the 400 HTML error template (`**` headers, no CSP) and the 304. All three exist today under `-s` and federation changes none; the node run shows the same answers with and without the new keys. A52 names the JSON branch for 404 only; it also serves 400.                                                                                                                                                                                                                                                                  | One sentence in the Story 3.6 assumption and the Story 7.1 handoff: these three classes predate the change and are unchanged; the JSON branch covers 400 as well as 404. No server change.                                                                                                                                                                                              |
| R6-5 | warning  | epics Story 4.1 dependency (:2547) against the wave table (:3295)                                                                 | Story 4.1 declares "dependent on 3.6, 3.7", yet its Makefile, `makefile_targets.bats` and coverage-row edits follow Story 3.8 and its build-script edit follows 3.5. The wave table orders it correctly (W27 after W26); only the dependency line is short.                                                                                                                                                                                                                                                                                                                                                                                  | Dependency line: "dependent on 3.4, 3.5, 3.6, 3.7, 3.8".                                                                                                                                                                                                                                                                                                                                |
| R6-6 | warning  | epics Story 3.11 Files (:2233-2251) against Story 3.4 (:1611-1628)                                                                | Story 3.11 adds preload links and a boot warm-up of the remote. Both change what `initial-load-set.spec.ts` records when it aborts `/remotes/**`: one more failed request, and possibly a federation-runtime console line. The Story 3.4 rule ("every line names an aborted file") should absorb it, but Story 3.11 does not list the spec.                                                                                                                                                                                                                                                                                                  | Story 3.11 Files: "`initial-load-set.spec.ts` re-pinned if the warm-up adds a console line; the rule does not change". 3.11 is alone in wave 28.                                                                                                                                                                                                                                        |
| R6-7 | warning  | epics A47, A54 (:3419, :3426)                                                                                                     | Carried from R5-6: the "nothing spare" case and the console patterns are provable on the first CI run only. An over-full set makes the budget stricter, so the risk is a red first run.                                                                                                                                                                                                                                                                                                                                                                                                                                                      | None before implementation.                                                                                                                                                                                                                                                                                                                                                             |
| R6-8 | warning  | PRD :447; architecture :653, :678; epics :1908, :1973                                                                             | Line citations drift by one or two lines from serve-handler 6.1.7 as installed: the JSON branch is `:477-488`, the listing branch `:644-673`, the `Accept` read `:556-558`. The claims themselves are true.                                                                                                                                                                                                                                                                                                                                                                                                                                  | Optional: correct the three ranges.                                                                                                                                                                                                                                                                                                                                                     |

## 3. Round-5 resolutions

| Id    | Round-5 finding                                 | State          | Evidence read                                                                                                                                                                                                                                                                                                                                                                             |
| ----- | ----------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R5-1  | directory URLs answered with a header-less list | resolved       | Story 3.6 Files and AC 11-12; PRD FR-21, NFR-13; architecture §7 (:649-659); ADR-007 part 5 (:166-174). Node run of serve-handler 6.1.7: key unset gives 200 listing with no header on six directory URLs; `false` gives 404, `404.html`, CSP, XFO, nosniff, HSTS, CORP, `no-cache` on all six. ajv with `@zeit/schemas` accepts the planned file. The runtime renderer copies every key. |
| R5-2  | provided `version` wording                      | resolved       | architecture :91-93; ADR-008 :57; Story 3.1 AC 1 asserts the explicit `version`. `ProvideSharedPlugin.js` registers `version \|\| false` for a path request.                                                                                                                                                                                                                              |
| R5-3  | unnamed `use`/`load` signature                  | resolved       | architecture :150-152, :158-171, :194-196 all use named sources; :148 is the `RegistrarSource` interface.                                                                                                                                                                                                                                                                                 |
| R5-4  | entry "calls `load('shell')`"                   | resolved       | Story 2.9 Files: "The entry only registers the source with `use` and loads no chunk at boot".                                                                                                                                                                                                                                                                                             |
| R5-5  | built-only specs in the dev lane                | resolved       | Story 3.4 `DEV_DESKTOP_LANE_IGNORE`, AC 16; `playwright.config.ts:48, 92` and `mobile-playwright-lane.test.ts:40-47` read; the five production projects keep `DESKTOP_LANE_IGNORE`.                                                                                                                                                                                                       |
| R5-6  | "nothing spare" unproven                        | accepted (A54) | Carried as R6-7.                                                                                                                                                                                                                                                                                                                                                                          |
| R5-7  | import order implied                            | resolved       | Story 2.9 Files and AC 3 (recording source, mocked `tsyringe`, must-fail copy); `src/config/dependency-injection-config.ts:1` imports `reflect-metadata` first.                                                                                                                                                                                                                           |
| R5-8  | JSON 404 without headers                        | accepted (A52) | Reproduced: `Accept: application/json` gives a bare JSON 404. Recorded in NFR-13, Story 3.6 and Story 7.1. See R6-4 for the 400 case.                                                                                                                                                                                                                                                     |
| R5-9  | Story 7.4 AC 2 verified by 7.5                  | resolved       | Story 7.4 AC 2: "`make lint-adr` and a read of both Status lines".                                                                                                                                                                                                                                                                                                                        |
| R5-10 | two unused aggregator exemptions                | accepted (A55) | `scripts/templates/feature/stores/index.ts.hbs:7` still imports the aggregator, so the `stores/index.ts` entry serves the scaffold; nothing new is admitted.                                                                                                                                                                                                                              |

## 4. Response classes after federation

Reproduced with serve-handler 6.1.7 in process: `serve.json` at `cb7b54f2a` plus the planned
`/404.html` document rule, `/404.html` `no-cache`, `/remotes/**` immutable, the `!/remotes/**`
rewrite and `directoryListing: false`, over a scratch tree shaped like the planned `dist/`.

| Class                         | Example request                                         | Answer             | Headers observed                            | Plan's claim                            | Result                 |
| ----------------------------- | ------------------------------------------------------- | ------------------ | ------------------------------------------- | --------------------------------------- | ---------------------- |
| Document                      | `/`                                                     | 200 shell          | response set, document set, CSP, `no-cache` | unchanged                               | holds                  |
| Shell fallback                | `/settings`, `/static/`, `/federation/`, `/remotes/`    | 200 shell          | same as the document                        | rewritten to the shell                  | holds                  |
| Shell fallback, missing asset | `/static/js/missing.js`                                 | 200 shell          | same as the document                        | as under `-s` today                     | holds                  |
| `404.html`, missing file      | `/remotes/user/<v>/missing.js`, `/remotes/user/9.9.9/…` | 404 shell copy     | response set, document set, CSP, `no-cache` | Story 3.6 AC 9                          | holds                  |
| `404.html`, directory         | `/remotes/user`, `/remotes/user/<v>/`, `…/static/js`    | 404 shell copy     | response set, document set, CSP, `no-cache` | Story 3.6 AC 11                         | holds                  |
| JSON error                    | any 404 or 400 with `Accept: application/json`          | bare JSON          | `Content-Type` only                         | accepted warning A52 (404 named)        | accepted; R6-4 for 400 |
| Static asset                  | `/static/js/a.js`                                       | 200                | response set, immutable                     | unchanged                               | holds                  |
| Remote asset                  | `/remotes/user/<v>/remoteEntry.js`, `mf-manifest.json`  | 200                | response set, immutable                     | Story 3.6 AC 1                          | holds                  |
| `federation/*.json`           | `/federation/initial-load-set.json`                     | 200                | response set, no `Cache-Control`            | "the `**` response headers" (Story 3.4) | holds                  |
| Redirect                      | `/index.html`, `/remotes/user/<v>/x.html`               | 301                | `Location` only                             | not stated; exists today                | unchanged; R6-4        |
| Bad request                   | undecodable or escaping path                            | 400 error template | response set, no CSP                        | not stated; exists today                | unchanged; R6-4        |

No class that federation creates or changes is left without the baseline or a recorded warning.

## 5. Traceability

- **Issue to PRD.** PRD §7 (:455-466) maps AC1-AC9 and every task (T1-T2, C1-C11, N1-N7, I1) to
  FRs and NFRs; the issue body was re-read against it. The accepted deviations in the run
  summary are not re-raised.
- **FR and NFR to story.** A script expanded every story's **FRs/NFRs** line: FR-1 to FR-50 and
  NFR-1 to NFR-22 each name at least one of the 60 stories. FR-42 is covered in part (R6-2).
- **AD cited.** AD-1 to AD-16 each appear in the story text.
- **Story ACs.** Every story has at least three Given/When/Then criteria and every criterion
  names a verification. One names a means that cannot observe the fact as written (R6-1).

### Consistency

- `directoryListing: false`, `document.sources`, the two DI entries, the named sources, the
  explicit `version`, the dev-lane ignore and the load-set file name read the same in the PRD,
  the architecture, the epics and both ADRs. No sentence still has "one new document response".
- Both ADRs read `Status: Proposed` and `Deciders: @kravalg` (M5), and `docs/adr/README.md`
  lists both.
- Remaining differences are R6-5 (a dependency line) and R6-8 (line numbers).

### Waves

- 60 stories, 41 waves, none unplaced. A script intersected the path tokens of each story's
  **Files** block for every multi-story wave. Hits: two different READMEs (W1), a read of the
  platform manifest (W21), a read of `u/index.ts` (W29). None is a shared edit.
- Iteration-5 additions: `playwright.config.ts` and `mobile-playwright-lane.test.ts` are edited
  by Story 3.4 only (W23, alone). The header files are Story 3.6's only (W25); Story 3.7 edits
  `rsbuild.config.ts`, compose, `.env.example` and the Makefile, and `rsbuild.config.ts` reads
  the policy through helpers, so `document.sources` needs no edit there.
- `eslint.config.mjs` names no notifications path, so Stories 1.1 and 2.3 do not meet in W1.
- Dependencies: each declared dependency is in an earlier wave. Story 3.9 names 3.10 as its
  series-D partner and Story 7.4 names 7.5 as the story that waits on it.
- Forward verification: none. References to later stories add proof on top of an in-story
  check (2.7, 2.10, 2.12, 3.1, 3.5, 3.11, 4.3).

## 6. Feasibility checks

| Claim                                                                             | What was read or run                                                                | Result                                    |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------- |
| `directoryListing: false` turns every `/remotes/user/` directory into the 404 doc | serve-handler 6.1.7 in process, 33 paths, key unset and `false`                     | True                                      |
| The key and the negated rewrite pass `serve`'s config validation                  | ajv 8 with `@zeit/schemas/deployment/config-static.js`                              | True                                      |
| The key changes no other response                                                 | same run, both configurations compared                                              | True                                      |
| `/remotes` and `/remotes/` still answer the shell                                 | same run                                                                            | True                                      |
| The runtime renderer carries `rewrites` and `directoryListing`                    | `scripts/render-security-headers.js:26-33` (parse, extend, re-serialise)            | True                                      |
| `Dockerfile` `CMD` is the only `serve -s`                                         | grep of workflows, compose, Makefile, scripts, Dockerfiles                          | True                                      |
| The image runs the serve-handler that was checked                                 | `Dockerfile:131` `serve@14.2.8`; installed 14.2.8 depends on serve-handler 6.1.7    | True                                      |
| The probe can list `dist/remotes/user/`                                           | `check-security-headers.mjs:39-87`, `.sh`, `security_headers.bats:17-34`            | Not as written: HTTP only (R6-1)          |
| Bare package keys have a host importer (shared-key skill)                         | `dependency-injection-config.ts:1-3`; `@mui/material/Portal`; `react-router` DOM    | True                                      |
| Platform keys are force-included by a path request                                | `ProvideSharedPlugin.js` provide sorting and `finishMake` `addInclude`              | True in the JS reference; A29 stands      |
| No plan sentence has a bare key provided "whether or not imported"                | architecture §4 (:183-185), §7 (:455-495)                                           | True: the phrase is on path requests only |
| MF runtime needs no `'unsafe-eval'` on this path                                  | `sdk/dist/utils.js:82-83`, `runtime-core/dist/utils/load.js:41, 57`                 | True: only `getPublicPath`, ESM, SystemJS |
| MF option names exist in 2.9.4                                                    | grep of `sdk`, `enhanced`, `rspack`, `rsbuild-plugin` type files                    | True                                      |
| `@module-federation/runtime` adds only MIT packages to production                 | its manifest and those of `sdk`, `error-codes`, `runtime-core`                      | True                                      |
| `src/index.tsx` base counts for `entry-wiring.test.ts`                            | `src/index.tsx` at `cb7b54f2a`                                                      | True                                      |
| `chromium-dev` shares `DESKTOP_LANE_IGNORE` with the CI projects today            | `playwright.config.ts:48, 92, 113, 122, 128`                                        | True, so the new constant is needed       |
| The scaffold still uses the `stores/index.ts` exemption (A55)                     | `scripts/templates/feature/stores/index.ts.hbs:7`; `.dependency-cruiser.js:428-441` | True                                      |
| No story edits a ratchet-guarded value                                            | manifest, `extractors.mjs:22-140`, grep of the epics for each guarded file          | True                                      |

## 7. Gates in effect

| Gate                          | Effect of the plan                                                                                           | Verdict               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------- |
| `security headers` probe      | Gains `remoteEntry.js`, a missing file and two directory URLs, both boots, with must-fail fixture servers    | stronger              |
| CSP and `loadPolicy()` floors | No directive or source changes; two floors added (`document.sources`, `directoryListing`)                    | stronger              |
| Jest console gate             | Unchanged                                                                                                    | holds                 |
| e2e console guard             | Unchanged; one spec asserts its own listeners in full (A46)                                                  | holds, as ruled       |
| Coverage 100 %                | No exclusion added; boot logic leaves the excluded entry for covered classes; `entry-wiring.test.ts` pins it | stronger              |
| Mutation scope, `break` 100   | `src/platform/**`, `src/lib/federation/**` and the module stay under `src`; no excluded pattern gains a file | holds                 |
| depcruise reachability        | Both bridge rules keep their shape, retargeted at the bridge file with fixtures both ways; list length kept  | holds                 |
| Seed gate                     | Scans shell and remote in all three steps; fails on an empty remote scan; `404.html` byte copy kept          | stronger              |
| Route coverage                | Reads both path sets, fails on a key in both, expiry scan follows `USER_ROUTE_PATHS`; 23 keys kept           | holds                 |
| i18n parity                   | Checks 1-4 per set, duplicates across sets; one fixture direction missing (R6-3)                             | holds; fixture to add |
| Bundle-size report            | Entry budgets on the initial load set, per user route raw and gzip; fails closed; no value edited            | stronger              |
| Initial load set              | Derived from stats, fails closed, proved on the built shell in three engines                                 | new, with must-fail   |
| Lighthouse URLs and floors    | `lighthouse/constants.js` and both `lighthouserc` files untouched; 11 URLs; FR-48 decides                    | holds                 |
| Dev Playwright lane           | `chromium-dev` drops `tests/e2e/federation/**`; local only, never in CI; CI projects pinned unchanged        | holds                 |
| Path-filtered workflows       | `bundle-size.yml` lists every build input, kept by a tooling test                                            | stronger              |

No gate is weaker in effect.

## 8. Gate safety

- `config/gate-thresholds.manifest.json` guards both `lighthouserc` files (with
  `lighthouse/constants.js` and the budget file as inputs), `stryker.config.mjs`,
  `jest.config.ts`, `config/metrics-policy.json`, `.jscpd.json`,
  `config/performance-budget.json`, `tsconfig.json`, the two k6 files and itself.
- The plan edits `jest.config.ts` for `moduleNameMapper` only (Story 2.1). The `jest-coverage`
  extractor reads the thresholds, the inclusion and exclusion sets, `coveragePathIgnorePatterns`
  and path overrides; none changes, and M6 keeps the generated contract in place.
- No other guarded file and no `dependsOn` input is edited. `playwright.config.ts`,
  `config/security-headers.json` and `config/module-shape.json` are not ratchet-guarded; the
  first gains a dev-only ignore, the second gains floors, the third is recorded in ADR-008.
- **No story needs the `gate-relaxation` label.**
- The ADR drift gate fires on `.dependency-cruiser.js`, `rsbuild.config.ts`, `src/config/**`,
  the route registry and the `dependencies` map, and is met by ADR-007 and ADR-008 in the pull
  request. **No story needs `adr:not-required` or `[no-adr]`.**

## 9. External dependencies

- **Org admin:** creates `crm-user`, installs the release App, adds secrets and branch
  protection. Blocks Story 6.6 only.
- **Team lead:** applies the Story 7.1 handoff after merge (D14), including the two serving
  facts of R5-1 and R5-8.
- **Owner @kravalg:** confirms the Q-A names and approves ADR-007 and ADR-008. Stories 7.4 and
  7.5 wait on it.
- **Maintainer host:** `git filter-repo` through the pinned, checksum-verified installer.
- **crm's first release after merge:** supplies the platform tarball, the gate pack and the
  harness image for Epic 6 (C5, W1).
- **CI runners:** every heavy lane runs in CI only. A29, A47 and A54 are settled by the first
  CI build and e2e run of Story 3.4.

## 10. BMAD checklist

| Step                        | Result                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| 1. Document discovery       | Pass: one PRD, one architecture, one epics file, two ADRs, no duplicates                      |
| 2. PRD analysis             | Pass: 50 FRs and 22 NFRs, each with a source and a verification                               |
| 3. Epic coverage validation | Pass: every FR and NFR has a story; FR-42 is covered in part (R6-2)                           |
| 4. UX alignment             | Pass: no new component, copy, token or visual (architecture §15); no UX document is required  |
| 5. Epic quality review      | Pass with warnings R6-1 to R6-8; waves, dependencies and verifications hold                   |
| 6. Final assessment         | **PASS**: ready for implementation; fold R6-1, R6-2 and R6-3 into the stories before they run |
