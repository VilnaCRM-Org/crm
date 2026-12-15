---
status: complete
workflowType: autonomous-planning
project_name: crm
date: 2026-12-07
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
inputDocuments:
  - docs/adr/007-user-module-federated-remote.md
---

# Run summary: the user module as a Module Federation remote in its own repository

## Task framing

Issue [#419](https://github.com/VilnaCRM-Org/crm/issues/419) asks for the user module
(`src/modules/user`: sign-in, sign-up, two-factor, password recovery, e-mail confirmation,
settings, and for now notifications) to become a real microfrontend: its own repository, build
and deployment, loaded by the CRM shell at runtime through Module Federation, as ADR-001 chose.

The work lands in this repository as one pull request carrying the ADRs, this planning bundle and
the implementation. The new repository and crm-infrastructure get companion pull requests that
this one links.

ADR-007 (`docs/adr/007-user-module-federated-remote.md`, Proposed) is the starting decision
record: a route-contract remote, the session core kept with the shell in a platform layer, shared
code moved into `@vilnacrm/ui-toolkit` and a new platform package, runtime discovery through
`app-runtime-config`, same-origin hosting under `/remotes/user/<version>/`, notifications
extracted first, and a build-time package as the fallback if `/sign-in` cannot stay inside the
Lighthouse floors.

Baseline: `main` at `cb7b54f2a`, checked out on branch `feat/419-user-module-microfrontend` in
`crm-worktrees/user-microfrontend-adr`.

This bundle is planning only. It writes no production code.

## Bundle

- Directory: `specs/user-module-microfrontend/planning-artifacts/`
- Naming: `<type>-user-module-microfrontend-2026-12-07.md`

## Surrogate decisions after research

The research contradicted ADR-007 in several places. As the user surrogate, the main agent
settles them here; every later artifact must honour them, and ADR-007 is revised to match before
the pull request.

| #   | Decision                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------- |
| D1  | Route-contract remote exposing `./routes` and `./di` only; the user menu travels in `shell.userMenu` |
| D2  | Shell routes render without the remote; user routes are discovered at navigation time                |
| D3  | Session split: shell owns token, gate, expiry timer; remote supplies renewer and sign-out            |
| D4  | Platform package follows the ui-toolkit pipeline; DI holder and error classes inverted into it       |
| D5  | Shared singletons amended; `shareStrategy: 'loaded-first'`; no `getPublicPath`; MF `dts` off         |
| D6  | `remotes.user` rendered into `app-runtime-config` at deploy time, pinned per shell deploy            |
| D7  | Same origin, `/remotes/user/<version>/` as a prefix in the existing bucket pair; no new origin       |
| D8  | Notifications move to `src/modules/notifications` and stay in the shell for this issue               |
| D9  | The preloaded auth seed stays in shell source; the remote image gets its own seed-gate scan          |
| D10 | Lighthouse floors and budgets hold unchanged on the federated build, or option C applies             |
| D11 | New repository from this repo's history (`git filter-repo`) plus copied tooling                      |
| D12 | Shell keeps a composed browser lane against a pinned remote; remote tests against a shell image      |
| D13 | This pull request ends with the module federated from this repository; deletion follows later        |
| D14 | Infrastructure changes are the team lead's; this work hands over written requirements                |

Details:

- **D1.** Research §2 and §1: `RouteModule.shell.userMenu` already lazy-loads the user menu, so a
  third expose is redundant.
- **D2.** Part B showed that awaiting the remote before `createBrowserRouter` makes `/`, the error
  pages and the 404 fail with the remote, which contradicts ADR-007's own driver. The router is
  built synchronously from the shell's routes; user routes arrive through react-router 7.18.5
  `patchRoutesOnNavigation` (or an equivalent lazy mechanism the architecture proves against the
  `*` not-found route). A remote that fails to load shows the route error for its own paths only.
- **D3.** Research §2: the shell owns the token store, `ProtectedRoute` token gating, the redirect
  state and a generic JWT-expiry timer behind a platform session API (`token`, `subscribe`,
  `establish`, `end`, `rejected`, `provide(renewer)`). The remote provides the GraphQL refresh
  renewer and the sign-out transport. `twoFactorStatus` moves into a remote-internal store, since
  settings is its only reader. The recovery-codes banner moves to a new `shell.banner` slot.
- **D4.** Part B §7.8: the platform package reuses the ui-toolkit pipeline (esbuild, tsc,
  api-extractor, release tarball, sha256 checksum gate), not Rslib. Research §1 and §8 (R1–R3):
  a platform container holder replaces `useService`'s static import of the shell aggregator, and
  the `ApiError` family moves into the platform. Shell-shared seams that the toolkit cannot take
  yet (tk#191–#199) ship from a platform `ui` entry. Primitives with no shell consumer move with
  the remote. The user-specific `social-callback-text-scrubber.ts` leaves the platform.
- **D5.** Part B §7.2: add `@vilnacrm/ui-toolkit`, `react-hook-form`, `@mui/system` and the
  prefix keys `@mui/material/`, `react/`, `react-dom/`. tsyringe is a strict singleton with
  `import: false` in the remote. `@apollo/client` is not shared (only the remote uses it). zustand
  is shared because the platform session store uses it. `publicPath: 'auto'`, because MF evaluates
  `getPublicPath` with `new Function`, which the CSP blocks. Contract types ship in the platform
  package, and MF `dts` is off so `tsc --noEmit` stays hermetic. Both MF packages move to
  `dependencies`, which triggers the ADR drift, licence and production-scan gates, all handled in
  this pull request. Superseded by M2 (2026-12-07): only `@module-federation/runtime` moves to
  `dependencies`, and `@module-federation/enhanced` stays a devDependency.
- **D6.** Part B §7.5–7.6: production renders `index.html` at deploy time, so moving to a new
  remote version is a shell config deploy (re-render, upload, invalidate), never a rebuild.
  `render-app-config.js` gains a validator for a same-origin `/remotes/` path. Preload hints for
  the pinned remote are rendered into `index.html` with the config.
- **D7.** Part B §7.6: `deploy_content.py` requires exactly two origins (the blue/green pair), so
  the remote lives under a `remotes/user/<version>/` prefix in both buckets. `routing.js` reserves
  `/remotes`. Versioned paths are immutable, and the local `serve` stack must return 404 for a
  missing remote file to match CloudFront.
- **D8.** Research §3: notifications import nothing from auth or the module's shared folders, so
  extraction is a path move. They stay a shell module, not a second remote.
- **D9.** Research §2 and R5: the seed's dead-code elimination works only in the bundle that
  compiles it, so it cannot live in a prebuilt package.
- **D10.** Part B §7.4 judges the as-written design high risk for the 0.84 mobile floor (about
  three serial requests). D2, D5 and D6 are the mitigations. Phase 2 measures in this repository
  before the split; if the floors fail without raising a budget, ADR-007 option C applies.
- **D11.** Part B §7.7: `frontend-spa-template` is CRA/webpack, React 18, MUI 6, ESLint 8, TS 4.9
  and pnpm, last changed 2025-07-16, so it cannot be the base. An org admin creates the empty
  repository.
- **D12.** Research §6 and part B §7.7: 55 of 61 e2e specs and 16 of 24 visual specs touch user
  routes. The shell keeps a composed e2e, visual and Lighthouse lane against a pinned remote
  build. The shell publishes its test-harness image so the remote repository can run its lanes.
- **D13.** Deleting `src/modules/user` before the remote is deployed would take sign-in out of
  production. This pull request therefore ends with the module built as a federated remote from
  this repository and served under `/remotes/user/<version>/` by the shell image, with the new
  repository bootstrapped through a companion pull request. The deletion follows in a later pull
  request, after the remote's first production release and the team lead's infrastructure change.
- **D14.** Owner statement, 2026-12-07: "ofc im not gonna make an infra PR, that is up to the team
  lead". Issue #419 was edited the same day to make the crm-infrastructure part a written handoff.

Also corrected: the shell reaches into the module from **4** source files, not 5 as ADR-007 and
issue #419 state, and the module imports **73** shell paths (71 static plus 2 dynamic).

## Owner review, 2026-12-08 (re-plan)

@kravalg reviewed issue #419, ADR-007 and ADR-008 on 2026-12-08. The four decisions below are
binding. Where they conflict with D4, D7, D8, D11, D14 or the path text of M1, they win, and the
bundle returns to `in-progress` while the re-plan is open. After the RP-29 fold the planning
artifacts are `complete`, and readiness keeps its round-11 FAIL until it re-runs on the final
head (Story 7.5).

| #   | Owner decision                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------- |
| O1  | Notifications do not go with the user module; they stay in crm until a notifications module is implemented |
| O2  | Notifications become a separate crm module, `src/modules/notifications`                                    |
| O3  | ADR-008 takes option 4: the platform moves to its own repository before the user module does               |
| O4  | No Module Federation on the AWS stack; the infrastructure task is rewritten for Kubernetes                 |

The owner's words:

> Do not move notifications into the user module. You can leave them in crm until notifications
> module will be implemented. The same for ADR.
>
> Notifications should be placed in separated module.
>
> ADR-008: We will choose the "A separate repository from day one — the platform moves to its own
> repository before the user module does."
>
> Infra task should be rewritten to the k8s, we will not add the module federation for aws stack
> since we are moving from aws entirely to k8s.

Four read-only agents mapped the impact (Kubernetes serving, the notifications module, the
platform repository, and a completeness critic over the three maps and the crm#417 plan in
PR #418). The main agent settles their open points below as the user surrogate. Each RP decision is
an assumption the owner can overturn; the ones that need an owner answer are listed at the end of
this section.

### Notifications (O1, O2)

- **RP-1. Module shape.** `src/modules/notifications/` holds:
  - `config/{di,tokens}.ts`, the module composition root, which keeps the `NotificationsRegistrar`
    class name;
  - `features/notifications/**`, moved with `git mv`;
  - `package.json` (`@vilnacrm/notifications`, `private`), `README.md` and a type-only `index.ts`.
    These are written by hand from the generator templates, because `make new-module` refuses an
    existing destination (`plopfile.ts:394`).

  The route id is `notifications.notifications`, the generator's `{{module}}.{{feature}}` form.
  Tests mirror the source tree. The `di` and `tokens` tests go to `tests/unit/config/`, because
  `config` is not an allowed test module folder; the precedent is
  `user-module-composition-root.test.ts`.

- **RP-2. Dependency rule.** Notifications is an ordinary in-repo crm module. It follows the rules
  every crm module follows today: `no-cross-module-imports`, the public-API contract, and the same
  freedom to import shell code (`@/i18n`, `ui-app-header`, `shell-slot`, `@/lib/notifications`).

  ADR-008's "platform plus toolkit only" rule binds a module only when it leaves crm. Notifications
  meets that rule when its own extraction is planned, which is out of scope here.

  `notificationEventsUrl` stays in the runtime-config schema, which moves to the platform. The
  accepted cost is that changing a notification-only setting needs a platform-module release. The
  four-place runtime-config contract is split: the platform owns the flag union, the defaults and
  the schema; crm owns the committed block, and its contract test reads the installed package.

- **RP-3. Depcruise.** Once notifications is its own module, `notifications-feature-self-contained`
  is a strict subset of `no-cross-module-imports`, so it is deleted. The same change updates:
  - the rule count pinned in `tests/unit/tooling/depcruise-rules.test.ts` (52 → 51);
  - its fixture in `scripts/ci/depcruise-rule-fixtures.mjs`;
  - the count CLAUDE.md cites.

  A must-fail probe proves `no-cross-module-imports` catches a notifications → user edge and the
  reverse edge. Story 1.1 AC3 ("the renamed rule fires and nothing else does") cannot pass while
  the superset rule co-fires, so it is rewritten.

- **RP-4. Test and doc ties.** Epic 1 removes every remaining tie to the user module:
  - `tests/unit/routes/notification-shell.composed.test.tsx` stops importing `@auth/stores`;
  - the three notifications e2e specs stop importing the settings page utilities;
  - `seed-copy.test.ts` stops reading the settings catalogs.

  The same story re-points every doc that names `src/modules/user/features/notifications`, so
  `make lint-doc-links` stays green: SECURITY.md, `src/config/runtime/README.md`,
  `src/routes/README.md`, `src/components/ui-app-shell/README.md`, AGENTS.md, CLAUDE.md,
  `src/modules/user/README.md` and the architecture skill.

- **RP-5. History exclusion.** The user-module keep-list (Story 6.1) excludes both
  `src/modules/notifications/**` and the pre-move `src/modules/user/features/notifications/**`,
  plus every notifications test path under either name. The extraction check asserts those paths
  are absent. The platform-module extraction (Epic 8) carries no notifications path either. It
  deliberately keeps the listed pre-move history of platform files, such as
  `src/modules/user/lib/api-errors/**`.

### Platform repository (O3)

- **RP-6. Sequence.** The work runs in five phases.
  - **A.** Epic 2 carves the platform into `src/platform/` as a staging folder behind the
    `@vilnacrm/platform-module/<entry>` alias. crm never packs or releases it.
    - New Story 2.22 brings forward the platform halves Epic 3 would otherwise add after the
      platform has left: runtime-config, `RemoteLoadError`, the container-provider mapping and the
      `ui` catalogs.
    - New Story 2.23 is the old Story 5.4: gate-pack policies and the DI policy split. RP-37
      renumbers it 2.24 (W23); Story 2.23 is now the reshape to the module shape (W22).
  - **B.** New Epic 8 creates the repository and its first release.
    - Story 8.1: a bootstrap script using `git filter-repo` with a pinned, checksum-verified
      installer, plus a reviewed overlay under `scripts/platform-module/overlay/`.
    - Story 8.2: the release overlay, which is the old Stories 5.1–5.3. It covers tsc per-file ESM
      output, the api-extractor report, the version rule, and an autorelease that attaches the
      tarball, `.sha256` and `.sigstore.json` before the immutable release, with SLSA provenance,
      cosign and an SBOM.
    - Story 8.3: the gates overlay.
    - Story 8.4: the companion pull request and the first release (v0.1.0, O7). It is externally
      blocked on the org admin creating the repository.
  - **C.** Story 8.5 switches crm to the installed package:
    - install the release tarball by URL and commit `config/platform-module-checksums.json`;
    - add `make lint-platform-module` and `make update-platform-module`;
    - delete `src/platform/**` and remove the staging aliases.

    Every `@vilnacrm/platform-module/<entry>` import stays byte-identical from the O6 rename on.

  - **D.** Epic 3 federates against the installed package.
  - **E.** Epic 6's user-module installs the platform from the platform-module release URL.

  PR #420 (issue #419) cannot merge before the first platform-module release exists. Epic 3 has no
  staging-folder fallback, because federating against the staging folder would contradict O3.
  ADR-007's fallback C (a build-time package if the Lighthouse floors fail) is a different
  fallback and is unchanged.

- **RP-7. Distribution and supply chain.** The platform ships as a GitHub release tarball installed
  by URL. This follows the ui-toolkit precedent, and it is the only shape
  `scripts/ci/check-lockfile-registries.sh` admits.
  - **Lockfile gate.** The gate gains a second exact package/URL pair. This is a reviewed growth of
    an allowlist: ADR-008 records it, and a tooling test pins it, because the gate-ratchet manifest
    does not cover that script.
  - **Pin verifier.** The ui-toolkit verifier is generalised behind an injected policy. It keeps
    the `release.immutable` and asset-digest rules, and adds the same cosign
    `--certificate-identity` and OIDC-issuer check the toolkit pin gets after #418 S20.2. It also
    requires a named list of check runs to be green on the tagged platform-module commit.
  - **Package manifest.** `license: CC0-1.0`, public, not `private`. Every third-party import is a
    peerDependency, so the scored production closure gains nothing. `lint-platform-module` fails if
    the install nests a `node_modules`.
  - **Drift.** Dependabot cannot bump a URL dependency, so a weekly platform-drift job reports
    newer releases, following the contract-drift pattern.
  - **ADR drift on bumps.** A routine pin bump takes the existing documented ADR escape hatch, as a
    ui-toolkit bump does.
  - **Build tools (corrected after the revision critique).** platform-module builds with tsc
    per-file ESM output and api-extractor. esbuild is not used, because it cannot emit the
    `design:paramtypes` metadata tsyringe needs (ADR-008 Context). Neither tool becomes a new crm
    devDependency. This supersedes the esbuild assumption in architecture §1, NFR-22 and D4.
  - **Dependencies map.** crm's `dependencies` gains `@vilnacrm/platform-module` by URL. M2 still
    holds as "`@module-federation/runtime` is the only new Module Federation production
    dependency".
- **RP-8. Federation against the installed package.** The share keys are unchanged
  (`@vilnacrm/platform-module/<entry>`, explicit keys only).
  - **Host import.** Each host `import` becomes a path request into the installed package,
    `./node_modules/@vilnacrm/platform-module/<exports default target>`. A path request is still
    force-included (`@module-federation/enhanced` 2.9.4
    `dist/src/lib/sharing/ProvideSharedPlugin.js:97-102, 185-200`), so `version` is written from
    the installed manifest.
  - **Story 3.4.** The share-scope check and its must-fail fixture keep their intent. "The remote
    bundles no `src/platform` file" becomes "the remote bundles no file under
    `node_modules/@vilnacrm/platform-module/`", and Story 3.5 changes the same way.
  - **Still unverified.** That rspack's native share plugin force-includes a path request stays
    UNVERIFIED (A29). The share-anchor fallback now names installed paths.
  - **Env folding.** crm no longer compiles platform code from source. Its `process.env.NODE_ENV`
    and `REACT_APP_*` reads must ship unfolded and fold in crm's `source.define`. Story 8.5 proves
    this with a test, because nobody has checked yet that a define reaches a `node_modules` module.
- **RP-9. Version line (reversed by O7, 2026-12-10).** platform-module starts at 0.1.0 (tag
  `v0.1.0`, tarball `vilnacrm-platform-module-0.1.0.tgz`) and stays on 0.x until the owner declares
  its public API stable. RP-9 had chosen 1.0.0 so that no minor release would be a lockstep
  release; O7 reverses that and accepts the cost.
  - While the base version's major is 0, the api-extractor report and the conventional-commit
    version rule require at least a minor bump for a breaking change (a removed or renamed
    `exports` key, a narrowed API report, a `type!:` header or a `BREAKING CHANGE:` footer), at
    least a patch bump for a compatible change (an added key, a widened report, a `feat` commit)
    and a patch bump for a `fix` commit.
  - A bump from 0.x to 1.0.0 or above passes only when a commit in the checked range carries the
    git trailer line `Release-As: <head version>` (for example `Release-As: 1.0.0`), the owner's
    explicit declaration that the API is stable; without it the check fails naming the trailer.
    From 1.0.0 on the rules are unchanged: breaking is a major, compatible a minor, a fix a patch.
  - Under `strictVersion` singletons, `requiredVersion` stays `^<installed version>`, and a caret
    on 0.x admits only that minor (`^0.1.0` admits `0.1.x`). So on 0.x every minor release, which is
    a breaking one, is a coordinated release in which the shell and every remote move together.
    Patches stay host first: the shell takes a patch before any remote built on it. The 1.0.0 start
    existed to avoid exactly this; the owner accepts the cost until the API is stable.
- **RP-10. Gate parity for a third repository.** Moving platform code out of crm removes it from
  crm's coverage, mutation, ESLint, depcruise, CodeQL, jscpd, rust-code-analysis and Storybook
  gates. The ratchet cannot see that change. So:
  - platform-module runs the same gate set from the gate-policy pack. Until crm's first release
    publishes the pack, it is pinned to the #419 head SHA and its digests. The pack includes:
    - a resolved-severity ESLint snapshot, compared with no downgrade allowed;
    - the paint-path DI-bridge reach rule;
    - `config/browser-support.json`.
  - Every crm tooling test that reads a platform-bound path as text gains a non-vacuity assertion,
    and gets a counterpart in platform-module in the same change.
  - Shared test utilities are copied into platform-module as a declared, closed set.
  - The mutation cache is keyed by path, so the first run after a move is cold. If a shard nears
    the kill switch, raise `MUTATION_SHARD_TOTAL`, never `timeout-minutes` or `break`.
  - **Amended by RP-37 (2026-12-09).** The platform root is one constant in
    `config/module-shape.json` (`platform.root`, with `platform.testsRoots`). It also drives the
    shape rules: `src/platform` in crm, `src` in platform-module's Story 8.1 overlay copy. The pack
    (Story 2.24) carries `config/module-shape.json` without that block, which each repository
    owns, and its checker fails a consumer that should carry the block and does not, or the
    reverse. The parameterised rules and the platform generators are not packed: they reach
    platform-module through Story 8.1's keep-list and Story 8.3's overlay, which runs the rules with
    the root `src`. `user-module` gets the packed module shape without the block, runs its own
    module rules (Story 6.2), and gets no platform rule or generator, because it has no platform
    tree.

### Kubernetes (O4)

- **RP-11. Serving.** crm's static-web-server pods serve the remote on the same origin, behind the
  same `HTTPRoute` and CSP.
  - **Artifact.** Each user-module build publishes a signed, digest-pinned artifact image that holds
    only `/remotes/user/<version>/`, through the org `service-publish.yml`.
  - **Pins.** crm's chart values pin `remotes.user.current {version, digest}` and
    `remotes.user.retained[]`. Five versions are retained, matching CRM-AD-7.
  - **Pod start.**
    - One init container per pinned version copies its tree into
      `/runtime/dist/remotes/user/<version>/`, before the CRM-AD-2 render.
    - The render reads the on-disk `mf-manifest.json` (FR-30) and writes `remotes.user` into the
      inline block.
    - `APP_CONFIG_REQUIRE=true` fails a start without it.
  - **Promotion.** As amended by RP-33: a new `deploy/prod` commit through the same canary,
    after `deploy/verify` and `deploy/test-e2e` succeed. CRM-NFR-7 covers `/remotes/` as well
    as `/static/`.
  - **Out of scope.** No S3, CloudFront-behaviour, `routing.js`, `deploy_content.py` or buildspec
    work. This supersedes D7 and the AWS hand-off in architecture §13.
- **RP-12. Versions and pins.** The remote directory is `<semver>-g<sha7>`. The build stamps it from
  a new `SOURCE_SHA` build arg, because `.dockerignore` excludes `.git`, so each published image
  gets a unique directory.
  - **Withdrawn rule.** The plain-semver reuse rule is withdrawn. Autorelease's release commit
    carries `[skip ci]`, so published images come from merge commits that still carry the previous
    version.
  - **Reading the pin.** Compose, e2e and the contract check never read the pin from a committed
    literal. The committed `public/index.html` block carries no `remotes` entry (the key is
    optional in the schema), and Jest supplies fixture pins.
    - **Inside PR #420.** crm has no chart until #417 lands. Compose and e2e take the pin from the
      remote build on disk: exactly one version directory under `dist/remotes/user/`, or the one
      named by `APP_CONFIG_REMOTE_USER_ENTRY`. Several versions with none named fail the
      container start unless the build-recorded version names one (RP-32).
      - **Before Story 3.6.** The image does not yet carry the remote. Zero versions write no
        `remotes` entry, so the prod lanes stay green (readiness R7 M-1).
      - **From Story 3.6.** The image carries the remote, and zero versions fail the start.
    - **Dev server.** Story 3.7 owns the dev pin: from `APP_CONFIG_REMOTE_USER_ENTRY`, otherwise
      the single version the dev remote serves, under the same zero-or-several rule (R7-3).
    - **After D13.** The pin comes from the chart values. Until D13 the image's own
      build-recorded version is the pin, and the chart leaves the variable unset (RP-32).
  - **KPI-1 scope.** KPI-1 holds after the split. While the remote is still built in crm (D13), a
    remote change is a crm source change.
  - **Story 3.17 AC4.** Inverted: a retained version answers 200, and only an unknown version
    answers 404.
  - **KPI-1.** Restated as "a remote bump changes no crm source file and no Docker build input".
    It is never met by widening #418's `paths-ignore`.
- **RP-13. Shared-version check at start.** The container-start render reads the pinned remote's
  `mf-manifest.json` shared `requiredVersion` for every platform and singleton key. It fails the
  start when the shell does not provide a satisfying version, so a values-only bump cannot ship a
  runtime singleton mismatch. The runtime image has no `node_modules`, so the provided versions
  come from the shell build's own `mf-manifest.json` shared entries, which hold the versions
  written from the installed manifests (RP-8). That the rsbuild manifest carries those versions
  is UNVERIFIED; Story 3.18 proves it with a fixture.
- **RP-14. Server-agnostic serving floors.** Story 3.6 states its floors without naming a server:
  - a missing file under `/static/` or `/remotes/` answers 404 (FR-21 is not relaxed);
  - there is no directory listing;
  - document headers and the CSP are on every shell response;
  - `immutable` comes only from exact file lists, and never applies to an error.

  It is implemented on whichever server is live when the story lands: `serve.json` before #417
  S18.1, the SWS TOML after it, with S18.1 carrying it forward. Because RP-31 merges the pull
  request after S18.6 and its soak, which follow S18.1, the floors must be in the SWS TOML at
  merge time. A `serve.json` implementation exists only on the branch before that rebase. The
  `404.html` copy, the `document.sources` entry and the R5-8 JSON-error case belong to the `serve`
  implementation only. Under `serve`, the floor also covers `/static/**`, which `serve -s`
  rewrites to 200 HTML today (`Dockerfile:174`). This tightens FR-21 and does not relax it.

  On SWS 2.44.x, page-fallback answers a missing `.js` with 200 HTML, which fails FR-21. The
  choice between the v3 missing-asset rule (with an org waiver for the pre-release) and a second
  container without fallback belongs to #417 T18.1.1. If neither lands, #419 escalates rather than
  relaxing FR-21. RP-36 makes the choice #417's S18.1 decision, taken before S18.1 is
  implemented.

- **RP-15. Order with crm#417 (PR #418).** Both plans edit the same files: runtime config, env, the
  sandbox demo session, the entrypoint, the Dockerfile serve stage, the seed gate, and the
  lockfile and toolkit verifiers. Neither plan blocks the other.
  - **Wave-start check.** Each Epic 2 story that moves one of these files checks #417's state when
    its wave starts.
    - If #417 S18.2 and S18.3 have landed, the move carries the final code.
    - If not, the move carries the current code, and #417's tasks are re-targeted at the
      platform-module and user-module paths in a comment on #417.
    - Amended by RP-30: the check runs on every rebase onto, or merge of, `main`, and from W27
      a #417 change to runtime config, env or flags is a platform-module release plus a pin bump.
  - **ADR numbers.** PR #420 keeps 007 and 008. #418's planned "ADR 007" takes the next free
    number.
  - **Story 5.5.** It publishes the harness image through whichever pipeline is live. After #418
    T18.9.5, that is `publish.yml` → `service-publish.yml`.
  - **Story 6.4.** Under SWS, its harness mounts the remote under
    `/runtime/dist/remotes/user/<v>/`.
  - **Serve retirement.** Retiring `serve` is #417 S18.1 (T18.1.3, T18.1.4), not S18.2.
- **RP-16. AWS go-live.** Federation changes nothing in AWS infrastructure. The federated shell
  would also run unchanged on the frozen AWS pipeline:
  - it uses the same origin;
  - `routing.js` never rewrites a dotted path;
  - unhashed files are not immutable.

  O4 is read strictly: #419 merges after the #417 S18.6 origin switch, the end of its 14-day
  soak and the Terraform destroy (E11, which T18.6.4 follows), with no waiver (RP-31). The
  deletion pull request (D13) follows the Kubernetes serving issue and the first admitted
  user-module release.

- **RP-17. CloudFront.** Org ADR-27 keeps `cloudfront.enabled` as a values switch, ON for VilnaCRM
  prod. The remote design is correct either way: `immutable` comes only from exact file lists, and
  errors are `no-cache`. CloudFront's error caching and header forwarding belong to E3.
- **RP-18. Infrastructure hand-off.** The team lead still implements the infrastructure, outside
  PR #420. Amended 2026-12-08 by the owner: rewrite in place.
  - **Where it lives.** The surrogate choice was to move the deliverable from crm-infrastructure
    (archived under E11) to a new crm issue under #417 (E18), filed as crm#430; the owner
    overturned that. The deliverable is crm-infrastructure#62, reopened and rewritten in place for
    Kubernetes (crm static-web-server pods, the init-copied signed `user-module` artifact, the chart
    values pin, canary, rollback) and linked as a sub-issue of crm#417 (E18). Its old AWS scope
    (bucket layout, `routing.js`, `deploy_content.py`, buildspec) is dropped. The Kubernetes
    program puts the Dockerfile, the chart, the values and the deploy workflows in the service
    repository.
  - **Assumption.** crm-infrastructure is archived under E11, so #62 is tracked there until the
    archive and then moves with the program if needed.
  - **Prerequisites, linked in bootstrap-infrastructure:**
    - E6 and E8 admitting an artifact-only user-module image;
    - E7 S7.8 library-chart support for init containers ordered before the render init;
    - E3 CloudFront behaviour, if CloudFront stays on.
  - **#62 and #430.** The surrogate plan closed #62 as not planned and refiled it as a crm issue;
    as amended, #62 is reopened and rewritten instead, and crm#430 (the refiled issue) is closed
    as a duplicate of #62. Story 7.1 still writes `docs/infrastructure/user-remote-kubernetes.md`
    as the requirements #62 links.
- **RP-19. Counts.** Stories and waves are recounted once the bundle is rewritten.

### Readiness rulings during the re-plan

These settle findings from readiness rounds 8 and 9 and their re-checks. The bundle follows them.

- **RP-20. Staging aliases per key (round 8 MISSED-1).** A story that adds an `exports` key adds
  that key's alias rows. `tsconfig.paths.json` has one static exact entry per key. rspack, Jest and
  Storybook generate theirs from `src/platform/package.json` through one shared reader. There is
  no `@vilnacrm/platform-module/*` wildcard.
- **RP-21. Platform import specifiers are a tooling test, not an ESLint block (round 8 MISSED-2,
  round 9 R9-1).** ESLint flat config replaces `no-restricted-syntax` and `no-restricted-imports`
  block by block. A new `src/platform/**` block would drop or break the per-file-kind selector sets,
  so neither ban goes into `eslint.config.mjs`. Both are one Jest tooling test over the real tree,
  in the shape of `performance-serving.test.ts`. It parses every `src/**/*.{ts,tsx}` with the
  TypeScript compiler API and reads every specifier form: `import`, `import type`, `export … from`,
  dynamic `import()`, `import('x').T`, and `import x = require()`.
  - Story 2.4 adds the inside rule: a file under `src/platform/` uses no `@/` specifier.
  - Story 2.21 adds the outside rule. A file outside the folder uses no `@/platform` or
    `@/platform/…`, no bare `@vilnacrm/platform-module`, and no relative path into `src/platform/`.
    Every `@vilnacrm/platform-module/<key>` it uses must be a key of the exports map.
  - Story 8.5 points that check at the installed manifest.
  - Each rule and each specifier form has a must-fail row.
- **RP-22. Import classification (round 9 re-check MISSED-A).** Story 2.4 adds
  `vilnacrm/platform-module/` to `import/internal-regex` in `eslint.config.mjs`. The specifier is
  then `internal` by name from the first key until after Story 8.5. As a result,
  `import/no-extraneous-dependencies` never reads a module file's own `package.json` for it, and
  `import/order` never regroups it when the package is installed.
- **RP-23. Every outside-imported platform file has a key (round 9 re-check MISSED-B, round 10
  census).** A moved file that a file staying outside the platform imports gets an exports key,
  added by the story that moves it, with its alias rows and its importers named. Three cases
  started it:
  - `./config/zod`: the jitless `z`, Story 2.5. The two `response-schemas.ts` files import it.
  - `./di/types`: a type-only barrel, Story 2.5. `module-registrar.ts` moves to
    `src/platform/di/types/`, not `src/platform/config/types/`, and Story 2.9 adds
    `RegistrarSource` to the barrel. The shell aggregator, the shell's registrar sources and every
    module `di.ts` import it.
  - `./live-region/alternating-mark`, Story 2.8. Two settings files import it.

  The round 10 census of 210 moved files added the rest. There are now 98 code keys and 4 data
  keys (RP-29 added the `ui-footer` catalog), listed by story at the top of Epic 2:
  - the area registrars (`…/di`) and token modules the aggregator and the module import;
  - single-purpose files such as `./env/raw-env` and `./errors/abort-error-detector`;
  - type-only barrels such as `./runtime-config/types` and `./session/types`;
  - `./reliability/remote-load-error` (Story 2.22, round 10 R10-2), which Story 3.3's loader
    imports.

  A per-file key keeps an eager file and a lazy one in separate share keys (ADR-017).
  `./routes` targets the `src/platform/routes/index.ts` barrel from Story 2.13 on.

  **Amended by RP-37 (2026-12-09): the key-form policy.** A key is a public API name for an area,
  not a folder. Its form is `./<area>` or `./<area>/<member>`. A type key is always
  `./<area>/types`, and no key starts with `./types/`. The `./ui/*` keys stay, because `ui` is
  the area name for `components/`. Story 2.23 makes the one-time renames before Story 8.1 freezes
  the key set and before Story 3.1 builds the share map:
  - `./errors` → `./api-errors`;
  - `./errors/{di,tokens,abort-error-detector}` →
    `./error-parsing/{di,tokens,abort-error-detector}`, plus a new `./error-parsing/types` for
    the `ErrorParser` and `ParsedError` types the `./errors` barrel re-exported;
  - `./error/{di,tokens}` → `./error-handling/{di,tokens}`;
  - `./types/https-client` → `./https-client/types`;
  - `./types/security-events` → `./security-events/types`;
  - `./types/observability` and `./observability/types` merge into `./observability/types`;
  - `./hooks/types` folds into `./notifications/types`.

  Kept as they are: `./notifications*`, `./hooks/use-notifications`, the nine `*/di` registrar
  keys, `./locale`, `./di`, `./di/container`, `./routes` and `./ui/*`. Every other key keeps its
  name; only its target moves. The renames net one key fewer: one merge and one fold remove two
  keys, and `./error-parsing/types` is new, so the 98 code keys become 97. In the bullets above, a
  folder named in a target (`src/platform/di/types/`, `src/platform/routes/index.ts`) is the
  pre-Story 2.23 path; architecture §4 maps it to the new one.

- **RP-24. Package shape (round 9 warnings).** The packed manifest has no `"type"` field, so
  bundlers read the emitted `.js` as `javascript/auto` and accept tsc's extensionless relative
  specifiers. The overlay sets `importHelpers: false`, so no `tslib` import ships.
  api-extractor runs once per code key, with one committed report per key. Story 8.2's
  packed-import check resolves a relative specifier by trying `<s>`, `<s>.js`, `<s>/index.js`, and
  `.d.ts` and `/index.d.ts` for declarations. crm does not type-check or lint the overlay; the
  platform-module companion pull request in Story 8.4 does.
- **RP-25. Platform route paths exist before the error fallback moves (round 10 R10-1).** Story
  2.10 creates `src/platform/routes/platform-route-paths.ts` with `PLATFORM_ROUTE_PATHS.home`, and
  `ErrorFallback` imports it relatively. A unit row pins it equal to the shell
  `ROUTE_PATHS.home`. Story 2.13 adds `signIn` and `settings` to the same file and exports it
  through the `./routes` barrel.
- **RP-26. Ambient declarations travel with the platform (round 10 re-check).**
  - **The MUI augmentation.** `src/styles/mui-augmentation.d.ts` (`customColors`, `customFonts`,
    `outlinedPill`) becomes the type file `src/platform/ui/theme/types/mui-augmentation.ts` in
    Story 2.10. Each file that relies on it carries `export type {} from
'./types/mui-augmentation'`, with the relative path adjusted. A scratch compile with crm's
    TypeScript 5.9.3 showed that this form applies the augmentation, is dropped from the `.js`,
    and is kept in the emitted `.d.ts`, so consumers of the package get it. `import type {}` is
    dropped from the `.d.ts`. A bare side-effect import ships an empty runtime module and breaks
    `type-files-imported-as-type-only`.
  - **The `*.svg` declaration.** crm keeps `src/assets/icons/svg.d.ts`, because the shell and the
    module import many SVGs. platform-module gets its own copy through the Story 8.1 overlay. That
    copy is outside crm's program, so the ambient module is never declared twice. Emitted
    declarations never name an SVG.
  - Story 8.1 adds an AC: the extracted tree type-checks with no file from outside it, with a
    must-fail row for a missing augmentation.
  - **Amended by RP-37 (2026-12-09).** Story 2.23 moves the type file to
    `src/platform/types/theme/mui-augmentation.ts`, beside the colour-theme type
    `palette-augmentation.ts`, under the unchanged key `./ui/theme/types`. The re-export form
    stays; each relying file's relative path changes with the move.
- **RP-27. Non-code assets reach `dist/` (round 10 re-check).** Story 8.2's packer copies every
  non-code file that an emitted `.js` imports relatively (today `vilna-logo.svg`) to the same
  relative place under `dist/`. The packed-import check resolves those files exactly. A bats row
  must fail on a tarball that lacks the asset.
- **RP-28. Aliases inside the platform (round 10 re-check, R10-3).**
  - **Story 2.10 widens the inside rule.** A `src/platform/` file uses no `tsconfig.paths.json`
    alias except `@vilnacrm/platform-module/<key>`, so not `@/`, `@auth`, `@stories/`, `@tests/` or
    `@scripts/`. It also uses no relative specifier that resolves outside `src/`. Each alias gets a
    must-fail row.
  - **Two moved stories are rewritten.** They import nothing under `.storybook/`: the outlet story
    uses a decorator local to `src/platform/`, and the fallback story uses a local no-op.
    platform-module's overlay `preview` supplies the global decorators.
  - **Interim edges.** Until its target moves, an edge from a platform file to a source file that a
    later story moves is a relative path. The moving story rewrites it, and `platform-is-leaf`
    proves at W20 that none remain. Each story lists its interim edges.

- **RP-29. Round 11 corrections folded into the stories (user decision, 2026-12-08).** After the
  guard stopped the loop at round 11, the user chose to fold the six blockers into the stories
  instead of running a sixth iteration. No round 12 reviews the fold. Each blocker fails closed,
  so a miss turns a gate red rather than shipping a defect.
  - **R11-1: moved tests reach crm-only code.**
    - Story 2.4 creates `tests/integration/platform/utils/platform-test-container.ts`, a child
      container built from the platform registrars only. Stories 2.5, 2.6, 2.7 and 2.9 extend it
      (2.7 re-points its observability registrar), and the aggregator tests that move import it.
    - Where a test checks the shell composition (`runtime-di`, `use-service`), the shell half stays
      in crm and gets a platform counterpart.
    - Stories 2.8, 2.10 and 2.19 replace `@/i18n` and the merged catalog with
      `create-platform-i18n.ts` and the moved platform catalogs. R-1 lists `tests/i18n/test-i18n.ts`
      as a fifth helper.
    - Story 2.8 keeps the `useConnectivity` half of `use-connectivity-store.test.ts` in crm and
      gives `lazy-catalog-loader.test.ts` test-local catalogs.
    - Story 2.7 gives the moved `pii-scrubber.test.ts` a test-local stage. The two-factor ordering
      row stays with the module.
  - **R11-2: test packages.** Story 2.7 rewrites the moved `unseen-failure-reporter.test.ts` with
    plain link-failure literals, and an `ApolloError` row stays with the module.
    `override-runtime-config.ts` and its test stay in crm, because they serve crm's e2e harness.
    Story 8.1 AC 7 requires every bare specifier to name an overlay devDependency or peer, with
    must-fail rows for `@apollo/client` and `@playwright/test`.
  - **R11-3: the Story 3.12 block split.**
    - Each user variant keeps its original glob, with the module wildcard replaced by `user`.
    - Each non-user variant keeps its glob and adds `ignores: ['src/modules/user/**']`.
    - AC 4 adds resolved-config probes: in a user `lib/` file, `@auth/a/b` and
      `@/modules/x/features/y/z` still fail, and a user `config/di.ts` keeps today's set.
  - **The copied mutation script reads `tsconfig.paths.json`**
    (`scripts/ci/mutation-related-tests.mjs:81`). The Story 8.1 overlay ships a
    `tsconfig.paths.json` with the per-key entries, `@tests/*` and `@/platform/*`, and the overlay
    `tsconfig.json` extends it, as crm's does. An AC 5 row requires it to exist.
  - **The Storybook SVG loader.** The Story 8.1 overlay carries `.storybook/svg-url-loader.cjs`.
    AC 7 resolves every literal `path.resolve(import.meta.dirname, …)` and `require.resolve(…)` in
    the overlay configs, with a must-fail row.
  - **Story 8.1 AC 6 versus Story 8.3.** The `tests/utils` helpers that import nothing from the
    shell or the module join Story 8.1's keep.list: `assert-result`, `config-block` and the three
    a11y files. Story 8.3's `test-utils.list` becomes a closed-set check with no copy step. AC 6
    gains the aggregator and merged-catalog must-fail rows.
  - **Warnings folded:**
    - R11-4: four data keys, adding `./ui/ui-footer/i18n/*.json`.
    - R11-5: platform-module's `*.svg` declaration comes from the overlay, not the keep.list.
    - R11-6: Story 2.15's importer list gains `session-renewal-loader.ts:5`.

### Owner rulings (2026-12-09)

RP-30 to RP-36 align this plan with crm#417 (plan in PR #418). RP-37 records owner decision O5. On
2026-12-10 the owner decided O6 (naming) and O7 (version line); see "Owner decisions (2026-12-10)".
RP-37 shifts Story 8.5 from W26 to W27, so the rulings below name W27 where the #417 alignment
draft named W26. Where they name a platform folder, they give today's path and the path after
Story 2.23 (W22); a staging key is the same before and after.

- **RP-30. Every rebase re-homes #417; W27 splits the route (OD3).** #419 stays one pull
  request. RP-15's one-time wave-start check becomes a standing rule.
  - **When.** On every rebase onto, or merge of, `main`, not only when a wave starts.
  - **What to read.** `git log <previous base>..origin/main` over `src/config/runtime`,
    `src/config/env`, `src/config/zod.ts`, `src/config/types/module-registrar.ts`,
    `src/utils/user-service-api-url.ts`, `src/utils/get-graphql-url.ts` and
    `tests/e2e/modules/user/features/notifications`.
  - **Before W27 (Story 8.5).** A #417 commit on `main` keeps `main`'s paths there. The rebase
    re-homes it into this pull request's layout:
    - `src/config/runtime/**` → `src/platform/runtime-config/**` before Story 2.23, and
      `src/platform/config/runtime-config/**` from Story 2.23 on;
    - `src/config/env/**`, except `preloaded-auth-token.ts`, `session-seed-source.ts` and their
      type files → `src/platform/env/**` before Story 2.23, and `src/platform/config/env/**`
      from it on;
    - `src/config/zod.ts` → `src/platform/config/zod.ts`, the same path before and after;
    - `src/config/types/module-registrar.ts` → `src/platform/di/types/module-registrar.ts`
      before Story 2.23, and `src/platform/types/di/module-registrar.ts` from it on;
    - `src/utils/{user-service-api-url,get-graphql-url}.ts` →
      `src/modules/user/lib/user-service/`;
    - `tests/e2e/modules/user/features/notifications/**` →
      `tests/e2e/modules/notifications/features/notifications/**`.

    A re-homed file that needs a new folder or entry gets its `exports` key, its alias rows in the
    four configs of Story 2.1 and its Story 2.21 rows in the same commit. A new key follows
    RP-37's key forms. The moves already made are `00712b581`, `797c0e4d4` and `24e22acc5`.

  - **From W27 on.** `src/platform/` and the staging aliases are gone. A #417 change to runtime
    config, env or flags is made and released in `VilnaCRM-Org/platform-module`; crm takes it
    through a pin bump by Story 8.5's release-pin machinery. Nothing is re-added under
    `src/platform/`.
  - **Comment.** The #417 path-mapping comment states both halves (OD6).
- **RP-31. Merge gate: the S18.6 origin switch and its soak (OD1).** Amends RP-16.
  - PR #420 merges only after #417 S18.6, the crm origin switch (a CloudFront alias move), and
    after its 14-day soak and the Terraform destroy (E11), which T18.6.4 follows.
  - O4 stays strict: no S3 back-fill of `/remotes/` for the soak, and no other AWS work.
  - RP-16's "unless the owner waives that" is dropped. A merge before S18.6 breaks the legacy AWS
    site: the frozen AWS build has no `/remotes/user/` tree, and the legacy render hits the
    zero-version rule of Story 3.6.
  - "DNS switch" is renamed "S18.6 origin switch" in this bundle and in ADR-007.
  - crm emits the cache classes CloudFront relies on for `/remotes/` (#417 CRM-FR-6): `immutable`
    only on exact per-version file lists, `no-cache` on every error. RP-17's E3 hand-off keeps
    only CloudFront's own error caching and header forwarding.
- **RP-32. Until D13 the pin is the image's own version (OD2).** From #420's merge to the
  D13 deletion pull request, the remote is built in crm and baked into the image.
  - **Record.** `scripts/build-remote-user.sh` writes `dist/federation/remote-user-version.json`,
    `{ "version": "<semver>-g<sha7>" }`, for the version directory it builds. #417's retained-
    assets and rollback lists never copy this file, so it always names the image's own build.
  - **Select.** `selectRemoteUserPin({ versions, named, own })`. A named version wins and must be
    in `versions`. Otherwise `own`, when given, wins and must be in `versions`. Otherwise zero
    versions return `null`, one returns it, and several throw. From Story 3.6 the render's call
    site always passes `own` and fails the start when the file is missing. Story 3.7's dev plugin
    passes no `own`.
  - **Served, never selected.** Earlier version directories that #417's CRM-AD-7 stages copy in
    answer 200 for documents still open on them. The render never pins them.
  - **Chart.** The chart leaves `APP_CONFIG_REMOTE_USER_ENTRY` unset. `remotes.user.current` and
    `remotes.user.retained[]` apply only after D13, when the remote comes from the `user-module`
    artifact (RP-11).
  - **Rollback image.** #417's `release-assets.json` and `release-retained.json` carry
    `remotes/user/<version>/**` beside `static/**`, so a rollback image still holds the remote it
    selects.
  - **Size.** Every baked and retained remote tree counts toward #417's 71.25 MB image gate
    (T18.1.7). The gate is not raised; an image over it escalates.
- **RP-33. Promotion and rollback in #417's terms (owner, 2026-12-09).** Amends RP-11
  "Promotion".
  - A change reaches production as a new `deploy/prod` commit, made through the same canary after
    `deploy/verify` and `deploy/test-e2e` succeed. There is no two-hour soak and no `deploy/prod`
    fast-forward.
  - The canary rule is #417 CRM-NFR-7 (T18.4.2). It covers `/remotes/` as well as `/static/`.
    K-17 is the recorded risk, not the rule.
  - A bare `service-rollback.yml` reset that drops a retained remote stays a failure mode until
    the org confirms that every promotion and rollback adds a commit (architecture §13 item 8).
  - Before a crm rollback, CI runs the RP-13 shared-version check against the remote pin the
    rollback keeps, so a mismatch fails in CI and not in every pod's init (Story 7.1).
- **RP-34. Flags live in the platform (OD4).**
  - #417's OpenFeature provider factory, its evaluation context, the per-document latch and
    `waitForFlag` (S18.3) live behind a new platform `exports` key, `./runtime-config/flags`. Its
    token goes in `./runtime-config/tokens` and its types in `./runtime-config/types`. Before
    Story 2.23 the folder is `src/platform/runtime-config/flags/`, and from Story 2.23 on
    `src/platform/config/runtime-config/flags/`, with its alias rows (R-4). From W27 it is the
    platform-module repository, released before crm imports it.
  - The shell bootstraps the provider from `src/index.tsx`, so the host provides it.
  - The remote reads flags through the platform token. It never calls `setProvider` and never
    imports `@openfeature/*`. An ESLint `no-restricted-imports` ban on `@openfeature/*` under
    `src/modules/user/**` lands with a must-fail fixture (issue #189 rot guard).
  - `@openfeature/*` is a platform `peerDependency`, not a Module Federation share key, and the
    remote does not bundle it. `./runtime-config/flags` is a platform code entry, so Story 3.1
    makes it a share key and Story 3.4's share-scope check covers it.
  - ADR-008 records that the SDK is a platform dependency and that M2 counts Module Federation
    dependencies only.
- **RP-35. Removing a flag the remote gates on (OD4).** A flag that remote code reads, such
  as #417's `userServiceK8sExposure` (T18.3.5), leaves the platform union, its default and the
  committed shell block only after no current or retained remote references it. During D13 that
  means no version directory the image serves; after D13, no version in `remotes.user.current` or
  `retained[]`. The order is: release the remote without the gate, let every retained version
  that still has it age out, then remove the flag. Until then the flag stays declared and
  rendered. Story 3.18 may also fail the start when a pinned remote's manifest names a flag the
  shell no longer declares; that check is optional.
- **RP-36. The FR-21 404 on static-web-server is #417's S18.1 decision (OD5).** Amends
  RP-14's last paragraph. #417 decides before S18.1 is implemented, from three options:
  - the v3 missing-asset rule on a pre-release, with an org waiver of the 14-day pin rule;
  - a second server, or a location, without fallback for `/static/` and `/remotes/`;
  - a fallback scoped by prefix, if the pinned release supports one.

  #419 adds a must-pass probe (Story 3.6 AC 2): a miss under `/remotes/` answers 404, its body is
  never the shell document, and it never carries `immutable`. If no option lands, #419 escalates
  rather than relaxing FR-21.

- **RP-37. The platform follows the module shape; package and repository stay (owner O5).**
  Amends RP-10, RP-23 and RP-26. `@vilnacrm/platform-module` and `VilnaCRM-Org/platform-module` (O3)
  are unchanged; the inside of `src/platform/` changes. ADR-008 "Internal layout" holds the tree.
  - **Layout.** `src/platform/` follows `config/module-shape.json` as `src/modules/user` does:
    - `config/` holds `zod.ts`, `env/` and `runtime-config/`;
    - `lib/<area>/` holds the infrastructure areas, such as `api-errors`, `error-handling`,
      `error-reporting`, `https-client`, `observability`, `reliability`, `routing`, `di` and
      `theme`;
    - `utils/<area>/` holds `error-parsing` and `live-region`;
    - `hooks/` holds the shared hooks and `use-service.ts`;
    - `components/` holds the `ui-*` seams, with `components/types/<component>/`;
    - `types/<area>/` holds the types of the `config`, `lib` and `utils` areas;
    - `features/` holds three infrastructure slices without routes: `session`,
      `notification-outlet` and `connectivity`, each with feature-allowed folders only.

    Module-level `store/` and `transformers/` are allowed and stay empty. The root keeps
    `package.json` (the `exports` map, still no `.` key) and `README.md`, and has no `index.ts`.
    Tests mirror the tree, and `tests/integration/platform/utils/` becomes `helpers/`, so
    `platform-test-container.ts` moves there.

  - **The same gates as a module.** `config/module-shape.json` gains a `platform` block (`root`,
    `testsRoots`), and `tests.moduleAllowedFolders` gains `config`, `hooks` and `utils`, a
    reviewed shape change, not a relaxation. Eleven intra-module dependency-cruiser rules are
    rewritten in place over one capture constant, `(src/modules/[^/]+|src/platform)`; the four
    inter-module rules stay on `src/modules` only, so the platform stays a leaf sink with no
    carve-outs. One platform-only rule, `platform-shared-layers-no-feature-import`, takes the
    count from 54 (after Story 2.21) to 55. Each parameterised rule gains a must-fail fixture
    rooted at the platform. The platform feature globs join `LOGIC_SOURCE_GLOBS` in
    `config/di-collaborator-policy.js`. A resolved-ESLint before/after diff proves that no moved
    file lost a selector. `make new-platform-area` and `make new-platform-feature` print, never
    rewrite, the order-sensitive lines, and `make verify-scaffold` covers both.
  - **Keys.** Keys are area names, not folders. RP-23 as amended holds the key forms and the
    renames. `platform-specifier.test.ts` gains a key-form row, a target-shape row and a
    README-table row, each with must-fail fixtures.
  - **Identity keys.** Every stateful or identity-bearing key stays a `strictVersion` singleton
    share key and never a runtime expose: `./session`, `./di/container`, `./di`,
    `./notifications`, `./connectivity`, `./api-errors`, `./https-client/http-error`,
    `./observability/session-correlation` and every `*/tokens` key. Story 3.1 gains a must-fail
    test for it. ADR-008 records the runtime facts behind this.
  - **Order.** Stories 2.16 to 2.22 run unchanged on today's paths; architecture §4 maps their
    historical `p/` paths to the new ones. New Story 2.23 runs alone in W22, after 2.22, in
    per-area green commits. The old Story 2.23, the gate-policy pack, becomes Story 2.24 at W23.
    Epic 8 moves to W24–W27 (Story 8.1 W24 to Story 8.5 W27), and Epic 3 onward moves one wave
    later. The plan is 65 stories in 47 waves. Story 8.5 deletes the platform block, the
    platform-only rule, its fixtures and the platform generators from crm. The A29 spike is
    scheduled before Epic 3.
  - **Unaffected.** RP-28 holds: Story 2.21 proves that no interim edges remain before Story
    2.23 moves anything.
  - **Rejected.** Option B, `src/modules/core`: every shell and module edge into it fires the
    module-isolation rules, which would need carve-outs in exactly the rules that define a module.
    Option C, no package with the shell exposing shared code: it reverses O3 and runs
    `user-module`'s tests on doubles. Rename-only in the flat layout gives no shape parity; it stays
    the fallback if the move is declined. Running the reshape and the pack together in W22 breaks
    the one-story-per-file-per-wave rule.
  - **Facts at `e53aec66a` (Story 2.15 landed).** The staging map holds 94 keys, and
    `tsconfig.paths.json` 94 static entries; RP-23's 98 code keys and 4 data keys are the count
    after Story 2.22. `src/platform/` has 22 top-level folders. Five platform code files import
    by self-specifier. There are 51 dependency-cruiser rules today and 54 after Story 2.21. The
    platform has 165 test files (141 unit, 24 integration). Lines naming `src/platform`: 18 in
    `eslint.config.mjs`, 31 in `config/di-collaborator-policy.js` and 12 in
    `.dependency-cruiser.js`. `scripts/ci/mutation-scope.mjs` names no platform path. Per-area
    registrars already have module precedent (the user module's `features/auth/di.ts`,
    `features/settings/di.ts` and `lib/apollo/di.ts`). The harness image story is Story 5.5.

### Superseded and amended decisions

- **D4** holds for the pipeline shape, but the pipeline runs in platform-module. The remote installs
  the platform from a platform-module release, never from a crm asset.
- **D7** is superseded by RP-11. **D14** is superseded by RP-18.
- **RP-16** is amended by RP-31 (OD1, 2026-12-09): no waiver, and the merge waits for the
  end of the S18.6 soak. **RP-11** "Promotion" is amended by RP-33. **RP-12** "After #417" is
  amended by RP-32. **RP-14**'s server choice is settled as RP-36. **RP-15**'s wave-start check
  is amended by RP-30.
- **RP-9** is reversed by O7 (owner, 2026-12-10): the platform starts at 0.1.0 and graduates only
  with a `Release-As` trailer. **Q-A** is answered by O6, which supersedes O5's names.
- **RP-10**, **RP-23** and **RP-26** are amended by RP-37 (owner O5, 2026-12-09): the platform
  root drives the shape rules, keys follow the key-form policy with the listed renames, and the
  MUI augmentation type file moves under `types/theme/`. **RP-6**'s Story 2.23 is now Story 2.24.
- **RP-18** is amended by the owner (2026-12-08): crm-infrastructure#62 is rewritten in place for
  Kubernetes as a sub-issue of crm#417, rather than closed as not planned and refiled under #417;
  crm#430 is closed as a duplicate of #62.
- **D8** is amended by RP-1 and RP-2: notifications is a crm module, not "a shell module".
- **D11** now also covers platform-module (Story 8.1).
- **D13** is unchanged; the deletion waits for the Kubernetes serving issue, crm-infrastructure#62
  (RP-16, RP-18).
- **M1** keeps its rule; its path text changes per RP-8. **M2** holds as narrowed in RP-7.
- **W1** shrinks to the harness image and the gate-policy pack.
- **RP-2 addendum.** Epic 2 moves `@/lib/notifications` (the outlet store) into the platform.
  After Story 8.5 the notifications module imports it as `@vilnacrm/platform-module/notifications`.
- **Research file.** The research is dated evidence. Its superseded passages stay, each marked
  inline with the RP decision that supersedes it.

### Owner questions (the assumptions above stand until answered)

- **Q-A.** Answered 2026-12-10 (O6): repositories `platform-module` and `user-module`, packages
  `@vilnacrm/platform-module` and `@vilnacrm/user-module`.
- **RP-9.** Answered 2026-12-10 (O7): no. platform-module starts at 0.1.0 and stays on 0.x until the
  owner declares its API stable.
- **RP-16.** Answered 2026-12-09 (OD1, RP-31): no. The merge waits for the S18.6 origin switch
  and the end of its soak.
- **RP-15.** Renumber #418's planned ADR rather than #420's.
- **RP-14.** Answered 2026-12-09 (OD5, RP-36): #417 decides it before S18.1 is implemented.
- **RP-11.** Who opens the crm values pull request that bumps `remotes.user`: Renovate or the
  user-module release App. Is a retention count of 5 right? Do user-module pull requests get
  previews? Org ADR-28 covers crm and website only.

### Owner answers (2026-12-08)

- **RP-18.** Close crm-infrastructure#62 and refile under #417, or rewrite it in place? Answered:
  rewrite in place. #62 is reopened, rewritten for Kubernetes and linked as a sub-issue of
  crm#417; crm#430 is closed as a duplicate of it (RP-18 as amended).

### Owner decisions (2026-12-09)

OD1–OD6 are owner decisions of 2026-12-09. They are separate from the design decisions D1–D14.

- **OD1 (RP-31).** PR #420 merges only after the #417 S18.6 origin switch, a CloudFront alias
  move, and after its 14-day soak and the Terraform destroy (E11), which T18.6.4 follows. O4
  stays strict: no S3 work for `/remotes/`. RP-16's waiver is dropped, because a merge before
  S18.6 breaks the legacy AWS site.
- **OD2 (RP-32).** Until D13 the chart leaves `APP_CONFIG_REMOTE_USER_ENTRY` unset, and the render
  selects the image's own build-recorded remote version. Retained and rollback directories are
  served but never selected. `remotes.user.current` and `retained` apply only after D13.
- **OD3 (RP-30).** #419 stays one pull request. #417 tasks that land on `main` before W27 keep
  `main`'s paths, and #420 re-homes them on every rebase. #417 tasks touching runtime config, env
  or flags that land after W27 are made and released in platform-module, and crm bumps the pin.
- **OD4 (RP-34, RP-35).** #417's provider factory, latch and `waitForFlag` live in the platform
  behind `./runtime-config/flags`. The shell bootstraps it, and the remote reads flags through the
  platform token and never imports `@openfeature/*`. A flag the remote gates on is removed only
  after no current or retained remote references it.
- **OD5 (RP-36).** #417 decides the FR-21 404 remedy on static-web-server 2.44.x before S18.1 is
  implemented. #419 adds a must-pass probe: a miss under `/remotes/` answers 404, never the shell,
  never `immutable`.
- **OD6.** The main session posts the alignment note on PR #418 and the path-mapping comment on
  #417, reusing the Story 2.5 comment draft. The implementation run never posts; it records the
  two links in the PR #420 note once they exist.
- **O5 (RP-37).** "The platform follows the module shape; package and repository stay." The
  inside of `src/platform/` follows `config/module-shape.json` with the same rules as a module.
  The package and the repository stay separate from crm; O6 supersedes the names O5 used.
- **O3's waves (RP-37).** O3 is unchanged in substance: the platform moves to its own repository
  before the user module does. The owner accepted the one-wave shift of its wave numbers: Story
  8.1 creates the repository at W24 (was W23), and Story 8.5 installs the package at W27 (was
  W26).

### Owner decisions (2026-12-10)

- **O6 (naming; supersedes O5's names).** VilnaCRM uses Module Federation, and each extracted
  repository and package is named `<name>-module`: `VilnaCRM-Org/platform-module` with package
  `@vilnacrm/platform-module`, and `VilnaCRM-Org/user-module` with package `@vilnacrm/user-module`.
  O5's "package and repository stay" still holds for keeping them separate from crm; the earlier
  names `crm-platform` and `crm-user` are superseded, and every specifier is fixed from this
  rename on. The Module Federation container identifiers (`crm_shell`, `user`) are not renamed.
  This answers Q-A.
- **O7 (version line; reverses RP-9).** platform-module's first release is 0.1.0 (tag `v0.1.0`,
  tarball `vilnacrm-platform-module-0.1.0.tgz`), not 1.0.0, and it stays on 0.x until the owner
  declares its public API stable. user-module also starts at 0.1.0 under the same rules. While the
  base major is 0, a breaking change needs at least a minor bump, a compatible change at least a
  patch bump and a fix a patch bump. A bump from 0.x to 1.0.0 or above passes only with a
  `Release-As: <head version>` trailer on a commit in the checked range. From 1.0.0 the existing
  rules apply. The consequence, recorded honestly: `requiredVersion` stays `^<installed version>`
  with `singleton` and `strictVersion`, and `^0.1.0` admits only `0.1.x`, so every minor
  (breaking) platform release is a coordinated release in which the shell and every remote move
  together; patches stay host first.

## Subagent Execution Log

| Phase    | BMAD command           | Owner           | Artifact                                      | Rounds |
| -------- | ---------------------- | --------------- | --------------------------------------------- | ------ |
| Research | `analyst`              | Opus subagent A | `research-…` §1–6, §8 (code coupling)         | 1      |
| Research | `analyst`              | Opus subagent B | `research-…` §7 (MF, performance, infra)      | 1      |
| Research | review                 | main agent      | merged A and B; corrected install facts       | 1      |
| Brief    | `create-brief`         | Opus subagent   | `brief-…` (KPI-1 to KPI-12)                   | 1      |
| Brief    | review                 | main agent      | accepted; answered Q-A, Q-E, Q-F below        | 1      |
| PRD      | `create-prd`           | Opus subagent   | `prd-…` (FR-1 to FR-50, NFR-1 to NFR-22)      | 1      |
| PRD      | review                 | main agent      | accepted its 8 assumptions; see below         | 1      |
| Arch     | `create-architecture`  | Opus subagent   | `architecture-…` (AD-1 to AD-16)              | 1      |
| Arch     | review                 | main agent      | amendments M1–M5; PRD FR-2, 14–17, 28         | 1      |
| ADRs     | `architect`            | Opus subagent   | ADR-007 revised, ADR-008 drafted              | 1      |
| ADRs     | review                 | main agent      | fixed FR-26, FR-46, AD-16, §17 FR-17 row      | 1      |
| Epics    | `create-epics-stories` | Opus subagent   | `epics-…` (7 epics, 58 stories)               | 1      |
| Epics    | review                 | main agent      | M6; fixed FR-6, FR-24, FR-42, arch §4/§10/§12 | 1      |

PRD review notes: KPI-5 widens to all 11 URLs `lighthouse/constants.js` audits (7 user URLs). The
profile's `lighthouse_mobile: 85` and the CI assertion 0.84 are both kept; the FR/NFR gate scores
against 0.85. A new ADR takes the next free number in `docs/adr/README.md` (008), since the ADR
numbers CLAUDE.md cites (003 browser matrix, 008, 009, 011, 017) predate the ADR purge.

### Surrogate answers to the brief's open questions

- **Q-A, names.** The repository was `VilnaCRM-Org/crm-user` and the platform package
  `@vilnacrm/crm-platform`, both provisional. O6 (2026-12-10) superseded them with
  `VilnaCRM-Org/user-module` and `@vilnacrm/platform-module` under the `<name>-module` rule.
- **Q-E, user route paths.** The remote owns its route paths and declares them in its route
  contract. The shell keeps only its own paths plus one platform contract constant, the sign-in
  path that `ProtectedRoute` redirects to. The route-coverage gate reads the composed route set.
- **Q-F, version mismatch.** A shared-singleton mismatch is a load failure: the user routes show
  the accessible `RouteError`, the shell keeps working, and the console error fails the composed
  e2e console gate (KPI-11).
- **Q-B, Q-C, Q-D, Q-G** are technical and go to the architecture: the gate-copy sync mechanism,
  `requiredVersion` for tarball-URL dependencies, pre-seeding the MF snapshot, and when the remote
  registers its eager catalog.

### Architecture review: main-agent amendments

The architecture answers Q-B (AD-15, gate policies pinned by digest to a crm release asset), Q-C
(explicit `version` and `requiredVersion` derived from the installed manifests), Q-D (no snapshot
pre-seeding; the shell registers the pure `remoteEntry.js`) and Q-G (the `./routes` expose
registers the eager catalog before it returns). It proves from the react-router 7.18.5 source that
`patchRoutesOnNavigation` runs on the initial load and for paths that match only `*` (D2 holds).
The main agent accepted AD-1 to AD-16 and the six recorded assumptions, with these amendments,
folded into the architecture and the PRD:

- **M1. Share keys where the remote has no fallback are provided by path (corrected in round 2).**
  Keys whose remote side is `import: false` (`react*`, `tsyringe`, `reflect-metadata`, every
  platform entry) are explicit keys, never prefixes. Round 2 proved the first version of M1 wrong:
  a bare-request provide key is provided only when the providing build resolves that request, and
  only path requests are force-included (`@module-federation/enhanced/dist/src/lib/sharing/
ProvideSharedPlugin.js:94-104, 183-200`). So each platform key gets a host-side `import` that is
  a path request to its source (`./src/platform/<exports target>`, from `src/platform/package.json`
  `exports`); package keys stay bare because the shell imports them. Story 3.4 proves the built
  shell share scope holds every such key, with a must-fail fixture, before discovery lands.
- **M2. `@module-federation/runtime` is the only new production dependency.** The rspack plugin
  aliases `@module-federation/runtime$` to its bundled runtime
  (`@module-federation/rspack/dist/ModuleFederationPlugin.js`), so importing the runtime API from
  it is the same instance. `@module-federation/enhanced` stays a devDependency, because it would
  pull the DTS plugin (`ws`, `undici`, `adm-zip`, `isomorphic-ws`), the CLI and the manifest plugin
  into the closure that `make scan-dependencies` and `make lint-licenses` score. Supersedes D5's
  "both MF packages move to `dependencies`".
- **M3. Named registrar sources.** A failed remote `./di` must not reject the shell's DI
  registrations. `ContainerProvider` sources are named and settle independently; `load('user')`
  rejects with `RemoteLoadError`. On `cb7b54f2a` no file outside `src/providers/di` and the user
  module calls `useService`.
- **M4. Dev port.** The `dev-remote-user` compose service takes a port declared in `.env.example`,
  not a hard-coded 3002.
- **M5. ADR-007 status.** Its content is revised to D1–D14, AD-1 to AD-16 and M1–M4 now; the status
  stays Proposed until the owner approves and the FR-48 measurement passes, which the last story
  records.

Checked against the installed packages: serve-handler keeps a leading `!` in `glob-slash.js` and
falls back to minimatch (`index.js:59`), so the `!/remotes/**` rewrite of AD-12 negates as
designed; the bats 404 case still pins it (risk K3).

The architecture also corrects research §7.2: the e2e console gate fails on `console.error` and
`pageerror` only (`tests/e2e/utils/fixtures.ts:64-65`), so a version mismatch is detected as a thrown
`strictVersion` load error, the `remote-contract` spec and `make check-remote-contract` (FR-16,
KPI-11 amended in the brief and PRD).

### ADR review

ADR-007 is revised in place to D1–D14, AD-1 to AD-16 and M1–M5 and stays Proposed (M5); ADR-008,
"A versioned platform package shared by the shell and every remote", is drafted with four options
(`src/platform` plus the specifier, chosen; a Bun workspace; an `@/platform` alias; a separate
repository from day one) and indexed in `docs/adr/README.md`. Both pass `lint-docs.ts adr`,
`links` and `references` (run against a scratch git index that includes them, because the gates
read only tracked files), markdownlint and Prettier. References to make targets that do not exist
yet are worded as "the `x` target" so `lint-doc-references` stays green until they land.

The ADR pass surfaced three contradictions, fixed in the PRD and architecture:

- FR-46 and AD-16 said "Approved"; they now say Approved before merge, after owner sign-off and
  the FR-48 measurement (M5).
- FR-26 and journey J2 said "a public route reloads once"; they now follow AD-6: reload once only
  when no session token is held, since the shell cannot tell a public user path from an
  undiscovered one.
- The architecture's FR-17 traceability row named `enhanced`; it now names `runtime` (M2).

### Epics review

The epics stage wrote 7 epics and 58 stories in 39 waves (wave 1: Stories 1.1, 2.1 and 2.3), with
every FR and NFR mapped, assumptions A1–A20, and two commit series that are judged green only at
their end: series D (Stories 3.9 → 3.10, because the module's DI tokens are `Symbol('…')`, so user
code may live in one build at a time) and series L (Stories 3.4 → 3.11, Lighthouse assertions only).
It found seven contradictions (C1–C7) and resolved them in the stories; the main agent folded them
back into the upstream artifacts:

- **M6. The generated user-service contract stays at `src/api/` in this pull request.** Moving it
  would re-point the `collectCoverageFrom` exclusion, which the gate ratchet compares as a set with
  `no-grow` (`scripts/ci/gate-ratchet/compare.mjs:42-54`) and reads as "exclusion added", or drop
  it, which would pull 20 generated GraphQL document constants into coverage and the Stryker scope
  under `break: 100`. The FR-6 rule names `src/api/generated/` as the module's one generated
  dependency and FR-7's rule bans every other `src/**` file from it; `user-module` keeps the same
  paths, and the deletion pull request removes the folder and its exclusion from crm. This replaces
  the epics stage's A1 (drop the exclusion) and the architecture's §4 move. Story 2.12, FR-6, and
  architecture §4, §10 and §12 now say so.
- C2: `PLATFORM_ROUTE_PATHS` carries `settings` as well as `signIn`, because the shell navigation
  links it (`navigation-items.ts:47`); FR-24 and architecture §5 updated.
- C4: the brief's "both MF packages enter `dependencies`" now follows M2.
- C5: the companion's browser and contract lanes need crm release assets that exist only after this
  pull request merges; FR-42 records it, and W1 below carries it to the owner.
- C7: `ui-footer` and `ui-shell-content` become platform `ui` entries and `AppLayout`'s width does
  not change (NFR-7); architecture §4 updated.
- C3 and C6 are ordering constraints already handled by series D and A7.

The planning artifacts sit under `**/planning-artifacts/`, which `.markdownlintignore` excludes from
`make lint-md`; their only markdownlint findings are MD013 on table rows.

## Validation rounds

| Round | Verdict | Blocking                                                                                                                          | Warnings | Action                                      |
| ----- | ------- | --------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------- |
| 1     | FAIL    | R-1 move map, R-2 seed recipe, R-3 platform keys, R-4 pack                                                                        | 17       | correction pass, iteration 1                |
| fix 1 | —       | all 20 findings applied; Story 6.7 added (59 stories, 41 waves)                                                                   | —        | readiness round 2 (Fable medium)            |
| 2     | FAIL    | R2-1 platform keys provided only when the host imports them (M1 premise false)                                                    | 17       | correction pass, iteration 2 (Fable medium) |
| fix 2 | —       | R2-1 to R2-18 applied; Story 3.17 added (60 stories, 41 waves)                                                                    | —        | readiness round 3 (Fable medium)            |
| 3     | FAIL    | R3-1 initial-entrypoint budgets stop counting shared chunks after federation                                                      | 12       | correction pass, iteration 3 (Fable medium) |
| fix 3 | —       | R3-1 to R3-13 applied; initial load set enforced in Story 3.4 (60 stories, 41 waves)                                              | —        | readiness round 4 (Fable medium)            |
| 4     | FAIL    | R4-1 to R4-5: 404 fallback without document headers, a forward verification, the load set unasserted, a path filter, the DI rules | 8        | correction pass, iteration 4 (Fable medium) |
| fix 4 | —       | R4-1 to R4-13 applied; two platform DI entries, load set fails closed (60 stories, 41 waves)                                      | —        | readiness round 5 (Fable medium)            |
| 5     | FAIL    | R5-1 `/remotes/user/` directory URLs fall to serve's listing: 200 HTML with no headers                                            | 9        | correction pass, iteration 5 (Fable medium) |
| fix 5 | —       | R5-1 and seven warnings fixed, three accepted (A52, A54, A55); 60 stories, 41 waves                                               | —        | readiness round 6 (Fable medium)            |
| 6     | PASS    | none                                                                                                                              | 8        | planning complete                           |

Round 1 verified as true against the code and libraries: the react-router 7.18.5
`patchRoutesOnNavigation` proof; MF 2.9.4 `provideExternalRuntime` / `externalRuntime`,
`asyncStartup`, the `new Function` in `getPublicPath`, and pure-entry registration skipping the
snapshot; `@module-federation/runtime` 2.9.4 in `bun.lock`; the `!/remotes/**` negation; decorator
metadata through tsc; settings as the only `useService` caller; the `Symbol` tokens; the i18n key
counts (143 / 113), the 11 Lighthouse URLs and 23 route keys. It found two claims false: the move
map did not close the import graph (R-1), and the seed gate could not cover the remote without a
recipe change (R-2). No story edits a ratchet-guarded value or needs a label.

Main-agent decisions for the iteration-1 correction pass:

- R-1: a piece the module or platform renders directly becomes a platform `ui/*` entry; a shell
  prop or slot only where a platform entry would import shell code.
- R-4: one pack, built by `pack-gate-policies`: repository-agnostic policy files by digest, and the
  extracted threshold values of every ratchet-guarded file, compared in `user-module` with the
  ratchet's own extractors and per-key direction (equal or stricter passes), so "same thresholds"
  does not require byte-identical repository-specific configs. An Epic 6 story builds the weekly
  drift job.
- R-9 misread M6: the module imports the generated contract from `src/api/generated/` directly.
  The fix adds must-fail fixtures that the FR-6 rule admits it and the FR-7 rule rejects shell use.
- R-10: one name, "fallback C (ADR-007 option C)": the shell imports the user route registry and
  DI registrar at build time instead of through federation; from source in this pull request, from
  the `user-module` package after the split.

Iteration-1 correction pass (Opus subagent): the move map was rebuilt and re-checked import by
import (none unplaced; 11 boundary edges remain, each removed by a named story). `error-boundary`
splits: `UIErrorBoundary`, `ErrorFallback` and their styles, i18n and types become platform
`ui/error-boundary`, while the route-error family stays shell. `UINotificationOutlet` becomes a
platform `ui/notification-outlet` entry. The pack is (a) repository-agnostic policy files by digest
plus (b) ratchet snapshots of every manifest-guarded file compared with `compareSnapshots`, and
`config/di-collaborator-policy.js` splits its repository paths into
`config/di-collaborator-paths.js`. The generated-contract ban for shell files is an ESLint rule,
because dependency-cruiser excludes `src/api/generated` edges. Story 6.7 builds the drift job.

From round 2 on, the planning stage closes on Fable at medium effort (owner, 2026-12-07).

Round 2 (Fable medium) confirmed round-1 blockers R-1, R-2 and R-4 resolved; R-3 was resolved as
written but rested on M1's false premise, which became R2-1. Main-agent decisions for iteration 2:
platform keys provided by path request (M1 corrected); D4's placement rule applied literally (a
file is platform only if a shell or platform file imports it at the end state); a pinned,
checksum-verified `git-filter-repo` in the bootstrap script; the registry imports the module's
`index.ts` expose from Story 3.5; while the remote builds here its served version is the crm
release version, so every deployed build gets a fresh immutable path; Story 7.4 is marked
externally blocked on the owner's ADR approval; a composed-lane spec covers the one remote retry.

Iteration-2 pass (Fable medium): platform keys carry a host path-request `import`; the rspack
native half could not be read, so assumption A29 makes the Story 3.4 share-scope check on the
built shell the proof, with a lazy share-anchor module as the fallback. The main agent then named
the shell importer of each bare package key in architecture §7, per the
`module-federation-shared-provision` skill. D4 applied literally moves eight module-only files
(five hooks, `ui-form-field`, `ui-form-input-field`, `ui-link-button`) plus `ui-offline-notice`
into the module. Story 3.17 stamps the crm release version into the remote's `package.json` in the
release commit; non-release builds reuse a version, so the handoff asks the sandbox to serve
`/remotes/**` `no-cache` (C10).

Round 3 (Fable medium) found R2-1 to R2-18 resolved and all 41 waves free of same-file collisions
and forward verifications. Its one blocker, R3-1: once the shell federates, non-eager shared
modules leave the entry chunk for async chunks that start-up awaits, while the Rspack raw hint and
`scripts/bundle-size-report.mjs` count the entry only, so the initial-entrypoint budgets would stop
measuring react, MUI, emotion, i18next, the router and the platform: a gate weakened in effect with
no value changed. Main-agent decision for iteration 3: both budgets are enforced on the **initial
load set** (entry chunks plus every shared and remote chunk start-up awaits, read from build stats
or the shell manifest): raw by an rsbuild after-build hook that fails every production build, as
the Rspack hint does today; gzip by the bundle-size report; each with a must-fail fixture, in
Story 3.4 so the fallback-C trigger can fire there. No budget value changes.

Iteration-3 pass (Fable medium): the premise held in the reference source
(`ProvideSharedModule.js:81-83`, `ConsumeSharedModule.js:88-90` wrap non-eager shared modules in
an async block; rsbuild writes async chunks under `static/js/async`, which the report skipped).
Story 3.4 adds `scripts/initial-load-set.js` (from build stats, written to
`dist/federation/initial-load-set.json`, because the manifest's `shared` type cannot tell a
consumed key from a provide-only one), an after-build raw check and the gzip sum, each with
must-fail fixtures sized from the budget file. The ≈ 428 / 138 KB estimate is a floor: shared
packages keep all their exports, so Story 3.4 AC6 decides. The serial-depth claim was wrong (every
URL gains a hop to the awaited shared chunks), so Story 3.11 renders a preload link per awaited
shared chunk. `react/jsx-dev-runtime` is a development-only key. Story 4.1 keeps holding each user
route's summed figure to the gzip entry budget (stricter than report-only; kept). The built-remote
against built-shell share comparison moved to Story 3.6, before the first browser load in 3.10.

Round 4 (Fable medium) found R3-1 to R3-13 resolved in the text and five blockers, each confirmed by
the main agent against the code:

- R4-1: without `serve -s`, a missing `/remotes/**` file is answered with `dist/404.html`, a byte
  copy of the shell (serve-handler `index.js:492-511`), and `serve.json` gives the CSP and the other
  document headers to `/index.html` only.
- R4-2: Story 3.17 (wave 22) is verified by the Story 3.6 probe (wave 25).
- R4-3: no check asserts what the initial load set contains, so an empty set passes.
- R4-4: `bundle-size.yml` is path-filtered and misses the new build inputs.
- R4-5: the two DI-bridge rules target the whole DI folder, which the single `./di` entry puts
  the container holder in.

Main-agent decisions for iteration 4:

- R4-1: `/404.html` gets the same document rule as `/index.html` in the header policy, and the
  `security headers` probe asserts it on a missing remote file, with a must-fail fixture. This
  only adds headers; no floor moves.
- R4-2: Story 3.17 depends on 3.2 and 3.6, moves after wave 25, and is verified by the
  pull-request probe and Bats.
- R4-3: `scripts/initial-load-set.js` fails closed, and an e2e control proves the set against the
  real build.
- R4-4: every path-filtered workflow that builds the shell or the remote lists the new inputs, and
  a tooling test keeps them listed.
- R4-5: the platform gets two entries, `./di` (the `useService` bridge) and `./di/container` (the
  holder). Both rules retarget the bridge file, and the dead `use-service` exemption is removed.
- Two warnings are taken as blockers because each weakens a gate in effect. R4-6: Story 4.1 holds
  each user route's summed figure to the raw budget as well as the gzip one. R4-9: the wiring added
  to `src/index.tsx`, which coverage excludes, moves into covered classes.

Iteration-4 pass (Fable medium; resumed after the weekly limit reset) applied R4-1 to R4-13 with
no warning left open: `/404.html` carries the document rule and a `loadPolicy()` floor; Story 3.17
moved to wave 26; `scripts/initial-load-set.js` fails closed and
`tests/e2e/federation/initial-load-set.spec.ts` proves the set on the built shell; a tooling test
keeps the `bundle-size.yml` filter complete; `./di` and `./di/container` are separate platform
entries; the raw budget holds each user route's sum; the boot wiring lives in
`ShellRegistrarSource`, `SessionSeedSource`, `RemoteRegistrarSource` and
`RemoteModuleLoader.warm`, and `entry-wiring.test.ts` pins that `src/index.tsx` gains no branch.

Main-agent rulings on the three places the pass did not apply a decision as written:

- A44 (accepted): the aggregator import leaves `src/index.tsx` for `ShellRegistrarSource`, so
  `no-di-config-import-outside-composition-root` names that one file where the dead `use-service`
  line was. The edge is the same, still a dynamic `import()`, now under coverage and mutation,
  with fixtures both ways; the list does not grow. Not a loosening.
- A45 (accepted): `dockerfile-performance.yml` lists no bundle input and checks image layers, so
  it keeps its filter; `bundle-size.yml` is the one path-filtered workflow that builds the shell.
- A46 (accepted): the load-set spec cannot use the shared guard, because its second case needs an
  uncaught start-up error and the guard has zero tolerance for `pageerror`. It records both lists
  itself and asserts them in full (an unexpected or a missing line fails), as the mobile specs
  import `test` directly; the shared guard and its allowlist are untouched.

Round 5 (Fable medium) found R4-1 to R4-13 resolved and one blocker, R5-1, confirmed by the main
agent in serve-handler 6.1.7. The `!/remotes/**` rewrite leaves directory URLs under
`/remotes/user/` unrewritten, and `directoryListing` is unset, so they are answered with a 200
HTML listing that is built without `getHeaders` (`index.js:644-672`): no CSP, X-Frame-Options,
nosniff, HSTS or CORP. Today `serve -s` rewrites them to the shell, so the gap is new. Main-agent
decision for iteration 5: `"directoryListing": false` in the header policy and the generated
`serve.json`, a `loadPolicy()` floor that refuses a policy without it, and probe requests for
`/remotes/user/` and `/remotes/user/<version>/` that assert 404 with the document headers, with a
must-fail fixture server that answers with a listing.

The iteration count follows the skill's definition: one iteration is a correction pass plus a
readiness re-run, so round 5 closed iteration 4, and iteration 5 is the last the guard allows.

Iteration-5 pass (Fable medium): Story 3.6 disables directory listing in the policy (schema
`const: false`), the generator, the runtime renderer and `serve.json`, adds the `loadPolicy()`
floor and probes `/remotes/user/` and `/remotes/user/<version>/` in both boots (AC 11-12). A node
check against serve-handler 6.1.7 confirmed the key validates, the three directory URLs now answer
404 with `404.html` and its document headers, and `/`, `/remotes/` and `/static/` still answer the
shell. Accepted warnings: A52 (a JSON 404 carries no headers, reachable only with
`Accept: application/json`, `index.js:554-557`), A54 (provable on the first CI run only), A55 (the
`features/*/stores/index.ts` exemption still serves the scaffold template). Story 3.4 keeps
`tests/e2e/federation/**` out of the local-only `chromium-dev` lane, which gates nothing in CI.

Round 6 (Fable medium) passed with no blocking finding. It reproduced R5-1's fix in process on
serve-handler 6.1.7 (six `/remotes/user/` directory URLs answer 404 with `404.html` and the full
document headers; ajv with `@zeit/schemas` accepts the planned `serve.json`), confirmed R5-2 to
R5-10, enumerated every response class the production server emits, and re-checked traceability
(FR-1–FR-50, NFR-1–NFR-22, AD-1–AD-16), the 41 waves and gate safety: the one guarded-file edit is
the `jest.config.ts` `moduleNameMapper`, which the ratchet does not extract, and no story needs a
`gate-relaxation` or `adr:not-required` label.

### Re-plan rounds (owner review, 2026-12-08)

The owner review re-opened planning, and the guard restarted at five iterations. Each round ran a
readiness reviewer and two independent adversarial re-checks: a toolchain lens and a
sequencing lens. From iteration 4 on, a read-only census ran before the fixes.

| Round | Verdict | Blocking (reviewer + re-checks)                                                                                                                                                                              | Action                                         |
| ----- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| 7     | FAIL    | R7-1 to R7-3 and M-1 to M-3: the version stamp, the gate tools, the dev pin, zero-version prod lanes, exports targets                                                                                        | iteration 1 rewrote the bundle and ADRs        |
| 8     | PASS    | the re-checks refuted the PASS with MISSED-1 to MISSED-6 (aliases, `@/` inside the platform, peers, pin flag, render deps)                                                                                   | iteration 2 fixed R7; iteration 3 fixed MISSED |
| 9     | FAIL    | R9-1 one ESLint block; MISSED-A import classification; MISSED-B unkeyed files                                                                                                                                | iteration 4: RP-20 to RP-24, key census        |
| 10    | FAIL    | R10-1 route paths, R10-2 remote-load-error key, ambient types, the SVG asset, `@stories/` in stories                                                                                                         | iteration 5: RP-25 to RP-28, closure census    |
| 11    | FAIL    | R11-1 moved tests import shell DI and catalogs; R11-2 test packages; R11-3 Story 3.12 block split; mutation script reads `tsconfig.paths.json`; Storybook SVG loader; Story 8.1 AC 6 needs Story 8.3 helpers | guard reached: escalated                       |

**Escalation after round 11.** Iteration 5 was the last the guard allows, so the loop stopped with
the bundle `in-progress`. The six open blockers all fail closed: each would turn a gate red, and
none would ship a defect. They sit in two narrow areas:

- **platform-module extraction closure** (R11-1, R11-2, the mutation script, the SVG loader, Story
  8.1 AC 6). Some moved tests and copied tooling still reach crm-only files or packages. The fixes
  are named in `readiness` round 11 and in the re-check results.
- **Story 3.12's ESLint block split** (R11-3), the same flat-config replacement class as R9-1.

Each round's blockers have been narrower than the last. Round 11's are all in Epic 8 and one Epic
3 config edit; no Epic 2 move or wave changed. The waves stay at 64 stories in 46 waves.

**Resolution: folded into the stories (2026-12-08).** The author chose to accept the plan with
the six round-11 blockers and the three round-11 warnings folded into the stories that own them
(RP-29), instead of running a round-12 review. A read-only check then confirmed that every RP-29
item landed as a Files entry plus an acceptance criterion, with a must-fail row where RP-29 asks
for one, and reads the same in the epics, architecture, ADR-008 and PRD. A fix pass closed the
gaps it found: `runtime.integration.test.ts` stays in crm under Story 2.5, Story 2.19 gained
AC 5, the overlay alias lives in `tsconfig.paths.json` everywhere, and RP-23 now says four data
keys. The counts stay at 64 stories in 46 waves. Readiness is not re-run until the final head
(Story 7.5), so `readiness` keeps its round-11 FAIL with an acceptance note, and the bundle is
`complete`.

## Open questions, warnings, blockers

**Deviations from issue #419's acceptance criteria (readiness R-21).** The plan meets each one in
substance but not as worded; the pull request body and an issue comment must state them.

- **AC1, "ADR-007 with Status Approved".** ADR-007 and ADR-008 stay Proposed until @kravalg
  approves them and the FR-48 measurement passes (M5); the last story flips them.
- **AC2, "imports only the platform layer and the toolkit".** The module also imports its own
  generated user-service contract at `src/api/generated/`, which no shell file may import and which
  leaves with the module (M6).
- **The new repository "from the crm template".** It is created from this repository's history with
  `git filter-repo` plus copied tooling, because `frontend-spa-template` is CRA, React 18 and MUI 6
  (D11).
- **AC7, "the new repository runs the same gates".** Its gate set lands in the companion pull
  request, but its browser and contract lanes need crm release assets (harness image, gate-policy
  pack) that exist only after this pull request merges. The platform tarball comes from the
  `platform-module` release, not from crm (RP-6). The companion stays a draft until crm's first
  release after the merge (**W1**).
- **Infrastructure.** crm-infrastructure changes are a written handoff to the team lead, not a pull
  request (D14); until they land, production keeps serving the remote the shell image builds (D13).

**Warnings carried into implementation (readiness round 6).** None blocks; each is folded into its
story before that story's wave starts.

- **R6-1, Story 3.6 AC 5.** "The probe lists `dist/remotes/user/`" has no mechanism: the probe is
  HTTP-only and listing is now off. Add the container-side listing step and the findings helper to
  the story's files, and start a real `serve` on a fixture tree for the Bats 404 and directory
  cases (`security_headers.bats` stubs `docker` and `curl` today).
- **R6-2, Epic 6 (FR-42, FR-44).** No story names the `user-module` overlay for coverage, mutation,
  Lighthouse, the byte budget, supply-chain and CodeQL, or the content of `copy.list`. Inert for
  this pull request: the companion repository is externally blocked (W1).
- **R6-3, Story 3.13 AC 2.** Add the mirrored must-fail fixture: a module `t()` whose key exists
  only in the shell catalog set, which a union scan would pass.
- **R6-4 to R6-8.** The pre-existing 301, 400 and 304 response classes are unrecorded (unchanged by
  federation); Story 4.1's dependency line is short (the wave order is right); Story 3.11 may
  re-pin `initial-load-set.spec.ts`; A47 and A54 are provable only on the first CI run; some
  serve-handler line citations are off by one or two.

**External dependencies.** An org admin creates `VilnaCRM-Org/user-module` with its App, secrets and
branch protection; the team lead applies the handoff after the merge; @kravalg approves both ADRs;
the names (`user-module`, `@vilnacrm/platform-module`, Q-A) are settled by O6. No
ui-toolkit release is needed.

## Recommended next step

1. Owner review of the bundle and of ADR-007 and ADR-008 (both Proposed, Deciders @kravalg), plus
   confirmation of the surrogate re-plan choices (RP-11, RP-12). Q-A and RP-9 were answered on
   2026-12-10 (O6, O7). RP-18 is answered (rewrite in place), and RP-14 and RP-16 were answered
   on 2026-12-09 (RP-36, RP-31).
2. Push the folded bundle to pull request #420 and re-sync its body and #419's body: the round-11
   FAIL, the RP-29 fold and the R-21 deviations.
3. Done by the owner on 2026-12-08: crm-infrastructure#62 was reopened and rewritten for
   Kubernetes as a sub-issue of #417, and crm#430 was closed as a duplicate of it (RP-18 as
   amended). Story 7.1 writes the requirements doc #62 links.
4. Implement with `/fe-sdlc-implement` against `specs/user-module-microfrontend`, wave by wave;
   the platform repository (Epic 8) comes before the user module moves, Epic 6 stays blocked on
   the org admin creating `VilnaCRM-Org/user-module`, and readiness re-runs on the final head
   (Story 7.5).
