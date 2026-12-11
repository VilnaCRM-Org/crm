# ADR-007: Ship the user module as a federated remote from its own repository

- Status: Proposed
- Deciders: [@kravalg](https://github.com/kravalg)
- Date: 2026-12-08

**Technical Story**: The user module (sign-in, sign-up, two-factor, password recovery, e-mail
confirmation, settings) should be developed, tested and deployed from its own repository and loaded
into the CRM at runtime, which [ADR-001](./001-module-federation-vs-single-spa.md) chose Module
Federation for. Issue [#419](https://github.com/VilnaCRM-Org/crm/issues/419) tracks the ADRs, the
BMAD planning and the implementation, which land in one pull request,
[#420](https://github.com/VilnaCRM-Org/crm/pull/420). @kravalg reviewed the plan on 2026-12-08.
His decisions O1–O4, and the re-plan decisions RP-1–RP-19 that carry them out, are in the run
summary of the [plan bundle](../../specs/user-module-microfrontend/planning-artifacts/), as are
his rulings of 2026-12-09, O5 and RP-30–RP-37, and of 2026-12-10, O6 (the `<name>-module`
naming) and O7 (the platform's `0.1.0` start). This record follows them.

## Context and Problem Statement

ADR-001 chose Module Federation, and `@module-federation/rsbuild-plugin` and
`@module-federation/enhanced` are installed, but nothing federates: `rsbuild.config.ts` declares
no remote and exposes no module. The user module is compiled into the one CRM bundle.

The module is most of the application. On `main` at `cb7b54f2a`, `src/modules/user` holds 710
files and 26,966 lines of TypeScript, and 396 of the 912 unit test files test it. Of those, 48
files, 1,662 lines and 34 test files are the notifications feature, which is not part of the user
module (see below). The user module itself is 662 files, about 25,300 lines and 362 unit test
files. Its ties to the shell are lopsided:

- The shell reaches into the folder from four source files: the DI aggregator, the route registry,
  `src/routes/protected-layout.ts` (the `ProtectedRoute` guard) and
  `src/utils/error/error-parser.ts` (`ApiError`). The aggregator imports two registrars and the
  registry three route contracts. One of each belongs to notifications
  (`src/config/dependency-injection-config.ts:8`, `src/routes/registry.ts:1`).
- Ten `.storybook/` support files import the folder, counting type-only and relative imports. One
  of them, `notification-story-decorators.tsx`, imports only notifications.
- The folder reaches into 73 distinct shell paths: 71 static imports and two dynamic ones,
  `@/components/coming-soon` and `@/config/dependency-injection-config`.
  - Seven of them are imported only by notifications: four notification hooks and the bell,
    history and header components (research §1). The user module itself reaches into 66.
  - They cover `ui-*` components, hooks, `src/lib/*`, observability, the HTTP client, error
    handling, runtime and environment config, the route contract types and `route-paths.ts`,
    styles, assets, the DI bridge, i18n, and the generated user-service API types, which nothing
    else in the shell uses.
- Two of those edges are cycles that block moving shared code out as it is: `useService`
  statically imports the shell DI aggregator, which imports the user registrars, and
  `error-parser.ts` imports `ApiError` from the module barrel.
- The session lives in the module. The token store, `ProtectedRoute`, the refresh timer
  (`use-session-refresh.ts`) and the `session` object of the protected outlet context guard every
  protected route, including the routes of modules that do not exist yet. `ProtectedRoute` also
  carries `twoFactorStatus`, the recovery-codes banner and the sign-out transport.
- Notifications are not part of the user module. Their code sits under
  `src/modules/user/features/notifications/` today, but it imports nothing from auth, settings or
  the module's shared folders, as the `notifications-feature-self-contained` rule enforces
  (`.dependency-cruiser.js:605`).
- The shell assumes one build: `src/routes/routes.tsx` builds the router when the file is
  evaluated, `src/i18n.js` loads one merged catalog (113 of its 143 keys are the auth catalog),
  and `rsbuild.config.ts` carries the `@auth` alias and the auth-form chunk groups.
- Delivery is moving to Kubernetes.
  - Production is served from AWS today, through crm-infrastructure (research §7.6).
  - Epic E18 ([crm#417](https://github.com/VilnaCRM-Org/crm/issues/417)) moves crm to the org
    k3s clusters. There, crm's static-web-server pods serve the shell behind one `HTTPRoute`, with
    the headers rendered from `config/security-headers.json` (RP-11).
  - That policy sets `script-src 'self'` (`config/security-headers.json:40`).
  - crm-infrastructure is assumed to be archived after the switch (E11); until then the
    Kubernetes serving hand-off is tracked there as #62 (RP-18).

The open questions are what the remote exposes, which code stays with the shell, how the shell
finds and serves the remote, and in what order the move happens.

## Decision Drivers

- Independent development and deployment of the module, the driver ADR-001 was approved for.
- The shell must not go down with a remote. `/`, the error pages and the 404 page render without
  it, and every protected route of every module depends on the session, so the session cannot
  live only inside one remote.
- The auth pages are the Lighthouse-gated pages. `/sign-in` is the heaviest audited page, at about
  196 KB of compressed script according to `config/performance-budget.json`, the mobile
  performance floor in `lighthouse/lighthouserc.mobile.js` is 0.84, and a budget or floor is never
  changed to admit a regression.
- The CSP keeps `script-src 'self'` with no relaxation, which also rules out code that federation
  evaluates with `new Function`.
- Build once, deploy many: the remote's address is runtime configuration, like the API URLs in the
  `app-runtime-config` block of `public/index.html`, validated at container start by
  `scripts/render-app-config.js`. Once the module has left this repository, a remote bump changes
  no crm source file and no Docker build input (KPI-1 as restated by RP-12).
- Module singletons stay single: the DI container, `observabilityCore`, the session correlation
  ID, the connectivity store, i18next, the MUI theme and Emotion cache, and react-router's
  contexts.
- No gate is weakened. The new repositories carry the same gates as this one, and the gates here
  that name the user module or notifications are rewritten, never loosened (RP-3, RP-10).
- Notifications are not part of the user module (O1, O2). They become a crm module of their own
  and stay in crm until a notifications module is implemented.
- The platform has its own repository before the user module is federated (O3), so the shell and
  every remote install one released package ([ADR-008](./008-platform-module-package.md)).
- There is no Module Federation work on the AWS stack, which crm is leaving (O4). The remote is
  served on Kubernetes, and the team lead implements that serving change outside PR #420 (RP-18).

## Considered Options

1. **A. A route-contract remote** — the remote exposes its route contract and its DI registrar,
   and the shell composes them the way it composes its own routes today.
2. **B. A bridge-app remote** — the remote wraps a whole app with its own router in
   `createBridgeComponent`, and the shell mounts it under a base path.
3. **C. A build-time package** — the module moves to its own repository and ships as a versioned
   package the shell installs and bundles, the way `@vilnacrm/ui-toolkit` ships. Kept as
   **fallback C**: the shell imports the user module's route registry and DI registrar at build
   time instead of through federation, from source while the module is in this repository and
   from the `user-module` package after the split.

## Decision Outcome

Proposed option: **"A. A route-contract remote"**, because the route registry, the composer, the
`ProtectedOutletContext` seam and the per-route error boundaries already treat a module as data the
shell composes, and A keeps all of them. B gives up that seam, and C gives up independent
deployment.

The status stays **Proposed** until @kravalg accepts this record and the FR-48 measurement of
part 6 passes: Lighthouse desktop and mobile on every audited URL and the bundle budgets of
`config/performance-budget.json`, all unchanged. It then moves to **Approved**. If the measurement
fails and only a budget or floor change would make it pass, fallback C (option C) applies
instead, and this record says so.

The proposal has six parts. The design is given in full in the
[plan bundle](../../specs/user-module-microfrontend/planning-artifacts/). The ids below refer to it:

- the decisions D1–D14, the owner decisions O1–O7, the re-plan decisions RP-1–RP-19 and the
  owner rulings RP-30–RP-37 (run summary);
- the requirements FR-1–FR-55 and NFR-1–NFR-23 (PRD);
- AD-1–AD-18 and M1–M6 (architecture).

Where O1–O4 conflict with D4, D7, D8, D11, D14 or the path text of M1, they win.

Notifications are outside this decision. They become `src/modules/notifications`, a crm module of
their own (Epic 1), and stay in crm until a notifications module is implemented. They are not part
of the user remote, of `user-module` or of `platform-module` (O1, O2, RP-1–RP-5). The shared
notification-outlet store (`src/lib/notifications` before Epic 2) is not the module: Epic 2 moves it
into the platform's `notifications` entry, and after Story 8.5 the notifications module imports it
as `@vilnacrm/platform-module/notifications` (RP-2 addendum).

1. **What the remote exposes (D1).** `./routes` and `./di` only. `./routes` default-exports the
   module's route contracts with lazy pages; the user menu and the recovery-codes banner travel in
   them as the `shell.userMenu` and `shell.banner` slots. `./di` exports the module's
   `ModuleRegistrar` and imports `reflect-metadata` first. `ApiError`, the only value the shell
   takes from the module barrel, moves to the platform package of part 3.
2. **The session split (D3, AD-4).** The platform owns a `SessionStore` with the token, the token
   gate and a generic JWT-expiry timer behind one session API (`token`, `subscribe`, `establish`,
   `end`, `rejected`, `provide(renewer)`). The remote provides the renewer, its GraphQL refresh,
   and the sign-out transport; with no renewer, a refresh answers `refused`. `ProtectedRoute`
   stays in the shell, reads the platform session and redirects to the one sign-in path the
   platform declares. `twoFactorStatus` moves to a store inside the remote, since settings is its
   only reader, and leaves the outlet context together with the banner.
3. **The shared platform (D4, D5, AD-1, AD-3, AD-7–AD-9, AD-17, M1, M2, O3).** What both builds
   need becomes `@vilnacrm/platform-module`, a package with its own repository,
   `VilnaCRM-Org/platform-module` (O6). [ADR-008](./008-platform-module-package.md)
   records it.
   - **Staging.** It is carved out here first, into `src/platform/`, a staging folder that code
     outside it imports only as `@vilnacrm/platform-module/<entry>`. This repository never packs or
     releases it (Epic 2, RP-6).
   - **Its own repository.** It then moves to `platform-module` with its history and is released
     there, starting at 0.1.0 and staying on 0.x until the owner declares its API stable (Epic 8,
     RP-6, O7, which reverses RP-9). It is built there with `tsc` per-file ES module output and
     api-extractor, not esbuild, which cannot emit the `design:paramtypes` metadata tsyringe
     needs (RP-7, ADR-008). This repository installs it by release URL and deletes the staging
     folder before the module is federated (Story 8.5). No crm release carries a platform
     tarball (FR-51).
   - **Supply chain and gates.** The pin is verified offline against committed digests, and a
     weekly drift job reports newer releases (FR-52, RP-7). `platform-module` runs the same gate set
     as this repository (FR-53, RP-10).
   - **Contents.** It takes observability, the HTTP client, resilience, error handling with the
     inverted `ApiError` family, security events, the locale formatter, runtime config,
     connectivity, reliability, the session, the route contract types and the shell-shared UI
     seams the toolkit cannot take yet, through a platform `ui` entry.
   - **DI.** A `ContainerProvider` replaces `useService`'s static import of the shell aggregator.
     The holder and the `useService` bridge are two entries, `di/container` and `di`, so the auth
     paint path imports the holder without reaching the bridge.
   - **What stays out.** UI primitives and hooks with no shell or platform consumer (the form field
     seams, the link button, the submit and connectivity hooks) move with the remote. The
     notification-only hooks and `ui-*` components move into the notifications module (Story 1.2).
   - **The shared map.** The federation `shared` map lives in one file,
     `config/federation-shared.mjs`, read by both builds. Every entry is a strict singleton
     (`strictVersion`) with an explicit `requiredVersion`. The bare `@mui/material` barrel is not
     shared, only `@mui/material/` deep imports. `@apollo/client` is not shared, because only the
     remote uses it. zustand is shared, because the platform session store uses it. Keys the
     remote marks `import: false` (`react*`, `tsyringe`, `reflect-metadata`, every platform code
     entry) are explicit keys, never prefixes.
   - **Platform code entries.** Only these are shared: the platform's `exports` keys that hold no
     `*` and whose target is not `.json`. A pattern or JSON entry is never a share key (Story 3.1).
   - **Providing the platform keys.** Declaring a key does not provide it: the share plugin
     provides a bare request only when the host build resolves it, and force-includes only a path
     request. So each platform code entry carries a host `import` that is a path request into the
     installed package, `./node_modules/@vilnacrm/platform-module/<exports default target>`, with
     its `version` written from the installed manifest (M1 as amended by RP-8). The package keys
     stay bare, because the shell build imports them. A check on the built shell fails unless its
     share scope holds every key the remote marks `import: false`.
   - **The host.** It sets `experiments.asyncStartup`, provides the external runtime to the
     remote, sets no `getPublicPath` (federation evaluates it with `new Function`, which the CSP
     blocks) and turns federation `dts` off, so `tsc --noEmit` stays hermetic.
   - **Dependencies.** `@module-federation/runtime` is the only new Module Federation production
     dependency (M2 as narrowed by RP-7); `@module-federation/enhanced` and
     `@module-federation/rsbuild-plugin` stay devDependencies. crm's `dependencies` also gains
     `@vilnacrm/platform-module` by release URL (FR-51, RP-7). Neither platform build tool, `tsc`
     nor api-extractor, becomes a new crm devDependency (RP-7).
4. **How the shell finds the remote (D2, D6, AD-5, AD-10).**
   - **The pin.** The container-start render writes `remotes.user`, the path of the remote's
     manifest, into the `app-runtime-config` block of `index.html`. Today that render is
     `scripts/render-app-config.js`; on Kubernetes it is crm#417's init render (RP-11). Each crm
     deploy therefore pins one remote version.
   - **Where the pin comes from (RP-12).** Nothing reads it from a committed literal. The
     committed `public/index.html` block carries no `remotes` entry, since the key is optional in
     the schema, and Jest supplies fixture pins.
     - Inside PR #420, crm has no chart yet, so compose and e2e take the pin from the remote build
       on disk: the one version directory under `dist/remotes/user/`, or the one
       `APP_CONFIG_REMOTE_USER_ENTRY` names. One selection rule picks it (Story 3.2): a named
       version first, then the image's own build-recorded version (RP-32). It fails when the
       named or recorded version is absent, or when several versions exist with neither, so
       those cases always fail the container start, and it returns no pin for zero versions. Each
       caller decides what no pin means; for the render that depends on the story that is live
       (RP-12 as refined, readiness R7 M-1, R8-3):
       - Before Story 3.6 the image does not carry the remote yet. Zero versions write no
         `remotes` entry, which the optional key allows, so `make start-prod` and every prod lane
         stay green; `APP_CONFIG_REQUIRE=true` still fails the start.
       - From Story 3.6 on, both Dockerfile build stages copy the remote into the image, and zero
         versions fail the start. Story 3.6 owns that case and changes only how the render treats
         no pin, never the selection rule.
     - The rsbuild dev server runs no container-start render, so Story 3.7 owns the dev pin: from
       `APP_CONFIG_REMOTE_USER_ENTRY`, otherwise from the single version the dev remote serves,
       through the same selection rule. No pin, or several versions with none named, fail the
       dev-server start instead of falling through to the remote-down path (readiness R7-3).
     - Until D13 the chart leaves the variable unset, and the render selects the image's own
       build-recorded version; retained directories are served, never selected (RP-32). After
       D13 the pin comes from the chart values (part 5).
     - KPI-1 holds only after the split: then a new remote version is a values change that
       touches no crm source file and no Docker build input. While the remote is still built here
       (D13), a remote change is a crm source change.
   - **The path.** The render accepts only a same-origin `/remotes/user/<version>/mf-manifest.json`
     path whose version is a semver; a prerelease identifier is allowed (Story 2.22). Published
     images use `<semver>-g<sha7>` (RP-12, part 5). A build with no `SOURCE_SHA` uses plain
     `<semver>` until Story 3.17 makes the arg mandatory in image builds (readiness R7-1).
     - The render carries its own check of that rule and requires only Node built-ins (`fs`,
       `path`). The image copies the script without any application `node_modules`
       (`Dockerfile:163`, `:178-187`), so it cannot read the platform package at container start
       (Story 3.2, readiness R8-1).
   - **Preload hints.** The render writes preload hints for `remoteEntry.js` and the `./routes`
     chunk. It also writes one hint per shared chunk the shell's start-up awaits, read from the
     build's `federation/initial-load-set.json`. The start fails when that file is missing or names
     a file the tree lacks.
   - **The shared-version check (FR-54, Story 3.18, RP-13).** The render reads the shared
     `requiredVersion` of every platform and singleton key from the pinned remote's
     `mf-manifest.json`, and fails the start when the shell does not provide a satisfying version.
     A values-only bump therefore cannot ship a singleton mismatch.
     - The runtime image has no application `node_modules`: its runtime stages copy only the built
       `dist` (`Dockerfile:178-187`), and today's only package tree is `serve` itself
       (`Dockerfile:158`). The provided versions therefore come from the shell build's own
       `mf-manifest.json` shared entries, which hold the versions written from the installed
       manifests (RP-8).
     - For the same reason the range comparison is written in the render itself, with no semver
       package. It accepts only the range forms Story 3.18 names and fails the start on any other
       form (readiness R8-1).
     - That the rsbuild manifest carries those versions is UNVERIFIED. Story 3.18 proves it with a
       fixture.
   - **Registration.** The shell derives the pure `remoteEntry.js` from the manifest path and
     registers it, so the runtime never fetches the manifest.
   - **Routing.** The router is still built synchronously from the shell's routes, and user routes
     arrive at navigation time through react-router's `patchRoutesOnNavigation`. In react-router
     7.18.5 that callback runs on the initial load and for every path that matches only the `*`
     route, because the splat sets a param on the first match; `/`, `/forbidden`, `/server-error`
     and the coming-soon paths match without params and never call it. After patching, an unknown
     path still ends on the 404 page, and a throw in the callback lands on the nearest route error
     boundary.
5. **How the remote is served (AD-12, AD-18, FR-55, O4, RP-11–RP-18; supersedes D7).** From the
   CRM's own origin under `/remotes/user/<version>/`, with no second origin, no new route and no
   CSP change.
   - **Kubernetes.** crm's static-web-server pods serve the remote on the same origin, behind the
     same `HTTPRoute` and CSP as the shell (RP-11).
   - **The bytes.** Each `user-module` build publishes a signed artifact image that holds only
     `/remotes/user/<version>/`. crm's chart values pin it by digest as `remotes.user.current` and
     `remotes.user.retained[]`, which keeps five versions (RP-11).
   - **Pod start.** One init container per pinned version copies its tree into
     `/runtime/dist/remotes/user/<version>/` before the render of part 4. With
     `APP_CONFIG_REQUIRE=true`, a start without the pinned manifest fails (RP-11).
   - **Per-build versions.** The directory name is `<semver>-g<sha7>`, stamped from a `SOURCE_SHA`
     build arg, so each published image gets its own directory. A plain semver would not do: the
     release commit carries `[skip ci]` (`.github/workflows/autorelease.yml:3-6`), so published
     images come from merge commits that still carry the previous version (RP-12).
   - **Caching.** Every file under a versioned path is immutable, the manifest and
     `remoteEntry.js` included, and `index.html` stays `no-cache`. `immutable` comes only from
     exact per-version file lists, never from a glob, and never applies to an error (RP-14).
   - **Serving floors (AD-12 as amended by RP-14).** They name no server:
     - a missing file under `/static/` or `/remotes/` answers 404 (FR-21);
     - there is no directory listing;
     - every response that serves the shell carries the document headers and the CSP.
   - **Which server.** Story 3.6 implements the floors on the server that is live when it lands:
     `serve.json` before crm#417 S18.1, the static-web-server TOML after it, which S18.1 carries
     forward (RP-14).
     - Under RP-31, PR #420 merges after crm#417 S18.6 and its soak, which follow S18.1, so at
       merge time the floors must be in the static-web-server TOML. A `serve.json` form exists
       only on the branch before that rebase.
     - Under `serve`, the 404 floor also covers `/static/**`, which `serve -s` rewrites to a 200
       HTML page today (`Dockerfile:174`). This tightens FR-21; it does not relax it.
     - On static-web-server 2.44.x, page-fallback answers a missing `.js` with a 200 HTML page,
       which fails FR-21. crm#417 decides the fix before S18.1 is implemented: the v3
       missing-asset rule with an org waiver, a server or location without fallback for
       `/static/` and `/remotes/`, or a prefix-scoped fallback (RP-36). A miss under `/remotes/`
       answers 404, never the shell and never `immutable`. If none lands, issue #419 escalates
       rather than relaxing FR-21.
   - **Promotion.** A remote bump is a crm values pull request. It reaches production as a new
     `deploy/prod` commit through the same canary, after `deploy/verify` and `deploy/test-e2e`
     succeed. The canary rule covers `/remotes/` as well as `/static/` (RP-11, RP-33).
   - **While the module is built here (D13).** The crm image carries the remote it builds, at
     the same path, and records its version at build time. The chart leaves the pin unset; the
     render selects that recorded version, and retained directories are served, never selected
     (RP-32).
   - **No AWS work.** No S3, CloudFront behaviour, routing-function, deploy-script or buildspec
     change (O4, RP-11). PR #420 merges after the crm#417 S18.6 origin switch and the end of its
     14-day soak, with no waiver (RP-16, RP-31). If CloudFront stays in front of the cluster, its
     error caching and header forwarding belong to org epic E3 (RP-17).
   - **Who builds it.** The infrastructure work is crm-infrastructure#62, rewritten in place for
     Kubernetes and linked as a sub-issue of crm#417, which the team lead implements outside PR
     #420. Its AWS scope is dropped, and crm#430 is closed as a duplicate of it. It supersedes the
     AWS hand-off of D14 (RP-18). Story 7.1 writes its requirements (FR-50, FR-55).
6. **The order (D8, D10, D11, D13, AD-15, RP-6).**
   1. Move notifications into `src/modules/notifications`, a crm module of their own (Epic 1,
      RP-1). It follows the rules every crm module follows (RP-2), and `no-cross-module-imports`
      replaces `notifications-feature-self-contained`, a strict subset of it (RP-3). Notifications
      stay in crm until a notifications module is implemented.
   2. Carve the platform out into `src/platform/` as a staging folder, behind dependency-cruiser
      rules that let the user module import only the platform and the toolkit, and the shell
      nothing of the module (Epic 2, Stories 2.22 to 2.24). Story 2.23 gives the folder the
      module shape (ADR-008, RP-37).
   3. Move the platform to `VilnaCRM-Org/platform-module`, release it there, and switch this
      repository to the installed package (Epic 8, ADR-008, O3). PR #420 cannot merge before that
      first release exists. Epic 3 has no staging-folder fallback, because federating against the
      staging folder would contradict O3. Fallback C of step 4 is a different fallback and is
      unchanged (RP-6).
   4. Federate inside this repository against the installed platform: build the module as remote
      `user` with a second Rsbuild config, serve it under `/remotes/user/<version>/` from the crm
      image, and run the FR-48 measurement against `main` (Epics 3 and 4). Fallback C (option C)
      applies if it fails without a budget or floor change.
   5. Bootstrap `VilnaCRM-Org/user-module` (package `@vilnacrm/user-module`, name fixed by O6, which
      resolves Q-A) from this repository's history with `git filter-repo`, plus copied tooling
      (Epic 6).
      - The keep-list excludes both `src/modules/notifications/**` and the pre-move
        `src/modules/user/features/notifications/**`, plus every notifications test path under
        either name, and the extraction check asserts they are absent (RP-5, NFR-23).
      - It installs the platform from the `platform-module` release URL (RP-6).
      - The copied gate policies are pinned to a `crm-gate-policies-<version>.tgz` release asset
        of this repository: repository-agnostic files by digest, and the threshold values as
        extracted gate-ratchet snapshots that a copy may match or tighten, never loosen
        (ADR-008, AD-15).
   6. Delete the module from this repository in a later pull request, after the S18.6 origin
      switch, crm-infrastructure#62 (Kubernetes serving, a sub-issue of crm#417) and the first
      admitted `user-module` release (D13, RP-16).

When the remote cannot load (AD-6), the route discovery throws a `RemoteLoadError` that reaches
the route error boundary and renders the existing reload copy. It reloads the document once, and
only when nobody is signed in, because the token lives only in memory. `/`, `/forbidden` and
`/server-error` keep working. Since the shell cannot tell an undiscovered user path from an unknown
one, unknown paths and `/settings` then show the route error, not the 404 page or the header.

## Positive Consequences

- The user module is built, tested, released and rolled back on its own. After the split, crm
  picks up a new version through a values change that touches no crm source file and no Docker
  build input (KPI-1 as restated by RP-12).
- A remote that fails to load does not take the shell down. `/`, `/forbidden` and `/server-error`
  keep working, and the header and navigation stay usable without the user menu (AD-6, FR-37).
- The CSP in `config/security-headers.json` stays as it is, and no origin or route is added
  (RP-11).
- The router stays synchronous, and the preload hints for the shared chunks, the remote entry and
  the `./routes` chunk keep the serial depth of every route equal to today's.
- The platform is an explicit, versioned contract from its first release, with its own repository
  and release history. The shell, `user-module` and the Contacts, Deals and Activities modules of
  issue #123 install the same signed package (O3, FR-51).
- Notifications stay where they are used, in a crm module with no tie to code that leaves this
  repository (O1, O2).
- A values-only bump cannot ship a shared-version mismatch, because the start check refuses it
  (FR-54). Retained versions keep documents opened on a previous version loading (RP-11, RP-12).
- Steps 1 to 4 run under every gate this repository has, and the platform under the same gate set
  in its own repository, so most of the risk surfaces before the split, the step that is hard to
  undo.

## Negative Consequences

- Three repositories carry the full gate set: this one, `platform-module` and `user-module`. That
  means 100% coverage, Stryker at 100, dependency-cruiser, metrics, jscpd, i18n parity,
  accessibility, visual, Lighthouse, supply chain and the release train, wherever each applies.
  - The copies stay equal or stricter only through the pinned policy asset and a weekly drift job
    that opens one tracking issue when this repository releases newer policies.
  - Until this repository's first release publishes the pack, `platform-module` pins its copies to
    the head commit of PR #420 (RP-10).
- Moving the platform out of `src/` takes it out of this repository's coverage, mutation, CodeQL
  and Storybook runs. Those signals move to `platform-module` (RP-10).
- Every platform change found during federation becomes a `platform-module` release followed by a
  pin bump here, and PR #420 waits on the first `platform-module` release (RP-6).
- Shared singletons are negotiated at runtime. A remote built against an incompatible version
  fails in the browser, not in the shell's build. The e2e console gate rejects errors only, not
  warnings. A mismatch is caught by the start check, the `strictVersion` load error, the
  `remote-contract` spec and the `check-remote-contract` target, not by a logged warning. Platform
  patches roll out shell first, remotes after, and while the platform is on 0.x a minor release is
  a coordinated one for the shell and every remote (O7, which reverses RP-9).
- Shared libraries leave the entry for chunks that the shell's start-up awaits, one request hop
  more wherever the preload hints are not rendered. The initial-entrypoint budgets are therefore
  held on the entry plus those chunks, with no value changed, and a shared package keeps all its
  exports, which costs bytes the estimate below does not size. The set of those chunks is derived
  from the build, fails closed when it is empty or incomplete, and is proved in a browser on the
  built shell; each user route's sum with the remote entry and its chunks is held to the same
  two budgets.
- The federation runtime adds an estimated 13 KB of compressed script to the eager entry, and the
  remote entry and `./routes` chunk add requests to every user route, on the pages with the least
  performance headroom. The FR-48 measurement decides whether that fits.
- With the remote down, a mistyped URL shows the route error instead of the 404 page. A version
  dropped from `retained[]` answers 404, so a document still open on it falls back to that route
  error (AD-6, RP-12).
- While the remote is down a signed-in session cannot refresh, because with no renewer a refresh
  answers `refused` (FR-10).
- Every gate here that names the user module or notifications has to be rewritten:
  `.dependency-cruiser.js`, `eslint.config.mjs`, `config/di-collaborator-policy.js`,
  `config/i18n-catalog-policy.json`, `jest.config.ts`, `rsbuild.config.ts`, `tsconfig.paths.json`
  and the fixtures in `scripts/ci/`.
- `notificationEventsUrl` stays in the runtime-config schema, which moves to the platform, so a
  change to a notification-only setting needs a `platform-module` release (RP-2).
- Source maps become per repository. An event carries the shell's release, so the remote's frames
  are symbolicated through Sentry debug IDs, and `user-module`'s release job uploads its own maps.
- The preloaded auth seed stays in shell source (D9), because its dead-code elimination works only
  in the bundle that compiles it. The remote therefore never reads the seed, and its image needs
  its own `make check-auth-seed-gate` scan over `/remotes/user/*/`.
- Serving depends on work outside this pull request:
  - a crm values pull request per remote bump; who opens it is still open (RP-11);
  - one init container per retained version, which lengthens pod start (RP-11);
  - org prerequisites: admitting an artifact-only `user-module` image, and init containers ordered
    before the render init (RP-18);
  - the FR-21 404 on static-web-server, which crm#417 decides before S18.1 is implemented
    (RP-14, RP-36).
- PR #420 merges only after the S18.6 origin switch and the end of its soak, with no waiver
  (RP-16, RP-31).

## Pros and Cons of the Options

### A. A route-contract remote

The shell loads `user/routes` and `user/di` through the federation runtime and composes them with
its own routes.

#### Good (A)

- The route registry, the composer, `ProtectedOutletContext`, the shell slots, the per-route
  `errorElement` and the route-coverage gate keep working as they are.
- Pages stay lazy chunks of the remote, so route-level splitting does not change.
- One router, one React root and one set of providers.

#### Bad (A)

- react-router, the providers' libraries and the platform package must be strict shared
  singletons, and a version mismatch shows up at runtime.
- The platform is released on its own, so a platform patch rolls out to the shell first and to the
  remote after, and while it is on 0.x a minor (breaking) release moves the shell and the remote
  together (O7, which reverses RP-9).
- User routes are discovered at navigation time. The first visit to a user path waits for
  `remoteEntry.js` and the `./routes` chunk before the page chunk starts, which costs a request
  unless the preload hints have already fetched them, and an unknown path waits for the same
  discovery before the 404 page renders.

### B. A bridge-app remote

The remote exports `createBridgeComponent({ rootComponent })` around its own app and router, and
the shell mounts it with `createRemoteAppComponent` under a base path.

#### Good (B)

- The strongest isolation: the remote renders its own React root and upgrades its router on its own
  schedule.
- Bridge Router handles the base path for react-router v7.

#### Bad (B)

- A separate React root does not see the shell's providers, outlet context or error boundaries, so
  the `ProtectedOutletContext` seam and the shell slots have to be rebuilt as props or events.
- Two routers own the URL, and the auth pages sit at the top level (`/sign-in`,
  `/auth/callback/:provider`, `/settings`), not under one base path.
- The remote renders its own copies of the providers, which adds bytes to the auth pages.

### C. A build-time package

The module ships as a versioned tarball from its own repository, and the shell installs and
bundles it. As **fallback C** it is the measured alternative of FR-48: the shell imports the
module's route registry and DI registrar at build time instead of through federation, from source
while the module is in this repository and from the `user-module` package after the split. The
platform is the installed `platform-module` package either way.

#### Good (C)

- No federation runtime, no remote entry and no serving change, so `/sign-in` keeps today's
  request chain.
- Singletons are single by construction, and a version mismatch fails the shell's build.

#### Bad (C)

- No independent deployment: every release of the module needs a shell rebuild and redeploy, the
  very thing ADR-001 was approved to avoid.
- The shell's lockfile pins the module, so a fix in the module waits for a shell pull request.

## Links

- [Issue #419: the user module microfrontend](https://github.com/VilnaCRM-Org/crm/issues/419)
- [ADR-001: Module Federation vs Single-SPA](./001-module-federation-vs-single-spa.md)
- [ADR-008: the platform package and its repository](./008-platform-module-package.md)
- [Plan bundle for issue #419](../../specs/user-module-microfrontend/planning-artifacts/)
- [Run summary: owner review of
  2026-12-08](../../specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md#owner-review-2026-12-08-re-plan)
- [Architecture: Kubernetes serving
  (§13)](../../specs/user-module-microfrontend/planning-artifacts/architecture-user-module-microfrontend-2026-12-07.md)
- [Issue #417: E18, crm on Kubernetes](https://github.com/VilnaCRM-Org/crm/issues/417)
- [Pull request #418: the E18 plan](https://github.com/VilnaCRM-Org/crm/pull/418)
- [User module public API contract](../../src/modules/user/README.md)
- [Route registry and shell slots](../../src/routes/README.md)
- [Issue #123: three real CRM modules](https://github.com/VilnaCRM-Org/crm/issues/123)
- [Module Federation: shared dependencies](https://module-federation.io/configure/shared.html)
- [Module Federation: runtime API](https://module-federation.io/guide/runtime/runtime-api.html)
- [Module Federation: React bridge](https://module-federation.io/guide/bridge/react/export-app.html)
- [Module Federation: type hints](https://module-federation.io/configure/dts.html)
- [React Router: createBrowserRouter](https://reactrouter.com/api/data-routers/createBrowserRouter)
