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
revised: 2026-12-10
iteration: 4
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
(D1–D14, Q-A to Q-G, M1–M6, and the owner review of 2026-12-08: O1–O4, RP-1–RP-29 and the owner
rulings of 2026-12-09, RP-30–RP-36 (the #417 alignment), O5 and RP-37 (the platform reshape),
and of 2026-12-10, O6 (the `<name>-module` naming) and O7 (the 0.1.0 version line, which reverses
RP-9), which override everything else; RP-20–RP-28 are the readiness rulings of rounds 8 to 10, and
RP-29 folds round 11 into the stories), the [PRD][prd]
(FR-1–FR-55, NFR-1–NFR-23, KPI-1–KPI-12), the [architecture][arch] (AD-1–AD-18, §3–§19), the
[brief][brief] and the [research][research] (R1–R11, B1–B12, file inventories). Requirement ids are
the PRD's, `§n` is a section of the architecture. Decisions this stage took on the owner's behalf
are marked `> Assumption:` and indexed at the end.

**Owner review, 2026-12-08 (re-plan).** Run summary, "Owner review", binds this document:

- **O1, O2:** notifications never go into the user module, the remote or `user-module`. They become
  their own crm module, `src/modules/notifications`, and stay in crm (Epic 1, RP-1–RP-5).
- **O3:** ADR-008 option 4. The platform moves to its own repository,
  `VilnaCRM-Org/platform-module`, before the user module does. `src/platform/` is a staging folder
  crm never packs or releases (Epic 2, Epic 8, RP-6–RP-10).
- **O4:** no Module Federation work on the AWS stack. crm's static-web-server pods on Kubernetes
  serve the remote (crm#417, E18; Story 3.6, Story 7.1, RP-11–RP-18).
- **O5 (2026-12-09):** "the platform follows the module shape; package and repository stay".
  Story 2.23 reshapes `src/platform/` to `config/module-shape.json` in its own wave, W22, and the
  rest of the plan moves one wave later (RP-37). O6 supersedes O5's names only.
- **O6 (2026-12-10):** VilnaCRM uses Module Federation, and each extracted repository and package
  is named `<name>-module`: `VilnaCRM-Org/platform-module` with `@vilnacrm/platform-module`, and
  `VilnaCRM-Org/user-module` with `@vilnacrm/user-module`. The earlier names `crm-platform` and
  `crm-user` are superseded; the Module Federation container identifiers (`crm_shell`, `user`)
  are not renamed.
- **O7 (2026-12-10):** platform-module's first release is 0.1.0 (tag `v0.1.0`, tarball
  `vilnacrm-platform-module-0.1.0.tgz`), not 1.0.0, and it stays on 0.x until the owner declares
  its public API stable; user-module also starts at 0.1.0 under the same rules. This reverses
  RP-9. While the base major is 0, a breaking change needs at least a minor bump, a compatible
  change at least a patch bump and a fix a patch bump; a bump to 1.0.0 or above needs a
  `Release-As: <head version>` trailer on a commit in the checked range; from 1.0.0 breaking is a
  major, compatible a minor, a fix a patch. `requiredVersion` stays `^<installed version>`, and
  `^0.1.0` admits only `0.1.x`, so every minor (breaking) release is a coordinated release in
  which the shell and every remote move together; patches stay host first.

Superseded and amended (run summary, "Superseded and amended decisions"): D7 by RP-11, D14 by
RP-18; D8 amended by RP-1 and RP-2; D11 also covers platform-module; D4 holds, but the pipeline runs
in platform-module; M1's path text changes per RP-8; W1 shrinks to the harness image and the
gate-policy pack. The new PRD and architecture ids (FR-51–FR-55, NFR-23, AD-17, AD-18) are the
allocation of this re-plan; the PRD and architecture rewrites that define them run in parallel and
are UNVERIFIED here.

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
- `docs/adr/008-platform-module-package.md` is already drafted (Proposed) by a parallel agent, and
  `docs/adr/README.md` already lists it.
- No file under `src/modules/user/features/notifications` imports `@mui/material` bare; the 37 bare
  imports are 21 under `src/components/` and 16 under `features/auth/`.

No Jest, tsc, build, Storybook, Playwright, Lighthouse, Stryker or Docker run was made.

**Short paths** used throughout:

- `u/` is `src/modules/user/`; `auth/` is `src/modules/user/features/auth/`; `settings/` is
  `src/modules/user/features/settings/`;
- `n/` is `src/modules/notifications/`; `p/` is `src/platform/`, the staging folder that Story
  8.5 deletes. Stories 2.1–2.22 name `p/` paths in today's flat layout; Story 2.23 moves them to
  the module shape, and the translation table in architecture §4 maps each old path to its new
  one (RP-37). Text written for later stories gives the new path;
- `cp/` is the root of the `VilnaCRM-Org/platform-module` repository; `nm/` is
  `node_modules/@vilnacrm/platform-module/`, the installed package in crm;
- `@platform/<entry>` abbreviates the import specifier `@vilnacrm/platform-module/<entry>` in prose
  only; code always spells the full specifier.

## Overview

Eight epics and 65 stories in 47 waves (RP-19, RP-37), in the order of the five RP-6 phases. Epic 8
is numbered last but runs between Epic 2 and Epic 3:

1. **Epic 1** extracts notifications into their own crm module, `src/modules/notifications`
   (O1, O2, RP-1–RP-5). They never enter the user module, the remote, `user-module`'s tree or its
   filtered history.
2. **Epic 2** (phase A) carves the platform out inside this repository into the staging folder
   `src/platform/`, behind the `@vilnacrm/platform-module/<entry>` alias. crm never packs or
   releases it. Story 2.22 brings forward the platform halves Epic 3 needs, Story 2.23 reshapes the
   staging folder to the module shape (O5, RP-37), and Story 2.24 brings forward the gate-policy
   pack (RP-6).
3. **Epic 8** (phases B and C) creates `VilnaCRM-Org/platform-module` from history, releases 0.1.0
   (O7), and switches crm to the installed package, deleting `src/platform/` (O3, RP-6–RP-10).
4. **Epic 3** (phase D) federates the module against the installed platform: the shared map,
   runtime config, the host and remote builds, server-agnostic serving floors, discovery at
   navigation, remote-down handling, the i18n split, the seed scan, the composed and contract
   lanes, and the shared-version check at container start (Story 3.18, RP-13).
5. **Epic 4** measures the federated build (FR-48) and applies the fallback C decision rule (D10).
6. **Epic 5** keeps one story: the test-harness image (Story 5.5). Stories 5.1–5.4 moved to
   Epic 8 and Story 2.24 (RP-6).
7. **Epic 6** (phase E) bootstraps `user-module` as a companion pull request, or as a ready-to-run
   script plus overlay when the org admin has not created the repository (PRD §4). `user-module`
   installs the platform from the platform-module release URL.
8. **Epic 7** writes the Kubernetes requirements doc for crm-infrastructure#62, rewritten for
   Kubernetes as a sub-issue of crm#417 (RP-18), reconciles ADR-008 with option 4, brings the docs
   in line, moves ADR-007 and ADR-008 to Approved (M5) and closes planning with the FR/NFR gate.

`src/modules/user` is **not** deleted in this pull request (D13). The deletion pull request follows
the Kubernetes serving issue and the first admitted `user-module` release (RP-16). No AWS, S3
or CloudFront change is made, and no crm-infrastructure change is made in this pull request; the
Kubernetes serving work is handed off through crm-infrastructure#62 (O4, RP-11, RP-18). PR #420, for
issue #419, cannot merge before the first platform-module release (RP-6), and merges after the #417
S18.6 origin switch, the end of its 14-day soak and the Terraform destroy (E11, which T18.6.4
follows), with no waiver (RP-16, RP-31).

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
- FR-33 Notifications become their own crm module `src/modules/notifications`, never part of the
  user module, the remote or `user-module` (O1, O2).
- FR-34 Every gate naming the user module is rewritten. FR-35 Coverage and mutation reach the new
  code. FR-36 Gate copies stay equal. FR-37 Remote-failure Playwright spec. FR-38 Composed browser
  lane. FR-39 The shell publishes its test-harness image. FR-40 Contract tests both ways.
- FR-41 Bootstrap from history. FR-42 Same gates, same thresholds. FR-43 User-service contracts
  move. FR-44 Standalone harness. FR-45 Versioned release.
- FR-46 ADR-007 revised and Approved, further ADRs Approved. FR-47 Docs follow the code. FR-48 The
  measurement is recorded. FR-49 Planning closes. FR-50 A Kubernetes requirements doc for
  crm-infrastructure#62, a sub-issue of crm#417, for the team lead (O4, RP-18).
- FR-51 The platform lives in `platform-module`; crm installs it by release URL; no crm release
  carries a platform tarball (O3, RP-6, RP-7). FR-52 The pin is verified, and a weekly job reports
  drift (RP-7). FR-53 platform-module runs the same gates at the same thresholds (RP-10). FR-54 The
  remote's shared `requiredVersion` is checked at container or pod start (RP-13). FR-55 crm's
  static-web-server pods serve the remote on Kubernetes (RP-11, RP-12).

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
  unchanged; NFR-22 toolchain unchanged (platform-module builds with tsc per-file ESM output and
  api-extractor, never esbuild, and neither becomes a new crm devDependency; RP-7, A69).
- NFR-23 No notifications path in the `user-module` or `platform-module` history (RP-5).

### Additional Requirements

From the run summary and architecture, binding on every story:

- D1–D14 as amended, M1–M6 (M6: `src/api/{generated,contracts}` stay in place, admitted for the
  module by the FR-6 rule and banned for shell files by the FR-7 rule), O1–O7 and RP-1–RP-37;
  AD-1–AD-18 and the §19 PRD changes. D7 and D14 are superseded (RP-11, RP-18).
- **Kubernetes serving (O4):** architecture §13 is retitled "Kubernetes serving (O4,
  RP-11..RP-18)"; AD-17 is the platform repository and its distribution, AD-18 the Kubernetes
  serving. No story edits S3, CloudFront, `routing.js`, `deploy_content.py` or a buildspec.
- **Order with crm#417 (RP-15, RP-30):** each story that moves runtime config, env, the sandbox
  demo session, the entrypoint, the Dockerfile serve stage, the seed gate or the lockfile and
  toolkit verifiers carries the "#417 wave-start check" AC, and every rebase onto, or merge of,
  `main` applies RP-30's re-home rule. From W27 (Story 8.5) a #417 change to runtime config, env or
  flags is a platform-module release plus a pin bump. Before Story 2.23 the re-home target is
  today's `src/platform/runtime-config/**` and `src/platform/env/**`; from Story 2.23 it is
  `src/platform/config/runtime-config/**` and `src/platform/config/env/**` (RP-37).
- **Fallback C (ADR-007 option C):** the shell imports the user module's route registry and DI
  registrar at build time instead of through federation, from source in this PR and from the
  `user-module` package after the split (architecture §9).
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

- FR-1: 2.1, 2.5, 2.6, 2.7, 2.8, 2.10, 2.22, 2.23, 8.2, 8.4, 8.5
- FR-2: 2.9, 2.22, 3.9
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
- FR-16: 2.22, 3.3, 3.4, 3.6, 3.15, 3.18
- FR-17: 3.3
- FR-18: 3.5
- FR-19: 3.5, 3.10
- FR-20: 3.6, 3.2 and 3.17 (version), 6.5 (artifact image)
- FR-21: 3.6
- FR-22: 3.10
- FR-23: 3.10
- FR-24: 2.13
- FR-25: 3.10
- FR-26: 2.22, 3.3, 3.10
- FR-27: 2.22, 3.2
- FR-28: 3.2, 3.11
- FR-29: 3.2, 3.6 (zero versions fail), 3.7 (dev pin), 3.17

- FR-30: 3.11
- FR-31: 2.22, 3.13
- FR-32: 3.13
- FR-33: 1.1, 1.2
- FR-34: every story (standing rule R-2), audited by 3.16
- FR-35: 3.16
- FR-36: 2.24, 8.3, 6.2, 6.7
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
- FR-51: 8.1, 8.2, 8.3, 8.4, 8.5, 7.2
- FR-52: 8.5, 7.2
- FR-53: 2.23, 2.24, 8.1, 8.2, 8.3, 8.4
- FR-54: 3.18
- FR-55: 7.1, 3.6 (floors), 3.17 (per-build version), 6.5 (artifact image)

### NFR Coverage Map

- NFR-1: every story; audited by 3.16
- NFR-2: every story; audited by 3.16 (shard count raised there if needed)
- NFR-3: every story; 1.2, 2.11 shrink duplicated seams
- NFR-4: every story; 2.3, 2.21 add the import bans
- NFR-5: 1.1 (rule retired, must-fail probe), 2.21, 2.23, 3.12 (new rules with fixtures); 2.9
  (the two DI-bridge rules retargeted, each with a must-fail and a silent fixture); every move
  re-points rules (R-2)
- NFR-6: every story
- NFR-7: 2.10, 2.11, 2.17, 2.18, 2.19, 3.10
- NFR-8: every story; audited by 3.16
- NFR-9: 3.11 (remote and shared-chunk hints), 4.2, 4.3
- NFR-10: 2.3, 2.23, 3.4 (both entry budgets on the initial load set, proved on the built
  shell), 3.5, 3.13, 4.1 (raw and gzip per user route)
- NFR-11: 2.9, 2.14, 2.15, 3.10, 3.11
- NFR-12: 2.10, 2.17, 2.18, 3.10, 3.14, 6.4
- NFR-13: 3.4, 3.6 (server-agnostic floors on whichever server is live, RP-14; under `serve`
  the `404.html` fallback carries the document headers and the CSP)
- NFR-14: 2.14, 3.8, 6.5
- NFR-15: 3.3, 8.2, 8.5, 6.5
- NFR-16: 2.15, 3.10, 3.14
- NFR-17: 3.1, 2.21, 3.4, 3.5, 3.6, 3.15
- NFR-18: 2.7, 3.3, 6.5
- NFR-19: every story; audited by 3.16
- NFR-20: 7.2, 7.3, 7.4
- NFR-21: 3.4
- NFR-22: 2.1, 3.3, 8.2 (tsc and api-extractor run in platform-module; no esbuild, A69)
- NFR-23: 6.1, 8.1, 8.4

**Unplaced requirements: none.** Some requirements are only partly closable inside this pull
request:

- FR-41–FR-45 depend on the org admin creating `user-module` and on the first platform-module
  release (see "Contradictions and infeasibilities", C5, C20).
- FR-51 and FR-53 depend on the org admin creating `platform-module` (Story 8.4, externally
  blocked).
- FR-48's production half and FR-55's chart and values work belong to the team lead through the
  crm-infrastructure#62 hand-off issue, a sub-issue of crm#417 (FR-50, RP-18).

All are mapped; their verification is staged, not missing.

## Epic List

| Epic | Title (short)                | Stories | FRs                                            |
| ---- | ---------------------------- | ------- | ---------------------------------------------- |
| 1    | Notifications module         | 2       | FR-4, 33                                       |
| 2    | Platform staged in crm       | 24      | FR-1–13, 15, 16, 24, 26–28, 31, 36, 53         |
| 8    | `platform-module` repository | 5       | FR-1, 36, 46, 51–53                            |
| 3    | User module federated        | 18      | FR-2, 7, 13–23, 25–32, 34–35, 37–38, 40, 54–55 |
| 4    | Measure and decide           | 3       | FR-48                                          |
| 5    | Harness image (5.5 only)     | 1       | FR-39, 40                                      |
| 6    | `user-module` from history   | 7       | FR-36, 39–45, 55                               |
| 7    | Kubernetes, ADRs, gate       | 5       | FR-46–52, 55                                   |

Epic 8 runs between Epics 2 and 3 (RP-6). Totals: 65 stories in 47 waves (RP-19, RP-37). The four
"Moved" stubs 5.1–5.4 are not stories. The FRs column is the union of the "FRs/NFRs" lines of the
epic's stories (revised 2026-12-08, critique finding 13), so it can name a requirement another
epic delivers: Epic 2 gains FR-16, FR-26–FR-28 and FR-31 from Story 2.22 and FR-53 from Stories
2.23 and 2.24; Epic 7 gains FR-51 and FR-52 from Story 7.2.

## Standing rules for every story

These apply to every story below and are not repeated in each "Gates" line.

- **R-1 Moves.** A move is a `git mv`. Tests move to mirror the source: `tests/unit/platform/…`
  and `tests/integration/platform/…` for `p/`, `tests/**/modules/notifications/…` for `n/`. Every
  import is rewritten to the new specifier, no re-export shim stays at the old path, and story
  files move with their component and keep their `title`. No moved file goes from counted to
  excluded by a `collectCoverageFrom` pattern (a move may take a file out of an exclusion, never
  into one); `tests/unit/tooling/platform-specifier.test.ts` (Story 2.1) asserts it over `p/`. It
  lives under `tests/unit/tooling/`, not `tests/unit/platform/`, so it stays in crm when Story 8.1
  extracts `tests/unit/platform/**` and Story 8.5 deletes it; Story 8.5 says which of its
  assertions leave and what replaces them. `p/` is a staging folder: Story 8.1 extracts it with its
  tests into `platform-module`, and Story 8.5 deletes it from crm (RP-6). **Platform-internal
  imports (MISSED-2):** a file under `p/` imports another platform file only by a relative path that
  stays inside `p/` or by `@vilnacrm/platform-module/<key>`, never by an `@/…` alias, although the
  repository's cross-folder convention is `@/…`: tsc's per-file emit never rewrites an alias, so
  an `@/platform/…` import would survive into the released `dist/`. **Outside imports (RP-21):**
  a file outside `p/` reaches a platform file only as `@vilnacrm/platform-module/<key>`, never as
  `@/platform`, `@/platform/…`, the bare `@vilnacrm/platform-module` or a relative path into `p/`.
  **Both bans are one Jest tooling test, not ESLint (RP-21, R9-1):** flat config replaces
  `no-restricted-syntax` and `no-restricted-imports` block by block, and `eslint.config.mjs`
  gives type files, env, locale-formatter, hooks and `.tsx` components different selector sets,
  so a `src/platform/**` block would drop or break them. The test is
  `tests/unit/tooling/platform-import-specifiers.test.ts`; its checker is the class
  `PlatformImportSpecifierValidator` (`*Validator`, class-naming table) in
  `scripts/ci/platform-import-specifiers.mjs`, in the shape of `performance-serving.test.ts`,
  which pins source imports the same way. It parses every `src/**/*.{ts,tsx,js}` file
  (`src/i18n.js` imports the env reader and the formatter core) and every
  `.storybook/**/*.{ts,tsx}` file with the TypeScript compiler API, and reads every specifier
  form, nine in all: `import`, `import type`, `export … from`, `export type … from`,
  `export * from`, dynamic `import()`, the `import('x').T` type node, `import x = require('x')`,
  and a plain CommonJS `require('x')` call (R10-8: the walk covers `.js` files, and
  `src/config/i18n-config.js:1-4` uses `require`). Story 2.4 adds the inside rule (no `@/…`
  specifier under `p/`); Story 2.10 widens it (RP-28): a `p/` file uses no `tsconfig.paths.json`
  alias other than `@vilnacrm/platform-module/<key>` and no relative specifier that resolves outside
  `src/`. Story 2.21 adds the outside rule and the key rule (every
  `@vilnacrm/platform-module/<k>` is a key of the `exports` map), and Story 8.5 points the key rule
  at the installed manifest. Story 8.2 adds the packed-import check. **Interim edges (RP-28,
  R10-3):** until a later story moves its target, an edge from a `p/` file to a `src/` file that
  the later story moves is a relative path that leaves `p/` but stays inside `src/` (the inside
  rule allows it, and no ESLint rule bans a parent-relative path). The moving story rewrites it to
  a relative path inside `p/`, each story lists the interim edges it opens and closes, and
  `platform-is-leaf` (Story 2.21, W20) proves that none remains. The round-10 forward census found
  18: 2.4 → 2.5 (`module-registrar`, one), 2.6 → 2.7 (observability, eleven), 2.6 → 2.8
  (`request-deadline` and its factory, five) and 2.10 → 2.13 (`shell-slot`, one). **Tests (RP-23
  census):** a
  test that stays outside `p/` imports a platform file through a key, as code does, but a
  test-only import never creates a key (the D4 rule: tests do not count). A test that exercises a
  platform file moves with it under `tests/**/platform/`; any other test reaches the value through
  an existing key target or the DI token. A tooling test under `tests/unit/tooling/` that imports
  a platform module may use `@/platform/…` until Story 8.5, which re-points it at a key or removes
  it with its platform-module counterpart (R-2, Story 2.24 AC 7). **Platform test helpers (round-10
  closure census, RP-29):** a test that moves under `tests/**/platform/` imports no crm helper
  whose closure reaches shell or module code. Five such helpers exist: the `@tests/builders`
  barrel (its `user`, `auth`, `credentials` and `notification-record` builders carry module
  types), `tests/unit/utils/create-locale-i18n.ts` and `render-with-providers.tsx` (they read
  crm's merged `src/i18n/localization.json`), `tests/unit/utils/create-settings-locale-i18n.ts`
  (settings and shell catalogs), `tests/utils/reset-client-stores.ts` (module stores) and the
  fifth, `tests/i18n/test-i18n.ts` (`:4` reads the merged catalog; `render-with-providers.tsx:8`
  imports it). The story that moves such a test rewrites it to a platform-local helper under
  `tests/unit/platform/utils/`: `builders/index.ts` (Story 2.5 creates it),
  `create-platform-i18n.ts` and `reset-platform-stores.ts` (Story 2.8 creates both), each
  extended by the later stories that need more. **Direct shell imports (RP-29, R11-1).** A moved
  test imports no shell or module file directly either: not the DI aggregator
  `@/config/dependency-injection-config`, not `@/i18n` or `@/i18n/localization.json`, and no
  shell hook, shell or module catalog or module class. A test that builds the container imports
  `tests/integration/platform/utils/platform-test-container.ts` (Story 2.4 creates it; Stories
  2.5, 2.6, 2.7 and 2.9 extend it), a child container filled by the platform registrars only. A
  test that also proves a shell composition splits: the platform half moves, and the shell half
  stays in crm and reaches the platform through keys. Each moving story lists its rewrites. A
  helper that imports nothing from the shell or the module travels to platform-module unchanged,
  through Story 8.1's `keep.list`; Story 8.3's `test-utils.list` is a closed-set check over the
  `tests/utils/**` and `tests/unit/utils/**` ones and copies nothing. **Moved tests reach
  platform sources as `@/platform/<rel>` (round-10 closure census, G16).** A test under
  `tests/**/platform/` imports the file it exercises as `@/platform/<path under p/>` or as
  `@vilnacrm/platform-module/<key>`, never by a relative path into `src/` and never by another shell
  alias. Story 8.1's overlay maps exactly that prefix, `@/platform/*` → `./src/*`, in its
  `tsconfig.paths.json` (which its `tsconfig.json` extends, RP-29) and `jest.config.ts`, so the
  specifiers survive the `src/platform/` → `src/` rename byte for byte. A platform source file
  cannot lean on that alias unnoticed: the inside rule fails it in crm (Story 2.10), and Story
  8.2's packed-import check fails any `@/…` in `dist/`.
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
  story that creates the area; the bare specifier `@vilnacrm/platform-module` never gets an entry.
  **A moved file imported from outside gets a key (RP-23):** when a file that stays outside `p/`
  (shell, a crm module or `.storybook/`) imports a moved file that no key targets, that file gets
  a key named after its platform path (`p/errors/tokens.ts` → `./errors/tokens`), added by the
  story that moves it, with its alias rows, and the story names each importer with its new
  specifier. A types folder imported from outside gets one type-only barrel key,
  `./<area>/types`, as `./di/types` does. "Platform `exports` keys" (Epic 2) lists every key, its
  staging target and its story. The DI area has three entries (readiness R4-5, RP-23): `./di` is
  the `useService` bridge and `./di/container` the container holder, so the paint path can import
  the holder without reaching the bridge (Story 2.9), and `./di/types` is the type-only barrel of
  `ModuleRegistrar` and `RegistrarSource` (Stories 2.5, 2.9). From Story 8.1 on, the `exports`
  map lives in `cp/package.json`,
  and Story 8.5 deletes `p/package.json`; every `@vilnacrm/platform-module/<entry>` import stays
  byte-identical (RP-6). **Alias rows (MISSED-1):** a story that adds an `exports` key adds that
  key's staging alias in the same commit, in the four configs Story 2.1 names. `tsconfig.paths.json`
  gets one static exact entry per key, and `rsbuild.config.ts`, `jest.config.ts` and
  `.storybook/main.ts` generate theirs from `p/package.json` at config load, so their alias sets
  follow the new key with no text edit. Each such story lists the four configs in its Files, and
  `platform-specifier.test.ts` proves all four equal the key→target map.
- **R-5 No suppression, no threshold edit.** No `eslint-disable`, `@ts-ignore`, `@ts-expect-error`,
  depcruise ignore, allowlist entry, skipped or focused test, added code comment, edit to
  `config/performance-budget.json`, a Lighthouse floor, Stryker `thresholds`, a
  `collectCoverageFrom` exclusion, or `[no-adr]` / `adr:not-required`. A `collectCoverageFrom`
  inclusion widens coverage and is allowed (Story 8.5 adds `scripts/ci/release-pin/**`). The one
  sanctioned `[no-adr]` use is the documented escape hatch for a routine platform-module pin bump,
  as a ui-toolkit bump uses it today (RP-7); no story in this plan takes it. The one sanctioned
  allowlist growth is the second exact package/URL pair in `scripts/ci/check-lockfile-registries.sh`
  (RP-7, Story 8.5), recorded in ADR-008 and pinned by a tooling test. The gate ratchet runs
  without the `gate-relaxation` label.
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

## Epic 1: Notifications live in their own crm module

Shell developers get `src/modules/notifications`, an ordinary crm module that stays in this
repository until a notifications module is implemented (O1, O2, RP-1, RP-2). It never enters the
user module, the remote, `user-module`'s tree or its filtered history (RP-5). Users see the bell,
the bell notice and the history exactly as today. FRs: FR-33, FR-4 (platform shrinks).

Notifications follow the rules every crm module follows today: `no-cross-module-imports`, the
public-API contract, and the same freedom to import shell code (`@/i18n`, `ui-app-header`,
`shell-slot`, `@/lib/notifications`). ADR-008's "platform plus toolkit only" rule binds a module
only when it leaves crm, which is out of scope here (RP-2). Story 2.8 moves the outlet store
`src/lib/notifications` into the platform; from then on the module imports it as
`@vilnacrm/platform-module/notifications`, through the staging alias until Story 8.5 and from the
installed package after it (run summary, "RP-2 addendum").

### Story 1.1: Move the notifications feature into `src/modules/notifications`

As a shell developer,
I want the notifications feature out of `src/modules/user`, in a crm module of its own with its own
DI root, barrel and README,
so that the user module that becomes the remote, and `user-module`, carry no notification code, and
the bell keeps working unchanged.

**Dependency:** independent. It lands first. Story 1.2, Story 2.2 (`performance-serving.test.ts`),
Story 2.4 (DI aggregator), every story that edits `.dependency-cruiser.js` from 2.5 on, Stories
3.5 and 3.10 (`registry.ts`), Story 3.13 (the i18n policy split), Story 6.1 and Story 8.1 (the
history keep-lists) depend on it.

**FRs/NFRs:** FR-33 (O1, O2); NFR-1–NFR-8, NFR-19.

**Files:**

- `u/features/notifications/**` → `n/features/notifications/**` (`git mv`; RP-1). The feature
  `di.ts` and `tokens.ts` become the module composition root `n/config/{di,tokens}.ts`
  (depcruise `DI_MODULE_COMPOSITION_ROOT`); the `NotificationsRegistrar` class name is kept.
- New `n/package.json` (`@vilnacrm/notifications`, version `0.0.0`, `private`), `n/README.md` and a
  type-only `n/index.ts`, written by hand from the generator templates, because `make new-module`
  refuses an existing destination (`plopfile.ts:394`, RP-1). `n/README.md` takes the notifications
  section of `u/README.md:795-835`, which keeps a one-line pointer.
- Route id `user.notifications` → `notifications.notifications` (the generator's
  `{{module}}.{{feature}}` form, RP-1); the four notification story titles move to
  `Modules/Notifications/*`.
- `src/config/dependency-injection-config.ts` (registrar import, still after
  `userModuleRegistrar`) and `src/routes/registry.ts` (contract import).
- `config/i18n-catalog-policy.json:91-97` (the catalog and its three owners) and
  `tests/unit/scripts/localization-generator.test.js` (the expected lazy-catalog list).
- `.dependency-cruiser.js:604-612`: `notifications-feature-self-contained` is **deleted**, with its
  fixture `scripts/ci/depcruise-rule-fixtures.mjs:366-372`. Once notifications is its own module
  the rule is a strict subset of `no-cross-module-imports` (`.dependency-cruiser.js:250-261`,
  RP-3). `CLAUDE.md:1601` "52 rules" → "51 rules", which
  `tests/unit/tooling/depcruise-rules.test.ts` pins (its `CLAUDE.md` rule-count assertion).
- `.storybook/preview.tsx` and `.storybook/notification-story-decorators.tsx`.
- Tests that move (39): `tests/{unit,integration,e2e}/modules/user/features/notifications/**` →
  `tests/{unit,integration,e2e}/modules/notifications/features/notifications/**`, except the `di`
  and `tokens` tests, which go to `tests/unit/config/notifications-module-composition-root.test.ts`
  and `tests/unit/config/notification-tokens.test.ts` (`config` is not an allowed test module
  folder; the precedent is `user-module-composition-root.test.ts`, RP-1). New
  `tests/unit/modules/notifications/index.test.ts`.
- Tests that are re-pointed: `tests/builders/notification-record.ts`; the four notification a11y
  tests in `tests/unit/a11y/`; `tests/unit/routes/{registry.test.ts,route-composer.test.tsx,
notification-shell.composed.test.tsx}`; `tests/unit/tooling/{notification-graphql-only,
performance-serving,storybook-provider-story-isolation,di-collaborator-gate}.test.ts` (the last
  also adds `src/modules/notifications/index.ts` to `typesOnlyBarrelPaths`);
  `tests/unit/utils/create-notification-center-locale-i18n.ts` and
  `tests/unit/utils/outcome-notice-header.tsx`.
- Test ties to the user module are removed (RP-4):
  - `tests/unit/routes/notification-shell.composed.test.tsx:21` stops importing `@auth/stores`;
    it seeds the session through a new crm-owned helper, `tests/utils/seed-session-token.ts`;
  - the three moved e2e specs (`bell-history`, `bell-notice-edge`, `broadcast-subscription`) stop
    importing `tests/e2e/modules/user/features/settings/utils/{profile-stub,settings-page}`; the
    helpers they use move to `tests/e2e/utils/`, and the settings specs import them from there;
  - `seed-copy.test.ts` stops reading the settings catalogs
    (`seed-copy.test.ts:4-5`); it pins the uk and en seed strings as golden text, and the
    "seed equals the settings toast" check moves to the composed lane (Story 3.16 AC).
- Docs, paths and links only (R-3, RP-4): `CLAUDE.md` 2302–2309 (the registrar is the module
  root, guarded by `no-di-config-import-outside-composition-root`), 2925 and 2996; `AGENTS.md` 253
  and 1063–1068; `SECURITY.md:282` and `src/config/runtime/README.md:128` (relative links);
  `src/routes/README.md:104`; `src/components/ui-app-shell/README.md:43`; `u/README.md:795-835`;
  `.claude/skills/architecture/SKILL.md:241` (catalog box `notification` → `notifications`).

Not edited (checked in the notifications map): `jest.config.ts`, `jest.mutation.config.ts`,
`scripts/ci/mutation-scope.mjs`, `scripts/ci/mutation-related-tests.mjs`, `eslint.config.mjs`,
`config/module-shape.json`, `config/di-collaborator-policy.js`, `tests/e2e/route-coverage.tsv` (no
notifications row), `src/i18n/localization.json`, `.github/CODEOWNERS` (`/src/modules/` already
covers the module) and `tests/unit/tooling/modules-layer-import.test.ts` (module-agnostic regex).

**Acceptance criteria:**

1. (positive) **Given** the moved tree **When** `make lint-deps` runs **Then** it reports nothing,
   no tracked path under `src/modules/user` or `tests/*/modules/user` contains `notifications`,
   and no dependency edge exists between `src/modules/notifications` and `src/modules/user` in
   either direction. Verified by: gate; `git ls-files` output in the pull-request note.
2. (positive) **Given** a seeded user on `/` **When** the bell opens, a broadcast arrives and a
   settings save succeeds **Then** the badge, the history and the bell notice behave as on `main`,
   and the `notifications-shell`, `notifications-notice` and `notifications-history` chunks keep
   their names. Verified by: the three moved e2e specs in three desktop engines; visual lane with
   zero diffs; CI `bundle size`.
3. (negative) **Given** a probe import of `@/modules/user` added to a file under `n/`, and a probe
   import of `@/modules/notifications/features/notifications/hooks` added to a file under `u/`
   **When** `make lint-deps` runs on each **Then** `no-cross-module-imports` fails the build both
   times. **And** with `notifications-feature-self-contained` and its fixture deleted together, the
   rule-rot guard still finds the rule set equal to the fixture set, and
   the `CLAUDE.md` rule-count assertion of `depcruise-rules.test.ts` finds "in 51 rules" in
   `CLAUDE.md`. Verified by: the two
   must-fail probes, run once and recorded in the pull-request note; `depcruise-rules.test.ts`.
4. (edge) **Given** the registry with id `notifications.notifications` **When** it composes
   **Then** the four contracts keep unique ids, exactly one declares `shell.notifications`, and the
   slot reaches `AppLayout`. Verified by: unit `registry.test.ts`, `route-composer.test.tsx`,
   `notification-shell.composed.test.tsx`.
5. (edge) **Given** the lazy `notification_center` catalog at its new path **When**
   `make i18n-generate` and `make lint-i18n` run **Then** `src/i18n/localization.json` is
   unchanged and every `notification_center.*` key resolves only inside the re-pointed owners.
   **And** `make lint-doc-coverage` finds `n/README.md`, and `make lint-doc-links` resolves the
   re-pointed `SECURITY.md` and runtime-config README links. Verified by: gates;
   `localization-generator.test.js`.
6. (negative) **Given** the moved notification tests **When** a grep runs over
   `tests/**/modules/notifications/**`, the two `tests/unit/config/notification*` tests and
   `tests/unit/routes/notification-shell.composed.test.tsx` for `@auth`, `modules/user/` and
   `features/settings` **Then** it finds nothing. Verified by: an assertion added to
   `tests/unit/modules/notifications/index.test.ts` that reads those files as text, with a
   non-vacuity check that all 39 moved files were read: the 37 under
   `tests/**/modules/notifications/**` and the two `tests/unit/config/notification*` tests
   (`git ls-files 'tests/*/modules/user/features/notifications/**'` at `cb7b54f2a`: 34 unit,
   2 integration, 3 e2e, of which `di.test.ts` and `tokens.test.ts` go to `tests/unit/config/`).
7. (negative) **Given** the pull request **When** CI runs `gate ratchet`, the unit and integration
   suites with coverage, and the mutation shards **Then** no guarded file changed, no
   `collectCoverageFrom` exclusion was added, coverage stays at 100 %, the shards meet `break` 100
   without the `gate-relaxation` label, and `static testing` passes ADR drift through this pull
   request's ADR-007 edit. Verified by: CI.

> Assumption: the session seed in the composed test goes through a crm-owned helper,
> `tests/utils/seed-session-token.ts`, which wraps the auth store until Story 2.14 gives the
> shell a platform session store; Story 2.14 re-points the helper. The shared
> `tests/utils/reset-client-stores.ts` still imports the auth and settings stores; it is a shared
> helper outside RP-4's list, and the D13 deletion pull request re-points it.
> Assumption: the settings e2e helpers the three notification specs use move to
> `tests/e2e/utils/`; Story 6.1 copies them into `user-module` with the settings specs.

**Gates:** standing set, plus `make verify-scaffold`, `module-shape.test.ts`, `storybook testing`,
`make check-e2e-route-coverage` (manifest unchanged), `gate ratchet` without the label, and
`make check-adr-drift` in CI.

**Code facts (2026-12-08+).**

- The path `@/modules/notifications/features/notifications/…` is eight characters longer than
  the old one, and Prettier never wraps a single-specifier import, so 39 import lines broke
  `max-len` (100). No alias was added (it would need new `config/di-collaborator-policy.js` and
  ESLint patterns). `config/di.ts` and the stories import their own module by a short relative
  path; the tests shorten a local binding (`useEvents`, `useList`, `useLog`), import a barrel as
  a namespace, or load the file through `jest.requireActual<T>('…')`, which
  `scripts/ci/mutation-related-tests.mjs` counts as a dependency.
- The settings e2e helpers moved as whole files, `git mv` to `tests/e2e/utils/profile-stub.ts`
  and `tests/e2e/utils/settings-page.ts`; every importer (settings, a11y, mobile and visual specs)
  imports them as `@tests/e2e/utils/…`.
- `src/modules/user/package.json` is `{}`; `n/package.json` carries the name, the version and
  `private` only.
- The `.claude/skills/architecture/SKILL.md` catalog box is not renamed here: the implementation
  run may not stage `.claude/skills/`, so the owner makes that one-word edit.

### Story 1.2: Move the notification-only shell hooks and components into the module

As a shell developer,
I want the hooks and `ui-*` components that only notifications use to live in the notifications
module,
so that the platform (and so `platform-module`) does not carry them and crm keeps one copy of each.

**Dependency:** dependent on 1.1. It runs in wave W2.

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
  `n/features/notifications/components/`, with their prop types, stories, tests
  (`tests/unit/components/ui-{bell-notice,notification-content,notification-history}`) and a11y
  tests
  (`tests/unit/a11y/ui-{bell-notice,notification-content,notification-history}.a11y.test.tsx`);
  `ui-notification-content` moves because only `ui-bell-notice` imports it;
- `config/i18n-catalog-policy.json:99-102` (the `components/ui-notification-content/i18n` lazy
  catalog and its owner) and `tests/unit/scripts/localization-generator.test.js` (its entry);
- `.storybook/preview.tsx` (the `ui-notification-content` import) and
  `.storybook/bell-notice-stage.tsx`;
- `src/components/ui-notification-outlet` does **not** move here: the user module renders it
  (`settings/routes/user-profile/index.tsx:6`) and it imports only platform code, so Story 2.10
  moves it to the platform `ui/notification-outlet` entry, from which this module consumes it;
- the importers inside `n/` and the notification story decorators;
- the lines of `CLAUDE.md` and `AGENTS.md` that name the moved paths (R-3).

`tests/unit/tooling/storybook-story-coverage.test.ts` names none of the moved stories and needs no
edit (notifications map, planPassages).

**Acceptance criteria:**

1. (positive) **Given** the moved files **When** `depcruise --reaches` is run on each **Then** every
   importer lives under `n/`. Verified by: `make lint-deps` (`no-components-import-modules` would
   fire on a shell importer).
2. (negative) **Given** a moved file that a non-notification shell file still imports **When** the
   story is implemented **Then** that file stays in the shell and is named in the pull-request
   note. Verified by: `no-components-import-modules` must-fail fixture keeps firing.
3. (edge) **Given** the bell and the history **When** the visual and a11y lanes run **Then** zero
   baselines change and jest-axe passes on the moved components. Verified by: CI visual; unit a11y.
4. (edge) **Given** the re-pointed `ui-notification-content` lazy catalog **When**
   `make i18n-generate` and `make lint-i18n` run **Then** `src/i18n/localization.json` is
   unchanged and the catalog resolves only inside its owner. Verified by: gates;
   `localization-generator.test.js`.

> Assumption: the readiness check named the outlet for this story; it stays in the shell until
> Story 2.10 because a user-module file renders it and the user module may import only platform
> and toolkit code (FR-6).

**Gates:** standing set, plus `storybook testing`.

**Code facts (2026-12-08+).**

- The three `tests/unit/a11y/ui-*.a11y.test.tsx` files stay in `tests/unit/a11y` and are
  re-pointed, not moved: `make test-a11y-unit` runs `$(TEST_DIR_A11Y_UNIT)` (`tests/unit/a11y`),
  so a moved a11y test would leave the jest-axe lane. The prop types moved to
  `n/features/notifications/types/ui-{bell-notice,notification-content,notification-history}/`.
- `tests/unit/hooks/use-notification-readers.test.tsx` covered three hooks, one of which
  (`use-notification-announcement`) stays in the shell. The file moved with the two notification
  readers, and the announcement case moved to a new `tests/unit/hooks/use-notification-announcement.test.tsx`.
- The deeper paths put about 30 test import lines over `max-len`, and many could not be shortened
  at all. A test-only alias `@notifications/*` →
  `src/modules/notifications/features/notifications/*` was added to `tsconfig.paths.json` and the
  Jest `moduleNameMapper`, the way `@tests/*` is test-only, and every notifications test now
  imports through it. Source code keeps the module's own specifiers, so `restrictedSourceImports`
  in `eslint.config.mjs` bans the alias in every `src` block, and `eslint-policy.test.ts` pins the pattern
  and lints a must-fail source import. `scripts/ci/mutation-related-tests.mjs` reads
  `tsconfig.paths.json`, so the mutation fan-out count follows the alias.
- Story 1.1's moved-test count in `tests/unit/modules/notifications/index.test.ts` grows from 39 to
  58: 19 test files moved here.

## Epic 2: A platform layer staged in this repository

The shell and the user module stop importing each other's internals: shared infrastructure moves
to `src/platform` behind the `@vilnacrm/platform-module/*` specifier, the DI and error cycles are
inverted, the session is split between a shell-owned store and a remote-supplied renewer, and
depcruise seals both boundaries. Users see no difference. FRs: FR-1–FR-13, FR-24, FR-36; prepares
FR-15.

`src/platform/` is a **staging folder** (phase A of RP-6). crm never packs, versions for release
or publishes it. Story 8.1 extracts it with its history into `VilnaCRM-Org/platform-module`, and
Story 8.5 deletes it and switches crm to the installed package (O3).

The moves (2.4–2.13) run as a chain because their importer sets overlap; the session and
composition stories (2.14–2.20) depend on the moved paths; Story 2.21 seals the boundary. Story
2.22 brings forward the platform halves Epic 3 would otherwise add after the platform has left.
Story 2.23 reshapes the staging folder to the module shape, alone in W22 (O5, RP-37), and Story
2.24 is the old Story 5.4, the gate-policy pack (RP-6), which ships the reshaped shape.

**#417 wave-start check (RP-15, RP-30).** crm#417 (plan in PR #418) edits the same runtime
config, env, sandbox demo session, entrypoint, Dockerfile serve stage, seed gate, and lockfile and
toolkit verifiers. Each story below that moves one of these files carries this acceptance
criterion:

- **Given** the story's wave starts, and again on every rebase onto, or merge of, `main` **When**
  the implementer reads `git log` of `main` since the previous base over the RP-30 paths **Then**
  RP-30 applies: before W27 (Story 8.5) each #417 commit is re-homed into this pull request's
  layout, with its `exports` key, alias rows and Story 2.21 rows in the same commit; from W27 a
  #417 change to runtime config, env or flags is a platform-module release plus a pin bump, never a
  file under `src/platform/`. The #417 path-mapping comment (OD6) states both halves.
  Verified by: the rebase commit list and the comment link in the pull-request note.

The re-home target follows the platform layout of the moment: before Story 2.23 it is today's
`src/platform/runtime-config/**` and `src/platform/env/**`; from Story 2.23 it is
`src/platform/config/runtime-config/**` and `src/platform/config/env/**`, with the keys unchanged
(RP-37). Neither plan blocks the other (RP-15).

**Platform `exports` keys (R-4, RP-20, RP-23).** Every key, its staging target under `p/` and
the story that adds it with its alias rows. Story 8.1 rebases the targets to `./src/…` and Story
8.2 writes the published ones. A row marked _barrel_ is a new `index.ts` that only re-exports;
_type-only_ means it re-exports types and nothing else. The census of round 9 (every moved file
that a file staying outside `p/` imports, read at `92a9977bc`) found the rows marked †; the rows
marked ‡ are imports that the plan's own new code adds.

- **2.4 (W3):** `./errors` → `errors/index.ts` (barrel: the merge of today's
  `u/lib/api-errors/index.ts` and `src/utils/error/index.ts`, the two files the move puts at that
  path); `./errors/tokens` † → `errors/tokens.ts`; `./errors/abort-error-detector` † →
  `errors/abort-error-detector.ts`; `./errors/di` † → `errors/di.ts`.
- **2.5 (W4):** `./runtime-config` → `runtime-config/app-config-source.ts`;
  `./runtime-config/di` † → `runtime-config/di.ts`; `./runtime-config/feature-flag-service` † →
  `runtime-config/feature-flag-service.ts`; `./runtime-config/tokens` † →
  `runtime-config/tokens.ts`; `./runtime-config/types` † → `runtime-config/types/index.ts`
  (type-only barrel: `app-config`, `feature-flag`); `./env` → `env/index.ts`; `./env/raw-env` †
  → `env/raw-env.ts`; `./config/zod` (RP-23) → `config/zod.ts`; `./di/types` (RP-23) →
  `di/types/index.ts` (type-only barrel: `module-registrar`).
- **2.6 (W5):** `./https-client` → `https-client/tokens.ts` (`HTTP_TOKENS`: the folder has no
  `index.ts`, and code outside reaches the client only by token, #130);
  `./https-client/http-error` † → `https-client/http-error.ts`; `./https-client/http-error-guard`
  † → `https-client/http-error-guard.ts`; `./https-client/deadline-fetch-adapter` † →
  `https-client/deadline-fetch-adapter.ts`; `./https-client/di` † → `https-client/di.ts`;
  `./types/https-client` † → `types/https-client/index.ts` (type-only barrel);
  `./resilience` → `resilience/request-retry-service.ts`; `./resilience/di` † →
  `resilience/di.ts`; `./error-handling` → `error/index.ts`; `./error/tokens` † →
  `error/tokens.ts`; `./error/di` † → `error/di.ts`; `./error-reporting` →
  `error-reporting/index.ts`; `./error-reporting/di` † → `error-reporting/di.ts`;
  `./security-events` → `security-events/security-event-core.ts`; `./security-events/tokens` †
  → `security-events/tokens.ts`; `./security-events/di` † → `security-events/di.ts`;
  `./types/security-events` † → `types/security-events/index.ts` (type-only barrel); `./locale`
  → `locale-formatter/locale-formatter-core.ts`; `./locale-formatter/di` † →
  `locale-formatter/di.ts`.
- **2.7 (W6):** `./observability` → `observability/observability-core.ts`;
  `./observability/di` † → `observability/di.ts`; `./observability/tokens` † →
  `observability/tokens.ts`; `./observability/correlation-id-provider` † →
  `observability/correlation-id-provider.ts`; `./observability/session-correlation` † →
  `observability/session-correlation.ts`; `./observability/unseen-failure-reporter` † →
  `observability/unseen-failure-reporter.ts`; `./observability/pii-scrubber` ‡ →
  `observability/pii-scrubber.ts`; `./observability/types` ‡ → `observability/types/index.ts`
  (type-only barrel: `TextScrubber`); `./types/observability` † →
  `types/observability/index.ts` (type-only barrel).
- **2.8 (W7):** `./reliability` → `reliability/chunk-retry-loader.ts`; † one key each, named
  after the file, for `reliability/{page-reload-navigator,recovery-strategy-detector,
reload-once-guard,reloading-chunk-loader,font-face-loader,post-load-prefetcher,
request-deadline-factory}.ts`; `./reliability/types` † → `reliability/types/index.ts`
  (type-only barrel); `./connectivity` → `connectivity/use-connectivity-store.ts`;
  `./connectivity/browser-connectivity-adapter` † →
  `connectivity/browser-connectivity-adapter.ts`; `./connectivity/types` † →
  `connectivity/types/index.ts` (type-only barrel); `./locale-catalog` →
  `locale-catalog/lazy-catalog-loader.ts`; `./live-region/alternating-mark` (RP-23) →
  `live-region/alternating-mark.ts`; `./notifications` →
  `notifications/use-notification-outlet-store.ts`;
  `./notifications/notification-values-adapter` † and
  `./notifications/notification-outlet-actions` † → the files of those names;
  `./notifications/types` † → `notifications/types/index.ts` (type-only barrel);
  `./hooks/use-page-title`, `./hooks/use-arrival-focus`, `./hooks/use-notifications` and
  `./hooks/use-focus-on-mount` → `hooks/<hook>.ts`; `./hooks/types` † → `hooks/types/index.ts`
  (type-only barrel: `notifications-port`); `./routes` → `routes/types/navigation-state.ts`
  (Story 2.13 retargets it).
- **2.9 (W8):** `./di` → `di/use-service.ts`; `./di/container` → `di/container-provider.ts`;
  `./di/types` gains `registrar-source` (no new key).
- **2.10 (W9):** `./ui/<seam>` for `ui-button`, `ui-live-status`, `ui-link`, `route-fallback`,
  `ui-breakpoints`, `ui-typography` and `ui-container` → `ui/<seam>/index.ts(x)`, and
  `./ui/render-with-theme` → `ui/render-with-theme.tsx`; `./ui/ui-button/phone-media` † →
  `ui/ui-button/phone-media.ts`; `./ui/error-boundary` → `ui/error-boundary/ui-error-boundary.tsx`;
  `./ui/error-boundary/error-fallback` † and `./ui/error-boundary/styles` † → those files;
  `./ui/error-boundary/types` † → `ui/error-boundary/types/index.ts` (type-only);
  `./ui/notification-outlet` → `ui/notification-outlet/index.tsx`; `./ui/types` →
  `ui/types/index.ts` (type-only barrel: `ui-app-shell`, `ui-app-shell/navigation-item`,
  `ui-sidebar`, census item (c)); `./ui/theme` → `ui/theme/theme.ts`;
  `./ui/theme/colors` †, `./ui/theme/focus-ring` †, `./ui/theme/mui-theme-shell-loader` † and
  `./ui/theme/themed-chunk-loader` † → those files; `./ui/theme/types` † →
  `ui/theme/types/index.ts` (type-only barrel: the providers and colour types). The theme area
  gets one key per file, never a barrel, because `src/index.tsx` imports the loaders eagerly while
  `theme.ts` belongs to the `mui-theme` chunk (ADR-017).
- **2.13 (W12):** no new key; `./routes` is retargeted to `routes/index.ts` (barrel:
  `PLATFORM_ROUTE_PATHS`, whose file Story 2.10 creates (RP-25), and the route types), census
  item (a).
- **2.14 (W13):** `./session` → `session/session-store.ts`; `./session/use-session-token` ‡ →
  `session/use-session-token.ts`; `./session/types` ‡ → `session/types/index.ts` (type-only).
- **2.15 (W14):** `./session/use-session-refresh` ‡, `./session/use-sign-out` ‡ and, only while
  #417 T18.2.6 has not removed the sandbox branch, `./session/sandbox-demo-restore-source` ‡ →
  `session/<same>.ts`; `./session/types` gains three types (no new key).
- **2.19 (W18):** `./ui/ui-footer`, `./ui/ui-shell-content` → `ui/<seam>/index.tsx`.
- **2.20 (W19):** `./session/use-session-redirect-state` ‡ →
  `session/use-session-redirect-state.ts`.
- **2.22 (W21):** the code key `./reliability/remote-load-error` ‡ →
  `reliability/remote-load-error.ts` (RP-23, R10-2: Story 3.3's loader imports it), and the data
  keys `./runtime-config/remote-path-cases`, `./ui/error-boundary/i18n/*.json`,
  `./ui/route-fallback/i18n/*.json` and `./ui/ui-footer/i18n/*.json` (the footer catalog Story
  2.19 creates, G15).
- **2.23 (W22, RP-37):** every target moves to the module-shape path (architecture §4 has the
  key → target table), and eight one-time renames land before Story 8.1 freezes the key set and
  Story 3.1 writes the share map: `./errors` → `./api-errors`; `./errors/di`,
  `./errors/tokens` and `./errors/abort-error-detector` → the same members under
  `./error-parsing/`; `./error/{di,tokens}` → `./error-handling/{di,tokens}`;
  `./types/https-client` → `./https-client/types`;
  `./types/security-events` → `./security-events/types`; `./types/observability` and
  `./observability/types` merge into `./observability/types`; `./hooks/types` folds into
  `./notifications/types`; and the new type-only key `./error-parsing/types` carries the
  `ErrorParser` and `ParsedError` types the `./errors` barrel used to re-export. No key starts with
  `./types/` after it. Every other key keeps its name.

That is 98 code keys and 4 data keys before Story 2.23; Story 2.23 merges two keys into one, folds
one away and adds one. Every code key is a share key from Story 3.1 (MISSED-6),
type-only barrels included: they emit an empty module that no remote requests at run time,
because the compiler erases `import type`. What the larger share scope costs is measured in
Story 3.4 and Story 4.1 under unchanged budgets (UNVERIFIED until then).

### Story 2.1: Create the platform package root and the specifier alias

As a shell or remote developer,
I want `src/platform/` to exist as a staging package `@vilnacrm/platform-module` resolvable by one
specifier in every tool,
so that every later move imports the platform the way crm and the remote will import the installed
platform-module package after Story 8.5.

**Dependency:** independent.

**FRs/NFRs:** FR-1 (AD-1); NFR-22.

**Files:**

- new `p/package.json` (`name: @vilnacrm/platform-module`, `version: 0.0.0`, `private: true`,
  `exports: {}`) and `p/README.md`, which states that the folder is staging only and that
  platform-module releases start at 0.1.0 (O7, which reverses RP-9; Story 8.2);
- **the per-key staging alias (MISSED-1).** A path pattern such as
  `"@vilnacrm/platform-module/*": ["./src/platform/*"]` is not used: a path mapping never reads
  `p/package.json` `exports`, and the keys deliberately do not follow file paths (`./di/container`
  → `di/container-provider.ts`, `./error-handling` → `error/…`, `./locale` →
  `locale-formatter/…`, and area entries such as `./runtime-config` whose folder has no
  `index.ts`), so the pattern would resolve those specifiers to files that do not exist. Each
  `exports` key gets one exact entry whose target is that key's staging target (the key list of
  Epic 2's "Platform `exports` keys", which RP-23 extends beyond ADR-008's entry list):
  - `tsconfig.paths.json`: one static exact entry per key, for example
    `"@vilnacrm/platform-module/di/container": ["./src/platform/di/container-provider.ts"]`. The
    dependency-cruiser config and the ESLint TypeScript resolver read `tsconfig.json`, so they
    follow it;
  - `rsbuild.config.ts` (`tools.rspack.resolve.alias`), `jest.config.ts` (`moduleNameMapper`,
    also read by the integration and mutation configs) and `.storybook/main.ts`: each generates
    its entries from `p/package.json` `exports` at config load through one new shared reader,
    `scripts/platform-staging-aliases.ts`, so the derivation exists once. An rspack or webpack
    key is written with the `$` exact-match suffix and a Jest key as `^…$`: without `$`, the
    `@vilnacrm/platform-module/di` alias would also capture `@vilnacrm/platform-module/di/container`
    as a subpath (`@rspack/core` `dist/config/types.d.ts:512-535`);
  - a one-`*` key (the three catalog keys of Story 2.22) gets the one-`*` entry that mirrors it in
    `tsconfig.paths.json` and the `moduleNameMapper` regex. rspack's `resolve.alias` documents
    only prefix and `$`-exact matching (same lines), and Storybook's webpack alias is UNVERIFIED,
    so there the reader expands the key to one exact entry per file it matches, and the test
    expands it the same way before it compares;
  - `p/package.json` starts with `exports: {}`, so this story writes no alias entry; each later
    story that adds a key adds its rows (standing rule R-4);
- new `tests/unit/tooling/platform-specifier.test.ts`.

`jest.config.ts` imports the reader with an explicit extension,
`import … from './scripts/platform-staging-aliases.ts'` (RP-24 g), so Jest's TypeScript config
loader resolves the file without an extension rule of its own.

> Assumption (UNVERIFIED): `jest.config.ts` and `.storybook/main.ts` can import the shared `.ts`
> reader at config load, as `rsbuild.config.ts` already imports
> `./scripts/spa-fallback-document-plugin` (`rsbuild.config.ts:20`). If a loader refuses it, that
> config inlines the same
> read-and-map of `p/package.json`; `.jscpd.json` scans `src` only, and the test's equality check
> holds every copy to the map, so a drifted copy still fails.

**Acceptance criteria:**

1. (positive) **Given** the four config files **When** the tooling test reads each config's
   `@vilnacrm/platform-module/…` alias set **Then** it equals the `p/package.json` `exports`
   key→target map (one-`*` keys expanded as above for rspack and Storybook), and none maps the
   bare specifier; at this story the map is empty, so a fixture map with the keys `./di` and
   `./di/container` drives the generator and proves both resolve to their own targets. Verified
   by: unit.
2. (negative) **Given** a copy of one config with a key's alias missing, pointing at another
   target, or replaced by a wildcard entry that is not itself an `exports` key (for example
   `@vilnacrm/platform-module/*` → `./src/platform/*`), and an rspack copy whose exact key lacks `$`
   **When** the test's checker runs on it **Then** each fails naming the file and the key.
   Verified by: must-fail table in the same test.
3. (edge) **Given** the nested `p/package.json` **When** `make lint-deps` and `make lint-licenses`
   run **Then** both pass unchanged (`combinedDependencies` is already true; the licence scan reads
   `node_modules` only), and `bun.lock` does not change. Verified by: gates; `make lint-lockfile`.
4. (negative) **Given** the Makefile, `autorelease.yml` and `main-verification.yml` **When** the
   tooling test greps them for `src/platform`, `platform-module` and `pack` **Then** no target, job
   or step packs, tars or uploads `src/platform`. Verified by: unit assertion in
   `platform-specifier.test.ts`, with a must-fail fixture that adds a `tar … src/platform` step.

**Gates:** standing set, plus `make check-adr-drift` in CI (satisfied by the ADR files of this pull
request).

**Code facts (2026-12-08+).**

- Jest loads `jest.config.ts` with Node's native TypeScript stripping as an ES module, where
  `__dirname` is undefined and a constructor parameter property is a syntax error, while the
  tooling test imports the same file through ts-jest as CommonJS, where `import.meta` is
  rejected. The reader therefore declares its root as a plain field, and `jest.config.ts` roots
  it at `process.cwd()`: Jest, Stryker's sandbox and every make target run from the directory
  that holds the config. `rsbuild.config.ts` passes `__dirname` and `.storybook/main.ts`
  `path.resolve(import.meta.dirname, '..')`, as each already does for its other paths.
- The tooling test reads the real `tsconfig.paths.json` and the real Jest `moduleNameMapper`;
  for `rsbuild.config.ts` and `.storybook/main.ts` it pins that the source spreads the reader's
  `bundlerAliases` into `resolve.alias` and checks the reader's output, because neither config
  loads under ts-jest. Storybook loading the `.ts` reader stays UNVERIFIED until the CI
  `storybook testing` build.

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

**Code facts (2026-12-08+).** Eight inline `load` arrows plus home and the three error pages put
twelve functions in `src/routes/app-routes.ts`, over the metrics gate's ten per file, and a shared
top-level loader arrow is a free function the #100 gate bans in `src/**/*.ts`. The eight coming-soon
routes therefore live in a new `src/routes/coming-soon-routes.ts` (an `AppRouteSet`, a new named
collection type in `src/routes/types/app-route.ts`), which `app-routes.ts` spreads into the
`app.shell` contract. `performance-serving.test.ts` counts the eight `coming-soon` loaders there,
none in `app-routes.ts` (whose `webpackChunkName` count falls from 9 to 4) and none in the settings
contract; `tests/unit/routes/coming-soon-routes.test.ts` is the new file's direct test.
`tests/unit/tooling/coming-soon-contract.test.ts` holds no route-loader counts, so it needed no
change.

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
  `src/utils/error/{di,tokens}.ts` → `p/errors/{di,tokens}.ts`; aggregator import; the tests move
  to `tests/unit/platform/errors/` with their two local helpers,
  `tests/unit/utils/error/{MockResponse,mock-response}.ts` (`git mv`, relative imports kept; each
  imports nothing from the shell or the module, so it travels with `tests/unit/platform/`);
- **the platform test container (RP-29, R11-1).** New
  `tests/integration/platform/utils/platform-test-container.ts` builds a child container
  (`container.createChildContainer()`) and applies the platform registrars to it, here only
  `p/errors/di.ts` (as `@/platform/errors/di`). It imports no aggregator and no module registrar;
  each later story that moves a registrar adds it (2.5, 2.6, 2.7), and Story 2.9 adds a
  `RegistrarSource` over the same list. The moved
  `tests/integration/platform/errors/abort-error-detector.integration.test.ts` imports it in
  place of `@/config/dependency-injection-config` (today
  `tests/integration/utils/error/abort-error-detector.integration.test.ts:2`);
- **interim edge opened (R-1, R10-3):** `p/errors/di.ts` imports
  `src/config/types/module-registrar.ts` by a relative path that leaves `p/` (today
  `src/utils/error/di.ts:3`, `@/config/types/module-registrar`, which the inside rule bans);
  Story 2.5 moves the target and closes the edge;
- `u/index.ts` (the `ApiError` re-export goes; module importers use `@platform/errors`);
- `p/package.json` `exports` gains four keys (R-4, RP-23): `./errors` → `p/errors/index.ts`, the
  barrel that merges today's `u/lib/api-errors/index.ts` and `src/utils/error/index.ts` (the error
  classes, `ApiErrorCodes`, `ErrorParser`, `ParsedError`); `./errors/tokens` → `p/errors/tokens.ts`;
  `./errors/abort-error-detector` → `p/errors/abort-error-detector.ts`; `./errors/di` →
  `p/errors/di.ts`. Importers, each rewritten in this story: `./errors/tokens` from
  `u/config/di.ts:20`, `auth/repositories/auth-error-factory.ts:6` and
  `auth/utils/auth-error-handler.ts:6`; `./errors/abort-error-detector` from `u/config/di.ts:19`
  and `auth/types/auth-repository-deps.ts:3`; `./errors/di` from the aggregator
  (`src/config/dependency-injection-config.ts:16`). The module's deep imports of `api-error`,
  `api-error-codes` and `error-parser` become `@vilnacrm/platform-module/errors`. Each key's alias
  rows land in the four configs of Story 2.1 (standing rule R-4, MISSED-1): a static exact entry
  in `tsconfig.paths.json`; the generated entries of `rsbuild.config.ts`, `jest.config.ts` and
  `.storybook/main.ts` follow from `p/package.json` with no text edit;
- **the platform-internal import ban (standing rule R-1, MISSED-2, RP-21).** This is the first
  story that puts files under `p/`. It is not an ESLint rule: new
  `scripts/ci/platform-import-specifiers.mjs` (class `PlatformImportSpecifierValidator`) and new
  `tests/unit/tooling/platform-import-specifiers.test.ts` carry the **inside rule**: a file under
  `src/platform/**` imports no specifier that starts with `@/`, in any of the nine forms R-1 lists
  (Story 2.10 widens it to every other alias, RP-28). `eslint.config.mjs` gains no selector and no
  block for it, so every selector the `src/**` blocks apply to a platform file keeps applying;
  `scripts/ci/eslint-gate-fixtures.mjs` and `tests/unit/config/eslint-policy.test.ts` gain no ban
  row;
- **the platform specifier is internal to ESLint's import plugin (RP-22).** `eslint.config.mjs:718`
  `import/internal-regex` goes from `'^@(?:/|stories/)'` to
  `'^@(?:/|stories/|vilnacrm/platform-module/)'`. Without it, a module file importing
  `@vilnacrm/platform-module/errors` is classified by the nearest `package.json`
  (`src/modules/user/package.json`, `{}`), so `import/no-extraneous-dependencies`
  (`eslint.config.mjs:757`) reports it. `@vilnacrm/ui-toolkit` stays external: the regex names
  the platform scope path, not `@vilnacrm/`. `tests/unit/config/eslint-policy.test.ts` pins the
  resolved setting;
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
4. (negative, MISSED-2, RP-21) **Given** must-fail fixture sources under `src/platform/`, one
   per form (`import`, `import type`, `export … from`, `export type … from`, `export * from`,
   `import('@/x')`, the `import('@/x').T` type node, `import x = require('@/x')`, and a plain
   `require('@/x')` call in a `.js` fixture, R10-8) **When**
   `PlatformImportSpecifierValidator` checks them **Then** each fails naming the file, the line
   and the form; a relative import inside `src/platform/` and an
   `@vilnacrm/platform-module/errors` import stay silent; a fixture tree with no file under
   `src/platform/` fails the vacuity guard; and the real tree passes. Verified by:
   `platform-import-specifiers.test.ts`.
5. (positive, MISSED-1) **Given** the four new keys **When** `platform-specifier.test.ts` runs
   **Then** each of the four configs maps each key to its own staging target and nothing else,
   and `@vilnacrm/platform-module/errors/tokens` does not resolve through the `./errors` entry as a
   subpath. Verified by: unit.
6. (negative, RP-22) **Given** a probe file under `src/modules/user/` that value-imports
   `@vilnacrm/platform-module/errors` **When** the policy test lints it through the resolved config
   **Then** it lints clean; **and given** the same probe linted with the old
   `'^@(?:/|stories/)'` regex **Then** it reports `import/no-extraneous-dependencies`; **and** a
   probe importing `@vilnacrm/ui-toolkit` is still ordered as external. Verified by:
   `tests/unit/config/eslint-policy.test.ts` (must-fail row); `make lint-eslint`.
7. (positive, RP-29, R11-1) **Given** `platform-test-container.ts` **When** the moved
   abort-error-detector integration test resolves `ERROR_UTILS_TOKENS.AbortErrorDetector` from it
   **Then** it gets the registered detector with no aggregator loaded, and no file under
   `tests/**/platform/` imports `@/config/dependency-injection-config`. Verified by: integration;
   the aggregator must-fail row of Story 8.1 AC 7.

**Code facts (2026-12-08).** `ParsedError` lives in `p/errors/types/parsed-error.ts` (it was
`src/utils/error/types.ts`). Besides the listed tests, `tests/unit/utils/error/*`, the api-errors
type tests and `is-api-error.test.ts` moved to `tests/unit/platform/errors/`, and
`tests/integration/utils/error/*` and `api-errors.integration.test.ts` to
`tests/integration/platform/errors/`. AC 1 splits under the RP-29 rule that a test under
`tests/**/platform/` imports no module class and no shell file: the platform half,
`tests/integration/platform/errors/error-class-identity.integration.test.ts`, resolves `ErrorParser`
from the platform test container and parses an `AuthenticationError` as an `ApiError`; the crm half,
`tests/integration/modules/user/features/auth/platform-error-boundary.integration.test.ts`, builds
the error with the module's `ApiStatusErrorFactory` and maps it through the shell's `ErrorHandler`
to today's `UiError`. AC 3's `@platform/errors` is the key `@vilnacrm/platform-module/errors`. The
DI-collaborator carve-out admits the five class and code-map files and the barrel (not
`error-parser`, `abort-error-detector`, `di` or `tokens`), its ESLint specifier admits the key and
relative imports of those five files, `PROJECT_SPECIFIER` gains `@vilnacrm/platform-module/` so the
third-party allowlist does not read the key as a library, and the gated scope gains
`src/platform/errors/**`. Because the barrel also re-exports `ErrorParser`,
`di-collaborator-gate.test.ts` fails a logic file that value-imports `ErrorParser` through it; the
module barrel now exports types only and joins that test's types-only list. AC 6 lints its probes
through `scripts/ci/restricted-import-probe.mjs`, which now takes a rule list and a settings
override. The census counts module imports by resolved specifier (101 shell paths), and the AC 7
scan lives in `module-boundary-census.test.ts`. `p/errors/is-api-error.ts` is loaded by no
integration test, as before the move. Story 2.5 later made the barrel export `ErrorParser` as a type
only, because its value export carried `tsyringe` onto the e-mail link pages (see Story 2.5's Code
facts).

**Gates:** standing set.

### Story 2.5: Move the configuration layer into the platform

As a shell or remote developer,
I want runtime config, the env reader, zod and the config types in the platform,
so that both builds read configuration through one shared module while the preloaded seed stays in
shell source.

**Dependency:** dependent on 2.4.

**FRs/NFRs:** FR-1, FR-13 (invariants kept); NFR-14. Carries the #417 wave-start check (RP-15):
it moves runtime config, env and the sandbox demo session provider.

**Files:**

- `src/config/runtime/**` → `p/runtime-config/**` (with its `{di,tokens}.ts` and `README.md`);
  `src/config/env/**` → `p/env/`, except `preloaded-auth-token.ts` with
  `types/preloaded-auth-token.ts` (shell seed; only the seed file imports that type) and
  `sandbox-demo-session-provider.ts` with `types/sandbox-demo-session.ts`, which stay in
  `src/config/env/` until Story 2.15 splits the provider (its restore half to `p/session/`, its
  credential match to auth), so no key is created for a file that stops existing three stories
  later (A18); `src/config/zod.ts` → `p/config/zod.ts`; `src/config/types/module-registrar.ts`
  → `p/di/types/module-registrar.ts` with new type-only barrel `p/di/types/index.ts` (RP-23);
- `src/config/env/preloaded-auth-token.ts` stays and imports `@vilnacrm/platform-module/env`;
- **the `process.env` lift (R-2, R10-5).** The `eslint.config.mjs:1148` block that lifts the
  `process.env` ban for `src/config/env/**/*.ts` **keeps** that glob, because
  `preloaded-auth-token.ts` and `sandbox-demo-session-provider.ts` stay there and read
  `process.env`, and **adds** `src/platform/env/**/*.ts` with the same `types` ignores. A literal
  re-point would drop the old glob and turn `make lint-eslint` red on the two files that stay;
- **interim edge closed (R-1, R10-3):** `p/errors/di.ts` imports `../di/types` (inside `p/`)
  instead of the relative path into `src/config/types/` that Story 2.4 opened;
- **platform builders (round-10 closure census, R-1).** New
  `tests/unit/platform/utils/builders/index.ts`: it re-exports `@tests/builders/seed` and
  `@tests/builders/app-config` (both import nothing from the shell or the module) and adds the
  primitive builders the moved tests need, typed without module types. The three moved tests that
  import `@tests/builders` today (`app-config-source`, `app-config` and `feature-flag-service`)
  import it instead. `tests/unit/utils/override-runtime-config.test.ts` and its helper
  `tests/utils/override-runtime-config.ts` stay in crm (RP-29, R11-2): they serve crm's e2e
  harness, and the helper imports `@playwright/test` (`:1`), which is no platform-module
  devDependency, so the test keeps crm's `@tests/builders`;
- **`runtime-di.test.ts` splits (RP-29, R11-1).** `tests/unit/config/runtime/runtime-di.test.ts`
  imports the aggregator (`:15,29`). Its platform half moves to
  `tests/unit/platform/runtime-config/runtime-di.test.ts` and resolves `RUNTIME_TOKENS.AppConfig`
  and `RUNTIME_TOKENS.FeatureFlagService` from `platform-test-container.ts`, which this story
  extends with `p/runtime-config/di.ts`; the frozen-symbol row moves with it. The shell half stays
  in crm as `tests/unit/config/runtime-di.test.ts`: it imports the aggregator and the keys
  `./runtime-config/di` and `./runtime-config/tokens`, and asserts that the aggregator's container
  resolves each token to the instance a container filled by that registrar alone resolves;
- **the `tests/integration/config/` tests stay in crm (RP-29, fold check).**
  `runtime.integration.test.ts` proves the shell composition: it imports the aggregator
  (`:32,141,181,189,197,205`) and `@/modules/user/config/tokens` (`:34`) and resolves the module's
  `GraphQLUrl` (`:105,122`), so it stays at its path and imports the platform by key only:
  `./runtime-config` (`:6,81,117,137,212,219`), `./runtime-config/tokens` (`:33`),
  `./runtime-config/feature-flag-service` (`:7,36`) and `./runtime-config/types` (`:8`). The
  class `AppConfig` gets no key, so `:5` types it as `AppConfigReader` from
  `./runtime-config/types`, and `:35` is replaced: the singleton-identity row (`:64-73`) compares
  the aggregator's instances with those a child container filled by `./runtime-config/di` alone
  resolves, as the shell half of `runtime-di` does. `app-config-source-no-document` and
  `env.integration` import only `./runtime-config`, `./runtime-config/types`, `./env` and
  `./env/raw-env`, and stay in crm rewritten by key; the `preloaded-auth-token` and
  `sandbox-demo-session-provider` tests stay with their shell files. None of the five lands under
  `tests/integration/platform/`, so Story 8.1's closure walk never reaches the aggregator;
- `p/package.json` `exports` gains nine keys (R-4, RP-23): `./runtime-config` →
  `p/runtime-config/app-config-source.ts`; `./runtime-config/di`, `./runtime-config/tokens` and
  `./runtime-config/feature-flag-service` → the files of those names;
  `./runtime-config/types` → new type-only barrel `p/runtime-config/types/index.ts`
  (`app-config`, `feature-flag`); `./env` → `p/env/index.ts`; `./env/raw-env` →
  `p/env/raw-env.ts`; `./config/zod` → `p/config/zod.ts`; `./di/types` →
  `p/di/types/index.ts`. Each key's alias rows land in the four configs of Story 2.1 (standing
  rule R-4, MISSED-1): static exact entries in `tsconfig.paths.json`, generated entries in
  `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts`;
- importers rewritten in this story, by key: `./runtime-config` from `src/index.tsx:11`,
  `notifications/hooks/use-broadcast-events.ts:3` and
  `u/lib/graphql/user-service-graphql-client.ts:2`; `./runtime-config/di` from the aggregator
  (`:5`); `./runtime-config/feature-flag-service` from `src/hooks/use-feature-flag.ts:1`;
  `./runtime-config/tokens` from `src/utils/get-graphql-url.ts:4` and
  `src/utils/user-service-api-url.ts:4`; `./runtime-config/types` from
  `src/hooks/use-feature-flag.ts:2`, `src/utils/get-graphql-url.ts:5`,
  `src/utils/user-service-api-url.ts:5`, `tests/builders/app-config.ts:3` and
  `tests/utils/override-runtime-config.ts:4`; `./runtime-config` also from the test importers
  `tests/utils/override-runtime-config.ts:3`, `tests/unit/utils/override-runtime-config.test.ts:1`
  and `tests/utils/config-block.ts:1` (the key exists, so they create none, R-1; RP-29);
  `./env` from `src/utils/get-graphql-url.ts:3` and
  `src/utils/user-service-api-url.ts:3`; `./env/raw-env` from `src/i18n.js:4` and
  `u/lib/graphql/user-service-graphql-client.ts:1`; `./config/zod` from
  `auth/utils/response-schemas.ts:1` and `settings/utils/response-schemas.ts:1`; `./di/types`
  from the aggregator (`:6`), `src/modules/user/config/di.ts:8` and the auth (`:4`),
  notifications (`:3`) and settings (`:3`) `di.ts`. Story 2.12 moves the two `src/utils/` URL
  helpers into the module with these specifiers unchanged;
- the scaffold template `scripts/templates/module/config/di.ts.hbs:3`, which imports
  `@/config/types/module-registrar`, is re-pointed to `@vilnacrm/platform-module/di/types` (R-2),
  and `make verify-scaffold` passes on the generated module;
- `src/config/dependency-injection-config.ts`, `rsbuild.config.ts` (only if it imports a moved
  file); `tests/unit/tooling/{runtime-config-contract,preloaded-auth-seed-gate}.test.ts` paths;
- doc links to the runtime README in `CLAUDE.md`, `docs/feature-flags.md` (R-3).

**Acceptance criteria:**

1. (positive) **Given** the inline `app-runtime-config` block **When** the app boots **Then**
   `appConfigSource.load()` reads it, the flag union is empty (`FeatureFlag` is `never`, the
   defaults are `{}`), and an unknown `APP_CONFIG_FLAG_*` stops the render. If #417 S18.3 lands
   first, the rebase carries `userServiceK8sExposure` as the one flag (RP-30, RP-34).
   Verified by: moved unit tests; `runtime-config-contract.test.ts` four-place flag contract.
2. (negative) **Given** a malformed block **When** the boot path runs **Then** it throws before
   `createRoot`, and an `APP_CONFIG_FLAG_*` naming an unknown flag still stops the container.
   Verified by: moved unit test; existing bats for `render-app-config.js`.
3. (edge) **Given** the production image **When** the seed gate scans it **Then** neither seed
   identifier appears, and only `src/config/env/preloaded-auth-token.ts` names them in `src/`.
   Verified by: CI `preloaded-auth seed gate`; `preloaded-auth-seed-gate.test.ts`.
4. (edge) The #417 wave-start check (Epic 2 intro, RP-15).
5. (negative) **Given** `runtime-config-contract.test.ts` and `preloaded-auth-seed-gate.test.ts`
   read moved files as text **When** they run **Then** each first asserts that every file it reads
   exists and is non-empty, and fails naming a missing one (RP-10, G2). Verified by: unit, with a
   must-fail case that points one path at a missing file.
6. (positive, MISSED-1, RP-23) **Given** the nine new keys **When** `platform-specifier.test.ts`
   runs **Then** each config maps each key to its own staging target, and
   `@vilnacrm/platform-module/runtime-config/types` and `@vilnacrm/platform-module/di/types` do not
   resolve through `./runtime-config` or `./di` as a subpath; **and** the two `response-schemas.ts`
   and the five `di.ts` files type-check through `./config/zod` and `./di/types`. Verified by:
   unit; `make lint-tsc`; `make verify-scaffold`.
7. (positive, RP-29, R11-1, R11-2) **Given** the split `runtime-di` test **When** the unit suite
   runs **Then** the platform half resolves both runtime tokens from `platform-test-container.ts`
   with no aggregator, the shell half finds the same instances in the aggregator's container, and
   `override-runtime-config.test.ts` passes in crm on crm's builders; **and given** the five
   `tests/integration/config/` tests **When** the integration suite runs **Then** they pass at
   their crm paths with no `@/config/runtime/` or `@/config/env/` specifier except the two shell
   seed files, and `runtime.integration.test.ts` still fails the aggregator load on each invalid
   block (`:141,181,189,197,205`); coverage stays 100 %. Verified by: unit; integration; coverage;
   `make lint-tsc` (a missed `@/config/runtime/` specifier no longer resolves once the files
   move; Story 2.21's outside rule bans it for good).

**Gates:** standing set, plus `make check-env-sync` and the CI
`security testing / preloaded-auth seed gate` job.

**Code facts (2026-12-08).** `preloaded-auth-token.ts` imports nothing from env, so it needed no
`@vilnacrm/platform-module/env` import. `tests/unit/config/runtime/app-config-defaults.test.ts`
reads crm's `public/index.html` and the key-less `AppConfigSchema`, so it stays in crm as
`tests/unit/tooling/runtime-config-defaults.test.ts`; `env-example-schema-sync.test.ts` reads crm's
`.env.example` and stays at its path, taking `EnvSchema` from the `./env` key. The env, runtime and
zod unit tests moved to `tests/unit/platform/{env,runtime-config,config}/`. The `./runtime-config/types`
barrel also re-exports `FeatureFlagName`. The `typed-env` carve-out in
`config/di-collaborator-policy.js` follows the files to `^src/platform/env/` and admits only the
`./env` and `./env/raw-env` keys, and `.dependency-cruiser.js` lists
`src/platform/runtime-config/di.ts` as a composition root. Teaching the eager-graph walker of
`performance-serving.test.ts` the platform keys showed that, since Story 2.4, the three e-mail link
pages reached `tsyringe` through `ErrorParser` in the `./errors` barrel; the barrel now exports
`ErrorParser` as a type only, crm tests get the parser through `./errors/di` and its token, and
`tests/unit/platform/errors/index.test.ts` pins the barrel's five value exports. The census drops
four module imports that now go through keys. `make verify-scaffold` needs the dev container, which
mounts the main checkout, so it is deferred to CI; the template uses the same `./di/types` import
the five `di.ts` files type-check with.

### Story 2.6: Move the infrastructure services into the platform

As a shell or remote developer,
I want the HTTPS client, resilience, error handling, error reporting, security events, the locale
formatter and the service types in the platform,
so that the remote calls the same single instance of each service the shell uses.

**Dependency:** dependent on 2.5.

**FRs/NFRs:** FR-1; NFR-1, NFR-2, NFR-18.

**Files:**

- `https-client`, `resilience`, `error`, `error-reporting`, `security-events` and
  `locale-formatter` under `src/services/` → `p/<same>`, each with its `{di,tokens}.ts`, and
  `src/services/types/**` → `p/types/**` except `types/observability/`, which moves with
  observability in Story 2.7; the six existing keys `./https-client`, `./resilience`,
  `./error-handling`, `./error-reporting`, `./security-events` and `./locale`.
  `./error-handling` targets `p/error/index.ts` and `./locale` one file under
  `p/locale-formatter/`; `https-client`, `resilience`, `security-events` and `locale-formatter`
  have no `index.ts` today, so each key targets the one file that holds its public surface:
  `./https-client` → `p/https-client/tokens.ts` (`HTTP_TOKENS`; code outside reaches the client
  by token only, #130, A77), `./resilience` → `request-retry-service.ts`, `./security-events` →
  `security-event-core.ts`, `./locale` → `locale-formatter-core.ts`;
- thirteen more keys (R-4, RP-23), each named after its platform path:
  `./https-client/http-error`, `./https-client/http-error-guard`,
  `./https-client/deadline-fetch-adapter`, `./https-client/di`, `./resilience/di`,
  `./error/tokens`, `./error/di`, `./error-reporting/di`, `./security-events/tokens`,
  `./security-events/di`, `./locale-formatter/di` → the files of those names;
  `./types/https-client` → new type-only barrel `p/types/https-client/index.ts`;
  `./types/security-events` → new type-only barrel `p/types/security-events/index.ts`;
- importers rewritten in this story, by key: the aggregator imports the six `…/di` keys
  (`src/config/dependency-injection-config.ts:9-12,14-15`), never `./error-handling`;
  `./https-client` from `auth/repositories/api-error-factory.ts:6`,
  `auth/repositories/rest-sign-out-repository.ts:4`,
  `auth/repositories/rest-social-sign-in-repository.ts:4`,
  `settings/repositories/rest-avatar-repository.ts:4` and
  `settings/repositories/rest-social-link-repository.ts:5`; `./types/https-client` from the same
  four `rest-*` repositories (`:5`, `:5`, `:5`, `:6`); `./https-client/http-error` from
  `auth/repositories/registration-api.ts:14`; `./https-client/http-error-guard` from
  `auth/repositories/api-error-factory.ts:5`; `./https-client/deadline-fetch-adapter` from
  `types/observability/apollo-link-deps.ts`, which Story 2.7 moves into the module;
  `./error-handling` from `auth/repositories/auth-error-factory.ts:4`,
  `auth/utils/auth-error-handler.ts:3`, `u/store/auth-ui-error-mapper.ts:4` and
  `u/types/store/mapping-failure.ts:1`; `./error/tokens` from `auth/utils/auth-error-handler.ts:4`;
  `./error-reporting` from `src/index.tsx:20`, `src/routes/route-composer.tsx:6` and
  `auth/utils/auth-error-reporter.ts:1-2` (the deep `boundary-error-reporter` imports and the
  `ErrorReporter` type, which the barrel already re-exports); `./security-events/tokens` and
  `./types/security-events` from `auth/utils/auth-security-signals.ts:5,10`;
  `./types/security-events` from `auth/transformers/social-sign-in-transformer.ts:3` and
  `auth/types/social-sign-in/social-failure-signal.ts:1`; `./locale` from `src/i18n.js:6`;
- alias rows for the nineteen keys in the four configs of Story 2.1 (standing rule R-4,
  MISSED-1): static exact entries in `tsconfig.paths.json`, generated entries in
  `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts`;
- `src/config/dependency-injection-config.ts`, `src/i18n.js` (formatter core import);
- R-2 rewrites: `config/di-collaborator-policy.js` scope (`src/services/**` mirrored under `p/`) and
  `EXEMPT_RENDER_PATH_FILES`; `.dependency-cruiser.js` `components-no-direct-injectable-import`,
  `no-feature-direct-http-client`, `no-store-direct-http-client`; `eslint.config.mjs`
  `noRawIntlSelectors` lifted only inside `p/locale-formatter/`;
- **interim edges opened (R-1, R10-3), sixteen, each a relative path that leaves `p/`:** to
  observability, closed by Story 2.7: `error/error-handler.ts:4,7`,
  `error-reporting/boundary-error-reporter.ts:1,4`,
  `error-reporting/observability-error-reporter.ts:3,8`,
  `https-client/http-request-config-builder.ts:3-5`, `security-events/security-event-core.ts:1`
  and `types/error-reporting/index.ts:1` (eleven); to `src/lib/reliability/request-deadline` and
  `request-deadline-factory`, closed by Story 2.8: `https-client/deadline-fetch-adapter.ts:3-4`,
  `https-client/di.ts:5`, `https-client/fetch-https-client.ts:3` and
  `types/https-client/https-client-deps.ts:1` (five). Line numbers are today's, under
  `src/services/`;
- the moved tests that import `@tests/builders` (`request-retry-service`,
  `transient-error-detector`, `boundary-error-reporter`,
  `http-request-config-builder.body-shapes`) import the platform builders of Story 2.5 instead,
  which gain the primitives they use (R-1);
- **aggregator tests on the platform container (RP-29, R11-1).** `platform-test-container.ts`
  gains the six registrars this story moves and, as an interim test edge Story 2.7 closes,
  `@/services/observability/di`, because the request config builder and the error handler inject
  observability tokens (`http-request-config-builder.ts:11,13`, `error-handler.ts:76`). These
  moved tests import it in place of `@/config/dependency-injection-config`, the four R11-1 names
  (`boundary-error-reporter.integration.test.ts:3`, `request-retry-chain.integration.test.ts:5`,
  `security-event-di.integration.test.ts:3`, `locale-formatter-service.integration.test.ts:3`)
  and three more of the same class found by grep this round:
  `tests/integration/services/http-error-response-parser.integration.test.ts:2`,
  `tests/integration/services/https-client-factory.integration.test.ts:1` and
  `tests/unit/config/tokens-error-reporter.test.ts:23,36`, which moves to
  `tests/unit/platform/error-reporting/` (its observability imports follow Story 2.7);
- **the `@/i18n` row (RP-29, R11-1).** The `locale-formatter-service` row at `:33-38` imports
  `@/i18n` (`:34`) to prove that the shell binds i18next as the formatter's language source
  (`src/i18n.js:20`). The moved test binds a test-local `LanguageSource` through
  `localeFormatterCore.bindLanguageSource` instead, and the shell-binding row joins crm's
  `tests/unit/i18n-formatters.test.ts`, which already imports `@/i18n`, reaching the formatter
  through the `./locale` key.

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
4. (positive, MISSED-1, RP-23) **Given** `src/i18n.js` importing `@vilnacrm/platform-module/locale`
   and the DI aggregator importing the six `@vilnacrm/platform-module/<area>/di` keys **When**
   `make lint-tsc`, the unit suite and the production build run **Then** each resolves the key to
   its staging target, and `platform-specifier.test.ts` finds the nineteen keys in all four
   configs, none resolving through another key as a subpath. Verified by: gates; unit.
5. (positive, RP-29, R11-1) **Given** the seven moved aggregator tests **When** the unit and
   integration suites run **Then** each resolves its services from `platform-test-container.ts`,
   none imports the aggregator or `@/i18n`, the test-local language source drives the
   bound-language row, and the shell-binding row passes in `i18n-formatters.test.ts`. Verified
   by: integration; unit; coverage 100 %.

**Gates:** standing set.

**Code facts (2026-12-08).** The two new type barrels re-export every type of
`types/https-client/https-client.ts` and `types/security-events/security-event.ts`. The
`./https-client` key resolves to the tokens file but does not end in `tokens`, so the ESLint half
of the DI-collaborator `di-tokens` carve-out admits that one key by name; dependency-cruiser already
matched the resolved file. `src/services/observability/observability-core.ts` and
`observability-service.ts` import `ErrorReporter` from `@/platform/types/error-reporting`, not the
`./error-reporting` key, because the key's barrel also re-exports the boundary reporter, which
imports observability, a cycle until Story 2.7 moves observability. Crm tests that need a platform
file no key names (`SecurityEventSignal`, `security-event-config`, `security-event-reporter`,
`FetchHttpsClient`, the error-reporting tokens, and the classes `infrastructure-composition-roots`
checks) import `@/platform/<path>` until Story 2.21 settles the outside rule. The six `src/services`
logic paths the policy named moved: the gated scope adds the six platform areas, the four
render-path singletons follow their files, the `HttpError` and constant-map carve-outs re-point
(the maps are reached relatively, since no key names them), and five dependency-cruiser rules gain
the platform alternative with a `platform-services` variant per rule that kept a `src/services`
fixture. The platform test container also registers observability, the interim edge Story 2.7
closes. The moved loose integration tests landed in `tests/integration/platform/{https-client,error}/`,
and the platform builders gained `buildToken`, `buildEmail`, `buildPassword` and `buildCredentials`
without module types. Teaching `paint-path-graph.test.ts` the platform keys (a Story 2.5 review
follow-up) let `security-instrumentation.test.ts` and the census follow the moved files.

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
- `src/services/types/observability/**` → `p/types/observability/**`, except
  `apollo-link-deps.ts`, which moves with `ApolloLinkFactory` to `u/types/lib/apollo/` and imports
  `@vilnacrm/platform-module/https-client/deadline-fetch-adapter` (Story 2.6);
- `p/package.json` `exports` gains `./observability` → `p/observability/observability-core.ts`
  and eight more keys (R-4, RP-23): `./observability/di`, `./observability/tokens`,
  `./observability/correlation-id-provider`, `./observability/session-correlation`,
  `./observability/unseen-failure-reporter` and `./observability/pii-scrubber` → the files of
  those names; `./observability/types` → new type-only barrel `p/observability/types/index.ts`
  (`TextScrubber`); `./types/observability` → new type-only barrel
  `p/types/observability/index.ts`. Each key's alias rows land in the four configs of Story 2.1
  (standing rule R-4, MISSED-1): static exact entries in `tsconfig.paths.json`, generated entries
  in `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts`;
- importers rewritten in this story, by key: `./observability/di` from the aggregator (`:13`);
  `./observability/tokens` from `u/config/di.ts:17`,
  `auth/repositories/graphql-password-recovery-repository.ts:19`,
  `auth/utils/auth-security-signals.ts:4`, `settings/data-providers/profile-provider.ts:6`,
  `settings/di.ts:27` and the moved `apollo-link-factory.ts:9`;
  `./observability/correlation-id-provider` from `auth/utils/email-token-redeem-handler.ts:9`,
  `settings/utils/current-user-source.ts:3` and `u/lib/graphql/user-service-graphql-client.ts:10`;
  `./observability/session-correlation` from `u/lib/graphql/user-service-graphql-client.ts:11`;
  `./observability/unseen-failure-reporter` from
  `auth/repositories/graphql-password-recovery-repository.ts:20`,
  `settings/data-providers/profile-provider.ts:7`, `settings/di.ts:28` and the avatar and
  social-link `settings/types/*/provider-deps.ts:1`; `./types/observability` from
  `u/config/di.ts:18`, `auth/types/session-link-deps.ts:6`, `auth/utils/auth-error-reporter.ts:3`
  and `auth/utils/auth-security-signals.ts:6`; `./observability/pii-scrubber` and
  `./observability/types` from the two module scrubbers and the module code that calls `use()`
  (new code, ‡ in the key list);
- the module registers its two scrubbers when its route-contract entry evaluates: today
  `auth/routes/index.ts`, from Story 3.5 the `./routes` expose `u/index.ts`;
- `u/config/{di,tokens}.ts` takes the `ApolloLinkFactory` registration; R-2 rewrite of
  `no-apollo-client-outside-data-layer`;
- **`p/observability/pii-text-scrubber.ts` drops both module scrubbers (round-10 closure census,
  RP-28).** Today it imports `./social-callback-text-scrubber` and `./two-factor-text-scrubber`
  (`pii-text-scrubber.ts:1,3`) and constructs both (`:6,10`); once they move to
  `u/lib/scrubbing/`, either spelling of that import is a relative escape or an alias the inside
  rule rejects. The file keeps `TokenTextScrubber` and its three patterns and applies the
  scrubbers registered through `PiiScrubber.use()` in today's order: `TextScrubber` gains
  `readonly stage: TextScrubberStage` (`'before-patterns' | 'after-tokens'`, in
  `p/observability/types/`), the module registers the two-factor scrubber at `before-patterns`
  and the social-callback scrubber at `after-tokens`, and each stage runs in registration order
  (today: two-factor, patterns, tokens, social-callback, `:18-27`);
- **`p/observability/unseen-failure-reporter.ts` drops `@apollo/client` (round-10 closure
  census).** Its `import type { ApolloError } from '@apollo/client'` (`:1`, read at `:25`) is
  replaced by new type file `p/observability/types/link-failure.ts`, re-exported by the
  `./observability/types` barrel (no new key): `LinkFailure` names only what `reachedTheLink`
  reads, `networkError?: Error | null` and `graphQLErrors?: LinkGraphQLErrorList`, an interface
  with `readonly length: number`. That shape keeps TB-1 (c) and (d) (no `unknown` member, no
  array of a non-reference, `config/typed-boundary-policy.js:133-191`). `@apollo/client` then
  stays out of the platform's peers, as Story 3.1 AC 2 requires, and platform-module's `tsc` needs
  no `@apollo/client` devDependency;
- **interim edges closed (R-1, R10-3):** the eleven edges Story 2.6 opened into
  `src/services/observability/` and `src/services/types/observability/` become relative paths
  inside `p/`;
- tests: `tests/unit/services/observability/pii-scrubber.two-factor.test.ts`, which imports both
  module scrubbers and the platform scrubber, splits into `tests/unit/platform/observability/`
  (registration order, with test-local scrubbers) and `tests/unit/modules/user/lib/scrubbing/`
  (the two module scrubbers through `use()`); `pii-scrubber.reset-token.test.ts` imports the
  platform builders of Story 2.5 instead of `@tests/builders`, and the builders gain
  `buildResetToken` (R-1);
- **`pii-scrubber.test.ts` (RP-29, R11-1).** It imports `TwoFactorTextScrubber` (`:4`), which
  moves to `u/lib/scrubbing/`. The moved platform test registers a test-local `TextScrubber` at
  each stage for its ordering rows, and its two-factor rows move to
  `tests/unit/modules/user/lib/scrubbing/` beside the two-factor half of
  `pii-scrubber.two-factor.test.ts`;
- **`unseen-failure-reporter.test.ts` (RP-29, R11-2).** It value-imports `ApolloError` from
  `@apollo/client` (`:3`, built at `:20`, `:24` and `:48`), which is no platform-module
  devDependency. The moved test builds plain `LinkFailure` literals (`{ networkError: … }`,
  `{ graphQLErrors: […] }`), and one `ApolloError` row stays in crm as
  `tests/unit/modules/user/lib/apollo/unseen-failure-reporter.apollo-error.test.ts`, which
  imports the reporter through `./observability/unseen-failure-reporter` and proves that a real
  `ApolloError` still satisfies `LinkFailure`;
- **the container's observability registrar (RP-29, R11-1).** `platform-test-container.ts`
  re-points it from the interim `@/services/observability/di` (Story 2.6) to
  `@/platform/observability/di`, which no longer registers `ApolloLinkFactory`, closing that
  interim test edge. The moved `observability-chain.integration.test.ts` imports the container in
  place of the aggregator (`:62`, found by grep this round);
  `apollo-link-factory.integration.test.ts` moves with `ApolloLinkFactory` under
  `tests/integration/modules/user/` and keeps the aggregator.

**Acceptance criteria:**

1. (positive) **Given** the user route contract has evaluated **When** Sentry `beforeSend` gets an
   event with a social-callback `code` and a password **Then** both are scrubbed. Verified by:
   unit under `tests/unit/platform/observability/` and `tests/unit/modules/user/lib/scrubbing/`.
2. (negative) **Given** `p/observability/**` **When** depcruise runs **Then** no file imports
   `@apollo/client`, a type-only import included: from this story the real tree has none
   (`unseen-failure-reporter.ts` reads `LinkFailure`). Verified by: `make lint-deps`. The
   existing `no-apollo-client-outside-data-layer` admits `import type`
   (`.dependency-cruiser.js:375-382`, `tsPreCompilationDeps: true` at `:862`), so the dedicated
   must-fail fixture lands with `platform-is-leaf` in Story 2.21, whose `to` also names
   `@apollo/client` with no type-only exemption.
3. (edge) **Given** an empty `REACT_APP_SENTRY_DSN` **When** the app boots **Then** observability is
   a no-op and no SDK chunk loads. Verified by: moved unit test; `paint-path-graph.test.ts`.
4. (positive, MISSED-1, RP-23) **Given** the nine keys **When** `platform-specifier.test.ts` runs
   **Then** each config maps each key to its own staging target, and
   `@vilnacrm/platform-module/observability/tokens` does not resolve through `./observability` as a
   subpath. Verified by: unit; `make lint-tsc`.
5. (edge, round-10 closure census) **Given** the two module scrubbers registered at their stages
   **When** `PiiScrubber` scrubs the inputs of today's `pii-scrubber` tests (a two-factor code, a
   social-callback `code`, an e-mail, a bearer token, a JWT and a reset token) **Then** each
   output equals today's; **and given** the two-factor scrubber registered at `after-tokens`
   instead **Then** a row whose output depends on the order differs, so the stage is load-bearing
   (if no input shows a difference, the row records that and the stage field is dropped in the
   same story). Verified by: unit under `tests/unit/platform/observability/` and
   `tests/unit/modules/user/lib/scrubbing/`.
6. (negative, RP-29, R11-1, R11-2) **Given** the tests this story moves **When** the suites run
   **Then** none imports `@apollo/client`, the aggregator or a module scrubber, the `LinkFailure`
   rows report as the `ApolloError` rows did, and the crm `ApolloError` row passes. Verified by:
   unit; integration; the bare-specifier rows of Story 8.1 AC 7.

**Gates:** standing set.

**Code facts (2026-12-08+).**

- The `ApolloLinkFactory` and `ApolloLinkFactoryDeps` tokens moved from `OBSERVABILITY_TOKENS`
  to `AUTH_TOKENS`, so the platform names no module class; the moved `apollo-link-factory.ts`
  injects `AUTH_TOKENS.ApolloLinkFactoryDeps`. Both bindings live in `u/lib/apollo/di.ts`
  (`ApolloLinkRegistrar`), which `u/config/di.ts` calls from `registerGraphqlClient`: written
  inline, they put `u/config/di.ts` over the rust-code-analysis Halstead volume limits (1,275
  against 1,000 for the function, 8,740 against 8,000 for the file).
- The two `piiScrubber.use()` calls live in `u/lib/user-text-scrubbers.ts`, which
  `auth/routes/index.ts` imports for its side effect: with the calls in the route contract,
  `no-feature-ui-to-services` (which now names `p/observability/`, the way it named
  `src/services/`) rejects the edge from `features/*/routes/` to the platform scrubber.
- The platform files Story 2.6 left importing their own `@vilnacrm/platform-module/…` keys import
  them relatively, except `security-events/security-event-config.ts`, which keeps
  `@vilnacrm/platform-module/env/raw-env` because that key is the config-data carve-out of the
  DI-collaborator gate.
- Four of the new key specifiers push single-specifier type imports past the 100-column limit,
  which Prettier does not wrap, so those importers use a namespace type import
  (`import type * as UnseenFailure …`, `UnseenFailure.default`; `import type * as Correlation …`).
- `u/lib/apollo/**` and `u/lib/scrubbing/**` joined the DI-collaborator scope in
  `config/di-collaborator-policy.js`, so the files that left the gated `src/services/` stay gated,
  and `no-apollo-client-outside-data-layer` exempts
  `^src/modules/[^/]+/lib/apollo/apollo-link-factory\.ts$`.
- The AC5 row is the otpauth URI whose label carries a raw `@`: at `after-tokens` the e-mail
  pattern takes it with its quotes (`scan [redacted] next` instead of `scan "[redacted]" next`),
  so the stage field stays.
- The two module scrubbers left the graph `src/index.tsx` shares with the protected layout, so
  `performance-serving.test.ts` lists them no longer; they still load eagerly through the auth
  route contract the registry imports.

### Story 2.8: Move the shared libraries and generic hooks into the platform

As a shell or remote developer,
I want the reliability, connectivity, live-region, locale-catalog and notification-outlet
libraries and the generic hooks in the platform,
so that chunk recovery, offline state and the outlet store stay single instances across builds.

**Dependency:** dependent on 2.7.

**FRs/NFRs:** FR-1, FR-4 (D4 rule); NFR-16.

**Files:**

- `src/lib/{reliability,connectivity,live-region,locale-catalog,notifications}` → `p/<same>`;
  exports `./reliability`, `./connectivity`, `./locale-catalog` and `./notifications`, and
  `./live-region/alternating-mark` → `p/live-region/alternating-mark.ts` (RP-23), imported by
  `settings/components/profile-form/profile-section-form.tsx:6` and
  `settings/hooks/use-copy-announcement.ts:3`;
- fourteen more keys (R-4, RP-23), each named after its platform path:
  `./reliability/page-reload-navigator` (`src/index.tsx:15`,
  `src/components/error-boundary/route-error-fallback.tsx:5`),
  `./reliability/recovery-strategy-detector` (`route-error-fallback.tsx:6`),
  `./reliability/reload-once-guard` (`src/routes/route-mapper.tsx:7`),
  `./reliability/reloading-chunk-loader` (`src/routes/route-mapper.tsx:8`),
  `./reliability/font-face-loader` (`src/index.tsx:14`), `./reliability/post-load-prefetcher`
  (`src/index.tsx:16`), `./reliability/request-deadline-factory`
  (`u/lib/graphql/user-service-graphql-client.ts:3`) → the files of those names;
  `./reliability/types` → new type-only barrel `p/reliability/types/index.ts`
  (`recoverable-error`, `module-loader`, `font-face-source`; `src/index.tsx:17`,
  `auth/components/auth-error-boundary/auth-error-fallback.tsx:9`,
  `src/components/types/layouts/app-layout-frame.ts:4`,
  `auth/types/password-recovery/recovery-run.ts:1`,
  `src/components/error-page/config/error-page-fonts.ts:1` and two stories);
  `./connectivity/browser-connectivity-adapter` (`src/index.tsx:12`); `./connectivity/types` →
  new type-only barrel (`src/hooks/use-connectivity.ts:1`);
  `./notifications/notification-values-adapter` (`src/hooks/use-notification-views.ts:5`,
  `notification-history-panel.tsx:7`); `./notifications/notification-outlet-actions`
  (`.storybook/notification-story-decorators.tsx:5`); `./notifications/types` → new type-only
  barrel over `notification-draft`, `notification-kind`, `notification-outlet-state`,
  `notification-view` and `shown-notification` (every shell and module importer of those five
  files, among them `src/hooks/use-notification-views.ts:6,14` and
  `src/components/types/ui-bell-notice/index.ts:7-8`); `./hooks/types` → new type-only barrel
  over `notifications-port` (`src/hooks/use-notification-views.ts:16`,
  `bell-outcome-notice.tsx:4`, `use-bell-notice-views.ts:3`);
- `locale-catalog/types/locale-catalog-pair.ts` gets no key: its one importer outside `p/` is
  `tests/unit/utils/add-test-catalog.ts:3`, a test helper, which derives the type from the
  `./locale-catalog` target's signature instead (R-1 tests rule);
- alias rows for all twenty-four keys this story adds, the four `./hooks/<hook>` keys and
  `./routes` (below) among them, in the four configs of Story 2.1 (standing rule R-4, MISSED-1):
  static exact entries in `tsconfig.paths.json`, generated entries in `rsbuild.config.ts`,
  `jest.config.ts` and `.storybook/main.ts`;
- the scaffold template `scripts/templates/feature/index.tsx.hbs:3`, which imports
  `@/hooks/use-page-title`, is re-pointed to `@vilnacrm/platform-module/hooks/use-page-title` (R-2),
  and `make verify-scaffold` passes;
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
  paths of `ChunkRetryLoader`;
- **interim edges closed (R-1, R10-3):** the five edges Story 2.6 opened into
  `src/lib/reliability/request-deadline{,-factory}.ts` become relative paths inside `p/`;
- **platform test helpers (round-10 closure census, R-1).** New
  `tests/unit/platform/utils/create-platform-i18n.ts` builds an i18next instance from the
  platform catalogs that exist at the time (`p/ui/*/i18n/{en,uk}.json` from Story 2.10) plus the
  resources a test passes in, and otherwise returns the key; it replaces
  `create-settings-locale-i18n.ts` in the moved `use-notifications.test.tsx` and
  `notification-values-adapter.test.ts`, which supply their own message resources. New
  `tests/unit/platform/utils/reset-platform-stores.ts` resets the outlet store and connectivity
  only; it replaces `tests/utils/reset-client-stores.ts` in the moved
  `use-notifications.test.tsx`, `browser-connectivity-adapter.test.ts`,
  `notification-outlet-actions.test.ts` and `use-notification-outlet-store.test.ts`. The moved
  reliability and notification tests that import `@tests/builders` import the platform builders
  instead, which gain `tests/builders/notification-draft.ts` as a re-export (it imports nothing
  from the shell or the module);
- **direct shell imports of moved tests (RP-29, R11-1):**
  - `use-connectivity-store.test.ts` imports the shell hook `@/hooks/use-connectivity` (`:3`).
    Its store rows move to `tests/unit/platform/connectivity/` on `reset-platform-stores.ts`; its
    `useConnectivity` rows stay in crm as `tests/unit/hooks/use-connectivity.test.ts`, which
    reaches the store through the `./connectivity` key (the hook is still in `src/hooks/` until
    Story 2.11, and the test moves to the user module only after Story 2.23);
  - `lazy-catalog-loader.test.ts` imports six module and shell catalog pairs (`:3-16`) and
    `create-locale-i18n.ts` (`:18`). The moved test registers test-local fixture catalogs (`en`
    and `uk` literals of the same shape) on `create-platform-i18n.ts`. The rows that read the
    real catalogs (the per-catalog copy rows, the settings-groups row and the `add-test-catalog`
    parity row) stay in crm as `tests/unit/utils/lazy-catalog-registration.test.ts`, reaching the
    loader through the `./locale-catalog` key;
  - `recovery-strategy-detector.i18n.test.ts` reads the merged catalog (`:1`) to prove the five
    `error_boundary.*` keys ship. At W7 they still live in `src/components/error-boundary/i18n/`,
    which Story 2.10 moves, so this story keeps the test in crm as the shell half, at
    `tests/unit/i18n-recovery-keys.test.ts`, re-pointed to
    `./reliability/recovery-strategy-detector`; Story 2.10 adds the platform half.

**Acceptance criteria:**

1. (positive) **Given** a page chunk that fails once **When** the route loads **Then** it re-imports
   once and renders. Verified by: moved `route-mapper.test.tsx`; `performance-serving.test.ts`.
2. (negative) **Given** a protected route whose chunk fails twice **When** it loads **Then** it
   never reloads the document and shows the route error. Verified by: moved unit tests.
3. (edge) **Given** offline then online **When** a form is shown **Then** `UIOfflineNotice`
   announces both states as today. Verified by: moved unit tests; jest-axe.
4. (positive, MISSED-1, RP-23) **Given** the twenty-four keys this story adds **When**
   `platform-specifier.test.ts` runs **Then** each config maps each key to its own staging target,
   and neither `@vilnacrm/platform-module/hooks/use-page-title` nor
   `@vilnacrm/platform-module/reliability/types` resolves through a prefix entry. Verified by: unit;
   `make verify-scaffold`.
5. (negative, RP-29, R11-1) **Given** the tests this story moves **When** the unit suite runs
   **Then** none imports `@/hooks/use-connectivity`, a module or shell catalog,
   `@/i18n/localization.json` or a helper R-1 names, and the three crm halves pass. Verified by:
   unit; coverage 100 %; Story 8.1 AC 7.

**Gates:** standing set.

**Code facts (2026-12-08+).**

- `tests/integration/lib/reliability/chunk-retry-loader.integration.test.ts` also existed and moves
  to `tests/integration/platform/reliability/` (R-1 mirror).
- Four key specifiers make a single-default import line longer than the 100-column `max-len`, which
  Prettier cannot wrap, so those imports bind shorter local names (`OutletActions`, `valuesAdapter`,
  `strategyDetector`, `ConnectivityAdapter`, and `DeadlineFactory` for a type import) in `src`,
  `.storybook` and the crm tests alike. A crm test imports a platform file through `@/platform/...`
  only when no key names that file.
- `tests/unit/tooling/lazy-catalog-loader-fan-out.test.ts` pinned the loader's related tests to its
  own suite alone. The crm half `tests/unit/utils/lazy-catalog-registration.test.ts` this story
  requires reaches the loader through `./locale-catalog`, so the pinned set is now those two suites;
  a helper that re-imports the loader still fails it.
- The moved notifications `import-graph.test.ts` was red at the base: Story 2.6 had rewritten its
  `@/services/error-handling` must-fail row to the platform key, which its alias pattern no longer
  matched. Its leaf roots are now `p/notifications` and `p/live-region`; any `@/` or `@auth` alias,
  and any key outside `live-region`, is flagged.
- `make verify-scaffold` runs through the Docker dev container, which mounts the main checkout, so
  on this worktree the scaffold was generated on the host with `bun x plop module scaffold-probe
probe-list`, gated with `tsc`, ESLint and dependency-cruiser, and removed; the target itself runs
  in the CI `scaffold` check.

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
  `load(name)`, `current()`), and `p/di/types/registrar-source.ts`, which joins the
  `./di/types` barrel of Story 2.5 (RP-23; no new key). `src/config/shell-registrar-source.ts`
  imports it as `@vilnacrm/platform-module/di/types`, as Story 3.9's
  `src/lib/federation/remote-registrar-source.ts` will. The holder names tsyringe by
  `import type` only and reaches the container through `import('tsyringe')` inside `load`, so it
  adds no tsyringe to the eager graph (R4-10);
- `src/providers/di/use-service.ts` and its barrel → `p/di/use-service.ts`, the **bridge**
  (`useMemo` over `containerProvider.current().resolve(token)`). It keeps its default export and
  gains a named `useService` export, because the barrel `src/providers/di/index.ts` goes and the
  settings hooks import `useService` by name (RP-23). It imports the holder as
  `@vilnacrm/platform-module/di/container`, the specifier every other consumer uses;
- **two `exports` entries (R4-5):** `./di` → `p/di/use-service.ts` and `./di/container` →
  `p/di/container-provider.ts`. Only code that calls `useService` imports `./di`.
  `src/index.tsx`, `auth/stores/index.ts` (`DeferredAuthActions.load()`) and the auth provider
  loader import `./di/container`; none imports `./di`. The entry only registers the source with
  `use` and loads no chunk at boot; the other two call `containerProvider.load('shell')`;
- alias rows for `./di` and `./di/container` in the four configs of Story 2.1 (standing rule R-4,
  MISSED-1): two static exact entries in `tsconfig.paths.json`, generated `$`-exact entries in
  `rsbuild.config.ts` and `.storybook/main.ts` and `^…$` entries in `jest.config.ts`, so
  `@vilnacrm/platform-module/di/container` reaches `container-provider.ts` and never the `./di`
  target as a subpath;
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
  `tests/unit/tooling/performance-serving.test.ts:968` names;
- **`use-service.test.ts` splits (RP-29, R11-1).** It imports the aggregator (`:6`). Its
  platform half moves to `tests/unit/platform/di/use-service.test.ts`: `platform-test-container.ts`
  gains `platformTestRegistrarSource`, a `RegistrarSource` over the same platform registrars,
  which the test passes to `containerProvider.use('shell', …)` before it renders `useService`, so
  the resolve, memoize and re-resolve rows run with no shell code. The shell half stays in crm as
  `tests/unit/config/shell-use-service.test.ts`: after `load('shell')` with the real
  `shellRegistrarSource`, `useService` from the `./di` key resolves the aggregator's
  `ErrorReporter`.

> Assumption (R4-5): the bridge reaches the holder through the package specifier, not a relative
> path. In the host build that request is a consume of the `./di/container` share key, and in the
> platform-module per-file ESM output (Story 8.2) it stays a reference to the sibling entry, never
> an inlined second holder. There is one holder across builds because the host build is the only
> provider of both keys (each has a path-request `import` into `nm/`, architecture §7, RP-8), the
> remote consumes both with `import: false`, and the Story 3.5 plugin fails a remote that bundles
> any file under `nm/`. If the first federated build (Story 3.4) shows the in-platform specifier
> resolving to a second module, the bridge imports `./container-provider` relatively instead,
> in platform-module: the host compiles that file once, so the module is the same, and nothing else
> changes.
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
7. (negative, MISSED-1) **Given** `src/index.tsx` and `auth/stores/index.ts` importing
   `@vilnacrm/platform-module/di/container` **When** `make lint-tsc`, the unit suite and the
   production build run **Then** the specifier resolves to `p/di/container-provider.ts`; **and
   given** an rspack config copy whose `@vilnacrm/platform-module/di` key lacks the `$` suffix
   **When** `platform-specifier.test.ts` runs **Then** it fails naming the key. Verified by:
   gates; unit must-fail row.
8. (positive, RP-29, R11-1) **Given** the split `use-service` test **When** the unit suite runs
   **Then** the platform half resolves through the holder filled by
   `platformTestRegistrarSource` alone and covers `p/di/use-service.ts` at 100 %, and the shell
   half resolves the aggregator's `ErrorReporter` through `shellRegistrarSource`. Verified by:
   unit; coverage.

**Gates:** standing set.

**Code facts (2026-12-08+).**

- `RegistrarSource.load()` returns a named `ModuleRegistrarSet` (`{ readonly items }`), not a bare
  `readonly ModuleRegistrar[]`: TB-1 (c) rejects a bare array across a boundary. The aggregator
  default-exports that set and no longer registers anything on import; the holder applies it.
- About thirty tests took the aggregator's default export as a registered container. They now
  import `tests/utils/shell-container.ts`, which applies the shell registrars to the tsyringe root
  container, fills the holder with an empty `shell` source and starts its load. Tests that render
  the settings page or reach the real auth store register a shell source the same way, or the
  real `shellRegistrarSource`.
- The settings route loads the page chunk and `containerProvider.load('shell')` in parallel and
  settles only when both have; its `PageModule` return type adds `src/routes/types/app-route` to
  the user module's shell census, which no longer lists the aggregator or `src/providers/di`.
- The depcruise fixtures gain a `silent` kind (cruised like a variant, expected to fire nothing)
  for the three exempt paths of AC 4 and AC 5; `component-di-gate.test.ts` adds the holder rows.
- `performance-serving.test.ts` recognises `containerProvider.load('shell')` as the composition
  root's container load, and its heavy-edge positive control for the aggregator import now reads
  `tests/utils/shell-container.ts`, the one file that still imports it statically.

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
  type-only, and the settings user-menu types import them. They import `react` and each other,
  and `ui-app-shell/index.ts:1` imports `ShellSlot` and `ShellSlotLayout` from
  `src/routes/types/shell-slot.ts`, which Story 2.13 moves. Until then that import is an
  **interim edge** (R-1, R10-3): a relative path from `p/ui/types/ui-app-shell/index.ts` to
  `src/routes/types/shell-slot.ts`, never `@/routes/…`. From W12 the folder imports only `react`
  and platform route types;
- `src/providers/mui-theme/**`, `src/components/types/providers/`, `src/styles/types/` and
  `src/styles/{theme,colors,focus-ring}.ts` → `p/ui/theme/`; export `./ui/theme`;
- **the MUI augmentation becomes a platform type file (RP-26).** `src/styles/mui-augmentation.d.ts`
  (`Theme`/`ThemeOptions` `customColors` and `customFonts`, `ButtonPropsVariantOverrides`
  `outlinedPill`, `:6-27`) is rewritten as `p/ui/theme/types/mui-augmentation.ts`: the two
  `declare module` blocks for `'@mui/material/styles'` and `'@mui/material/Button'`, and
  `import type { CustomColors } from './colors'` (the moved `src/styles/types/colors.ts`), which
  also makes the file a module, so the blocks augment rather than declare. The crm `.d.ts` is
  deleted in the same commit. A hand-written `.d.ts` is never emitted to `dist/`; a `.ts` type
  file is, so the augmentation reaches the package's consumers. The files that rely on it carry
  `export type {} from '<relative>/types/mui-augmentation'`: `p/ui/theme/theme.ts` (`createTheme`
  receives `customColors` and `customFonts`, `src/styles/theme.ts:16,20`), `p/ui/ui-button/theme.ts`
  (variants keyed on `outlinedPill`, `src/components/ui-button/theme.ts:52-53`), the moved
  `UiButtonProps` type file (`src/components/types/ui-button/index.ts`, `extends ButtonProps`),
  through which every `variant="outlinedPill"` caller types its prop (the platform
  `ui-button.stories.tsx`; the module's `recovery-codes-notice/index.tsx:38` and the
  `two-factor-settings` and `social-networks` buttons), and the `p/ui/theme/types/index.ts`
  barrel, so an importer of `./ui/theme/types` gets it too. The main agent's scratch compile with
  crm's TypeScript 5.9.3 showed that this form applies the augmentation, is elided from the
  emitted `.js` and is kept in the emitted `.d.ts`; `import type {}` is elided from the `.d.ts`,
  and a bare side-effect import ships an empty runtime module and fails depcruise
  `type-files-imported-as-type-only`. The gates admit the form, read in source: the type-file
  block (`eslint.config.mjs:1022`) bans no import, export or `declare` construct, and its TB-1
  selectors root at `Program > ExportNamedDeclaration` and need a type node under it
  (`config/typed-boundary-policy.js:70-75,134-191`), which an empty export lacks, while the
  `declare module` blocks sit under `Program > TSModuleDeclaration`, outside those roots
  (`src/components/types/ui-color-theme/palette-augmentation.ts` is a type-file augmentation
  today); `@typescript-eslint/no-namespace` skips a string-named module
  (`no-namespace.js:48`); the logic-file selectors (`eslint.config.mjs:97,102`) match only
  `TSInterfaceDeclaration` and `TSTypeAliasDeclaration`, not an export with no declaration; and
  dependency-cruiser 17.4.3 classes `export type … from` as `["type-only", "export"]`
  (`src/extract/tsc/extract-typescript-deps.mjs:41-53,105-106`), which
  `type-files-imported-as-type-only` (`.dependency-cruiser.js:794-808`) admits. No fallback is
  needed. **Shell and module users:** no shell file reads `theme.customColors`, `customFonts` or
  `outlinedPill` (the 74 `customColors` importers read the constant from `./ui/theme/colors`,
  which needs no augmentation). The module's `ui-form-input-field/theme.ts` reads
  `theme.customFonts.inter` (`:44,55,111`) and its buttons pass `outlinedPill`; in crm both see
  the augmentation because `p/` is inside the program (`tsconfig.json:33`), and after Story 8.5
  through any program file that imports `./ui/theme`, `./ui/theme/types` or `./ui/ui-button`
  (`ui-form-input-field/theme.ts:5`, `src/providers/app-providers.tsx:7`,
  `.storybook/preview.tsx:32`), since an augmentation applies program-wide;
- **platform route paths (RP-25, R10-1).** New `p/routes/platform-route-paths.ts` with
  `PLATFORM_ROUTE_PATHS.home` (`p/routes/` exists since Story 2.8). The moved `ErrorFallback`
  imports it relatively (`../../routes/platform-route-paths`) in place of today's
  `@/routes/route-paths` (`src/components/error-boundary/error-fallback.tsx:10`), so AC 5 and the
  inside rule hold at W9. It needs no key: no file outside `p/` imports it before Story 2.13 adds
  it to the `./routes` barrel. A row in `platform-specifier.test.ts` (a tooling test, which may
  import `@/platform/…` until Story 8.5, R-1) pins it equal to the shell `ROUTE_PATHS.home`;
- nine more keys (R-4, RP-23), each named after its platform path, for moved files that a file
  outside `p/` imports (counted in any spelling, a relative one from a file that stays in the shell
  included): `./ui/ui-button/phone-media` (`error-page/styles/action-styles.ts:7`);
  `./ui/error-boundary/error-fallback` (`src/index.tsx:6`, `route-error-fallback.tsx:8`);
  `./ui/error-boundary/styles` (`auth/components/auth-error-boundary/auth-error-fallback.tsx:7`);
  `./ui/error-boundary/types` → new type-only barrel `p/ui/error-boundary/types/index.ts`
  (`route-error-fallback.tsx:4`, `route-error.tsx:4`, `src/components/types/error-page/index.ts:3`,
  `src/routes/route-composer.tsx:5`, `src/routes/route-mapper.tsx:5`,
  `auth/components/auth-error-boundary/index.tsx:4`, `auth/types/auth-error-boundary/index.ts:3`);
  `./ui/theme/colors` (74 shell and module importers) and `./ui/theme/focus-ring`
  (`src/components/ui-form/error-banner.tsx:8` and five module style files);
  `./ui/theme/mui-theme-shell-loader` and `./ui/theme/themed-chunk-loader` (`src/index.tsx:19`, the
  error-page, app-shell and footer loaders, `src/routes/route-mapper.tsx:9-10`,
  `src/routes/shell-slot-factory.ts:4-5`, `auth/hooks/use-recovery-codes-banner.ts:14-15`);
  `./ui/theme/types` → new type-only barrel `p/ui/theme/types/index.ts` over the providers and
  colour types (`src/providers/app-providers.tsx:7`, `src/components/types/error-page/index.ts:4`,
  `src/components/types/layouts/app-layout-frame.ts:2`; today's fourth importer,
  `src/styles/mui-augmentation.d.ts:4`, is deleted by RP-26 above). `./ui/theme` (`theme.ts`) is
  imported by `.storybook/preview.tsx:32` and `ui-form-input-field/theme.ts:5`. The theme area gets
  one key per file, never a barrel: `src/index.tsx` imports the two loaders eagerly, while
  `theme.ts` belongs to the `mui-theme` chunk (ADR-017). `./ui/types` is a type-only barrel over
  `ui-app-shell`, `ui-app-shell/navigation-item` and `ui-sidebar`;
- no key for `ui-button/theme.ts`, `ui-color-theme`, `types/route-fallback.ts` and
  `mui-theme-shell.tsx`: only tests import them from outside `p/`; those tests move under
  `tests/unit/platform/ui/` or reach the value through an existing key (R-1 tests rule);
- alias rows for all twenty-one `./ui/*` keys this story adds (the eight seams of the first
  bullet, `./ui/error-boundary`, `./ui/notification-outlet`, `./ui/types`, `./ui/theme` and the
  nine above) in the four configs of Story 2.1 (standing rule R-4, MISSED-1): static exact entries
  in `tsconfig.paths.json`, generated entries in `rsbuild.config.ts`, `jest.config.ts` and
  `.storybook/main.ts`. Storybook resolves the moved stories' imports through these rows;
- `tests/unit/tooling/platform-specifier.test.ts` gains the coverage-placement assertion of
  standing rule R-1 and the error-boundary import assertion of AC 5;
  `tests/unit/styles/{colors,focus-ring}.test.ts` move to `tests/unit/platform/ui/theme/`;
- stories move (R-1); `tests/unit/tooling/storybook-story-coverage.test.ts`. **The two moved
  stories import nothing under `.storybook/` (RP-28):** `ui-notification-outlet.stories.tsx`
  drops `@stories/notification-story-decorators` (`:7`), which imports the shell `@/i18n` and the
  notifications module (`.storybook/notification-story-decorators.tsx:4,9-14`) and so cannot
  travel to platform-module (RP-5); a decorator defined in the story file itself raises its drafts
  through the platform outlet store and `NotificationOutletActions` and renders under the
  i18next default instance. `error-fallback.stories.tsx` drops `@stories/story-callbacks` (`:4`)
  for a no-op defined in the story file. Both stay inside `*.stories.tsx`, which
  `collectCoverageFrom` excludes (`jest.config.ts:64`), so no new counted file appears;
- **the inside rule widens (RP-28).** `scripts/ci/platform-import-specifiers.mjs` and
  `platform-import-specifiers.test.ts` (Story 2.4): a file under `src/platform/**` uses no alias
  of `tsconfig.paths.json` other than a `@vilnacrm/platform-module/<key>` entry, the alias list read
  from the file when the test loads (today `@/*`, `@`, `@auth`, `@auth/*`, `@tests/*`,
  `@stories/*` and `@scripts/*`, `tsconfig.paths.json:4-10`), so a later alias is covered with no
  edit; and no relative specifier whose resolved path leaves `src/` (an interim edge stays inside
  `src/`, R-1). `eslint.config.mjs` gains nothing for it (R9-1);
- `eslint.config.mjs` `uiToolkitSeams` (`:530-532`, R-2, R10-5): the `ui-breakpoints`,
  `ui-container` and `ui-typography` entries are re-pointed to
  `src/platform/ui/<seam>/index.ts(x)`, so the toolkit-subpath carve-out follows the moved seams;
- platform tests: the moved `ui-error-boundary.test.tsx` drops `create-locale-i18n.ts` and
  `render-with-providers.tsx` for `create-platform-i18n.ts` (Story 2.8, now reading the moved
  `p/ui/{error-boundary,route-fallback}/i18n` catalogs) under an `I18nextProvider`; the moved
  `ui-notification-outlet.test.tsx` and `ui-notification-outlet.a11y.test.tsx` drop
  `create-settings-locale-i18n.ts` and `reset-client-stores.ts` for `create-platform-i18n.ts` and
  `reset-platform-stores.ts`; `themed-chunk-loader.test.tsx` imports the platform builders
  (R-1); **and (RP-29, R11-1)** the moved `error-fallback.test.tsx` drops
  `@/i18n/localization.json` (`:12`), `create-locale-i18n.ts` (`:15`) and
  `render-with-providers.tsx` (`:17`, whose `testI18n` is `tests/i18n/test-i18n.ts`) for
  `create-platform-i18n.ts` under an `I18nextProvider`, reading its golden strings from the moved
  `@/platform/ui/error-boundary/i18n/{en,uk}.json`; new
  `tests/unit/platform/ui/error-boundary/recovery-message-keys.test.ts`, the platform half of
  Story 2.8's crm test, resolves the five `RECOVERIES` keys in the moved catalogs;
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
   stays (the inside rule of `platform-import-specifiers.test.ts`, Story 2.4, already covers
   every `p/` file since W3).
6. (positive, MISSED-1, RP-23) **Given** the twenty-one `./ui/*` keys **When**
   `platform-specifier.test.ts`
   runs and `storybook testing` builds the moved stories **Then** each config maps each key to its
   own staging target, and the Storybook build resolves every `@vilnacrm/platform-module/ui/…`
   import. Verified by: unit; CI `storybook testing`.
7. (edge, RP-25, R10-1) **Given** `p/routes/platform-route-paths.ts` **When** the
   `platform-specifier.test.ts` row compares it with the shell `src/routes/route-paths.ts`
   **Then** `PLATFORM_ROUTE_PATHS.home` equals `ROUTE_PATHS.home`, and the moved `ErrorFallback`
   imports it by a relative path inside `p/`; a fixture value that differs fails naming the key.
   Verified by: unit; AC 5.
8. (edge, RP-26) **Given** the tree after this story **When** `make lint-tsc`, `make lint-eslint`
   and `make lint-deps` run **Then** `p/ui/theme/theme.ts`, `p/ui/ui-button/theme.ts` and the
   module's `outlinedPill` buttons and `ui-form-input-field/theme.ts` type-check,
   `src/styles/mui-augmentation.d.ts` no longer exists, ESLint reports nothing on the type file or
   the carriers, and depcruise reports no `type-files-imported-as-type-only` edge; **and** a
   `platform-specifier.test.ts` row fails a fixture copy in which a listed carrier lacks the
   `export type {} from` line, or holds it as `import type {}` or as a bare side-effect import.
   Verified by: gates; unit with must-fail rows. Story 8.1 AC 6 proves the extracted tree needs
   no file outside itself.
9. (negative, RP-28) **Given** must-fail fixture sources under `src/platform/`, one per
   `tsconfig.paths.json` alias (`@/x`, `@`, `@auth`, `@auth/x`, `@tests/x`, `@stories/x`,
   `@scripts/x`), and one relative import that resolves outside `src/`
   (`../../../.storybook/story-callbacks`) **When** `PlatformImportSpecifierValidator` checks them
   **Then** each fails naming the file, the line, the form and the alias; a relative interim edge
   into `src/routes/types/` and an `@vilnacrm/platform-module/errors` import stay silent; a fixture
   `tsconfig.paths.json` with an added `@new/*` alias makes an `@new/x` fixture fail with no edit
   to the validator; and the real tree passes, the two rewritten stories included. Verified by:
   `platform-import-specifiers.test.ts`; CI `storybook testing`.
10. (negative, RP-29, R11-1) **Given** the tests this story moves **When** the unit suite runs
    **Then** none imports `@/i18n`, `@/i18n/localization.json` or a helper R-1 names, and the
    five recovery keys resolve in both moved catalogs; a catalog copy without
    `error_boundary.route` in `uk` fails naming the key. Verified by: unit with a must-fail row;
    Story 8.1 AC 7.

> Assumption: `ui/notification-outlet` is a platform entry although the shell build never imports
> it (two notifications-module stories and the settings page do). Its provider in the share scope
> comes from the host's path-request `import` (architecture §7), which Story 3.4 proves.
>
> Assumption: the error-boundary split keeps every error-page import in the shell, so no shell
> injection prop is needed: the module's `AuthErrorBoundary` renders the platform `UIErrorBoundary`
> and `ErrorFallback` directly, and only the shell route composer and mapper render `RouteError`.

**Gates:** standing set, plus `storybook testing`.

**Code facts (2026-12-08+).**

- `tsconfig.paths.json` also declares `@notifications/*`, so the widened inside rule reads eight
  non-platform aliases, not seven; the fixture table covers all eight.
- The seam type files follow the platform's `<area>/types/` layout: `types/ui-button`,
  `types/ui-container`, `types/ui-live-status.ts`, `types/route-fallback.ts` and
  `types/ui-notification-outlet` move to `p/ui/<seam>/types/index.ts`, `types/ui-color-theme` to
  `p/ui/ui-color-theme/types/`, `types/providers/index.ts` to `p/ui/theme/types/providers.ts` and
  `src/styles/types/colors.ts` to `p/ui/theme/types/colors.ts`. `src/components/types/error-boundary`
  already was an `index.ts`, so the `./ui/error-boundary/types` barrel is that moved file.
- `src/components/error-boundary/` has no index, so `./ui/error-boundary` targets
  `ui-error-boundary.tsx`; `render-with-theme.tsx` lands at `p/ui/render-with-theme.tsx`.
- `ui-typography` also holds a hand-written `mui-theme-augmentation.d.ts` (typography variants and
  palette keys); it moves with its folder unchanged, outside RP-26, which names only
  `src/styles/mui-augmentation.d.ts`.
- `create-platform-i18n.ts` takes the moved error-boundary and route-fallback catalogs as its
  default resources; a caller that passes its own resources gets only those, because the
  lazy-catalog loader test pins exact bundles. The moved outlet tests carry their own copy under
  `notice.*` keys instead of the settings toasts.
- The DI component-gate probe, the ESLint gate fixtures and `eslint-policy.test.ts` name the
  moved seams by their platform paths; the depcruise fixture of `no-shared-ui-to-http-client`
  gains a `platform-ui` variant for AC 2.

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
- `module-boundary-census.test.ts` gains the D4 check: the target file of every `./hooks/*` and
  `./ui/*` key of `p/package.json` `exports` has at least one importer under `src/` outside `u/`
  (a shell file, the notifications module, or another platform file; stories count, tests do
  not). An importer counts in any spelling, the key or a relative path from another platform
  file, so `./ui/error-boundary/styles` passes through `error-fallback.tsx` and
  `./ui/theme/focus-ring` through `ui-button/theme.ts`; a type-only barrel key is checked through
  the files it re-exports (RP-23);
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
3. (edge) **Given** settings importing `u/components/ui-form` **When**
   `settings-layer-edges.test.ts` runs **Then** settings still never imports auth; **and**
   `make verify-scaffold` passes with the widened shape. Verified by: unit; scaffold gate.
4. (negative, D4) **Given** a fixture `exports` map with a `./ui/x` or `./hooks/x` entry whose only
   importers are files under `u/` **When** the census test runs **Then** it fails naming the entry;
   on the real tree it passes, with `ui/notification-outlet` admitted through its
   notifications-module importers. Verified by: unit with fixture inputs.
5. (edge) **Given** the five hooks and four seams this story moves **When** `make lint-deps` runs
   **Then** no shell or platform file imports them, and the census KPI-3 list drops their old
   paths. Verified by: gate; unit.

**Gates:** standing set, plus `make verify-scaffold`, `storybook testing`.

**Code facts (2026-12-08+).**

- The existing must-fail fixture of `module-allowed-folders` is `u/bogus/thing.ts`; the
  `u/widgets/x.ts` row is added beside it as a variant, and `u/components/x.tsx` is a `silent`
  fixture. `tests.moduleAllowedFolders` gains `components` here; the user-module hook tests
  later moved to `tests/unit/modules/user/hooks/` under R-1, once Story 2.23 had added `hooks`.
- `ui-offline-notice` ships an eager catalog, so `config/i18n-catalog-policy.json` changes only the
  `ui-password-policy-rules` paths.
- The `ui-*` seams that ESLint's `uiToolkitSeams` list names keep `sharedSourceImportPatterns`,
  whose module-barrel pattern bans `@/modules/user/*` deep paths, so module-level files reach
  their own module by relative paths. The module-level `no-restricted-imports` block gains
  `src/modules/*/components/**`, so the moved seams keep the feature and auth barrel patterns
  they had under `src/components/`.
- The module root allows no `assets` folder and a module-level file may not deep-import a
  feature, so the eye, eye-off and back-arrow glyphs move into the `assets/` folders of
  `ui-password-field` and `ui-back-to-main`. The social colour icons move to `auth/assets/social/`
  and are copied to `settings/assets/social/` (both features use them), `edit-02.svg` moves to
  `settings/assets/`, `chevron-left.svg` is copied there from the shell, and the three
  notification images move to `auth/assets/notification/`.
- The D4 census check does not count a story in the target's own folder as an importer, or
  every seam with a story would pass; the real tree passes without it.
- `make verify-scaffold` mounts the main checkout in Docker, so its gate list ran on the host
  against a generated `scaffold-probe` module. That run showed the feature store template still
  resolving from the aggregator Story 2.9 turned into a `ModuleRegistrarSet`; a separate
  `fix(#419)` commit points it at `containerProvider.load('shell')`.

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
> it the module's, so the module owns it in fact. The `user-module` bootstrap keeps the same paths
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

**Code facts (2026-12-08+).**

- The two helpers land in `u/lib/user-service/`, not directly in `u/lib/`: `src/utils/**` is in
  the #130 DI collaborator gate and `u/lib/` is outside it except for its `apollo` and
  `scrubbing` folders, so `config/di-collaborator-policy.js` gains `lib/user-service` in both its
  globs and its paths and the moved classes stay gated.
- Their unit and integration tests move to `tests/{unit,integration}/modules/user/lib/user-service/`.
  `make codegen-check` mounts the main checkout in Docker; on the host
  `scripts/check-contract-versions.sh` reports the pins aligned, and the diff touches no codegen,
  contract-script, `.gitleaks.toml` or `collectCoverageFrom` path.

### Story 2.13: Split route types and route paths between platform, shell and module

As a remote developer,
I want the module to own its route paths and the platform to own the route-contract types,
so that the shell keeps only its own paths and the route-coverage gate reads the composed set
(Q-E).

**Dependency:** dependent on 2.12.

**FRs/NFRs:** FR-24; NFR-5.

**Files:**

- `src/routes/types/*` except `protected-layout.ts` and `navigation-state.ts` → `p/routes/types/`;
  exports `./routes`, the key Story 2.8 created: this story adds no key, and it **retargets**
  `./routes` from `p/routes/types/navigation-state.ts` to new `p/routes/index.ts`, a barrel that
  exports `PLATFORM_ROUTE_PATHS` and `export type *` from every file under `p/routes/types/`
  (`navigation-state` included, so Story 2.8's importers keep the specifier). Every shell and
  module importer of the five moved route-type files under `@/routes/types/` (`app-route`,
  `composed-routes`, `route-module`, `shell-slot`, `protected-outlet-context`) is rewritten to
  `@vilnacrm/platform-module/routes` (RP-23, census item (a); `protected-outlet-context` alone has
  47 importers). The retarget edits the key's static
  entry in `tsconfig.paths.json`, and the generated entries of `rsbuild.config.ts`,
  `jest.config.ts` and `.storybook/main.ts` follow (standing rule R-4, MISSED-1);
  `platform-specifier.test.ts` holds all four to the map;
- the scaffold template `scripts/templates/feature/routes/index.ts.hbs:1`, which imports
  `@/routes/types/route-module`, is re-pointed to `@vilnacrm/platform-module/routes` (R-2), and
  `make verify-scaffold` passes;
- `p/routes/platform-route-paths.ts`, which Story 2.10 created with `home` (RP-25, R10-1), gains
  `signIn` and `settings`, and the new `p/routes/index.ts` barrel exports it; the module's three
  `ROUTE_PATHS.home` reads switch to `PLATFORM_ROUTE_PATHS.home` through
  `@vilnacrm/platform-module/routes` (the platform `ErrorFallback` has read it, relatively, since
  Story 2.10);
- **interim edge closed (R-1, R10-3):** `p/ui/types/ui-app-shell/index.ts` imports `ShellSlot` and
  `ShellSlotLayout` from `../../../routes/types/shell-slot` (inside `p/`) instead of the relative
  path into `src/routes/types/` that Story 2.10 opened. This closes the last of the 18 interim
  edges of the round-10 forward census;
- the user keys of `src/routes/route-paths.ts` → new `u/lib/route-paths.ts` (`USER_ROUTE_PATHS`);
  shell keys stay; `src/components/ui-app-shell/navigation-items.ts` links
  `PLATFORM_ROUTE_PATHS.settings`;
- `scripts/ci/check-e2e-route-coverage.ts` reads both sets, fails on a key present in both, and
  recognises `path: USER_ROUTE_PATHS.<key>` bindings for the allowlist expiry scan;
  `tests/unit/scripts/check-e2e-route-coverage.test.ts`; e2e helpers that import user paths.

> Assumption: `PLATFORM_ROUTE_PATHS` carries `settings` as well as `signIn`, because the shell's
> navigation links `/settings` (`navigation-items.ts:47`). The platform constants are hrefs the
> shell links to, not route keys, so the coverage gate does not count them as a third set.
> Resolved (RP-25, R10-1): `home` is created by Story 2.10, not here and not in Story 2.8. The
> moved `ErrorFallback` reads it from W9, and the inside rule (Story 2.4, W3) already bans its
> `@/routes/route-paths` import then, so the earlier assumption that it could read the shell
> constant until Story 2.21 is withdrawn. Story 2.10 AC 7 pins `home`; AC 3 here adds `signIn`
> and `settings`.

**Acceptance criteria:**

1. (positive) **Given** 23 keys across shell and module **When** `make check-e2e-route-coverage`
   runs **Then** every key maps to its existing manifest row and it passes. Verified by: gate.
2. (negative) **Given** a fixture where `signIn` appears in both sets **When** the gate runs
   **Then** it fails naming the key. Verified by: must-fail fixture in the gate's unit test.
3. (edge) **Given** `PLATFORM_ROUTE_PATHS.signIn` and `USER_ROUTE_PATHS.signIn` **When** a unit test
   compares them **Then** they are equal, so the guard's redirect target cannot drift; **and**
   `PLATFORM_ROUTE_PATHS.settings` and `.home` equal the shell `ROUTE_PATHS` values. Verified by:
   unit, rows beside Story 2.10's `home` row in `platform-specifier.test.ts`.

4. (positive, MISSED-1, RP-23) **Given** the retargeted `./routes` key **When**
   `platform-specifier.test.ts` and `make lint-tsc` run **Then** every config maps it to
   `p/routes/index.ts`, and the module's route contracts and the scaffold's generated feature
   type-check through it. Verified by: unit; gate; `make verify-scaffold`.

**Gates:** standing set, plus `make check-e2e-route-coverage` and `make verify-scaffold`.

**Code facts (2026-12-08+).**

- The route-coverage gate has no Jest unit test; its fixtures live in `tests/bats/ci_scripts.bats`,
  so the AC 2 must-fail case and three more (a user-only key, a user key with no row, an allowlist
  row a `USER_ROUTE_PATHS` binding expires) are Bats cases there. The gate takes a
  `USER_ROUTE_PATHS_FILE` override beside `ROUTE_PATHS_FILE`, and its vacuity guard now applies to
  the composed table.
- `settings` and `signIn` are user keys, so after the split the shell `ROUTE_PATHS` holds neither:
  the AC 3 rows compare `PLATFORM_ROUTE_PATHS.signIn` and `.settings` with `USER_ROUTE_PATHS` and
  `.home` with the shell `ROUTE_PATHS`.
- The #130 policy's `route-paths` carve-out names all three constant maps
  (`@/routes/route-paths`, `@/modules/user/lib/route-paths`, `@vilnacrm/platform-module/routes`), so
  the module's logic classes that read `PLATFORM_ROUTE_PATHS.home` stay inside the gate.
- `tests/e2e/a11y/routes.a11y.spec.ts` scans the composed map of both tables;
  `performance-serving.test.ts` lists `src/modules/user/lib/route-paths.ts` among the files the
  eager and protected graphs share, in place of `src/routes/route-paths.ts`.

### Story 2.14: Give the shell a platform session store

As an end user,
I want my session held by one shell-owned store that every protected route reads,
so that a protected page never depends on the user module being loaded to know I am signed in.

**Dependency:** dependent on 2.13.

**FRs/NFRs:** FR-8 (store and seeding; AD-4), FR-13; NFR-11, NFR-14. Carries the #417 wave-start
check (RP-15): it touches the sandbox demo session and the seed gate. If #417 T18.2.6 has removed
the sandbox branch, `SessionSeedSource.read()` drops the demo-restore case and AC 4 loses its first
step (critique C1).

**Files:**

- new `p/session/session-store.ts` (`SessionStore` over a zustand store of
  `{ token, refreshToken, email }`: `token`, `subscribe`, `establish`, `end`, `seed`),
  `p/session/use-session-token.ts`,
  `p/session/types/*` with new type-only barrel `p/session/types/index.ts`; exports `./session`
  → `p/session/session-store.ts`, `./session/use-session-token` → `p/session/use-session-token.ts`
  and `./session/types` → the barrel (R-4, RP-23: the plan's own new importers below, the guard,
  `use-post-login-redirect`, `use-session-refresh`, `src/index.tsx` and
  `session-seed-source.ts`, import them from outside `p/`), with their alias rows in the four
  configs of Story 2.1 (standing rule R-4, MISSED-1): static exact entries in
  `tsconfig.paths.json`, generated entries in `rsbuild.config.ts`, `jest.config.ts` and
  `.storybook/main.ts`;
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
  `tests/utils/reset-client-stores.ts`, and `tests/utils/seed-session-token.ts` (Story 1.1),
  re-pointed from the auth store to `sessionStore.establish`;
- `tests/unit/platform/utils/reset-platform-stores.ts` (Story 2.8) also resets `sessionStore`, so a
  moved platform test starts signed out; the new session tests live under
  `tests/unit/platform/session/` and use only the platform helpers (round-10 closure census, R-1).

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
5. (edge) The #417 wave-start check (Epic 2 intro, RP-15).
6. (negative) **Given** `state-architecture-contract.test.ts` and
   `preloaded-auth-seed-gate.test.ts` read `p/session/**` as text **When** they run **Then** each
   asserts every file it reads exists and is non-empty (RP-10, G2), so the Story 8.5 deletion of
   `p/` turns them red until their platform-module counterparts land (Story 8.3). Verified by: unit
   must-fail case pointing at a missing path.

**Gates:** standing set, plus the CI seed gate.

**Code facts (2026-12-08+).**

- #417 wave-start check (read on 2026-12-09): S18.2 and S18.3 are still open and `origin/main` is
  still `cb7b54f2a`, so `SessionSeedSource.read()` keeps the demo-restore case. Its collaborators
  arrive through the constructor, typed by the new type-only `src/config/env/types/session-seed.ts`.
- `p/session/types/` holds `session-state.ts`, `session-grant.ts`, `session-end.ts` and
  `platform-session.ts`. `establish` and `end` need `SessionGrant` and `SessionEnd` now, so those
  two files land here; Story 2.15 adds `session-renewer.ts` and the refresh outcome types.
- The Zustand store lives in a new hook file, `p/session/use-session-state.ts` (with
  `SIGNED_OUT_SESSION`), which `session-store.ts` wraps and `use-session-token.ts` reads. The
  platform reset helper resets it through `sessionStore.seed(null)`.
- `SessionStore` also has `refreshToken()`: `useSessionRefresh` reads it inside its effect and
  `SessionTokenProvider` reads it to rotate. `sessionStore` is exported as a `PlatformSession`, whose
  `end(reason)` the class implements without reading the reason. `establish` keeps the current
  e-mail when a grant carries none, so a refresh or a completed challenge keeps it.
- The auth store drops `token`, `refreshToken` and `email` outright, and `AuthStoreSelectors` drops
  `email`, `token` and `isAuthenticated`. Every writer now calls the session store: sign-in submit
  (the sandbox match included), challenge completion, social sign-in and the refresh call
  `establish`; the sign-out paths and the session link call `end`. Social sign-in's supersede watch
  subscribes to both stores. The challenge path no longer keeps the e-mail, which had no reader.
- New DI token `AUTH_TOKENS.SessionStore`, bound by value in the user composition root, reaches
  `SessionTokenProvider`, `SessionLinkFactory`, `SocialSignInProvider` and the two settings REST
  repositories. `SessionLinkDeps` loses `observability`, because `end` clears the observability user.
- `session-store.ts` and `use-session-state.ts` are now shared by the eager entry and the protected
  layout (AD-4), so `performance-serving.test.ts` lists them as shared infrastructure. The module
  no longer imports `src/config/env/preloaded-auth-token`, so the boundary census drops that row.

### Story 2.15: Let the remote plug in its renewer; move the expiry timer and sign-out

As an end user,
I want my session refreshed before it expires and signed out cleanly, with the shell still working
when the user module cannot load,
so that a remote outage costs me its pages, never the shell.

**Dependency:** dependent on 2.14.

**FRs/NFRs:** FR-9, FR-10 (AD-4); NFR-11, NFR-16. Carries the #417 wave-start check (RP-15): it
moves the sandbox restore half. If #417 T18.2.6 has removed the sandbox branch, there is no
restore half to move and the sandbox file list below drops it.
If #417 T18.2.8 has landed (the `APP_CONFIG_DEMO_LOGIN` and `APP_CONFIG_PREVIEW` runtime
settings), its two keys go into the platform runtime-config schema
(`p/config/runtime-config/app-config-schema.ts`; `p/runtime-config/app-config-schema.ts` before
Story 2.23), whose `z.strictObject` would otherwise reject them; the session restore source
(`p/features/session/utils/sandbox-demo-restore-source.ts`; `p/session/…` before Story 2.23)
reads the activation from runtime config; auth keeps only the credential match (in `user-module`
after D13); `src/config/env/session-seed-source.ts` stays in crm. A T18.2.8 commit that reaches
`main` after this story is re-homed the same way on the next rebase (RP-30).

**Files:**

- `p/session/types/{session-renewer,session-grant,session-end}.ts`, re-exported by the
  `./session/types` barrel (no new key); `SessionStore` gains `provide`, `rejected`, `refresh`;
- `auth/types/session/session-expiry-handler-deps.ts` → `p/session/types/` with the handler. It
  imports `SessionRefreshKind` from the auth `session-refresh.ts` (`:1`) and
  `AccessTokenExpiryParser` from `@auth/utils/access-token-expiry-parser` (`:2`), so neither line
  can stay under `p/` (round-10 closure census, G3). The platform half of
  `auth/types/session/session-refresh.ts`, the three outcome interfaces, `SessionRefreshResult`
  and `SessionRefreshKind` (`:1-18`), moves to `p/session/types/session-grant.ts`, re-exported by
  the `./session/types` barrel; `SessionRefreshFlight` (`:20-23`) stays in auth and imports
  `SessionRefreshResult` from `@vilnacrm/platform-module/session/types`, as do the other auth
  importers of the result type (`graphql-sign-in-transformer.ts:14`,
  `graphql-sign-in-provider.ts:8` and `session-token-provider.ts:9`, whose statement at `:5-9`
  also names the auth `SessionRefreshFlight` and splits in two). `session-renewal-loader.ts:5`
  imports `SessionRefreshKind` (RP-29, R11-6); this story removes that file, so the import
  leaves with it. The test importers follow the same key:
  `graphql-sign-in-transformer.refresh.test.ts:9`, `use-session-refresh.test.tsx:7` and
  `session-token-provider.test.ts:11`. The deps file imports
  `./session-grant` and `../access-token-expiry-parser`, since the parser moves in this story too.
  No interim edge opens: both targets move here;
- `p/package.json` `exports` gains `./session/use-session-refresh` and `./session/use-sign-out`
  (R-4, RP-23), imported from outside `p/` by the shell and module callers of today's auth
  `use-session-refresh` and `use-sign-out` (‡ in the key list), and, only while #417 T18.2.6 has not
  removed the sandbox branch, `./session/sandbox-demo-restore-source` →
  `p/session/sandbox-demo-restore-source.ts`
  (`SandboxDemoRestoreSource`, existing `*Source` suffix), imported by
  `src/config/env/session-seed-source.ts`; alias rows for each in the four configs of Story 2.1
  (standing rule R-4, MISSED-1);
- `auth/utils/{session-expiry-handler,access-token-expiry-parser}.ts` → `p/session/` unchanged;
  new `p/session/use-session-refresh.ts` and `p/session/use-sign-out.ts`;
- the sandbox restore half of `src/config/env/sandbox-demo-session-provider.ts` →
  `p/session/sandbox-demo-restore-source.ts`; the credential match, with
  `types/sandbox-demo-session.ts`, moves to auth; the provider file is removed and its module
  importers (`u/config/di.ts:7`, `auth/hooks/use-sign-in-submit.ts:3`,
  `auth/stores/auth-session-provider.ts:1`, `auth/stores/use-auth-store.ts:4`,
  `auth/types/session-link-deps.ts:3`, `auth/types/sign-in/sign-in-submit-context.ts:1`) import
  the auth half; this is why Story 2.5 leaves the file in the shell (A18);
- new `auth/data-providers/session-renewal-adapter.ts` (`SessionRenewalAdapter`, lazy: loads the
  DI graph on first use) wrapping `SessionTokenProvider` and `RestSignOutRepository`; registered
  with `sessionStore.provide(…)` when the user route-contract entry evaluates (as in Story 2.7);
- sign-in submit, e-mail-token redemption and the sandbox match call `establish`;
  `auth/stores/{session-renewal-loader,use-sign-out}.ts` removed;
- tests: `access-token-expiry-parser.test.ts` and `session-expiry-handler.test.ts` move to
  `tests/unit/platform/session/` and import `buildToken` and `buildAccessToken` from the platform
  builders of Story 2.5, which gain both, because crm's `tests/builders/auth.ts` imports the
  module's `RegistrationResponse` (`:3`) and cannot travel (round-10 closure census, R-1).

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
4. (edge) The #417 wave-start check (Epic 2 intro, RP-15).
5. (negative, RP-30) **Given** #417 T18.2.8 on `main` **When** this story or a later rebase
   before W27 carries it **Then** a block holding the two T18.2.8 keys passes the platform
   schema, a block holding an unknown key still fails it, and the demo sign-in is offered only
   when `APP_CONFIG_PREVIEW` is true. Verified by: unit on the schema and the restore source;
   bats for the render.

**Gates:** standing set.

**Code facts (2026-12-08+).**

- #417 wave-start check (read on 2026-12-09): S18.2 and S18.3 are still open and `origin/main` is
  still `cb7b54f2a`, so the sandbox restore half moves with its current code.
- `refresh` lives on a new `p/session/session-renewal-provider.ts` (`SessionRenewalProvider`,
  which holds the provided renewer), not on `SessionStore`: a ninth public method would break the
  class limit of eight in `config/metrics-policy.json`. The store's `provide` and `rejected`
  delegate to it, and with no renewer both `refresh()` and `rejected()` answer `refused`.
- Sign-out runs through a new `p/session/session-sign-out-handler.ts` (`SessionSignOutHandler`):
  the renewer's `signOut(token)`, a captured failure (`source: 'session:sign-out'`), then
  `end('signed-out')`. `SignOutState` moves to `p/session/types/sign-out-state.ts`, and
  `p/session/types/sandbox-demo-host.ts` holds the host types of the restore half; both are on the
  `./session/types` barrel.
- The restore half (`git mv` of the provider) has `restore()` return the demo token (not a session
  object), plus `active`, `remember` and `forget`, and reads `NODE_ENV` through
  `rawEnv.nodeEnv()`; `sessionStore.end` calls `forget()`. The credential half and its types sit in
  the module's `lib/sandbox/` and `types/sandbox/`, which the #130 gate does not cover, so no new
  exemption was added. `AUTH_TOKENS.SandboxDemoSessionProvider`, `authActions.logout()`,
  `SessionTokenProvider.signOut()` and the `signOutRepository` and `sandboxDemoSession` deps had no
  caller left and are removed.
- A new auth `stores/session-end-handler.ts` (`SessionEndHandler`), attached by `use-auth-store.ts`,
  resets the auth flags when a held token ends, because the platform sign-out cannot reach the
  auth store and `logout()` used to.
- The session renewal loader's `#130` exemption now names the adapter that replaces it, so the
  list keeps its size.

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

**Code facts (2026-12-08+).**

- The `TwoFactorStatus` type leaves `p/routes/types/protected-outlet-context.ts` with the two
  fields, because nothing in the platform reads it any more; it now sits in
  `u/types/two-factor/two-factor-status.ts` beside `TwoFactorStatusRecorder` and
  `TwoFactorStatusView`.
- The store keeps its Zustand state in `u/lib/two-factor/use-two-factor-status-state.ts`, and settings
  read it through a new `u/hooks/use-two-factor-status.ts`, whose `record` is a stable module-level
  function so the seed effect keeps the same dependency on every render. The store resets to
  `'unknown'` on any session notification that leaves the token `null`.
- The auth store drops `twoFactorStatus`. The three sign-in paths record the status instead: the
  password sign-in through the submit context's new `twoFactorStatus`, the challenge directly, and
  social sign-in through `SocialSignInDeps.twoFactorStatus`. The last one is resolved from a new
  `AUTH_TOKENS.TwoFactorStatusStore`, bound by value in the user composition root.
- `SocialSignInProvider.settle` hands the direct completion to a new private `signIn`, keeping each
  function within the LLOC limit of 10.
- The Storybook session decorators drop the two fields with the type.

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

**Code facts (2026-12-09).**

- The auth route contract (`u/features/auth/routes/index.ts`), not the settings one, declares
  `shell.banner`: the count lives in the auth store and `no-cross-feature-imports` bars settings
  from reaching auth internals. The hook moved (`git mv`) into the slot component
  `u/features/auth/components/recovery-codes-banner/index.tsx` (chunk `recovery-codes-banner`),
  which keeps the nested lazy `recovery-codes-notice` chunk and its `RouteFallback`.
- The banner slot takes no props (`ShellBannerLoad`, `ShellBannerModule`, `ShellBanner`), and
  `ShellSlotFactory.banner(load)` builds it beside `create`. `protectedBannerLoader`
  (`src/routes/protected-banner-loader.ts`) wraps it in the `protected-layout` chunk, because a
  third slot in `protected-layout-loader.ts` passes the six-closure file limit.
- The two social routes moved to `u/features/auth/routes/social-routes.ts` (an `AppRouteSet`),
  because the banner loader made eleven functions in the auth contract file against the limit of
  ten.
- `ProtectedOutletContext` drops `banner`, so the outlet context is `{ signOut, session }`, and the
  protected-layout graph no longer reaches `use-auth-store`, `use-failure-capture`,
  `session-end-handler`, `route-fallback`, `ui-live-status`, `colors` or the user route paths.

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

**Code facts (2026-12-09).**

- `UserMenu` and `UserMenuSlotProps` both take `layout` (`ShellLayout`), and `UserMenuSlot` hands
  the host's `layout` straight through. Two tests that used to let the menu read the viewport
  itself (`user-menu/index.test.tsx`, `a11y/user-menu.a11y.test.tsx`) now render it through
  `tests/unit/utils/shell-hosted-user-menu.tsx`, which derives `layout` with the shell's
  `useShellLayout` the way `UIAppShell` does, so the viewport-change cases still run.

### Story 2.19: Serve the footer and content-width seams from the platform

As an end user on the public auth pages and on settings,
I want the footer and the page width unchanged,
so that the module can stop importing shell-only components.

**Dependency:** dependent on 2.18.

**FRs/NFRs:** FR-4, FR-6 (prerequisite); NFR-7. Composition-only; no Figma surface.

**Files:**

- `src/components/ui-footer` (with `src/assets/icons/logo/vilna-logo.svg`, which only it imports)
  and `src/components/ui-shell-content` → `p/ui/` entries, exports `./ui/ui-footer` and
  `./ui/ui-shell-content`, with their alias rows in the four configs of Story 2.1 (standing rule
  R-4, MISSED-1): static exact entries in `tsconfig.paths.json`, generated entries in
  `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts`;
  `src/components/layouts/footer-loader.ts` imports the platform entry;
- the module's three `ui-shell-content` importers and its `ui-footer` importer;
  `module-boundary-census.test.ts`;
- the three tests that `jest.mock('@/assets/icons/logo/vilna-logo.svg')`
  (`tests/unit/a11y/ui-components.a11y.test.tsx:31`,
  `tests/unit/components/error-page/error-page.test.tsx:18`,
  `tests/unit/components/error-boundary/route-error.router.test.tsx:30`) mock the
  `@vilnacrm/platform-module/ui/ui-footer` key instead, because the SVG moves inside `p/` and a test
  gets no key of its own (R-1 tests rule);
- **the footer catalog moves with the footer (round-10 closure census, G15).** `ui-footer.tsx`
  reads `footer.privacy` and `footer.usage_policy` (`:23,25,31,33`), and the `footer` object that
  holds them (with `footer.logo_alt`, which no source reads) lives in the auth catalog today
  (`src/modules/user/features/auth/i18n/{en,uk}.json`), which Story 3.13 moves into the remote
  set. The whole object moves to new
  `p/ui/ui-footer/i18n/{en,uk}.json`, beside the platform catalogs of Story 2.10, and the
  regenerated `src/i18n/localization.json` holds the same keys; the parity gate's duplicate-key
  check fails a copy left in both catalogs. Story 2.22 makes the catalog a package file;
- **crm keeps `src/assets/icons/svg.d.ts` (RP-26, RP-27).** It declares the `*.svg` module for the
  shell's own icons. platform-module's `*.svg` declaration comes from Story 8.1's overlay
  `.ambient/svg.d.ts`, never through `keep.list` (RP-29, R11-5), and Story 8.2's packer copies
  `vilna-logo.svg` into `dist/`;
- tests: `tests/unit/components/ui-footer/ui-footer-content.test.tsx` moves to
  `tests/unit/platform/ui/ui-footer/`, drops `render-with-providers.tsx` (`:4`, which reads crm's
  merged catalog through `tests/i18n/test-i18n.ts`, R-1's fifth helper, RP-29) for
  `create-platform-i18n.ts` (Story 2.8), which now reads the footer catalog,
  so its golden English strings stay, and mocks the moved SVG as `@/platform/…` (R-1);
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
4. (negative, G15) **Given** the tree **When** `make lint-i18n` runs **Then** the `footer.*`
   keys resolve from `p/ui/ui-footer/i18n/` in both locales and from no other catalog, and a
   fixture copy that leaves them in the auth catalog too fails naming the duplicate. Verified by:
   gate; the existing duplicate-key fixture of the parity gate.
5. (negative, RP-29, R11-1) **Given** the moved
   `tests/unit/platform/ui/ui-footer/ui-footer-content.test.tsx` **When** the unit suite runs
   **Then** it renders through `create-platform-i18n.ts` reading `p/ui/ui-footer/i18n/`, keeps its
   golden English strings, and imports neither `tests/unit/utils/render-with-providers.tsx`,
   `tests/i18n/test-i18n.ts`, `@/i18n` nor `@/i18n/localization.json`; **and given** a fixture
   copy of the test that still imports `render-with-providers.tsx` **When**
   `platform-module-closure.test.ts` (Story 8.1 AC 7) walks it **Then** it fails naming the importer
   and the specifier; coverage of `ui-footer.tsx` stays 100 %. Verified by: unit; the Story 8.1
   AC 7 must-fail row; coverage.

**Gates:** standing set.

**Code facts (2026-12-09).**

- The logo moved to `p/ui/ui-footer/vilna-logo.svg`, beside the footer that alone imports it, and
  `UIShellContentProps` moved from `src/components/types/ui-shell-content/` to
  `p/ui/ui-shell-content/types/`. The moved files import their platform neighbours relatively.
- The three tests that mocked the logo now mock `@vilnacrm/platform-module/ui/ui-footer` with a bare
  `<footer>`, so `UIFooter` itself lost the coverage those renders gave it; a new direct test
  (`tests/unit/platform/ui/ui-footer/ui-footer.test.tsx`) renders it through
  `create-platform-i18n.ts`, which now loads the footer catalog too.
- `platform-specifier.test.ts` counted Story 2.10's twenty-one `./ui/*` keys; with this story's two
  keys it pins twenty-three and names both.
- `platform-module-closure.test.ts` does not exist yet: Story 8.1 adds it, so AC 5's must-fail
  fixture row for a copy that still imports `render-with-providers.tsx` lands with Story 8.1 AC 7.
  The moved test imports none of the four forbidden helpers today.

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
  `p/session/use-session-redirect-state.ts`) and redirects to `PLATFORM_ROUTE_PATHS.signIn`; outlet
  context `ProtectedSessionContext = { signOut, session }`;
- `p/package.json` `exports` gains `./session/use-session-redirect-state` (R-4, RP-23), imported by
  the shell guard, with its alias rows in the four configs of Story 2.1 (standing rule R-4,
  MISSED-1);
- `.dependency-cruiser.js`: `no-routes-import-feature-internals` loses its `protected-route/`
  exemption (line 573); fixture updated; census entry removed;
- tests: `use-session-redirect-state.test.ts` moves to `tests/unit/platform/session/` and imports
  `buildToken` from the platform builders (Story 2.15) instead of `@tests/builders`; its
  `@tests/unit/utils/isolated-module` import stays, because that helper travels through Story
  8.1's `keep.list` (round-10 closure census, R-1).

**Acceptance criteria:**

1. (positive) **Given** a signed-out visitor on `/settings` **When** the guard runs **Then** it
   redirects to `/sign-in` with `state.from`, and after sign-in returns to `/settings` with focus
   on `<main>`. Verified by: unit; existing post-login e2e.
2. (negative) **Given** a fixture in `src/routes/` importing a feature's
   `components/protected-route`
   **When** the depcruise fixtures run **Then** the rule fires with no exemption. Verified by:
   must-fail fixture.
3. (edge) **Given** sign-out from a protected page **When** `/sign-in` renders **Then**
   `state.focusMain` focuses `<main>` once and is cleared so Back never refocuses. Verified by:
   existing `use-arrival-focus` unit tests; sign-out e2e.

**Gates:** standing set.

**Code facts (2026-12-09).**

- The guard reaches `PLATFORM_ROUTE_PATHS` through the `@vilnacrm/platform-module/routes` barrel, so
  the `protected-layout` graph now holds `src/platform/routes/index.ts` and shares
  `platform-route-paths.ts`, a constant module already on the eager path, with it;
  `performance-serving.test.ts` lists both (no byte moves into either chunk).
- `route-registry-boundary.test.ts` pinned the old exemption; it now pins one `pathNot` (the
  contract barrel) and that a feature `protected-route/` path falls under the rule. The depcruise
  fixture gains the `no-routes-import-feature-internals/protected-route-guard` variant, which stayed
  silent while the exemption existed.
- The stale `banner` sentence in `src/routes/README.md` (Story 2.17 moved the notice to the
  `shell.banner` slot) is corrected with the guard paragraph.

### Story 2.21: Seal the platform and module boundaries

As a remote developer,
I want depcruise and a tooling test to prove that the platform imports nothing from the shell and
that the module imports only itself, the platform, the toolkit and third-party packages,
so that the boundary cannot regress before the module leaves the repository.

**Dependency:** dependent on 2.20.

**FRs/NFRs:** FR-6, KPI-3; NFR-4, NFR-5, NFR-17.

**Files:**

- `.dependency-cruiser.js`: `platform-is-leaf` (`^src/platform/` reaches nothing else under `src/`,
  and no `@apollo/client`: its `to` also names `node_modules/@apollo/client/` with no type-only
  exemption, round-10 closure census G1, so Story 2.7's `LinkFailure` cannot regress to
  `import type { ApolloError }`) and `user-module-platform-toolkit-only` (`^src/modules/user/`
  reaches no repository file outside itself, `src/platform/` and the generated contract
  `src/api/generated/`, `src/` or not, so `config/` or `scripts/` fails too; packages, Node core
  modules and `.storybook/` stay allowed; run summary M6), with
  `user-module-storybook-from-stories-only` (only a module `*.stories.tsx` may import
  `.storybook/`, so the rest of the module builds without it; added by the #420 review,
  2026-12-10); `platform-declared-entries-only` (NFR-17, architecture §3: from `^src/` outside
  `^src/platform/` into `^src/platform/`, `pathNot` the target files of `src/platform/package.json`
  `exports`, read when the config loads, so an import of an undeclared platform file fails and no
  second copy can be bundled into the remote); fixtures in `scripts/ci/depcruise-rule-fixtures.mjs`,
  overlaps in `alsoFires` and `DOCUMENTED_SUBSET_OVERLAPS` when one co-fires;
- `CLAUDE.md` ("Architecture gate integrity"): "in 51 rules" → "in 54 rules" (three rules added;
  Story 1.1 left 51). `tests/unit/tooling/depcruise-rules.test.ts` pins the live count in
  `CLAUDE.md` (its rule-count assertion) and fails closed otherwise (readiness R7-4). Note
  (2026-12-10): the #420 review added `user-module-storybook-from-stories-only`, so after
  Story 2.23 the live count is 56, not 55, and `CLAUDE.md` says "in 56 rules";
- `scripts/ci/platform-import-specifiers.mjs` and
  `tests/unit/tooling/platform-import-specifiers.test.ts` (Story 2.4) gain the **outside rule**
  and the **key rule** (standing rule R-1, RP-21). Outside rule: a file under `src/**` outside
  `src/platform/**`, or under `.storybook/**`, imports no `@/platform`, `@/platform/…`, bare
  `@vilnacrm/platform-module` or relative path that resolves into `src/platform/`, in any of the
  nine forms R-1 lists. Key rule: every `@vilnacrm/platform-module/<k>` specifier in those files
  names a key of `src/platform/package.json` `exports`, read when the test loads. Neither rule is
  an ESLint rule: `eslint.config.mjs` is not edited by this story (R9-1);
- module `@/i18n` imports become `i18next` (the shared default instance);
- `tests/unit/config/eslint-policy.test.ts`: a module file importing `@/api/generated/graphql`
  lints clean (M6, FR-6 admits it);
- `config/di-collaborator-policy.js`: the platform entries join the public-barrel carve-out;
- `module-boundary-census.test.ts`: the KPI-3 list is empty.

**Acceptance criteria:**

1. (positive) **Given** the tree **When** `make lint-deps`, `make lint-eslint` and
   `platform-import-specifiers.test.ts` run **Then** all three report nothing, the census KPI-3
   list is empty, and `depcruise-rules.test.ts` finds "in 54 rules" in `CLAUDE.md`. Verified by:
   gates; unit.
2. (negative) **Given** a module fixture importing `src/components/x` and a platform fixture
   importing `src/routes/x` **When** the depcruise fixtures run **Then** each fails its rule and
   nothing else fires; so does a platform fixture holding
   `import type { ApolloError } from '@apollo/client'` against a stub package in the fixture's
   `node_modules/`, which `platform-is-leaf` alone fires on (G1); **and given** a shell fixture
   importing `@/platform/x` **When** `PlatformImportSpecifierValidator` checks it **Then** the
   outside rule fails it. Verified by: must-fail fixtures; `platform-import-specifiers.test.ts`.
3. (edge) **Given** a module fixture importing `@vilnacrm/ui-toolkit/ui-button` and
   `react-hook-form`
   **When** the fixtures run **Then** it passes; **and** no platform entry re-exports an
   `@injectable()` class. Verified by: corrected fixture; `di-collaborator-gate.test.ts`.
4. (negative, NFR-17) **Given** a module fixture importing a platform file that is not an `exports`
   target (for example `src/platform/di/types/registrar-source.ts`, which neither DI entry
   targets) **When** the depcruise fixtures run **Then** `platform-declared-entries-only` fires
   and nothing else does (the `./di/types` key targets the barrel `p/di/types/index.ts`, not
   `registrar-source.ts`); the corrected fixtures importing the `./di` entry file
   (`use-service.ts`) and the `./di/container` entry file (`container-provider.ts`) stay silent
   (R4-5: both are `exports` targets since Story 2.9), and so do the aggregator and a module
   `di.ts` importing the `./di/types` barrel (RP-23). Verified by: must-fail and corrected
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
7. (edge, test portability, RP-10) **Given** the three new rules build their path regexes from
   one platform-root constant **When** `depcruise-rules.test.ts` runs the fixtures of
   `platform-is-leaf` and `platform-declared-entries-only` once with the root `src/platform/` (crm
   today) and once with the root `src/` (the platform-module layout of Story 8.1) **Then** both runs
   give the same must-fail and corrected results, and a fixture tree that matches neither root
   fails the test, so a copied rule cannot pass vacuously. Verified by: unit, parameterised over
   both roots, with that must-fail case.
8. (negative, RP-21) **Given** must-fail fixture sources outside `src/platform/`, one per form and
   per banned spelling (`@/platform`, `@/platform/x`, bare `@vilnacrm/platform-module`,
   `../platform/x`), the nine forms including a plain `require('…')` call in a `.js` fixture
   (R10-8), and one per form importing `@vilnacrm/platform-module/not-a-key` **When**
   `PlatformImportSpecifierValidator` checks them **Then** the outside rule or the key rule fails
   each, naming the file, the line, the form and the rule; a `.storybook/` fixture fails the same
   way; corrected fixtures importing `@vilnacrm/platform-module/di/types` and
   `@vilnacrm/platform-module/errors` stay silent; a fixture tree with no platform file or no file
   outside it fails the vacuity guard; and the real tree passes. Verified by:
   `platform-import-specifiers.test.ts`.

After Story 8.5, `platform-is-leaf` runs in platform-module (Story 8.3), and crm keeps
`user-module-platform-toolkit-only` and `platform-declared-entries-only` re-pointed at `nm/`.

> Assumption: the shell-side half of M6 is ESLint's (Story 3.12), because the depcruise
> `options.exclude.path: '^src/api/generated/'` drops every edge into the folder. Switching it to
> `doNotFollow` was rejected: the edges would then reach `injectable-classes-no-value-imports`
> through the `*-mutation.ts` value re-exports and could need a DI-policy carve-out, a widening.

**Gates:** standing set, plus `make verify-scaffold`.

**Code facts (2026-12-09).**

- The three rules come from one builder, `config/platform-boundary-rules.js`
  (`PlatformBoundaryRuleBuilder`), which also exports the root (`src/platform/`) and the consumer
  pattern (`^(?:src|[.]storybook)/`). `.storybook/` is a consumer, so `platform-declared-entries-only`
  still has consumers under the root `src/`. `platform-is-leaf` is root-relative: its `to` is any
  resolvable, non-core module outside the root except `node_modules` (wherever the folder sits, so
  a worktree's symlinked `node_modules` counts too), with `@apollo/client` kept in. A `^src/` target
  would fire nothing under the root `src/`, so the two roots could not agree.
- AC 7 runs through `scripts/ci/cruise-platform-boundary-roots.mjs`, called from
  `depcruise-rules.test.ts`. It builds both portable rules for the roots `src/platform/` and `src/`
  and for `lib/platform/` over a `src/platform/` tree. A run is vacuous when no cruised module sits
  under its root.
- The module's `@/i18n` imports became `i18next`. The default instance has no
  `addResourceBundle` until `init` runs, and a test that never loads `src/i18n.js` would throw.
  `lazyCatalogLoader.register` therefore waits for `initialized` on an instance that is not
  initialized yet. The app is unchanged: `src/index.tsx` loads `src/i18n.js` before any route chunk.
  Three tests lost a `jest.mock('@/i18n')` that nothing imports now.
- The new rules co-fire on existing fixtures. Four fixtures moved from `src/modules/user` to
  `src/modules/orders` (`no-composition-root-cross-module-imports`, `no-cross-module-imports`,
  `no-feature-ui-to-services`), and `no-paint-path-import-di-bridge` now reaches the bridge through
  `src/platform/ui/ui-button`. The rest are documented overlaps: `platform-declared-entries-only`
  on the three direct HTTP-client fixtures, and `platform-is-leaf` on the platform-UI variants and
  `no-di-config-import-outside-composition-root/platform-bridge`.
- The DI-policy carve-out is not widened. Six platform entries hold or re-export an
  `@injectable()` class: `error-handling`, `errors/abort-error-detector`,
  `https-client/deadline-fetch-adapter`, `https-client/http-error-guard`,
  `observability/unseen-failure-reporter` and `resilience`. "Every platform entry joins the
  public-barrel carve-out" and AC 3 cannot both hold, and no logic class needs the wider
  allowlist (`lint-eslint` and `lint-deps` are clean without it). `di-collaborator-gate.test.ts`
  instead proves two things. No platform entry the allowlist admits exposes an `@injectable()`
  class. The six that do are named, so a seventh fails the test.
- The census KPI-3 list is empty because the census no longer counts `src/api/generated/` as a
  shell path, as FR-6 admits it. The `@/i18n` edge is gone.
- The specifier validator reports a `rule` (`leaf`, `outside` or `key`) on each finding. Its
  vacuity guard also fails a tree with no source file outside `src/platform/`.
- `scripts/ci/probe-di-component-gates.mjs` cruises with the full rule set. Three of its probes
  crossed the sealed boundaries and now co-fired. The auth carve-out and the two error-boundary
  probes now import a platform service entry (`src/platform/error/index.ts`) instead of
  `src/services/`. The indirect-bridge probe now goes through a component inside the user module.
- Two notifications tests read `/settings` from `USER_ROUTE_PATHS`, which breaks the isolation
  check in `tests/unit/modules/notifications/index.test.ts`. That has been red since `08c80497b`.
  They now read `PLATFORM_ROUTE_PATHS.settings` from `@vilnacrm/platform-module/routes`.
- (2026-12-10) The outside rule now also gates `tests/`, minus `tests/unit/tooling/` and any
  `platform` folder under `tests/` (R-1 tests rule). It also reads the module argument of
  `jest.mock`, `jest.doMock`, `jest.unmock`, `jest.dontMock`, `jest.setMock`,
  `jest.createMockFromModule`, `jest.requireActual` and `jest.requireMock`
  (`JEST_MODULE_CALLS` in `scripts/ci/import-specifier-classifier.mjs`): eight calls that make
  one tenth form beside R-1's nine, used by tests. Tests that needed platform internals were
  rewritten rather than given new keys:
  - `SessionStore` and `SessionSignOutHandler` take the new `SessionRenewal` interface, exported
    from `./session/types`. A test builds its own session from `./session`, the
    `./session/sandbox-demo-restore-source` key and `tests/utils/session-fixtures.ts`.
  - Tests sign out through the `./session/use-sign-out` hook (`tests/utils/sign-out-session.ts`).
    The platform-timer and "no renewer means refused" cases moved to
    `tests/integration/platform/features/session/`.
  - The infrastructure composition-root test moved under `tests/unit/platform/lib/`. Its
    user-module Apollo half is now `tests/unit/config/user-module-observability-wiring.test.ts`.
  - The Sentry event type comes from `@sentry/react`. The security signal is matched by name, and
    the two-factor test spies the reporter it resolves by its token.

### Story 2.22: Bring the platform halves of federation into the staging folder

As a shell or remote developer,
I want the platform code that federation needs to exist in `p/` before the platform leaves crm,
so that Epic 3 edits only crm-side code against the installed package, and nothing has to be added
to `src/platform/` after Story 8.1 extracts it (RP-6, phase A).

**Dependency:** dependent on 2.21.

**FRs/NFRs:** FR-2, FR-16, FR-26, FR-27, FR-28, FR-31 (platform halves; AD-6, AD-10, AD-13);
NFR-13, NFR-17. The PRD's platform-package requirement (prd:186-189) names this story, but these
halves trace under the requirements listed above, so it is deliberately left off this line
(readiness R7-minor, R8-4). Carries the #417 wave-start check (RP-15): it edits the
runtime-config layer.

**Files** (moved forward from Stories 3.2, 3.3, 3.9 and 3.13; those stories keep the crm halves):

- `p/runtime-config/app-config-schema.ts` (`remotes` is an optional strict object
  `{ user: ManifestPath }`) and `p/runtime-config/app-config-source.ts` (`remotePath('user')` by
  `split('/')` and one per-segment pattern at star height 1); new
  `p/runtime-config/remote-path-cases.json`, the one fixture table the three layers read, exported
  as `./runtime-config/remote-path-cases` so the unit and bats tests of crm's render script (Story
  3.2) and `user-module` read the same rows from the installed package; the render itself never
  reads them at start (MISSED-5). `notificationEventsUrl` stays in this schema (RP-2);
- new `p/reliability/remote-load-error.ts` (`RemoteLoadError`, strategy `reload`, messageKey
  `error_boundary.chunk_load`, `cause`), accepted by `recoverableErrorGuard`, and exported as the
  code key `./reliability/remote-load-error` (RP-23, R10-2): Story 3.3's crm-side
  `RemoteModuleLoader` imports it from outside `p/`, the key rule (Story 2.21) is on from W20, and
  `./reliability` targets `chunk-retry-loader.ts`. Like every code key it becomes a share key in
  Story 3.1 (MISSED-6);
- `p/di/container-provider.ts`: a failed named source other than `shell` rejects with
  `RemoteLoadError` (the mapping Story 3.9 used to add);
- the platform catalogs `p/ui/{error-boundary,route-fallback,ui-footer}/i18n/{en,uk}.json` become
  package files: `p/package.json` gains `./ui/error-boundary/i18n/*.json`,
  `./ui/route-fallback/i18n/*.json` and `./ui/ui-footer/i18n/*.json` (G15) in `exports`, three
  keys with one `*` each, because Node,
  TypeScript (`hasOneAsterisk`, `node_modules/typescript/lib/typescript.js:46035-46038`) and the
  Jest 30 resolver treat only a key with exactly one `*` as a pattern, so a two-`*` key such as
  `./ui/*/i18n/*.json` would match nothing. After Story 8.5 the crm generator and parity gate read
  them from `nm/` (Story 8.5 owns that switch, readiness R7 M-3);
- `p/package.json` `exports` (R-4) gains the five keys above: the code key
  `./reliability/remote-load-error`, and the data keys `./runtime-config/remote-path-cases` and the
  three one-`*` catalog keys, with their alias rows in the four configs of Story 2.1 (MISSED-1):
  `tsconfig.paths.json` gets a static exact entry for each exact key and a one-`*` entry for each
  catalog key; `jest.config.ts` generates the same five as `^…$` regexes; `rsbuild.config.ts` and
  `.storybook/main.ts` generate each exact key with `$` and expand each catalog key to its `en`
  and `uk` files (Story 2.1). Only the four data keys are not code entries, so Story 3.1 never
  makes them share keys (MISSED-6);
- the unit tests under `tests/unit/platform/{runtime-config,
reliability,di}/` and `tests/unit/scripts/localization-generator.test.js` (catalog source path).
- **if #417 S18.3 is on `main` at this wave or a rebase before W27 (RP-30, RP-34):**
  `flagsEndpoint` joins the runtime-config schema (the `z.strictObject`) with the same `HttpUrl`
  as the other URL keys, so the three layers still accept one set; `userServiceK8sExposure` joins
  the `FeatureFlag` union and the defaults in `feature-flag-service.ts`; the provider factory, the
  latch and `waitForFlag` move to a `flags/` folder of the runtime-config area behind the new key
  `./runtime-config/flags`, with its token in `./runtime-config/tokens`, its types in
  `./runtime-config/types` and the alias rows of Story 2.1; `eslint.config.mjs` bans
  `@openfeature/*` under `src/modules/user/**` with a must-fail fixture in
  `scripts/ci/eslint-gate-fixtures.mjs`; `tests/unit/tooling/runtime-config-contract.test.ts`
  covers the new flag in all four places. The folder is `p/runtime-config/` (with
  `p/runtime-config/flags/`) before Story 2.23 and `p/config/runtime-config/` (with
  `p/config/runtime-config/flags/`) from it; the keys are the same in both layouts (RP-37). From
  W27 the same additions are platform-module releases followed by a crm bump that edits
  `public/index.html`, `.env.example` and compose (RP-30).

**Acceptance criteria:**

1. (positive) **Given** `/remotes/user/0.3.0-gabc1234/mf-manifest.json` or `…/1.2.3-rc.1/…` **When**
   the schema and `remotePath('user')` validate it **Then** both pass and the path is returned
   unchanged. Verified by: unit, driven by `remote-path-cases.json`.
2. (negative) **Given** an absolute URL, another prefix, `..`, a query, a fragment, `latest`, a
   double slash or a missing version **When** the schema and the boot read validate it **Then**
   each rejects, from the same rows; a block with no `remotes` is valid. Verified by: unit;
   `make lint-eslint` (`security/detect-unsafe-regex`).
3. (negative) **Given** a `ContainerProvider` with a `user` source that rejects **When**
   `load('shell')` and `load('user')` run **Then** `load('shell')` resolves and `load('user')`
   rejects with `RemoteLoadError`, which `recoveryStrategyDetector.classify` maps to `reload`, and
   no new i18n key exists. Verified by: unit; `make lint-i18n`.
4. (edge) **Given** `p/package.json` **When** the tooling test resolves every new `exports` target
   **Then** each names an existing file, the catalog targets parse as JSON objects with equal
   `en` and `uk` key sets, and no key holds more than one `*`; a fixture copy with a two-`*` key
   fails naming it; **and** each of the four configs carries the five new keys' alias rows in
   the form Story 2.1 gives its tool, the one-`*` keys expanded for rspack and Storybook, with
   `./reliability/remote-load-error` resolving to its own file and not through `./reliability`.
   Verified by: `platform-specifier.test.ts`.
5. (edge) The #417 wave-start check (Epic 2 intro, RP-15).
6. (negative, RP-34, only when S18.3 has landed) **Given** a fixture module file importing
   `@openfeature/web-sdk`, and a remote file calling `setProvider` **When** `make lint-eslint`
   runs **Then** both fail; a module file reading a flag through the platform token passes; a
   block with `flagsEndpoint` set to a `mailto:` value fails in all three layers. Verified by:
   `eslint-gate-fixtures.test.ts`; unit; bats.

> Assumption: the shared fixture table is a package export rather than a crm test fixture, so the
> tests of the render layer in crm and of the browser layer in platform-module read one set of rows
> across the repository split.

**Gates:** standing set.

**Code facts (2026-12-09).**

- `AppConfigSource` already held ten functions, the metrics limit. `isHttpUrl` and the new
  remote-path rule therefore live in `p/runtime-config/app-config-value-guard.ts`
  (`AppConfigValueGuard`), which the zod schema and `appConfigSource.remotePath` share.
  `isRecord` stays private in the source, because a public `Record` predicate fails TB-1.
- No single version pattern is used. A pattern with an optional prerelease that cannot end in a
  dot nests a quantifier, and `security/detect-unsafe-regex` failed it. The path must start with
  `/remotes/<name>/` and end with `/mf-manifest.json`; the version between them splits on every
  `-`, its first part must be three numbers and each later part dot-separated letters and digits,
  each segment tested on its own (`/^\d+$/`, `/^[0-9A-Za-z]+$/`). The review of 2026-12-09
  replaced a first version that sliced at the first `-` and defaulted a missing segment to `''`:
  two of its mutants were equivalent and five were not killed by the table.
- `remote-path-cases.json` holds `remote`, five `valid` paths and twenty-seven `invalid` rows of
  `{ reason, value }`, enough to kill every level-1 regex, logic and method mutant of the guard
  (each applied by hand on 2026-12-09). No type is exported for it: TypeScript types the JSON
  import, and a named type would need a cast.
- `AppConfig.freeze` also freezes `remotes`. `runtime-config-contract.test.ts` keeps `remotes`
  out of the URL settings it holds the renderer to, because Story 3.2 writes it.
- The four data keys are not code. Two tests that walk every `exports` key now skip a target
  that is not `.ts` or `.tsx`: the census rule that every `./ui/*` key has a shell importer, and
  the DI gate's injectable-entry check. The specifier validator's key rule matches a one-`*` key
  by its prefix and suffix, so `…/i18n/en.json` passes and `…/i18n/en.yaml` fails.
- The `./ui/*` key count in `platform-specifier.test.ts` counts code keys (23).
- S18.3 was still open on 2026-12-09, so AC 6 (`flagsEndpoint`, OpenFeature) did not apply.

### Story 2.23: Reshape the platform staging folder to the module shape

This story was added on 2026-12-09 (owner decision O5, RP-37). The package
`@vilnacrm/platform-module` and its repository `VilnaCRM-Org/platform-module` stay (O3; O6,
2026-12-10, supersedes only the names O5 used); what changes is the inside of `src/platform/`.

As a platform or remote developer,
I want `src/platform/` laid out like a crm module, under the same shape rules, generator and
must-fail fixtures as `src/modules/user`,
so that the package Story 8.1 extracts is governed by one shape, and its key names are final
before Story 8.1 freezes them and Story 3.1 builds the share map from them.

**Dependency:** dependent on 2.22. Alone in wave W22: it edits `config/di-collaborator-policy.js`,
the Makefile and `make-target-coverage.tsv`, which Story 2.24 also edits, and it changes
`config/module-shape.json`, which Story 2.24 packs, so the two never share a wave. It starts from
a clean tree after Story 2.22 is committed. Stories 2.16–2.22 keep their text and land their
new platform files at the old paths; this story moves them with their area.

**FRs/NFRs:** FR-1, FR-53 (the shape half: platform-module inherits the module shape rules, RP-10);
NFR-4, NFR-5, NFR-10, NFR-19. Carries the #417 wave-start check (RP-15, RP-30): it moves the
runtime-config and env folders.

**Target layout** (architecture §4 holds the full tree, the key → target table and the
translation table from the old `p/` paths):

- root: `p/package.json`, the `exports` map and the public API, still with no `"."` key, and
  `p/README.md`, the key → target table; no `index.ts`;
- `config/`: `zod.ts`, `env/` and `runtime-config/` (Story 2.22's `remote-path-cases.json`
  included);
- `lib/<area>/`: `api-errors` (the class half of `errors/`), `error-handling` (← `error/`),
  `error-reporting`, `https-client`, `resilience`, `observability`, `security-events`,
  `locale-formatter`, `locale-catalog`, `reliability` (Story 2.22's `remote-load-error.ts`
  included), `routing` (← `routes/`), `di` (`container-provider.ts`) and `theme` (← `ui/theme/`
  and `ui/ui-color-theme/`);
- `utils/`: `error-parsing` (the `ERROR_UTILS_TOKENS` half of `errors/`, which stays with its
  registrar and is never split from it) and `live-region`;
- `hooks/`: `use-page-title.ts`, `use-arrival-focus.ts`, `use-focus-on-mount.ts` and
  `use-service.ts` (← `di/`);
- `components/` (← `ui/`, folder names kept, Story 2.19's `ui-footer/` and `ui-shell-content/`
  included) with `components/types/<component>`, as `u/components/types/` does;
- `features/`: `session/`, `notification-outlet/` (← `notifications/`,
  `hooks/use-notifications.ts`, `hooks/types/` and `ui/notification-outlet/`; the folder name
  never reads as `src/modules/notifications`, and the keys stay `./notifications*`) and
  `connectivity/`, each using only feature-allowed folders;
- `types/<area>/` for the lib, config and utils areas; module-level `store/` and `transformers/`
  are allowed and stay empty, with no placeholder file;
- tests mirror the tree: `tests/unit/platform/{config,lib/<area>,utils/<area>,hooks}`,
  `tests/unit/platform/components/<x>` and `tests/unit/platform/features/<f>/<layer>`, and
  `tests/integration/platform/{lib/<area>,helpers}` (integration `utils/` → `helpers/`, with
  `platform-test-container.ts`).

All 22 current top-level folders are placed. Four boundary differences from a module are recorded
in ADR-008: an `exports` map instead of an index barrel; per-area `di.ts` registrars, because the
shell aggregator orders them and the per-area tokens are the injection API; features that are
infrastructure slices without routes; and empty module-level `store/` and `transformers/`.

**Files:**

- `config/module-shape.json`: a `platform` block,
  `{ "root": "src/platform", "testsRoots": ["tests/unit/platform", "tests/integration/platform"] }`,
  the RP-10 root constant (Story 8.1's overlay copy sets `"src"` and
  `["tests/unit", "tests/integration"]`); `tests.moduleAllowedFolders` widened by `config`,
  `hooks` and `utils`, a reviewed shape change that the platform mirror and today's `u/hooks` and
  `u/config` need, not a relaxation; `module-shape.test.ts` keeps the single-copy rule and pins
  the block;
- `.dependency-cruiser.js`:
  - one capture constant, `MODULE_ROOT = '(src/modules/[^/]+|src/platform)'`, built from
    `config/module-shape.json`;
  - eleven intra-module rules rewritten in place, `^${MODULE_ROOT}/…` in `from` and `^$1/…` in
    `to`: `module-allowed-folders`, `feature-allowed-folders`, `no-lib-to-features`,
    `no-cross-feature-imports`, `no-feature-internal-imports`, `feature-hooks-file-convention`,
    `no-components-to-repositories`, `no-components-to-store`, `no-store-to-feature-ui`,
    `tests-module-allowed-folders` and `tests-feature-allowed-folders`;
  - `no-cross-module-imports`, `no-module-internal-imports`,
    `no-composition-root-cross-module-imports` and `no-components-import-modules` stay scoped to
    `src/modules` only; the platform's outside boundary stays Story 2.21's `platform-is-leaf`,
    `platform-declared-entries-only` and the key rule;
  - one new platform-only rule, `platform-shared-layers-no-feature-import`, from
    `^<root>/(config|lib|utils|hooks|components|types|store|transformers)/` to
    `^<root>/features/`: platform features are reached only through `exports` keys;
  - the path constants, rewritten in the commit that moves their area: `DI_COMPOSITION_ROOTS` →
    `^src/platform/(?:config|lib|utils)/[^/]+/di[.]ts$`; `PLATFORM_SERVICES` → the seven `lib/`
    service areas plus `utils/error-parsing`; the `from` list of `no-shared-ui-to-http-client` →
    `lib/{reliability,locale-catalog,routing,theme,di}`, `utils/live-region`, `hooks`,
    `components` and `features`; the `use-service` rules → `^src/platform/hooks/use-service[.]ts$`;
    the `ui` and `ui/theme` exemptions → `components/` and `lib/theme/`;
- `CLAUDE.md` ("Architecture gate integrity"): "in 54 rules" → "in 55 rules";
  `depcruise-rules.test.ts` pins the count. Note (2026-12-10): the #420 review added
  `user-module-storybook-from-stories-only` (Story 2.21), so the live count is now 56;
- `scripts/ci/depcruise-rule-fixtures.mjs`: every parameterised rule gains a must-fail row rooted
  at `src/platform/` and a corrected row, parameterised over both roots as Story 2.21 AC 7 does;
  the new rule gets a must-fail and a corrected fixture; its co-firing with `no-lib-to-features`
  and `no-feature-internal-imports` goes into both `alsoFires` and `DOCUMENTED_SUBSET_OVERLAPS`,
  as two reviewed edits;
- `config/di-collaborator-policy.js`: the 31 platform strings rewritten; `LOGIC_SOURCE_GLOBS`
  names the `lib/` service areas plus `utils/error-parsing`, and gains
  `src/platform/features/*/{stores,utils,transformers}/**`, the user module's feature scope, so
  the three platform features are gated for the first time. A container-free paint-path
  singleton the new glob reaches (`session-store.ts`, and any session handler the paint path
  needs) gets an `EXEMPT_RENDER_PATH_FILES` entry with its reason; any other finding is fixed by
  injection, not exemption;
- `eslint.config.mjs` (its 18 platform lines: the env block, the raw-Intl lift for
  `lib/locale-formatter`, the type-only blocks, the ui-toolkit seams and `import/internal-regex`)
  and `scripts/ci/eslint-gate-fixtures.mjs`: paths rewritten;
- `p/package.json` `exports`, `tsconfig.paths.json` and the generated aliases of
  `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts` (Story 2.1): every target
  re-pointed, plus the eight renames of "Platform `exports` keys" above; the importers of the
  renamed keys (about 80 files, about 109 counted per key) rewritten mechanically, and no other
  importer changes;
- `tests/unit/tooling/platform-specifier.test.ts` gains three rows, each with must-fail fixtures:
  - key form: a key is `./<area>` or `./<area>/<member>`, a type key is `./<area>/types`, and no
    key starts with `./types/` (must-fail keys `./types/x` and `./error/x`);
  - target shape: every target's first segment is in `module.allowedFolders`, and every
    `features/<f>/` target's next segment is in `feature.allowedFolders` (must-fail target
    `misc/x.ts`);
  - README table: the key → target table in `p/README.md` equals the `exports` map;
- `plopfile.ts` and new `scripts/templates/platform/`:
  - `make new-platform-area area=<a> layer=lib|utils|config` emits `<layer>/<a>/index.ts`, an
    optional `di.ts` and `tokens.ts` (a `ModuleRegistrar`), `types/<a>/index.ts` and the test
    mirror;
  - `make new-platform-feature feature=<f>` emits only feature-allowed folders;
  - both print the `exports` line, the `tsconfig.paths.json` line and the shell aggregator line
    and never rewrite them, the order-sensitive-line policy `make new-module` follows;
  - `make verify-scaffold` generates a throwaway area and feature, applies the printed lines to a
    temporary copy, runs `lint-deps`, `lint-tsc`, `lint-eslint`, `lint-dup`, `lint-metrics` and
    `platform-specifier.test.ts`, deletes them, and byte-checks that `p/package.json` and
    `tsconfig.paths.json` are restored;
  - the Makefile, two rows in `tests/bats/make-target-coverage.tsv` and `docs/scaffolding.md`;
- the moved tests, and the tooling tests that read platform paths as text, re-pointed (R-2);
- docs (R-3): `p/README.md` (the key table), `CLAUDE.md` (rule count, paths, the module-shape
  section), `AGENTS.md`, `.github/copilot-instructions.md`, `CONTRIBUTING.md`, `SECURITY.md`,
  `docs/{state-architecture,feature-flags,ui-toolkit}.md`, the env and runtime-config READMEs and
  the architecture skill.

Unchanged: `collectCoverageFrom`, `scripts/ci/mutation-scope.mjs`, `tsconfig.stryker.json`,
`.jscpd.json`, `lint-metrics` and `lint-i18n` already cover `src/**`. No threshold moves, so the
gate ratchet stays silent.

**Commit series.** Per-area green commits, never one large commit. Each is green under
`lint-tsc`, `lint-deps`, `lint-eslint` and the related Jest files, run one at a time at
`--maxWorkers=2`. Each move is a `git mv` with only import-line edits, so rename detection and
`git log --follow` survive.

1. The `config/module-shape.json` platform block, the `tests.moduleAllowedFolders` widening and
   the `module-shape.test.ts` rows. No enforcement yet. With `hooks` admitted, the tests of the
   five hooks Story 2.11 moved to `u/hooks/` (`tests/unit/hooks/use-connectivity.test.ts` among
   them) move from `tests/unit/hooks/` to `tests/unit/modules/user/hooks/` (R-1).
2. The error tangle: `errors/` → `lib/api-errors/` and `utils/error-parsing/`; `error/` →
   `lib/error-handling/`; `error-reporting/` → `lib/error-reporting/`; the error types →
   `types/{api-errors,error-parsing,error-handling,error-reporting}/`. The key renames
   `./errors` → `./api-errors`, `./errors/*` → `./error-parsing/*` and `./error/*` →
   `./error-handling/*`, plus the new `./error-parsing/types`. Importers rewritten;
   `tsconfig.paths.json`, `exports` and the depcruise, DI-policy and ESLint path constants of
   these areas updated; their tests moved.
3. One commit per area, each rewriting that area's gate paths and moving its tests to the
   mirror: `https-client`, `resilience`, `observability` (the two observability type keys
   merged), `security-events` (`./types/security-events` → `./security-events/types`), the
   `https-client` types key, `locale-formatter`, `locale-catalog`, `reliability`, `routes` →
   `lib/routing`, `di/container-provider.ts` → `lib/di`, and `ui/theme` with `ui/ui-color-theme`
   → `lib/theme`; then `env` and `runtime-config` → `config/`; then `live-region` → `utils/` and
   `use-service.ts` → `hooks/`; then `ui/*` → `components/*` with `components/types/*`. The
   integration `utils/` folder becomes `helpers/` in the commit that first moves an integration
   test.
4. Feature commits: `session` → `features/session/{stores,hooks,utils,transformers,types}`;
   `notifications`, `hooks/use-notifications.ts`, `hooks/types/` and `ui/notification-outlet/` →
   `features/notification-outlet/` (`./hooks/types` folded into `./notifications/types`);
   `connectivity` → `features/connectivity/`. The platform feature glob joins
   `LOGIC_SOURCE_GLOBS` here, with its stated exemptions or an injection.
5. Enforcement: the parameterised rules, `platform-shared-layers-no-feature-import`, the
   platform-root fixture rows and overlaps, and the three `platform-specifier.test.ts` rows.
6. Generator: the platform generators and templates, the `verify-scaffold` extension with the
   byte restore, the bats rows and `docs/scaffolding.md`.
7. Docs: the list above; `make lint-doc-links` catches a stale relative link.

> Assumption: the incremental mutation run after this story is near-cold for the whole platform
> scope, because every file moves. If a shard nears the 15-minute kill switch, the shard count
> is raised, never the timeout (mutation testing scope, CLAUDE.md).

**Acceptance criteria:**

1. (positive) **Given** the reshaped tree **When** `make lint-deps` runs with the eleven
   parameterised rules and `platform-shared-layers-no-feature-import` **Then** it reports zero
   violations, and `depcruise-rules.test.ts` finds "in 55 rules" in `CLAUDE.md`. Verified by:
   `make lint-deps`; CI `dependency cruiser`; unit.
2. (negative) **Given**, for each parameterised rule, a must-fail fixture rooted at
   `src/modules/<m>/` and one rooted at `src/platform/`, and for the new rule a platform `lib/`
   file importing a `features/` file **When** the depcruise fixtures run **Then** each fails its
   rule and nothing undeclared co-fires, the corrected rows stay silent, and a fixture tree that
   matches neither root fails the test. Verified by: `depcruise-rules.test.ts`, parameterised over
   both roots.
3. (negative) **Given** a fixture `exports` map holding `./types/x`, one holding `./error/x`, one
   whose target is `misc/x.ts`, one whose target is `features/session/misc/x.ts`, and a
   `p/README.md` table that lacks a key **When** `platform-specifier.test.ts` runs **Then** the
   key-form, target-shape and README-table rows each fail naming the key or the target, and the
   real map passes all three. Verified by: unit must-fail fixtures.
4. (edge) **Given** `scripts/ci/print-eslint-policy-config.mjs` run before the first move and
   after the last, for one file of every moved kind (a `lib/` `.ts`, a `config/` `.ts`, a
   `hooks/use-*.ts`, a component `.tsx`, a feature store, util and transformer, a types file and a
   story) **When** the two outputs are diffed **Then** no file lost a rule or a selector; the diff
   is attached to the pull request, and `eslint-policy.test.ts` and the #189 rot guard stay
   green. Verified by: the attached diff; unit.
5. (positive) **Given** `LOGIC_SOURCE_GLOBS` with the platform feature glob **When**
   `di-collaborator-gate.test.ts` and `make lint` run **Then** both pass, the stale-entry and
   two-layer-agreement checks stay green, and every new `EXEMPT_RENDER_PATH_FILES` entry states
   its reason. Verified by: unit; gate.
6. (edge) **Given** this story's diff **When** it is filtered to import lines outside
   `src/platform/` **Then** the only changed specifiers are the renamed keys, and every other
   `@vilnacrm/platform-module/<key>` import is byte-identical. Verified by: the filtered diff in the
   pull-request note; `platform-import-specifiers.test.ts` (key rule).
7. (edge, NFR-10) **Given** the production build before and after this story **When**
   `bundle size` compares them **Then** no entry or chunk changes beyond noise, and every
   `webpackChunkName` chunk keeps its name. Verified by: CI `bundle size`.
8. (positive) **Given** `make verify-scaffold` **When** it generates a throwaway platform area and
   feature, applies the printed lines to a temporary copy and runs the gates **Then** they pass,
   and after the cleanup `p/package.json` and `tsconfig.paths.json` equal their bytes from before
   the run; a run that leaves either file changed fails. Verified by: `make verify-scaffold`;
   bats.
9. (edge) **Given** a sample moved file, `p/lib/api-errors/api-error.ts` **When**
   `git log --follow` runs on it **Then** it lists the commits from before the move. Verified by:
   the command output in the pull-request note.
10. (edge) The #417 wave-start check (Epic 2 intro, RP-15, RP-30). A #417 file re-homed into
    `p/runtime-config/` or `p/env/` before this story moves with its area to
    `p/config/runtime-config/` or `p/config/env/`, and its key is unchanged.

**Code facts (2026-12-09).**

- The platform feature glob reached three container-free singletons the paint path or a
  container-free page needs, and each got an `EXEMPT_RENDER_PATH_FILES` entry with its reason:
  `features/session/stores/session-store.ts` (seeded before the first render),
  `features/session/utils/sandbox-demo-restore-source.ts` (read by the seed) and
  `features/session/utils/session-sign-out-handler.ts` (`ProtectedRoute` signs out without the
  container). The notification outlet's `stores/notification-outlet-actions.ts` and
  `utils/notification-raise-builder.ts` got entries for the same reason: a page raises an outcome
  through `useNotifications` without loading the container. `BrowserConnectivityAdapter` needed
  none. Injection would have moved the singletons onto the container the paint path must not load.
- The outlet's `use-notification-announcement.ts` went to `features/notification-outlet/hooks/`,
  the outlet component to `components/notification-outlet/`, and its props type to
  `types/components/notification-outlet.ts`, the user module's `types/components/` form.
  `notifications-port.ts` now imports its sibling type files instead of the
  `./notifications/types` barrel it joins, which would be a cycle.
- The two shared-component depcruise rules and the `no-shared-ui-to-http-client` from-list cover a
  platform feature's `components/` (`features/[^/]+/components/`), because the outlet component
  left `ui/`.
- The root-parameterised cases live in `depcruise-rule-fixtures.mjs` as `moduleRootCases`, run by
  `scripts/ci/cruise-module-root-fixtures.mjs` under `src/modules/orders/`, `src/platform/` and a
  mismatched `src/elsewhere/` root; the co-firing differs per root (the user-module store is under
  the DI gate, the platform shared layers under the new rule), so the test pins both tables.
  The `platform-is-leaf` fixtures moved from the bare `src/platform/thing/` to `lib/`, which the
  parameterised `module-allowed-folders` now rejects.
- Key form: an area is a `config/`, `lib/`, `utils/` or `features/` folder name, the `config` or
  `hooks` layer, or a kept area name (`ui`, `locale`, `routes`, `notifications`); `./ui/<component>`
  counts as the area of the `./ui/*/types` keys.
- The README key table has one heading per target folder, each row giving the target relative to
  that folder: the longest key and target do not fit one 100-column table row.
- The generators print a README row as well as the `exports`, `tsconfig.paths.json` and aggregator
  lines, because the README-table row of `platform-specifier.test.ts` would otherwise fail the
  verify run. `verify-scaffold` applies the first three through `scripts/ci/apply-platform-scaffold.ts`
  and byte-checks `src/platform/README.md` too; it prints but does not apply the aggregator line,
  so the shell's registrar set never changes. The feature generator adds a `./<f>/store` key.
- The architecture skill under `.claude/skills/` was not edited: the loop does not stage that
  folder.

**Gates:** standing set, plus `make verify-scaffold`.

### Story 2.24: Publish the gate-policy pack and split the DI policy

This is the old Story 5.4, moved forward so the pack exists before platform-module is created
(RP-6, RP-10).

As a platform-module or `user-module` maintainer,
I want crm to publish one pack of gate policies and a checker that fails when a copy drifts,
so that both new repositories run the same gates at the same thresholds (AD-15, RP-10).

**Dependency:** dependent on 2.23. It lands in wave W23, one wave after the reshape, so the pack
carries the reshaped module shape.

**FRs/NFRs:** FR-36, FR-53; NFR-1, NFR-2, NFR-19.

**Files** (the one list, from architecture §12, plus the RP-10 additions):

- Makefile `pack-gate-policies` (the one target name) builds `crm-gate-policies-<version>.tgz` and
  its sha256 list with two parts:
  - **(a) byte for byte:** `config/module-shape.json` without its `platform` block (below),
    `config/class-naming-policy.js`, `config/metrics-policy.json`, `config/performance-budget.json`,
    `config/browser-support.json` (RP-10), `.markdownlint.yaml`,
    `config/gate-thresholds.manifest.json`, the rules half of the DI collaborator policy, the
    path-parameterised builder of the paint-path DI-bridge reach rule
    (`no-paint-path-import-di-bridge`, RP-10),
    `scripts/ci/gate-ratchet/{extractors,load-extractors,snapshot,compare,extract-cli}.mjs` and
    `scripts/ci/check-gate-copies.mjs`. Story 3.1 adds `config/federation-shared.mjs` to this list
    when it creates the file;
  - **(b) extracted values:** `pack-manifest.json`, the gate-ratchet snapshot of every file
    `config/gate-thresholds.manifest.json` guards (both `lighthouserc` files, `stryker.config.mjs`,
    `jest.config.ts` per environment, `config/metrics-policy.json`, `.jscpd.json`,
    `config/performance-budget.json`, `tsconfig.json`, `tests/load/config.json.dist`,
    `tests/load/utils/thresholds-builder.js`, the manifest itself), each entry with a `scope`, and
    a resolved-severity ESLint snapshot produced by `scripts/ci/print-eslint-policy-config.mjs`,
    compared with no downgrade allowed (RP-10). `scope: "crm"` marks the items not compared (k6
    endpoints `homepage` and `errorPages`; Jest inclusions `scripts/localization-generator.js` and
    `scripts/ci/ui-toolkit/**`);
  - `pack-manifest.json` names its consumers, `platform-module` and `user-module`, and the scopes
    each one skips; `check-gate-copies.mjs --consumer <name>` applies that consumer's list;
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
  `check-gate-copies.mjs` drops every numeric key and set item marked `scope: "crm"` (or skipped by
  the named consumer) from both snapshots **before** the call; `compare.mjs` is not edited;
- the crm release attaches the pack (`autorelease.yml`); until crm's first release after merge
  publishes it, consumers pin the pack to the PR #420 head SHA and its digests (RP-10);
  `make-target-coverage.tsv`; bats.

`eslint.config.mjs`, `config/docs-policy.json` and `.prettierrc` stay out as files: they name
repository-specific paths. The ESLint half travels as the resolved-severity snapshot in (b).

After Story 2.23 (RP-37), `config/module-shape.json` carries the `platform` block, whose root is a
repository path: `src/platform` in crm, `src` in the Story 8.1 overlay copy, and none in
`user-module`. Each repository owns the block, as it owns `config/di-collaborator-paths.js`
(architecture §12). `pack-gate-policies` packs the file without the `platform` key, and
`check-gate-copies.mjs` drops that key from the local file too, then digests the rest of both in
one canonical form (keys sorted, no whitespace), so every other key and value is still compared
exactly. `pack-manifest.json` names the consumer that must carry the block (`platform-module`) and
the one that must not (`user-module`), and the checker fails either mismatch; Story 8.1's AC pins
the overlay value. The paths half of the DI policy holds the reshaped platform globs,
`src/platform/features/*/{stores,utils,transformers}/**` included.

The parameterised dependency-cruiser rules and the platform generators are not in the pack: they
live in `.dependency-cruiser.js` and `plopfile.ts`, which name repository paths and stay out like
`eslint.config.mjs`. They reach platform-module through Story 8.1's keep-list and Story 8.3's
overlay, which runs the rules with the root `src`. `user-module` gets the packed module shape
without the block, runs its own module rules (Story 6.2) and gets no platform rule or generator,
because it has no platform tree.

> Assumption: the DI policy is not repository-agnostic, so a byte copy would fail `user-module`'s
> `di-collaborator-gate.test.ts` on stale crm paths; splitting the paths out keeps the rules equal
> and lets each repository own its own carve-outs.
> Assumption: the ratchet scripts travel in (a) so both consumers compare with crm's exact code.
> Assumption: the paint-path DI-bridge rule travels as a builder that takes the repository's paths,
> so platform-module keeps the intra-package half of the reach rule (critique G1).

**Acceptance criteria:**

1. (positive) **Given** the pack **When** `check-gate-copies --consumer platform-module` and
   `--consumer user-module` run against unmodified (a) copies and (b) files equal to the pack
   **Then** both pass. Verified by: unit.
2. (negative) **Given** an (a) copy with any byte changed or deleted, or a (b) file with a relaxed
   threshold, a grown exclusion set, a shrunk strictness set, or an ESLint rule resolved one
   severity lower **When** the checker runs **Then** it fails naming the file and key. Verified by:
   unit must-fail fixtures.
3. (edge) **Given** a (b) file stricter than the pack (a higher floor, a lower ceiling, a rule
   raised from `warn` to `error`) **When** the checker runs **Then** it passes, because
   `compareSnapshots` flags only a weaker value; an (a) copy that differs at all is still drift.
   Verified by: unit.
4. (edge) **Given** the split DI policy **When** `di-collaborator-gate.test.ts` and `make lint`
   run **Then** both pass with the same carve-outs as before the split. Verified by: unit; gate.
5. (edge, R2-11) **Given** a pack and a local snapshot that differ only in a `scope: "crm"` key or
   set item **When** the checker runs **Then** it passes; the same difference on an unscoped key
   fails, and an unknown `--consumer` value fails closed. Verified by: unit.
6. (negative, R2-12, R3-6) **Given** the rules half **When** a unit test reads its text **Then** it
   holds no `src/` path, glob or regex literal and no alias literal (`@/`, `@auth`, `@/modules`);
   a fixture copy with `src/services/**` in it fails, and so does one with `^@auth/repositories/`.
   Verified by: unit.
7. (negative, RP-10, G2) **Given** the tooling tests that read platform-bound paths as text
   (`paint-path-graph`, `runtime-config-contract`, `security-instrumentation`,
   `state-architecture-contract`, `auth-runtime-deps`, `di-collaborator-gate` and the `storybook-*`
   tooling tests) **When** each runs **Then** it first asserts every path it reads exists and is
   non-empty, and the pack's `pack-manifest.json` lists each one with the platform-module
   counterpart Story 8.3 adds. Verified by: unit, with a must-fail case per test that points one
   path at a missing file.
8. (negative, RP-37) **Given** `config/module-shape.json` **When** the checker runs **Then** a
   `platform-module` copy that differs from the pack only in its `platform` block passes; a copy
   that differs in any other key or value fails; a `platform-module` copy with no `platform` block
   and a `user-module` copy with one each fail; and `pack-gate-policies` fails when its packed copy
   still holds a `platform` key. Verified by: unit must-fail fixtures.

**Gates:** standing set, plus `bats testing` and CI `workflow security` (the `autorelease.yml`
edit).

**Code facts (2026-12-10).**

- The rules half keeps every carve-out and target kind: the same 7 exemption kinds and 11 target
  kinds with the same ids and regex paths. Its file-kind globs went root-free (`src/**/types.ts`
  became `**/types.ts`); ESLint applies them inside blocks already scoped to `src`, so they match
  the same files. Two `reason` texts no longer spell out a path.
- The packer is `scripts/ci/pack-gate-policies.mjs` (`GatePolicyPacker`, crm only). The checker
  module also holds the shared digest, snapshot, ESLint-severity and scope classes, so the copy in
  (a) runs on its own. The ESLint snapshot becomes one more ratchet snapshot, keyed
  `<sample>::<rule>` with direction `min`, so `compareSnapshots` reports a downgrade unchanged.
  The checker reads a consumer's severities through the ESLint API for the pack's samples, or
  from `--eslint-snapshot`.
- The spec gives each entry a `scope` without naming the scopes. Entries are `shared` or `app`
  (both `lighthouserc` files and the two k6 files), and `platform-module` skips `app`: a library has
  no page to audit or load-test. Items are marked `crm` by prefix (the k6 `homepage` and
  `errorPages` endpoints, the two Jest inclusions), and both consumers skip them.
- `make pack-gate-policies` runs the packer through `GATE_POLICY_NODE` (the dev container's `node`
  by default), because the runner installs no dependencies and Bun rejects the node flag the
  packer passes to `extract-cli.mjs`. The pack is a `.tgz` beside the `release/*.tar.gz` bundle,
  so the release step's one-tarball check still holds. The attach step adds a lean
  `make start-dev` to the release job, which keeps its 30-minute timeout; a runner measurement
  waits for the first release.
- AC 7 reads one list, `tests/unit/tooling/platform-bound-paths.json`, through
  `tests/unit/utils/platform-bound-path-guard.ts`. The guard also fails a listed path its test no
  longer names. Deliberate negatives stay out of the list: hypothetical fixtures, `missing-*`
  probes and files that must stay absent. Story 8.3 does not name the counterparts, so the pack
  maps each test to the same path in `platform-module`, with `src/platform/` mapped to `src/`.

## Epic 3: The user module loads as a federated remote

The user module builds from this repository as remote `user` against the **installed**
platform-module package (phase D of RP-6; no staging-folder fallback, because federating against the
staging folder would contradict O3; ADR-007's fallback C is a different fallback and is
unchanged, Story 4.3). The shell images serve it under `/remotes/user/<version>/` on the
same origin, on whichever static server is live (RP-14), and on Kubernetes crm's static-web-server
pods serve it from artifact images (RP-11, Story 7.1). It is found through runtime config, and its
routes are discovered at navigation while the shell's own routes never wait for it. A remote
failure shows the accessible route error and leaves the shell working. FRs: FR-7, FR-13–FR-32,
FR-34, FR-35, FR-37, FR-38, FR-40, FR-54.

Every story here starts after Story 8.5. The platform halves (runtime-config schema,
`RemoteLoadError`, the container-provider mapping, the `ui` catalogs) landed in Story 2.22 and ship
in platform-module 0.1.0; these stories edit only crm-side code and read the platform from `nm/`.

**A29 spike before Epic 3 (RP-37).** Before Story 3.1 starts, a throwaway spike answers A29: does
rspack's native `ProvideSharedPlugin` honour a path-request provide into `nm/` the way
`@module-federation/enhanced` 2.9.4 does? It builds a two-key host against the installed package
and reads the emitted share-scope data. Its result goes into the pull-request note, and if it is
no, Story 3.4 starts with the lazy share-anchor module its A29 assumption names. The spike commits
no code and is not a story.

### Story 3.1: Declare the shared scope in one map both builds read

As a shell or remote developer,
I want one `config/federation-shared.mjs` with every shared singleton, its version and its
`requiredVersion`,
so that both builds agree on the shared scope and a mismatch is impossible to configure silently.

**Dependency:** dependent on 8.5 (the installed package; Story 2.21 before it) and on the A29
spike (Epic 3 intro).

**FRs/NFRs:** FR-15 (AD-8, AD-9, M1 with its RP-8 path text, Q-C); NFR-17.

**Files:**

- new `config/federation-shared.mjs` with **one** export, the factory
  `createFederationShared({ platformManifest, packageManifests, platformImportRoot, development })`,
  which returns `{ hostShared, remoteShared }`. `platformManifest` is the parsed platform
  `package.json`; `packageManifests` maps each shared package name to its installed manifest
  (for `version` and `requiredVersion`); `platformImportRoot` is the path request prefix of the
  installed platform (`./node_modules/@vilnacrm/platform-module` in crm, RP-8); `development` is a
  boolean that adds the one key only development builds request (below). The file holds no
  repository path and reads no file itself, so the gate pack ships it byte for byte: this story
  adds it to the `pack-gate-policies` list of Story 2.24 (Makefile). The two rsbuild configs call
  it with crm's inputs through `scripts/rsbuild/federation-shared-inputs.ts`, which reads
  `nm/package.json`, and `user-module`, which builds only a remote, passes the installed package's
  manifest and no import root;
- **code entries only (MISSED-6, architecture §7):** the factory makes a share key only of a code
  entry of `platformManifest` `exports`: a key with no `*` whose `default` target is not `.json`.
  The three one-`*` catalog keys and `./runtime-config/remote-path-cases` (Story 2.22) are data, not
  shared modules; a pattern share key would name no file, and a forced provide of the fixture
  table would ship a test table no runtime code reads;
- **host imports (M1 as corrected, architecture §7):** for every platform code entry
  `@vilnacrm/platform-module/<entry>`, `hostShared` sets `import` to
  `<platformImportRoot>/<exports default target>`, a path request into `nm/`, so the host build
  force-includes the entry (RP-8). The share plugin provides a bare request only when the host
  build resolves it (`ProvideSharedPlugin.js:94-116, 183-200`), so declaring the key alone would
  leave an entry that only the remote imports without a provider. Package keys (`react`,
  `react-dom` and their subpaths, `tsyringe`, `reflect-metadata`) keep a bare request, because
  the shell build imports them; Story 3.4 proves both on the built shell;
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
  for `@vilnacrm/platform-module/*` specifiers.

> Assumption (R3-4): `react/jsx-dev-runtime` is a key only when `development` is true. A
> production shell never resolves that request, so as a production key it would have no provider
> and the Story 3.4 share-scope check would fail; in development both builds compile JSX to it,
> so the host's development build provides it.

**Acceptance criteria:**

1. (positive) **Given** the map **When** the test reads it **Then** every entry is a singleton with
   `strictVersion: true` and an explicit `requiredVersion` equal to the caret range of the installed
   version (`^0.1.0` for platform-module on 0.1.x, which admits only `0.1.x`), and
   `react*`, `tsyringe`, `reflect-metadata` and each platform code entry (MISSED-6) are explicit
   keys with `import: false` on the remote side; **and** on the host side every platform key has
   an `import` that starts with `./node_modules/@vilnacrm/platform-module/`, equals
   `<platformImportRoot>/<exports default target>` and names an existing installed file, while no
   package key has one; **and** (R5-2) every host platform key has an explicit `version` equal to
   the `version` of the installed `nm/package.json` (RP-8), because a path-request
   provide registers the configured `version` and infers none
   (`ProvideSharedPlugin.js:98-101, 193`). Verified by: unit.
2. (negative) **Given** inputs where a platform code entry (no `*`, target not `.json`, MISSED-6)
   lacks a share key, or `@apollo/client` or the bare `@mui/material` appears **When** the checker
   runs **Then** it fails; **and given** a map holding a share key that contains `*`, or one for a
   JSON-target key such as `./runtime-config/remote-path-cases` **Then** it fails too, while the
   real manifest's four data keys having no share key passes. Verified by: must-fail table in the
   same test.
3. (edge, R3-4) **Given** the map **When** the test reads it **Then** its `react*` keys are exactly
   `react`, `react-dom`, `react/jsx-runtime` and `react-dom/client`, plus `react/jsx-dev-runtime`
   when `development` is true, and there is no `react/` or `react-dom/` prefix key; **and** a grep
   of `u/` finds no other `react/…` or `react-dom/…` specifier (a new one fails until it
   is a key). The list is written out because a source grep cannot see a request the compiler
   emits or one a bundled third-party package makes. Verified by: unit, with must-fail rows for a
   map without `react/jsx-runtime` and for a production map holding `react/jsx-dev-runtime`; the
   proof on the artifacts is Story 3.5 AC 6 and Story 3.6 AC 7.
4. (negative, NFR-17) **Given** every `@vilnacrm/platform-module/*` specifier under `u/` **When**
   `platform-specifier-shared.test.ts` runs **Then** each is both a key of the installed
   `nm/package.json` `exports` and a `remoteShared` key, and there is no prefix key
   `@vilnacrm/platform-module/`; a must-fail row with an undeclared specifier makes it fail.
   Verified by: unit (the build-time half is Story 2.21's `platform-declared-entries-only`).
5. (negative, R2-1) **Given** a factory call with no `platformImportRoot` **When** `hostShared` is
   read **Then** it throws, so a host can never be configured with bare platform keys; **and** a
   platform key whose host `import` is the bare specifier fails the checker. Verified by: must-fail
   rows in `federation-shared.test.ts`.
6. (edge, R2-13) **Given** the module's source text **When** the test reads it **Then** it holds no
   `src/` path literal and no `readFileSync`, and its only export is the factory. Verified by:
   unit.
7. (negative, RP-37) **Given** the identity-bearing keys `./session`, `./di/container`, `./di`,
   `./notifications`, `./connectivity`, `./api-errors`, `./https-client/http-error`,
   `./observability/session-correlation` and every `*/tokens` key **When** the test reads
   `hostShared` and `remoteShared` **Then** each is a share key on both sides with
   `singleton: true` and `strictVersion: true`, never a runtime expose; must-fail rows for a map
   where one of them is missing, is not a singleton or has `strictVersion: false` fail naming the
   key, and a listed key that is not in the installed `exports` fails too, so a rename cannot drop
   it silently. Verified by: must-fail table in `federation-shared.test.ts`.

**Gates:** standing set.

### Story 3.2: Add `remotes.user` to runtime config with one validation rule in three layers

As the team lead,
I want the remote's manifest path to be validated runtime config,
so that a deploy can point at any published version without a rebuild and a bad value stops the
container before it serves.

**Dependency:** dependent on 8.5 (the schema half shipped in Story 2.22).

**FRs/NFRs:** FR-27, FR-28 (validation), FR-29 (AD-10: the shell derives the pure
`remoteEntry.js`; RP-12: the pin is never a committed literal); NFR-13. Carries the #417
wave-start check (RP-15): it edits `scripts/render-app-config.js` and the committed config block.

**Files:**

- new `src/lib/federation/remote-entry-url.ts` (`RemoteEntryUrl`, shell-only, next to the
  `remote-module-loader.ts` Story 3.3 adds; architecture §4 and §7);
- `scripts/render-app-config.js` (`APP_CONFIG_REMOTE_USER_ENTRY`): validates the value with its
  own per-segment version and path rule (`split('/')` into exactly
  `['', 'remotes', 'user', <version>, 'mf-manifest.json']`, the version semver core plus
  dot-separated non-empty prerelease identifiers, so `<semver>-g<sha7>` passes and `..`, a query,
  a fragment or an origin cannot) and writes `remotes.user`; with `APP_CONFIG_REQUIRE=true` a
  start without it fails (RP-11). **Node built-ins only (MISSED-5):** the runtime image ships no
  `node_modules` (`Dockerfile:163`, `serve-base` copies the entrypoint and three scripts), so the
  render requires only `fs` and `path` (today `fs` alone, `scripts/render-app-config.js:26`) and
  never reads `remote-path-cases.json` at start, eagerly or lazily. The rows of
  `nm/…/runtime-config/remote-path-cases.json` (Story 2.22) drive only its unit and bats tests,
  which run on the host where `node_modules` exists;
- `public/index.html`: the committed block holds no `remotes` entry (the key is optional in the
  schema, Story 2.22); the render step writes it. Jest supplies fixture pins in the tests, never a
  committed default (RP-12);
- the pin source inside PR #420 (RP-12): crm has no chart until #417 lands, so
  `scripts/render-app-config.js` takes the pin from the remote build on disk. When
  `APP_CONFIG_REMOTE_USER_ENTRY` is set it must name a version directory that exists under
  `dist/remotes/user/`; when it is unset and `dist/remotes/user/` holds exactly one version
  directory, its `mf-manifest.json` becomes the pin. Several directories with none named fail the
  container start unless the build-recorded version (`own`, RP-32) names one of them. The
  selection is one pure function with no flag (MISSED-4),
  `selectRemoteUserPin({ versions, named, own })`, added to the existing `module.exports` of
  `scripts/render-app-config.js` (`:170` exports `renderAppConfig` today), so Story 3.7's dev pin
  calls the same rule. It reads no file: each caller passes its own version list (the render's
  call site lists `dist/remotes/user/`, Story 3.7's plugin passes `DevRemoteUserVersionSource`'s
  list). It returns the pin; returns `null` for zero versions; and throws, naming the case, for
  a named or own version that is not in the list and for several versions with neither named nor
  own. A named version wins over `own`. **What
  `null` means is the call site's decision.** In this story the render's call site, on `null`
  (the folder absent or empty), writes **no** `remotes` entry when `APP_CONFIG_REQUIRE` is
  unset, which the optional schema key allows: the image first carries the remote in Story 3.6
  (W32), so a start that failed on zero here would turn `make start-prod` and every prod lane red
  from W28 to W31 (readiness R7 M-1, RP-12 as refined). With `APP_CONFIG_REQUIRE=true` it fails
  the start (AC 3). From Story 3.6 the call site fails on `null` in every case, and the function
  does not change. Compose (`make start-prod`) and the e2e setup use this rule and never a
  committed literal. After D13 the pin comes from the chart values (`remotes.user.current`,
  RP-11) through the same variable; until D13 the chart leaves it unset and the render selects
  the build-recorded version (RP-32);
- `tests/unit/tooling/runtime-config-contract.test.ts`: the four-place contract is split (RP-2):
  it reads the flag union, the defaults and the schema from the installed package and the committed
  block from crm; bats for the entrypoint (`tests/bats/render_app_config.bats`) and
  `tests/unit/scripts/render-app-config.test.js`, both reading the `remote-path-cases.json` rows
  from `nm/` to drive the render's own rule (MISSED-5);
- **once #417 S18.1 is on `main` (RP-30):** the render steps are called from
  `scripts/render-runtime.js`, not from `scripts/docker-entrypoint.sh`, and the render's
  `main()` takes the served root `/runtime/dist`. `APP_CONFIG_REQUIRE` is parsed once, in
  `render-runtime.js`, with its `render-runtime: <VAR> is required` and `… is invalid`
  messages; this story's own parse of the variable is deleted, not kept beside it.
  `APP_CONFIG_REMOTE_USER_ENTRY` is a same-origin path setting: it stays out of #417's loopback
  and URL checks and out of `connect-src`. Bats fixtures that set `APP_CONFIG_REQUIRE=true` also
  set every other variable cluster mode requires, so each fails only for its own reason;
- this story runs after W27, so a new flag or schema key is a platform-module release first
  (`src/config/runtime-config/` in `VilnaCRM-Org/platform-module`), then a crm bump that edits
  `public/index.html`, `.env.example` and compose (RP-30).

**Acceptance criteria:**

1. (positive) **Given** `/remotes/user/0.3.0-gabc1234/mf-manifest.json` or `…/1.2.3-rc.1/…`
   **When** the render script and the boot read validate it **Then** both pass, and
   `RemoteEntryUrl` yields `/remotes/user/0.3.0-gabc1234/remoteEntry.js`. Verified by: unit; bats.
2. (negative) **Given** any reject row of `remote-path-cases.json` (an absolute URL, another
   prefix, `..`, a query, a fragment, `latest`, a double slash, a missing version) **When** the
   container starts or the browser boots **Then** the entrypoint exits non-zero and the boot
   throws. Verified by: bats; unit.
3. (edge) **Given** a block with no `remotes` and `APP_CONFIG_REQUIRE` unset **When** it is parsed
   **Then** it is valid; with `APP_CONFIG_REQUIRE=true` and neither `APP_CONFIG_REMOTE_USER_ENTRY`
   nor a single version directory on disk the start fails. Verified by: unit; bats.
4. (negative, RP-12) **Given** the committed `public/index.html`, compose files and e2e setup
   **When** the contract test reads them **Then** none holds a `/remotes/user/<version>/` literal;
   a fixture that commits one fails naming the file. Verified by: unit must-fail case in
   `runtime-config-contract.test.ts`.
5. (negative, RP-10) **Given** the contract test reads installed platform files as text **When**
   it runs **Then** it asserts each exists under `nm/` and is non-empty. Verified by: unit
   must-fail case.
6. (edge) The #417 wave-start check (Epic 2 intro, RP-15).
7. (negative, RP-12) **Given** a fixture `dist/` tree **When** the container starts **Then** one
   version directory and no variable pins that version; two directories with the variable naming
   one pin the named one; two directories with no variable, and a variable naming a directory
   that is absent, each exit non-zero naming the case. Verified by: bats on fixture trees; unit
   rows on `selectRemoteUserPin`, which returns the pin for one version, the named one for two,
   `null` for zero, and throws for two with none named and for a named absent version
   (MISSED-4). **And** two directories with no variable and `own` naming one pin `own`; `own`
   naming an absent directory exits non-zero naming the build-recorded version; a variable and
   `own` that disagree pin the variable (RP-32).
8. (edge, readiness R7 M-1) **Given** a fixture `dist/` with no `remotes/user/` folder, and one
   with an empty folder, and `APP_CONFIG_REQUIRE` unset **When** the container starts **Then** it
   renders, serves, and the rendered block holds no `remotes` key; the same two trees with
   `APP_CONFIG_REQUIRE=true` exit non-zero. **And** the test-harness image of this story boots in
   CI `e2e testing` with every existing spec green (Story 3.4 AC 1 still holds). Verified by:
   bats on fixture trees; unit; CI `e2e testing`.
9. (negative, must-fail, MISSED-5) **Given** `scripts/render-app-config.js` **When** a unit test
   collects every `require(…)` and `import` specifier in its text **Then** each is a Node built-in
   (`fs`, `path`, or the same with a `node:` prefix), so nothing the runtime image lacks is loaded
   at any start, eager or lazy; a fixture copy that adds `require('./x.json')` inside a branch,
   and one that adds `require('semver')`, each fail naming the specifier. **And** every accept and
   reject row of `remote-path-cases.json`, read from `nm/` by the test, gives the same verdict
   from the render's own rule. Verified by: unit in `render-app-config.test.js`; bats.

> Assumption: `APP_CONFIG_REQUIRE` is the #418 CRM-AD-2 switch. Until #417 S18.1 adds it, this
> story adds the same name to `render-app-config.js`; after S18.1 the one parse is #417's.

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
  `dependencies`, the only new Module Federation production dependency (M2 as narrowed by RP-7;
  `@vilnacrm/platform-module` entered `dependencies` by URL in Story 8.5); `bun.lock`; `enhanced`
  and `rsbuild-plugin` stay devDependencies;
- `RemoteLoadError` comes from `@vilnacrm/platform-module/reliability/remote-load-error`, the code
  key Story 2.22 adds (RP-23, R10-2; shipped in platform-module 0.1.0). `./reliability` targets
  `chunk-retry-loader.ts`, so the shorter specifier would not export it. This story adds no
  platform file and no key;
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
  `import: false`, at a version that satisfies the remote's `requiredVersion`. Its platform keys
  are scoped as Story 3.1 scopes them (MISSED-6): the code entries of the installed `exports`
  only, so the catalog pattern keys and the fixture-table key are never expected in the scope,
  and a share key holding `*` or naming a JSON target fails. Story 3.6 adds the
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
> Assumption (A29, still UNVERIFIED, RP-8): rspack's native `ProvideSharedPlugin` force-includes
> a path-request `import` into `nm/` at `finish_make` as the JS reference does (architecture §7;
> the Rust source could not be read). AC 4 is the proof on the built artifact. If it fails for the
> platform keys, this story adds a lazy share-anchor module in the shell that imports every
> platform entry by its installed path under `nm/`, and the check stays. The spike in the Epic 3
> intro answers A29 before Story 3.1 starts (RP-37), so the anchor is known before this story.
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
   pass. Verified by: the security-header gate of the live server (`make lint-security-headers`
   while `serve.json` is served, its #417 S18.1 successor after); CI `security headers`, e2e.
4. (positive, R2-1) **Given** the shell built in CI **When** `make check-remote-contract` runs
   **Then** the built share scope holds every key `remoteShared` marks `import: false`: each
   `react*` key, `tsyringe`, `reflect-metadata` and every platform code entry (MISSED-6),
   including `ui/notification-outlet`, which no file of the shell build imports, and both DI
   entries, `di` and `di/container` (R4-5). Verified by: the `check-remote-contract` step of CI
   `e2e testing`.
5. (negative, R2-1, must-fail) **Given** a fixture shell manifest with one `import: false` key
   removed, and one whose version does not satisfy the `requiredVersion` **When** the script runs
   **Then** each fails naming the key; a fixture with every key passes; **and** (MISSED-6) a
   fixture `remoteShared` holding a `*` platform key, and one holding
   `@vilnacrm/platform-module/runtime-config/remote-path-cases`, each fail naming the key. Verified
   by: `check-remote-contract.test.ts`.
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
  `dist-remote-user/` and copies it to `dist/remotes/user/<version>/`. The version is
  `<semver>-g<sha7>` (RP-12): `<semver>` from `u/package.json`, which this story sets to the root
  `package.json` version, and `<sha7>` from the `SOURCE_SHA` build arg Story 3.17 adds (a build
  with no `SOURCE_SHA` uses plain `<semver>`, and Story 3.17 makes it mandatory in image builds);
  the script exits non-zero when the two semver values differ; Makefile `build-remote-user` runs
  it; `make lint-shell` covers it; new `tests/bats/build_remote_user.bats` with a stubbed `bun`;
  `tests/bats/make-target-coverage.tsv`;
- `federation-shape.test.ts` (remote shape and the second `reflect-metadata` site); a unit test on
  `scripts/rsbuild/shared-config.ts` for the shared raw-size hints;
- new `scripts/rsbuild/bundled-singleton-plugin.ts`, in the remote config's `plugins` only: in
  `onAfterBuild` it fails the remote build when the compilation holds an ordinary (bundled)
  module from a package or platform entry that `remoteShared` marks `import: false` (`react`,
  `react-dom`, `tsyringe`, `reflect-metadata`, any file under `nm/`, RP-8). A subpath the map
  misses is not shared, so it shows up as exactly such a private copy (R3-4); new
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
   shared Rspack hints fail the build. Verified by: unit on the shared hint config
   (`hints: 'error'`, `maxAssetSize` and `maxEntrypointSize` read from
   `config/performance-budget.json`, the same object both configs use).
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
7. (negative, RP-8, must-fail) **Given** a stats fixture in which the remote bundles any file
   under `nm/` as an ordinary module **When** the plugin runs **Then** it throws naming the file;
   **and** the CI remote build holds no such module. Verified by:
   `bundled-singleton-plugin.test.ts`; the first CI build of the remote.

**Gates:** standing set, plus the `bats` make-target contract and `make lint-shell`.

### Story 3.6: Serve the remote from the shell images; a missing file is a 404

As the team lead,
I want the production and test-harness images to serve `/remotes/user/<version>/` immutably and to
answer 404 for a missing remote file, under floors that name no server,
so that local, CI and Kubernetes serving behave the same on whichever static server is live
(RP-14, O4).

**Dependency:** dependent on 3.5.

**FRs/NFRs:** FR-20, FR-21 (AD-12, D13), FR-16, FR-29 (zero versions fail from here, RP-12 as
refined), FR-40 (built-remote half), FR-55 (AD-18); NFR-13, NFR-17. Carries the #417 wave-start
check (RP-15): it edits the Dockerfile serve stage and the seed-gate inputs.

**Server-agnostic floors (RP-14).** The policy states four floors without naming a server:

- a missing file under `/static/` or `/remotes/` answers 404 (FR-21 is not relaxed);
- there is no directory listing;
- the document headers and the CSP are on every shell response;
- `immutable` comes only from exact file lists: the hashed `/static/` names and, per served
  version, the files under `/remotes/user/<version>/`. No glob rule carries it, and every error
  response is `no-cache` (RP-31, RP-36).

They are implemented on whichever server is live when this story lands: `serve.json` before #417
S18.1, the static-web-server (SWS) TOML after it, with S18.1 carrying them forward. Because PR #420
merges after #417 S18.6 and its soak, which follow S18.1 (RP-31), **the floors must be in the SWS
TOML at merge time**; a `serve.json` implementation exists only on the branch before the rebase
onto S18.1, and never reaches `main` (RP-14, RP-31, AC 14). The `404.html` copy, the
`document.sources` entry and the R5-8 JSON-error case belong to the `serve` implementation only.
Under `serve`, the missing-file floor also covers `/static/**`, which `serve -s` rewrites to 200
HTML today (`Dockerfile:174`); this tightens FR-21 and relaxes nothing (RP-14). On SWS 2.44.x,
page-fallback answers a missing `.js` with 200 HTML, which fails FR-21; the remedy is #417's S18.1
decision, asked for before S18.1 is implemented, from the three options of RP-36. If none lands,
PR #420 escalates rather than relaxing FR-21 (critique G5).

**Files:**

- `Dockerfile` build stages `build` and `build-test-harness` (lines 54-56 and 73-75 at `cb7b54f2a`;
  each chains `bun x rsbuild build && cp -a dist dist-production && find … -delete`):
  `sh scripts/build-remote-user.sh` runs **between** `bun x rsbuild build` and
  `cp -a dist dist-production` in both stages (R3-5), so `dist/remotes/user/<version>/` is inside
  the tree the copy takes and the runtime stages serve. A remote built after the copy would never
  reach `dist-production`. `make build-out` and `make start-prod` build these stages, so they need
  no recipe edit; `make build` builds the dev container, not a bundle, and is not edited;
- **at the rebase onto #417 S18.1:** the `build-remote-user.sh` step and the build-order pin in
  `performance-serving.test.ts` are re-applied on top of #417's new build and serve stages; the
  old `RUN` lines at `cb7b54f2a` are not replayed. The `serve`-only commits (the `serve.json`
  rewrites, `404.html`, the `render-security-headers.js` carry) are dropped, not resolved
  (RP-14). No #419 test names `generate-serve-config.js` or `/app/config/serve.json` after it;
- `scripts/build-remote-user.sh` writes `dist/federation/remote-user-version.json`
  (`{ "version": "<semver>-g<sha7>" }`) for the directory it builds (RP-32). #417's
  retained-assets and rollback lists never copy that file;
- `scripts/render-app-config.js`, the render's **call site** of `selectRemoteUserPin` only
  (MISSED-4): from this story the image carries the remote, so on `null` (zero version
  directories) the call site **fails the container start** whatever `APP_CONFIG_REQUIRE` says,
  naming the case (RP-12 as refined, readiness R7 M-1); the Story 3.2 "write no entry on `null`"
  branch of the call site is deleted, not kept behind a flag. `selectRemoteUserPin` itself, its
  `{ versions, named, own }` signature (Story 3.2) and its own unit rows are not edited. The call
  site passes `own`, read from `dist/federation/remote-user-version.json`, and fails the start,
  naming the file, when it is missing (RP-32).
  `tests/bats/render_app_config.bats` and `tests/unit/scripts/render-app-config.test.js` turn
  the Story 3.2 AC 8 call-site rows into must-fail rows. Story 3.7 (same wave) imports
  `selectRemoteUserPin` and edits neither file, and the signature it calls does not change;
- `config/security-headers.json` and `config/security-headers.schema.json`: the four floors as
  policy keys (an `immutable` class applied only to the exact files of each served version under
  `/remotes/user/<version>/`, listed at start from the served tree, never a `/remotes/**` glob;
  an explicit `no-cache` class on every error response; the missing-file rule for both prefixes;
  `"directoryListing": false` as `const: false` and required);
  `scripts/security-headers.js` renders them and `loadPolicy()` refuses a policy without any of
  them (floors added, none moved);
- **`serve` implementation (branch only, before the rebase onto #417 S18.1):** `CMD` drops `serve
-s` (`Dockerfile:174`); a `rewrites` entry to `/index.html` whose source excludes both
  `/remotes/**` and `/static/**`, so a missing `/static/js/…` file is a 404 rather than the shell
  (the schema admits `rewrites`, its top level being `additionalProperties: false`; the exact
  negated glob, for example `!/{remotes,static}/**`, is UNVERIFIED against serve-handler's minimatch
  and is pinned by the AC 2 bats case on a real server); `directoryListing: false`, because
  serve-handler 6.1.7 would otherwise answer a directory URL below `/remotes/` with a 200 listing
  built without a `getHeaders` call (`serve-handler/src/index.js:644-673`, R5-1, R6-8);
  `document.source` becomes `document.sources`, `["/index.html", "/404.html"]`, with `cacheControl`
  `/404.html` → `no-cache`, because without `-s` a miss is answered with `dist/404.html`
  (`serve-handler/src/index.js:492-511`, R4-1); `scripts/render-security-headers.js` carries
  `rewrites` and `directoryListing` to the served `/app/serve.json` and extends `connect-src` and
  `img-src` on every document rule; `serve.json` regenerated with `make security-headers-generate`;
  `SECURITY.md` names the second source (R-3);
- **SWS implementation (after #417 S18.1; the one that merges):** the same floors in the SWS TOML
  #417 S18.1 introduces, and the same `loadPolicy()` floors over it; the `serve`-only keys are
  dropped with `serve.json`.
  No `404.html` ships in the deployable image once #417 T18.2.6 lands; the seed gate follows it;
- the probe, server-agnostic: `scripts/ci/check-security-headers.mjs` probes `remoteEntry.js`, a
  missing `/remotes/user/<version>/…` file, a missing `/static/js/…` file and the directory URLs
  `/remotes/user/` and `/remotes/user/<version>/`, in both boots (with and without the
  `APP_CONFIG_*` overrides). R6-1: `scripts/ci/check-security-headers.sh` gains the
  `docker exec … ls` step of AC 5 over the served tree (`/app/dist/remotes/user`, or
  `/runtime/dist/remotes/user` once #417 S18.1 serves from there), and (MISSED-5) its override
  boot also sets `APP_CONFIG_REMOTE_USER_ENTRY` to `/remotes/user/<version>/mf-manifest.json` for
  the version directory that step lists, so the render's named-variable path runs in the real
  image, which has no `node_modules`; no other CI boot sets that variable, and on Kubernetes the
  chart sets it only after D13 (RP-32). Also
  `scripts/ci/security-headers-findings.mjs` reports its findings;
  `tests/unit/scripts/check-security-headers.test.ts` gains the must-fail fixture servers of
  AC 2, AC 9 and AC 11;
- new `tests/e2e/federation/remote-serving.spec.ts`; `tests/bats/security_headers.bats`: the 404
  and directory cases start a real server on a fixture tree (R6-1);
  `tests/unit/tooling/{image-hardening,security-headers-contract}.test.ts`,
  `tests/unit/tooling/performance-serving.test.ts` (it pins the Dockerfile `CMD` text at line 205;
  the pin moves to the live server's command, still byte-exact, and gains the build-order pin of
  AC 8). The other Dockerfile golden-text tests that read the build stages are re-run and edited
  only where a pin moves: `tests/unit/tooling/{supply-chain-gates,bun-migration,
preloaded-auth-seed-gate}.test.ts`;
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
> Assumption (R5-1, `serve` only): `directoryListing` is a key of the config schema `serve`
> validates `serve.json` against (`@zeit/schemas/deployment/config-static.js:62`), and `false` is
> accepted. A `node` run of serve-handler 6.1.7 with the planned rewrite confirmed the rest.
>
> Assumption (R5-8, accepted warning, `serve` only): serve-handler answers a 404 with a JSON body
> without `getHeaders` when `Accept` includes `application/json`
> (`serve-handler/src/index.js:477-488`, serve-handler 6.1.7 as installed, R6-8). No `serve.json`
> key changes that branch; it is recorded in the Story 7.1 requirements doc as a known limit of
> `serve`, which #417 S18.1 retires.

**Acceptance criteria:**

1. (positive) **Given** the production image **When** `/remotes/user/<version>/remoteEntry.js`
   (the build's version directory: plain `<semver>` until Story 3.17 stamps `-g<sha7>`, readiness
   R7-1) is fetched **Then** it is 200 with the immutable
   `Cache-Control`, CORP `same-origin` and `nosniff`, while the shell document stays `no-cache` and
   `/settings` still serves the shell. Verified by: CI `security headers`; bats.
2. (negative, R2-10, RP-14) **Given** `/remotes/user/<version>/missing.js`,
   `/remotes/user/9.9.9/remoteEntry.js` and `/static/js/missing.js` **When** each is fetched from
   the live server **Then** the **status code** is 404 and no answer carries `immutable`. Each
   body is not the shell document: it holds no `app-runtime-config` block (RP-36). **And given**
   a fixture server that answers a missing `.js` with 200 `text/html` (the SWS 2.44.x
   page-fallback shape) **Then** the probe fails naming the URL and the status. **And given** a
   fixture server whose header rule stamps `immutable` on a 404 under `/remotes/` **Then** the
   probe fails naming the URL and the header. Verified by: bats
   on a real server over a fixture tree; e2e `remote-serving.spec.ts`; the CI probe;
   `check-security-headers.test.ts`.
3. (edge) **Given** the generated server config (`serve.json`, or the SWS TOML after #417 S18.1)
   **When** its drift gate runs **Then** it matches the policy and no CSP directive or source
   changes; under `serve` the document rule is emitted for `/index.html` and for `/404.html` with
   the same headers; **and** the dive gate's wasted bytes stay under its limit. Verified by: gate;
   CI `dockerfile performance`.
4. (negative, `serve` only) **Given** a policy whose `rewrites` entry has an extra property, or a
   runtime render that drops `rewrites` **When** the schema test and the render test run **Then**
   both fail. Verified by: `security-headers-contract.test.ts`;
   `tests/unit/scripts/security-headers.test.ts`.
5. (edge, R2-7, R6-1, RP-12, RP-32) **Given** the image **When** `check-security-headers.sh`
   lists the served `remotes/user` folder with `docker exec` (`/app/dist`, or `/runtime/dist`
   after #417 S18.1) **Then** it holds the build's version directory, the one
   `dist/federation/remote-user-version.json` names: plain `<semver>` (from `u/package.json`)
   until Story 3.17 (W35) stamps `-g<sha7>`, after which Story 3.17 AC 1 re-runs this probe for
   the stamped name (readiness R7-1). Any other directory is one #417's retained-assets list
   names. **And** (MISSED-5) the override boot, with `APP_CONFIG_REMOTE_USER_ENTRY` set to the
   build directory's `mf-manifest.json` path, starts, serves, and renders `remotes.user` equal
   to it. Verified by: CI `security headers` probe; bats.
6. (edge, R2-16) **Given** the Dockerfile **When** `performance-serving.test.ts` runs **Then** it
   pins the live server's command byte for byte, and under `serve` a copy that restores `-s`
   fails. Verified by: unit.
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
9. (negative, R4-1, RP-14) **Given** the production image **When** the probe fetches `/`, a deep
   link, and (under `serve`) a missing `/remotes/user/<version>/…` file **Then** every shell
   response carries `nosniff`, HSTS and CORP, `X-Frame-Options`, `Referrer-Policy`,
   `Permissions-Policy`, `Cache-Control: no-cache` and a CSP equal to the one on `/`, directive by
   directive, in the plain boot and in the boot with `APP_CONFIG_*` overrides; no error response
   carries `immutable`. **And given** fixture servers that answer a shell response with no CSP,
   with a CSP that drops `frame-ancestors`, without `X-Frame-Options`, or a 404 with `immutable`
   **Then** the probe fails each, naming the header. Verified by: CI `security headers`;
   `check-security-headers.test.ts`.
10. (negative, R4-1, RP-14) **Given** a policy that lacks any of the four floors (the missing-file
    rule for `/static/` or `/remotes/`, `directoryListing: false`, the exact `immutable` list, the
    document rule on every shell response), and, under `serve`, one whose `document.sources` lacks
    `/404.html` or `/index.html` **When** `loadPolicy()` and the render test run **Then** each
    fails. Verified by: `tests/unit/scripts/security-headers.test.ts`;
    `security-headers-contract.test.ts`.
11. (negative, R5-1, RP-14) **Given** the production image **When** the probe fetches
    `/remotes/user/` and `/remotes/user/<version>/` **Then** neither answer is a listing: each is
    404, and any HTML answer carries the header set of AC 9, in both boots. **And given** a
    fixture server that answers either URL with 200 and an HTML listing **Then** the probe fails
    naming the URL. Verified by: CI `security headers`; `check-security-headers.test.ts`; bats
    on a real server over a fixture tree.
12. (negative, R5-1) **Given** a policy without `directoryListing`, one with `true` and one with
    an array, and a runtime render that drops the key **When** `loadPolicy()`, the schema test
    and the render test run **Then** each fails; **and** the generated server config disables
    listing, and its drift gate fails on a copy that does not. Verified by:
    `tests/unit/scripts/security-headers.test.ts`; `security-headers-contract.test.ts`; gate.
13. (edge) The #417 wave-start check (Epic 2 intro, RP-15), extended to #417 S18.1: the floors land
    on the server that is live at the wave start.
14. (negative, RP-14, RP-16) **Given** the head that is about to merge **When** the merge check
    reads it **Then** the four floors are in the SWS TOML with their `loadPolicy()` floors and the
    probe of AC 2, 9 and 11 runs against SWS; a head that still serves `serve.json`, or that has
    not been rebased onto #417 S18.1, does not merge; there is no waiver (RP-31). Verified by:
    the #417 state and the CI `security headers` run against the merge head, recorded in the
    pull-request note.
15. (negative, RP-12 as refined, readiness R7 M-1) **Given** a fixture `dist/` with no
    `remotes/user/` folder, and one with an empty folder, each with `APP_CONFIG_REQUIRE` unset and
    with it `true` **When** the container starts **Then** all four exit non-zero naming "no remote
    version"; **and** the image this story builds starts, because both build stages now place
    exactly one version directory (AC 5). `selectRemoteUserPin` still returns `null` for zero
    versions; only the call site's handling changed (MISSED-4). Verified by: bats must-fail cases
    on fixture trees; unit rows on the render's call site; CI `e2e testing` and
    `security headers` boot the images.
16. (negative, RP-32, once #417 T18.1.2 is on `main`) **Given** a fixture `dist/` with two
    version directories and `dist/federation/remote-user-version.json` naming one, with no
    variable set **When** the container starts **Then** it pins the named one, serves both
    with 200, and a file of the other never appears in the preload hints; with the version
    file removed it exits non-zero naming the file. **And** #417's `release-assets.json` and
    `release-retained.json` carry `remotes/user/<version>/**`, so the rollback image of a
    release still starts. Verified by: bats on fixture trees; #417's rollback-image container
    test.
17. (negative, RP-32) **Given** #417 T18.1.7's image-size gate (71.25 MB uncompressed) **When**
    it measures the production and rollback images with the baked and retained remote trees
    **Then** both pass; an image over the limit escalates, and the limit is not raised.
    Verified by: #417 `test-image` run on the rebased head.

**Gates:** standing set, plus CI `security testing`, `dockerfile performance`, `bats testing`.

### Story 3.7: Run the remote's dev server behind the shell dev server

As a developer,
I want `make start` to serve the remote same-origin under `/remotes/user/<version>/`, with the
dev-served shell pinned to it,
so that local development and `make test-e2e ENV=dev` match production paths and CSP, and the user
routes load the remote instead of taking the remote-down path.

**Dependency:** dependent on 3.5, and on 3.2 (`selectRemoteUserPin`, imported, not edited).

**FRs/NFRs:** M4, FR-20 (dev parity), FR-29 (the dev pin, RP-12 as refined, readiness R7-3);
NFR-13.

**Files:**

- `docker-compose.yml`: a `dev-remote-user` service on the same bind mount;
  `.env.example`: its port beside `DEV_PORT`; `.devcontainer/devcontainer.json` run services;
- `rsbuild.config.ts`: `server.proxy` for `/remotes/user` to that service; the dev pin plugin
  below, registered for the dev server only; Makefile `start`;
- `rsbuild.remote-user.config.ts`: its dev server serves under `/remotes/user/<version>/`, the
  version read from the new `scripts/rsbuild/dev-remote-user-version.ts`
  (`DevRemoteUserVersionSource`): the plain `<semver>` of `u/package.json`, never `-g<sha7>`
  (no `SOURCE_SHA` in dev). That source is the one list of versions the dev remote serves, read
  at dev-server start by both configs, so the shell pins exactly the base the remote serves;
- **the dev pin (RP-12 as refined, readiness R7-3).** The rsbuild dev server runs no
  container-start render, so this story owns the dev pin. New
  `scripts/rsbuild/dev-remote-pin-plugin.ts` (`api.modifyHTML`, which rsbuild 2.3.5 exposes,
  `node_modules/@rsbuild/core/dist/types/plugin.d.ts:395`; the precedent plugin is
  `scripts/spa-fallback-document-plugin.ts`) writes `remotes.user` into the
  `app-runtime-config` block of the dev-served shell through the exported `renderAppConfig`
  (`scripts/render-app-config.js:170`). The pin is `APP_CONFIG_REMOTE_USER_ENTRY` when it is set
  (validated by the render's own per-segment rule, whose tests the `remote-path-cases.json` rows
  of Story 2.22 drive, MISSED-5; it must name a served version), otherwise the single version
  `DevRemoteUserVersionSource` lists. The choice calls Story 3.2's
  `selectRemoteUserPin({ versions, named, own })` with that source's list and no `own` (MISSED-4,
  RP-32): the plugin **throws on `null`**, and the function itself throws for several versions
  with none named and for a named version that is not served, so each case fails the dev-server
  start naming it; none falls through to the remote-down path. The plugin passes no flag, and
  Story 3.6 changes only the render's call site, so the two stories in W32 share no signature
  edit. The production build never registers the plugin (the container-start render owns that
  pin);
- new `tests/unit/tooling/dev-remote-proxy.test.ts` (the proxy entry, its target read from the
  environment, no port literal, and the dev-pin cases of AC 4–6) and new
  `tests/bats/dev_remote_user.bats` (the compose service, its bind mount and its port variable)
  (R4-13). Neither file is edited by Story 3.6, and this story edits neither
  `scripts/render-app-config.js` nor its tests, which Story 3.6 edits in the same wave.

**Acceptance criteria:**

1. (positive) **Given** `make start` **When** `/remotes/user/<version>/remoteEntry.js` is requested
   from port 3000 **Then** the dev server proxies it. Verified by: `dev-remote-proxy.test.ts`;
   `dev_remote_user.bats`.
2. (negative) **Given** the config files **When** a test searches them **Then** no port literal is
   hard-coded and `make check-env-sync` fails when `.env` lacks the new key. Verified by:
   `dev-remote-proxy.test.ts`; gate.
3. (edge) **Given** the compose files **When** `make lint-compose` runs **Then** interpolation and
   keys are valid. Verified by: gate.
4. (positive, readiness R7-3) **Given** `u/package.json` at a fixture `0.3.0` and
   `APP_CONFIG_REMOTE_USER_ENTRY` unset **When** the plugin renders the dev shell **Then** the
   block holds `remotes.user` `/remotes/user/0.3.0/mf-manifest.json`, the base the dev remote
   serves; with the variable naming that served version it holds the named path; the production
   build's `dist/index.html` holds no `remotes` key. Verified by: unit in
   `dev-remote-proxy.test.ts`.
5. (negative, must-fail, readiness R7-3) **Given** a version source that lists zero versions (no
   `u/package.json` version), and one that lists two versions with the variable unset **When**
   the plugin runs **Then** each throws naming the case and the dev server does not start; a
   variable that names an unserved version, or a `remote-path-cases.json` reject row, throws too.
   Verified by: must-fail rows in `dev-remote-proxy.test.ts`.
6. (edge, readiness R7-3) **Given** `make start` at this story **When** the dev-served `/` is read
   and the pinned `mf-manifest.json` and `remoteEntry.js` are fetched from port 3000 **Then** the
   block holds the pin and both answer 200 through the proxy, so after Story 3.10 `make start`
   and `make test-e2e ENV=dev` (including the `mobile-chrome-dev` sign-in and sign-up specs) load
   the user routes from the remote, not the remote-down path. Verified by: a local run recorded
   in this story's pull-request note (the `ENV=dev` lane is local-only, CLAUDE.md "Fast dev-mode
   runs"); the unit rows of AC 4.

> Assumption: if remote HMR does not connect through the proxy (architecture §7, K7), the remote
> dev server still rebuilds and a reload picks the change up; the story does not add a second
> origin to make HMR work.
>
> Assumption (R7-3, UNVERIFIED): `rsbuild.config.ts` can import the CommonJS
> `scripts/render-app-config.js`, as Jest already does in
> `tests/unit/scripts/render-app-config.test.js`.
> If the rsbuild config loader refuses it, the story moves `selectRemoteUserPin` and
> `renderAppConfig` behind a thin `.cjs` re-export the plugin imports; the rule stays one
> function, never a second copy.

**Gates:** standing set, plus `make lint-compose`.

### Story 3.8: Scan the remote bundle in the preloaded-auth seed gate

As a security reviewer,
I want the seed gate to scan the remote's emitted files in both images,
so that the remote can never carry the preloaded-auth seam (D9).

**Dependency:** dependent on 3.6.

**FRs/NFRs:** FR-13, KPI-12; NFR-14. Carries the #417 wave-start check (RP-15): #417 T18.2.6
inverts the seed gate's sandbox half.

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
- the script's sandbox-support check, **only while #417 T18.2.6 has not landed**, covers both
  artifacts: after Story 3.10 the demo credential match lives only in remote files, so
  `SANDBOX_DEMO_MARKERS` are searched in the union of the shell files and
  `<dir>/remotes/user/*/`, and the `404.html` byte-copy check stays on the shell root. Once
  T18.2.6 lands, the seed gate follows it: the sandbox branch is gone and the deployable image
  must **not** carry `404.html`, so this bullet and AC 5–6 are dropped, not ported;
- `tests/bats/makefile_targets.bats` (row at line 99) gains the remote build command in steps 2
  and 3; `tests/bats/make-target-coverage.tsv` (line 21) evidence names the remote scan;
- **after #417 T18.2.6 and T18.2.8 are on `main` (RP-30):** the remote scan is re-applied on top
  of #417's inverted gate, keeping the "scanned no remote file" rule. The only sandbox name
  either artifact may still carry is the runtime setting name `APP_CONFIG_DEMO_LOGIN` (T18.2.8),
  in shell or remote files. #417's fixture set gains a `remotes/user/<version>/` tree, so its
  cases scan a remote file too.

> Assumption (R-18): the MF runtime is bundled into the shell eager entry, and the remote is built
> with `externalRuntime`, so no runtime copy sits in the remote directory; the scan covers the
> runtime through the shell `dist/` it already reads.
>
> Assumption (R3-13, O4): the AWS sandbox this check supports is frozen and leaves with E18; no
> story hands it a change. The hints are rendered in Story 3.11.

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
5. (positive, R2-9, before #417 T18.2.6 only) **Given** a build whose sandbox demo markers sit
   only in remote files, with `404.html` a byte copy of `index.html` at the shell root **When** the
   sandbox-support check runs **Then** it passes. Verified by: unit fixture.
6. (negative, R2-9, before #417 T18.2.6 only) **Given** a build where a marker is in neither
   artifact, or `404.html` is missing or differs from `index.html` **When** the check runs
   **Then** it fails naming the marker or the file. Verified by: unit must-fail fixtures.
7. (edge) The #417 wave-start check (Epic 2 intro, RP-15). After T18.2.6 the remote scan of
   AC 1–4 still runs, and a deployable image that carries `404.html` fails the gate as T18.2.6
   defines it.
8. (negative, RP-30, after T18.2.8) **Given** a fixture remote file holding the
   `APP_CONFIG_DEMO_LOGIN` name, and one holding a demo credential **When** the gate scans the
   deployable build **Then** the first passes and the second fails naming the file; a #417
   fixture tree without `remotes/user/` fails "scanned no remote file". Verified by: unit
   fixtures in the gate's test.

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
- the `RemoteLoadError` mapping of a failed `user` source is already in the installed
  `ContainerProvider` (Story 2.22); this story only registers the source;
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
NFR-16, NFR-18; KPI-1 as RP-12 restates it ("a remote bump changes no crm source file and no Docker
build input"), as the mechanism only: KPI-1 itself holds after the split (D13); KPI-2. It carries
the #417 wave-start check (RP-15): it edits the render script and the entrypoint.

**Files:**

- `scripts/render-app-config.js`: read `<dist>/remotes/user/<version>/mf-manifest.json` from the
  served tree, fail when absent or when `metaData.remoteEntry.name` is not `remoteEntry.js`, and
  write `<link rel="preload" as="script">` for `remoteEntry.js` and each
  `exposes[routes].assets.js.sync` file before `#app-runtime-config`, with no `crossorigin`;
- the same script reads `<dist>/federation/initial-load-set.json` (Story 3.4) and writes one
  `<link rel="preload" as="script">` per `awaited` file, so the shared chunks that start-up awaits
  are fetched beside the entry, not one hop after it (R3-11); it fails when the file is absent or
  names a file the tree lacks;
- **the disk reads stay in `main()` (RP-24 f).** Both files are read by the script's `main()`,
  which hands their parsed contents to the exported `renderAppConfig()` as arguments;
  `renderAppConfig()` stays a pure function of its inputs and reads no file, because Story 3.7's
  dev plugin calls it with no served tree on disk. A unit row calls `renderAppConfig()` with an
  `fs` double that throws on any call and still gets the hints;
- `scripts/docker-entrypoint.sh` before #417 S18.1; once S18.1 is on `main`,
  `scripts/render-runtime.js` calls the render's `main()` with the served root `/runtime/dist`
  instead (RP-30), in this fixed order: the config block, the preload links, the
  shared-version check (Story 3.18), then `index_sha256` (#417 T18.8.5) over the finished
  shell; bats and unit tests;
- `src/lib/federation/remote-module-loader.ts`: `RemoteModuleLoader` gains `warm(name): void`
  (R4-9). It starts `load(name)`, which registers the remote on first use (Story 3.3), and
  swallows a rejection, so the warm-up never rejects; discovery reports the failure once
  (NFR-18). The catch lives in this covered, mutated class. `src/index.tsx` gains one call,
  `remoteModuleLoader.warm('routes')`, and nothing else: the preload links are HTML that the
  entrypoint renders, so the entry holds no preload code, and this call is what consumes them;
- new `tests/e2e/federation/remote-warm-up.spec.ts` (three desktop engines);
- `tests/e2e/federation/initial-load-set.spec.ts` (Story 3.4, R6-6): the warm-up and the preload
  links add `remoteEntry.js` and the route module's sync files to the start-up requests, so the
  spec's allowed set becomes `entry ∪ awaited ∪` the pinned remote's preloaded files, read from
  the rendered `index.html`, never a literal; its abort-one-`awaited`-file case is unchanged.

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
5. (negative) **Given** `page.route('**/remotes/**')` aborted **When** `/forbidden` loads **Then**
   it renders and the e2e console gate records zero `pageerror`, with no `allowedConsoleErrors`
   entry beyond the per-test `^Failed to load resource:` lines the gate already ignores. Verified
   by: `remote-warm-up.spec.ts`.
6. (positive, R3-11) **Given** the rendered `index.html` **When** any page loads **Then** every
   `awaited` shared chunk has a preload link, its request starts before the entry script has
   run, and start-up consumes it on every URL (no unused-preload warning). Verified by: unit of
   the renderer; the `remote-warm-up.spec.ts` network assertion; the request depth Story 4.2
   records.
7. (negative, R3-11) **Given** a tree with no `federation/initial-load-set.json`, or one naming a
   file the tree lacks **When** the container starts **Then** the entrypoint exits non-zero.
   Verified by: bats.
8. (edge, RP-30, once #417 S18.1 and T18.8.5 are on `main`) **Given** the rendered shell
   **When** a test recomputes `index_sha256` from the served `index.html` **Then** it equals
   the manifest's value, so the preload links and the config block were written before the
   hash. Verified by: unit; the #417 container test.

> Assumption (RP-11, RP-15): on Kubernetes the render init of #418 CRM-AD-2 runs this logic
> against `/runtime/dist`, after the init containers copy each pinned remote into
> `/runtime/dist/remotes/user/<version>/`; until #417 lands its renderer, this story implements
> it in `scripts/render-app-config.js`, and #417's renderer carries it forward. The AWS sandbox
> gets no render step (O4); Story 7.1 names no sandbox work.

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
- `CLAUDE.md` ("Architecture gate integrity"): "in 54 rules" → "in 55 rules", which
  `tests/unit/tooling/depcruise-rules.test.ts` pins (its `CLAUDE.md` rule-count assertion,
  readiness R7-4). The count is the live one at this story's start: Story 1.1 left 51, Story 2.21
  made it 54, Story 2.23 made it 55 (`platform-shared-layers-no-feature-import`, RP-37), the #420
  review made it 56 (`user-module-storybook-from-stories-only`, note 2026-12-10), and Story 8.5
  removes `platform-is-leaf` and the platform-only rule (both run in platform-module from then
  on), leaving 54. If the rule-rot guard reads another count at the wave start, the edit writes
  that count plus one;
- `eslint.config.mjs`: a `no-restricted-imports` entry for `@/api/generated`, `@/api/generated/*`
  and relative paths into `src/api/generated`, in every `src/**` block outside
  `src/modules/user/**` (run summary M6: the generated contract stays at `src/api/` and belongs to
  the module); `tests/unit/config/eslint-policy.test.ts` and `scripts/ci/eslint-gate-fixtures.mjs`
  gain its must-fail case. **The blocks split (R10-4).** Flat config replaces
  `no-restricted-imports` per file, and three blocks match user-module files and other files
  alike: the all-`src/**` block (`eslint.config.mjs:1343-1348`, the only block that reaches
  `src/routes/**`), the module-folder block (`:1358-1379`, `src/modules/*/{store,types,lib,hooks,
utils,config}/**`, which also covers the notifications module) and the module-root block
  (`:1388-1393`, `src/modules/*/config/di.ts`). Each becomes two blocks with the same patterns
  (RP-29, R11-3). The user variant keeps the block's own glob with the module wildcard replaced
  by `user`, without the new entry: `src/modules/user/**/*.{ts,tsx,js,jsx}` (all-`src/**`),
  `src/modules/user/{store,types,lib,hooks,utils,config}/**/*.{ts,tsx}` (module-folder) and
  `src/modules/user/config/di.ts` (module-root). The non-user variant keeps the block's own glob
  and adds `ignores: ['src/modules/user/**']`, with the entry. A bare `src/modules/user/**` on all
  three user variants would let the module-root variant, which comes last, win for every user
  file and strip `authPublicApiImportPattern` and `moduleFeatureBarrelImportPattern`
  (`eslint.config.mjs:511-520`) from user `lib`, `hooks`, `store`, `types`, `utils` and `config`
  files. The shared-source block (`:1350-1356`, which
  ignores `src/modules/**` and `src/routes/**`) and the shell `uiToolkitSeams` entries
  (`:1395-1400`) gain the entry in place. The three seam entries Story 2.10 re-pointed under
  `src/platform/` are gone since Story 8.5;

> Assumption (M6): this ban is ESLint's, not depcruise's, because `.dependency-cruiser.js`
> `options.exclude.path: '^src/api/generated/'` drops every edge into the folder, so a depcruise
> fixture for it could never fire (see Story 2.21).

**Acceptance criteria:**

1. (positive) **Given** the tree **When** `make lint-deps` runs **Then** the rule reports nothing,
   and `depcruise-rules.test.ts` finds the live rule count in `CLAUDE.md`. Verified by: gate; unit.
2. (negative) **Given** a fixture under `src/routes/` importing `src/modules/user/x` **When** the
   fixtures run **Then** the rule fires and nothing else does. Verified by: must-fail fixture.
3. (edge) **Given** the seven `.storybook/` support files **When** the rule runs **Then** they are
   outside its `src/**` scope and Storybook still builds. Verified by: CI `storybook testing`.
4. (negative, M6, R10-4) **Given** a shell file `src/routes/x.ts` importing
   `@/api/generated/graphql` (and a relative-path variant), a notifications-module file under
   `src/modules/notifications/lib/` and one under `src/modules/notifications/hooks/` importing it,
   a shell `src/components/` file and a shell `uiToolkitSeams` file importing it **When** ESLint
   runs **Then** the new entry fails each, while `src/modules/user/lib/x.ts`,
   `src/modules/user/hooks/x.ts` and `src/modules/user/config/di.ts` importing the same specifier
   lint clean, and each split block keeps its old patterns (a `@/features/a/b` probe still fails
   in both variants); **and** (RP-29, R11-3) through the resolved config,
   `src/modules/user/lib/x.ts` importing `@auth/a/b` and one importing
   `@/modules/x/features/y/z` still fail, while `src/modules/user/config/di.ts` resolves today's
   set, `featureBarrelImportPattern` alone, so its `@auth/a/b` import lints clean as today; a
   fixture config whose user variants all name `src/modules/user/**` fails the `lib/` probe.
   Verified by: must-fail and corrected cases in `eslint-policy.test.ts`; Story 2.21's corrected
   case.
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
  merges only the shell set; the platform catalogs it already reads from the installed package
  since Story 8.5 (readiness R7 M-3) stay in the merge unchanged; regenerated
  `src/i18n/localization.json` (143 → 30 user keys removed, platform keys kept);
- `scripts/ci/{check-i18n-parity,i18n-key-scan}.mjs` per set; fixtures;
  `tests/unit/scripts/localization-generator.test.js`. This story keeps only the remote-set split;
  the platform half of the catalog switch is Story 8.5's.

**Acceptance criteria:**

1. (positive) **Given** a first visit to `/sign-in` **When** it renders **Then** every string and
   the `meta.titleKey` title are Ukrainian and no `missingKey` reaches the console. Verified by:
   composed e2e console gate (CI); unit of the registration order.
2. (negative) **Given** fixtures with a key in one remote locale only, a shell `t()` resolving only
   in the remote set, a module `t()` resolving only in the shell set (R6-3), a key duplicated
   across sets, and an empty set **When** `make lint-i18n` runs **Then** each fails. Verified by:
   must-fail fixtures.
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
the module and `src/modules/notifications/**` are in scope; the platform left crm in Story 8.5 and
is mutated in platform-module, Story 8.3); `MUTATION_SHARD_TOTAL` and the matrix index lists in the
mutation workflows if a shard nears its kill switch; the composed-lane spec of AC 4; the
pull-request audit table.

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
4. (positive, composed lane) **Given** the shell with the pinned remote **When** a settings save
   succeeds in the remote **Then** the crm notifications module's bell records and shows the
   outcome, and the seeded notification copy equals the settings toast in both locales (the check
   `seed-copy.test.ts` gave up in Story 1.1, RP-4). Verified by: a composed e2e spec in the
   `tests/e2e/federation/` folder; it is the only notifications-to-user contract left (the
   outlet-store singleton, NFR-17).
5. (negative, RP-10) **Given** every crm tooling test that read a platform path before Story 8.5
   **When** the audit runs **Then** each either reads `nm/` with its non-vacuity assertion or was
   removed with its platform-module counterpart named in the pull-request audit table. Verified by:
   the audit table; `pack-manifest.json` (Story 2.24 AC 7).

**Gates:** standing set, plus `make verify-scaffold`.

### Story 3.17: Stamp a per-build remote version from the source commit

As the team lead,
I want every image build to serve the remote under its own `<semver>-g<sha7>` directory,
so that each published image has a unique immutable path, `remoteEntry.js`, which has no content
hash, is never served stale, and a retained version stays reachable for rollback (RP-12,
readiness R2-7, R2-8).

**Dependency:** dependent on 3.5 (the build script) and 3.6 (the served directory and its probe,
which verify AC 4). It lands in wave W35 beside Story 3.11, after Story 3.8 has edited the
seed-gate recipe (R4-2).

**FRs/NFRs:** FR-20, FR-29 (D6, D13; RP-11, RP-12), FR-55; NFR-13. D7 is superseded by RP-11.

The plain-semver rule is withdrawn (RP-12): autorelease's release commit carries `[skip ci]`
(`autorelease.yml:6`), so published images come from merge commits that still carry the previous
version, and a semver-only path would repeat with new content.

**Files:**

- `Dockerfile`: a new `SOURCE_SHA` build arg in the `build` and `build-test-harness` stages,
  passed to `scripts/build-remote-user.sh`, which appends `-g<sha7>`; `.dockerignore:1` excludes
  `.git`, so the commit cannot be read inside the build. An image build with no `SOURCE_SHA` fails;
- every path that builds the `build`, `build-test-harness`, `production` or `test-harness` stage
  passes `SOURCE_SHA` (the full commit, `git rev-parse HEAD`, or `$GITHUB_SHA` in a workflow);
  none may build without it, because the Dockerfile fails a missing or malformed value (AC 2):
  - `docker-compose.test.yml` `prod.build.args` (`:3-11`) gains `SOURCE_SHA: ${SOURCE_SHA-}`;
    `compose up --build` is the only build path of `make start-prod` (`Makefile:848-850`) and
    `make start-prod-clean` (`:859-860`), and the Makefile exports
    `SOURCE_SHA ?= $(shell git rev-parse HEAD)` to them. An empty value reaches the Dockerfile
    and fails there, so `make lint-compose` still interpolates without the variable and no image is
    ever built unstamped;
  - the Makefile recipes that call `docker build` on these targets: `check-auth-seed-gate`
    (`:470`), `build-out` (`:483`), `scan-image` (`:538`), `sbom` (`:544`), `publish-image`
    (`:562`, beside the existing `RELEASE_GIT_SHA`, only while #417 T18.9.5 has not deleted that
    target) and `check-security-headers` (`:616`);
  - `scripts/ci/docker_perf.sh` `build_image` (`:144-148`) adds `--build-arg SOURCE_SHA=...`,
    the commit of the side being built, for both the head and the base role, and
    `tests/bats/docker_perf.bats` pins it; a base `Dockerfile` that has no such `ARG` only warns;
  - `.github/workflows/sentry-release.yml:39` (`docker build --target build` for source maps)
    adds `--build-arg SOURCE_SHA="$GITHUB_SHA"` through `env`, never `${{ }}` in `run:`;
  - once #417 T18.4.6 and T18.9.5 are on `main` (RP-30): `publish.yml` passes `SOURCE_SHA` to
    the org `service-publish.yml`, and the name is the one #417 T18.8.5's `source_sha` reads;
    #417's new build paths join the AC 6 set: `make test-image` (T18.1.7), the rollback image
    target (T18.1.2) and `Verify.Dockerfile` (T18.7.1). If the org workflow cannot forward a
    build argument, the story escalates;
  - every other image-building workflow job goes through one of these make targets, so it needs
    no edit; the AC 6 test proves it;
- new `tests/unit/tooling/source-sha-build-paths.test.ts`: it collects every `docker build`,
  `docker buildx build` and compose `build:` that names `Dockerfile` across the Makefile,
  `docker-compose*.yml`, `scripts/**/*.sh` and `.github/workflows/*.yml`, resolves the target
  (a compose `target:` or `--target`), and fails when a path that builds one of the four stages
  passes no `SOURCE_SHA`, naming the file and line (AC 6). The `base` dev-container target and
  the `Mockoon`, `Apollo`, `Playwright` and `MemoryLeak` Dockerfiles are outside the set: they
  build no bundle and no remote;
- `tests/unit/tooling/{image-hardening,performance-serving}.test.ts` (the build-arg pin);
  `tests/bats/build_remote_user.bats` (the suffix); `tests/bats/makefile_targets.bats` and
  `make-target-coverage.tsv` where a recipe changes;
- no committed pin (RP-12): the committed `public/index.html` block carries no `remotes` entry
  and Jest supplies fixture pins. Inside PR #420, compose, e2e and the contract check take the pin
  from the remote build on disk, by the rule of Story 3.2 (exactly one version directory under
  `dist/remotes/user/`, or the one `APP_CONFIG_REMOTE_USER_ENTRY` names; several with none named
  fail the start, and zero fail it from Story 3.6 on). After D13 the pin comes from the chart
  values; until D13 the render selects the build-recorded version (RP-32). `autorelease.yml` is
  not edited; `scripts/ci/check-release-version.sh` is not edited.

KPI-1 ("a remote bump changes no crm source file and no Docker build input") holds only after the
split (D13, RP-12): while the remote is built in crm, a remote change is a crm source change. This
story provides the per-build path KPI-1 later relies on; it does not claim KPI-1.

> Assumption: on Kubernetes the image build passes the same `SOURCE_SHA` through crm's
> `publish.yml` and the org `service-publish.yml` (bullet above). After the split `user-module`'s
> own pipeline stamps the remote, and this stamp is removed with the module in the deletion
> pull request.

**Acceptance criteria:**

1. (positive) **Given** `SOURCE_SHA=abc1234…` and `u/package.json` at `0.3.0` **When** the image
   builds **Then** the remote is served under `/remotes/user/0.3.0-gabc1234/`, a valid semver
   prerelease that the Story 2.22 rows accept. Verified by: bats; the Story 3.6 probe (AC 5).
2. (negative) **Given** an image build with no `SOURCE_SHA`, or one that is not 40 hex characters
   **When** the build runs **Then** it fails before the remote build. Verified by: bats;
   `image-hardening.test.ts`.
3. (negative, RP-12) **Given** a committed `/remotes/user/<version>/` literal in
   `public/index.html`, a compose file or the e2e setup **When** the contract test runs **Then** it
   fails naming the file. Verified by: unit (Story 3.2 AC 4).
4. (edge, RP-12, RP-32, inverted) **Given** a fixture tree holding two version directories and
   `dist/federation/remote-user-version.json` naming the current one, with no
   `APP_CONFIG_REMOTE_USER_ENTRY` (the D13 rule; after D13 the chart's `remotes.user.current`
   and `retained[]` play these roles) **When** the current version, the retained version and
   an unknown version are fetched **Then** the current and the retained version answer 200 with
   the immutable `Cache-Control`, only the unknown version answers 404 (status code) without
   `immutable`, and the render pins the current one. Verified by: bats on a real server over
   that fixture tree; the Story 3.6 probe for the current version.
5. (edge) **Given** `make lint-actionlint`, `make lint-zizmor` and `ci-job-hygiene.test.ts` **When**
   they read the changed workflows **Then** all pass with no new permission. Verified by: gates;
   CI `workflow security`.
6. (negative, must-fail, readiness re-check) **Given** every build path listed in Files **When**
   `source-sha-build-paths.test.ts` runs **Then** each passes `SOURCE_SHA`; a fixture copy of
   `docker-compose.test.yml` without the arg, of the `scan-image` recipe without it, and of
   `sentry-release.yml` without it each fail naming the file and line, and a fixture that builds
   `--target base` passes. **And** `make start-prod`, CI `security headers`, `supply-chain
security / image scan`, `sbom / generate` and `dockerfile performance` each build an image
   whose `/app/dist/remotes/user/` holds a `-g<sha7>` directory. Verified by: unit with must-fail
   rows; those CI runs; `docker_perf.bats`.

**Gates:** standing set, plus `bats testing`, CI `workflow security`.

### Story 3.18: Check the remote's shared `requiredVersion` at container start

As the team lead,
I want the container to refuse to start when the pinned remote needs a shared version the crm image
does not provide,
so that a values-only remote bump can never ship a runtime singleton mismatch (RP-13, critique C7).

**Dependency:** dependent on 3.11 (the render reads the remote manifest) and 3.6.

**FRs/NFRs:** FR-54 (AD-18), FR-16; NFR-16, NFR-17. Carries the #417 wave-start check (RP-15): it
edits the render script.

**Files:**

- `scripts/render-app-config.js` today: for the pinned remote, read
  `<dist>/remotes/user/<version>/mf-manifest.json` `shared`, and for every platform key and every
  singleton key compare its `requiredVersion` with the version the crm image provides. The
  provided versions come from the shell build's own MF manifest `shared` entries,
  `<dist>/federation/shell-manifest.json` (the `manifest.fileName` Story 3.4 sets), which hold the
  versions written from the installed manifests (RP-8) and which the image already serves. The
  runtime image has no `node_modules`, so nothing is read from installed manifests at start
  (RP-13). Exit non-zero on any unsatisfied range, naming the key, the range and the provided
  version. Both manifests are read in the script's `main()`, beside Story 3.11's reads, and passed
  to the check as data; `renderAppConfig()` stays pure (RP-24 f), and the unit rows call the check
  with parsed objects, never a tree on disk;
- **the range check is in-file (MISSED-5).** The image ships no `semver` package, so the
  comparison is written inside `scripts/render-app-config.js` and never `require('semver')`; the
  Story 3.2 AC 9 built-ins assertion keeps holding it. It accepts exactly four range forms: an
  exact version (`1.4.0`), a caret range (`^1.4.0`), a tilde range (`~1.4.0`), and a `>=` lower
  bound optionally paired with a `<` upper bound (`>=1.4.0 <2.0.0`). Any other form (`*`, `1.x`,
  `1.4`, a hyphen range, `||`, a bare `<` bound) fails the start closed, naming the key and the
  range, rather than passing unchecked. Q-C writes only caret or exact ranges today;
- unit rows in `tests/unit/scripts/render-app-config.test.js`, one satisfied and one unsatisfied
  row per accepted form (including a prerelease provided version), and one must-fail row per
  rejected form listed above;
- new `tests/fixtures/federation/shell-manifest.json`: the **shape** of the `shared` section of the
  shell manifest as the Story 3.4 CI build emits it (its keys, their fields, the position of each
  `version`), captured once from the first CI run. Every `version` value in it is the placeholder
  `"<installed>"`, never a literal version, so a Dependabot bump of `react`, MUI or the platform
  changes no fixture (readiness re-check). The comparison's unit test substitutes each
  placeholder at test time with the version read from the installed manifest (`nm/package.json`
  for platform keys, the package's own `package.json` for the singletons) before it runs the
  check. That the rsbuild manifest carries a `version` for every provided key is UNVERIFIED
  (RP-13, A65); AC 5 proves it on the real build; #417's renderer (#418 CRM-AD-2) carries the
  check forward, and crm-infrastructure#62 names it (Story 7.1);
- once #417 S18.1 is on `main` (RP-30), `scripts/render-runtime.js` runs this check after the
  config block and the preload links and before `index_sha256` (Story 3.11's order), so a
  mismatch fails the init before the shell is hashed;
- `scripts/docker-entrypoint.sh`, `rsbuild.config.ts` and `check-remote-contract.mjs` are not
  edited; the existing entrypoint bats file and a unit test of the comparison.

**Acceptance criteria:**

1. (positive) **Given** an image whose provided versions (shell manifest `shared` entries) satisfy
   every `requiredVersion` of the pinned remote **When** the container starts **Then** it renders
   and serves. Verified by: bats.
2. (negative) **Given** a fixture remote manifest whose `@vilnacrm/platform-module/di` range is
   `^2.0.0` while the image provides `1.4.0`, and one whose `react` range the image does not
   satisfy **When** the container starts **Then** the entrypoint exits non-zero naming the key,
   the range and the provided version. Verified by: bats must-fail fixtures.
3. (edge) **Given** a remote manifest with a shared key that has no `requiredVersion`, a key the
   image does not provide, or a shell manifest whose entry for a provided key has no `version`
   **When** the check runs **Then** it fails closed. Verified by: bats.
4. (edge) The #417 wave-start check (Epic 2 intro, RP-15).
5. (positive, RP-13) **Given** the fixture above **When** the comparison's unit test reads its
   `shared` section **Then** its key set equals the platform and singleton keys
   `config/federation-shared.mjs` provides (a key-set change comes only from a map edit, never
   from a version bump), every entry has a `version` field, and the check passes once each
   placeholder is replaced by the version read **at test time** from the installed manifests; a
   fixture copy with one `version` field removed fails closed, and so does one with a key the map
   does not provide. No version literal is compared, so the test survives every Dependabot bump.
   **And** the real build is checked: the CI `e2e testing` job boots the test-harness image, whose
   start runs this check over the real `dist/federation/shell-manifest.json`, built from the same
   lockfile, and fails closed on a missing key or `version` (AC 3). Verified by: unit over the
   fixture; the container start in CI `e2e testing` (no workflow edit).
6. (negative, must-fail, MISSED-5) **Given** each accepted range form (exact, `^`, `~`,
   `>=` with and without a `<` bound) **When** the in-file comparison runs **Then** it passes a
   satisfying provided version and fails an unsatisfying one, naming the key, the range and the
   version; **and given** `*`, `1.x`, `1.4`, `1.0.0 - 2.0.0`, `^1.0.0 || ^2.0.0` or `<2.0.0` alone
   **Then** each fails the start closed naming the form; **and** the render still requires only
   Node built-ins (Story 3.2 AC 9). Verified by: unit rows in `render-app-config.test.js`; bats.

> Assumption (A65): the shell manifest's `shared` entries carry each provided version (RP-13,
> UNVERIFIED until AC 5 runs on an rspack build). The runtime image ships no `node_modules`
> (CLAUDE.md, "The deployable image ships no package manager"), so the check cannot read
> installed manifests at start. **Fail-closed rule (readiness R7-8, the architecture §7 wording):**
> the shell manifest's `shared` entries are the only source of the provided versions; a provided
> key with no `version`, or no entry at all, fails the start closed, and there is no fallback
> source: the check never reads the emitted shell entry's share-scope initialisation data, or
> anything else, in its place. If AC 5 shows a missing version, this story stops and the version
> source is re-planned with the owner (RP-13); the check never passes unchecked in the meantime.
> In `@module-federation/manifest` 2.9.4 a provide module enters `shared` only with both a name
> and a version (`dist/ModuleHandler.js:275-283`, `:320-322`), and `dist/ManifestManager.js:112-124`
> copies `version` as is, so a missing version shows up as a missing key, which AC 3 already
> fails closed.
>
> Optional (RP-35): the start may also fail when a pinned or retained remote's manifest names
> a flag the shell no longer declares. It is not required for this story to finish.

**Gates:** standing set, plus `bats testing`.

## Epic 4: Measure the federated shell and apply the fallback C rule

The byte budgets cover both dists, the composed build is measured on the eleven audited URLs
against the unchanged floors, and the D10 decision rule is applied to the result. FRs: FR-48;
NFR-9, NFR-10.

### Story 4.1: Hold the byte budgets over the shell and the remote together

As a performance owner,
I want the entry budgets, raw and gzip, and the bundle-size report to read both dists,
so that moving code into the remote can never hide bytes from a budget.

**Dependency:** dependent on 3.4 (the initial load set, `bundle-size-report.mjs`, the
`bundle-size.yml` filter and `build-input-path-filters.test.ts` it extends), 3.5
(`scripts/build-remote-user.sh`, `build_remote_user.bats` and the `build-remote-user` row), 3.6
(the remote inside both image builds), 3.7 and 3.8 (the seed-gate recipe and its bats rows in the
Makefile files this story edits next). Its wave, W34, follows all five (readiness R6-5).

**FRs/NFRs:** NFR-10; KPI-6 (no edit to `config/performance-budget.json` or a Lighthouse floor:
this story adds the remote to the existing budgets and edits neither, readiness R7-6).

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
6. (edge, RP-30) **Given** #417 S18.3's OpenFeature SDK on `main` (T18.3.2) **When** the shell and
   remote budgets are re-measured on the rebased head **Then** both entry budgets (470 kB raw,
   165 kB gzip) still pass with no edit to `config/performance-budget.json`; an overrun is fixed
   at its source (for example by loading the SDK after first render), never by raising a budget.
   Verified by: CI `bundle size`; `gate ratchet`.

**Gates:** standing set, plus CI `bundle size` and the `bats` make-target contract; `gate ratchet`
sees no budget change.

### Story 4.2: Measure the composed build on the eleven audited URLs

As the owner,
I want desktop and mobile Lighthouse, the serial request depth and the transfer sizes recorded for
every audited URL against `main`,
so that the D10 decision rests on numbers, not expectation.

**Dependency:** dependent on 3.16, 4.1.

**FRs/NFRs:** FR-48; NFR-9; KPI-5 (Lighthouse floors on every audited URL), KPI-6 (no edit to
`config/performance-budget.json` or a floor). KPI-1 and KPI-2 are not measured here; they stay
with Stories 3.11 and 7.1 (critique finding 9).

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
4. (edge, RP-30) **Given** #417 S18.3's SDK on `main` **When** the table is built **Then** it is
   built on a head rebased past S18.3, and the mobile floor holds with no floor edited. Verified
   by: CI `performance testing`; `gate ratchet`.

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
> source in this PR and from the `user-module` package after the split (architecture §9). This file
> does not pre-write fallback C stories.

**Acceptance criteria:**

1. (positive) **Given** every floor held **When** the rule is applied **Then** the verdict
   "option A (the federated remote) holds" is recorded with the measured margins. Verified by:
   decision note.
2. (negative) **Given** a floor missed **When** the rule is applied **Then** no floor or budget is
   raised and `correct-course` is triggered toward fallback C. Verified by: `gate ratchet`;
   decision note.
3. (edge) **Given** a pass that depends on preload hints **When** the verdict is written **Then** it
   names the hints as load-bearing, so the Kubernetes requirements doc (Story 7.1) keeps them.
   Verified by: review of the note and Story 7.1.

**Gates:** standing set.

## Epic 5: Publish the test-harness image

crm publishes the test-harness image the remote repository tests against (FR-39). Under O3 crm no
longer builds, versions or releases the platform: Stories 5.1–5.3 moved to platform-module (Story
8.2), and Story 5.4 moved forward to Story 2.24 (RP-6). The four stubs keep their ids so older
references resolve; they are not counted as stories. FRs: FR-39.

### Story 5.1: Build the platform tarball and its API report

Moved to Story 8.2 (O3, RP-6).

### Story 5.2: Version the platform package

Moved to Story 8.2 (O3, RP-6).

### Story 5.3: Release the platform tarball with provenance and a signature

Moved to Story 8.2 (O3, RP-6).

### Story 5.4: Publish the gate-policy pack and check its copies

Moved to Story 2.24 (O3, RP-6).

### Story 5.5: Publish the test-harness image the remote tests against

As a remote developer,
I want crm to publish its test-harness image per release,
so that `user-module` runs the composed e2e and contract lanes against the real shell (FR-39).

**Dependency:** dependent on 3.16 and 2.24 (the release job that attaches the pack).

**FRs/NFRs:** FR-39, FR-40 (inputs); NFR-14, NFR-15.

**Files:** the publish path of whichever pipeline is live when the wave starts (RP-15):

- before #418 T18.9.5: Makefile `publish-test-harness-image` (push to GHCR under the version tag,
  record the digest, cosign sign), called from `autorelease.yml`;
- after #418 T18.9.5, which removes GHCR login, `make publish-image`, attestation and cosign from
  autorelease: the harness image is published through `publish.yml` → the org
  `service-publish.yml`, signed and digest-pinned like the crm image, and `autorelease.yml` is not
  edited;
- bats; `main-verification.test.ts` (or the `publish.yml` shape test #418 adds).

**Acceptance criteria:**

1. (positive) **Given** a release **When** it is cut **Then** the harness image is pushed by digest
   and signed through the live pipeline. Verified by: bats; unit on the workflow shape.
2. (negative) **Given** a push that returns no digest **When** the publish step runs **Then** it
   fails and signs nothing. Verified by: bats.
3. (edge) **Given** the harness image **When** the seed gate's opted-in control runs **Then** the
   seam is present in it and absent from `production`. Verified by: CI `preloaded-auth seed gate`.
4. (edge) The #417 wave-start check (Epic 2 intro, RP-15), applied to #418 T18.9.5.

**Gates:** standing set, plus `bats testing` and CI `workflow security`.

## Epic 6: Bootstrap the `user-module` repository

A ready-to-push companion for the new repository: one bootstrap script that copies the module and
its tests, overlays the configuration, and wires the gates, contracts, lanes, release and the
gate-policy drift job. This is phase E of RP-6: `user-module` installs the platform from the
platform-module release URL, never from a crm asset (D4 as amended). No notifications path enters
its tree or its history (O1, RP-5). FRs: FR-36, FR-40–FR-45.

### Story 6.1: Write the bootstrap script, its file lists and its overlay

As the owner,
I want `scripts/user-module/bootstrap.sh` to produce the first commit of `user-module` from this
tree, so that the new repository starts from the exact code this pull request proved.

**Dependency:** dependent on 4.3, 2.24 (the gate pack) and 8.1 (the shared `git-filter-repo`
installer).

**FRs/NFRs:** FR-41 (with M6: `src/api/{generated,contracts}` and `codegen.ts` are kept at the
same paths); NFR-4, NFR-5, NFR-15, NFR-23.

**Files:** `scripts/user-module/bootstrap.sh` (a fresh clone of crm, then `git filter-repo` with
`--paths-from-file scripts/user-module/keep.list`, authors and dates preserved, then a second pass
that drops the notifications paths from every commit, then the copy list and the overlay),
`scripts/user-module/{keep,copy}.list` (the copy list includes the settings e2e helpers that Story
1.1 moved to `tests/e2e/utils/`), `scripts/user-module/overlay/**` (package manifest that installs
`@vilnacrm/platform-module` from its platform-module release URL, as crm does since Story 8.5,
rsbuild remote config, jest and stryker configs, `commitlint.yml`, CODEOWNERS); `make lint-shell`,
actionlint and zizmor scopes widened to the overlay workflows;
`tests/unit/tooling/ci-config-gates.test.ts`, which pins the zizmor arguments, follows the widened
scope in this story (R3-7: the scope grows and no pin is dropped);
`tests/bats/user_module_bootstrap.bats`; `tests/unit/tooling/ci-job-hygiene.test.ts` widened once,
here, to read `scripts/user-module/overlay/.github/workflows/*.yml` as well (a scope growth), so
Stories 6.2–6.5 and 6.7 add workflows without editing the test.

`git filter-repo` is on no image and not on the host today. `bootstrap.sh` first calls
`scripts/bootstrap/install-git-filter-repo.sh`, which Story 8.1 created: it downloads one pinned
release of `git-filter-repo`, checks it against a sha256 pinned in the script, and only then puts
it on `PATH` for the run. It is a maintainer-run script on the host, never a CI step; the bats
tests stub the download.

The keep-list excludes the notifications paths explicitly (RP-5): `src/modules/notifications/**`,
`tests/{unit,integration,e2e}/modules/notifications/**`, the two `tests/unit/config/notification*`
tests, and the pre-move history `src/modules/user/features/notifications/**` and
`tests/{unit,integration,e2e}/modules/user/features/notifications/**`. Those pre-move paths match
the `src/modules/user` prefix, so a prefix keep-list alone would carry them; the second
`--invert-paths` pass removes them. The exact `git filter-repo` syntax is UNVERIFIED and pinned
when the script is written.
If #417 S18.3 is on `main`, the keep-list also carries T18.3.6's user-service transport gates
in module code and their caller-listing test, and the copy list carries the `@deployed` rows
of `tests/e2e/deployed-subset.tsv` that name the moved user-flow specs.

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
5. (negative, NFR-23, RP-5, readiness R7-5) **Given** the filtered history **When** the path
   check runs **Then** it applies Story 8.1's NFR-23 rule (Story 8.1 AC 2): the script fails on
   any path that contains `modules/notifications` or `features/notifications`, on any path, old
   or new, of a file Story 1.1 or Story 1.2 moved into the notifications module (the Story 1.2
   pre-move paths under `src/hooks/use-*notification*` and
   `src/components/ui-{notification-history,bell-notice,notification-content}/`, with their
   tests, name no `notifications` segment, so the substring rule alone would miss them), and on
   any path that `keep.list` does not match. Both notifications locations are absent from every
   commit: the module path `src/modules/notifications/**` and the pre-move
   `src/modules/user/features/notifications/**`, with their test paths under either name and the
   two `tests/unit/config/notification*` tests. Authors and committer dates equal crm's for the
   kept commits. The moved-file list is read with `git log --follow --name-only` over the Story
   1.1 and 1.2 targets, as Story 8.1 reads its pre-move paths. Verified by: bats on a fixture
   repository, each a must-fail case: one stray path, one seeded
   `src/modules/user/features/notifications/x.ts` in an early commit, one seeded
   `src/modules/notifications/x.ts` in a later commit, and one seeded pre-move
   `src/components/ui-bell-notice/index.tsx` in an early commit that a later commit moves to
   `src/modules/notifications/features/notifications/components/ui-bell-notice/index.tsx`.
6. (edge) **Given** an overlay TypeScript file with a type error **When** `make lint-tsc` runs in
   crm **Then** it fails, proving the overlay sits inside the root `include`. Verified by: gate
   (must-fail checked once in the pull-request note).
7. (negative, R2-3) **Given** the shared installer with no pinned version or no pinned digest, a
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

**Gate families (readiness R6-2, mirroring Story 8.3).** The overlay runs every gate crm runs on
the module today, at crm's thresholds. One row per family; each is a `make` target in the owning
story's `make/*.mk` and a job in that story's workflow. The `Owner` column says which Epic 6 story
wires it:

| Family       | Owner | What runs, at crm's thresholds                                       |
| ------------ | ----- | -------------------------------------------------------------------- |
| coverage     | 6.2   | Jest unit and integration at 100 %, console gate in every setup file |
| mutation     | 6.2   | Stryker `break` 100 with the TypeScript checker, sharded             |
| eslint       | 6.2   | the `src/**` blocks, resolved-severity snapshot from the pack        |
| class-naming | 6.2   | the selectors from the packed `config/class-naming-policy.js`        |
| di-rules     | 6.2   | the DI collaborator rules over the overlay `di-collaborator-paths`   |
| compat       | 6.2   | `compat/compat` over the packed `config/browser-support.json`        |
| tsc          | 6.2   | `tsc --noEmit` under crm's strictness flags                          |
| depcruise    | 6.2   | the module rules and the rule-rot guard                              |
| jscpd        | 6.2   | `.jscpd.json` values from the pack snapshot                          |
| metrics      | 6.2   | rust-code-analysis with the packed `config/metrics-policy.json`      |
| i18n         | 6.2   | locale parity and key resolvability over the module catalogs         |
| a11y-unit    | 6.2   | jest-axe through `expectNoA11yViolations` on the module pages        |
| storybook    | 6.2   | the Storybook build of the module stories                            |
| byte-budgets | 6.2   | Rspack raw hints and the gzip per-asset report, packed budget file   |
| markdown     | 6.2   | markdownlint with the packed `.markdownlint.yaml`, Prettier check    |
| docs         | 6.2   | `make lint-docs` and `make check-adr-drift`                          |
| licences     | 6.2   | the SPDX allowlist over the production tree                          |
| lockfile     | 6.2   | `bun.lock` provenance (npm plus the platform-module tarball pair)    |
| shell        | 6.2   | ShellCheck over the overlay scripts                                  |
| actionlint   | 6.2   | actionlint over the workflows                                        |
| zizmor       | 6.2   | zizmor, digest-pinned, pedantic persona, medium severity             |
| codeql       | 6.2   | CodeQL `security-extended` on pull request, push and weekly          |
| gitleaks     | 6.2   | full-history gitleaks with the seeded-key positive control           |
| trivy        | 6.2   | Trivy over the production closure, fixable HIGH and CRITICAL         |
| commitlint   | 6.2   | commitlint on the squash header and every commit                     |
| gate-ratchet | 6.2   | the ratchet over the overlay `config/gate-thresholds.manifest.json`  |
| gate-copies  | 6.2   | `lint-gate-copies` against the pack                                  |
| contracts    | 6.3   | `codegen-check`, `contract-diff`, `check-contract-drift`             |
| e2e          | 6.4   | the moved specs against the harness image, three desktop engines     |
| mobile       | 6.4   | the mobile touch and visual lanes of the moved specs                 |
| visual       | 6.4   | the moved visual specs against the harness image                     |
| a11y-e2e     | 6.4   | axe route scans and the keyboard contract on the user routes         |
| lighthouse   | 6.4   | Lighthouse on the user URLs at the packed `lighthouserc` floors      |
| remote-check | 6.4   | the overlay `check-remote-contract` against the harness manifest     |
| release      | 6.5   | seed scan, signed digest-pinned artifact image, SBOM                 |
| policy-drift | 6.7   | weekly `check-gate-policy-drift`                                     |

The byte budgets stay in the module's build: the per-route raw and gzip sums that need the
shell's initial load set (Story 4.1) are crm's, measured in crm against the pinned remote.

**Files:** `scripts/user-module/overlay/make/gates.mk` (the overlay Makefile includes `make/*.mk` by
wildcard, so no story edits a shared Makefile), one target per family owned by 6.2 above, its
`static testing` workflow and the CodeQL and supply-chain workflows, one job per 6.2 family named
so its check run is `<workflow name> / <job name>`, `tests/bats/user_module_gates.bats` on a
bootstrapped tree; the overlay `config/di-collaborator-paths.js` for the module's own paths (the
Story 2.24 split); `lint-gate-copies` runs `check-gate-copies.mjs --consumer user-module`;
`tests/fixtures/gates/<family>/` in the overlay, one must-fail fixture per 6.2 family, and a
`make gate-fixtures` target that fails unless each family's gate fails on its fixture;
new crm-side `scripts/user-module/gate-families.tsv` (the table above: family, owner, `make`
target, `<workflow name> / <job name>`, fixture directory), which is the `user-module` required
check list the org admin uses (Story 6.6); new crm unit test
`tests/unit/tooling/user-module-gate-overlay.test.ts` (AC 5–6). It checks the rows owned by 6.2
here, because Stories 6.3–6.5 and 6.7 land in parallel or later; Story 6.6, which depends on
every 6.x, drops that owner filter so every row is checked (Story 6.6 Files).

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
5. (negative, readiness R6-2) **Given** the 6.2 rows of `gate-families.tsv` **When**
   `user-module-gate-overlay.test.ts` runs in crm **Then** each has a `make` target in the overlay,
   a workflow job whose check-run name equals its row, and a non-empty fixture directory; the
   table's family set equals Story 8.3's 26 shared families (all but its platform-only
   `platform-api`; its `a11y` named `a11y-unit` here) plus
   `byte-budgets` and the nine 6.3–6.7 families, 36 rows; a fixture copy with one family's
   target, job or fixture removed, or a crm `make lint` member with no family, fails naming it.
   **And when**
   `make gate-fixtures` runs in the companion pull request **Then** each 6.2 family's gate fails
   on its own fixture. Verified by: unit with must-fail rows; `user-module` CI in the Story 6.6
   companion pull request.
6. (negative) **Given** every 6.2 overlay workflow with a `pull_request` trigger **When** the
   test collects its `<workflow name> / <job name>` pairs **Then** the set equals the 6.2 rows of
   `gate-families.tsv` in both directions; an extra job, a missing row or a renamed job fails
   naming it. Verified by: unit with must-fail rows.

**Gates:** standing set, plus `bats testing`.

### Story 6.3: Wire the contract checks into the overlay

As a remote developer,
I want `make/contracts.mk` to run codegen, the contract diff and the contract-drift check against
user-service,
so that the remote owns its API contracts as crm did.

**Dependency:** dependent on 6.1.

**FRs/NFRs:** FR-43 (M6).

**Files:** `scripts/user-module/overlay/make/contracts.mk`, the contract workflow,
`tests/bats/user_module_contracts.bats`, and the `contracts` row's must-fail fixture under the
overlay `tests/fixtures/gates/contracts/`, its job named as its `gate-families.tsv` row (Story 6.2,
readiness R6-2). `codegen.ts` and `src/api/{generated,contracts}` keep crm's paths (run summary
M6), so the copied codegen and contract scripts run unchanged.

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

**Files:** `scripts/user-module/overlay/docker-compose.test.yml`, `make/lanes.mk` with one target
per 6.4 family of the Story 6.2 table (`e2e`, `mobile`, `visual`, `a11y-e2e`, `lighthouse`,
`remote-check`; Lighthouse runs on the user URLs at the floors of the packed `lighthouserc`
snapshot, readiness R6-2), the lane workflows with one job per family named as its
`gate-families.tsv` row, one must-fail fixture per family under the overlay
`tests/fixtures/gates/<family>/`, the overlay's copy of `check-remote-contract` pointed at the
harness's shell manifest by a flag (crm's script is not edited),
`tests/bats/user_module_lanes.bats`. Under static-web-server the harness mounts the remote build
under `/runtime/dist/remotes/user/<version>/` before the render runs (RP-15, #418 CRM-AD-2); under
`serve` it mounts it at `/app/dist/remotes/user/<version>/`. The version is the build's
`<semver>-g<sha7>` (RP-12), read from the build output, never a committed literal. The lanes
run the `@deployed` rows the keep-list carried, if #417 S18.7 has landed.

**Acceptance criteria:**

1. (positive) **Given** the harness image and a fresh remote build **When** the lanes run **Then**
   they serve the build under `/remotes/user/<version>/` and run the moved specs. Verified by: bats
   on the compose config, one case per server layout.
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
I want each `user-module` build to publish a signed, digest-pinned artifact image with a seed-free
bundle,
so that crm's chart values can pin a verified version and its pods can copy it in (FR-45, RP-11).

**Dependency:** dependent on 6.1.

**FRs/NFRs:** FR-45, FR-55 (AD-18); NFR-14, NFR-18.

**Files:** the overlay `publish.yml` calling the org `service-publish.yml` (the same reusable
workflow #418 T18.9.5 moves crm to), an artifact-image `Dockerfile` that holds only
`/remotes/user/<version>/` (the `<semver>-g<sha7>` directory, RP-12), `make/release.mk` (the
image build, the seed scan, the version stamp from `SOURCE_SHA`), the overlay `autorelease.yml`
for the changelog and the GitHub release (the package `@vilnacrm/user-module` starts at
`0.1.0` under the same 0.x rules as platform-module, O6 and O7: the overlay's version rule and
changelog configuration never cut `1.0.0` from a breaking commit, and a bump to `1.0.0` or above
needs a `Release-As: <head version>` trailer on a commit in the checked range),
`tests/bats/user_module_release.bats`, and the `release`
row's must-fail fixture under the overlay `tests/fixtures/gates/release/`, its job named as its
`gate-families.tsv` row (Story 6.2, readiness R6-2). The artifact image ships `.br` and `.gz`
copies of each remote file, unless #417 confirms that the server's dynamic compression covers
`/remotes/`.

> Assumption: whether Renovate or the `user-module` release App opens the crm values pull request
> that bumps `remotes.user` is an owner question (run summary, RP-11). This story publishes the
> image and records its digest; it opens no crm pull request.

**Acceptance criteria:**

1. (positive) **Given** a build on `main` **When** the publish workflow completes **Then** the
   artifact image is pushed by digest, signed, holds exactly one `/remotes/user/<version>/` tree
   and nothing else, and the digest is in the run summary. Verified by: bats on the workflow shape
   and on the image file list.
2. (negative) **Given** a bundle containing a seed identifier **When** the release scans it **Then**
   it fails before publishing. Verified by: bats.
3. (edge) **Given** `zizmor --persona pedantic` **When** it reads the release workflow **Then** it
   passes. Verified by: `make lint-zizmor`.
4. (edge, R2-17) **Given** the overlay `autorelease.yml` **When** `ci-job-hygiene.test.ts` and
   `make lint-actionlint` read it **Then** both pass. Verified by: unit; gate.
5. (edge) **Given** the artifact image **When** its file list is read **Then** each text file
   under `/remotes/user/<version>/` has a `.br` and a `.gz` copy, or the pull-request note
   links #417's confirmation that dynamic compression covers `/remotes/`. Verified by: bats on
   the image file list.
6. (negative, must-fail, O7) **Given** the overlay's release workflow and version rule **When**
   they run on the first release **Then** the version is `0.1.0`; **and given** a base at `0.1.0`
   and a `type!:` or `BREAKING CHANGE:` commit **Then** the computed release is `0.2.0` and
   never `1.0.0`, a head that cuts `1.0.0` with no `Release-As: 1.0.0` trailer in the checked
   range fails naming the trailer, and the same head with the trailer passes. Verified by: bats.

**Gates:** standing set, plus CI `workflow security`.

### Story 6.6: Prepare the companion hand-off

As the owner,
I want the companion ready to push the moment the org admin creates `user-module`,
so that the new repository opens with a pull request instead of a hand copy.

**Dependency:** dependent on 6.2, 6.3, 6.4, 6.5, 6.7.

**FRs/NFRs:** FR-41.

**Files:** `scripts/user-module/README.md` (steps: create repository, run bootstrap, push, open the
draft pull request, require the check runs of the `scripts/user-module/gate-families.tsv` rows whose
workflow runs on `pull_request` (never the weekly `policy-drift` or the release job), mark it ready
after crm's first release after merge); `tests/unit/tooling/user-module-gate-overlay.test.ts` drops
its owner filter, so every row of the Story 6.2 table, the 6.3–6.5 and 6.7 rows included, needs
its `make` target, workflow job and fixture (readiness R6-2).

> Assumption: the companion pull request stays draft until crm's first post-merge release
> publishes the gate pack and the harness image (C5); the platform comes from the platform-module
> release of Story 8.4, which exists before PR #420 merges (RP-6).

**Acceptance criteria:**

1. (positive) **Given** `user-module` exists **When** the README steps run **Then** a draft pull
   request opens with the bootstrapped tree. Verified by: dry run of the script into a scratch
   repository (bats).
2. (negative) **Given** `user-module` does not exist **When** the steps are read **Then** they stop
   at step 1 and name the org admin as owner. Verified by: README review.
3. (edge) **Given** the README **When** `make lint-docs` runs **Then** every command and link
   resolves. Verified by: gate.

**Gates:** standing set, plus `make lint-docs`.

### Story 6.7: Report gate-policy drift weekly in the overlay

As a remote developer,
I want a weekly job in `user-module` that opens one tracking issue when crm has released newer gate
policies than the pinned pack,
so that the remote's gates never silently fall behind crm's (architecture §12, AD-15).

**Dependency:** dependent on 6.2.

**FRs/NFRs:** FR-36; NFR-19.

**Files:**

- `scripts/user-module/overlay/.github/workflows/gate-policy-drift.yml` (`schedule` weekly and
  `workflow_dispatch`, never `pull_request`; `timeout-minutes`; least permissions:
  `contents: read`, `issues: write`);
- `scripts/user-module/overlay/make/drift.mk` target `check-gate-policy-drift`, running
  `scripts/user-module/overlay/scripts/ci/check-gate-policy-drift.sh`;
- the script takes the latest crm release as the maximum of `releases/latest` and the highest
  semver tag (the `check-contract-drift.sh` rule), compares it with the pinned pack version, and
  upserts one `gate-policy-drift` issue through the shared `scripts/ci/upsert-audit-issue.sh`;
- `tests/bats/user_module_gate_policy_drift.bats` with a stubbed `gh`;
- the `policy-drift` row's must-fail fixture under the overlay
  `tests/fixtures/gates/policy-drift/`, its job named as its `gate-families.tsv` row (Story 6.2,
  readiness R6-2).

**Acceptance criteria:**

1. (positive) **Given** a pinned pack equal to crm's latest release **When** the job runs **Then**
   it exits 0 and opens no issue. Verified by: bats.
2. (negative) **Given** crm's highest tag newer than `releases/latest` and newer than the pin
   **When** the job runs **Then** it upserts one `gate-policy-drift` issue naming both versions,
   and a second run with the same gap comments nothing new. Verified by: bats (stubbed `gh`).
3. (negative) **Given** the release lookup fails **When** the job runs **Then** the run is red and
   no issue is written. Verified by: bats.
4. (edge) **Given** the workflow **When** `make lint-actionlint`, `make lint-zizmor` and
   `ci-job-hygiene.test.ts` read it **Then** all pass. Verified by: gates.

**Gates:** standing set, plus `bats testing`, CI `workflow security`.

## Epic 7: Kubernetes requirements, ADRs, docs and the final gate

The Kubernetes serving requirements are written down and handed to the team lead through
crm-infrastructure#62, rewritten for Kubernetes as a sub-issue of crm#417 (O4, RP-18), ADR-007
and ADR-008 are reconciled and approved, the documentation describes the federated shell and the
platform repository, and the FR/NFR gate passes. No AWS, S3,
CloudFront, `routing.js`, `deploy_content.py` or buildspec work is planned or handed off (RP-11).
FRs: FR-46, FR-47, FR-49, FR-50, FR-55.

### Story 7.1: Write the Kubernetes requirements doc and link the hand-off issue

As the team lead,
I want one document listing every Kubernetes change the remote needs, and crm-infrastructure#62,
rewritten for Kubernetes as a sub-issue of crm#417, tracking it,
so that I can apply it outside PR #420 without reading the pull request (RP-18).

**Dependency:** dependent on 3.16, 3.18, 4.3.

**FRs/NFRs:** FR-50, FR-55 (AD-18; architecture §13, "Kubernetes serving (O4, RP-11..RP-18)");
NFR-13. D14 is superseded by RP-18.

**Files:** new `docs/infrastructure/user-remote-kubernetes.md`, with the architecture §13 items and
their acceptance recipes:

- **served by the shell pods:** crm's static-web-server pods serve `/remotes/user/<version>/` from
  `/runtime/dist/remotes/user/<version>/`, behind the same `HTTPRoute` and CSP, with no new
  origin, Service, route rule or CSP source (RP-11);
- **bytes from a signed artifact:** the `user-module` artifact image of Story 6.5, published through
  `service-publish.yml` and admitted by E6 and E8; crm values pin `remotes.user.current` and
  `remotes.user.retained[]` as `{version, digest}`, five versions retained (CRM-AD-7); one init
  container per pinned version copies its tree before the render init (E7 S7.8);
- **version:** `<semver>-g<sha7>` per build (RP-12, Story 3.17);
- **render:** the #418 CRM-AD-2 render reads the on-disk `mf-manifest.json`, writes `remotes.user`
  and the preload hints (Story 3.11, including the hints Story 4.3 called load-bearing), checks the
  shared `requiredVersion` (Story 3.18, RP-13), and fails the start under `APP_CONFIG_REQUIRE=true`;
- **server floors:** the four RP-14 floors of Story 3.6 in the SWS TOML; the FR-21 remedy is
  #417's S18.1 decision (RP-36), and a miss under `/remotes/` answers 404, never the shell and
  never `immutable`;
- **promotion and rollback (RP-33):** a remote bump is a crm values pull request that reaches
  production as a new `deploy/prod` commit through the canary, after `deploy/verify` and
  `deploy/test-e2e` succeed; #417 CRM-NFR-7 (T18.4.2) covers `/remotes/` as well as `/static/`;
  rollback keeps the retained versions; a bare `service-rollback.yml` reset stays a failure
  mode until the org confirms every promotion and rollback adds a commit; before a rollback,
  CI runs the RP-13 shared-version check against the remote pin the rollback keeps;
- **the D13 period (RP-32):** the chart leaves `APP_CONFIG_REMOTE_USER_ENTRY` unset and the
  render selects the image's own build-recorded version; `remotes.user.current` and
  `retained[]` apply only after D13;
- **chart pieces for crm-infrastructure#62**, each named against the #417 task that creates
  the file: the `deploy/chart` files of T18.4.1, T18.4.2, T18.4.11 and T18.7.7;
  `remotes.user.current` and `remotes.user.retained[]` in `values.schema.json` and
  `values-preview.yaml`; a `/remotes/` `PathPrefix` on the canary route and in the 5xx abort
  metric, with the old `current` in the new `retained[]`; remote init containers ordered
  before the render init, with a helm-unittest assertion; the `emptyDir` `sizeLimit` as the
  shell plus (retained + 1) remote trees; the `Verify.Dockerfile` full lane mounting the
  pinned `user-module` artifact; and 404, not 403, for a missing `/remotes/` file in the
  deployed-shell check;
- **KPI-1** as RP-12 restates it: a remote bump changes no crm source file and no Docker build
  input. It is never met by widening #418's `paths-ignore` (critique G6);
- **CloudFront:** stays a values switch (org ADR-27, RP-17); error caching and header forwarding
  belong to E3, and no `/remotes` behaviour is added;
- **known limit of `serve`:** the JSON 404 without policy headers (R5-8) lasts only while `serve`
  is live; #417 S18.1 retires it.

The hand-off issue is crm-infrastructure#62, which the owner reopened on 2026-12-08 and rewrote in
place for Kubernetes, linked as a sub-issue of #417 (E18); its AWS scope (bucket layout,
`routing.js`, `deploy_content.py`, buildspec) is dropped, and crm#430 is closed as a duplicate of
it (RP-18 as amended). Its prerequisites, linked in bootstrap-infrastructure: E6 and E8 admitting
an artifact-only `user-module` image; E7 S7.8 init-container ordering before the render init; E3 if
CloudFront stays on. Assumption: crm-infrastructure is archived under E11, so #62 is tracked there
until the archive and then moves with the program if needed.

The doc names a make target in a code span only when the target exists in crm's Makefile at the
time it lands; #417's planned targets are named in prose (critique G7), because
`make lint-doc-references` fails on an unknown target.

**Acceptance criteria:**

1. (positive) **Given** the doc **When** `make lint-docs` runs **Then** links and commands resolve,
   and every code-span make target exists. Verified by: gate.
2. (negative) **Given** the pull request **When** its diff is reviewed **Then** it changes no
   chart, values file, workflow outside crm's own CI, or Terraform, and names no S3, CloudFront
   behaviour, `routing.js`, `deploy_content.py` or buildspec work; **and** crm-infrastructure#62
   links the doc and is linked from the pull request. Verified by: diff review; the issue link.
3. (edge) **Given** a rollback **When** the doc's steps are followed **Then** only the values pin
   changes, and a retained version answers 200. Verified by: Story 3.11 bats (rollback case);
   Story 3.17 AC 4.
4. (edge) **Given** the acceptance recipes **When** they are read **Then** each names its expected
   status and headers: `remoteEntry.js` 200 immutable, nosniff and CORP; `mf-manifest.json` 200;
   a missing file and an unknown version 404 `no-cache`; a directory with no listing; `/sign-in`
   200 with the unchanged CSP and the pinned `remotes.user`; an unsigned or tag-pinned remote image
   rejected at admission. Verified by: review against Story 3.6 and Story 3.17.
5. (negative, RP-33) **Given** a crm rollback whose kept remote pin needs a shared version the
   older crm image does not provide **When** the doc's rollback check runs in CI **Then** it
   fails before the rollback commit, naming the key and the range. Verified by: review of the
   doc's recipe against Story 3.18's check.

> Assumption: the doc path `docs/infrastructure/user-remote-kubernetes.md` replaces the earlier
> `user-remote-handoff.md`; no file of that name exists yet.

**Gates:** standing set, plus `make lint-docs`.

### Story 7.2: Reconcile the ADR-008 draft

As a reviewer,
I want ADR-008 to describe option 4 as built: the platform in `platform-module`, released from there
and installed by URL,
so that its entries, versioning and release match Epic 8 and Story 2.24 (O3).

**Dependency:** dependent on 8.5 and 2.24.

**FRs/NFRs:** FR-46, FR-51, FR-52.

**Files:** `docs/adr/008-platform-module-package.md` (status stays Proposed), `docs/adr/README.md`.
ADR-008 records option 4, the 0.1.0 start (O7, which reverses RP-9), the O6 names, the second
sanctioned lockfile tarball (RP-7), the pin verifier and drift job, and that its `notifications`
entry is the outlet-store port, not the notifications module, which stays in crm (RP-2).

> Assumption: ADR-008 is already drafted in this worktree; this story reconciles it, not rewrites
> it. #418's planned "ADR 007" takes the next free number (RP-15).

**Acceptance criteria:**

1. (positive) **Given** the ADR **When** `make lint-adr` runs **Then** it passes, and its entry list
   equals the installed `nm/package.json` `exports` (platform-module 0.1.0 or later). Verified by:
   gate; review.
2. (negative) **Given** an entry named in the ADR but not exported, or a sentence that has crm
   build or release the platform **When** it is reviewed **Then** it is removed. Verified by:
   review.
3. (edge) **Given** the Deciders line **When** it is read **Then** it names @kravalg. Verified by:
   `make lint-adr`.

**Gates:** standing set, plus `make lint-docs`.

### Story 7.3: Update the documentation

As a contributor,
I want CLAUDE.md, the module READMEs and the architecture docs to describe the federated shell and
the platform repository,
so that no document still sends work into `src/modules/user` as shell code or into `src/platform/`.

**Dependency:** dependent on 6.6, 7.1, 7.2.

**FRs/NFRs:** FR-47.

**Files:** `CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `SECURITY.md`,
`CONTRIBUTING.md`, `src/routes/README.md`, `src/modules/user/README.md`,
`src/modules/notifications/README.md` (created by Story 1.1) and `docs/state-architecture.md`.
The runtime-config README and the platform README left crm with the platform (Story 8.5); crm's
docs link to them in platform-module. FR-47 names every one of them (R3-9).

**Acceptance criteria:**

1. (positive) **Given** the docs **When** `make lint-docs` and `make lint-md` run **Then** both
   pass. Verified by: gates.
2. (negative) **Given** a documented command or path that no longer exists, including any
   `src/platform/` path **When** the gates run **Then** they fail. Verified by:
   `make lint-doc-references`, `make lint-doc-links`.
3. (edge) **Given** `src/modules/notifications/` **When** `make lint-doc-coverage` runs **Then** it
   has a README. Verified by: gate.

**Gates:** standing set, plus `make lint-docs`.

### Story 7.4: Approve ADR-007 and ADR-008 with the measured outcome

As the owner,
I want both ADRs moved to Approved with the FR-48 result recorded,
so that the decision is closed on evidence (M5).

**Dependency:** dependent on 4.3, 7.2. **Externally blocked: owner approval of ADR-007 and
ADR-008** (@kravalg). No implementer can close this story alone; it waits in its wave until the
approval is recorded on the pull request, and Story 7.5 waits with it.

**FRs/NFRs:** FR-46 (AD-16), FR-48 (record); M5.

**Files:** `docs/adr/007-user-module-federated-remote.md`,
`docs/adr/008-platform-module-package.md`, `docs/adr/README.md`.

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

## Epic 8: platform-module repository

The platform leaves crm for its own repository, `VilnaCRM-Org/platform-module`, before the user
module does (O3, ADR-008 option 4). Epic 8 is numbered last but runs between Epic 2 and Epic 3
(waves W24–W27): phase B (Stories 8.1–8.4) creates the repository and its first release, and phase C
(Story 8.5) switches crm to the installed package (RP-6). FRs: FR-1, FR-51–FR-53; AD-17.

Rules for the whole epic:

- The platform ships as a GitHub release tarball installed by URL, the ui-toolkit shape and the
  only one `scripts/ci/check-lockfile-registries.sh` admits (RP-7). No crm release carries a
  platform tarball (FR-51).
- platform-module starts at **0.1.0** and stays on 0.x until the owner declares its API stable
  (O7, which reverses RP-9). While the base major is 0, the api-extractor report and the
  conventional-commit version rule require at least a minor bump for a breaking change, at least
  a patch bump for a compatible one and a patch bump for a fix; a bump to 1.0.0 or above needs a
  `Release-As: <head version>` trailer on a commit in the checked range; from 1.0.0 breaking is a
  major, compatible a minor, a fix a patch. On 0.x every minor release is a coordinated
  shell-and-remote release (`^0.1.0` admits only `0.1.x`); patches stay host first, the shell
  taking a patch before any remote built on it.
- platform-module builds with tsc per-file ESM output and api-extractor (RP-7 as corrected, A69).
  esbuild is not used, because it cannot emit the `design:paramtypes` metadata tsyringe needs
  (ADR-008:42). Neither tool becomes a new crm devDependency (NFR-22); `typescript` is
  already one.
- No notifications path enters platform-module's tree or history (RP-5, NFR-23).
- The overlay under `scripts/platform-module/overlay/` follows the `user-module` overlay of Story
  6.1 (A8) in layout: no workflow runs from it inside crm, its files import only packages crm
  installs plus overlay-relative paths, and the platform-module-only tool (api-extractor) is called
  from shell recipes, never imported. Its make fragments are split per story (A14). **crm does
  not lint or type-check the overlay as platform-module (RP-24 e):** `eslint.config.mjs:622` ignores
  `scripts/**`, and the overlay's own `tsconfig.json` (with `importHelpers: false`, Story 8.1),
  ESLint config and Storybook config are first run by the Story 8.4 companion pull request. crm
  runs only the unit tests that read overlay data files (Story 8.1 AC 4–5, the workflow-reading
  tooling tests) and the overlay bats files. The root `tsconfig.json:32-38` `include` does take
  `scripts/**/*`, so crm's `make lint-tsc` still compiles the overlay's `.ts` files outside
  dot-folders under crm's settings; they keep compiling there as Story 6.1 AC 6 requires for
  `user-module`, which is an extra check, not the platform-module one, and no `exclude` is added
  (R-5, A81).
- crm itself has no branch protection (CLAUDE.md, "CI configuration gates"), so "required checks"
  proves nothing on its own; Story 8.5 verifies a named list of green check runs on the tagged
  platform-module commit instead (critique G1).

### Story 8.1: Write the platform-module bootstrap script, its keep-list and its overlay

As a platform maintainer,
I want one reviewed script that creates `platform-module` from crm's history and applies a reviewed
overlay,
so that the platform keeps its blame and history, and nothing but platform code travels (D11).

**Dependency:** dependent on 1.1 (notification paths settled) and 2.24 (the gate pack exists).

**FRs/NFRs:** FR-51, FR-53 (D11, AD-17); NFR-19, NFR-23.

**Files:**

- new `scripts/platform-module/bootstrap.sh`: clones crm into a scratch directory, runs
  `git filter-repo` with `scripts/platform-module/keep.list`, renames `src/platform/` to `src/`, and
  copies the overlay. It runs on a maintainer host only, never as a CI step;
- new `scripts/platform-module/keep.list`: `src/platform/`, `tests/unit/platform/`,
  `tests/integration/platform/`, and the pre-move path of every platform file (read with
  `git log --follow --name-only`), so history before the Epic 2 moves survives. Those pre-move
  paths include user-module paths on purpose, for example `src/modules/user/lib/api-errors/**`,
  `src/modules/user/lib/is-api-error.ts` and `src/modules/user/types/api-errors/**`, which Story
  2.4 moves to `p/errors/` and Story 2.23 to `p/lib/api-errors/` (RP-5, RP-37). It holds both the
  pre-reshape and the post-reshape `src/platform/` paths, so a file Story 2.23 moved keeps its
  history across the move, and it lists the platform generator, `plopfile.ts`'s platform half and
  `scripts/templates/platform/` (Story 2.23). It lists no notifications module or feature path and
  no path Story 1.2 moved into the notifications module (RP-5, NFR-23). **Closure additions (round-10
  closure census).** It also lists the support files the platform tree needs that live outside
  those folders, each importing nothing from the shell or the module:
  `tests/utils/{assert-result,config-block}.ts` and
  `tests/utils/a11y/{expect-no-a11y-violations,apply-a11y-exceptions,axe-config}.ts` (RP-29: the
  moved tests import them, so Story 8.1 AC 6 needs them at W24, and Story 8.3's
  `test-utils.list` copies nothing; `config-block.ts:1` imports the `./runtime-config` key,
  `assert-result.ts` and `axe-config.ts` import nothing, and the other two import only each
  other, `jest-axe` and `@testing-library/react`),
  `tests/builders/{seed,app-config,notification-draft}.ts` (re-exported
  by the platform builders, Stories 2.5 and 2.8; G5), `tests/jsdom-fetch-environment.cjs` and
  `tests/__mocks__/svg-stub.ts` (the overlay `jest.config.ts` names both, `jest.config.ts:13,103`;
  G6), and `tests/unit/utils/{isolated-module,contrast-ratio,emotion-style-rules,setup-bun-dom}.ts`
  (moved platform tests import them; G7, G11). It lists no `svg.d.ts`: platform-module's `*.svg`
  declaration is the overlay `.ambient/svg.d.ts` (RP-29, R11-5);
- new `scripts/bootstrap/install-git-filter-repo.sh`, written like `scripts/docker/install-bun.sh`:
  downloads one pinned `git-filter-repo` release, checks it against a sha256 pinned in the script,
  and fails closed (A35). It moves here from Story 6.1, which now reuses it;
- new `scripts/platform-module/overlay/`: `package.json` (`name: @vilnacrm/platform-module`,
  `version: 0.1.0`, `license: CC0-1.0`, no `private`, every third-party import as a
  `peerDependency`, and no `"type"` field, RP-24 c), `README.md`, `tsconfig.json` (crm's compiler
  options with `importHelpers: false`, because crm's `tsconfig.json:29` sets it `true` and the
  emitted `tslib` import would need a peer the platform does not declare, RP-24 b), and the base
  Makefile that wildcard-includes `make/*.mk`. Its `exports` **keys** equal `p/package.json`'s keys;
  it never copies the staging targets, which are `.ts` source paths whose names need not follow the
  key (`./di` →
  `hooks/use-service.ts` after Story 2.23). Story 8.2's packer writes the published targets
  (readiness R7 M-2, ADR-008 "The published `exports` map");
- the overlay `config/module-shape.json`: crm's file with the `platform` block set to
  `{ "root": "src", "testsRoots": ["tests/unit", "tests/integration"] }` (RP-10, RP-37), so the
  parameterised rules the Story 8.3 overlay runs and the platform generators the keep-list
  carries work in platform-module against `src/`. The gate pack carries this file without the
  block, which each repository owns (Story 2.24);
- **the per-key source map, rebased to `src/` (MISSED-1).** New overlay
  `config/source-exports.json` holds `p/package.json`'s key→target map with every target rebased
  from the platform root to `./src/…`, taken from the post-reshape targets of Story 2.23
  (`./src/lib/…`, `./src/components/…`, `./src/features/…`); Epic 2 is complete at W24, so the
  key set is final and frozen from here (RP-37). The
  overlay `tsconfig.paths.json` carries one static exact entry per key from it (the overlay
  `tsconfig.json` extends it, RP-29), and the overlay
  `jest.config.ts` and `.storybook/main.ts` generate theirs from it at config load, in the forms
  Story 2.1 gives each tool. So a self-reference `@vilnacrm/platform-module/<key>` inside
  platform-module (the bridge's `./di/container` import, R-1) resolves in its own `tsc`, Jest and
  Storybook, and Story 8.2's packer reads the source targets from the same file. The rename
  carries the staging manifest to `src/package.json`; the overlay step removes it, so the root
  manifest is the only one;
- the overlay `package.json` `devDependencies` (readiness R7-2): **every** tool the Story 8.3 gate
  families and the Story 8.2 build run, each at the range crm's root `package.json` declares, so
  platform-module resolves crm's installed versions. This story is the only one that writes the
  file (W24, alone in its wave); Stories 8.2 and 8.3 add no devDependency. By family:
  - coverage and a11y: `jest`, `jest-environment-jsdom`, `ts-jest`, `@types/jest`, `jsdom`,
    `@types/jsdom`, `jest-fail-on-console`, `jest-axe`, `@types/jest-axe`,
    `@testing-library/{react,dom,jest-dom,user-event}`, `msw`, `@faker-js/faker`,
    `@babel/{core,preset-env}` (the `babel-jest` transform crm's `jest.config.ts` uses);
  - mutation: `@stryker-mutator/{core,jest-runner,typescript-checker}`;
  - eslint, class-naming, di-rules and compat: `eslint`, `@eslint/js`, `@eslint/eslintrc`,
    `@typescript-eslint/{parser,eslint-plugin}`, `globals`, `browserslist`,
    `eslint-config-prettier`, `eslint-import-resolver-typescript` and every `eslint-plugin-*`
    crm's `eslint.config.mjs` loads for `src/**` and `tests/**` (`compat`, `eslint-comments`,
    `import`, `jest`, `jest-dom`, `jsx-a11y`, `no-unsanitized`, `react`, `react-hooks`,
    `security`, `sonarjs`, `storybook`, `testing-library`);
  - tsc and build: `typescript`, `@types/node`, `@types/react`, `@types/react-dom`,
    `@microsoft/api-extractor` (crm declares it already, so NFR-22 holds);
  - depcruise, jscpd, markdown: `dependency-cruiser`, `jscpd`, `markdownlint-cli`, `prettier`;
  - storybook: `storybook` and the `@storybook/*` packages and loaders crm's `.storybook/main.ts`
    loads;
  - licences: `license-checker-rseidelsohn`, `spdx-satisfies`; commitlint: `@commitlint/cli`,
    `@commitlint/config-conventional`, `husky`; overlay bats: `bats`;
  - **the platform's peers (MISSED-3).** Every third-party package the platform imports, which is
    also a `peerDependency`, is a devDependency here too, so platform-module's own `tsc`, Jest and
    Storybook resolve it: `react`, `react-dom`, the `@mui/*` and `@emotion/*` packages,
    `tsyringe`, `reflect-metadata`, `i18next`, `react-i18next`, `react-router`, `zod`, `zustand`,
    `uuid`, `@sentry/react`, `web-vitals` and any other the moved files import, each at crm's
    `dependencies` range (`package.json:6-32`, for example `react` `19.3.1`, `@mui/material`
    `^9.6.0`), read from the moved files' import lines when the file is written (UNVERIFIED until
    then). `@vilnacrm/ui-toolkit` is a devDependency at crm's exact release URL
    (`package.json:14`), because the moved `ui-typography`, `ui-container` and `ui-breakpoints`
    import it and the toolkit is published only as a release tarball, which a semver range cannot
    install. Its `peerDependency` is the semver range `^0.8.0`, from crm's installed `0.8.0`
    (`node_modules/@vilnacrm/ui-toolkit/package.json:3`), never the URL; ADR-008 records the
    peer. That bun accepts crm's URL-installed toolkit as satisfying `^0.8.0` without nesting a
    second copy under `nm/` is UNVERIFIED; Story 8.5 AC 4 proves it;
  - the packages the copied gate scripts import (the gate-ratchet and docs scripts, for example
    `yaml`, `ajv`, `semver`), read from their import lines when the file is written.
    ShellCheck, actionlint, zizmor, gitleaks, Trivy, CodeQL and rust-code-analysis are
    digest-pinned images or actions, as in crm, not devDependencies. The exact list is read from
    crm's `package.json` and the copied configs when the file is written (UNVERIFIED until then);
    AC 5 holds it to crm either way;
- the overlay gate configs Story 8.3's families read, adapted only where a path differs
  (`src/platform/` → `src/`), never in a threshold: `jest.config.ts` (unit and integration, 100 %
  thresholds), `jest.setup.ts`, `tests/integration/setup.ts` and `tests/mutation/setup.ts`, each
  calling `installConsoleGate()` from a copied `tests/console-gate/**`; `jest.mutation.config.ts`,
  `stryker.config.mjs` (`break` 100, the TypeScript checker, `disableTypeChecks: false`,
  `enableFindRelatedTests: true`) and `tsconfig.stryker.json`; `eslint.config.mjs` (the `src/**`
  and `tests/**` blocks built from the packed policies, and the same `import/internal-regex`
  `'^@(?:/|stories/|vilnacrm/platform-module/)'` as crm, RP-22, so a self-reference is classed as
  internal there too); `.jscpd.json`; `.prettierrc` and
  `.prettierignore`; `.markdownlintignore`; `.storybook/{main,preview}.ts`;
  `commitlint.config.js`; `.gitleaks.toml`; `config/gate-thresholds.manifest.json`. Story 8.3
  adds the depcruise config and `config/docs-policy.json`, which this story does not write. crm's
  ESLint ignores `scripts/**` and crm's Jest `testMatch` (`tests/unit/**`, `tests/integration/**`)
  never collects an overlay test; the overlay configs first run in the Story 8.4 companion pull
  request (RP-24 e);
- **overlay closure additions (round-10 closure census).** The configs above are adapted, never in
  a threshold, and the overlay adds the files they need:
  - `tsconfig.build.json` (G4), the emit config Story 8.2 runs: it extends the overlay
    `tsconfig.json` and sets `noEmit: false`, `allowImportingTsExtensions: false` (TypeScript
    rejects that flag without `noEmit`, TS5096), `emitDecoratorMetadata: true`,
    `declaration: true`, `rootDir: "src"`, `outDir: "dist"`,
    `include: ["src/**/*", ".ambient/**/*"]`, excludes tests and stories, `incremental: false`
    and `types: ["node"]`; the overlay `tsconfig.json` stays the `noEmit` type-check config;
  - `tsconfig.paths.json` (RP-29): `compilerOptions.paths` holds the per-key exact entries of
    `config/source-exports.json`, `@tests/*` → `./tests/*` and `@/platform/*` → `./src/*` (G16),
    and the overlay `tsconfig.json` extends it (`"extends": "./tsconfig.paths.json"`, as crm's
    `tsconfig.json:51` does) and declares no `paths` of its own. The copied mutation scripts read
    it (next item), so without it every platform-module mutation shard, and the merge job that
    rebuilds the packing, stops with `ENOENT … tsconfig.paths.json` before Stryker starts;
  - `.ambient/svg.d.ts` (RP-26, RP-29, R11-5): platform-module's `*.svg` declaration, a copy of
    crm's `src/assets/icons/svg.d.ts`; the overlay `tsconfig.json` and `tsconfig.build.json` name
    `.ambient/**/*` in `include`. crm's `scripts/**/*` include (`tsconfig.json:34`) skips a
    dot-directory (architecture §3, "Ambient declarations"), so crm's program never holds two
    `declare module '*.svg'` blocks;
  - `.storybook/svg-url-loader.cjs` (RP-29), a byte copy of crm's: the overlay
    `.storybook/main.ts`, adapted from crm's, loads it by
    `path.resolve(import.meta.dirname, 'svg-url-loader.cjs')` (crm's `.storybook/main.ts:73`) for
    the moved `ui-footer` stories' `vilna-logo.svg`, and it requires only `node:crypto` and
    `node:path` (`svg-url-loader.cjs:1-2`);
  - `jest.config.ts` drops what only crm has: the `server` root and `testMatch`, the
    `tests/apollo-server/setup.ts` setup, the `scripts/localization-generator.js` and
    `scripts/ci/ui-toolkit/**` coverage inclusions, the `src/index.tsx` exclusion and the shell
    logo mapper (`jest.config.ts:6,17,56-57,69,102`); it keeps the `\.svg$` mapper and `@tests/*`
    and gains `@/platform/*` → `./src/*` (G16), in the same form `tsconfig.paths.json` gains it;
  - `tests/integration/mocks/server.ts` at the path crm uses (G8): an msw `setupServer()` with no
    user-service handler, so each moved integration test registers its own;
  - byte copies of `scripts/ci/mutation-scope.mjs` and `scripts/ci/mutation-related-tests.mjs`,
    which `stryker.config.mjs:1` imports (G13). Their repository paths are read, not assumed
    (RP-29): `MUTATION_ROOT = 'src'` (`mutation-scope.mjs:8`), `TEST_ROOTS = ['tests/unit',
'tests/integration']` (`mutation-related-tests.mjs:19`) and the `src` importer root (`:118`)
    match platform-module's layout, and `loadAliases()` reads `tsconfig.paths.json` from the working
    directory (`scripts/ci/mutation-related-tests.mjs:81`), reached through `buildImporterIndex`
    (`:118`, called at `:160` by `relatedTestCounts`) from `packMutateShards`
    (`mutation-scope.mjs:313`), which every sharded run and the merge job call. So the overlay
    ships `tsconfig.paths.json` (above), and the scripts stay byte copies;
  - `config/typed-boundary-policy.js`, which the type-file block of the overlay
    `eslint.config.mjs` reads (G14), and platform-module's own `config/di-collaborator-paths.js`
    over its `src/` folders, the paths half Story 2.24 split from the packed rules half (as Story
    6.2 writes `user-module`'s);
  - in the overlay `eslint.config.mjs`, the three `uiToolkitSeams` entries at
    `src/components/{ui-breakpoints,ui-container,ui-typography}/index.ts(x)` and the
    `process.env` lift at `src/config/env/**/*.ts`, the platform-module paths of the entries
    Stories 2.5 and 2.10 re-pointed and Story 2.23 moved (R10-5, RP-37);
  - `.storybook/preview.ts` supplies the global decorators the moved stories relied on (RP-28): a
    `ThemeProvider` over the platform theme with `CssBaseline`, and an `I18nextProvider` over the
    i18next default instance loaded with the platform catalogs; it imports nothing from crm's
    `.storybook/`, the shell or a module;
- `tests/bats/platform_module_bootstrap.bats` (new); `make lint-shell`, actionlint and zizmor scopes
  widened to the overlay workflows; `tests/unit/tooling/ci-config-gates.test.ts` and
  `tests/unit/tooling/ci-job-hygiene.test.ts` widened once, here, to read
  `scripts/platform-module/overlay/.github/workflows/*.yml` (a scope growth), so Stories 8.2 and 8.3
  add workflows without editing either test.

**Acceptance criteria:**

1. (positive) **Given** a scratch clone of the PR #420 head **When** `bootstrap.sh` runs **Then**
   the result has every platform file under `src/` with its history, the overlay files at the root,
   and `git log --follow` on a moved file reaches its pre-move commits. Verified by: bats on a small
   fixture repository; a dry run recorded in the pull-request note.
2. (negative, NFR-23, RP-5) **Given** the filtered history **When** `git log --all --name-only`
   is read **Then** the script fails on any path that contains `modules/notifications` or
   `features/notifications`, on any path (old or new) of a file Story 1.2 moved into the
   notifications module, and on any path that `keep.list` does not match. Listed pre-move
   platform paths are allowed, for example `src/modules/user/lib/api-errors/**`, and so is the
   platform's outlet-store port (`src/lib/notifications`, ADR-008's `notifications` entry), which
   is a platform file and not a notifications-module path. Verified by: bats on a fixture
   repository: a must-fail case with a seeded `src/modules/user/features/notifications/x.ts` in
   the fixture history, a must-fail case with a seeded `src/modules/notifications/x.ts`, a
   must-fail case with an unlisted `src/modules/user/features/auth/x.ts`, and a positive case
   whose history holds a pre-move `src/modules/user/lib/api-errors/x.ts` that moves to
   `src/platform/errors/x.ts` and ends at `src/platform/lib/api-errors/x.ts` (Story 2.23), which
   passes and keeps its pre-move commits.
3. (negative) **Given** an installer digest that does not match, or no `git-filter-repo` on the
   host **When** the script runs **Then** it exits non-zero before touching any repository.
   Verified by: bats.
4. (edge, readiness R7 M-2) **Given** the overlay `package.json` **When** a unit test reads it
   **Then** it has version `0.1.0`, `license: CC0-1.0`, no `private`, no `dependencies` entry,
   and an `exports` **key** set equal to `p/package.json`'s key set; targets are not compared.
   **And** (MISSED-1) `config/source-exports.json` equals `p/package.json`'s key→target map with
   each target rebased to `./src/…`, and the alias sets of the overlay `tsconfig.paths.json`
   (which the overlay `tsconfig.json` extends and the copied `mutation-related-tests.mjs:81`
   reads, RP-29), `jest.config.ts` and `.storybook/main.ts` each equal that map, plus `@tests/*`
   and `@/platform/*` → `./src/*` in `tsconfig.paths.json` and `jest.config.ts` only (G16);
   **and** the overlay `tsconfig.build.json` holds the G4 settings above, and both tsconfig
   files include `.ambient/**/*` (R11-5); **and** (RP-37) the overlay `config/module-shape.json`
   equals crm's except for the `platform` block, whose root is `src`. Verified by: unit, with
   must-fail rows for a `dependencies` entry, a missing key, an extra key, a source-map target
   left at `./src/platform/…`, an overlay config with a missing alias key or a wildcard
   `@vilnacrm/platform-module/*` entry, an overlay `package.json` with a `"type"` field, and an
   overlay `tsconfig.json` with `importHelpers: true` (RP-24 b, c), an overlay alias `@/*`,
   `@auth` or `@stories/*`, and a `tsconfig.build.json` with `allowImportingTsExtensions: true`,
   without `emitDecoratorMetadata`, or with a `rootDir` other than `src` (G4, G16), and (RP-29)
   an overlay `tsconfig.json` that does not extend `./tsconfig.paths.json` or declares `paths`
   itself, and a tsconfig whose `include` lacks `.ambient/**/*`.
5. (negative, readiness R7-2, MISSED-3) **Given** the overlay `devDependencies` **When** the same
   unit test compares them with crm's root `package.json` **Then** every overlay devDependency
   exists in crm's `dependencies` ∪ `devDependencies` with an identical range (for
   `@vilnacrm/ui-toolkit`, crm's exact URL), every peer the platform imports and every tool a Story
   8.3 family names has a row, the ui-toolkit `peerDependency` equals `^` followed by crm's
   installed toolkit version (`^0.8.0` today), and every overlay gate config listed above exists and
   is non-empty, the closure additions included, among them `tsconfig.paths.json` (the file
   `mutation-related-tests.mjs:81` reads), `.ambient/svg.d.ts` and
   `.storybook/svg-url-loader.cjs` (RP-29). Verified by: unit, with must-fail rows for a
   drifted range (`jest@^29.0.0`), a tool crm does not declare (`esbuild`), a family tool removed
   (`@stryker-mutator/typescript-checker`), a peer removed (`tsyringe`), a ui-toolkit devDependency
   at a semver range instead of the URL, a ui-toolkit peer at the URL, and a missing config
   (`stryker.config.mjs`, `tsconfig.paths.json`, `.storybook/svg-url-loader.cjs`).

6. (edge, RP-26) **Given** the bootstrap dry run **When** `tsc -p tsconfig.json` runs in the
   extracted tree **Then** it type-checks with no file from outside the tree: the MUI
   augmentation comes from `src/types/theme/mui-augmentation.ts`, the `*.svg` module from the
   overlay `.ambient/svg.d.ts` (RP-29, R11-5), and the shared `tests/utils/**` helpers from
   `keep.list` (RP-29: Story 8.3 copies nothing). A unit row holds the overlay `tsconfig.json`
   and `tsconfig.paths.json` `include`, `paths` and `typeRoots` to entries with no `..`; **and
   given** a dry run with `mui-augmentation.ts` removed **Then** `tsc` fails on `customColors`
   in `src/lib/theme/theme.ts` (TS2353 expected); **and given** dry runs that each add one test
   under `tests/unit/platform/` importing `@/config/dependency-injection-config` or
   `@/i18n/localization.json` (R11-1) **Then** `tsc` fails with TS2307 naming that file.
   Verified by: the dry run recorded in the pull-request note, with those must-fail runs; unit.
7. (negative, round-10 closure census, RP-29) **Given** the planned tree (`src/platform/**`,
   `tests/unit/platform/**`, `tests/integration/platform/**`) and every `keep.list` helper, the
   `tests/utils/**` ones included **When** new `tests/unit/tooling/platform-module-closure.test.ts`
   walks every import, in the nine forms R-1 lists, from those files and from the overlay configs
   **Then** each local specifier resolves to a file in the tree, a `keep.list` path or an overlay
   file (a self-reference `@vilnacrm/platform-module/<key>` through `config/source-exports.json`);
   each bare specifier, a subpath counted under its package, names a devDependency or
   `peerDependency` of the overlay `package.json` or a Node builtin, and naming a package crm
   installs is not enough (R11-2); and each literal `path.resolve(import.meta.dirname, '<x>')`
   and `require.resolve('<x>')` in the overlay configs resolves to a file in the tree,
   `keep.list` or the overlay. A fixture tree fails, naming the importer and the specifier, when
   a moved test imports the `@tests/builders` barrel, `tests/unit/utils/render-with-providers.tsx`,
   `tests/i18n/test-i18n.ts`, `@/routes/route-paths`, the aggregator
   `@/config/dependency-injection-config` or `@/i18n/localization.json` (R11-1), or
   `@apollo/client` or `@playwright/test` (R11-2), and when the overlay `.storybook/main.ts`
   loads a `svg-url-loader.cjs` the overlay lacks; an empty walk fails the vacuity guard.
   Verified by: unit with must-fail rows.

> Assumption: the exact `git filter-repo` invocation that renames `src/platform/` to `src/` and
> drops every other path is UNVERIFIED; it is pinned when the script is written.

**Gates:** standing set, plus `bats testing` and `make lint-shell`.

Code facts (2026-12-09): `scripts/ci/mutation-scope.mjs` (79 comment lines),
`scripts/ci/mutation-related-tests.mjs` (20), `config/typed-boundary-policy.js` (15) and the
unmodified `tests/console-gate/**` travel through `keep.list`, not as overlay copies: a committed
byte copy would add comment lines to crm (R-5), and `keep.list` keeps them byte-identical with
their history, the RP-29 route for helpers. The overlay configs load their platform aliases
through an overlay `scripts/source-export-aliases.ts` reader over `config/source-exports.json`,
the shape of crm's `scripts/platform-staging-aliases.ts`. The overlay setup files import the
`keep.list` helpers through `@tests/*`, so they also compile under crm's `tsc`. platform-module's
`config/gate-thresholds.manifest.json` is crm's own file, carried by `keep.list`, because the gate
pack compares it byte for byte (Story 2.24). The overlay `package.json` carries crm's `browserslist`, because
`compat/compat` reads it from the root manifest: without it the copied config failed 11 platform
files against the default query. The overlay `eslint.config.mjs` keeps the router-construction
selectors in every `src` block (a platform file never builds a router either) and drops only the
blocks whose files platform-module cannot hold (`src/routes/**`, `src/modules/**`, the e2e, visual
and load suites, the two Apollo adapters). platform-module's `config/di-collaborator-paths.js`
locates all eleven target kinds, as `withPaths` requires; four of them (response contracts, GraphQL
documents, base classes and feature barrels) have no platform file yet, so their locations follow
the module layout under `src/features/` and `src/lib/`. A lint run of the overlay config over a
simulated extracted tree passed `src/` and failed only the integration test that imports the
`@tests/builders` barrel, the closure defect AC 7 names. That test now imports `buildToken` from
the platform builders under `tests/unit/platform/utils/builders`, because the crm leaf
`tests/builders/auth.ts` imports user-module types. `keep.list` holds 461 entries: the three
roots, 426 pre-move paths read from the rename history (`git log -M --diff-filter=R`, the chain
`--follow` walks), and 32 support entries. One pre-move path is left out,
`src/config/env/README.md`: crm still has a README there, and the `src/platform/` rename would
write the platform one onto it. `plopfile.ts` travels whole, because a path list cannot keep half
a file; with it come `scripts/ci/apply-platform-scaffold.ts` and `scripts/templates/platform/`,
and `plop` joins the overlay devDependencies at crm's range. The gate-pack rules files the overlay
ESLint config imports (`config/class-naming-policy.js`, `config/di-collaborator-policy.js`) travel
through `keep.list` as byte-identical copies too. The AC 7 walk is
`scripts/ci/platform-module-closure.mjs` (`PlatformModuleClosureValidator`), which reuses the
nine-form classifier of `platform-import-specifiers.mjs` and also reads `jest.mock` specifiers; it
walks 458 files with no finding. `bootstrap.sh` filters twice: first by `keep.list`, then the AC 2
check reads `git log --all --name-only` of that result under the crm path names, then a second
`git filter-repo` run renames `src/platform/` to `src/`, so the check never has to undo the
rename. The check runs on its own as `bootstrap.sh --verify-history <repository>`, which is how
the bats must-fail rows reach it without `git filter-repo`. The old paths of the 50 files Story
1.2 moved into the notifications module (commit `a483cacf3`) are in
`scripts/platform-module/notifications-moves.list`; their new paths already match
`(modules|features)/notifications`. `make lint-shell` covers `scripts/platform-module/*.sh`, and
`lint-actionlint` and `lint-zizmor` take
`$(wildcard scripts/platform-module/overlay/.github/workflows/*.yml)`, so both recipes run unchanged
until Story 8.2 or 8.3 adds the first overlay workflow.

Code facts (2026-12-10): an overlay that copies crm's configs is duplicate code to `qlty check`
(identical blocks of mass 67 to 136 between six overlay files and their crm originals), so the
overlay holds only what differs. The configs platform-module takes unchanged travel through
`keep.list` with their history: `.jscpd.json`, `.prettierrc`, `.storybook/svg-url-loader.cjs`,
`commitlint.config.js`, `config/gate-thresholds.manifest.json`, `stryker.config.mjs` (crm's
differs from the earlier overlay copy only by its JSDoc type line) and `tests/mutation/setup.ts`.
The two configs that need edits, `eslint.config.mjs` and `.storybook/main.ts`, also travel through
`keep.list`, and `scripts/platform-module/patches/*.patch` holds the unified diff the bootstrap
applies to each with `git apply`; a patch that no longer applies fails the bootstrap, so a crm
change to either file shows up as drift rather than a silent copy. `bootstrap.sh
--materialize-overlay <crm-root> <directory>` writes the overlay with every patch applied; the
real run applies the same step to the filtered tree, and the AC 4–5 unit test, the AC 7 closure
walk and the Story 2.24 gate-copies test read that output, so AC 5's "every overlay gate config
exists" holds for a config either in the overlay or in `keep.list`. `qlty smells --upstream
origin/main` reports no overlay finding. `scripts/bootstrap/install-git-filter-repo.sh` pins
`git-filter-repo` 2.47.0 (`git-filter-repo-2.47.0.tar.xz`, sha256
`4662cbe5918196a9f1b5b3e1211a32e61cff1812419c21df4f47c5439f09e902`; GitHub publishes no digest
for that asset, so it was checked by its `git-filter-repo` script being byte-identical to the file
at tag `v2.47.0`). `GIT_FILTER_REPO_ARCHIVE` names a pre-downloaded archive, verified against the
same digest, for a host that cannot reach github.com; `make lint-shell` covers
`scripts/bootstrap/*.sh`. The O6 rename (`crm-platform` to `platform-module`, `crm-user` to
`user-module`) and the O7 overlay version (`0.1.0`, AC 4) land in this commit's code; nothing in
this story is unticked by them.

### Story 8.2: Write the platform-module release overlay

This is the old Stories 5.1–5.3, re-targeted at platform-module (RP-6). crm gains no make target, no
workflow step and no devDependency for it.

As a crm or `user-module` maintainer,
I want platform-module to build, version and release a typed tarball with a reviewed API report,
provenance and a signature,
so that every consumer installs a package it can verify, and every change to the public surface is
a reviewed diff.

**Dependency:** dependent on 8.1.

**FRs/NFRs:** FR-1 (AD-2), FR-51, FR-53, FR-46 (semver policy); NFR-15, NFR-18, NFR-20, NFR-22.

**Files** (all under `scripts/platform-module/overlay/`):

- `make/release.mk`: `platform-package` (`tsc -p tsconfig.build.json` per-file ESM output with
  `emitDecoratorMetadata`, the Story 8.1 build config, G4; then the check of the committed
  api-extractor reports, the asset copy below, the tarball and its sha256),
  `platform-api-reports` (rebuilds `dist/` and writes the `api/<key>.api.md` reports for review;
  `platform-package` only checks them) and `lint-platform-api`;
- **assets (RP-27).** tsc's per-file emit keeps a relative import of a non-code file but never
  copies the file, so `platform-package` copies every non-code file that an emitted `.js` file
  imports relatively to the same relative path under `dist/`; today that is the footer's
  `vilna-logo.svg` (Story 2.19), which Story 2.23 moved to `components/ui-footer/`, so it lands at
  `dist/components/ui-footer/vilna-logo.svg` (RP-37). crm's rsbuild SVG rule has no
  `node_modules` exclusion (`@rsbuild/plugin-svgr` `dist/index.js:62-74`), so the shipped SVG
  compiles in crm after Story 8.5;
- **the published `exports` targets (readiness R7 M-2).** `platform-package` writes them into the
  packed `package.json`; the overlay's own manifest holds only the keys (Story 8.1 AC 4). It reads
  each source target from the overlay `config/source-exports.json` (Story 8.1, MISSED-1), which
  this story does not edit. Each source target `./src/<rel>.ts` or `./src/<rel>.tsx` (`src/`
  being the platform root after the Story 8.1 rename) becomes
  `{ "types": "./dist/<rel>.d.ts", "default": "./dist/<rel>.js" }`, where tsc's per-file output
  puts it. After Story 2.23 the targets sit under `dist/config/…`, `dist/lib/…`, `dist/utils/…`,
  `dist/hooks/…`, `dist/components/…` and `dist/features/…`, so `./di` names
  `./dist/hooks/use-service.js` and `./error-handling` names a `./dist/lib/error-handling/…` file
  (RP-37); each of the four data keys (`./runtime-config/remote-path-cases`,
  `./ui/error-boundary/i18n/*.json`, `./ui/route-fallback/i18n/*.json` and
  `./ui/ui-footer/i18n/*.json`, Stories 2.19 and 2.22; RP-29, R11-4) maps to the copy the packer
  places at `./dist/<rel>.json`, so the catalogs sit under `dist/components/…` and the cases under
  `dist/config/runtime-config/`. The keys are unchanged; only the targets follow the folders. A
  one-`*` pattern key keeps its `*` in both targets;
- `scripts/check-packed-exports.mjs` and its bats file: it reads the packed manifest out of the
  tarball and fails unless every key's `types` and `default` resolve to a file inside the
  tarball, resolving a pattern key the way Node, TypeScript and Jest do (only a key with exactly
  one `*` is a pattern, ADR-008 "The published `exports` map"); `platform-package` runs it last;
- **the packed-import check (standing rule R-1, MISSED-2)**, in the same script: the key check
  cannot see a broken import inside a target file, so it also reads every import and export
  specifier, in the nine forms standing rule R-1 lists, in each `dist/**/*.js` and `dist/**/*.d.ts`
  file of the tarball. Each must be a relative specifier that reaches a file in the tarball, a bare
  specifier whose package name is a `peerDependency` of the packed manifest (a subpath such as
  `@mui/material/Box` counts under `@mui/material`), or a self-reference
  `@vilnacrm/platform-module/<key>` to a key of the packed `exports`. **Resolution (RP-24 a):**
  tsc's per-file emit keeps extensionless relative specifiers, so a relative `<s>` in a `.js` file
  reaches a file when `<s>`, `<s>.js` or `<s>/index.js` is in the tarball, and in a `.d.ts` file
  when `<s>.d.ts` or `<s>/index.d.ts` is; a specifier with a non-code extension such as `.svg`
  reaches a file only when exactly that path is in the tarball, never through the `.js` or
  `/index.js` candidates (RP-27); nothing else counts. Anything else fails naming the file and the
  specifier: an `@/…` alias first among them, because tsc's per-file emit never rewrites one and
  crm's `@/*` alias would point it at the `src/platform/` Story 8.5 deletes, and `tslib`, which is
  not a peer (RP-24 b: the overlay sets `importHelpers: false`, so a `tslib` import means the
  setting was lost);
- **the packed manifest has no `"type"` field (RP-24 c).** The same script fails a packed
  `package.json` that declares `"type"`; the emitted `.js` files are ESM syntax that the
  consumers' bundlers and Jest transform read by content. That rspack and crm's Jest take the
  packed files without `"type": "module"` is UNVERIFIED until Story 8.5's CI build and unit run
  (A80);
- **one API report per code key (RP-24 d).** `config/api-extractor.json` is a template;
  `lint-platform-api` runs api-extractor once per code key of `config/source-exports.json` (every
  key whose source target is a `.ts` or `.tsx` file, so none of the four data keys:
  `./runtime-config/remote-path-cases` has no `*` and no `.json` suffix, R11-4), with that key's
  `dist/<rel>.d.ts` as the entry
  point, and compares it with the committed `api/<key-slug>.api.md` (`./di/container` →
  `api/di-container.api.md`). A code key with no committed report, and a committed report with
  no key, each fail naming it, so a new key cannot ship an unreviewed surface;
- `scripts/check-platform-version.sh` and its `make` target: the conventional-commit version rule
  checked against the diff of every API report, plus the breaking-bump ratchet (RP-37, O7). A key
  whose exported symbols narrow, and a key that is renamed or removed from the `exports` map, is a
  breaking change, because every key is also a Module Federation share key. While the base
  version's major is 0 a breaking change requires at least a minor bump, a compatible change (an
  added key, a widened report, a `feat` commit) at least a patch bump and a `fix` commit a patch
  bump. A bump from 0.x to 1.0.0 or above passes only when a commit in the checked range carries
  the git trailer line `Release-As: <head version>` (for example `Release-As: 1.0.0`), the
  owner's declaration that the API is stable; without it the check fails naming the trailer.
  From 1.0.0 on a breaking change requires a major bump, a compatible change a minor bump and a
  `fix` a patch bump;
- `.github/workflows/autorelease.yml`: creates the release as a draft, attaches the tarball, its
  `.sha256` and its `.sigstore.json` bundle, then publishes it, so every asset exists before the
  release becomes immutable; SLSA build provenance, keyless cosign `--bundle`, and a CycloneDX
  SBOM;
- no `package.json` edit: its build devDependencies are `typescript` and
  `@microsoft/api-extractor`, both declared by Story 8.1 at crm's ranges (readiness R7-2). No
  esbuild (RP-7, A69); only a later reviewed change could add it, and only if the Story 8.4
  companion pull request proves a need tsc cannot meet, and Story 8.1 AC 5 fails it until then;
- bats files for each script.

**Acceptance criteria:**

1. (positive) **Given** the overlay applied to the Story 8.1 tree **When**
   `make platform-api-reports` writes the `api/*.api.md` reports and they are committed, and then
   `make platform-package` runs **Then** it writes `vilnacrm-platform-module-0.1.0.tgz` and its
   sha256, every `exports` entry has JS and `.d.ts`, a decorated injectable keeps its
   `design:paramtypes` metadata, and `make lint-platform-api` passes. Verified by: bats in the overlay, run in the Story 8.4
   companion pull request.
2. (negative) **Given** a base at `0.1.0` and fixture heads with an exported symbol removed, a key
   renamed or removed, a `type!:` commit or a `BREAKING CHANGE:` footer, each with only a patch
   bump or none, any report change with no bump, a `feat` commit or a widened report with no
   bump, a `fix` commit with no bump, or a shallow clone with no merge base **When**
   `check-platform-version` runs **Then** it fails naming the required bump (a minor for a
   breaking change, a patch for a compatible change or a fix), or fails closed; **and** the same
   heads with the required bump pass, so a breaking change at `0.2.0` passes and a compatible
   change at `0.1.1` passes. Verified by: bats.
3. (edge, R4-5) **Given** the built `di` entry **When** its JS is read **Then** it references the
   sibling entry `@vilnacrm/platform-module/di/container` and holds no copy of `ContainerProvider`.
   Verified by: bats grep on the build output.
4. (negative) **Given** the release workflow **When** a fixture run lacks the tarball, the
   `.sha256` or the bundle before the publish step **Then** the job fails and the release stays a
   draft. Verified by: bats on the workflow script; `actionlint` and `zizmor` with no permission
   beyond `contents: write` and `id-token: write` in the signing job.
5. (negative, must-fail, readiness R7 M-2) **Given** the packed tarball **When**
   `check-packed-exports.mjs` runs **Then** every key of the packed manifest resolves to a file
   inside the tarball (`./di` to `dist/hooks/use-service.js` and `.d.ts`, `./error-handling` to
   its `dist/lib/error-handling/…` file, each of the three catalog patterns to its `en` and `uk`
   JSON under `dist/components/…`, and `./runtime-config/remote-path-cases` to
   `dist/config/runtime-config/remote-path-cases.json`; RP-37); a fixture tarball whose manifest
   names a missing file, one that keeps a staging `.ts` target, and one with a two-`*` key each
   fail naming the key. Verified by: bats on fixture tarballs; the real pack in the
   Story 8.4 companion pull request.
6. (negative, must-fail, MISSED-2) **Given** the packed tarball **When** the packed-import check
   runs **Then** every specifier in `dist/**/*.js` and `dist/**/*.d.ts` is relative and reaches a
   file in the tarball, names a `peerDependency`, or is a self-referenced `exports` key; **and
   given** fixture tarballs whose `dist/hooks/use-service.js` imports `@/x`, whose `.d.ts` imports
   `@/platform/errors`, whose JS imports `./missing.js`, and whose JS imports a package that is
   not a peer (`lodash`) **Then** each fails naming the file and the specifier; a fixture with
   only relative, peer and self-reference specifiers passes. Verified by: bats on fixture
   tarballs; the real pack in the Story 8.4 companion pull request.
7. (negative, must-fail, RP-24 a–c) **Given** fixture tarballs whose JS imports `./errors/missing`
   with no `missing`, `missing.js` or `missing/index.js` beside it, whose `.d.ts` imports
   `./types` with no `types.d.ts` or `types/index.d.ts`, whose JS imports `tslib`, and whose packed
   manifest declares `"type": "module"` **When** the check runs **Then** each fails naming the
   file and the specifier, or the manifest field; **and** a fixture whose JS imports `./errors`
   with `errors/index.js` present, and whose `.d.ts` imports `./types` with `types.d.ts` present,
   passes. Verified by: bats on fixture tarballs.
8. (negative, must-fail, RP-24 d) **Given** a fixture source map with a code key that has no
   committed `api/*.api.md`, and a committed report whose key was removed **When**
   `make lint-platform-api` runs **Then** each fails naming the key or the report; none of the
   four data keys needs a report, `./runtime-config/remote-path-cases` included. Verified by:
   bats; the real reports in the
   Story 8.4 companion pull request.

9. (negative, must-fail, RP-27) **Given** a fixture tarball whose `dist/components/ui-footer/…`
   JS file imports `./vilna-logo.svg` with no `vilna-logo.svg` packed, and one that packs only
   `vilna-logo.svg.js` **When** the packed-import check runs **Then** each fails naming the file
   and the specifier; **and** the same tarball with `vilna-logo.svg` at that path passes.
   Verified by: bats on fixture tarballs; the real pack in the Story 8.4 companion pull request.
10. (negative, must-fail, RP-37) **Given** a base at `1.2.0` and fixture heads that rename one
    key, remove one key, and narrow one key's exported symbols, each with only a minor bump
    **When** `check-platform-version` runs **Then** each fails naming the key and the required
    major; **and** the same heads with a major bump pass. From 1.0.0 on the rule is the
    unchanged one: breaking is a major, compatible a minor, a fix a patch. Verified by: bats.
11. (negative, must-fail, O7) **Given** a base at `0.1.0` and a head at `1.0.0` **When**
    `check-platform-version` runs **Then** it fails naming the `Release-As: 1.0.0` trailer when
    no commit in the checked range carries that exact line, and also fails when the only trailer
    reads `Release-As: 2.0.0`; **and** it passes when a commit carries `Release-As: 1.0.0`;
    **and** a base at `1.2.0` with a head at `2.0.0` and a breaking commit passes with no
    trailer, because the trailer is needed only when the base major is 0. Verified by: bats.

> Resolved (C24, A69): D4 named esbuild per entry; RP-6 and the corrected RP-7 name tsc per-file
> ESM output and api-extractor, with no esbuild, because esbuild cannot emit `design:paramtypes`
> (ADR-008:42). The overlay emits per-file ESM with tsc, which keeps decorator metadata and
> sibling-entry imports. D4 keeps only the pipeline shape (run summary, "Superseded and amended
> decisions"). Noted for the owner.

**Gates:** standing set (crm runs the overlay's bats files and the unit tests that read its data
files; no overlay workflow, overlay lint or overlay type-check runs in crm, RP-24 e), plus
`bats testing`, `make lint-actionlint` and CI `workflow security`; platform-module's own gates run
in Story 8.4.

Code facts (2026-12-10): the overlay holds `make/release.mk` (`platform-package`,
`platform-api-reports`, `lint-platform-api`, `check-platform-version`, `platform-sbom`),
`config/api-extractor.json`, `scripts/{pack-platform,lint-platform-api,check-packed-exports}.mjs`,
`scripts/{check-platform-version,check-release-base,publish-platform-release}.sh` and
`.github/workflows/autorelease.yml`. Their bats files live in crm's `tests/bats/`
(`platform_module_{packed_exports,release,release_base,version,publish}.bats`), the precedent the
`user-module` overlay stories use, so crm's `bats testing` runs them. The nine-form classifier
moved out of `platform-import-specifiers.mjs` into `scripts/ci/import-specifier-classifier.mjs`,
which crm's validator, the Story 8.1 closure walk and the two overlay scripts share; it and
`.nvmrc` (the release workflow's `setup-node` reads it) join `keep.list`. `make lint-shell` also
covers `scripts/platform-module/overlay/scripts/*.sh`. api-extractor reports each key's
`ae-missing-release-tag` message inside its report (`addToApiReportFile`), because the platform
has no release tags and adding them would add source comments (R-5). The version rule reads a
removed or renamed key, a report that loses or changes any line, or a `type!:` or `BREAKING
CHANGE:` commit as breaking; a report that only grows, a new key, or a `feat` commit as
compatible; a `fix` commit as a patch; and fails closed with no merge base. While the base
major is 0 a breaking finding requires a minor bump and a compatible one a patch bump, and a
bump to 1.0.0 or above passes only with a `Release-As: <head version>` trailer in the checked
range (O7, which reverses RP-9); from 1.0.0 they require a major and a minor. This O7 change to
`check-platform-version.sh`, its bats file (AC 2, 10, 11) and the packer's `0.1.0` tarball name
lands in this commit's code; Story 8.2 stays ticked. The signing job holds only `contents: write`
and `id-token: write`; provenance runs in its own job with `attestations: write`, and the build and
SBOM job reads only. The release workflow runs `scripts/check-release-base.sh`, which compares the
version with the latest `v*` tag and, with no such tag, passes only 0.1.0, the first release. The
API reports are now written by `make platform-api-reports` and checked by `make platform-package`
(#420 review; this split has not been dry-run). Before the split, a dry run of
`make platform-package` on a tree bootstrapped from HEAD wrote 97 API reports, a 101-key tarball and
its sha256, and passed the packed check; the build keeps `design:paramtypes` in 13 files, imports
no `tslib`, and the `di` entry imports `@vilnacrm/platform-module/di/container` without a
`ContainerProvider` copy. It also
found two packaging defects, fixed here in `src/platform` with type-only changes: api-extractor
cannot extract the `typeof import(...)` type of `mui-theme-shell-loader` (it now takes the
existing `MuiThemeShellModule`), and the footer stylesheet's declaration named `csstype`, which
is not a peer (it now has a named `UIFooterContentStyleSheet` over emotion's `CSSObject`). The
dry run passes `--preserveSymlinks` to `tsc` only because its `node_modules` is a symlink; the
real build in the Story 8.4 companion pull request runs on an installed tree.

### Story 8.3: Write the platform-module gates overlay

As a platform maintainer,
I want platform-module to run the same gates at the same thresholds as crm,
so that moving platform code out of crm drops no gate in effect (RP-10, critique G1).

**Dependency:** dependent on 8.1 and 2.24. Runs beside 8.2 (wave W25); the two share no file.

**FRs/NFRs:** FR-53, FR-36; NFR-1–NFR-8, NFR-12, NFR-15, NFR-19, NFR-20, NFR-21.

**Gate families.** The overlay runs every gate ADR-008 names under "Gate parity"
(`docs/adr/008-platform-module-package.md:262-283`, re-read this round, readiness R7-7), the
`make lint` members crm runs on the platform files today (`Makefile:726`), and the docs gates
(`config/docs-policy.json:62` makes `src/config/**` ADR-significant, and those files leave crm in
Story 8.5, critique finding 2), and Story 8.2's API and version check, which has no crm counterpart.
One row per family; each is a `make` target in `make/gates.mk`
and a job in one gate workflow:

| Family       | What runs, at crm's thresholds                                                    |
| ------------ | --------------------------------------------------------------------------------- |
| coverage     | Jest unit and integration at 100 %, with the console gate in every setup file     |
| mutation     | Stryker `break` 100 with the TypeScript checker, sharded                          |
| eslint       | the `src/**` blocks, resolved-severity snapshot from the pack (no downgrade)      |
| class-naming | the class-naming selectors from the packed `config/class-naming-policy.js`        |
| di-rules     | the DI collaborator rules (ESLint and depcruise layers) from the packed rules     |
| compat       | `compat/compat` over the packed `config/browser-support.json`                     |
| tsc          | `tsc --noEmit` under crm's strictness flags                                       |
| depcruise    | `platform-is-leaf`, the paint-path DI-bridge reach rule and the rule-rot guard    |
| jscpd        | `.jscpd.json` values from the pack snapshot                                       |
| metrics      | rust-code-analysis with the packed `config/metrics-policy.json`                   |
| i18n         | locale parity and key resolvability over the `components/*/i18n` catalogs         |
| a11y         | jest-axe through `expectNoA11yViolations` on every `ui` entry                     |
| storybook    | the Storybook build of the `ui` entries                                           |
| markdown     | markdownlint with the packed `.markdownlint.yaml`, and Prettier `--check`         |
| docs         | `make lint-docs` (adr, coverage, references, links) and `make check-adr-drift`    |
| licences     | the SPDX allowlist over the production tree                                       |
| lockfile     | `bun.lock` provenance                                                             |
| shell        | ShellCheck over the overlay scripts                                               |
| actionlint   | actionlint over the workflows                                                     |
| zizmor       | zizmor, digest-pinned, pedantic persona, medium severity                          |
| codeql       | CodeQL `queries: security-extended` on pull request, push and a weekly schedule   |
| gitleaks     | full-history gitleaks with the seeded-key positive control                        |
| trivy        | Trivy over the production closure, fixable HIGH and CRITICAL                      |
| commitlint   | commitlint on the squash header and every commit                                  |
| gate-ratchet | platform-module's own ratchet over its `config/gate-thresholds.manifest.json`     |
| gate-copies  | `lint-gate-copies` against the pack                                               |
| platform-api | `check-platform-api`: build `dist`, then `lint-platform-api` and the version rule |

**Files** (under `scripts/platform-module/overlay/` unless the path says otherwise):

- `make/gates.mk`: one target per family above. `lint` aggregates the static families; `test` runs
  Jest at 100 % coverage; `mutation` runs Stryker `break` 100, sharded; `lint-gate-copies` runs
  `check-gate-copies.mjs --consumer platform-module` against the pack pinned to the PR #420 head SHA
  and its digests until crm's first release publishes the pack (RP-10). Story 8.2's
  `lint-platform-api` and `check-platform-version` run through `check-platform-api`, which builds
  `dist` first and is both a `lint` member and the `platform-api` family, so a pull request that
  drops an `exports` key or narrows a report without the bump it requires fails before merge
  instead of at the release (FR-51, FR-53);
- `.github/workflows/`: one workflow per gate family above, each job named so its check run is
  `<workflow name> / <job name>`, CodeQL with `queries: security-extended`, and the supply-chain
  scans;
- new `scripts/platform-module/required-checks.list` (crm side, outside the overlay): one
  `<workflow name> / <job name>` row per gate job. It is the one named check-run list: Story 8.5's
  pin verifier reads it (AC 3 there), and the org admin's branch protection in Story 8.4 uses it;
- `.dependency-cruiser.js` with `platform-is-leaf` and the paint-path DI-bridge reach rule built
  from the pack's builder, each with its must-fail fixture (Story 2.21 AC 7); it also runs the
  eleven intra-module rules Story 2.23 parameterised and `platform-shared-layers-no-feature-import`,
  in the overlay, with the root `src` that the overlay `config/module-shape.json` sets (Story 8.1,
  RP-37), each with its must-fail fixture rooted at `src/`;
- `config/docs-policy.json` for platform-module's tree, read by crm's `scripts/docs/*.ts` copied
  unchanged: ADR roots `docs/adr/` with its own `README.md` and `template.md`, module-doc roots
  at each `src/<entry>/`, and `architectureDrift.significantPaths` `src/config/**` (which holds
  `env/` and `runtime-config/` after Story 2.23), `src/lib/di/**`, `src/hooks/use-service.ts`,
  `config/module-shape.json`, `.dependency-cruiser.js` and
  `config/browser-support.json`, with `significantManifest` `package.json` and `manifestKeys`
  `exports`, `peerDependencies` and `dependencies` (`scripts/docs/adr-drift.ts:72-78` compares
  each listed key). The exact keys are UNVERIFIED until the file is written; the escape hatch
  stays the documented `[no-adr]` / `adr:not-required` pair, unchanged;
- the `lockfile` family (MISSED-3): the overlay copy of `scripts/ci/check-lockfile-registries.sh`
  admits exactly one sanctioned tarball pair, the ui-toolkit package/URL pair crm already holds
  (`TOOLKIT_PKG`/`TOOLKIT_URL`, `scripts/ci/check-lockfile-registries.sh:42-46`, the URL equal to
  crm's `package.json:14`), because the Story 8.1 overlay installs the toolkit by that URL as a
  devDependency. Its fixture under `tests/fixtures/gates/lockfile/` holds a second tarball URL,
  which must fail; ADR-008 records the pair;
- new `scripts/platform-module/docs-tooling.list` naming `scripts/docs/*.ts`, and
  `scripts/platform-module/test-utils.list`: the declared, closed set of shared test utilities,
  which names the files under both shared roots, `tests/utils/**` and `tests/unit/utils/**`, that
  the moved platform tests import (round-10 closure census, G12; RP-29):
  `tests/utils/{assert-result,config-block}.ts`,
  `tests/utils/a11y/{expect-no-a11y-violations,apply-a11y-exceptions,axe-config}.ts` and
  `tests/unit/utils/{contrast-ratio,emotion-style-rules,isolated-module,setup-bun-dom}.ts`. It is
  a closed-set check with no copy step: Story 8.1's `keep.list` carries those files, so Story 8.1
  AC 6 type-checks them at W24 and AC 7 walks them, and the check follows a listed helper into
  the shared utilities it imports under either root.
  `tests/utils/override-runtime-config.ts` is on neither list; it stays in crm with its test
  (R11-2, Story 2.5). The copy step this story adds to `scripts/platform-module/bootstrap.sh`
  (Story 8.1, W24) copies the `docs-tooling.list` files unchanged; a unit test in crm fails when
  a `test-utils.list` file is missing from the tree or from `keep.list`, or an unlisted
  `tests/utils/**` or `tests/unit/utils/**` file is imported by a platform test;
- the platform-module counterparts of every crm tooling test that reads a platform-bound path as
  text (the list Story 2.24 AC 7 pins), each with a non-vacuity assertion, and the counterparts
  Story 8.5 names for the assertions that leave `platform-specifier.test.ts`;
- `tests/fixtures/gates/<family>/`: one must-fail fixture per family above (or one per
  `case-*` folder), each with a mandatory `expect` file of fixed-string lines naming the rule id,
  error code or message the gate must report for that fixture's defect, and a
  `make gate-fixtures` target that runs each family's gate on its fixture and fails unless that
  gate fails with output matching an `expect` line; a case with no `expect` file, or one with a
  blank line, fails before its gate runs, so a crash, a missing tool or an unrelated failure is
  never counted as the gate failing on its fixture;
- the Storybook build target for the `ui` entries, with the stories that moved in Epic 2, over the
  `.storybook/` config Story 8.1 writes. This story writes no gate config Story 8.1 lists and
  adds no devDependency: every tool a family above runs is declared by Story 8.1 at crm's range
  (readiness R7-2), so this story and Story 8.2 never share a file in W25;
- new crm unit test `tests/unit/tooling/platform-module-gate-overlay.test.ts` (AC 5 and AC 6).

**Acceptance criteria:**

1. (positive) **Given** the overlay **When** `make lint-gate-copies` runs in the companion tree
   **Then** it passes against the pinned pack. Verified by: the Story 8.4 companion pull request CI.
2. (negative) **Given** a gate copy with a relaxed threshold, an ESLint rule one severity lower, or
   a deleted fixture **When** `lint-gate-copies` or the rule-rot guard runs **Then** it fails.
   Verified by: unit must-fail fixtures in the overlay.
3. (edge) **Given** the first mutation run after the move **When** a shard nears its kill switch
   **Then** the overlay raises `MUTATION_SHARD_TOTAL` and the matrix, never `timeout-minutes` or
   `break` (RP-10, G8). Verified by: `mutation-checker-config.test.ts` copy in the overlay.
4. (negative, RP-29) **Given** a platform test that imports a `tests/utils/**` or
   `tests/unit/utils/**` file not on `test-utils.list` (directly or through a listed helper), or a
   listed file that `keep.list` lacks **When** the crm unit test runs **Then** it fails naming the
   file. Verified by: unit.
5. (negative, critique finding 2) **Given** the gate families above **When**
   `platform-module-gate-overlay.test.ts` runs in crm **Then** every family has a `make` target, a
   workflow job and a non-empty fixture directory under `tests/fixtures/gates/<family>/`, and the
   family set equals the ADR-008 "Gate parity" list plus `tsc`, `markdown`, `lockfile`, `shell`,
   `docs` and `gate-copies`, which crm's `make lint` runs today, plus `platform-api`, the
   platform-only family with no crm counterpart (Story 8.2's API and version check, 27 in all); a
   fixture copy with one family's fixture removed, or one ADR-008 gate with no family, fails naming it. **And
   when** `make gate-fixtures` runs in the companion pull request **Then** each family's gate
   fails on its own fixture. Verified by: unit in crm; platform-module CI in Story 8.4.
6. (negative, critique finding 2) **Given** every overlay workflow with a `pull_request` trigger
   **When** `platform-module-gate-overlay.test.ts` collects its `<workflow name> / <job name>` pairs
   **Then** the set equals `required-checks.list` in both directions, which is the list Story 8.5
   AC 3 verifies; an extra job, a missing row or a renamed job fails naming it. Verified by: unit
   with must-fail rows.
7. (negative) **Given** a change under `src/config/**` or to `package.json` `exports` in the
   companion tree with no `docs/adr/**` change and no escape hatch **When** `make check-adr-drift`
   runs **Then** it fails; a fixture link that does not resolve fails `make lint-docs`. Verified
   by: the `docs` family fixtures, run in platform-module CI (Story 8.4).

> Assumption: crm's `scripts/docs/*.ts` read only `config/docs-policy.json` for repository paths,
> so a byte copy plus platform-module's own policy is enough (UNVERIFIED until the copy runs in the
> companion pull request). If a script hard-codes a crm path, the copy gains a parameter in the
> same change and crm's own policy is not edited.

Code facts (2026-12-10): `scripts/docs/*.ts` import `scripts/ci/violation-table.ts`, so
`docs-tooling.list` names it too. crm's `scripts/ci/check-lockfile-registries.sh` already admits
exactly the one ui-toolkit 0.8.0 pair, so platform-module runs it as is through `keep.list` instead
of an overlay copy. The Story 8.1 overlay `module-shape.json` `testsRoots` of `tests/unit` and
`tests/integration` failed 794 test files, because the bootstrap renames only `src/platform/`; it is
now `tests/unit/platform` and `tests/integration/platform`. The eleven parameterised rules and
`platform-shared-layers-no-feature-import` moved verbatim into `config/module-shape-rules.js`, and
the DI rule into `dependencyCruiserRule()` of `config/di-collaborator-policy.js`, so crm and the
overlay build them from one source (crm's 55 resolved rules were byte-identical; 56 since the #420
review added `user-module-storybook-from-stories-only`, note 2026-12-10). `doc-references`
reads one Makefile; it now also reads the files the Makefile includes by `$(wildcard ...)`, which is
where platform-module's targets live. Three platform READMEs linked crm-only paths; they now use
GitHub URLs or code spans. The pack mapped `src/platform/package.json` to `src/package.json`, which
the bootstrap deletes; it now maps it to the root `package.json`. Until crm's first release, the
pack is pinned in the companion pull request by `make update-gate-copies
GATE_POLICY_SOURCE=crm-sha:<PR #420 head>` and checked offline by `lint-gate-copies` (ADR-008).

**Gates:** standing set, plus `make lint-actionlint` and CI `workflow security`; platform-module's
own gates run in Story 8.4.

### Story 8.4: Open the platform-module companion pull request and cut 0.1.0

**Externally blocked:** the org admin creates `VilnaCRM-Org/platform-module`, installs the release
App, and adds the Codecov secret and branch protection requiring the check runs named in
`scripts/platform-module/required-checks.list` (Story 8.3).

As a platform maintainer,
I want the bootstrapped repository pushed, its gates green and its first release published,
so that crm can install `@vilnacrm/platform-module@0.1.0` from a verified release (RP-6, O7,
phase B).

**Dependency:** dependent on 8.2 and 8.3, and on the org admin.

**FRs/NFRs:** FR-51, FR-53; NFR-15, NFR-19, NFR-23.

**Files:** none in crm beyond the pull-request note. The companion pull request in platform-module
holds the Story 8.1 tree. platform-module's `bun.lock` does not exist in crm and is never copied
from it: the companion pull request creates it with `bun install` over the Story 8.1 overlay
`package.json`, commits it with the tree, and its `lockfile` family (Story 8.3) gates it from the
first CI run (readiness R7-2). The resolved versions are recorded in the pull-request note beside
crm's for the same packages (UNVERIFIED until the install runs; the ranges are crm's, Story 8.1
AC 5).

**Acceptance criteria:**

1. (positive) **Given** the companion pull request **When** CI runs **Then** every platform-module
   gate is green, including `lint-gate-copies`, coverage 100 % and mutation `break` 100. Verified
   by: platform-module CI, linked in the PR #420 note.
2. (positive) **Given** the merged companion **When** the release workflow runs **Then** release
   `v0.1.0` is immutable and carries `vilnacrm-platform-module-0.1.0.tgz`, its `.sha256`, its
   `.sigstore.json`, the provenance attestation and the SBOM. Verified by: `gh release view` and
   `gh attestation verify` output in the pull-request note.
3. (negative) **Given** the repository does not exist **When** the wave starts **Then** the story
   stays blocked, PR #420 does not merge (RP-6), and Epic 3 does not start against the staging
   folder. Verified by: the blocked state recorded in the pull-request note.

**Gates:** platform-module CI; nothing runs in crm.

### Story 8.5: Switch crm to the installed platform-module package

As a shell developer,
I want crm to install `@vilnacrm/platform-module` from its release URL and delete the staging
folder, so that crm and `user-module` build against the same verified package (RP-6, phase C).

**Dependency:** dependent on 8.4.

**FRs/NFRs:** FR-51, FR-52 (AD-17); NFR-1, NFR-5, NFR-15, NFR-19, NFR-22. M2 reads
"`@module-federation/runtime` is the only new Module Federation production dependency" (RP-7);
crm's `dependencies` also gains `@vilnacrm/platform-module` by URL here. Carries the #417
wave-start check (RP-15): #418 T20.2.1 and T20.3.1 edit the same lockfile and toolkit verifiers.

**Files:**

- `package.json` `dependencies` gains `@vilnacrm/platform-module` at the `v0.1.0` release tarball
  URL; `bun.lock`;
- `scripts/ci/check-lockfile-registries.sh` (today one exact pair, `TOOLKIT_PKG`/`TOOLKIT_URL` at
  `:42-46`) gains a second exact `PLATFORM_PKG`/`PLATFORM_URL` pair; its Bats cases; new
  `tests/unit/tooling/lockfile-sanctioned-tarballs.test.ts` pins the pair set, because
  `config/gate-thresholds.manifest.json` does not cover that script (RP-7, G4);
- new `scripts/ci/release-pin/**`: the ui-toolkit verifier generalised behind an injected policy;
  `scripts/ci/ui-toolkit/**` keeps its policy, and a new platform-module policy adds the checks
  below; `jest.config.ts` `collectCoverageFrom` gains `scripts/ci/release-pin/**` (an inclusion,
  R-5);
- if #417 S20.2 is on `main`, its cosign verification (T20.2.1) moves into
  `scripts/ci/release-pin/**` with the certificate identity and issuer set per policy, so the
  platform-module tarball is verified the same way; #417 T20.3.1's five-location rewrite stays
  scoped to the `TOOLKIT_PKG`/`TOOLKIT_URL` pair of `check-lockfile-registries.sh`, beside the
  new `PLATFORM_*` pair (RP-30);
- `tests/unit/tooling/security-headers-contract.test.ts` (it reads
  `src/platform/config/env/raw-env.ts`, which is `src/platform/env/raw-env.ts` before Story 2.23)
  is re-pointed at the installed `@vilnacrm/platform-module` file under `nm/`, found through the
  installed `exports` map;
- new `config/platform-module-checksums.json`; Makefile `lint-platform-module` (in the `lint`
  aggregate and `CI_LINT_TARGETS`, `Makefile:262`) and `update-platform-module`;
  `make-target-coverage.tsv`; bats;
- `jest.config.ts` (readiness R7 M-2): the generated per-key staging aliases are removed and
  **no** fixed mapper replaces them; Jest resolves `@vilnacrm/platform-module/<entry>` through the
  installed `exports` map, as `tsc` (`moduleResolution: bundler`, `tsconfig.json:21`) and the
  bundler do. Checked in the installed Jest 30 source: the CommonJS resolve conditions are
  `['require', 'node', 'default', ...envExportConditions]` (`jest-runtime` 30.5.2,
  `build/index.js:3428-3433`), handed to `unrs-resolver` 1.12.2 as `conditionNames`
  (`jest-resolve` 30.5.1, `build/index.js:205`), which applies the `exports` map. crm's
  `testEnvironmentOptions.customExportConditions: ['']` (`jest.config.ts:74`) replaces only the
  jsdom default `['browser']` (`@jest/environment-jsdom-abstract`, `build/index.js:140-145`,
  `:188-189`) and leaves `default` in the list, so `{ types, default }` resolves to
  `./dist/<rel>.js` with no `customExportConditions` edit. tsc's per-file emit keeps the dist
  files' relative specifiers extensionless (`./x`, RP-24 a, R9-2), and Jest resolves `./x` to
  `x.js` through `moduleFileExtensions` and a folder `./x` to `x/index.js` (no `x.ts` ships); the
  existing relative mapper `'^(\\.{1,2}/.+)\\.js$': '$1'` only strips a `.js` that is there, so it
  never fires on these imports and needs no edit. `transformIgnorePatterns` gains
  `@vilnacrm/platform-module/`, because the per-file output is ESM;
- **fallback, only if that resolution fails in this story:** a mapper generated at config load
  from `nm/package.json` `exports` (one entry per key, its `default` target), never a guessed
  layout such as `dist/$1/index.js`, with the must-fail row of AC 11;
- the platform half of the i18n catalog switch (readiness R7 M-3; architecture §8, ADR-008 sequence
  step 3). Deleting `src/platform/**` deletes the `error_boundary`, `route_fallback` and `footer`
  catalogs (G15), and today the generator and the parity gate find catalogs only by walking `src/`
  (`scripts/localization-generator.js:11` `modulesPath = 'src'`; `scripts/ci/check-i18n-parity.mjs`
  `I18N_SCAN_ROOT` default `src`). So in this story `scripts/localization-generator.js`,
  `scripts/ci/check-i18n-parity.mjs` and, if it lists catalog roots, `scripts/ci/i18n-key-scan.mjs`
  read the three platform catalogs from the files the installed `exports` keys
  `./ui/{error-boundary,route-fallback,ui-footer}/i18n/*.json` resolve to under `nm/` (Story 2.22),
  resolved through the installed `exports` map and never through a `dist/` folder path, so the
  Story 2.23 folder names never reach crm (RP-37), as platform catalogs, merged in the position
  their `src/platform/` folders held in the walk;
  `config/i18n-catalog-policy.json` names them and
  `tests/unit/scripts/localization-generator.test.js` follows. Without this, `make lint-i18n` would
  fail its freshness check from W27 to W35, or a regeneration would drop the keys the platform
  `ErrorFallback` and `RouteFallback` render;
- `tsconfig.paths.json`, `rsbuild.config.ts` and `.storybook/main.ts`: the per-key staging
  aliases are removed (MISSED-1): the static exact entries of `tsconfig.paths.json`, the
  generated entries of the other three configs and the shared reader
  `scripts/platform-staging-aliases.ts`, whose one input, `p/package.json`, this story deletes;
- `src/platform/**`, `tests/unit/platform/**` and `tests/integration/platform/**` are deleted
  (they live in platform-module since Story 8.1); every `@vilnacrm/platform-module/<entry>` import
  stays byte-identical;
- the crm rules and tooling tests that named `src/platform/` are re-pointed at `nm/` or, where
  they check platform internals, removed with their platform-module counterpart already in place
  (Story 8.3); every tooling test that imported a platform module as `@/platform/…` (standing
  rule R-1) imports it by its `@vilnacrm/platform-module/<key>` or is removed with its counterpart;
- `scripts/ci/platform-import-specifiers.mjs` and
  `tests/unit/tooling/platform-import-specifiers.test.ts` (RP-21): the **key rule** reads the
  installed `nm/package.json` `exports` instead of `p/package.json`; the **inside rule** leaves crm,
  its counterpart being Story 8.2's packed-import check over the tarball (no alias of any kind in
  `dist/`: a specifier that is not relative, not a peer and not a self-referenced key fails, which
  covers every alias the RP-28 widening banned); the **outside rule** stays, so `@/platform`,
  `@/platform/…` and a relative path into `src/platform/` keep failing and a staging folder cannot
  come back; the vacuity guard becomes "at least one file is walked and at least one
  `@vilnacrm/platform-module/<key>` specifier is checked against the installed map"; `CLAUDE.md`
  rule counts follow: `platform-is-leaf` leaves crm (it runs in platform-module), and so does
  `platform-shared-layers-no-feature-import` (next bullet), so "in 56 rules" → "in 54 rules",
  which `depcruise-rules.test.ts` pins (its `CLAUDE.md` rule-count assertion; readiness R7-4,
  RP-37; 56, not 55, since the #420 review added `user-module-storybook-from-stories-only`,
  note 2026-12-10, and that rule stays in crm);
- **the reshape's crm-only scaffolding leaves (RP-37).** With `src/platform/` gone it would turn
  vacuous, so this story deletes from crm the `platform` block of `config/module-shape.json` (and
  its `module-shape.test.ts` rows), the platform root of the `MODULE_ROOT` capture constant (the
  eleven intra-module rules keep their shape over `src/modules`), the platform-only rule
  `platform-shared-layers-no-feature-import`, the platform-rooted fixture rows in
  `scripts/ci/depcruise-rule-fixtures.mjs` with their `alsoFires` and
  `DOCUMENTED_SUBSET_OVERLAPS` entries, the platform feature globs of
  `config/di-collaborator-policy.js`, and the platform generators (`make new-platform-area`,
  `make new-platform-feature`, `scripts/templates/platform/`, their `plopfile.ts` half, their
  `make verify-scaffold` step and their `make-target-coverage.tsv` rows, with `docs/scaffolding.md`
  following). platform-module keeps all of it with root `src` (Stories 8.1 and 8.3);
- `tests/unit/tooling/platform-specifier.test.ts` stays in crm (standing rule R-1) and is split
  (critique finding 8):
  - **stays:** the pack ban of Story 2.1 AC 4 (no Makefile target, `autorelease.yml` or
    `main-verification.yml` job packs, tars or uploads `src/platform`), so a staging folder cannot
    come back as a crm release asset;
  - **rewritten in place:** the alias assertions of Story 2.1 AC 1–2 now assert that no staging
    alias to `src/platform` is left in the four configs and that no Jest `moduleNameMapper` key
    matches `@vilnacrm/platform-module/*` (unless the generated fallback above is in use), with a
    must-fail row for a restored staging alias and one for a fixed `dist/$1/index.js` mapper; the
    `exports` check of Story 2.22 AC 4 now resolves every target of the installed
    `nm/package.json` to an existing file, with a non-vacuity count;
  - **leave, with their platform-module counterpart:** the coverage-placement assertion over `p/`
    (Story 2.10, R-1) becomes platform-module's 100 % coverage gate with no `src/**` exclusion; the
    `p/ui/error-boundary` import assertion (Story 2.10 AC 5) becomes platform-module's
    `platform-is-leaf` rule and its must-fail fixture (Story 8.3); the `exports`-target and catalog
    checks over `p/package.json` (Story 2.22 AC 4) become an overlay unit test over
    `cp/package.json`;
- `eslint.config.mjs` (R-2, R10-5): the three `uiToolkitSeams` entries Story 2.10 re-pointed to
  `src/platform/ui/` and Story 2.23 moved to `src/platform/components/`, and the
  `src/platform/config/env/**/*.ts` glob Story 2.5 added to the `process.env` lift
  (`src/platform/env/**/*.ts` before Story 2.23), are removed, with every other Story 2.23 glob
  that names `src/platform/`, because their files leave crm; Story 8.1's overlay carries both at
  platform-module's paths, and the lift keeps `src/config/env/**`;
- new `.github/workflows/platform-module-drift.yml` and `make check-platform-module-drift`: a weekly
  job that reports a newer platform-module release through `scripts/ci/upsert-audit-issue.sh`,
  following the contract-drift pattern, because Dependabot cannot bump a URL dependency (RP-7);
- ADR-008 records the second sanctioned tarball (RP-7).

**Acceptance criteria:**

1. (positive) **Given** the install **When** `make lint-lockfile` and `make lint-platform-module`
   run **Then** both pass: the lockfile holds exactly the two sanctioned tarballs, and every
   installed file matches `config/platform-module-checksums.json`. Verified by: gates; bats.
2. (negative) **Given** a third tarball URL, or a platform-module URL at another tag **When**
   `make lint-lockfile` runs **Then** it fails; **and** removing either pair from the script fails
   `lockfile-sanctioned-tarballs.test.ts`. Verified by: bats must-fail cases; unit.
3. (negative) **Given** `make update-platform-module` **When** the release is not `immutable`, an
   asset digest differs, the cosign `--certificate-identity` or OIDC issuer is not platform-module's
   release workflow (the same check #418 S20.2 adds for the toolkit), or any check run named in
   `scripts/platform-module/required-checks.list` (Story 8.3 AC 6) is missing or not green on the
   tagged commit **Then** it fails and writes nothing. Verified by: unit over
   `scripts/ci/release-pin/**` with recorded API fixtures, one must-fail row per rule.
4. (negative) **Given** an install that nests a `node_modules` under `nm/` **When**
   `make lint-platform-module` runs **Then** it fails (RP-7); **and** (MISSED-3) the real install of
   this story nests nothing: bun takes crm's URL-installed `@vilnacrm/ui-toolkit` `0.8.0` as
   satisfying the platform's `^0.8.0` peer, so no second toolkit copy lands under
   `nm/node_modules/`, which this AC is the first to prove. Verified by: bats; the real install's
   `make lint-platform-module` run, recorded in the pull-request note.
5. (positive) **Given** the deleted `src/platform/` **When** a diff of every crm file that imports
   `@vilnacrm/platform-module/` is taken against the commit before the switch **Then** no import
   line changed, `make lint-tsc` passes, and the unit and integration suites pass at 100 % coverage,
   resolving the platform through the installed `exports` map; the aggregator's
   `@vilnacrm/platform-module/di/types` import (RP-23) resolves to the `.d.ts` file the installed
   `exports` map names for that key (`dist/types/di/index.d.ts` after Story 2.23). Verified by:
   the diff in the pull-request note; gates; CI.
6. (edge, RP-8) **Given** the production build **When** a CI check reads the built chunk that
   holds `nm/`'s `error-fallback` and `env` code (and, while #417 T18.2.6 has not landed,
   `session/sandbox-demo-restore-source`) **Then** no
   `process.env.NODE_ENV` or `process.env.REACT_APP_` read is left, so crm's `source.define` reaches
   a `node_modules` module. Verified by: a bats check over the CI build output, with a must-fail
   fixture that leaves one read unfolded.
7. (edge) **Given** the drift job **When** a newer platform-module release exists **Then** it opens
   or updates one tracking issue, and a lookup failure reds the run. Verified by: bats, following
   the contract-drift cases.
8. (edge) **Given** the installed manifest **When** a unit test reads it **Then** its version
   equals the version in the release URL pinned in `package.json` (read from the URL, never a
   literal that goes stale at the next release), its licence `CC0-1.0`, it is not `private`, and it
   has no `dependencies`, so `make lint-licenses` and the production-closure scan score nothing new.
   Verified by: unit; `make lint-licenses`; CI `supply-chain security / dependency scan`.
9. (edge) The #417 wave-start check (Epic 2 intro, RP-15).
10. (negative, critique finding 8) **Given** `platform-specifier.test.ts` after the switch **When**
    it runs **Then** the Story 2.1 AC 4 pack ban still passes and its `tar … src/platform`
    must-fail row still fails, a config copy that restores a staging alias fails, and every target
    of the installed `exports` map resolves under `nm/`; each assertion that left has its named
    platform-module counterpart green in the Story 8.4 companion CI. Verified by: unit; the
    platform-module CI link in the pull-request note.
11. (negative, must-fail, readiness R7 M-2) **Given** every key of the installed
    `nm/package.json` `exports` **When** a unit test resolves `@vilnacrm/platform-module/<key>`
    through Jest's own resolver (`require.resolve` inside the suite), a one-`*` key with one
    sample per pattern **Then** each resolves to an existing file under `nm/dist/`, and the count
    of resolved keys equals the count of keys (non-vacuity); a fixture manifest with a key whose
    target is missing fails naming the key. Verified by: unit in `platform-specifier.test.ts`.
12. (positive, readiness R7 M-3) **Given** the deleted `src/platform/` **When**
    `make i18n-generate` runs **Then** `src/i18n/localization.json` is byte-unchanged against
    the commit before the switch, and `make lint-i18n` passes. Verified by: `git diff --exit-code`
    in the pull-request note; gate; `localization-generator.test.js`.
13. (negative, must-fail, readiness R7 M-3, R8-2) **Given** a fixture `nm/` that lacks the file
    the `./ui/route-fallback/i18n/*.json` key resolves to for `uk`
    (`nm/dist/components/route-fallback/i18n/uk.json`, Story 8.2's packed target) **When** the
    generator and `make lint-i18n` run **Then** both fail naming the missing catalog, and the
    generator writes nothing. Verified by: unit must-fail rows in
    `localization-generator.test.js` and the parity gate's fixtures.
14. (positive, RP-22) **Given** the switch **When** `make lint-eslint` runs **Then** it passes with
    no import-order or `import/no-extraneous-dependencies` edit to any crm file: the
    `import/internal-regex` of Story 2.4 classes `@vilnacrm/platform-module/…` as internal whether
    it resolves to `src/platform/` or `nm/`. Verified by: gate; the empty import-order diff in the
    pull-request note.
15. (negative, RP-21) **Given** `platform-import-specifiers.test.ts` after the switch **When** it
    runs **Then** the real tree passes; a fixture importing `@vilnacrm/platform-module/not-a-key`
    fails the key rule against the installed map; a fixture importing `@/platform/errors` fails
    the outside rule; and a fixture tree with no `@vilnacrm/platform-module/<key>` specifier fails
    the vacuity guard. Verified by: unit.
16. (negative, RP-37) **Given** the switch **When** `module-shape.test.ts`,
    `depcruise-rules.test.ts`, `di-collaborator-gate.test.ts` and `make verify-scaffold` run
    **Then** none names `src/platform`, the rule count is 54, and no platform generator target
    is left; a fixture copy of `config/module-shape.json` that keeps the `platform` block fails
    naming it. **And given** a fixture generator that reads a catalog from a `dist/` folder path
    rather than through the installed `exports` map **Then** the i18n test fails. Verified by:
    unit; `make verify-scaffold`.

> Assumption (R7 M-2): the Jest 30 resolution above was read in the installed source, not run
> (no Jest run in planning). If AC 11 fails in this story, the generated mapper is the fallback;
> a fixed layout guess never is.

**Gates:** standing set, plus `bats testing`, `make check-adr-drift` in CI (met by the ADR-008
edit), `gate ratchet` without the label, CI `supply-chain security` and `sbom`.

## Dependency graph

```mermaid
graph LR
  E1[Epic 1 notifications] --> E2[Epic 2 platform staging]
  E2 --> E8[Epic 8 platform-module]
  E8 --> E3[Epic 3 federation]
  E3 --> E4[Epic 4 measurement]
  E3 --> E5[Epic 5 harness image]
  E2 --> E5
  E4 --> E6[Epic 6 user-module]
  E5 --> E6
  E8 --> E6
  E3 --> E7[Epic 7 Kubernetes doc and gate]
  E4 --> E7
  E5 --> E7
  E6 --> E7
  E8 --> E7
```

No two stories in one wave edit the same file. The re-plan of 2026-12-08 (RP-19) recounted the
bundle at 64 stories in 46 waves. Against the round-5 count (60 stories, 41 waves): Stories
5.1–5.4 became "Moved" stubs (−4), Stories 2.22, the gate-policy pack and 8.1–8.5 were added
(+7), and Story 3.18 was added (+1). On 2026-12-09 (O5, RP-37) Story 2.23, the platform reshape,
was added alone in W22, and every later wave moved one place: the pack is now Story 2.24 at W23,
Epic 8 runs at W24–W27 (Story 8.1 at W24 to Story 8.5 at W27), and Epic 3 runs at W28–W37. The
count is **65 stories in 47 waves**. Waves W1–W21 are unchanged. The list gives, per wave, the
files each story edits and the shared file that made a neighbouring story wait.

- **W1** (1.1, 2.1, 2.3): none shared: 1.1 `.dependency-cruiser.js` and depcruise fixtures, DI
  aggregator, `registry.ts`, i18n policy, `localization-generator.test.js`, `.storybook/preview.tsx`
  and decorators, four tooling tests, two new `tests/unit/config/` tests,
  `tests/utils/seed-session-token.ts`, `tests/e2e/utils/`, `CLAUDE.md`, `AGENTS.md`, `SECURITY.md`,
  three READMEs, the skill; 2.1
  `tsconfig.paths.json`/`rsbuild.config.ts`/`jest.config.ts`/`.storybook/main.ts` and the new
  `scripts/platform-staging-aliases.ts` (MISSED-1); 2.3
  `eslint.config.mjs`, `eslint-policy.test.ts`, 37 source files outside the notifications feature
- **W2** (1.2, 2.2): none shared: 1.2 notification hooks (with `use-notification-focus-return.ts`)
  and `ui-*` folders, i18n policy and `localization-generator.test.js` (after 1.1),
  `.storybook/preview.tsx` and `bell-notice-stage.tsx`; 2.2 `app-routes.ts`, settings route
  contract, `performance-serving.test.ts` (after 1.1), `coming-soon-contract.test.ts`
- **W3** (2.4): `module-boundary-census.test.ts` created here; `config/di-collaborator-policy.js`,
  DI aggregator, `u/index.ts`, `p/package.json` `exports` and the four alias configs (MISSED-1),
  `scripts/ci/platform-import-specifiers.mjs` and `platform-import-specifiers.test.ts` created
  (the inside rule, MISSED-2, RP-21), `eslint.config.mjs` (the `import/internal-regex` line only,
  RP-22) and `eslint-policy.test.ts` (its pin); no `eslint-gate-fixtures.mjs` edit
- **W4–W20** (2.5 → 2.21): one story per wave: `.dependency-cruiser.js` + depcruise fixtures,
  `eslint.config.mjs` + `eslint-policy.test.ts` (R-2 re-points such as 2.6's `noRawIntlSelectors`;
  2.21 edits only `eslint-policy.test.ts`, for the M6 row), `config/di-collaborator-policy.js`,
  `src/index.tsx`, `module-boundary-census.test.ts`, `p/package.json` `exports` and, in every story
  that adds or retargets an `exports` key (2.5–2.10, 2.13, 2.14, 2.15, 2.19, 2.20; RP-23), the four
  alias configs of Story 2.1 (MISSED-1); 2.5, 2.8 and 2.13 also one scaffold template each under
  `scripts/templates/` (R-2); 2.9 also `shell-registrar-source.ts` and `entry-wiring.test.ts`
  (created); 2.10 also `platform-specifier.test.ts`, the two moved theme tests,
  `platform-import-specifiers.{mjs,test.ts}` (the RP-28 widening) and the deletion of
  `src/styles/mui-augmentation.d.ts` (RP-26); 2.14 also `session-seed-source.ts`,
  `reset-client-stores.ts`, `reset-platform-stores.ts` and `seed-session-token.ts`; 2.5, 2.6, 2.7,
  2.8, 2.15 and 2.20 also the platform builders under `tests/unit/platform/utils/`, and 2.8 creates
  `create-platform-i18n.ts` and `reset-platform-stores.ts` there; 2.19 also the auth catalog, the
  new footer catalog and `src/i18n/localization.json` (G15); 2.19 also three tests' `jest.mock`
  paths; 2.21 also `platform-import-specifiers.{mjs,test.ts}` (outside and key rules, RP-21) and
  `CLAUDE.md` (rule count, R7-4)
- **W21** (2.22): `p/runtime-config/*`, `p/reliability/remote-load-error.ts`,
  `p/di/container-provider.ts`, `p/ui/*/i18n/`, `p/package.json`, the four alias configs
  (MISSED-1), `platform-specifier.test.ts`, `localization-generator.test.js`
- **W22** (2.23, alone, RP-37): every file under `src/platform/`, `tests/unit/platform/` and
  `tests/integration/platform/` (moved), `config/module-shape.json` and `module-shape.test.ts`,
  `.dependency-cruiser.js` and depcruise fixtures, `depcruise-rules.test.ts`, `CLAUDE.md` (rule
  count), `config/di-collaborator-policy.js`, `eslint.config.mjs` and `eslint-gate-fixtures.mjs`,
  `p/package.json`, the four alias configs (MISSED-1), `platform-specifier.test.ts`, about 80
  importer files of the renamed keys, `plopfile.ts`, `scripts/templates/platform/`, Makefile,
  `make-target-coverage.tsv`, `docs/scaffolding.md` and the docs of its Files list
- **W23** (2.24): Makefile, `autorelease.yml`, `config/di-collaborator-{policy,paths}.js`,
  `check-gate-copies.mjs` and its test, the tooling tests of its AC 7, `make-target-coverage.tsv`,
  bats
- **W24** (8.1): `scripts/platform-module/{bootstrap.sh,keep.list,overlay/}` (the overlay
  `package.json` with every gate and build devDependency and every platform peer, R7-2 and
  MISSED-3; the overlay gate configs; the overlay `config/source-exports.json`, MISSED-1; the
  overlay `config/module-shape.json` with root `src`, RP-37),
  `scripts/bootstrap/install-git-filter-repo.sh`, Makefile `lint-shell`/zizmor scopes (after 2.24),
  `ci-config-gates.test.ts`, `ci-job-hygiene.test.ts`, `platform_module_bootstrap.bats`
- **W25** (8.2, 8.3): none shared, and neither edits the overlay `package.json` or a Story 8.1
  config (R7-2): 8.2 overlay `make/release.mk`, release workflow, API report, version script,
  `check-packed-exports.mjs` and its bats file; 8.3 overlay `make/gates.mk`, gate workflows,
  overlay depcruise config, overlay `config/docs-policy.json`, the overlay lockfile-check copy
  with the ui-toolkit pair (MISSED-3), gate fixtures,
  `required-checks.list`, `docs-tooling.list`, `test-utils.list` (no copy, RP-29), the
  `docs-tooling.list` copy step of `bootstrap.sh` (after 8.1), its crm unit test and
  `platform-module-gate-overlay.test.ts`
- **W26** (8.4): none in crm (externally blocked on the org admin)
- **W27** (8.5): `package.json`, `bun.lock`, `check-lockfile-registries.sh`,
  `scripts/ci/release-pin/**`, `jest.config.ts`, `tsconfig.paths.json`, `rsbuild.config.ts`,
  `.storybook/main.ts`, deletes `scripts/platform-staging-aliases.ts`, Makefile,
  `make-target-coverage.tsv`, deletes `src/platform/**`, `.dependency-cruiser.js`, `CLAUDE.md`,
  `platform-specifier.test.ts`, `eslint.config.mjs` (the seam and env globs that left with `p/`,
  R10-5), `platform-import-specifiers.{mjs,test.ts}` (key rule at `nm/`, RP-21), the drift workflow,
  ADR-008, and the platform half of the catalog switch (R7 M-3):
  `scripts/localization-generator.js`, `scripts/ci/check-i18n-parity.mjs` (and `i18n-key-scan.mjs`
  if needed), `config/i18n-catalog-policy.json`, `localization-generator.test.js`; and the
  reshape's crm-only scaffolding (RP-37): `config/module-shape.json` and `module-shape.test.ts`,
  depcruise fixtures and `depcruise-rules.test.ts`, `config/di-collaborator-policy.js`,
  `plopfile.ts`, `scripts/templates/platform/`, `docs/scaffolding.md`,
  `security-headers-contract.test.ts` (RP-30)
- **W28** (3.1, 3.2): none shared: 3.1 `config/federation-shared.mjs`,
  `scripts/rsbuild/federation-shared-inputs.ts`, two tests, Makefile `pack-gate-policies` list; 3.2
  `render-app-config.js`, `src/lib/federation/`, `public/index.html`,
  `runtime-config-contract.test.ts`, `render_app_config.bats`, `render-app-config.test.js`
- **W29** (3.3): `package.json`, `bun.lock`, `remote-module-loader.ts`, `federation-shape.test.ts`
  created
- **W30** (3.4): `rsbuild.config.ts`, `federation-shape.test.ts`, `auth-runtime-deps.test.ts`,
  `check-remote-contract.mjs` created, Makefile and its two bats files,
  `.gitignore`/`.dockerignore`, the `e2e testing` workflow, `initial-load-set.js`,
  `initial-load-budget-plugin.ts`, `bundle-size-report.mjs` and its test, `bundle-size.yml` path
  filter, `build-input-path-filters.test.ts`, `initial-load-set.spec.ts`, `playwright.config.ts`,
  `mobile-playwright-lane.test.ts`; opens series L
- **W31** (3.5): `rsbuild.config.ts`, `federation-shape.test.ts`, Makefile,
  `make-target-coverage.tsv`, `u/index.ts`, `u/package.json`, `registry.ts`,
  `module-boundary-census.test.ts`, `scripts/rsbuild/bundled-singleton-plugin.ts` and its test
- **W32** (3.6, 3.7): none shared: 3.6 `Dockerfile`, security-header files (policy, schema,
  generator, runtime renderer, the live server config, `check-security-headers.{mjs,sh}`,
  `security-headers-findings.mjs` and the test, `SECURITY.md`), `performance-serving.test.ts`,
  `security_headers.bats`, `check-remote-contract.mjs` and its test, `render-app-config.js`,
  `render_app_config.bats` and `render-app-config.test.js` (zero versions fail, R7 M-1); 3.7
  compose, `.env.example`, `rsbuild.config.ts`, `rsbuild.remote-user.config.ts`,
  `scripts/rsbuild/dev-remote-{user-version,pin-plugin}.ts`, Makefile `start`,
  `dev-remote-proxy.test.ts`, `dev_remote_user.bats` (the dev pin, R7-3; it imports
  `selectRemoteUserPin` and edits no file of 3.6). 3.6 edits only the render's call site, not
  the `selectRemoteUserPin({ versions, named, own })` signature 3.7 calls (MISSED-4, RP-32)
- **W33** (3.8, 3.9): none shared: 3.8 Makefile + `makefile_targets.bats` +
  `make-target-coverage.tsv` + `check-auth-seed-gate.mjs`; 3.9 `src/index.tsx`, DI aggregator,
  `remote-registrar-source.ts`; 3.9 opens series D
- **W34** (3.10, 4.1): none shared: 3.10 `src/routes/*`, `rsbuild.config.ts`,
  `performance-serving.test.ts`; 4.1 Makefile, `makefile_targets.bats`, `make-target-coverage.tsv`,
  `bundle-size-report.mjs` and its test, `bundle-size.yml`, `build-input-path-filters.test.ts`,
  `build-remote-user.sh` and `build_remote_user.bats`; 3.10 closes series D
- **W35** (3.11, 3.17): none shared: 3.11 `src/index.tsx`, `remote-module-loader.ts`,
  `render-app-config.js`, `docker-entrypoint.sh`, the entrypoint bats,
  `initial-load-set.spec.ts` (after 3.4, R6-6), closes series L; 3.17 `Dockerfile` (after 3.6),
  Makefile image recipes (after 3.8 and 4.1), `docker-compose.test.yml`, `docker_perf.sh` and
  `docker_perf.bats`, `sentry-release.yml`, the other image-building workflows,
  `source-sha-build-paths.test.ts` (new), `image-hardening.test.ts`,
  `performance-serving.test.ts` (after 3.10), `build_remote_user.bats` (after 4.1),
  `makefile_targets.bats`
- **W36** (3.12, 3.13, 3.14, 3.15, 3.18): none shared: 3.12
  `.dependency-cruiser.js`/`eslint.config.mjs`/census test/`CLAUDE.md` (rule count); 3.13
  `u/index.ts`, i18n policy and
  scripts; 3.14 two e2e specs; 3.15 `check-remote-contract.mjs` and its test, one e2e spec,
  `ci-job-hygiene.test.ts`; 3.18 `render-app-config.js` (after 3.11), the entrypoint bats, the new
  `tests/fixtures/federation/shell-manifest.json` and its unit test
- **W37** (3.16): the tooling tests every Epic 3 story touched; mutation workflows; the
  composed-lane spec
- **W38** (4.2): edits no file
- **W39** (4.3): edits no file
- **W40** (7.1): one new doc
- **W41** (5.5, 7.2): none shared: 5.5 Makefile + `autorelease.yml` or `publish.yml` +
  `main-verification.test.ts`; 7.2 ADR-008, `docs/adr/README.md`
- **W42** (6.1): Makefile `lint-shell`/zizmor scopes (shared with 5.5), `ci-job-hygiene.test.ts`
  (widened once, for 6.2–6.5 and 6.7), `ci-config-gates.test.ts`
- **W43** (6.2, 6.3, 6.4, 6.5, 7.4): none shared: each 6.x has its own `make/*.mk` (wildcard
  include), its own overlay workflow, its own bats file and its own
  `tests/fixtures/gates/<family>/` folders, and none edits `ci-job-hygiene.test.ts`; 6.2 alone
  creates `scripts/user-module/gate-families.tsv` and `user-module-gate-overlay.test.ts` (R6-2); 7.4
  the ADRs and `docs/adr/README.md` (after 7.2), externally blocked
- **W44** (6.7): depends on 6.2 (`lint-gate-copies` pin); own `drift.mk`, workflow, bats file and
  `policy-drift` fixture folder
- **W45** (6.6): depends on every 6.x; one README and `user-module-gate-overlay.test.ts` (after 6.2:
  the owner filter is dropped)
- **W46** (7.3): `CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `SECURITY.md`,
  `CONTRIBUTING.md`, READMEs (user, notifications, routes)
- **W47** (7.5): none (gate run); waits for 7.4's external approval

Files more than one story edits, kept to one story per wave: `.dependency-cruiser.js` and
`scripts/ci/depcruise-rule-fixtures.mjs`; `eslint.config.mjs` and `eslint-policy.test.ts`;
`tsconfig.paths.json`, `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts` (2.1 in W1;
the key-adding Epic 2 stories, one per wave in W3–W22; 8.5 in W27; `rsbuild.config.ts` also 3.4 in
W30, 3.5 in W31, 3.7 in W32 and 3.10 in W34); `performance-serving.test.ts`; `src/index.tsx`; the
Makefile, `tests/bats/makefile_targets.bats` and `tests/bats/make-target-coverage.tsv`;
`autorelease.yml` and `main-verification.test.ts`; `scripts/render-app-config.js`, its unit test and
the entrypoint bats file `tests/bats/render_app_config.bats` (3.2 in W28, 3.6 in W32, 3.11 in W35,
3.18 in W36; 3.18's in-file range rows go in the same unit test, MISSED-5);
`module-boundary-census.test.ts`; `federation-shape.test.ts`; `scripts/ci/check-remote-contract.mjs`
and its test; `src/routes/registry.ts`; `u/index.ts`; `ci-job-hygiene.test.ts` and
`ci-config-gates.test.ts` (8.1 in W24, 3.15 in W36, 6.1 in W42); `config/i18n-catalog-policy.json`
and `localization-generator.test.js` (1.1 in W1, 1.2 in W2, 2.22 in W21, 8.5 in W27, 3.13 in W36);
`scripts/localization-generator.js` and `scripts/ci/check-i18n-parity.mjs` (8.5 in W27, 3.13 in
W36); `docs/adr/README.md` and ADR-008 (8.5 in W27, 7.2 in W41, 7.4 in W43); `CLAUDE.md` and
`AGENTS.md` (the link fixes of standing rule R-3; the depcruise rule count in `CLAUDE.md`: 1.1 in
W1, 2.21 in W20, 2.23 in W22, 8.5 in W27, 3.12 in W36);
`tests/e2e/federation/initial-load-set.spec.ts` (3.4 in W30, 3.11 in W35);
`tests/unit/tooling/user-module-gate-overlay.test.ts` (6.2 in W43, 6.6 in W45);
`scripts/bundle-size-report.mjs`, its test and `.github/workflows/bundle-size.yml` (3.4 in W30, then
4.1 in W34); the `Dockerfile` (3.6 in W32, 3.17 in W35) and `preloaded-auth-seed-gate.test.ts` (3.6
in W32 reads it, 3.8 in W33 edits it); `tests/unit/tooling/build-input-path-filters.test.ts` (3.4 in
W30, then 4.1 in W34); `scripts/build-remote-user.sh` and `tests/bats/build_remote_user.bats` (3.5
in W31, 4.1 in W34, 3.17 in W35); `src/lib/federation/remote-module-loader.ts` (3.3 in W29, then
3.11 in W35); `p/di/container-provider.ts` (2.9, then 2.22 in W21; Story 3.9 no longer edits it);
`tests/unit/tooling/platform-specifier.test.ts` (2.1 in W1, 2.10 in W9, 2.13 in W12, 2.22 in W21,
2.23 in W22, 8.5 in W27); `scripts/ci/platform-import-specifiers.mjs` and
`tests/unit/tooling/platform-import-specifiers.test.ts` (2.4 in W3, 2.10 in W9 for the RP-28
widening, 2.21 in W20, 8.5 in W27; RP-21); `eslint.config.mjs` (2.3 in W1, 2.4 in W3 for the
`import/internal-regex` only, the R-2 re-points of W4–W19 with 2.5's `process.env` lift in W4 and
2.10's `uiToolkitSeams` in W9, 2.23 in W22 for the reshaped paths, 8.5 in W27 for the globs that
leave with `p/`, 3.12 in W36; RP-22,
R9-1, R10-5); `scripts/platform-module/bootstrap.sh` (8.1 in W24, 8.3 in W25);
`p/routes/platform-route-paths.ts` (2.10 in W9, 2.13 in W12); the platform test helpers under
`tests/unit/platform/utils/`: `builders/index.ts` (2.5 in W4, 2.6 in W5, 2.7 in W6, 2.8 in W7, 2.15
in W14, 2.20 in W19), `create-platform-i18n.ts` (2.8 in W7) and `reset-platform-stores.ts` (2.8 in
W7, 2.14 in W13). `src/styles/mui-augmentation.d.ts` has one editor, Story 2.10, which deletes it
(W9). `scripts/platform-module/keep.list` and every overlay file are Story 8.1's alone (W24).

Round-4 and round-5 collision checks, renumbered. Wave W30 holds Story 3.4 alone. In wave W32 the
security-header files, the probe scripts, `SECURITY.md` and `check-security-headers.test.ts` are
Story 3.6's only; Story 3.7's two new test files are its own (R4-13). In wave W33 Story 3.8 edits
the Makefile, two bats files, the seed script and its tests, and Story 3.9 edits `src/index.tsx`,
the aggregator and one DI file: no file in common. In wave W34 Story 4.1's edits (the build
script, its bats file, the path-filter test) touch nothing Story 3.10 edits; 4.1 only reads
`rsbuild.config.ts`. In wave W35 Story 3.17 and Story 3.11 share no file: 3.11 edits the entrypoint
and its bats file, 3.17 the Dockerfile, the image recipes and the build-script bats file. Story
3.4 (W30, alone) gains `playwright.config.ts` and `mobile-playwright-lane.test.ts`, which no other
story edits in any wave.

Round-7 collision checks. W32: Story 3.6 now edits `render-app-config.js`, its unit test and
`render_app_config.bats` (zero versions fail, R7 M-1); Story 3.7 imports `selectRemoteUserPin`
and edits none of them, and its new dev-pin files and `rsbuild.remote-user.config.ts` are its
own. W27 holds Story 8.5 alone, so the platform catalog switch (R7 M-3) collides with nothing. W24
holds Story 8.1 alone, so the overlay `package.json` and gate configs (R7-2) are written once,
and neither W25 story edits them. W35: Story 3.11's `initial-load-set.spec.ts` (R6-6) and Story
3.17's new build-arg paths (`docker-compose.test.yml`, `docker_perf.sh`, `sentry-release.yml`)
are disjoint. W36: only Story 3.12 edits `CLAUDE.md`. W43: Story 6.2's `gate-families.tsv` and
`user-module-gate-overlay.test.ts` are its own; Story 6.6 (W45) is their only other editor.

Round-8 collision checks. The per-key alias (MISSED-1) adds the four configs of Story 2.1 to every
story that adds an `exports` key: 2.4 (W3), 2.5 (W4), 2.6 (W5), 2.7 (W6), 2.8 (W7), 2.9 (W8), 2.10
(W9), 2.14 (W13), 2.19 (W18) and 2.22 (W21), plus 2.13 (W12), which retargets `./routes`
(unconditional since round 9, R10-7). Each of W3–W21 holds one story, so one story per wave holds
and no two stories edit those configs in one wave; Story 2.23 rewrites every target alone in W22
(RP-37); W1 holds Story 2.1 beside 1.1 and 2.3, which edit
none of the four. Story 2.4's ESLint ban (MISSED-2) edits `eslint.config.mjs`,
`eslint-policy.test.ts` and `eslint-gate-fixtures.mjs` in W3, alone; the other editors of those
files are 2.3 (W1), 2.21 (W20) and 3.12 (W36). W24: the overlay `config/source-exports.json` and the
peer devDependencies (MISSED-1, MISSED-3) are Story 8.1's, alone in its wave. W25: Story 8.2's
packed-import check lives in its own `check-packed-exports.mjs`, and Story 8.2 only reads
`config/source-exports.json`; Story 8.3's lockfile-check copy is its own. W32: Story 3.6 edits only
the render's call site of `selectRemoteUserPin` and the override boot of `check-security-headers.sh`
(MISSED-4, MISSED-5); Story 3.7 calls the unchanged `{ versions, named, own }` signature from its
own plugin, so the two stories share no file and no signature edit. W36: Story 3.18's range rows
join `render-app-config.test.js`, which no other W36 story edits. No wave changes. (Round 9
replaces this paragraph's sentence on Story 2.4's ESLint ban; see below.)

Round-9 collision checks. R9-1 moves both platform import bans out of ESLint into
`platform-import-specifiers.{mjs,test.ts}`, whose editors are 2.4 (W3), 2.21 (W20) and 8.5 (W27),
each alone in its wave. Story 2.4 now edits `eslint.config.mjs` only for the RP-22
`import/internal-regex` line and `eslint-policy.test.ts` for its pin, and no longer edits
`eslint-gate-fixtures.mjs`; Story 2.21 no longer edits `eslint.config.mjs` at all and edits
`eslint-policy.test.ts` only for the M6 row. The remaining `eslint.config.mjs` editors are 2.3
(W1), the R-2 re-points of W4–W19 and 3.12 (W36), one per wave. RP-23 adds the four alias configs
to Stories 2.13 (W12, now unconditional), 2.15 (W14) and 2.20 (W19), each alone in its wave, and
the three scaffold templates go to 2.5 (W4), 2.8 (W7) and 2.13 (W12), one template per story. The
RP-24 edits stay inside stories that already edited those files: Story 2.1 `jest.config.ts` (W1),
Stories 3.11 and 3.18 `render-app-config.js` (W35, W36), Stories 8.1 and 8.2 their own overlay
files (W24, W25). No wave changes in that round (64 stories in 46 waves before RP-37).

Round-10 collision checks. Every round-10 edit stays inside a story that is alone in its wave or
inside a file only one story of its wave edits. W4–W20 each hold one story, so the interim edges
(R10-3: opened by 2.4, 2.6 and 2.10, closed by 2.5, 2.7, 2.8 and 2.13), the platform test helpers
(2.5, 2.6, 2.7, 2.8, 2.14, 2.15, 2.20), `p/routes/platform-route-paths.ts` (2.10, 2.13), the
`eslint.config.mjs` re-points of 2.5 and 2.10 (R10-5), the inside-rule widening of 2.10 (RP-28),
the MUI augmentation and its deletion (2.10, RP-26), the scrubber stage and `LinkFailure` (2.7),
the session-grant split (2.15), the footer catalog and the auth catalog (2.19) and the
`@apollo/client` term of `platform-is-leaf` (2.21) collide with nothing. W21 holds 2.22 alone, so
its fifth key (R10-2) and its third catalog key (G15) do too. W24 holds 8.1 alone with every
`keep.list` and overlay addition and the new `platform-module-closure.test.ts`; in W25 Story 8.2's
asset copy and `tsconfig.build.json` call (RP-27, G4) stay in `make/release.mk` and
`check-packed-exports.mjs`, and Story 8.3's `test-utils.list` names stay in its own list. W27
holds 8.5 alone with its `eslint.config.mjs` removal. W36: Story 3.12 is the only editor of
`eslint.config.mjs` and `eslint-policy.test.ts` in its wave, and the R10-4 block split stays in
those files. No wave changes in that round (64 stories in 46 waves before RP-37).

RP-37 collision checks (2026-12-09). Story 2.23 is alone in W22, so its edits to
`.dependency-cruiser.js` and the depcruise fixtures, `eslint.config.mjs` and
`eslint-gate-fixtures.mjs`, `config/di-collaborator-policy.js`, `config/module-shape.json`, the
four alias configs, `platform-specifier.test.ts`, the `CLAUDE.md` rule count, the Makefile and
`make-target-coverage.tsv` collide with nothing; it moves the platform test helpers under
`tests/unit/platform/utils/` and `tests/integration/platform/utils/` after their last Epic 2
editor (2.20 in W19). Story 2.24 (W23) edits the Makefile, `make-target-coverage.tsv` and
`config/di-collaborator-policy.js` one wave later. Added editors: the depcruise rule count in
`CLAUDE.md` gains 2.23 in W22; `platform-specifier.test.ts` gains 2.23 in W22; the four alias
configs gain 2.23 in W22; `config/module-shape.json` is edited by 2.23 in W22 and, for the
platform block's removal, by 8.5 in W27. Every later wave moved by one with its stories. Its
files are unchanged, except that Stories 8.1 and 8.5 gain the reshape files listed under W24 and
W27, and the #417 rebase lines (RP-30) add files only inside stories that already edit that area.
The recount is **65 stories in 47 waves**.

No story verifies itself with a later story's artifact (round-7 additions: Story 3.6 AC 1 and AC 5
accept the plain `<semver>` directory its own build writes, and Story 3.17 AC 1 re-runs that probe
for the stamped name, R7-1; Story 3.7's dev pin is verified by its own unit rows and a local run;
Story 8.5's catalog switch by its own `make i18n-generate` diff): the Story 3.4 summed checks and
its e2e control read the Story 3.4 build;
the Story 3.5 bundled-copy check and the Story 3.6 comparison
and 404 probe read the remote those stories build; Story 3.17 (W35) is verified by the Story 3.6
probe (W32) and by its own bats tests (R4-2); Story 3.18 reads the shell manifest Story 3.4 emits;
Story 3.11 reads the set file Story 3.4 emits; Stories 2.14, 3.9 and 3.11 rely on the
`entry-wiring.test.ts` Story 2.9 commits; Story 2.10 AC 5 is a unit assertion committed in Story
2.10; and Story 8.5 AC 3 reads the platform-module release Story 8.4 publishes, one wave earlier.

## External dependencies

- **Org admin:** creates `platform-module` first (blocks Story 8.4, so Story 8.5 and Epic 3 wait
  behind it, RP-6), then `user-module`. For each, installs the release App, adds the Codecov and
  Sentry secrets and branch protection. The `user-module` half blocks Story 6.6 only.
- **platform-module's first release (Story 8.4):** provides the tarball, `.sha256` and
  `.sigstore.json` that Story 8.5 installs by URL and that Epic 6 installs (RP-6 phases C and E,
  RP-7). PR #420 cannot merge before it exists (RP-6).
- **crm's first release after merge:** provides only the gate-policy pack and the harness image
  that Epic 6 consumes; no crm release carries a platform tarball (FR-51, C5). Until it exists,
  consumers pin the pack to the PR #420 head SHA (Story 2.24).
- **Team lead:** implements the infrastructure after merge, outside PR #420, from
  crm-infrastructure#62, rewritten for Kubernetes as a sub-issue of #417 (E18), whose requirements
  Story 7.1 writes (RP-18; D14 is superseded). The prerequisites are linked there: E6 and E8
  admitting an artifact-only `user-module` image, E7 S7.8 init-container ordering, and E3 CloudFront
  behaviour while CloudFront stays on (RP-17).
- **crm#417 and PR #418:** both plans edit the runtime config, env, the sandbox demo session, the
  entrypoint, the Dockerfile serve stage, the seed gate and the lockfile and toolkit verifiers.
  Neither blocks the other; each affected story runs the wave-start check (RP-15). Story 3.6
  waits on #417's S18.1 decision for how SWS meets FR-21 and escalates rather than relaxing it
  (RP-14, RP-36). PR #420 merges after the #417 S18.6 origin switch and the end of its soak, with
  no waiver (RP-31).
- **Owner @kravalg:** has answered the Q-A names (O6: `platform-module` and `user-module`,
  `@vilnacrm/platform-module` and `@vilnacrm/user-module`; the container identifiers `crm_shell` and
  `user` are unchanged) and the version line (O7: the 0.1.0 start, which reverses RP-9). He
  confirms the open RP questions (run summary, "Owner questions"), and approves ADR-007 and ADR-008.
  Story 7.4 is externally blocked on that approval, and Story 7.5 waits behind it. RP-18 is
  answered: crm-infrastructure#62 is rewritten in place, and crm#430 is closed as a duplicate.
- **Maintainer host:** `git filter-repo` for the Story 8.1 and Story 6.1 bootstraps, installed by
  the one pinned, checksum-verified `scripts/bootstrap/install-git-filter-repo.sh`; never a CI
  step.
- **ui-toolkit:** no release is needed; tk#191–#199 do not block any story.
- **CI runners:** every heavy lane (builds, e2e, visual, Lighthouse, Stryker, image scans) runs in
  CI only, never on the host.

## Assumptions index

Rows A1–A55 come from rounds 1–5; A56–A70 come from the re-plan of 2026-12-08; A71–A72 come from
readiness round 7; A73–A76 come from round 8; A77–A86 come from round 9 (RP-21–RP-24); A87–A94
come from round 10 (RP-25–RP-28, R10-1–R10-8 and the closure census G1–G16); A95–A97 come from
the round-11 fold (RP-29). Round 11's findings were folded into the stories per RP-29, without a
round 12.

| Id  | Story | Assumption                                                                        |
| --- | ----- | --------------------------------------------------------------------------------- |
| A1  | 2.12  | `src/api/generated` stays in place, owned by the module (M6); no exclusion edit   |
| A2  | 2.13  | `PLATFORM_ROUTE_PATHS` carries `settings` and `home` as well as `signIn`          |
| A3  | 2.19  | footer and content width become platform `ui` entries; AppLayout width is kept    |
| A4  | 2.4   | the census test is a shrink-only ratchet                                          |
| A5  | 2.7   | scrubbers and the renewer register when the route-contract entry evaluates        |
| A6  | R-7   | series D (3.9→3.10) and series L (3.4→3.11) are the only commit series            |
| A7  | 3.5   | host auth cache groups are removed in 3.10, not 3.5                               |
| A8  | 6.1   | each companion is a script plus an overlay no crm workflow runs; 8.1 unlinted     |
| A9  | 6.6   | draft until crm's first post-merge release; the platform comes from 8.4           |
| A10 | 4.3   | a missed floor triggers `correct-course` toward fallback C (ADR-007 option C)     |
| A11 | 2.9   | settings loaders await `containerProvider.load` from 2.9 onward                   |
| A12 | 2.x   | the module keeps a module-level `components` folder                               |
| A13 | 7.2   | ADR-008 is already drafted; 7.2 reconciles it                                     |
| A14 | 6.2   | overlay make fragments are split per story                                        |
| A15 | 3.8   | superseded (R-2): the seed-gate change edits the recipe and the script            |
| A16 | 3.6   | a serving e2e spec is added in 3.6                                                |
| A17 | 2.x   | visual snapshots move with `git mv`, never re-recorded                            |
| A18 | 2.5   | sandbox stays in shell at 2.5; 2.15 splits it; dropped if #417 T18.2.6 landed     |
| A19 | 2.x   | the bare-MUI import story sits in Epic 2                                          |
| A20 | 3.7   | remote HMR through the proxy is best effort; no second dev origin                 |
| A21 | 1.2   | `UINotificationOutlet` stays shell until 2.10 moves it to the platform            |
| A22 | 2.10  | the error boundary splits; the route-error family stays shell, no shell prop      |
| A23 | 2.13  | `home` joins `PLATFORM_ROUTE_PATHS` in 2.13, the story that creates it            |
| A24 | 2.19  | the module story drops its shell-layout import for story-local `sx` staging       |
| A25 | 2.21  | the shell-side M6 ban is ESLint's; depcruise `doNotFollow` was rejected           |
| A26 | 3.8   | the MF runtime is scanned through the shell `dist/` (R-18)                        |
| A27 | 2.24  | the DI policy splits into rules (packed) and per-repository paths                 |
| A28 | 2.24  | the gate-ratchet scripts travel in the byte-for-byte half of the pack             |
| A29 | 3.4   | UNVERIFIED (RP-8): rspack force-includes a path request under `nm/`; AC 4         |
| A30 | 3.4   | the shell manifest lists provide-only entries, else the entry's scope data does   |
| A31 | 2.10  | `ui/notification-outlet` stays platform: notifications stories import it          |
| A32 | 3.17  | superseded (RP-12): Story 3.17 no longer edits `autorelease.yml`                  |
| A33 | 3.17  | superseded (RP-12): each image build gets its own `<semver>-g<sha7>` path         |
| A34 | 3.15  | the share-scope half of the contract check runs from Story 3.4 (R2-1)             |
| A35 | 8.1   | one `git-filter-repo` installer for 6.1 and 8.1; version and digest pinned        |
| A36 | 3.4   | non-eager shared modules are async chunks (read, not built); the sum holds anyway |
| A37 | 3.4   | the initial load set comes from stats, else from the compilation the hook gets    |
| A38 | 3.4   | the §9 byte estimate is a floor: shared packages lose tree shaking; AC 6 decides  |
| A39 | 3.1   | `react/jsx-dev-runtime` is a key in development maps only                         |
| A40 | 3.6   | the remote manifest marks fallback-less shares, else the map decides              |
| A41 | 3.11  | the frozen AWS sandbox gets no render step and no hints (O4, RP-11)               |
| A42 | 3.4   | R3-12: the path-request provide stays an assumption proved by AC 4 and AC 5       |
| A43 | 2.9   | the bridge imports the holder by package specifier; relative import as fallback   |
| A44 | 2.9   | the dead `use-service` exemption is swapped for the registrar-source file         |
| A45 | 3.4   | `dockerfile-performance.yml` keeps its image-keyed filter; reason in the story    |
| A46 | 3.4   | the load-set spec asserts its own error listeners; the shared guard is not edited |
| A47 | 3.4   | console patterns of a failed chunk load are pinned from the first CI run          |
| A48 | 3.4   | the contract check runs in the `playwright` service, else in `dev`                |
| A49 | 3.4   | the manifest stats file is named after `manifest.fileName`; the list stays closed |
| A50 | 3.6   | `serve` only: `document.sources` replaces `document.source`                       |
| A51 | 3.6   | `serve` only: `directoryListing: false` is valid and 404s a directory             |
| A52 | 3.6   | `serve` only, accepted warning: a JSON 404 has no policy header                   |
| A53 | 3.4   | `chromium-dev` ignores `tests/e2e/federation/`; the CI projects are unchanged     |
| A54 | 3.4   | accepted warning (R5-6): the "nothing spare" case is proved on the first CI run   |
| A55 | 2.9   | accepted warning (R5-10): two unused aggregator-import exemptions are left as is  |
| A56 | 1.1   | the composed-test seed goes through `seed-session-token.ts`; 2.14 re-points       |
| A57 | 1.1   | `reset-client-stores.ts` keeps its store imports until the D13 deletion           |
| A58 | 1.1   | the settings e2e helpers move to `tests/e2e/utils/`; 6.1 copies them              |
| A59 | 2.22  | `remote-path-cases.json` is a package export both repositories read               |
| A60 | 2.22  | the platform `ui` catalogs are package exports read from `nm/` after 8.5          |
| A61 | 2.24  | the paint-path DI-bridge rule travels as a path-parameterised builder             |
| A62 | 3.2   | UNVERIFIED: `APP_CONFIG_REQUIRE` is #418's switch; 3.2 adds it until then         |
| A63 | 3.11  | on Kubernetes the #418 render init runs this logic over `/runtime/dist`           |
| A64 | 3.17  | Kubernetes builds pass `SOURCE_SHA` via `service-publish.yml` (hand-off)          |
| A65 | 3.18  | UNVERIFIED: shell manifest carries each version; else fail closed and re-plan     |
| A66 | 6.5   | who opens the crm values pull request is an owner question (RP-11)                |
| A67 | 7.1   | `user-remote-kubernetes.md` replaces the planned `user-remote-handoff.md`         |
| A68 | 8.1   | UNVERIFIED: the `git filter-repo` rename invocation; pinned when written          |
| A69 | 8.2   | tsc per-file ESM output and api-extractor; no esbuild (RP-7 corrected; C24)       |
| A70 | 8.5   | Jest resolves through the installed `exports` map; generated mapper as fallback   |
| A71 | 3.7   | UNVERIFIED: the rsbuild config can import the CommonJS render script (dev pin)    |
| A72 | 3.18  | the shell-manifest fixture holds version placeholders filled at test time         |
| A73 | 2.1   | UNVERIFIED: Jest and Storybook configs can import the shared `.ts` alias reader   |
| A74 | 2.1   | UNVERIFIED: Storybook's webpack alias has no one-`*` form; keys are expanded      |
| A75 | 8.1   | UNVERIFIED: bun takes the URL-installed toolkit as the `^0.8.0` peer, no nesting  |
| A76 | 8.1   | UNVERIFIED: the platform's exact peer list, read from the moved files' imports    |
| A77 | 2.6   | `./https-client` targets `p/https-client/tokens.ts`; the folder has no index      |
| A78 | 2.4   | `./errors` is one barrel merging the api-errors and error-parser barrels          |
| A79 | 2.x   | one `./<area>/di` key per composition root; `./di/registrars` is the fallback     |
| A80 | 8.2   | UNVERIFIED: rspack and Jest take the packed ESM with no `"type"` (8.5 CI)         |
| A81 | 8.1   | crm's root tsc still compiles the overlay's `.ts` files; no `exclude` added       |
| A82 | 2.4   | the import walk covers `src/**/*.{ts,tsx,js}` and `.storybook/**/*.{ts,tsx}`      |
| A83 | 3.4   | UNVERIFIED: 98 code share keys fit the 3.4 and 4.1 budgets unchanged              |
| A84 | R-1   | a test-only import of a platform file creates no key                              |
| A85 | 2.15  | the sandbox restore key exists only while #417 T18.2.6 has not landed             |
| A86 | 2.1   | `jest.config.ts` imports the reader with an explicit `.ts`; A73 fallback stays    |
| A87 | 2.10  | UNVERIFIED in a pack: `export type {} from` keeps the augmentation (8.4)          |
| A88 | 2.19  | crm keeps `svg.d.ts`; platform-module's copy is the overlay `.ambient/svg.d.ts`   |
| A89 | 2.7   | the scrubber stage order is load-bearing; AC 5 drops the field if it is not       |
| A90 | 8.1   | the emit runs from `tsconfig.build.json`; overlay `tsconfig.json` stays `noEmit`  |
| A91 | 8.1   | verified: the mutation scripts read `tsconfig.paths.json`; the overlay ships it   |
| A92 | 2.19  | the whole `footer` object, the unread `logo_alt` included, moves to the platform  |
| A93 | R-1   | moved tests import `@/platform/<rel>`; the overlay maps only that one prefix      |
| A94 | 3.12  | the R10-4 split keeps every old pattern; only the M6 entry differs by variant     |
| A95 | 2.4   | aggregator tests use a platform-only child container; shell halves stay in crm    |
| A96 | 2.8   | the recovery-key test stays in crm at W7; Story 2.10 adds its platform half       |
| A97 | 2.6   | the shell's `@/i18n` formatter-binding row joins crm's `i18n-formatters` test     |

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
- **R5-8 (A52).** `serve-handler/src/index.js:477-488` (6.1.7, R6-8) sends a JSON 404 without
  `getHeaders` when
  `Accept` includes `application/json` (`:554-557`). No `serve.json` key reaches that
  branch; the body is a fixed error object, not a document, and browsers do not send that
  header on a navigation, a script request or a preload. It applies to `serve` only; the Story
  7.1 requirements doc records it as a known limit that #417 S18.1 retires (RP-14).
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
- **C5 (PRD FR-39, FR-44, FR-45, FR-51):** the remote's lanes need the gate pack and the harness
  image from crm's first release after merge, and the platform from platform-module's first release
  (Story 8.4). No crm release carries a platform tarball (FR-51, RP-6). `user-module` CI cannot be
  green before PR #420 merges. Resolved by A9.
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
- **C10 (FR-20 `immutable` against a per-commit build; readiness R2-7; critique C5):** the release
  version repeats between releases, because the release commit carries `[skip ci]`
  (`autorelease.yml:6`), so a semver-only path would serve new content under an old path. Resolved
  by RP-12: every image build stamps `<semver>-g<sha7>` from a `SOURCE_SHA` build arg (Story 3.17),
  and compose, e2e and the contract check never read the pin from a committed literal (Story 3.2 AC
  4): inside PR #420 they take it from the single version directory on disk or the one
  `APP_CONFIG_REMOTE_USER_ENTRY` names (Story 3.2 AC 7), until D13 from the build-recorded version
  (RP-32), and after D13 from the chart values. A33 is superseded; D14 is superseded by RP-18.
- **C11 (architecture §9, PRD NFR-10; readiness R3-1):** "the shared libraries stay in the eager
  entry" contradicts the share plugin: a non-eager shared module is an async chunk that start-up
  awaits, so the two initial-entrypoint budgets would have passed while measuring only the
  shell's own code. Resolved by the initial load set of Story 3.4 (A36–A38): both budgets are
  held on the entry plus the awaited chunks, with no value edited.
- **C12 (architecture §9; readiness R3-11):** "the serial depth matches today on every URL"
  omitted the hop from the entry to those chunks. Resolved by the shared-chunk preload hints of
  Story 3.11. On Kubernetes the #418 render init renders them (A63, RP-11); the frozen AWS sandbox
  has no render step, so the hop stays there (A41, O4).
- **C13 (readiness R3-11, R3-13 against this plan):** the report places the preload hints in
  Story 3.8. Story 3.8 is the seed gate; the hints are rendered in Story 3.11, so both notes are
  applied there, with a pointer in Story 3.8.
- **C14 (readiness R3-4 against Story 3.4 AC 4):** listing `react/jsx-dev-runtime` as an
  `import: false` key in every map would fail the share-scope check on a production shell, which
  never resolves it. Resolved by A39.
- **C15 (`serve` only, RP-14; PRD NFR-13 against AD-12; readiness R4-1):** "CSP unchanged" was
  false for one response:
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
- **C19 (`serve` only, RP-14; PRD NFR-13, architecture §7, ADR-007 part 5; readiness R5-1):**
  "dropping `serve -s`
  creates one new document response" was false: the directory URLs under `/remotes/user/` would
  have been answered with a 200 listing that carries no header at all. Resolved in Story 3.6
  (A51): `directoryListing: false` turns each into the `404.html` answer the policy already
  covers, a `loadPolicy()` floor keeps the key, and the probe fetches two directory URLs. On
  SWS the same no-listing floor holds (Story 3.6 AC 11).
- **C20 (PRD FR-41–FR-45, FR-51, FR-53):** these need repositories only the org admin can
  create and the first platform-module release, so they cannot close inside PR #420. Stories 8.4 and
  6.6 are externally blocked; PR #420 cannot merge before the platform-module release exists (RP-6).
  Not resolvable in crm; recorded under "External dependencies".
- **C21 (critique C1; RP-15):** #417/#418 and #419 edit the same files (runtime config, env, the
  sandbox demo session, the entrypoint, the Dockerfile serve stage, the seed gate, the lockfile
  and toolkit verifiers), and both claim ADR 007. Resolved by the wave-start check (Epic 2 intro;
  Stories 2.5, 2.14, 2.15, 2.22, 3.6, 3.18) and by RP-15: #420 keeps ADR-007 and ADR-008, and
  #418's planned ADR takes the next free number. From 2026-12-09 the check is a standing rebase
  rule, split at W27 (RP-30).
- **C22 (critique C2):** Story 5.5 published through `autorelease.yml`, which #418 T18.9.5 strips
  of GHCR, attestation and cosign. Resolved by RP-15: Story 5.5 publishes through whichever
  pipeline is live, `publish.yml` → `service-publish.yml` after T18.9.5.
- **C23 (critique C3; the Kubernetes map against RP-12):** the map's KPI-1, "the crm image digest
  is unchanged across a values-only bump", is false: #418 T18.9.2 republishes the image on every
  push to main. Resolved by RP-12: KPI-1 reads "a remote bump changes no crm source file and no
  Docker build input" (Story 3.11), and it is never met by widening #418's `paths-ignore` (G6).
- **C24 (RP-6 against the first RP-7 and D4):** RP-6 gave Story 8.2 "tsc per-file ESM output"
  while the first RP-7 and D4 named esbuild. **Resolved by A69:** the corrected RP-7 settles it:
  platform-module builds with tsc per-file ESM output and api-extractor, and esbuild is not used,
  because it cannot emit `design:paramtypes` (ADR-008:42); neither tool becomes a new crm
  devDependency. Noted for the owner. Story 8.5 no longer guesses the emitted layout: Jest
  resolves through the installed `exports` map, whose targets Story 8.2's packer writes and
  `check-packed-exports.mjs` proves exist in the tarball (A70, readiness R7 M-2).

- **C25 (critique C4):** Story 3.17 AC 4 required the previous version's path to answer 404, which
  contradicts the five retained versions (RP-11). Resolved by RP-12: AC 4 is inverted; a retained
  version answers 200 and only an unknown version answers 404.
- **C26 (critique C6, UNVERIFIED):** the order of the remote-copy init containers against the
  #418 render init is not settled; `scripts/render-runtime.js` does not exist yet. Not resolvable
  in crm: the hand-off issue crm-infrastructure#62 owns it, with org E7 S7.8 as its prerequisite
  (RP-18).
- **C27 (critique C7):** a values-only pin bump could pin a remote whose shared `requiredVersion`
  the crm image does not satisfy, and the failure would show only at runtime. Resolved by RP-13:
  Story 3.18 fails the container start (FR-54).
- **C28 (critique C8, C9; PRD FR-4; architecture §4):** "notifications counts as shell" conflicts
  with the owner's decision that notifications is its own module (O1, O2). Resolved by RP-1 and
  RP-2: an ordinary crm module under `src/modules/notifications` with the import freedom every
  crm module has (Epic 1, FR-33); `notificationEventsUrl` stays in the platform schema; NFR-23
  keeps notification module paths out of the `user-module` and platform-module histories (Stories
  6.1, 8.1). ADR-008's "platform plus toolkit only" rule binds notifications only when its own
  extraction is planned (RP-2).
- **C29 (critique C10; the notifications map against RP-19):** the maps kept 60 stories and 41
  waves, or added up to 63 and 46. Resolved by the RP-19 recount: 64 stories in 46 waves.
- **C30 (critique C11):** Story 6.4 mounted the remote at `/remotes/user/<v>/`, which under #418
  CRM-AD-2 must sit under `/runtime/dist`. Resolved by RP-15: under SWS the harness mounts it at
  `/runtime/dist/remotes/user/<v>/`.
- **C31 (critique C12; the Kubernetes map against RP-15):** the map named #417 S18.2 for retiring
  `serve`. That is S18.1 (T18.1.3, T18.1.4); S18.2 T18.2.6 removes `404.html` and the sandbox
  branch. The bundle names S18.1 (Story 3.6) and T18.2.6 (Stories 2.14, 2.15, 3.6).
- **C32 (critique C13):** a rewrite of NFR-13 without `serve.json` would leave no floor if PR #420
  lands before #417 S18.1. Resolved by RP-14: Story 3.6 states server-agnostic floors and
  implements them on whichever server is live.
- **C33 (RP-6 against Story 3.1 timing):** Story 2.24 moves the pack ahead of Epic 3, but one
  packed file, `config/federation-shared.mjs`, is created by Story 3.1. Resolved: Story 3.1 adds
  it to the `pack-gate-policies` list when it creates the file (Story 2.24 Files).
- **C34 (RP-4 against the notifications map):** the map's story draft kept the module's test and
  doc ties to the user module; RP-4 removes them. RP-4 is followed (Story 1.1).
- **C35 (RP-9 against the maps):** the maps start platform-module at 0.1.0; RP-9 started it at
  1.0.0, because under `strictVersion` caret ranges a 0.x line makes every minor a lockstep
  shell-and-remote release. The owner reversed RP-9 on 2026-12-10 (O7): 0.1.0 is used (Stories
  8.1, 8.4) and the lockstep cost is accepted until the API is declared stable.
- **C36 (RP-7 against standing rule R-5):** RP-7 sends a routine platform pin bump through the
  existing documented ADR escape hatch, as a ui-toolkit bump does, while R-5 bans `[no-adr]`.
  R-5 is rewritten to name that one sanctioned use; no story in this plan takes it. RP-7 also
  sanctions one reviewed allowlist growth, the second exact package/URL pair in
  `scripts/ci/check-lockfile-registries.sh` (Story 8.5), which R-5 now names too.

## Validation

- Every FR-1–FR-55 and NFR-1–NFR-23 maps to at least one story (coverage maps above); none is
  unplaced. FR-41–FR-45, FR-51 and FR-53 close only after the org admin acts (C20).
- Every story names its dependency, FRs/NFRs, files, at least three Given/When/Then criteria with
  a verification, and its gates. The four "Moved" stubs (Stories 5.1–5.4) carry no criteria and
  are not counted.
- The readiness findings R-1–R-20 are applied (R-21 needs no plan change), and so are the round-2
  findings R2-1–R2-18, the round-3 findings R3-1–R3-13 (R3-12 needs no plan change), the round-4
  findings R4-1–R4-13 and the round-5 findings, as listed under the assumptions index. Each check
  those rounds added keeps its must-fail fixture (Story 2.9 AC 3–6, Story 3.4 AC 11–16, Story 3.6
  AC 9–12, Story 4.1 AC 4–5).
- The re-plan of 2026-12-08 (O1–O4, RP-1–RP-19) is applied: **64 stories in 46 waves** (RP-19),
  and the waves above share no file within a wave, re-checked for every wave. The critique
  findings C1–C13 are recorded as C20–C36; C24 is resolved by A69, and C26 stays open.
- Readiness round 7 is applied: R7-1 (Story 3.6 AC 1, AC 5), R7-2 (Stories 8.1–8.4), R7-3 (Story
  3.7), M-1 (Stories 3.2, 3.6), M-2 (Stories 2.22, 8.1, 8.2, 8.5), M-3 (Stories 8.5, 3.13),
  R7-4 (Stories 2.21, 3.12, 8.5), R7-5 (Story 6.1), R7-6 and R6-5 (Story 4.1), R7-7 (Story
  8.3), R7-8 (Story 3.18, A65), R6-2 (Stories 6.2–6.7), R6-6 (Story 3.11), R6-8 (Story 3.6,
  R5-8), and the re-check items (Story 3.17 build-arg paths, Story 3.18 AC 5 fixture). R7-minor
  is settled by the PRD's platform-package requirement text, which traces Story 2.22 under the
  FRs that story lists; Story 2.22 says so (R8-4 removed the requirement token from its FRs
  line). R7-9 concerns other files, and R6-4 and R6-7 need no plan change. The recount is
  unchanged: **64 stories in 46 waves**; no story and no wave was added or moved.
- Readiness round 8 and its re-check are applied: MISSED-1 (standing rule R-4; Stories 2.1, 2.4–
  2.10, 2.13, 2.14, 2.19, 2.22, 8.1, 8.2, 8.5), MISSED-2 (standing rule R-1; Stories 2.4, 8.2),
  MISSED-3 (Stories 8.1, 8.3, 8.5), MISSED-4 (Stories 3.2, 3.6, 3.7), MISSED-5 and R8-1 (Stories
  2.22, 3.2, 3.6, 3.7, 3.18), MISSED-6 (Stories 3.1, 3.4, 2.22), R8-2 (Story 8.5 AC 13), R8-3
  (by MISSED-4) and R8-4 (Story 2.22). The recount is unchanged: **64 stories in 46 waves**.
  The item round 8 left open (module files importing `p/config/` and `p/live-region`, which had
  no key) is closed by RP-23 in round 9.
- Readiness round 9 is applied: R9-1 and RP-21 (standing rule R-1; Stories 2.4, 2.10 AC 5, 2.21,
  8.5: both import bans are one Jest tooling test, `platform-import-specifiers.test.ts`, and no
  ESLint selector, block, gate fixture or `no-restricted-imports` entry is added for them),
  MISSED-A and RP-22 (Stories 2.4, 8.1, 8.5: `import/internal-regex`), MISSED-B and RP-23
  (standing rule R-4, the "Platform `exports` keys" list in Epic 2, Stories 2.5, 2.8, 2.9, 2.21,
  8.5: `./config/zod`, `./di/types`, `./live-region/alternating-mark`), the round-9 census (58
  further keys across Stories 2.4–2.10, 2.13–2.15, 2.19 and 2.20, the `./routes` retarget, three
  scaffold templates, A77–A85), and RP-24 a–g (a–d Story 8.2, b–c Story 8.1, e the Epic 8 rules
  and Stories 8.1–8.2, f Stories 3.11 and 3.18, g Story 2.1). At round 9 the key set
  grew from 36 to 97 code keys and 3 data keys; round 10 made it 98 and 4 (below). The recount
  is unchanged: **64 stories in 46 waves**; no story and no wave was added or moved.
- Readiness round 10 is applied: R10-1 and RP-25 (Stories 2.10, 2.13), R10-2 and RP-23 (Stories
  2.22, 3.3, the key list), R10-3 (standing rule R-1 "Interim edges"; Stories 2.4–2.8, 2.10,
  2.13), R10-4 (Story 3.12), R10-5 (Stories 2.5, 2.10, 8.1, 8.5), R10-7 (the round-8 collision
  paragraph), R10-8 (standing rule R-1; Stories 2.4, 2.21, 8.2), RP-26 (Stories 2.10, 2.19, 8.1),
  RP-27 (Story 8.2), RP-28 (standing rule R-1; Stories 2.10, 8.1, 8.5), and the closure census
  G1–G14 plus G15 (the footer catalog: Stories 2.19, 2.22, 8.5) and G16 (moved-test specifiers:
  standing rule R-1, Story 8.1). R10-6 belongs to another artifact. The key set is 98 code keys
  and 4 data keys. The recount is unchanged: **64 stories in 46 waves**; no story and no wave was
  added or moved.
- Round 11's findings were folded into the stories per RP-29, without a round 12: R11-1 (standing
  rule R-1; Stories 2.4–2.10, 2.19, 8.1), R11-2 (Stories 2.5, 2.7, 8.1, 8.3), R11-3 (Story 3.12),
  the mutation-script and `svg-url-loader.cjs` findings and the 8.1/8.3 keep-list finding (Stories
  8.1, 8.3), and R11-4–R11-6 (Stories 2.15, 2.19, 8.1, 8.2, this list). The recount is unchanged:
  **64 stories in 46 waves**.
- The owner rulings of 2026-12-09 are applied. RP-30–RP-36, the #417 alignment: the Epic 2
  wave-start check and the "Order with crm#417" rule (RP-30), Stories 2.5, 2.15, 2.22, 3.2, 3.6,
  3.8, 3.11, 3.17, 3.18, 4.1, 4.2, 6.1, 6.4, 6.5, 7.1 and 8.5, the overview and the external
  dependencies (RP-31–RP-36). O5 and RP-37, the platform reshape: new Story 2.23 (W22), the pack
  renumbered to Story 2.24 (W23), Epic 8 at W24–W27 with its paths updated, Story 3.1 AC 7, the
  A29 spike before Epic 3, the key list and the wave list. The recount is **65 stories in 47
  waves**.
- AD-1–AD-18 are each cited by number in the story that implements them (AD-17: Epic 8; AD-18:
  Stories 3.6, 3.18, 7.1).

- No story edits a budget, a Lighthouse floor or a threshold, and none adds a suppression or a
  `collectCoverageFrom` exclusion. Stryker `break` stays 100 and coverage 100 %. The policy edits
  add floors and move none (Story 3.6). The one allowlist growth is the RP-7 lockfile pair (Story
  8.5, R-5). Story 1.1 deletes `notifications-feature-self-contained`, a strict subset of
  `no-cross-module-imports`, with must-fail probes in both directions (RP-3); the gates that leave
  crm with the platform keep an equal copy in platform-module (Stories 2.24, 8.3; RP-10).
- `src/modules/user` is not deleted (D13). Infrastructure is a hand-off only: Story 7.1 writes the
  requirements for crm-infrastructure#62 (a sub-issue of #417) and edits no chart, values or
  workflow outside crm's own gates (RP-18; D7 and D14 are superseded).
- No story adds a component, copy, token or visual (architecture §15); 2.17–2.19 are
  composition-only.
