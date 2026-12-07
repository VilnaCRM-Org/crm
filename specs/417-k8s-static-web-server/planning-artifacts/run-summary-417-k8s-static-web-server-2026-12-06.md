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
no production code. The bundle was later pushed and opened as VilnaCRM-Org/crm#418 (draft).

On 2026-12-07 the product owner required that crm on Kubernetes give the same or better capabilities
than today's crm-infrastructure, and the org plan was amended (decisions P-D1 to P-D10, ADR-27 to
ADR-36, epic E36, stories S18.7 to S18.12). This bundle was extended to match; review round 8 below
records it. File names and front-matter dates are unchanged.

## Stages run

| Stage               | Artifact                 | Result                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 research          | `research-417-...md`     | complete: R§1 current state, R§2 corrections to the org plan, R§3 server facts to confirm, R§4 legacy inventory, R§5 risks, R§6 today's crm-infrastructure capabilities and the same-or-better requirement                                                                                                                                                                                                        |
| 2 brief             | `brief-417-...md`        | complete: 17 goals, 9 recorded assumptions                                                                                                                                                                                                                                                                                                                                                                        |
| 3 PRD               | `prd-417-...md`          | complete: 47 CRM-FR, 21 CRM-NFR, 10 open questions answered by assumption                                                                                                                                                                                                                                                                                                                                         |
| 4 architecture      | `architecture-417-...md` | complete: 11 decisions CRM-AD-1 to CRM-AD-11 (CRM-AD-7 added in review round 6, CRM-AD-8 to CRM-AD-11 on 2026-12-07; K-17 in review round 9), 17 risks                                                                                                                                                                                                                                                            |
| 5 epics and stories | `epics-417-...md`        | complete: 15 stories, 93 tasks (T18.5.5 added in review, T18.4.10 in round 6 (moved to S18.9 as T18.9.5 in round 9), T18.9.1 and T18.9.4 (moved to S18.4 as T18.4.12 and T18.4.13 in round 10), T18.2.8, T18.4.11, T18.6.5 and S18.7 to S18.12 on 2026-12-07), 38 engineer-days                                                                                                                                   |
| 6 readiness         | `readiness-417-...md`    | READY WITH CONDITIONS: author self-review, then an independent review (readiness section 6) by a separate reviewer who did not write the bundle; that reviewer also applied the fixes it lists, so condition C-4 asks for a check by a reviewer who wrote neither the bundle nor the fixes; re-checked on 2026-12-07 (readiness section 7), same verdict with conditions C-5 to C-7 (C-8 added in review round 9) |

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
   second, test-only image that crm builds from its own `Verify.Dockerfile`, so the org workflow needs a
   Dockerfile-path input or named build contexts (readiness N-2).
9. E36 S36.20 T36.20.3 asks for a demo-login seam on the preview host without defining it; crm
   assumes a runtime setting accepted only in preview mode (readiness N-3).
10. E18 S18.7: "every old pipeline test on the deployed origin" needs a `@deployed` subset of the e2e
    and visual specs, and the verify Job also runs the full suites against the `test-harness` build with the
    Mockoon and Apollo mocks, because the old pipeline tested a local container (research R§6.2, readiness N-5).
11. E18 S18.11: a static-web-server metrics endpoint is not verified for the pinned version; the
    fallback is the edge per-host metrics of S36.10 (readiness N-6).
12. E18 S18.5 and S18.7 use the shared asset module and the content check of S18.8, and S18.2's sandbox
    removal follows T18.4.11 of S18.4. The org text lists none of these edges. Adding them keeps the org
    graph acyclic: S18.8 depends on S18.4 and S36.4 only, and S18.4 depends on neither S18.2 nor S18.5.
    S18.4 also waits for S36.1 (the quality target; org S36.1 depends on S6.1 and S8.3 only) and holds
    the `ci-publish-gate` target, so it can publish without S18.9.
13. E36 service rollback and S36.20 routing: the rollback of a frontend deploys a rollback image (image of
    the earlier release plus the own files of the release left), and a canary routes `/static/` to the
    canary Service, with the canary at full replica count; the library chart's `HTTPRoute` and Rollout
    (org S7.8 and S7.2) and the rollback workflow must support both (readiness N-14, N-15).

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
| `npx prettier@3.9.10 --write` then `--check` on the seven bundle files from the repository root after review round 9                                                                                                                                                         | pass: all matched files use Prettier code style                                                                                                                                                     |
| `markdownlint-cli` 0.45.0 with `.markdownlint.yaml` and no ignore file, run from a neutral directory on the seven bundle files after review round 9                                                                                                                          | 694 findings, all MD013 line length (declined as before); no other rule                                                                                                                             |
| `bun scripts/docs/lint-docs.ts references`, `links`, `coverage`, `adr` after review round 9                                                                                                                                                                                  | pass: all four                                                                                                                                                                                      |
| `make lint-md`, `make lint-docs` after review round 9                                                                                                                                                                                                                        | not run: both execute through Docker, which is unavailable here; the four parts of `lint-docs` were run directly, and the bundle is excluded from `make lint-md` by `.markdownlintignore`           |
| `npx prettier@3.9.10 --config /home/user/crm/.prettierrc --write` then `--check` on the seven bundle files after review round 10, run from the scratchpad directory                                                                                                          | pass: all matched files use Prettier code style                                                                                                                                                     |
| `markdownlint-cli` 0.45.0 with `.markdownlint.yaml` and no ignore file on the seven bundle files after review round 10                                                                                                                                                       | 743 findings, all MD013 line length (declined as before); no other rule                                                                                                                             |
| `bun scripts/docs/lint-docs.ts references`, `links`, `coverage`, `adr` after review round 10                                                                                                                                                                                 | pass: all four                                                                                                                                                                                      |
| Story graph check: `Depends on` lines of the org `epics.md` plus the crm edges of the epics file (S18.4 now also after S36.1)                                                                                                                                                | acyclic; no crm story depends on or reaches S0.12 or S0.13                                                                                                                                          |
| Task and count check on the epics file                                                                                                                                                                                                                                       | 93 task rows with unique ids (E18 81; S18.4 12, S18.9 3; S18.1 to S18.6 48, S18.7 to S18.12 33); 104 `- Given` lines                                                                                |
| Grep over the folder for role, model, vendor and review-tool names, manual-publish wording and the old route-host wording                                                                                                                                                    | no match in prose; the branch name appears only in the command row above                                                                                                                            |

## Review round (automated review, PR #418)

The automated review raised 24 findings. Each was checked against the repository. All 24 were valid in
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
  separate reviewer who did not write the bundle, and who also applied its own fixes; the
  checklist total is 56; this file's stage 6 row and hand-offs agree; the make-target check counts 31
  existing targets.
- `specs/README.md` lists the artifact types `research`, `brief`, `readiness` and `run-summary`.

## Review round 2 (automated review, PR #418)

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
- C-4 is not marked met here; the author of the bundle does that after the re-check.

## C-4 result

The independent re-check of commit `83c0a68` confirmed M-6 and the follow-ups: C-4 is met. Its two
minor notes were applied: the asset rule is in architecture section 8, and T18.3.8 says that a flag
read during first render keeps its default and that future UI-level flags go through `waitForFlag`.

## Review round 4 (automated review, PR #418)

- Latch scope: CRM-FR-14, CRM-AD-4, T18.3.3, T18.3.4 and T18.3.7 now say the per-document latch
  covers synchronous UI reads only; `waitForFlag` makes a fresh evaluation outside the latch, and a
  new S18.3 acceptance case and test show the user-service transport still goes through after an
  initial default UI read.

## C-4 final check

The independent reviewer re-checked head `4f637ce` and confirmed both late notes and the latch
scope: C-4 is met at `4f637ce`. The readiness C-4 status now names each checked commit.

## Review round 5 (automated review, PR #418)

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

- Full Mockoon lane added beside the `@deployed` subset (T18.7.9, now T18.7.10, CRM-FR-32, OQ-9, N-5); subset counted
  and ratcheted.
- `ci-publish-gate` defined as `ci-setup`, `ci-lint`, `check-auth-seed-gate`, `ci-test`; bats task T18.9.4 (now T18.4.13);
  N-1 closed.
- Failed prod smoke aborts and rolls back through a canary analysis step (T18.8.2, CRM-FR-35); N-10 for org
  S36.4.
- Nightly moved from S18.7 to T18.12.5 to remove the cycle with S36.5 (N-11).
- Shell-check rules, TLS certificate assertion, per-Service canary series, preview criterion wording,
  `CRM-P-4` row, shared `quality_target` result and the S36.2 blocker (N-12, N-2).
- Counts now: 15 stories, 93 tasks (E18 81), 38 days; the `- Given` count of the epics file is updated in
  the table above (88 here, 99 after review round 9).

## Review round 9 (automated review, PR #418)

The review raised 16 findings. Each was checked against the bundle, the crm code (`docker-compose.test.yml`,
`Dockerfile`, `Makefile`, `config/security-headers.json`, `serve.json`, `tests/e2e/modules/home.spec.ts`) and
the org plan (`epics.md` S18.1 to S18.12, S36.2, S36.4, S36.12, S36.20, S0.12, S0.13; `parity-matrix.md`
"Accepted exceptions"). All 16 were valid and were fixed at the root in every file that states the same
fact; none was rejected. The org decisions cited agree with the org text: P-D7 and ADR-33 (one k3s node;
only P-D7 rows are accepted exceptions), S0.13 (owner sign-off, depends on S0.12, which depends on the
crm stories, so no crm story depends on S0.12 or S0.13).

| Comment id | Finding                                                                        | Disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4821049459 | Rollback after day 14 loses the B-only chunks of an open B document            | fixed: CRM-AD-7 "Rollback direction" (a rollback image per release: image A plus the own files of B; a revert release when the size gate fails; the abort exposure is bounded and recorded as K-17), architecture section 8 item 7, CRM-NFR-7, T18.1.2, T18.1.7, T18.4.6, T18.12.1, T18.12.4 and the S18.12 acceptance (an open B document across the reset); org confirmation N-14, condition C-8                                                                                                                                                                                                    |
| 4821049469 | Copying a whole `static/` carries old assets forward                           | fixed: each image carries `release-assets.json` (its own hashed files); the retained stage copies only the listed files of each selected image (CRM-AD-7 "What is copied", T18.1.2, T18.1.7 fixtures, S18.1 acceptance, CRM-FR-25)                                                                                                                                                                                                                                                                                                                                                                    |
| 4821049480 | stale-if-error text promises that a stale shell loads                          | fixed: CRM-AD-10 calls it best effort (a chunk the edge never fetched needs the origin, and the retained assets sit in the origin image); it is the accepted single-node trade-off P-D7, parity row PM-167, stated in the crm row of S36.44; the owner signature is stored by S0.13 and no crm story depends on it                                                                                                                                                                                                                                                                                    |
| 4821049496 | Full lane: profile, API URL and sidecar address not defined                    | fixed: the lane runs the `test-harness` build with the `harness` profile on `localhost:3001`, no `APP_CONFIG_*` URL, so the API is Mockoon on `localhost:8080` and GraphQL is Apollo on `localhost:4000`; `APP_CONFIG_API_BASE_URL` and `VERIFY_API_URL` feed the deployed subset only (architecture section 9 "The full lane in the Job", T18.7.10, T18.7.1, CRM-FR-32, OQ-9, brief G-12, research R§1 and R§6.2)                                                                                                                                                                                    |
| 4821049503 | Full lane has no authentication on the production image                        | fixed at the cause: the bundle said "production image" wrongly. Today's compose `prod` service builds the `test-harness` target, the only build with the preloaded-auth seed (`docker-compose.test.yml`, `Dockerfile`). The Job runs that build; the seed stays out of production (auth-seed gate); a `@deployed` spec may not import the seed (unit test); no run logs in on the deployed origin (no secret in the Job). Same files, plus readiness N-5 and section 7.1                                                                                                                              |
| 4821049511 | Seven-day retention conflicts with the five-release cap; S18.5 has no boundary | fixed: limits apply in order (two releases always, 7 days, cap of five wins, the byte ceiling fails the build); the guarantee is bounded to retained releases (CRM-AD-7 "Which releases, and which limit wins", T18.1.2, CRM-FR-25, S18.5 acceptance, which lists a release dropped by the cap as not covered)                                                                                                                                                                                                                                                                                        |
| 4821049520 | Sandbox creation removed before previews exist                                 | fixed: T18.2.4 to T18.2.7 (workflows, guide, host branch, variables) wait for T18.4.11 (S18.2 intro, slicing order, T18.2.3 allowlist, CRM-FR-11); S18.2 closes with T18.2.7                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 4821049527 | Publish story dependency cycle (S18.4 against S18.9 and S18.7)                 | fixed in two steps. Round 9: the publish call of the verify image moved to T18.7.1, the `push` trigger to T18.9.2 and T18.4.10 to S18.9 as T18.9.5 (it needs a live digest). Round 10 (the review found it half fixed, because the org workflow fails closed without a quality target): the target and its bats test moved into S18.4 as T18.4.12 and T18.4.13, so T18.4.6 declares `quality_target: ci-publish-gate` and publishes through the gated workflow without S18.9 or S18.7 (acceptance bullets moved with them; architecture section 7; CRM-FR-23 and CRM-FR-31 story columns; erratum 12) |
| 4821049537 | `make test-e2e` and `make test-visual` need `start-prod` and Docker Compose    | fixed: the runner calls `playwright test tests/e2e` and `playwright test tests/visual` directly with `REACT_APP_PROD_CONTAINER_API_URL=http://localhost:3001`; the make targets stay as they are (T18.7.10, architecture section 9)                                                                                                                                                                                                                                                                                                                                                                   |
| 4821049548 | S18.5, S18.7 and S18.8 use each other's asset helper and check                 | fixed: T18.8.1 creates the shared module `scripts/ci/lib/asset-references.mjs`; S18.8 comes first; S18.5 and S18.7 depend on S18.8 (intro lines, slicing order, T18.5.1, readiness 7.1); S18.8 depends on neither, so the story graph is acyclic; erratum 12                                                                                                                                                                                                                                                                                                                                          |
| 4821049555 | CRM-FR-11 acceptance omits the preview demo-login exception                    | fixed: the provider is inert on a non-development host unless the setting of CRM-FR-37 is on (`APP_CONFIG_DEMO_LOGIN` with `APP_CONFIG_PREVIEW`)                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 4821049561 | Asset check misses lazy chunks that no `index.html` names                      | fixed: the check reads the complete asset list of every release (`release-assets.json`, or the staged listing for an S3 release) and also the `index.html` references (CRM-FR-25, architecture section 8 item 3, T18.5.1, T18.8.1, S18.5 acceptance)                                                                                                                                                                                                                                                                                                                                                  |
| 4821049571 | Shell and manifest can come from different revisions in a canary split         | fixed: every run binds to one Service address (canary Service in the canary step, stable Service after sync; `VERIFY_SERVICE_URL` for the verify Job); split fixture, render test and S18.8 acceptance (CRM-FR-33, T18.8.2, T18.8.4, architecture section 9); round 10 binds the browser and k6 suites of the verify Job to the canary revision too (canary-only host, T18.7.7)                                                                                                                                                                                                                       |
| 4821049578 | Canary smoke can mix two releases and roll back a healthy canary               | fixed: the canary analysis step uses the canary Service, never the route host (CRM-FR-35, T18.8.2, S18.8 acceptance with a render test); probes compare no hash; during a canary their asset request goes to the canary Service through the second route (T18.8.3, CRM-NFR-7; reworded in round 10)                                                                                                                                                                                                                                                                                                   |
| 4821049584 | A canary document can request a chunk from a stable pod                        | fixed: CRM-NFR-7 and CRM-AD-7 "Canary direction": `/static/` goes to the canary Service through a second `HTTPRoute`, so every asset request reaches the newer image, which holds the stable release's assets; T18.4.2, S18.4 acceptance, continuity test in T18.11.5; the other option (no canary traffic until stable serves the assets) is impossible, an older image cannot hold newer files; N-15 (round 10: the second route lists the same hostnames as the first, the canary runs at full replica count and aborts on the first 5xx of `/static/`, and N-15 names org S7.8 and S7.2)          |
| 4821049592 | CSP origin inventory mixes `connect-src` and `img-src`                         | fixed: research R1 CSP row (both origins in `connect-src`, only `:8080` in `img-src` from `imgSrcFromEnv.build`) and architecture section 4 item 2, checked against `serve.json` and `config/security-headers.json`                                                                                                                                                                                                                                                                                                                                                                                   |

| Count                                     | Before round 9           | After round 9            |
| ----------------------------------------- | ------------------------ | ------------------------ |
| Stories                                   | 15                       | 15                       |
| Tasks (E18 81 before and after)           | 93                       | 93                       |
| Tasks in S18.1 to S18.6 / S18.7 to S18.12 | 47 / 34                  | 46 / 35                  |
| Engineer-days                             | 38                       | 38                       |
| CRM-FR / CRM-NFR                          | 47 / 21                  | 47 / 21                  |
| Architecture decisions                    | 11                       | 11                       |
| Risks                                     | 16                       | 17 (K-17)                |
| Readiness findings / conditions           | N-1 to N-13 / C-5 to C-7 | N-1 to N-15 / C-5 to C-8 |
| `- Given` lines in the epics file         | 88                       | 99                       |

T18.4.10 moved to S18.9 as T18.9.5 (its id is not reused) and no task was added, so the totals hold. No
story days changed. Also corrected in this round: the prose that named the agent role, and the review tool in the
headings of review rounds 1, 2, 4 and 5, now read neutrally (the branch name is unchanged).

## Review round 10 (independent review of round 9 fixes)

A separate reviewer, who wrote neither the bundle nor the round 9 fixes, blocked the round 9 result with
nine items; a re-review of the round 10 fixes then added items 10 to 12. Each was checked against the org plan (`epics.md` S7.2, S7.8, S36.1, S36.2; `architecture.md`
ADR-32 and decision P-D6, which keep the canary-in-test model with a pre-promotion Job analysis, not
blue-green) and against the crm repository (`Dockerfile`, `Mockoon.Dockerfile`, `Apollo.Dockerfile`,
`tests/load/dockerfile`, `docker-compose.test.yml`, `Makefile`). All nine were valid and were fixed in every
file that states the same fact; the uncommitted edits of round 9 were kept.

| Item           | Finding                                                                                                                                                                                                                                                                                                 | Disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (4821049527) | The publish cycle was half fixed: S18.4 said it publishes with no quality target, but T18.4.6 says the org workflow fails closed without a quality target (org S36.1 agrees), so the preview acceptance of S18.4 could not pass before S18.9, which depends on S18.4                                    | fixed: T18.9.1 (the `ci-publish-gate` target) became T18.4.12 and T18.9.4 (its bats test) became T18.4.13, so both land inside S18.4; S18.4 also depends on S36.1; T18.4.6 declares `quality_target: ci-publish-gate` and starts with `workflow_dispatch` only; S18.9 keeps the `push` trigger (T18.9.2), the failure tests (T18.9.3) and T18.9.5 (moved from T18.4.10); the two acceptance bullets (declaration lists four steps, bats test fails) moved to S18.4; every manual-publish wording removed (epics S18.4 intro, T18.4.6 and slicing paragraph, architecture section 7 row, readiness 7.1, round 9 row 4821049527); ids T18.4.10, T18.9.1, T18.9.4 are not reused; CRM-FR-31 story column S18.4 and S18.9, FR coverage, brief and research rows; story graph re-checked                                                                                                                   |
| 2              | The browser suites used `VERIFY_BASE_URL`, the weighted route host, which in the test canary can reach the stable release, so the analysis could gate the wrong revision                                                                                                                                | fixed: every suite of the verify Job is bound to the canary revision: `VERIFY_BASE_URL` is a canary-only host (a third `HTTPRoute`, test values only, canary Service as its only backend, so the edge and its rule set are still exercised), `VERIFY_SERVICE_URL` stays the canary Service for the content check; a render test fails on the route host; acceptance bullet for a 50 per cent canary; nightly and reruns see one release because outside a canary both Services select the same pods; the canary-only host is the single-label name `app-canary.vilnacrmtest.com` with its own record (org S3.7) and HTTP-01 certificate (org S3.2), no wildcard (see item 10), and the fallback is stated (architecture section 9 "The base URL", T18.7.2, T18.7.7, PRD CRM-FR-32). T18.11.5 and CRM-NFR-7 still hold under canary-in-test: the continuity test now also reads the series per Service |
| 3              | The verify Job lacked fail-closed fields                                                                                                                                                                                                                                                                | fixed: T18.7.7 and its acceptance set `restartPolicy: Never`, `backoffLimit: 0` and `activeDeadlineSeconds`; a missed deadline counts as failure (org S36.2). Decision: one deadline covers the whole runner, the full lane (T18.7.10) included (assumption 3600 seconds, was 1800; CRM-NFR-16 60 minutes), and the runner's own total deadline is 120 seconds lower so that `summary.json` records `timeout` first; the lane was not split. A seeded deadline failure joins T18.7.8                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 4              | The second `HTTPRoute` (`/static/` to the canary) has an exposure that was not stated                                                                                                                                                                                                                   | fixed: from the first canary step every `/static/` request, stable documents included, is served by canary pods (CRM-AD-7 "Exposure and capacity", K-17, PRD CRM-NFR-7, runbook T18.12.1); capacity rule: `setCanaryScale` to the full replica count of the stable set, pinned by a render test (T18.4.2, S18.4 acceptance); abort rule: a metric on the 5xx of `/static/` on the canary Service series with `failureLimit: 0` (T18.11.2, S18.11 acceptance), and the route has its own name so the series separates it; the second route lists the same hostnames as the first (`app`, `app-k8s`, the edge origin host), with an acceptance bullet. K-17 was extended, so the risk count stays 17                                                                                                                                                                                                    |
| 5              | N-15 named the wrong org story                                                                                                                                                                                                                                                                          | fixed: the `HTTPRoute` and the Rollout of the library chart are org S7.8 and S7.2, not S7.4 (architecture CRM-AD-7, readiness N-15 and condition C-8, erratum 13, hand-offs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 6              | `Verify.Dockerfile` cannot `COPY --from` a stage of another Dockerfile; `Mockoon.Dockerfile` has no named stage; `build-test-harness` lives in `Dockerfile`                                                                                                                                             | fixed: `Verify.Dockerfile` is self-contained and redeclares the stages it needs (`base` and `build-test-harness` of `Dockerfile`, the `sws-tools` release, the `builder` of `Apollo.Dockerfile`, the k6 `builder` of `tests/load/dockerfile`); Mockoon is Alpine and the Playwright base is Ubuntu, so the CLI is installed in the verify image at the pinned version, not copied; a bats test compares the pins of the redeclared stages with their sources (T18.7.1). The publish call names `dockerfile: Verify.Dockerfile`, not a target of the production `Dockerfile` (architecture section 9, PRD OQ-10, K-9, N-2, condition C-6, erratum 8); a Dockerfile-path input, or BuildKit named build contexts, is raised as an item of org S36.2                                                                                                                                                     |
| 7              | Stale probe text said the entry-asset request is served by either revision during a canary                                                                                                                                                                                                              | fixed: T18.8.3 and CRM-FR-35 now say every `/static/` request, the probe's entry asset included, reaches the canary Service through the second route, while `/` and the manifest keep the weighted split                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 8              | Wording in the run summary                                                                                                                                                                                                                                                                              | fixed: the stages row now says a separate reviewer who did not write the bundle, and that condition C-4 asks for a check by a reviewer who wrote neither the bundle nor the fixes (the reviewer of readiness section 6 also applied its own fixes, so the two statements are kept apart); the branch name is only in the command row of "Commands run"; the final grep over the folder finds no role, model, vendor or review-tool names in prose                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 9              | Id reuse: T18.12.5 "was T18.7.9", but T18.7.9 was now the full lane                                                                                                                                                                                                                                     | fixed: the full lane is T18.7.10 (architecture section 9, T18.7.1, T18.7.2, PRD OQ-9, readiness N-5 and 7.1, round 9 and fix round 1 rows); T18.7.9 stays unused, as the retired nightly task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 10             | Blocking, introduced by item 2: `canary.<test host>` became `canary.app.vilnacrmtest.com`, two labels below the zone, which neither `*.vilnacrmtest.com` nor the preview pattern covers; the preview issuer is undecided and HTTP-01 cannot issue a wildcard; no task created the record or certificate | fixed: one fixed single-label name, `app-canary.vilnacrmtest.com`, with its own DNS record (org S3.7, static A records) and an HTTP-01 certificate for that single name (org S3.2), both asked as hand-offs in T18.7.7 and in the run-summary hand-offs; no wildcard assumed; the fallback to the canary Service address is kept until both exist (architecture section 9 "The base URL", T18.7.2, T18.7.7)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 11             | During a prod canary `setCanaryScale` doubles the crm pods from 2 to 4                                                                                                                                                                                                                                  | fixed: CRM-AD-7 "Exposure and capacity" and PRD CRM-NFR-6 say the memory budget (about 0.12 GB for two replicas) is exceeded for the length of the canary; accepted and recorded beside the quota check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 12             | The Rollout could time out while the verify Job is within its own deadline                                                                                                                                                                                                                              | fixed: T18.7.7 requires the `progressDeadlineSeconds` and the abort setting of the Rollout to exceed the Job's `activeDeadlineSeconds`, pinned by a render test; an item of org S36.2 if the library chart owns the setting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

| Count                                     | Before round 10          | After round 10           |
| ----------------------------------------- | ------------------------ | ------------------------ |
| Stories                                   | 15                       | 15                       |
| Tasks (E18 81 before and after)           | 93                       | 93                       |
| Tasks in S18.1 to S18.6 / S18.7 to S18.12 | 46 / 35                  | 48 / 33                  |
| Tasks in S18.4 / S18.9                    | 10 / 5                   | 12 / 3                   |
| Engineer-days                             | 38                       | 38                       |
| CRM-FR / CRM-NFR                          | 47 / 21                  | 47 / 21                  |
| Architecture decisions                    | 11                       | 11                       |
| Risks                                     | 17                       | 17 (K-17 extended)       |
| Readiness findings / conditions           | N-1 to N-15 / C-5 to C-8 | N-1 to N-15 / C-5 to C-8 |
| `- Given` lines in the epics file         | 99                       | 104                      |

T18.9.1 and T18.9.4 moved to S18.4 as T18.4.12 and T18.4.13 and the full lane became T18.7.10, so no task
was added or removed and the totals hold; no story days changed (the two moved tasks are small and S18.9
keeps its two days for the trigger, the failure tests and the publisher removal). The five new `- Given`
lines: second route hostnames and canary scale (S18.4), Job fields and canary binding (S18.7), and the
`/static/` abort (S18.11). The story graph (org dependencies plus the crm edges, S18.4 now also after
S36.1) is acyclic and no crm story depends on S0.12 or S0.13.

## Review round 11 (automated review, PR #418)

The review raised two findings at 1bf9679. Both were valid and were fixed.

| Comment id             | Finding                                                                                                                                                                            | Disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4821298902             | The retained-release parity check cannot enumerate the retained releases: each image exposes only its own `release-assets.json`, so a missing older lazy chunk could go undetected | fixed: the retained-assets stage also writes `release-retained.json` (one entry per retained release: id, end of service and that release's own file list, copied from its `release-assets.json`); it is served with the `no-cache` class and the baseline headers and holds only file names and sizes of assets that are served anyway; `check-asset-parity.mjs` iterates every entry; the build fails when a release named in `config/retained-assets.json` and not dropped by the cap has no entry (CRM-AD-7 "The index of retained releases", architecture section 8 item 3, CRM-FR-25, T18.1.2, T18.1.8, T18.5.1, T18.8.1, S18.1 and S18.5 acceptance; fixture: a retained release whose listed lazy chunk is missing fails and is named) |
| 4821298908             | The historical parity-amendment tables carried round 9 counts: `Given` lines 99 where the snapshot was 88                                                                          | fixed: 88 restored; the same overwrite was found and restored in the risks row of the amendment table (16 at that snapshot, 17 after round 9); the other snapshot tables were compared with the previous commit and are unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 4821298902 (follow-up) | (superseded in round 12) The `rollback` image inherits A's stale `release-retained.json`, which does not list B                                                                    | fixed: the `rollback` target rewrites the index to A's entries plus one for B (id, end of service set to the rollback time, B's file list from `release-assets.json`); the cap applies (a sixth release drops the oldest and the build log names it); the missing-entry build guard applies; rule in CRM-AD-7 "Rollback direction" and CRM-FR-25; T18.1.7 fixture: the rollback image of B over A lists B and a missing B-only chunk fails the check                                                                                                                                                                                                                                                                                           |
| 4821298902 (follow-up) | `release-assets.json` has no cache class although the checker reads it, also through the new distribution                                                                          | fixed: `release-assets.json` is `no-cache`, like `release-retained.json` and the manifest (CRM-AD-7, T18.1.8, architecture manifest paragraph)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

| Count                                           | Before round 11 | After round 11 |
| ----------------------------------------------- | --------------- | -------------- |
| Tasks, stories, days, FR, NFR, decisions, risks | unchanged       | unchanged      |
| `- Given` lines in the epics file               | 104             | 105            |

## Review round 12 (automated review, PR #418)

The review raised two findings. Both were valid and were fixed.

| Comment id | Finding                                                                                                                                                        | Disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4822329789 | The `rollback` image is built at the publish of B, so "end of service set to the rollback time" names a time that does not exist yet                           | fixed: the rollback target writes B's entry with a provisional end of service equal to the build time of the `rollback` image, recorded as provisional in the entry; it is safe because B is the newest previous release in that index, so rule (1) keeps it whatever its timestamp, the 7-day window only decides releases beyond the newest two, and the cap counts releases and ignores timestamps; the next publish rebuilds the index from `config/retained-assets.json` with the real end of service of B, which is the commit time of the `deploy/prod` commit that replaced it (a rollback commit included), read from the `deploy/prod` history by the publish workflow; crm reads the source and its meaning depends on the write rules that CRM-AD-7 now states for `deploy/prod` (every promotion and rollback a new commit, history never rewritten, a promotion undone by a revert ignored so an aborted canary takes no retention slot, commit time earlier than the end of the Rollout by at most the canary length, accepted), and release identity (each release counts once by its release id; a rollback commit makes A current again from the rollback image, and the rollback image digest is never a release; end of service is the commit time of the commit that most recently replaced the release); the rollback image named in architecture section 8 item 7, T18.12.4 and the S18.12 `Given` is the one recorded beside B's digest in `release.yaml` (image A plus B's files), and the base of the rollback image of C is the release served when C is promoted, with `service-promote.yml` refusing a promotion whose recorded base is not the served release (recovery: publish C again); readiness N-14 and C-8 ask the org plan to confirm these for `service-promote.yml` and `service-rollback.yml`; the rule is stated once in CRM-AD-7 "Which releases, and which limit wins" (architecture CRM-AD-7 "Rollback direction", PRD CRM-FR-25, epics T18.1.2 derivation step with its four fixtures, the T18.1.7 fixture and the rollback-commit wording of S18.12 and architecture section 8 item 7) |
| 4822329812 | `release-retained.json` is said to be "never held by a cache past a release" because it is `no-cache`, but `no-cache` allows storage and requires revalidation | fixed: reworded to say that `no-cache` lets a cache store the file but requires revalidation with the origin before every reuse, so no cache serves a copy from an earlier release without revalidating (architecture CRM-AD-7 index paragraph); the other `no-cache` mentions in the bundle name only the cache class and make no never-stored claim, so they are unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

| Count                                           | Before round 12 | After round 12 |
| ----------------------------------------------- | --------------- | -------------- |
| Tasks, stories, days, FR, NFR, decisions, risks | unchanged       | unchanged      |
| `- Given` lines in the epics file               | 105             | 105            |

## Review round 13 (automated review, PR #418)

The review raised two findings. Both were valid and were fixed.

| Comment id | Finding                                                                                                                                                                                                          | Disposition                                                                                                                                                                                                                                                                                       |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4822804799 | The promotion guard compares only the release id of the rollback base, but release A can be served from a rollback image with another digest, so a later rollback could lose the files of the release being left | fixed: `release.yaml` records the exact digest of the base (A's digest, or the rollback image while one serves), and `service-promote.yml` refuses the promotion when that digest is not the digest `deploy/prod` serves (CRM-AD-7 "Rollback direction", readiness N-14 and C-8, T18.1.2 fixture) |
| 4822804807 | "Never served" is wrong for an aborted canary, whose pods did serve traffic (K-17)                                                                                                                               | fixed: CRM-AD-7 now says that release never became the promoted release, which is the property the retention rule uses                                                                                                                                                                            |

| Count                                           | Before round 13 | After round 13 |
| ----------------------------------------------- | --------------- | -------------- |
| Tasks, stories, days, FR, NFR, decisions, risks | unchanged       | unchanged      |
| `- Given` lines in the epics file               | 105             | 105            |

## Files

All paths are under `specs/417-k8s-static-web-server/planning-artifacts/`; sha256 below is of the
file as committed, except this file, which cannot hold its own hash.

| File                                                   | Lines | sha256                                                             |
| ------------------------------------------------------ | ----- | ------------------------------------------------------------------ |
| `research-417-k8s-static-web-server-2026-12-06.md`     | 258   | `16c53ddde9f068a3122b2b714ddc01d9fb61e1cce03ac3c7be8f9bee2fee80dc` |
| `brief-417-k8s-static-web-server-2026-12-06.md`        | 147   | `3ef365a94da46ca3e7fdd04bd10b7b10c82efedf737b301bfad80afbcab8a1f1` |
| `prd-417-k8s-static-web-server-2026-12-06.md`          | 125   | `1b507c3a7e1f22de013b3a86ea094e2a9009cd6003281f538221eb811ec08d0c` |
| `architecture-417-k8s-static-web-server-2026-12-06.md` | 741   | `e39a4ff3136567502f1d703ad4d6ec59f9139cf268e6f38639ca05211b777016` |
| `epics-417-k8s-static-web-server-2026-12-06.md`        | 598   | `dc214260a32a50db4f7023c384286a0731d30aded9c5740bb76be01b3d89f4b1` |
| `readiness-417-k8s-static-web-server-2026-12-06.md`    | 243   | `d593c98bfd2660702a824d87b08601aa7e16c4890ba40ede277ec2abe20dce5e` |

## Hand-offs

- Author: the independent readiness review is done (readiness section 6). The pull
  request (#418) says "Refs #417", never "Closes #417".
- Epic issue checklist: see the final report of this run.
- Pipeline owner (legacy S3 and CodePipeline build, released with S18.3): after the bundle build run
  `node scripts/render-app-config.js <build>/index.html` with
  `APP_CONFIG_FLAG_USER_SERVICE_K8S_EXPOSURE=true` (CRM-AD-5), and stage the
  `static/` files of the S3 releases inside the retention window for the first image, with the
  `release-assets.json` of each (CRM-AD-7).
- Maintainer (branch protection): add the ui-toolkit signature verification job to the required
  checks (T20.2.2).
- Maintainer (protected configuration, never edited by an agent): `.claude/react-sdlc.yml`,
  `CLAUDE.md` sandbox section, `AGENTS.md` demo-login note, `SECURITY.md`, the Prettier and
  yamlfmt ignore rule for `deploy/chart/templates/**`, repository variables `AWS_REGION` and
  `PROD_AWS_ACCOUNT_ID`.
- Author: the 2026-12-07 amendment needs an independent review before the pull request is marked
  ready again (readiness condition C-5); the org confirmations of C-6 and C-7 go to the org plan owner.
- Maintainer (code owner): S18.7 to S18.12 touch protected paths (`Dockerfile`, `Verify.Dockerfile`,
  `scripts/`, `config/security-headers.json`, `Makefile`, `.github/workflows/publish.yml` and
  `nightly-deployed.yml`, `docker-compose*.yml`); one protected area per pull request.
- Pipeline owner: keep the CloudFront access logs queryable until T18.10.2 has run (`www.app` check),
  and keep the old distribution unchanged until the end of the soak.
- Org plan owner: confirm that the rollback workflow deploys the rollback image and that the library chart
  (org S7.8 `HTTPRoute`, S7.2 Rollout steps) or the crm template renders the `/static/` route to the
  canary Service with the canary at full replica count (readiness N-14, N-15, condition C-8).
- Org plan owner (S36.2): the publish workflow takes a Dockerfile path for the second, verify call (or
  BuildKit named build contexts) (readiness N-2, condition C-6).
- Org plan owner (S3.7 and S3.2): create the DNS record `app-canary.vilnacrmtest.com` in the test zone
  (S3.7) and issue an HTTP-01 certificate for that single name (S3.2); no wildcard is assumed, because
  the name would otherwise sit under `app.` and HTTP-01 cannot issue a wildcard. Until both exist the
  verify Job uses the canary Service address (architecture section 9, T18.7.7).
