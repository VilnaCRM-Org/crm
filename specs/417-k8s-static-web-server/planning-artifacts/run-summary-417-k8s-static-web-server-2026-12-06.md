---
status: complete
workflowType: autonomous-planning
project_name: crm
date: 2026-12-06
feature: k8s-static-web-server
issue: 417
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/417
inputDocuments:
  - specs/417-k8s-static-web-server/planning-artifacts/research-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/brief-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/prd-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/architecture-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/epics-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/readiness-417-k8s-static-web-server-2026-12-06.md
---

# Run summary: crm on Kubernetes with static-web-server (#417)

## Task framing

The product owner approved the Kubernetes-native migration strategy v1.0 on 2026-12-06 and asked for
one BMAD epic bundle per repository. This bundle covers crm: epic E18 (issue #417), the crm slice of
E28 (web flag provider spike, S28.3) and the crm slices of E20 (S20.2, S20.3). Org sources are in
`specs/issue-307-k8s-native-platform/` in VilnaCRM-Org/bootstrap-infrastructure#311. Planning only:
no production code. The bundle was later pushed and opened as VilnaCRM-Org/crm#418 (draft). Branch `claude/vilnacrm-sdlc-orchestrator-xcu1qj`,
base `origin/main` `cb7b54f`.

On 2026-12-07 the product owner required that crm on Kubernetes give the same or better capabilities
than today's crm-infrastructure, and the org plan was amended (decisions P-D1 to P-D10, ADR-27 to
ADR-36, epic E36, stories S18.7 to S18.12). This bundle was extended to match; review round 8 below
records it. File names and front-matter dates are unchanged.

## Stages run

| Stage               | Artifact                 | Result                                                                                                                                                                                                                                                                                           |
| ------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 research          | `research-417-...md`     | complete: R§1 current state, R§2 corrections to the org plan, R§3 server facts to confirm, R§4 legacy inventory, R§5 risks, R§6 today's crm-infrastructure capabilities and the same-or-better requirement                                                                                       |
| 2 brief             | `brief-417-...md`        | complete: 17 goals, 9 recorded assumptions                                                                                                                                                                                                                                                       |
| 3 PRD               | `prd-417-...md`          | complete: 47 CRM-FR, 21 CRM-NFR, 10 open questions answered by assumption                                                                                                                                                                                                                        |
| 4 architecture      | `architecture-417-...md` | complete: 11 decisions CRM-AD-1 to CRM-AD-11 (CRM-AD-7 added in review round 6, CRM-AD-8 to CRM-AD-11 on 2026-12-07), 16 risks                                                                                                                                                                   |
| 5 epics and stories | `epics-417-...md`        | complete: 15 stories, 93 tasks (T18.5.5 added in review, T18.4.10 in round 6, T18.2.8, T18.4.11, T18.6.5 and S18.7 to S18.12 on 2026-12-07), 38 engineer-days                                                                                                                                    |
| 6 readiness         | `readiness-417-...md`    | READY WITH CONDITIONS: author self-review, then an independent review (readiness section 6) by a separate reviewer subagent launched by the orchestrator; that reviewer also applied the fixes it lists; re-checked on 2026-12-07 (readiness section 7), same verdict with conditions C-5 to C-7 |

## Findings that need an org-side erratum

1. E18 S18.3 and strategy 5.5 item 3: crm has no GrowthBook; the flag source is the HTML-shell
   runtime block and `FeatureFlag` is `never`.
2. E18 S18.4: the SSE criterion belongs to `api.<domain>` timeouts (E26, E17); crm keeps only the test.
3. E18 S18.5: the asset check is a Node script here, not a Python helper.
4. E18 estimate: 19 days at repo level against 15 in the org file.
5. `.claude/react-sdlc.yml` `ci.workflows` still lists the sandbox workflows: a maintainer edit
   after S18.2.
6. E28 S28.3 (owning repository crm) also holds a Rust provider slice; crm has no Rust code, so E0
   must name the repository that runs it (independent readiness review, M-7).
7. E36 S36.1 and decision P-D6 say the publish workflow runs `make ci` or the declared target. crm
   declares `ci-publish-gate` (`ci-setup`, `ci-lint`, `check-auth-seed-gate`, `ci-test`); org S18.9
   confirms it (readiness N-1, closed).
8. E36 S36.2 and S6.1: the org publish workflow builds one image per call; the verify suites need a
   second, test-only image that crm builds (readiness N-2).
9. E36 S36.20 T36.20.3 asks for a demo-login seam on the preview host without defining it; crm
   assumes a runtime setting accepted only in preview mode (readiness N-3).
10. E18 S18.7: "every old pipeline test on the deployed origin" needs a `@deployed` subset of the e2e
    and visual specs, and the verify Job also runs the full suites against the production image with a
    Mockoon sidecar, because the old pipeline tested a local container (research R§6.2, readiness N-5).
11. E18 S18.11: a static-web-server metrics endpoint is not verified for the pinned version; the
    fallback is the edge per-host metrics of S36.10 (readiness N-6).

## Skill triage

Repository skills in `.claude/skills` (18 directories) and the plugin skills of
`react-frontend-sdlc` (88 directories). The rule: EXECUTE with evidence or NOT APPLICABLE with a
reason. Full bodies were opened only for EXECUTE verdicts.

### Repository skills

| Skill                                | Verdict        | Evidence or reason                                                                                                          |
| ------------------------------------ | -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `architecture`                       | EXECUTE        | read for placement and import rules; fixed flag seam responsibilities, not file names (architecture section 5)              |
| `ci-workflow`                        | EXECUTE        | read for the CI layout; shaped S18.4 publish and CI wiring and the pull-request slicing                                     |
| `code-organization`                  | EXECUTE        | read for naming policy; architecture section 5 defers file names to S18.3                                                   |
| `code-review`                        | NOT APPLICABLE | no pull-request comments exist yet; planning only                                                                           |
| `complexity-management`              | NOT APPLICABLE | no source code written; risk K-6 notes the metrics gate for the implementation                                              |
| `documentation-creation`             | NOT APPLICABLE | no new project documentation suite; only a spec bundle                                                                      |
| `documentation-sync`                 | EXECUTE        | docs affected are listed per task (README, CONTRIBUTING, feature-flags, ui-toolkit, ADR 007); `lint-docs` run on the bundle |
| `figma-design-check`                 | NOT APPLICABLE | no UI change, no screens or tokens touched                                                                                  |
| `frontend-component-development`     | NOT APPLICABLE | no component work in this epic                                                                                              |
| `frontend-performance-accessibility` | NOT APPLICABLE | no code; Lighthouse floors recorded as CRM-NFR-5 for the implementation                                                     |
| `frontend-quality-workflow`          | EXECUTE        | markdown and format gates run on the new files (see commands)                                                               |
| `frontend-testing-workflow`          | NOT APPLICABLE | no tests written; test plans are in the epics file                                                                          |
| `load-testing`                       | NOT APPLICABLE | no k6 change now; T18.5.3 plans the cutover probe                                                                           |
| `make-target-maintenance`            | NOT APPLICABLE | no Makefile change now; new targets and the bats pin are planned in T18.1.7 and T18.4.3                                     |
| `mutation-testing`                   | NOT APPLICABLE | no source change; 100 per cent score is a plan constraint (K-6)                                                             |
| `observability-instrumentation`      | NOT APPLICABLE | no telemetry change; flag failure visibility is a story criterion only                                                      |
| `quality-standards`                  | EXECUTE        | gate ceilings read; PRD CRM-NFR-1, CRM-NFR-2 and the ratchet note in the readiness report                                   |
| `testing-workflow`                   | NOT APPLICABLE | no tests run for a documentation-only change                                                                                |

### Plugin skills (react-frontend-sdlc)

Verdicts for the plugin skills that share a name with a repository skill repeat the repository
verdict (repository rules win). Every remaining plugin skill is about code, tests, Storybook,
visual work or CI repair that this planning change does not perform.

| Skill                                        | Verdict        | Evidence or reason                                                                            |
| -------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| `access-control-safety-testing`              | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `accessibility-audit`                        | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `adding-ci-gates`                            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `api-extractor-forgotten-export-resolution`  | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `architectural-reconciliation`               | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `architecture`                               | EXECUTE        | same evidence as the repository skill                                                         |
| `aria-label-split-text-rendering`            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `auth-testing-with-seeded-tokens`            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `barrel-export-validation-testing`           | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `batch-implementation-triage`                | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `bats-fixture-full-validation`               | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `bats-test-workflow`                         | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `bmad-autonomous-planning`                   | EXECUTE        | the planning chain this bundle follows (research, brief, PRD, architecture, epics, readiness) |
| `bmad-fr-nfr-review-gate`                    | NOT APPLICABLE | post-implementation gate; no implementation exists                                            |
| `ci-infrastructure-failure-diagnosis`        | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `ci-infrastructure-refactoring`              | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `ci-single-check-validation`                 | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `ci-workflow`                                | EXECUTE        | same evidence as the repository skill                                                         |
| `code-organization`                          | EXECUTE        | same evidence as the repository skill                                                         |
| `code-review`                                | NOT APPLICABLE | no pull-request comments exist yet; planning only                                             |
| `codeql-cache-corruption`                    | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `complexity-management`                      | NOT APPLICABLE | no source code written; risk K-6 notes the metrics gate for the implementation                |
| `compliance-drift-guard`                     | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `configuration-management`                   | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `deferred-di-reflect-metadata-optimization`  | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `depcruise-rule-alternative-disjointness`    | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `dependency-cve-gate`                        | EXECUTE        | informed CRM-NFR-3 and CRM-NFR-9 (scan and licence gates)                                     |
| `dependency-upgrade-troubleshooting`         | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `docker-dev-rebuild-after-migration`         | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `documentation-creation`                     | NOT APPLICABLE | no new project documentation suite; only a spec bundle                                        |
| `documentation-sync`                         | EXECUTE        | same evidence as the repository skill                                                         |
| `editorconfig-cyrillic-triage`               | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `eslint-config-parity-check`                 | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `figma-design-check`                         | NOT APPLICABLE | no UI change, no screens or tokens touched                                                    |
| `figma-design-review-before-code`            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `frontend-component-development`             | NOT APPLICABLE | no component work in this epic                                                                |
| `frontend-performance-accessibility`         | NOT APPLICABLE | no code; Lighthouse floors recorded as CRM-NFR-5 for the implementation                       |
| `frontend-quality-workflow`                  | EXECUTE        | same evidence as the repository skill                                                         |
| `frontend-testing-workflow`                  | NOT APPLICABLE | no tests written; test plans are in the epics file                                            |
| `github-actions-workflow-authoring`          | EXECUTE        | read for the publish, ci and promote workflow tasks (S18.4)                                   |
| `github-pr-merge-readiness-audit`            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `github-pr-workflow-approval-gate`           | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `graphql-api-hardening`                      | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `host-stack-infrastructure`                  | EXECUTE        | read for the compose, Tilt and local-stack shape (T18.4.5)                                    |
| `husky-pre-commit-bypass`                    | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `integration-singleton-isolation`            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `jest-dom-aria-assertion-pattern`            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `jsdom-mui-mutation-traps`                   | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `lint-rule-pattern-verification`             | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `load-testing`                               | NOT APPLICABLE | no k6 change now; T18.5.3 plans the cutover probe                                             |
| `make-target-maintenance`                    | NOT APPLICABLE | no Makefile change now; new targets and the bats pin are planned in T18.1.7 and T18.4.3       |
| `mui-autocomplete-freesolo-ghost-text`       | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `mutation-gate-barrel-leaf-extraction`       | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `mutation-shard-capacity-growth`             | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `mutation-test-barrel-import-trap`           | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `mutation-testing-stryker-gotchas`           | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `observability-instrumentation`              | NOT APPLICABLE | no telemetry change; flag failure visibility is a story criterion only                        |
| `parser-library-preference`                  | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `performance-budget-calibration`             | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `playwright-mobile-device-lane`              | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `playwright-visual-baseline-grep-title`      | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `pr-batch-merge-validation`                  | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `qlty-eslint-runtime-mismatch`               | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `qlty-local-check-ts-sandbox-false-positive` | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `qlty-transient-build-error`                 | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `quality-standards`                          | EXECUTE        | same evidence as the repository skill                                                         |
| `rca-component-structuring`                  | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `react-ref-callback-cleanup`                 | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `retriggering-ai-reviews`                    | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `review-thread-resolution-workflow`          | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `rsbuild-dev-server-containerized-ci`        | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `shared-module-extraction`                   | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `shell-command-verification-robustness`      | EXECUTE        | informed the container test and asset check design (POSIX sh and Node, no vacuous pass)       |
| `storybook-controlled-components`            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `storybook-dev-host-launch`                  | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `storybook-dev-server-visual-test-staleness` | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `storybook-figma-audit`                      | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `storybook-file-pattern-sync`                | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `storybook-story-authoring`                  | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `storybook-visual-state-nested-props`        | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `stryker-mutation-timeout-regression-alarm`  | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `test-discovery-contract`                    | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `test-naming-and-fixture-clarity`            | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `testing-workflow`                           | NOT APPLICABLE | no tests run for a documentation-only change                                                  |
| `two-colour-focus-ring`                      | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |
| `uri-path-validation-normalization`          | NOT APPLICABLE | no code, test, Storybook, visual, CI-repair or review activity in a planning-only change      |

## Commands run and results

| Command                                                                                                                                                                                                                                                                      | Result                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git checkout -b claude/vilnacrm-sdlc-orchestrator-xcu1qj` from `main` at `cb7b54f`                                                                                                                                                                                          | branch created                                                                                                                                                                                      |
| `prettier --write` (3.8.1 local) then `prettier --check` with the repository's pinned 3.9.10 on `specs/README.md` and the bundle                                                                                                                                             | pass: all files use Prettier code style                                                                                                                                                             |
| `markdownlint` 0.50.1 (the repository's pinned CLI) with `.markdownlint.yaml`, run with an empty ignore file because the repo's `.markdownlintignore` excludes `**/planning-artifacts/`, so `make lint-md` never checks this bundle (earlier rounds wrongly recorded a pass) | 403 findings, all MD013 line length (table rows and a few prose lines); no other rule. Declined, see review round 6                                                                                 |
| `bun scripts/docs/lint-docs.ts references`, `links`, `coverage`, `adr` (the four parts of `make lint-docs`, run directly because `make` needs Docker)                                                                                                                        | pass: all four                                                                                                                                                                                      |
| Check that each existing make target named in the bundle exists in the Makefile                                                                                                                                                                                              | pass for 31 targets; the four new targets are marked new                                                                                                                                            |
| Relative links between the bundle files                                                                                                                                                                                                                                      | pass                                                                                                                                                                                                |
| `make lint`, tests, mutation, Lighthouse                                                                                                                                                                                                                                     | not run: no code changed and `node_modules` and Docker are not installed here                                                                                                                       |
| `npx prettier@3 --check specs/417-k8s-static-web-server` from the repository root after the 2026-12-07 amendment                                                                                                                                                             | pass: all matched files use Prettier code style                                                                                                                                                     |
| `make lint-md`                                                                                                                                                                                                                                                               | not run: the target executes in the dev container and needs Docker, which is unavailable here; the bundle is excluded by `.markdownlintignore` in any case                                          |
| `markdownlint-cli` 0.50.1 with `.markdownlint.yaml` and an empty ignore file on the seven bundle files after the amendment                                                                                                                                                   | 637 findings, all MD013 line length (declined as before); the one MD060 finding was fixed by `prettier --write`                                                                                     |
| `bun scripts/docs/lint-docs.ts references`, `links`, `coverage`, `adr` after the amendment                                                                                                                                                                                   | pass: all four                                                                                                                                                                                      |
| Existing make targets named in the bundle after the amendment                                                                                                                                                                                                                | pass for 33 targets; the eight new ones (`test-image`, `lint-chart`, `test-chart`, `check-asset-parity`, `ci-publish-gate`, `build-verify`, `test-deployed`, `check-deployed-shell`) are marked new |

## Review round (cubic, PR #418)

The cubic bot raised 24 findings. Each was checked against the repository. All 24 were valid in
whole or in part and were fixed in the bundle; none was rejected. Task, story, FR, NFR and day totals
are unchanged (9 stories, 55 tasks, 30 FR, 13 NFR, 25 days).

- Signer binding (CRM-FR-28, T20.2.1, T20.2.3, S20.2 acceptance): cosign must require the ui-toolkit
  release workflow identity and the OIDC issuer `https://token.actions.githubusercontent.com`; a
  wrong-signer fixture was added.
- Runtime settings: CRM-FR-3 and the S18.1 acceptance cover missing and invalid values of all four
  URL settings; CRM-FR-9 also checks `img-src`; research R1 separates the HTML-shell settings from the
  CSP-only avatar origin and states that the notification stream has no fallback.
- Gate wording: CRM-NFR-8 allows `.js`; research R2 item 5 names the `.js` exceptions; research
  sources and the `serve` CMD quote (with `--no-request-logging`) were completed.
- Task text: T18.1.4 names the real rename source and the root `serve.json`; T18.2.3 and the
  grep acceptance exclude the test's own source; T18.3.5 uses a camelCase flag key mapped to the
  relay key; the S18.3 intro no longer claims a missing task; T18.5.1 and the S18.5 acceptance add a
  non-shell `text/html` fixture (also in CRM-FR-25 and architecture).
- CRM-AD-5 and T18.3.6 now name the real transport boundaries (Apollo client in
  `src/modules/user/config/di.ts`, `UserServiceGraphQLClient`, the REST `HttpsClient` repositories)
  and add a caller-listing test; the two files named before hold no Apollo link or `HttpsClient`.
- Brief metrics: loopback origins (`localhost`, `127.0.0.1`, `[::1]`); image read-only root and chart
  `readOnlyRootFilesystem` split.
- PRD section 3 lists S30.6, S9.6 and S3.12.
- Provenance: readiness verdict reads READY WITH CONDITIONS everywhere; the independent review ran as a
  separate reviewer subagent launched by the orchestrator, which also applied its own fixes; the
  checklist total is 56; this file's stage 6 row and hand-offs agree; the make-target check counts 31
  existing targets.
- `specs/README.md` lists the artifact types `research`, `brief`, `readiness` and `run-summary`.

## Review round 2 (cubic, PR #418)

- Epics T20.2.1 and PRD CRM-FR-28 name the exact signer identity, taken from the ui-toolkit plan:
  `https://github.com/VilnaCRM-Org/ui-toolkit/.github/workflows/autorelease.yml@refs/heads/main`.
- Brief G-3 says "no loopback origin", matching its metric and CRM-FR-8.
- Readiness adds condition C-4: the section 6.2 fixes were written by the reviewer that judged them,
  so a reviewer that wrote neither the bundle nor the fixes confirms them before the pull request is
  marked ready. Model names were removed from the reviewer lines.

## Review round 3 (independent C-4 check)

- The C-4 checker confirmed 15 of 16 section 6.2 fixes. M-6 (the per-document flag latch) was not
  carried into the epics and is now fixed: T18.3.3 holds the latch, T18.3.5 limits "unchanged" to
  the hook signature and DI token, the S18.3 acceptance has a re-read case, T18.3.7 lists the latch
  test, T18.3.8 rewrites the "constant for the lifetime of the document" paragraph of
  `docs/feature-flags.md`, and CRM-FR-14 states the latch. Story, task, FR, NFR and day counts are
  unchanged.
- Non-blocking items fixed: one asset-failure rule (not 200, or Content-Type `text/html`) in
  CRM-FR-25, architecture section 8 and the S18.5 acceptance; architecture states both error shapes
  (`is required`, `is invalid`); CRM-NFR-4 now uses the `docker image inspect` size recorded by the
  S18.1 container test (T18.1.7) instead of a `make publish-image` report; the task framing says the
  bundle was pushed as VilnaCRM-Org/crm#418 (draft); T18.1.2 and architecture section 2 both use the
  ENTRYPOINT (init) plus CMD (server) pattern.
- C-4 is not marked met here; the orchestrator does that after the re-check.

## C-4 result

The independent re-check of commit `83c0a68` confirmed M-6 and the follow-ups: C-4 is met. Its two
minor notes were applied: the asset rule is in architecture section 8, and T18.3.8 says that a flag
read during first render keeps its default and that future UI-level flags go through `waitForFlag`.

## Review round 4 (cubic, PR #418)

- Latch scope: CRM-FR-14, CRM-AD-4, T18.3.3, T18.3.4 and T18.3.7 now say the per-document latch
  covers synchronous UI reads only; `waitForFlag` makes a fresh evaluation outside the latch, and a
  new S18.3 acceptance case and test show the user-service transport still goes through after an
  initial default UI read.

## C-4 final check

The independent reviewer re-checked head `4f637ce` and confirmed both late notes and the latch
scope: C-4 is met at `4f637ce`. The readiness C-4 status now names each checked commit.

## Review round 5 (cubic, PR #418)

- CRM-AD-4 now says `isEnabled` evaluates on the first read of a flag in a document and returns that
  latched value afterwards, matching the latch rule.
- T18.3.4 and CRM-AD-4 say `waitForFlag` evaluates at once when the provider is already ready;
  T18.3.7 adds a test for that path.

## C-4 check after round 5

The same independent reviewer checked `git diff 4f637ce b5a1e27` and returned "C-4: MET at
`b5a1e27`": the `isEnabled` latch wording and the `waitForFlag` ready path agree across the PRD,
architecture, epics and readiness; the ready-path test sits inside T18.3.7, so the totals stay 9
stories, 55 tasks, 30 FR, 13 NFR and 25 days; every Files-table hash matched; no model names. The
readiness C-4 status now also names `b5a1e27`.

## Review round 6 (automated review, PR #418)

Each finding was checked against the text and against the crm code. Confirmed in code: the social
sign-in and link paths navigate with `location.replace` (`browser-navigator.ts`,
`social-link-window-navigator.ts`); the compose `prod` service declares only four `APP_CONFIG_*`
variables and no flag; the `ConfirmPasswordReset` route is mocked in
`tests/e2e/modules/user/features/auth/password-reset.spec.ts`; `make test-unit-client` runs in the dev
container; `autorelease.yml` still logs in to GHCR, runs `make publish-image` and attests the image;
the ui-toolkit release `v0.8.0` has only the tarball and its `.sha256` (no signature bundle);
`.markdownlintignore` lists `**/planning-artifacts/`. Totals: 9 stories, 56 tasks (T18.4.10
added; E18 is 44 tasks),
30 FR, 13 NFR, 25 days; the decisions grow from 6 to 7 (CRM-AD-7) and the PRD text of CRM-FR-8,
CRM-FR-16 and CRM-FR-25 is widened without a new requirement id.

| Comment id          | Finding                                                                                | Disposition                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4816832739          | Production loopback origins in runtime-config values (architecture section 4)          | fixed: architecture section 4 item 2 (production rejects `localhost`, `127.0.0.0/8`, `::1` before the CSP render; harness keeps them), T18.2.1, S18.2 acceptance with `127.0.0.2`, PRD CRM-FR-8                                                                                                                                                                                                                                                 |
| 4816832747          | Legacy S3 bundle has no flags endpoint, so the gate would cut user-service calls       | fixed: CRM-AD-5 "Legacy delivery before the cutover": the legacy S3 build runs `node scripts/render-app-config.js <build>/index.html` with the flag env set (a build variable alone does nothing, the in-memory provider reads only the rendered block), released with S18.3; cluster stays gated by the relay. T18.3.5, T18.3.7 (built `index.html` contains `"userServiceK8sExposure":true`), S18.3 acceptance, PRD CRM-FR-16, hand-off below |
| 4816832756          | Compose and Playwright default must have the flag on                                   | fixed: architecture "Local and test runs" (on by default, separate flag-off tests), T18.3.5, T18.3.7                                                                                                                                                                                                                                                                                                                                            |
| 4816832762          | Chunks of already-open documents after the DNS switch                                  | fixed: new CRM-AD-7 (retained hashed assets; the build passes the retained digests as build args, or generates the stage list from `config/retained-assets.json`; retention from end of service, two previous releases minimum, first image seeded from S3), architecture section 8 steps 3 and 4, T18.1.2, T18.5.1, T18.5.3, S18.5 acceptance, PRD CRM-FR-25                                                                                   |
| 4816832766          | Brief line 29 over 100 characters                                                      | declined: `.markdownlintignore` excludes `**/planning-artifacts/`; a table row is not reflowed                                                                                                                                                                                                                                                                                                                                                  |
| 4816832770          | T18.1.1 row over 100 characters                                                        | declined: same reason (the table row keeps its form)                                                                                                                                                                                                                                                                                                                                                                                            |
| 4816832775          | Capability check is a dev-container unit test, binary absent there                     | fixed: T18.1.1 moves the check to the `make test-image` flow (`scripts/ci/check-sws-capabilities.sh`, bats), R§3 checks kept                                                                                                                                                                                                                                                                                                                    |
| 4816832779          | `APP_CONFIG_FLAGS_ENDPOINT` validation sits in S18.1 but the variable arrives in S18.3 | fixed: the S18.1 acceptance case now lists three variables (the flags endpoint is no longer named there); the flags endpoint case lives in S18.3 acceptance and T18.3.1                                                                                                                                                                                                                                                                         |
| 4816832781          | Header lint must reject every loopback origin, such as `127.0.0.2`                     | fixed: S18.2 acceptance (CSP check and renderer case), PRD CRM-FR-8                                                                                                                                                                                                                                                                                                                                                                             |
| 4816832783          | Flag declarations missing in T18.3.5                                                   | fixed: T18.3.5 names `app-config-schema.ts`, `.env.example` and the `prod` service of `docker-compose.test.yml`, drift checks kept                                                                                                                                                                                                                                                                                                              |
| 4816832785          | Social sign-in start and link forwarding bypass the transports                         | fixed: CRM-AD-5, T18.3.6 (files added), T18.3.7 flag-off tests, S18.3 acceptance, PRD CRM-FR-16                                                                                                                                                                                                                                                                                                                                                 |
| 4816832787          | T18.4.6 removes the old image publisher before the org digest exists                   | fixed: T18.4.6 only adds `publish.yml` beside the old steps; the new later task T18.4.10 removes the old steps, `make publish-image` and `push-release-image.sh` once `publish.yml` has published a live image digest                                                                                                                                                                                                                           |
| 4816832790 (first)  | Signature check must be a required PR check, not only scheduled                        | fixed: T20.2.2 (PR check on toolkit pin changes validates the signer; scheduled re-verification kept; making it required is a branch-protection setting, so a maintainer hand-off; the Files cell names both jobs)                                                                                                                                                                                                                              |
| 4816832790 (second) | First pin under verification must be a signed release, not `v0.8.0`                    | fixed: T20.2.2 (first pin is the first signed release of S20.1; coordinated with S20.1)                                                                                                                                                                                                                                                                                                                                                         |
| 4816832793          | PRD line 23 over 100 characters                                                        | declined: `.markdownlintignore` excludes `**/planning-artifacts/`; tables are not reflowed                                                                                                                                                                                                                                                                                                                                                      |
| 4816832796          | Markdownlint result recorded without checking the bundle                               | fixed: the "Commands run" row now says the bundle is excluded by `.markdownlintignore`; a run with an empty ignore file reports 403 MD013 line-length findings and nothing else (the 34 MD060 table-alignment findings of this round were fixed by `prettier --write` 3.9.10); the MD013 findings are declined as above; the ignore file is not edited                                                                                          |

Two items carry a hand-off (see Hand-offs): the legacy build render step and the S3 seed of the retained
assets. The comment 4816832790 carries two findings, so the table has one row for each.

### Round 6 follow-up (independent check)

The independent reviewer returned changes that are now applied: the S18.1 flags-endpoint wording
(the earlier claim was not yet true in the text); the legacy flag now goes through
`scripts/render-app-config.js` run on the built `index.html` (its single argument is the HTML file),
with a test on `"userServiceK8sExposure":true`; the publisher removal is the new task T18.4.10
(56 tasks, E18 44); the readiness markdownlint line is qualified; the brief goal G-3 and its metric
say `127.0.0.0/8`; CRM-AD-7 no longer implies that a Dockerfile reads JSON; T20.2.2 has a maintainer
hand-off for the required check.

A later blocking item: the renderer (`assertKnownFlag`) checks flag names against the keys already in
the shell's `flags` object, not against the `FeatureFlag` type, and `public/index.html` ships
`{ "flags": {} }`. T18.3.5 now declares the flag in four places (the shell, the schema,
`.env.example`, the compose `prod` service) and CRM-AD-5 says the shell declares
`"userServiceK8sExposure": false` from S18.3 on, so the legacy render step and the compose start
work.

## Review round 7 (automated review, PR #418)

Each finding was checked against the text and the repository. No release build exists in this
checkout, so the per-release size in finding 4816885089 is an assumption, labelled as such.
Totals are unchanged: 9 stories, 56 tasks (E18 is 44 tasks), 30 FR, 13 NFR, 25 days, 7 decisions.

| Comment id | Finding                                                                      | Disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4816885077 | Production check matches only `localhost`, not `*.localhost`                 | fixed: architecture section 4 item 2, T18.2.1, S18.2 acceptance (`api.localhost` case), PRD CRM-FR-8, brief goal G-3 and its metric                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 4816885093 | `::1` is not IPv4-mapped; mapped 127/8 (`::ffff:127.0.0.0/104`) not covered  | fixed: wording corrected to `::1` plus `::ffff:127.0.0.0/104` in the same five places; S18.2 acceptance adds `127.0.0.2`, `[::ffff:127.0.0.1]`, `api.localhost`, `localhost` and `[::1]` cases                                                                                                                                                                                                                                                                                                                                                                                                  |
| 4816885089 | CRM-AD-7 mixes gzip with the uncompressed 57 MB budget; retention open-ended | fixed: CRM-AD-7 states uncompressed bytes, an assumed 3 MB per release (to be replaced by the first measured `build/static/`), retention = max(two previous releases, releases inside 7 days of end of service) capped at five previous releases, retained-assets ceiling the smaller of 15 MB and 71.25 MB minus the measured base (15 MB exceeds the 14.25 MB headroom over the 57 MB baseline, and the base size after dropping `serve` is unmeasured); T18.1.2 fails the build above it, T18.1.7 fails above 71.25 MB, retained releases included; PRD CRM-NFR-4 says 71.25 MB uncompressed |
| 4816885095 | Readiness M-5 still says 55 tasks                                            | fixed: M-5 says 56 tasks after T18.4.10 of round 6 (55 before it)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

## Review round 8: capability parity (2026-12-07)

The org plan was amended for capability parity. Each change below was checked against the org text
(`epics.md` E18 and E36, `architecture.md` ADR-27 to ADR-36, `parity-matrix.md` rows `CRM-P-1` to
`CRM-P-57`), against the parity audit of crm and against the crm code. Skill triage is unchanged: the
change is still planning only, and every verdict above stands.

- **Research:** R§6 summarises today's crm-infrastructure (57 capabilities, with evidence), the finding
  that the old pipeline tested a local container and not the deployed site, and the requirement; R§1, R§4
  and R§5 follow decision D3 (b).
- **Brief and PRD:** goals G-11 to G-17; assumptions D-6 to D-9; CRM-FR-31 to CRM-FR-47 (publish gate,
  verify suites, content check, release manifest, prod smoke and probes, nightly, previews, CloudFront
  origin switch, edge integration, header baseline, `www.app`, compression and metrics, alert rules, logs
  and Slack data, dashboards, delivery evidence, runbook); CRM-NFR-14 to CRM-NFR-21; open questions OQ-6 to
  OQ-10. CRM-FR-11, CRM-FR-25, CRM-FR-26 and CRM-NFR-12 were reworded (previews replace sandboxes; origin
  switch; the old distribution is the rollback).
- **Architecture:** section 8 rewritten for the CloudFront origin switch; new sections 9 to 11;
  CRM-AD-8 (verify image, base URL, summary file), CRM-AD-9 (previews), CRM-AD-10 (CloudFront origin
  switch), CRM-AD-11 (delivery signals); CRM-AD-6 and CRM-AD-7 reconciled with ADR-27, ADR-33 and ADR-36;
  risks K-9 to K-16; the summary and risk sections moved to 12 and 13.
- **Epics:** S18.7 to S18.12 added as in the org plan; S18.2, S18.4, S18.5 and S18.6 amended; tasks
  T18.2.8, T18.4.11 and T18.6.5 added; totals and FR coverage updated.
- **Readiness:** section 7 re-runs the check; verdict READY WITH CONDITIONS, new conditions C-5 to C-7.

| Count                  | Before (2026-12-06) | After (2026-12-07) |
| ---------------------- | ------------------- | ------------------ |
| Stories                | 9                   | 15                 |
| Tasks                  | 56                  | 93                 |
| Engineer-days          | 25                  | 38                 |
| CRM-FR                 | 30                  | 47                 |
| CRM-NFR                | 13                  | 21                 |
| Architecture decisions | 7                   | 11                 |
| Risks                  | 8                   | 16                 |
| Goals                  | 10                  | 17                 |
| Open questions         | 5                   | 10                 |

`Given` acceptance criteria per file (lines that start with `- Given`; the bundle writes them in plain
text, as before). Only the epics file holds criteria in that form; the PRD carries its acceptance in a
table column.

| File                                                   | `Given` lines before | `Given` lines after |
| ------------------------------------------------------ | -------------------- | ------------------- |
| `research-417-k8s-static-web-server-2026-12-06.md`     | 0                    | 0                   |
| `brief-417-k8s-static-web-server-2026-12-06.md`        | 0                    | 0                   |
| `prd-417-k8s-static-web-server-2026-12-06.md`          | 0                    | 0                   |
| `architecture-417-k8s-static-web-server-2026-12-06.md` | 0                    | 0                   |
| `epics-417-k8s-static-web-server-2026-12-06.md`        | 27                   | 88                  |
| `readiness-417-k8s-static-web-server-2026-12-06.md`    | 0                    | 0                   |

Not reconciled with the org plan (also readiness section 7.2): N-10 (org S36.4 needs the smoke-rollback
criterion), N-2 (a second, test-only image needs a publish path), N-3 (the preview
demo sign-in setting), N-6 (static-web-server metrics) and N-9 (preview host name, certificate issuer, pull
request image trigger and CORS for preview origins).

### Fix round 1 (2026-12-07, after the independent review)

The review blocked the crm replan; all ten findings were fixed in the bundle.

- Full Mockoon lane added beside the `@deployed` subset (T18.7.9, CRM-FR-32, OQ-9, N-5); subset counted
  and ratcheted.
- `ci-publish-gate` defined as `ci-setup`, `ci-lint`, `check-auth-seed-gate`, `ci-test`; bats task T18.9.4;
  N-1 closed.
- Failed prod smoke aborts and rolls back through a canary analysis step (T18.8.2, CRM-FR-35); N-10 for org
  S36.4.
- Nightly moved from S18.7 to T18.12.5 to remove the cycle with S36.5 (N-11).
- Shell-check rules, TLS certificate assertion, per-Service canary series, preview criterion wording,
  `CRM-P-4` row, shared `quality_target` result and the S36.2 blocker (N-12, N-2).
- Counts now: 15 stories, 93 tasks (E18 81), 38 days; the `- Given` count of the epics file is updated in
  the table above.

## Files

All paths are under `specs/417-k8s-static-web-server/planning-artifacts/`; sha256 below is of the
file as committed, except this file, which cannot hold its own hash.

| File                                                   | Lines | sha256                                                             |
| ------------------------------------------------------ | ----- | ------------------------------------------------------------------ |
| `research-417-k8s-static-web-server-2026-12-06.md`     | 256   | `150c01d18e85fc63e19b82f57ce1a85f1f796656f1c64056067c7bdf759b7a8e` |
| `brief-417-k8s-static-web-server-2026-12-06.md`        | 146   | `588fa37ed181a760a3feb43b6c8bbc1e42771f3441f7e45176665f5b026e6eb4` |
| `prd-417-k8s-static-web-server-2026-12-06.md`          | 125   | `9cfd1716f8fb045b9e0a99a579df8de10c19d807fc135f4d18945eb4779acb39` |
| `architecture-417-k8s-static-web-server-2026-12-06.md` | 578   | `a60ff09a4956c9a9929a3e87ed541648755a8f1ebcf13b974a66513bd3bb37a5` |
| `epics-417-k8s-static-web-server-2026-12-06.md`        | 533   | `6fdc68ee49e3217581c8eb56e899564c81c3b4d867d3808558e5bbe9b1b0290b` |
| `readiness-417-k8s-static-web-server-2026-12-06.md`    | 237   | `d4bca3e24504476636da5a555560a648332a752d0e8587d1e6c93885775f23fc` |

## Hand-offs

- Orchestrator: the independent readiness review is done (readiness section 6). The pull
  request (#418) says "Refs #417", never "Closes #417".
- Epic issue checklist: see the final report of this run.
- Pipeline owner (legacy S3 and CodePipeline build, released with S18.3): after the bundle build run
  `node scripts/render-app-config.js <build>/index.html` with
  `APP_CONFIG_FLAG_USER_SERVICE_K8S_EXPOSURE=true` (CRM-AD-5), and stage the
  `static/` files of the S3 releases inside the retention window for the first image (CRM-AD-7).
- Maintainer (branch protection): add the ui-toolkit signature verification job to the required
  checks (T20.2.2).
- Maintainer (protected configuration, never edited by an agent): `.claude/react-sdlc.yml`,
  `CLAUDE.md` sandbox section, `AGENTS.md` demo-login note, `SECURITY.md`, the Prettier and
  yamlfmt ignore rule for `deploy/chart/templates/**`, repository variables `AWS_REGION` and
  `PROD_AWS_ACCOUNT_ID`.
- Orchestrator: the 2026-12-07 amendment needs an independent review before the pull request is marked
  ready again (readiness condition C-5); the org confirmations of C-6 and C-7 go to the org plan owner.
- Maintainer (code owner): S18.7 to S18.12 touch protected paths (`Dockerfile`, `Verify.Dockerfile`,
  `scripts/`, `config/security-headers.json`, `Makefile`, `.github/workflows/publish.yml` and
  `nightly-deployed.yml`, `docker-compose*.yml`); one protected area per pull request.
- Pipeline owner: keep the CloudFront access logs queryable until T18.10.2 has run (`www.app` check),
  and keep the old distribution unchanged until the end of the soak.
