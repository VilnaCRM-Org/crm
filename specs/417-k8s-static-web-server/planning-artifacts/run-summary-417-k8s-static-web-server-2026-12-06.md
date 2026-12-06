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
no production code, no push, no pull request. Branch `claude/vilnacrm-sdlc-orchestrator-xcu1qj`,
base `origin/main` `cb7b54f`.

## Stages run

| Stage               | Artifact                 | Result                                                                                                                                                                                                                                  |
| ------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 research          | `research-417-...md`     | complete: R§1 current state, R§2 corrections to the org plan, R§3 server facts to confirm, R§4 legacy inventory, R§5 risks                                                                                                              |
| 2 brief             | `brief-417-...md`        | complete: 10 goals, 5 recorded assumptions                                                                                                                                                                                              |
| 3 PRD               | `prd-417-...md`          | complete: 30 CRM-FR, 13 CRM-NFR, 5 open questions answered by assumption                                                                                                                                                                |
| 4 architecture      | `architecture-417-...md` | complete: 6 decisions CRM-AD-1 to CRM-AD-6, 8 risks                                                                                                                                                                                     |
| 5 epics and stories | `epics-417-...md`        | complete: 9 stories, 55 tasks (T18.5.5 added in review), 25 engineer-days                                                                                                                                                               |
| 6 readiness         | `readiness-417-...md`    | CONDITIONAL PASS: author self-review done; the independent Opus review could not be started from this worker (no subagent tool) and is handed to the orchestrator; independent review done: READY WITH CONDITIONS (readiness section 6) |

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

| Command                                                                                                                                                                                       | Result                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `git checkout -b claude/vilnacrm-sdlc-orchestrator-xcu1qj` from `main` at `cb7b54f`                                                                                                           | branch created                                                                |
| `prettier --write` (3.8.1 local) then `prettier --check` with the repository's pinned 3.9.10 on `specs/README.md` and the bundle                                                              | pass: all files use Prettier code style                                       |
| `markdownlint` 0.50.1 (the repository's pinned CLI) with `.markdownlint.yaml` on `specs/README.md` and the bundle, explicit paths (the repo's own `lint-md` ignores `**/planning-artifacts/`) | pass: no findings                                                             |
| `bun scripts/docs/lint-docs.ts references`, `links`, `coverage`, `adr` (the four parts of `make lint-docs`, run directly because `make` needs Docker)                                         | pass: all four                                                                |
| Check that each existing make target named in the bundle exists in the Makefile                                                                                                               | pass for 26 targets; the four new targets are marked new                      |
| Relative links between the bundle files                                                                                                                                                       | pass                                                                          |
| `make lint`, tests, mutation, Lighthouse                                                                                                                                                      | not run: no code changed and `node_modules` and Docker are not installed here |

## Files

All paths are under `specs/417-k8s-static-web-server/planning-artifacts/`; sha256 below is of the
file as committed, except this file, which cannot hold its own hash.

| File                                                   | Lines | sha256                                                             |
| ------------------------------------------------------ | ----- | ------------------------------------------------------------------ |
| `research-417-k8s-static-web-server-2026-12-06.md`     | 141   | `bbf6d832315bbac75d0f365dc00da4d2104c336b02e6d1b3543f8959ced7c57d` |
| `brief-417-k8s-static-web-server-2026-12-06.md`        | 97    | `b128561703ca7af1a7f9769c36d941818d32897d6ae4f46c4cfba1b89977b743` |
| `prd-417-k8s-static-web-server-2026-12-06.md`          | 90    | `9030c3ff9efb3e80c6b05d69829fca33641086ca1e25e0fcbce9c5d9c2110922` |
| `architecture-417-k8s-static-web-server-2026-12-06.md` | 282   | `14a0ab93c78059b16dbd15e096dce3e9f943c656955c14d239c1b2d36b92c5d3` |
| `epics-417-k8s-static-web-server-2026-12-06.md`        | 257   | `57b6fcacb23b8427af7ad3f6027d846a6051ea5fef8962d4653aa3ea4c1f0733` |
| `readiness-417-k8s-static-web-server-2026-12-06.md`    | 159   | `a444fa7c511fc32bf0797e34d3bed4f57a6c40159e23701e75e0c8b39ffce569` |

## Hand-offs

- Orchestrator: run the independent Opus readiness review (checklist in the readiness report,
  section 5), append its verdict, push, and open the pull request. The pull request says
  "Refs #417", never "Closes #417".
- Epic issue checklist: see the final report of this run.
- Maintainer (protected configuration, never edited by an agent): `.claude/react-sdlc.yml`,
  `CLAUDE.md` sandbox section, `AGENTS.md` demo-login note, `SECURITY.md`, the Prettier and
  yamlfmt ignore rule for `deploy/chart/templates/**`, repository variables `AWS_REGION` and
  `PROD_AWS_ACCOUNT_ID`.
