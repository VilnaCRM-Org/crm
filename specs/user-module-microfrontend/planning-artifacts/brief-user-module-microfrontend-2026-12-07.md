---
status: complete
workflowType: product-brief
stepsCompleted: [1, 2, 3, 4, 5, 6]
project_name: crm
date: 2026-12-07
revised: 2026-12-09
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
author: 'analyst, autonomous run'
inputDocuments:
  - specs/user-module-microfrontend/planning-artifacts/research-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md
  - docs/adr/007-user-module-federated-remote.md
  - docs/adr/008-platform-module-package.md
---

# Product Brief: the user module as a Module Federation remote

Inputs: the [research][research] ("research §N", R1–R11, B1–B12) and the [run summary][run-summary].
Its decisions **D1–D14, as amended by the owner's O1–O4 and the re-plan decisions RP-1–RP-19,
bind this brief and override [ADR-007][adr-007] and [ADR-008][adr-008]**, which are revised to
match. Decisions this stage took on its own are marked `> Assumption:`.

[research]: ./research-user-module-microfrontend-2026-12-07.md
[run-summary]: ./run-summary-user-module-microfrontend-2026-12-07.md
[adr-007]: ../../../docs/adr/007-user-module-federated-remote.md
[adr-008]: ../../../docs/adr/008-platform-module-package.md

**Revision, 2026-12-08.** The owner (@kravalg) reviewed the plan. His decisions O1–O4 win over
D4, D7, D8, D11, D14 and the path text of M1 where they conflict (run summary, "Owner review,
2026-12-08 (re-plan)"). This revision applies them:

- **O1, O2.** Notifications do not go with the user module. They become their own crm module,
  `src/modules/notifications`, and stay in crm (RP-1, RP-2). No notifications path reaches
  `user-module` or `platform-module`, in code or in history (RP-5).
- **O3.** ADR-008 takes option 4. The platform moves to its own repository,
  `VilnaCRM-Org/platform-module`, and cuts its first release before the user module is federated
  (RP-6). crm installs it by release URL, and no crm release carries a platform tarball (RP-7).
  Its version line starts at 0.1.0 and stays on 0.x until the owner declares its API stable
  (O7, which reverses RP-9). Every extracted repository and package is named `<name>-module`
  (O6, which supersedes O5's names).
- **O4.** No Module Federation work on the AWS stack. crm's static-web-server pods on Kubernetes
  serve the remote (RP-11). crm-infrastructure#62, rewritten in place for Kubernetes and linked as
  a sub-issue of #417 (E18), replaces the AWS hand-off (RP-18). RP-11 supersedes D7, and RP-18
  supersedes D14.

## 1. Executive summary

ADR-001 chose Module Federation, the packages are installed, and nothing federates. The user
module (`src/modules/user`: sign-in, sign-up, two-factor, password recovery, e-mail confirmation
and settings) is compiled into the one CRM bundle, so every change to it is a shell build and a
shell deploy. Issue #419 turns it into a real remote: its own build, its own release, loaded by
the shell at runtime, and in the end its own repository. The notifications feature sits in the
same folder today, but it is not part of the move: it leaves first, for its own crm module (O1,
O2).

This is a platform change with almost no new UI. A person signing in or editing settings must see
no difference. The people it serves are the CRM developers on both sides of the new boundary and
the team lead who implements the Kubernetes serving. This pull request carries the ADRs, this
bundle and the implementation. It ends with:

- the platform in its own repository, `VilnaCRM-Org/platform-module`, released there and installed
  by crm (O3, RP-6);
- the user module built as a federated remote from this repository, served under
  `/remotes/user/<version>/` by the shell image (D13);
- the `user-module` repository bootstrapped through a companion pull request (D11).

Deleting the module from crm (D13) and the Kubernetes serving work of crm-infrastructure#62
(rewritten for Kubernetes, a sub-issue of #417; RP-16, RP-18) come later and belong to others.

## 2. Problem statement

- **No independent delivery.** Without notifications, the module is 662 files and about 25,300
  lines of TypeScript, and 362 of 912 unit test files test it. That is the research census (710
  files, 26,966 lines, 396 unit test files) less the notifications feature (48 files, 1,662 lines,
  34 unit test files), recounted with `find` on 2026-12-08. A one-line settings fix rebuilds,
  re-tests and redeploys the whole CRM, which is what ADR-001 was approved to avoid.
- **The boundary is lopsided and cyclic.** The shell reaches into the module from 4 source files;
  the module imports **73** distinct shell paths (71 static, 2 dynamic). Seven of them are imported
  only by notifications (research §1 rows where all importers are notifications). Two cycles block
  any packaging as-is: `useService` statically imports the shell DI aggregator, which imports the
  user registrars (R1), and `error-parser.ts` imports `ApiError` from the module barrel (R2).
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

| Group                       | What changes for them                                                  |
| --------------------------- | ---------------------------------------------------------------------- |
| End users of the user pages | Nothing visible: same routes, copy, focus, timing                      |
| User-module developers      | Build, test, release alone; import only platform + toolkit             |
| Notifications developers    | Own `src/modules/notifications`, which stays in crm (O2, RP-1)         |
| Shell developers            | Own router and session wiring; change the platform in platform-module  |
| Platform developers         | Release `@vilnacrm/platform-module` from its own repository (RP-6)     |
| Team lead                   | Implements Kubernetes serving (#417); a remote bump is values only     |
| Org admin                   | Creates platform-module, user-module, secrets, branch protection (D11) |

## 4. Goals and success metrics

| KPI    | Measure                                                          | Target               |
| ------ | ---------------------------------------------------------------- | -------------------- |
| KPI-1  | A remote bump changes no crm source file or Docker build input   | post-split (RP-12)   |
| KPI-2  | Rollback only: re-render to a retained version; it answers 200   | yes (RP-11, RP-12)   |
| KPI-3  | `src/modules/user` imports outside itself, platform and toolkit  | 0                    |
| KPI-4  | Shell → user-module source imports outside the federation loader | 0 (now 4)            |
| KPI-5  | Lighthouse performance, the four user URLs (mobile / desktop)    | ≥ 0.84 / ≥ 0.95      |
| KPI-6  | Edits to `config/performance-budget.json` or a Lighthouse floor  | 0                    |
| KPI-7  | Remote down: shell routes work; user routes show the route error | yes (D2)             |
| KPI-8  | Gate thresholds in crm, platform-module and user-module          | equal                |
| KPI-9  | CSP `script-src` / `connect-src` sources added                   | 0                    |
| KPI-10 | Changed visual baselines; new end-user i18n keys                 | 0                    |
| KPI-11 | Singleton mismatch fails composed e2e and the container start    | yes (D5, D12, RP-13) |
| KPI-12 | Remote artifact passes its own preloaded-auth seed-gate scan     | yes (D9)             |

> Assumption: KPI-5's four URLs are `/sign-in`, `/sign-up`, `/password-recovery` and
> `/password-reset?token=…`. `lighthouse/constants.js:18-36` audits 11 URLs, seven of them user
> pages (the three e-mail token routes as well), and the PRD widens KPI-5 to all 11 (run summary,
> "PRD review notes"). KPI-8 covers
> coverage 100 %, Stryker `break` 100, and zero for jscpd, ESLint, tsc, dependency-cruiser and
> metrics, in all three repositories (RP-10). KPI-10 lets a remote-load failure reuse the existing
> `RouteError` copy (`reload`/`retry`) rather than add a screen.
>
> Assumption: gate policies reach `platform-module` and `user-module` through the gate-policy pack
> (architecture AD-15). Until crm's first release publishes the pack, `platform-module` pins it to
> this pull request's head SHA and its digests (RP-10).
>
> Assumption: KPI-1 holds only after the split (D13). While the remote is still built in crm, a
> remote change is a crm source change. KPI-1 is never met by widening #418's `paths-ignore`
> (RP-12). KPI-2 retains five versions, the count of #418's CRM-AD-7; a retained version answers
> 200 and only an unknown version answers 404 (RP-11, RP-12). On Kubernetes the re-render follows
> the values pin. KPI-2 has no budget side: a story that holds the byte budgets traces KPI-6, and
> one that holds the Lighthouse floors traces KPI-5 and KPI-6 (readiness R7-6). KPI-11's
> container-start half is RP-13: the start fails when the crm image does not satisfy the pinned
> remote's shared `requiredVersion`. The runtime image has no `node_modules`, so the provided
> versions come from the shell build's own `mf-manifest.json` shared entries. That the rsbuild
> manifest carries them is UNVERIFIED; Story 3.18 proves it with a fixture (RP-13).

## 5. Scope of this pull request

**In:**

- ADR-007 revised to D1–D14 as amended by O1–O4 and RP-1–RP-19; ADR-008 rewritten to option 4
  (O3); this bundle, through readiness.
- **Carve-out:**
  - notifications leave `src/modules/user` for their own crm module, `src/modules/notifications`.
    It follows the rules every crm module follows, may import shell code as crm modules do today,
    and stays in crm (O1, O2, RP-1, RP-2). The outlet store, `@/lib/notifications`, moves into the
    platform in Epic 2; after Story 8.5 the module imports it as
    `@vilnacrm/platform-module/notifications` (run summary, RP-2 addendum);
  - the platform layer is carved into `src/platform/`, a staging folder crm never packs or
    releases, with the DI holder and the `ApiError` family inverted into it (D4, RP-6). Story
    2.23 then reshapes the folder to the module shape of `config/module-shape.json`, with the
    same gates as a module and a few key renames before the key set freezes; the package and its
    repository stay (RP-37, owner O5, 2026-12-09; names superseded by O6, 2026-12-10);
  - the session core is split between shell and remote (D3);
  - the 3 `coming-soon` settings sub-routes move to the shell (R10).
- **Platform repository (O3):**
  - `VilnaCRM-Org/platform-module` is extracted from this repository's history, with the same gate
    set and a release pipeline, through a companion pull request, and cuts its first release
    (RP-6, RP-10);
  - the extraction carries no notifications path, but keeps the listed pre-move history of
    platform files, such as `src/modules/user/lib/api-errors/**` (RP-5);
  - crm then installs the release by URL, verifies the pin, runs a weekly drift job and deletes
    `src/platform/` (RP-6, RP-7).
- **In-repo federation:** the module builds as a remote exposing `./routes` and `./di` (D1),
  against the installed platform package (RP-8). The shell router is built synchronously and
  discovers user routes on navigation (D2). Shared singletons follow D5.
- **Serving from the shell image:**
  - the remote sits under `/remotes/user/<semver>-g<sha7>/`, stamped from a new `SOURCE_SHA`
    build argument (RP-12);
  - the committed `public/index.html` block carries no `remotes` entry, and Jest supplies fixture
    pins. crm has no chart before #417 lands, so inside this pull request compose and e2e take the
    pin from the remote build on disk: exactly one version directory under `dist/remotes/user/`, or
    the one `APP_CONFIG_REMOTE_USER_ENTRY` names. Several versions with none named fail the
    container start unless the build-recorded version names one (RP-32). Zero versions write no
    `remotes` entry until Story 3.6 puts the remote in the image, so the prod lanes stay green; from
    Story 3.6 on they fail the start. Story 3.7 owns the dev-server pin:
    `APP_CONFIG_REMOTE_USER_ENTRY`, otherwise the single version the dev remote serves, under the
    same rule. After D13 the pin comes from the chart values; until then the render selects the
    build-recorded version (RP-12, RP-32);
  - the container-start render writes `remotes.user` into `app-runtime-config` with a same-origin
    path validator (D6; at pod start on Kubernetes, RP-11), and fails the start on an unsatisfied
    shared `requiredVersion` (RP-13);
  - the serving floors are server-agnostic: a missing file under `/static/` or `/remotes/`
    answers 404. This pull request merges after #417 S18.6 (RP-16), so at merge the floors live
    in the static-web-server TOML; a `serve.json` form exists only on the branch before that
    rebase. Under `serve`, the floor also covers `/static/**`, which `serve -s` rewrites to 200
    HTML today (`Dockerfile:174`). This tightens FR-21 and does not relax it (RP-14).
- **Measurement:** Lighthouse and byte budgets on the federated build before any split (D10).
- **`user-module` bootstrap:**
  - the repository is created from history with copied tooling, through a companion pull request
    linked from this one (D11). Its keep-list excludes both `src/modules/notifications/**` and
    the pre-move `src/modules/user/features/notifications/**`, with every notifications test
    path under either name (RP-5);
  - it installs the platform from the platform-module release URL (RP-6);
  - the shell publishes its test-harness image through whichever pipeline is live (RP-15) and
    keeps a composed lane against a pinned remote (D12).
- **Kubernetes requirements:** the written requirements for crm-infrastructure#62 (rewritten for
  Kubernetes, a sub-issue of #417), which the team lead implements outside this pull request
  (RP-11, RP-18).

**Out:**

- deleting `src/modules/user` from crm (D13);
- any chart, values, workflow, Terraform or crm-infrastructure change; Kubernetes cluster work
  belongs to E18 (#417) and the org program (RP-11, RP-18);
- any AWS change for Module Federation (O4);
- federating other modules;
- making notifications a remote, moving them into the user module, `user-module` or
  `platform-module`, or planning their own extraction (O1, RP-2);
- RBAC (#114);
- new end-user features or visual changes;
- upstream toolkit fixes tk#191–#199.

## 6. Phases (product level)

1. **Carve-out and platform repository** under every gate: notifications into their own crm
   module, the platform layer into a staging folder, the session split; no visible change. Then
   the platform moves to `platform-module` and cuts its first release, and crm installs it and
   deletes the staging folder (O3, RP-6).
2. **In-repo federation:** the user module loads as a remote from the shell image, against the
   installed platform; Lighthouse proves the floors. If they fail without raising a budget,
   ADR-007 option C (build-time package) replaces federation (D10).
3. **Repository bootstrap:** the companion `user-module` repository installs the platform from the
   `platform-module` release URL (RP-6) and stays a draft until crm's first release after this pull
   request merges publishes the harness image and the gate-policy pack (FR-42, W1). Only then
   does it build, test and release the remote against that harness image.
4. **Cutover (later, not this PR):** crm-infrastructure#62 (rewritten for Kubernetes, a sub-issue
   of #417), the first admitted `user-module` release, then a follow-up crm pull request deletes the
   module (D13, RP-16, RP-18).

## 7. Constraints

- **D1–D14 bind as amended by O1–O4 and RP-1–RP-19,** and override ADR-007 and ADR-008; §5 shows
  where each lands in this pull request.
- **No gate is weakened.** Coverage 100 %, Stryker `break` 100, jscpd / ESLint / tsc / depcruise /
  metrics at zero, Lighthouse floors and every `config/performance-budget.json` value. Gates that
  name the user module are rewritten to the new shape, never loosened or deleted (R8). Deleting
  `notifications-feature-self-contained` loosens nothing: once notifications is its own module,
  the rule is a strict subset of `no-cross-module-imports`, and a must-fail probe proves the
  superset catches both directions (RP-3).
- **The platform keeps its gates when it leaves crm.** `platform-module` runs the same gate set from
  the gate-policy pack; every crm tooling test that reads a platform path as text gains a
  non-vacuity assertion and a `platform-module` counterpart; a cold mutation run is answered with a
  higher `MUTATION_SHARD_TOTAL`, never `timeout-minutes` or `break` (RP-10).
- **CSP unchanged:** `script-src 'self'`, no `'unsafe-eval'`, no new origin (D5, RP-11).
- **Auth paint path:** no tsyringe, Apollo or zod on the eager `/sign-in` path (deferred-DI paint
  path); the MF runtime must fit the ~40 KB gzip eager-entry headroom (research §7.4).
- **Accessibility:** every user-facing route keeps WCAG 2.1 AA and runs in the existing jest-axe,
  route-scan and keyboard lanes, in crm (composed) and in the new repositories (D12, RP-10). A
  remote-load failure renders the accessible route error (`RouteError`: focused `<h1>`,
  `role="alert"`, homepage link).
- **Dependencies move deliberately:**
  - `@module-federation/runtime` enters `dependencies` as the only new Module Federation
    production dependency; `@module-federation/enhanced` stays a devDependency (D5 as amended by
    M2, as narrowed in RP-7);
  - `@vilnacrm/platform-module` enters `dependencies` as a release URL, as the toolkit does
    (`package.json:14`). Every third-party import it makes is a peerDependency, so the scored
    production closure gains nothing (RP-7);
  - the lockfile gate gains a second exact package/URL pair beside the toolkit's
    (`scripts/ci/check-lockfile-registries.sh:43-46`), a reviewed allowlist growth that ADR-008
    records and a tooling test pins (RP-7);
  - tsc (per-file ESM output) and api-extractor live in `platform-module`, and neither becomes a crm
    devDependency. esbuild is not used, because it cannot emit the `design:paramtypes` metadata
    tsyringe needs (RP-7; ADR-008, Context);
  - the ADR drift, licence and production-closure Trivy gates run in this PR and must pass
    unchanged.

## 8. Risks and mitigations

| Risk                                        | Mitigation                                            |
| ------------------------------------------- | ----------------------------------------------------- |
| Mobile 0.84 floor vs MF bytes, hops (B3)    | D2, `loaded-first`, preload links; measure; D10       |
| Remote outage takes the shell down (B2)     | D2: shell routes never wait; D3: no renewer = refused |
| Two singleton copies split state (§7.2)     | D5 list incl. toolkit, `react-hook-form`; e2e gate    |
| Values-only bump ships a mismatch           | RP-13: the container start checks `requiredVersion`   |
| Seed dead-code elimination lost (R5)        | D9: seed in shell source; remote image scanned        |
| Missing `.js` gets 200 HTML (B12, SWS)      | RP-14: SWS TOML 404 floor at merge, or escalate       |
| Platform drops out of crm's gates           | RP-10: same gate set in platform-module; non-vacuity  |
| Gate configs drift between repositories     | gate-policy pack check (AD-15); ratchet in each repo  |
| Notifications leak into user-module history | RP-5: keep-list excludes them; a check asserts it     |
| #417 and this PR edit the same files        | RP-15: each Epic 2 move checks #417 at wave start     |
| No platform-module release blocks the merge | Admin asked (§9); no staging-folder fallback (RP-6)   |
| Stale host `node_modules` (B9)              | reinstall from `bun.lock` before any build            |
| Toolkit cannot take shared seams (R7)       | D4: platform `ui` entry until tk#191–#199 ship        |

## 9. Dependencies

- **Org admin:**
  - create `VilnaCRM-Org/user-module` with the release App, Codecov and Sentry secrets, branch
    protection and required checks (D11);
  - create `VilnaCRM-Org/platform-module` with the release App, a Codecov token, branch protection
    and required checks (D11 now covers it, RP-6). It needs immutable releases, which the pin
    verifier requires (RP-7). It should be public, because `Dockerfile:38` runs an anonymous
    `bun install` (UNVERIFIED that a private release asset fails);
  - on 2026-12-08 the GitHub API answers 404 for `platform-module`; a private repository would
    answer the same, so whether it exists is UNVERIFIED.
- **platform-module's first release:** Story 8.4 cuts it, and Story 8.5 installs it, so this pull
  request (#420) cannot merge before it exists. Epic 3 has no staging-folder fallback, because
  federating against the staging folder would contradict O3. ADR-007's fallback C (a build-time
  package if the Lighthouse floors fail) is a different fallback and is unchanged (RP-6).
- **#417 (E18) and its plan, PR #418** (both open on 2026-12-08):
  - both plans edit runtime config, env, the sandbox demo session, the entrypoint, the Dockerfile
    serve stage, the seed gate and the lockfile and toolkit verifiers; each Epic 2 story that
    moves one of them checks #417's state when its wave starts (RP-15), and every rebase onto
    `main` re-homes a #417 commit into this pull request's layout until Story 8.5; from then a
    #417 change to runtime config, env or flags is a `platform-module` release plus a pin bump
    (RP-30);
  - #417 S18.1 retires `serve` and carries the RP-14 serving floors forward (RP-14, RP-15);
  - #417 decides, before S18.1 is implemented, how static-web-server answers a missing file with
    404; if no option lands, this pull request escalates rather than relaxing the 404 rule
    (RP-14, RP-36);
  - #418's planned "ADR 007" takes the next free number (RP-15);
  - this pull request merges after the #417 S18.6 origin switch and the end of its soak, with no
    waiver (RP-16, RP-31).
- **Team lead:** crm-infrastructure#62, rewritten for Kubernetes and linked as a sub-issue of
  #417, outside this pull request (RP-18):
  - `user-module` publishes a signed, digest-pinned artifact image holding only
    `/remotes/user/<version>/`, through the org `service-publish.yml` (RP-11);
  - crm's chart values pin `remotes.user.current` and `remotes.user.retained[]`, five versions
    (RP-11);
  - one init container per pinned version copies its tree before the render init (RP-11);
  - a remote bump is a crm values pull request, promoted like any crm change (RP-11).
- **bootstrap-infrastructure prerequisites** (RP-18), from the org program in
  bootstrap-infrastructure PR #311, still open and awaiting review on 2026-12-08:
  - E6 and E8 admit an artifact-only `user-module` image;
  - E7 S7.8 supports init containers ordered before the render init;
  - E3 owns the CloudFront behaviour, if CloudFront stays on for prod (RP-17).
- **crm-infrastructure#62** was reopened by the owner on 2026-12-08 and rewritten in place for
  Kubernetes; its AWS scope (bucket layout, `routing.js`, `deploy_content.py`, buildspec) is
  dropped, and crm#430 is closed as a duplicate of it (RP-18 as amended). Assumption:
  crm-infrastructure is archived under E11, so #62 is tracked there until the archive and then
  moves with the program if needed.
- **ui-toolkit upstream:** tk#191–#199 before the platform `ui` entry can shrink (D4).

## 10. Open questions for the PRD and architecture

- Q-A. The names of the new repositories (`user-module`, `platform-module`) and of the platform
  package (`@vilnacrm/platform-module`). Answered 2026-12-10 (O6): each extracted repository and
  package is named `<name>-module`.
- Q-B. Copied gate policies: which sync mechanism proves the copies equal (KPI-8)? Answered by
  the architecture's AD-15 (the gate-policy pack), which RP-10 extends to `platform-module`.
- Q-C. How MF 2.9.4 derives `requiredVersion` for tarball-URL dependencies (B10). Both the
  platform and the toolkit are installed by release URL (RP-7).
- Q-D. Is pre-seeding the MF snapshot a public API (B11), or do preload links carry the fetch?
- Q-E. Do user `ROUTE_PATHS` live in the remote or the platform, and how is coverage read (R9)?
- Q-F. What the user sees on a singleton version mismatch in production, beyond the route error.
- Q-G. How the remote registers its eager catalog (113 keys) before the first user-route render
  without delaying `/sign-in` (R6).
- The re-plan's open owner questions (RP-11, RP-15) are listed in the run summary,
  "Owner questions"; their assumptions stand until answered. RP-18 was answered on 2026-12-08
  (rewrite in place), RP-14 and RP-16 on 2026-12-09 (RP-36, RP-31), and Q-A and RP-9 on
  2026-12-10 (O6, O7).

> Assumption: D1–D14, as amended by RP-1–RP-19, settle research Q1, Q3, Q4 and Q5 and the issue's
> deletion question; only the items above remain open.
