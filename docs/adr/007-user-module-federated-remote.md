# ADR-007: Ship the user module as a federated remote from its own repository

- Status: Proposed
- Deciders: [@kravalg](https://github.com/kravalg)
- Date: 2026-12-07

**Technical Story**: The user module (sign-in, sign-up, two-factor, password recovery, e-mail
confirmation, settings) should be developed, tested and deployed from its own repository and loaded
into the CRM at runtime, which [ADR-001](./001-module-federation-vs-single-spa.md) chose Module
Federation for. Issue [#419](https://github.com/VilnaCRM-Org/crm/issues/419) tracks the ADRs, the
BMAD planning and the implementation.

## Context and Problem Statement

ADR-001 chose Module Federation, and `@module-federation/rsbuild-plugin` and
`@module-federation/enhanced` are installed, but nothing federates: `rsbuild.config.ts` declares
no remote and exposes no module. The user module is compiled into the one CRM bundle.

The module is most of the application. On `main` at `cb7b54f2a` it holds 710 files and about
27,000 lines of TypeScript, and 396 of the 912 unit test files test it. Its ties to the shell are
lopsided:

- The shell reaches into it from four source files: the DI aggregator (two registrars), the route
  registry (three route contracts), `src/routes/protected-layout.ts` (the `ProtectedRoute` guard)
  and `src/utils/error/error-parser.ts` (`ApiError`). Seven `.storybook/` support files also
  import it.
- The module reaches into 73 distinct shell paths: 71 static imports and two dynamic ones,
  `@/components/coming-soon` and `@/config/dependency-injection-config`. They cover `ui-*`
  components, hooks, `src/lib/*`, observability, the HTTP client, error handling, runtime and
  environment config, the route contract types and `route-paths.ts`, styles, assets, the DI
  bridge, i18n, and the generated user-service API types, which nothing else in the shell uses.
- Two of those edges are cycles that block moving shared code out as it is: `useService`
  statically imports the shell DI aggregator, which imports the user registrars, and
  `error-parser.ts` imports `ApiError` from the module barrel.
- The session lives in the module. The token store, `ProtectedRoute`, the refresh timer
  (`use-session-refresh.ts`) and the `session` object of the protected outlet context guard every
  protected route, including the routes of modules that do not exist yet. `ProtectedRoute` also
  carries `twoFactorStatus`, the recovery-codes banner and the sign-out transport.
- The notifications feature sits inside the module, and the shell registers its routes and DI
  directly. It imports nothing from auth or the module's shared folders.
- The shell assumes one build: `src/routes/routes.tsx` builds the router when the file is
  evaluated, `src/i18n.js` loads one merged catalog (113 of its 143 keys are the auth catalog),
  and `rsbuild.config.ts` carries the `@auth` alias and the auth-form chunk groups.
- Delivery assumes one origin: `config/security-headers.json` and the CloudFront policy in
  crm-infrastructure both set `script-src 'self'`, the CloudFront routing function sends every
  extensionless path outside `/api`, `/graphql`, `/assets`, `/static` and `/.well-known` to
  `index.html`, and the deploy script expects exactly two origins, the blue/green bucket pair.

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
  `app-runtime-config` block of `public/index.html`, validated by `scripts/render-app-config.js`.
- Module singletons stay single: the DI container, `observabilityCore`, the session correlation
  ID, the connectivity store, i18next, the MUI theme and Emotion cache, and react-router's
  contexts.
- No gate is weakened. The new repository carries the same gates as this one, and the gates here
  that name the user module are rewritten, never loosened.
- Infrastructure changes belong to the team lead; this work states what crm-infrastructure needs
  and does not change it.

## Considered Options

1. **A. A route-contract remote** — the remote exposes its route contract and its DI registrar,
   and the shell composes them the way it composes its own routes today.
2. **B. A bridge-app remote** — the remote wraps a whole app with its own router in
   `createBridgeComponent`, and the shell mounts it under a base path.
3. **C. A build-time package** — the module moves to its own repository and ships as a versioned
   package the shell installs and bundles, the way `@vilnacrm/ui-toolkit` ships. Kept as
   **fallback C**: the shell imports the user module's route registry and DI registrar at build
   time instead of through federation, from source in this pull request and from the `crm-user`
   package after the split.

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

The proposal has six parts. The planning bundle under `specs/user-module-microfrontend/` gives the
design in full; the decision and amendment ids below (D1–D14, AD-1–AD-16, M1–M6) refer to it.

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
3. **The shared platform package (D4, D5, AD-1, AD-2, AD-7–AD-9, M1, M2).** What both builds need
   moves to `src/platform/`, imported only as `@vilnacrm/crm-platform/<entry>` and released
   through the ui-toolkit pipeline (tsc, esbuild, api-extractor, a release tarball and sha256
   digests), not Rslib; [ADR-008](./008-crm-platform-package.md) records that package. It takes
   observability, the HTTP client, resilience, error handling with the inverted `ApiError` family,
   security events, the locale formatter, runtime config, connectivity, reliability, a DI
   `ContainerProvider` that replaces `useService`'s static import of the shell aggregator (the
   holder and the `useService` bridge are two entries, `di/container` and `di`, so the auth paint
   path imports the holder without reaching the bridge), the session, the route contract types
   and the shell-shared UI seams the toolkit cannot take yet, through a platform `ui` entry. UI
   primitives and hooks with no shell or platform consumer (the form field seams, the link
   button, the submit and connectivity hooks) move with the remote.
   - The federation `shared` map lives in one file, `config/federation-shared.mjs`, read by both
     builds. Every entry is a strict singleton (`strictVersion`) with an explicit
     `requiredVersion`. The bare `@mui/material` barrel is not shared, only `@mui/material/`
     deep imports. `@apollo/client` is not shared, because only the remote uses it. zustand is
     shared, because the platform session store uses it. Keys the remote marks `import: false`
     (`react*`, `tsyringe`, `reflect-metadata`, every platform entry) are explicit keys, never
     prefixes. Declaring a key does not provide it: the share plugin provides a bare request only
     when the host build resolves it and force-includes only a path request. So each platform key
     carries a host `import` that is a path request to its source file under `src/platform/`,
     derived from the platform `exports` map, while the package keys stay bare because the shell
     build imports them. A check on the built shell fails unless its share scope holds every key
     the remote marks `import: false`.
   - The host sets `experiments.asyncStartup`, provides the external runtime to the remote, sets
     no `getPublicPath` (federation evaluates it with `new Function`, which the CSP blocks) and
     turns federation `dts` off, so `tsc --noEmit` stays hermetic.
   - `@module-federation/runtime` is the only new production dependency;
     `@module-federation/enhanced` and `@module-federation/rsbuild-plugin` stay devDependencies.
4. **How the shell finds the remote (D2, D6, AD-5, AD-10).** The deploy renders `remotes.user`,
   the path of the remote's manifest, into the `app-runtime-config` block of `index.html`, so each
   shell deploy pins one remote version and a new remote version is a config deploy, not a
   rebuild. `scripts/render-app-config.js` accepts only a same-origin
   `/remotes/user/<semver>/mf-manifest.json` path and renders preload hints for `remoteEntry.js`
   and the `./routes` chunk. It also renders one preload hint per shared chunk the shell's
   start-up awaits, read from the build's `federation/initial-load-set.json`, and the container
   start fails when that file is missing or names a file the tree lacks. The shell derives the
   pure `remoteEntry.js` from that path and registers it, so the runtime never fetches the
   manifest. The router is still built
   synchronously from the shell's routes, and user routes arrive at navigation time through
   react-router's `patchRoutesOnNavigation`. In react-router 7.18.5 that callback runs on the
   initial load and for every path that matches only the `*` route, because the splat sets a
   param on the first match; `/`, `/forbidden`, `/server-error` and the coming-soon paths match
   without params and never call it. After patching, an unknown path still ends on the 404 page,
   and a throw in the callback lands on the nearest route error boundary.
5. **How the remote is served (D7, AD-12, D14).** From the CRM's own origin under a
   `remotes/user/<version>/` prefix in the existing blue/green bucket pair, with no second origin
   and no CSP change. Every file under a versioned path is immutable, the manifest and
   `remoteEntry.js` included; `index.html` stays `no-cache`. While the remote is built in this
   repository its version is the crm release version, which every release bumps, so each released
   build gets a new immutable path; after the split the remote's own release train owns it. The
   CloudFront routing function reserves `/remotes`, so a missing remote file is a 404, not
   `index.html`. Locally, `serve` drops `-s` for a negated rewrite (`!/remotes/**` to
   `/index.html`), so the local stack also answers a missing remote file with a 404. `serve`
   sends that 404 with `404.html`, a byte copy of the shell, so the header policy gives
   `/404.html` the same document headers and CSP as `/index.html`. The same rewrite would let
   `serve` answer a directory under `/remotes/user/` with a file listing that carries no header
   at all, so the policy also sets `directoryListing: false` and refuses to load without it: a
   directory is then a 404 with the same document, as a prefix is on CloudFront. The
   `security headers` probe asserts the status, the headers and the CSP on a missing remote file
   and on two directory URLs. The crm-infrastructure change is a written
   handoff to the team lead, not a pull request from this work; until it lands, the shell image
   serves the remote it builds.
6. **The order (D8, D10, D11, D13, AD-15).**
   1. Extract notifications into `src/modules/notifications`. They stay a shell module, not a
      second remote.
   2. Carve the platform out into `src/platform/` behind dependency-cruiser rules that let the
      user module import only the platform and the toolkit, and the shell nothing of the module.
   3. Federate inside this repository: build the module as remote `user` with a second Rsbuild
      config, serve it under `/remotes/user/<version>/` from the shell image, and run the FR-48
      measurement against `main`. Fallback C (option C) applies if it fails without a budget or
      floor change.
   4. Bootstrap `VilnaCRM-Org/crm-user` (provisional name) from this repository's history with
      `git filter-repo`, plus copied tooling. The copied gate policies are pinned to a
      `crm-gate-policies-<version>.tgz` release asset of this repository: repository-agnostic
      files by digest, and the threshold values as extracted gate-ratchet snapshots that a copy may
      match or tighten, never loosen (ADR-008).
   5. Delete the module from this repository in a later pull request, after the remote's first
      production release and the team lead's infrastructure change.

When the remote cannot load (AD-6), the route discovery throws a `RemoteLoadError` that reaches
the route error boundary and renders the existing reload copy. It reloads the document once, and
only when nobody is signed in, because the token lives only in memory. `/`, `/forbidden` and
`/server-error` keep working. Since the shell cannot tell an undiscovered user path from an unknown
one, unknown paths and `/settings` then show the route error, not the 404 page or the header.

## Positive Consequences

- The user module is built, tested, released and rolled back on its own, and the shell picks up a
  new version through a config deploy without a rebuild.
- A remote that fails to load costs only its own routes. The session, `/`, the error pages and the
  shell header keep working.
- The CSP stays as it is, in this repository and in crm-infrastructure, and no origin is added.
- The router stays synchronous, and the preload hints for the shared chunks, the remote entry and
  the `./routes` chunk keep the serial depth of every route equal to today's.
- The platform package becomes an explicit, versioned contract that later modules build on,
  starting with the Contacts, Deals and Activities modules of issue #123.
- Steps 1 to 3 run under every gate this repository has, so most of the risk surfaces before the
  split, the step that is hard to undo.

## Negative Consequences

- Two repositories carry the full gate set: 100% coverage, Stryker at 100, dependency-cruiser,
  metrics, jscpd, i18n parity, accessibility, visual, Lighthouse, supply chain and the release
  train. The copies stay equal or stricter only through the pinned policy asset and a weekly
  drift job in `crm-user` that opens one tracking issue when this repository releases newer
  policies.
- Shared singletons are negotiated at runtime. A remote built against an incompatible version
  fails in the browser, not in the shell's build. The e2e console gate rejects errors only, not
  warnings, so a mismatch is caught by the `strictVersion` load error, the `remote-contract` spec
  and the `check-remote-contract` target, not by a logged warning.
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
- With the remote down, a mistyped URL shows the route error instead of the 404 page.
- Every gate here that names the user module has to be rewritten: `.dependency-cruiser.js`,
  `eslint.config.mjs`, `config/di-collaborator-policy.js`, `config/i18n-catalog-policy.json`,
  `jest.config.ts`, `rsbuild.config.ts`, `tsconfig.paths.json` and the fixtures in `scripts/ci/`.
- Source maps become per repository. An event carries the shell's release, so the remote's frames
  are symbolicated through Sentry debug IDs, and `crm-user`'s release job uploads its own maps.
- The preloaded auth seed stays in shell source (D9), because its dead-code elimination works only
  in the bundle that compiles it. The remote therefore never reads the seed, and its image needs
  its own `make check-auth-seed-gate` scan over `/remotes/user/*/`.
- crm-infrastructure needs a bucket prefix, a reserved routing prefix, immutable caching, a remote
  deploy pipeline, a render step, a sandbox and a rollback runbook. They arrive as a written
  handoff that the team lead implements; production waits on it before the module is deleted here.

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
in this pull request and from the `crm-user` package after the split.

#### Good (C)

- No federation runtime, no remote entry, and no CloudFront change, so `/sign-in` keeps today's
  request chain.
- Singletons are single by construction, and a version mismatch fails the shell's build.

#### Bad (C)

- No independent deployment: every release of the module needs a shell rebuild and redeploy, the
  very thing ADR-001 was approved to avoid.
- The shell's lockfile pins the module, so a fix in the module waits for a shell pull request.

## Links

- [Issue #419: the user module microfrontend](https://github.com/VilnaCRM-Org/crm/issues/419)
- [ADR-001: Module Federation vs Single-SPA](./001-module-federation-vs-single-spa.md)
- [ADR-008: A versioned platform package](./008-crm-platform-package.md)
- [User module public API contract](../../src/modules/user/README.md)
- [Route registry and shell slots](../../src/routes/README.md)
- [Issue #123: three real CRM modules](https://github.com/VilnaCRM-Org/crm/issues/123)
- [Module Federation: shared dependencies](https://module-federation.io/configure/shared.html)
- [Module Federation: runtime API](https://module-federation.io/guide/runtime/runtime-api.html)
- [Module Federation: React bridge](https://module-federation.io/guide/bridge/react/export-app.html)
- [Module Federation: type hints](https://module-federation.io/configure/dts.html)
- [React Router: `createBrowserRouter`](https://reactrouter.com/api/data-routers/createBrowserRouter)
- [crm-infrastructure CloudFront
  module](https://github.com/VilnaCRM-Org/crm-infrastructure/tree/main/terraform/app/modules/aws/cloudfront)
