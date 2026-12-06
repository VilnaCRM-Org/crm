---
status: complete
workflowType: implementation-readiness
project_name: crm
date: 2026-12-06
feature: k8s-static-web-server
issue: 417
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/417
verdict: READY WITH CONDITIONS
inputDocuments:
  - specs/417-k8s-static-web-server/planning-artifacts/research-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/brief-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/prd-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/architecture-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/epics-417-k8s-static-web-server-2026-12-06.md
---

# Implementation readiness: crm on Kubernetes (#417)

## Verdict

**READY WITH CONDITIONS.** The bundle is complete and internally consistent. The author had no tool
to start a subagent, so sections 2 to 4 are a **self-review by the author**. The independent review
in section 6 was then run by a separate reviewer subagent launched by the orchestrator.
That reviewer also applied its fixes in this folder, so the fixed findings in section 6.2 are its own
edits. Its verdict and the conditions C-1 to C-4 in section 6.3 govern the plan. Because that reviewer wrote the section 6.2 fixes, condition C-4 asks for a check of those fixes by a reviewer that wrote neither the bundle nor the fixes.

## 1. Document discovery

All five predecessors exist in `specs/417-k8s-static-web-server/planning-artifacts/` and link each
other with relative links that resolve. Names follow the repository convention
`<type>-<spec>-<date>.md`; `research`, `brief`, `prd`, `architecture`, `epics`, `readiness` and
`run-summary` are all present.

## 2. Requirement coverage

| Check                                                                                | Result                                                                                                                                                                             |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every CRM-FR (30) has a story and an acceptance criterion                            | Pass. Table in the epics file, "FR coverage".                                                                                                                                      |
| Every CRM-FR refines an org FR or a strategy section                                 | Pass (PRD column "Refines").                                                                                                                                                       |
| Every CRM-NFR (13) has a named gate                                                  | Pass (PRD column "Check").                                                                                                                                                         |
| Every org story of E18 (S18.1 to S18.6), S28.3, S20.2, S20.3 is expanded             | Pass: 9 stories, 56 tasks (54 by the author; T18.5.5 added by the independent review; T18.4.10 added in review round 6).                                                           |
| Org FRs claimed for crm are covered: FR-22, FR-25, FR-52, FR-60, FR-62, FR-74, FR-75 | Pass. FR-53 (ladder mechanics) is owned by E9 and user-service; crm consumes it.                                                                                                   |
| Every task names files or targets that exist or are marked new                       | Pass. Every existing make target named was checked against the Makefile (see run summary). New targets are marked: `test-image`, `lint-chart`, `test-chart`, `check-asset-parity`. |
| Dependencies on other epics are explicit                                             | Pass (PRD section 3, each story header).                                                                                                                                           |

## 3. Findings of the self-review

| Id  | Severity | Finding                                                                                                                         | Resolution                                                                                                                                                   |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-1 | high     | The org story and strategy 5.5 say "replace GrowthBook"; crm has no GrowthBook, and `FeatureFlag` is `never`.                   | Recorded in research R§2 item 1; S18.3 rewritten; erratum for the org epics file listed in the run summary.                                                  |
| F-2 | high     | The org story S18.4 attaches the SSE criterion to crm's chart; the stream never traverses crm's pods.                           | CRM-AD-6 and CRM-FR-20: crm owns the test, E26 and E17 own the timeout.                                                                                      |
| F-3 | medium   | The org estimate for E18 is 15 days; the repo-level breakdown is 19.                                                            | Variance explained in the epics file: sandbox-code removal, header renderer and profile were not in the org text. Ask E0 to update the tracker.              |
| F-4 | medium   | The org story names a Python helper for the asset check; the repository toolchain is Bun and Node.                              | D-4 and CRM-NFR-8: Node script. Erratum listed.                                                                                                              |
| F-5 | medium   | Several touched paths are CODEOWNERS-protected; `CLAUDE.md`, `SECURITY.md` and `.claude/react-sdlc.yml` also mention sandboxes. | Pull-request slicing in the epics file; T18.2.5 hands the steering and security files to a maintainer.                                                       |
| F-6 | medium   | The static-web-server option names and the existence of a built-in health endpoint are not verified from a running binary here. | R§3 marks them "to be confirmed"; T18.1.1 is a failing-test-first capability check; probes use a static file so the plan does not depend on a health option. |
| F-7 | low      | The flag definition owner (OQ-1) and the QA cohort mechanism (OQ-2) are assumptions.                                            | Recorded in the PRD; both are reversible without changing the architecture.                                                                                  |
| F-8 | low      | The exact JS provider package is not chosen.                                                                                    | By design: S28.3 decides; the plan constrains it to the OFREP evaluate route.                                                                                |
| F-9 | low      | Docs and helm tooling (helm, kubeconform, helm-unittest, tilt) are not installed in the crm dev image.                          | New targets run them in pinned containers like `lint-shell`; listed in T18.4.3.                                                                              |

No finding is blocking for the planning pull request. F-6 is the largest technical unknown and is
retired by the first task of the first story.

## 4. Quality and policy fit

- No task lowers a gate, a coverage threshold, a header floor or a mutation threshold; the
  `config/gate-thresholds.manifest.json` ratchet is respected (T18.5.3 only adds a probe).
- No task edits `AGENTS.md`, `CLAUDE.md` or `.claude/**`; hand-offs to a maintainer are explicit.
- Every new class or file placement defers to `config/class-naming-policy.js`, the architecture
  skill and the dependency-cruiser rules (architecture section 5).
- Commits and pull-request titles use `type(#417): subject`.
- The plan keeps `docs/adr` current: ADR 007 is a task (T18.1.9).

## 5. Checklist for the independent reviewer

1. Re-read the Dockerfile, `scripts/docker-entrypoint.sh`, `scripts/security-headers.js` and
   `config/security-headers.json` and confirm the research table R§1 states them correctly.
2. Confirm the `serve.json` to TOML plan keeps every header and cache class of
   `config/security-headers.json` and drops only the build-time origins in the production profile.
3. Confirm CRM-AD-4 (non-blocking flag init) does not contradict the "constant per document"
   statement in `docs/feature-flags.md`, or that the story updates that statement.
4. Confirm the org correspondence: S18.1 to S18.6, S28.3, S20.2, S20.3 and the FR ids.
5. Confirm no task needs a path the repository forbids an agent to edit without a maintainer.
6. Confirm the readiness verdict and the totals (9 stories, 56 tasks, 30 FR, 13 NFR, 25 days).

Reviewer verdict: recorded in section 6.

## 6. Independent readiness review

- **Reviewer:** independent readiness agent, launched by the orchestrator, not the
  author of the bundle. It also applied the fixes marked "fixed" below in this folder.
- **Date:** 2026-12-06.
- **Inputs:** the six artifacts above; crm at `cb7b54f` (`Dockerfile`, `serve.json`,
  `config/security-headers.json`, `scripts/docker-entrypoint.sh`,
  `scripts/ci/check-security-headers.mjs`,
  `scripts/ci/check-auth-seed-gate.mjs`, `src/config/env/sandbox-demo-session-provider.ts`,
  `src/config/runtime/**`, `docs/feature-flags.md`, `lighthouse/lighthouserc.*.js`,
  `config/performance-budget.json`, `.github/workflows/**`, `.github/CODEOWNERS`, `Makefile`,
  `tests/bats/make-target-coverage.tsv`); org `migration-strategy.md` v1.0 (4.2, 5.5, 10.2),
  `prd.md` and `epics.md` (E18, E20, E28).
- **Commands:** every `make <target>` named in the bundle checked against the `Makefile` (all exist
  except the four marked new); `bun scripts/docs/lint-docs.ts references|links|coverage|adr` (pass);
  Prettier 3.9.10 (pass); markdownlint-cli 0.50.1 is not applied by `make lint-md` because `.markdownlintignore` excludes `**/planning-artifacts/`, and a run with an empty ignore file reports only MD013 line-length findings (declined, run summary round 6).

### 6.1 Checklist answers

1. R§1 is accurate except the CSP row, which omitted `REACT_APP_SENTRY_DSN` from
   `connectSrcFromEnv.build` (M-3, fixed), and `config/serve.json`, which is the in-image copy of
   `serve.json`, not a repository file (m-6, fixed).
2. The TOML plan keeps every header and cache class, but "the same globs" would drop the document
   headers from fallback responses (m-5, fixed); the production profile now drops only the loopback
   build origins (M-3).
3. CRM-AD-4 contradicted the "constant for the lifetime of the document" rule (M-6, fixed: UI reads
   latch, T18.3.8 rewrites the paragraph).
4. Org correspondence holds for S18.1 to S18.6, S20.2, S20.3 and the FR ids, with the gaps M-5, M-7
   and m-3. The author's deviations F-1 (no GrowthBook: verified, `FeatureFlag` is `never`), F-2
   (SSE timeout is FR-25 at the edge and gateway), F-3 (19 against 15 days) and F-4 (Node, not
   Python) are justified and accepted.
5. Protected paths are routed to the code owner; `AGENTS.md` was missing from the steering-file
   hand-off (M-4, fixed). Human-only steps: T18.2.7, T18.4.9, T18.5.5 (added), T18.6.2, T18.6.3.
6. Totals after review: 9 stories, 56 tasks, 30 CRM-FR, 13 CRM-NFR, 25 days.

### 6.2 Findings

| Id   | Severity | Finding                                                                                                                                                                                                                                                         | Disposition                                                                                                        |
| ---- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| M-1  | MAJOR    | The asset-parity check passes on any 200: `serve -s` today, and possibly the new page fallback, answer a missing `/static/*.js` with the shell and 200, so a missing asset would pass.                                                                          | fixed: CRM-FR-25, architecture 8.3 and T18.5.1 count an HTML answer as missing; new fixture and acceptance case.   |
| M-2  | MAJOR    | CRM-FR-5 (404 for a missing path with an extension) is presented as parity but is new behaviour, and was not in the server capability check.                                                                                                                    | fixed: CRM-FR-5 says so; T18.1.1 checks it.                                                                        |
| M-3  | MAJOR    | Dropping all of `connectSrcFromEnv.build` in the production profile also drops `REACT_APP_SENTRY_DSN`, which would block Sentry once a DSN is set; R§1 omitted it.                                                                                              | fixed: R§1, CRM-FR-8 and architecture 4.2 drop only the loopback origins.                                          |
| M-4  | MAJOR    | The T18.2.3 grep test cannot pass while `AGENTS.md`, `CLAUDE.md` and `SECURITY.md` still name `sandbox-crm`; `AGENTS.md`, `src/config/env/README.md` and the integration test were not listed; `check-auth-seed-gate.mjs` must invert, not just change markers. | fixed: shrinking allowlist in T18.2.3, `AGENTS.md` in the T18.2.5 hand-off, T18.2.6 files and gate inversion.      |
| M-5  | MAJOR    | Org S18.5 is human-only (test-zone switch), depends on S3.12 and has a test-zone rehearsal criterion; the crm story had none of these.                                                                                                                          | fixed: T18.5.5 (human), dependency and acceptance added; totals 56 tasks after T18.4.10 of round 6 (55 before it). |
| M-6  | MAJOR    | CRM-AD-4 (value changes when the provider becomes ready) contradicts `docs/feature-flags.md` "constant for the lifetime of the document"; T18.3.8 did not address it.                                                                                           | fixed: UI reads latch per document; T18.3.8 rewrites the paragraph.                                                |
| M-7  | MAJOR    | Org S28.3 (owning repository crm) also holds a Rust provider slice (`cargo test`); the bundle plans only the web slice and names no owner for the Rust slice.                                                                                                   | open: recorded in S28.3 and as run-summary erratum 6; condition C-1.                                               |
| m-1  | MINOR    | The Lighthouse mobile floor is 0.84 (median), not 85.                                                                                                                                                                                                           | fixed: CRM-NFR-5, brief metric.                                                                                    |
| m-2  | MINOR    | Strategy 10.2's 0.12 for crm is GB of memory, not CPU.                                                                                                                                                                                                          | fixed: CRM-NFR-6.                                                                                                  |
| m-3  | MINOR    | CRM-FR-14 refined NFR-18 (rollout p95 analysis), which is unrelated to first paint.                                                                                                                                                                             | fixed: refines FR-52 only.                                                                                         |
| m-4  | MINOR    | Architecture 2 said the `ENTRYPOINT` is the server, while compose needs init then server in one container.                                                                                                                                                      | fixed: default command runs init then `exec`s the server; the chart splits them.                                   |
| m-5  | MINOR    | Request-path globs give the `/index.html` document headers and cache class only to `/index.html`, not to `/` or fallback paths.                                                                                                                                 | fixed: architecture 4.1 requires them on every shell response; T18.1.1 checks it.                                  |
| m-6  | MINOR    | `config/serve.json` is not a repository file.                                                                                                                                                                                                                   | fixed: architecture 4.3, T18.1.4 wording kept with the image path explained in the architecture.                   |
| m-7  | MINOR    | New targets (`test-image`, `lint-chart`, `test-chart`, `check-asset-parity`) and the deleted `publish-image` need rows in `tests/bats/make-target-coverage.tsv`.                                                                                                | fixed: T18.1.7, T18.4.3, T18.4.6, T18.5.2.                                                                         |
| m-8  | MINOR    | CRM-FR-3 covers "missing or invalid" but the acceptance tested only missing.                                                                                                                                                                                    | fixed: invalid flags endpoint case added.                                                                          |
| m-9  | MINOR    | T20.2.1 named only the entry script; the logic is in `scripts/ci/ui-toolkit/`, and `make update-ui-toolkit` runs in the dev container, which needs a pinned cosign.                                                                                             | fixed: files list.                                                                                                 |
| m-10 | MINOR    | `config/performance-budget.json` byte budgets were measured with `serve` gzip; the new server must keep gzip and the notes need updating.                                                                                                                       | fixed: architecture 4.1, T18.1.1, T18.1.9.                                                                         |
| m-11 | MINOR    | T18.1.1 places the binary capability check in `tests/unit/tooling` (Jest), where the binary is absent; it belongs with `test-image`.                                                                                                                            | accepted: S18.1 fixes the placement.                                                                               |
| m-12 | MINOR    | Strategy 4.2 lists `deploy/routes/` and `deploy/chart/sealed/`; the bundle omits them without saying why (no gateway routes, no secrets for a static site).                                                                                                     | accepted.                                                                                                          |
| m-13 | MINOR    | Strategy 5.5 names the GO Feature Flag web provider; the bundle lets S28.3 choose, with the generic OFREP provider as fallback (K-3).                                                                                                                           | accepted: justified deviation, the edge route is the binding constraint.                                           |
| m-14 | MINOR    | The 57 MB image baseline of CRM-NFR-4 could not be re-measured here (no Docker).                                                                                                                                                                                | accepted: S18.1 measures it.                                                                                       |

Counts: 0 BLOCKING, 7 MAJOR (6 fixed, 1 open), 14 MINOR (10 fixed, 4 accepted).

### 6.3 Verdict

**READY WITH CONDITIONS.** No blocking finding. The bundle may be merged as the plan, and stories
start as their org dependencies land (each story header lists them). Conditions:

- **C-1:** E0 names the repository that runs the Rust slice of S28.3 before S28.3 starts (M-7).
- **C-2:** the maintainer hand-offs of T18.2.5 (`AGENTS.md`, `CLAUDE.md`, `SECURITY.md`,
  `.claude/react-sdlc.yml`) land before S18.2 closes, so the T18.2.3 allowlist reaches zero.
- **C-3:** the org errata 1 to 6 in the run summary are filed against the org epics file.
- **C-4:** before the pull request is marked ready, a reviewer that wrote neither the bundle nor the
  section 6.2 fixes confirms each fix. The automated review rounds on the pull request are input to
  that check, not a replacement for it. **Status: met on 2026-12-06.** An independent reviewer that wrote neither the bundle nor any fix
  checked three times: at `38d3909` it confirmed 15 of the 16 section 6.2 fixes and found M-6 missing
  from the stories; at `83c0a68` it confirmed M-6 (T18.3.3, T18.3.5, T18.3.7, T18.3.8 and an S18.3
  acceptance case) and five follow-ups (one asset-check rule, both error shapes, a real image-size
  check for CRM-NFR-4, the run-summary framing, the ENTRYPOINT wording); at `4f637ce` it confirmed its
  two later notes and the latch scope (UI reads only; `waitForFlag` outside the latch); at `b5a1e27` it
  confirmed the round 5 changes (the CRM-AD-4 `isEnabled` latch wording, `waitForFlag` evaluating at
  once when the provider is already ready, the T18.3.7 ready-path test, unchanged totals, the
  Files-table hashes and no model names). Only this status paragraph changed after the last check.
