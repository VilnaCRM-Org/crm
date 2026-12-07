---
status: complete
workflowType: product-brief
stepsCompleted: [1, 2, 3, 4, 5, 6]
project_name: crm
date: 2026-12-07
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
author: 'analyst, autonomous run'
inputDocuments:
  - specs/user-module-microfrontend/planning-artifacts/research-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md
  - docs/adr/007-user-module-federated-remote.md
---

# Product Brief: the user module as a Module Federation remote

Inputs: the [research][research] ("research §N", R1–R11, B1–B12) and the [run summary][run-summary],
whose decisions **D1–D14 bind this brief and override [ADR-007][adr-007]**, which is revised to
match. Decisions this stage took on its own are marked `> Assumption:`.

[research]: ./research-user-module-microfrontend-2026-12-07.md
[run-summary]: ./run-summary-user-module-microfrontend-2026-12-07.md
[adr-007]: ../../../docs/adr/007-user-module-federated-remote.md

## 1. Executive summary

ADR-001 chose Module Federation, the packages are installed, and nothing federates. The user
module (`src/modules/user`: sign-in, sign-up, two-factor, password recovery, e-mail confirmation,
settings, and for now notifications) is compiled into the one CRM bundle, so every change to it is
a shell build and a shell deploy. Issue #419 turns it into a real remote: its own build, its own
release, loaded by the shell at runtime, and in the end its own repository.

This is a platform change with almost no new UI. A person signing in or editing settings must see
no difference. The people it serves are the CRM developers on both sides of the new boundary and
the team lead who deploys the shell and the remote. This pull request carries the ADRs, this
bundle and the implementation, and it **ends with the module built as a federated remote from this
repository**, served under `/remotes/user/<version>/` by the shell image, with the new repository
bootstrapped through a companion pull request (D13). Deleting the module from crm and changing
crm-infrastructure come later and belong to others (D13, D14).

## 2. Problem statement

- **No independent delivery.** The module is 710 files and about 27,000 lines of TypeScript; 396
  of 912 unit files test it (research, summary). A one-line settings fix rebuilds, re-tests and
  redeploys the whole CRM, which is what ADR-001 was approved to avoid.
- **The boundary is lopsided and cyclic.** The shell reaches into the module from 4 source files;
  the module imports **73** distinct shell paths (71 static, 2 dynamic). Two cycles block any
  packaging as-is: `useService` statically imports the shell DI aggregator, which imports the user
  registrars (R1), and `error-parser.ts` imports `ApiError` from the module barrel (R2).
- **The session lives in one feature.** The token store, `ProtectedRoute`, the refresh timer and
  the `session` outlet context guard every protected route of every module, yet sit inside auth,
  mixed with the 2FA status, the recovery-codes banner and the sign-out transport (research §2).
- **The shell assumes one build.** The router is built at module evaluation, 113 of 143 eager
  catalog keys are user keys, the auth chunk groups live in the shell's `rsbuild.config.ts`, and a
  tooling test pins federation **off** (research §4, §5, R6, R8).
- **The auth pages have the least headroom.** `/sign-in` is the heaviest audited page (196 KB
  script, 353 KB total transfer) under a 0.84 mobile performance floor. ADR-007 as written adds
  about three serial requests to it; part B rates the floor **at high risk** (research §7.4, B3).

## 3. Who is affected

| Group                                     | What changes for them                                          |
| ----------------------------------------- | -------------------------------------------------------------- |
| End users (auth, 2FA, recovery, settings) | Nothing visible: same routes, copy, focus, timing              |
| User-module developers                    | Build, test, release alone; import only platform + toolkit     |
| Shell developers                          | Own session core, router and the platform contract             |
| Team lead (deploys)                       | Written infra requirements; a remote bump is a config deploy   |
| Org admin                                 | Creates the empty repository, secrets, branch protection (D11) |

## 4. Goals and success metrics

| KPI    | Measure                                                                     | Target          |
| ------ | --------------------------------------------------------------------------- | --------------- |
| KPI-1  | New remote version ships with no shell rebuild (re-render, upload)          | yes (D6)        |
| KPI-2  | Rollback = re-render to the previous version; versioned paths never deleted | yes (D7)        |
| KPI-3  | `src/modules/user` imports outside itself, platform and toolkit             | 0               |
| KPI-4  | Shell → user-module source imports outside the federation loader            | 0 (now 4)       |
| KPI-5  | Lighthouse performance, the four user URLs (mobile / desktop)               | ≥ 0.84 / ≥ 0.95 |
| KPI-6  | Changes to `config/performance-budget.json` or any Lighthouse floor         | 0               |
| KPI-7  | Remote down: `/`, error pages, 404 render; user routes show the route error | yes (D2)        |
| KPI-8  | Gate thresholds in crm vs new repo (coverage, Stryker, lint, a11y)          | equal           |
| KPI-9  | CSP `script-src` / `connect-src` sources added                              | 0               |
| KPI-10 | Changed visual baselines; new end-user i18n keys                            | 0               |
| KPI-11 | Singleton mismatch fails the composed e2e load before release               | yes (D5, D12)   |
| KPI-12 | Remote image passes its own preloaded-auth seed-gate scan                   | yes (D9)        |

> Assumption: KPI-5's four URLs are the user pages `lighthouse/constants.js` already audits:
> `/sign-in`, `/sign-up`, `/password-recovery` and `/password-reset?token=…`. KPI-8 covers
> coverage 100 %, Stryker `break` 100, and zero for jscpd, ESLint, tsc, dependency-cruiser and
> metrics. KPI-10 lets a remote-load failure reuse the existing `RouteError` copy
> (`reload`/`retry`) rather than add a screen. Gate policies are copied, not packaged, with a sync
> check whose mechanism the architecture picks (Q-B), because D11 says "copied tooling".

## 5. Scope of this pull request

**In:**

- ADR-007 revised to D1–D14, plus any further ADR planning raises; this bundle, through readiness.
- **Carve-out:** notifications move to `src/modules/notifications` and stay in the shell (D8); the
  platform layer is carved out with the DI holder and `ApiError` family inverted into it (D4); the
  session core is split between shell and remote (D3); the 3 `coming-soon` settings sub-routes move
  to the shell (R10).
- **In-repo federation:** the module builds as a remote exposing `./routes` and `./di` (D1); the
  shell router is built synchronously and discovers user routes on navigation (D2); shared
  singletons per D5; `remotes.user` rendered into `app-runtime-config` with a same-origin path
  validator (D6); served under `/remotes/user/<version>/` with 404 for missing files locally (D7).
- **Measurement:** Lighthouse and byte budgets on the federated build before any split (D10).
- **Repository bootstrap:** the new repository created from history with copied tooling, through a
  companion pull request linked from this one (D11); the shell publishes its test-harness image and
  keeps a composed lane against a pinned remote (D12).
- **Handover:** the written crm-infrastructure requirements for the team lead (D14).

**Out:** deleting `src/modules/user` from crm (D13); any crm-infrastructure pull request (D14);
federating other modules or making notifications a remote; RBAC (#114); new end-user features or
visual changes; upstream toolkit fixes tk#191–#199.

## 6. Phases (product level)

1. **Carve-out** under every gate: notifications, platform layer, session split; no visible change.
2. **In-repo federation:** the user module loads as a remote from the shell image; Lighthouse
   proves the floors. If they fail without raising a budget, ADR-007 option C (build-time package)
   replaces federation (D10).
3. **Repository bootstrap:** the companion repository builds, tests and releases the remote
   against the shell's harness image.
4. **Cutover (later, not this PR):** the team lead's infra change, the remote's first production
   release, then a follow-up crm pull request deletes the module.

## 7. Constraints

- **D1–D14 are binding** and override ADR-007; §5 shows where each lands in this pull request.
- **No gate is weakened.** Coverage 100 %, Stryker `break` 100, jscpd / ESLint / tsc / depcruise /
  metrics at zero, Lighthouse floors and every `config/performance-budget.json` value. Gates that
  name the user module are rewritten to the new shape, never loosened or deleted (R8).
- **CSP unchanged:** `script-src 'self'`, no `'unsafe-eval'`, no new origin (D5, D7).
- **Auth paint path:** no tsyringe, Apollo or zod on the eager `/sign-in` path (deferred-DI paint
  path); the MF runtime must fit the ~40 KB gzip eager-entry headroom (research §7.4).
- **Accessibility:** every user-facing route keeps WCAG 2.1 AA and runs in the existing jest-axe,
  route-scan and keyboard lanes, in crm (composed) and in the new repository. A remote-load failure
  renders the accessible route error (`RouteError`: focused `<h1>`, `role="alert"`, homepage link).
- **Dependencies move deliberately:** `@module-federation/runtime` enters `dependencies` (D5 as
  amended by M2), so the ADR drift, licence and production-closure Trivy gates run in this PR and
  must pass unchanged.

## 8. Risks and mitigations

| Risk                                        | Mitigation                                            |
| ------------------------------------------- | ----------------------------------------------------- |
| 0.84 mobile floor vs MF bytes and hops (B3) | D2, `loaded-first`, preload links; measure; D10       |
| Remote outage takes the shell down (B2)     | D2: shell routes never wait; D3: no renewer = refused |
| Two singleton copies split contexts (§7.2)  | D5 list incl. toolkit, `react-hook-form`; e2e gate    |
| Seed dead-code elimination lost (R5)        | D9: seed in shell source; remote image scanned        |
| `serve -s` 200 vs CloudFront 404 (B12)      | D7: local 404 for missing remote files, tested        |
| Gate configs drift between repositories     | sync check on the copies (Q-B); ratchet in both       |
| Stale host `node_modules` (B9)              | reinstall from `bun.lock` before any build            |
| Toolkit cannot take shared seams (R7)       | D4: platform `ui` entry until tk#191–#199 ship        |

## 9. Dependencies

- **Org admin:** create the empty repository, the release App, Codecov and Sentry secrets, branch
  protection and required checks (D11).
- **Team lead:** the crm-infrastructure change from the handover: a `remotes/user/<version>/`
  prefix in both buckets, `/remotes` reserved in `routing.js`, immutable caching, the remote
  deploy pipeline, `APP_CONFIG_REMOTE_USER_ENTRY` forwarding, sandbox, rollback runbook (D7, D14).
- **ui-toolkit upstream:** tk#191–#199 before the platform `ui` entry can shrink (D4).

## 10. Open questions for the PRD and architecture

- Q-A. The names of the new repository and of the platform package.
- Q-B. Copied gate policies: which sync mechanism proves the copies equal (KPI-8)?
- Q-C. How MF 2.9.4 derives `requiredVersion` for tarball-URL and workspace dependencies (B10).
- Q-D. Is pre-seeding the MF snapshot a public API (B11), or do preload links carry the fetch?
- Q-E. Do user `ROUTE_PATHS` live in the remote or the platform, and how is coverage read (R9)?
- Q-F. What the user sees on a singleton version mismatch in production, beyond the route error.
- Q-G. How the remote registers its eager catalog (113 keys) before the first user-route render
  without delaying `/sign-in` (R6).

> Assumption: D1–D14 settle research Q1, Q3, Q4 and Q5 and the issue's deletion question; only
> the items above remain open.
