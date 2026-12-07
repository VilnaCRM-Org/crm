---
status: complete
workflowType: architecture
stepsCompleted: [1, 2, 3, 4, 5, 6, 7, 8]
project_name: crm
date: 2026-12-07
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
author: 'architect, autonomous run'
inputDocuments:
  - specs/user-module-microfrontend/planning-artifacts/research-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/brief-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/prd-user-module-microfrontend-2026-12-07.md
  - specs/user-module-microfrontend/planning-artifacts/run-summary-user-module-microfrontend-2026-12-07.md
  - docs/adr/007-user-module-federated-remote.md
---

# Architecture: the user module as a Module Federation remote

**Issue:** [#419](https://github.com/VilnaCRM-Org/crm/issues/419). Inputs: the [research][research]
(§N, R1–R11, B1–B12), the [brief][brief], the [PRD][prd] (FR-1–FR-50, NFR-1–NFR-22) and the
[run summary][run-summary], whose D1–D14 bind this document and override [ADR-007][adr-007].
Decisions taken here are `AD-n`; decisions taken on the owner's behalf are `> Assumption:`. This
document writes no production code; sketches are illustrative.

[research]: ./research-user-module-microfrontend-2026-12-07.md
[brief]: ./brief-user-module-microfrontend-2026-12-07.md
[prd]: ./prd-user-module-microfrontend-2026-12-07.md
[run-summary]: ./run-summary-user-module-microfrontend-2026-12-07.md
[adr-007]: ../../../docs/adr/007-user-module-federated-remote.md

**Evidence base.** Worktree `crm-worktrees/user-microfrontend-adr`, `main` at `cb7b54f2a`.
Library behaviour was read from the install that matches `bun.lock` byte for byte
(`crm-worktrees/.nm416/node_modules`): react-router 7.18.5, `@module-federation/*` 2.9.4,
`@rspack/core` 2.3.4, `serve` 14.2.8 / `serve-handler` 6.1.7, `@vilnacrm/ui-toolkit` 0.8.0.
`RR:n` is a line of `react-router/dist/development/chunk-6KYCQHYJ.mjs`; `MF-docs` is
module-federation.io read through Context7. No Jest, tsc, build, Playwright or Docker run was made.

## 1. Decisions at a glance

| ID    | Decision                                                                          | §   |
| ----- | --------------------------------------------------------------------------------- | --- |
| AD-1  | Platform source in `src/platform/`, imported only as `@vilnacrm/crm-platform/*`   | 3   |
| AD-2  | Platform released as a crm release asset through the ui-toolkit pipeline          | 3   |
| AD-3  | `ContainerProvider` inverts DI; `useService` and auth actions resolve through it  | 4   |
| AD-4  | Platform owns the session (`SessionStore`); the remote plugs in a renewer         | 5   |
| AD-5  | User routes arrive through `patchRoutesOnNavigation`, proven against `*`          | 6   |
| AD-6  | Remote failure is a `RemoteLoadError` at the root boundary; reload iff signed out | 6   |
| AD-7  | Host: `asyncStartup`, external runtime, `loaded-first`, no snapshot, `dts: false` | 7   |
| AD-8  | One shared map in `config/federation-shared.mjs`; `strictVersion` everywhere      | 7   |
| AD-9  | `@mui/material` barrel not shared; prefix `@mui/material/` is                     | 7   |
| AD-10 | Shell registers the pure `remoteEntry.js`; the manifest is read at render time    | 7   |
| AD-11 | Remote built here by `rsbuild.remote-user.config.ts` into `/remotes/user/<v>/`    | 7   |
| AD-12 | `serve` drops `-s`; a negated rewrite makes missing `/remotes/**` files 404       | 7   |
| AD-13 | The remote's `./routes` expose registers its eager catalog before it returns      | 8   |
| AD-14 | i18n gate checks catalog sets: shell+platform, and remote `user`                  | 8   |
| AD-15 | Gate policies copied to `crm-user` are pinned by digest to a crm release asset    | 12  |
| AD-16 | ADR-007 revised, ADR-008 added; Approved after owner sign-off and FR-48 (M5)      | 14  |

## 2. Context and constraints

The binding facts, each with its source: the router is built at module evaluation
(`src/routes/routes.tsx:6`); `useService` statically imports the shell aggregator
(`src/providers/di/use-service.ts:4`, R1); the auth store imports the aggregator dynamically
(`@auth/stores/index.ts:18,117`, R3); `ErrorParser` imports `ApiError` from the module (R2);
`ProtectedRoute` mixes session, 2FA status and the banner (`protected-route/index.tsx:22-40`); the
composer fixes shell slots at compose time (`route-composer.tsx:29-31`); `AppLayoutFrame` renders
`outletContext.banner` (`app-layout-frame.tsx:50`); the MF-off pin
(`auth-runtime-deps.test.ts:32-36`); the CSP is `script-src 'self'` (`serve.json:25`); the e2e
console gate fails on `console.error` and `pageerror` only, **not** on warnings
(`tests/e2e/utils/fixtures.ts:64-65`) — research §7.2 said otherwise, so AD-8 makes every mismatch
a thrown load failure instead of relying on a warning.

## 3. Target structure (AD-1, AD-2)

**Decision.** The platform layer is source under `src/platform/`, a folder with its own
`package.json` (`"name": "@vilnacrm/crm-platform"`, own semver, starting `0.1.0`), imported
everywhere, shell and module alike, only by the package specifier `@vilnacrm/crm-platform/<entry>`.

Weighed and rejected: a Bun workspace `packages/crm-platform/` (every `src`-scoped gate would
need widening) and `src/platform/` imported as `@/platform` (the specifier would change at the
split, and the MF share key would miss).

Why: coverage `collectCoverageFrom`, `scripts/ci/mutation-scope.mjs`, `tsconfig.stryker.json`,
`.jscpd.json` (`path: src`), `make lint-metrics` and the `src/**` ESLint blocks already cover
`src/platform/**` with no edit, so no gate is widened or narrowed; the remote's imports read the
same after the split, when the specifier resolves to the installed tarball instead; and MF's
ConsumeShared matches the raw request before aliasing, so an explicit shared key per entry,
`@vilnacrm/crm-platform/<entry>` for each key of `src/platform/package.json` `exports` (§7, run
summary M1), matches in both builds. The provided `version` is written out by
`config/federation-shared.mjs` from `src/platform/package.json`: a path-request provide registers
the configured `version` and infers none (`ProvideSharedPlugin.js:98-101, 193`; readiness R5-2).
There is no prefix key `@vilnacrm/crm-platform/`:
a prefix would admit any deep path at run time and bundle a second copy of an undeclared file
into the remote. The dependency-cruiser rule `platform-declared-entries-only` (§10) rejects an
import of any platform file that is not an `exports` target, and a Story 3.1 unit test asserts
every `@vilnacrm/crm-platform/*` specifier in the module is both an `exports` key and a shared key
(NFR-17).

**Resolution.** One alias in the four places that already carry `@auth`:
`tsconfig.paths.json` (`"@vilnacrm/crm-platform/*": ["./src/platform/*"]`), `rsbuild.config.ts`
`tools.rspack.resolve.alias`, `jest.config.ts` `moduleNameMapper` (also used by the mutation and
integration configs) and `.storybook/main.ts`. No workspace, so `bun.lock` changes only for MF
(NFR-22). ESLint `no-restricted-imports` bans `@/platform`, `@/platform/*` and relative paths into
`src/platform` from outside it (must-fail fixture in `scripts/ci/eslint-gate-fixtures.mjs`).

**Entries.** One entry per area, as the toolkit does one per value export (module-scope work
defeats DCE in a barrel, research §7.8): `di`, `di/container`, `session`, `routes`, `errors`,
`observability`,
`https-client`, `resilience`, `error-handling`, `error-reporting`, `security-events`, `locale`,
`runtime-config`, `env`, `connectivity`, `reliability`, `notifications`, `locale-catalog`,
`hooks/<hook>`, `ui/<seam>`, `ui/theme`. `import { … } from '@vilnacrm/crm-platform'` (bare) is
banned so no barrel is shared whole. A `hooks/*` or `ui/*` entry exists only for a file that a
shell file or another platform file imports at the end state (D4, §4); a file only the user
module imports is module code, not a platform entry. The DI area is the one area with two entries
(readiness R4-5): `./di` targets the `useService` bridge and `./di/container` targets the
container holder (§4), so the paint path and the entry file can import the holder while the two
DI-bridge rules of §10 keep the bridge off them.

**Release (AD-2).** Build: `tsc -p src/platform/tsconfig.build.json` (legacy decorators **with
`emitDecoratorMetadata`**, because esbuild cannot emit `design:paramtypes`) → `esbuild` bundles
each entry from tsc's JS → `api-extractor` rolls up d.ts and checks the committed report
`config/platform/crm-platform.api.md`. Targets: `make platform-package` (build + `npm pack` into
`dist-platform/vilnacrm-crm-platform-<v>.tgz` + `platform-checksums.json`, per-file sha256 like
`config/ui-toolkit-checksums.json`), `make lint-platform-api` (report drift, in `make lint`),
`make check-platform-version` (PR-only, like ADR drift: a changed API report needs a higher
version). `autorelease.yml` attaches the tarball and its checksum file to the crm release when the
platform version is not yet released, with SLSA provenance and cosign like the dist tarball.
`crm-user` installs the release URL and verifies with copied `lint-crm-platform` /
`update-crm-platform` targets, the `lint-ui-toolkit` precedent.

> Assumption: `esbuild` becomes a direct devDependency (today transitive); `@microsoft/api-extractor`
> is already one (`package.json:54`). This is the "platform package" lockfile change NFR-22 admits.

**Module shape.** `config/module-shape.json` gains `components` in `module.allowedFolders` and
`tests.moduleAllowedFolders`, because the remote-only seams shared by auth and settings
(`ui-form`, `ui-password-field`, `ui-server-field-error`, skeleton seams, research §1) need a
module-level home and settings may not import auth (`settings-layer-edges.test.ts`). It is a
reviewed one-word policy edit; `module-shape.test.ts` keeps its single-copy rule.

## 4. Platform contents and the two inversions (AD-3)

**DI inversion (R1, R3).** `src/platform/di/container-provider.ts`:

```ts
interface RegistrarSource {
  load(): Promise<readonly ModuleRegistrar[]>;
}
class ContainerProvider {
  use(name: string, source: RegistrarSource): void; // shell at boot: 'shell', then 'user'
  load(name: string): Promise<DependencyContainer>; // memoized per name; runs that source once
  current(): DependencyContainer; // throws 'container not loaded' before any load
}
```

`useService` becomes `useMemo(() => containerProvider.current().resolve(token), [token])` in
`src/platform/di/use-service.ts`. `DeferredAuthActions.load()` and `AuthProviderLoader` call
`containerProvider.load('shell')` instead of importing `@/config/dependency-injection-config`. The
shell's `src/index.tsx` calls `containerProvider.use(name, source)` twice, for the sources `shell`
and `user` (no chunk is fetched at boot):
`ShellRegistrarSource` (`src/config/shell-registrar-source.ts`), whose `load()` holds the
aggregator import, then `RemoteRegistrarSource` (`src/lib/federation/remote-registrar-source.ts`),
whose `load()` calls `remoteModuleLoader.load('di')`. They are classes, not thunks in the entry,
because `src/index.tsx` is excluded from coverage and so from mutation (`jest.config.ts:70`): every
branch the plan adds at boot lives in a covered class and the entry only calls it (readiness R4-9;
`tests/unit/tooling/entry-wiring.test.ts` pins that the entry gains no branch). The remote's
settings page loaders await `containerProvider.load('shell')` (Story 2.9; `load('user')` from
Story 3.9, when the remote registrar exists) before resolving the page, so a page that calls
`useService` never renders before its registrations; a unit test pins it per settings route.
`load(name)` awaits its source before it awaits `import('tsyringe')`, and the shell source's
aggregator imports `reflect-metadata` first, so the polyfill is evaluated before tsyringe
(readiness R5-7). tsyringe is a strict
singleton, so the tsyringe `container` both registrars write to is one object. The provider is a
module singleton by necessity: it is the cross-build hand-off, and the platform being a strict MF
singleton is what makes it one instance (NFR-17).

**Two DI entries (readiness R4-5).** The holder and the bridge are separate `exports` entries and
separate share keys: `./di/container` → `src/platform/di/container-provider.ts` and `./di` →
`src/platform/di/use-service.ts`. Auth (`DeferredAuthActions`, the auth provider loader) and
`src/index.tsx` import only `./di/container`; code that calls `useService` imports `./di`. The
bridge reaches the holder through the specifier `@vilnacrm/crm-platform/di/container`, the same
request every other consumer makes. There is one holder across builds for the reasons §7 gives
for every platform key: the host build provides both keys (each `import` is a path request, so
each is included whether or not a shell file imports it), the remote consumes both with
`import: false` and so holds no copy, and the Story 3.5 plugin fails a remote that bundles any
`src/platform/**` module. The holder names tsyringe by `import type` and reaches the container by
`import('tsyringe')` inside `load`, never by a static value import (readiness R4-10).

> Assumption: if the first federated build shows the in-platform specifier resolving to a second
> module, the bridge imports `./container-provider` by relative path; the host compiles that file
> once, so it is the same module, and no rule or key changes.

Sources are named (`use(name, source)`: `shell`, then `user`) and settle on their own (run summary
M3). `load('shell')` never waits on, or fails with, the remote; `load('user')` rejects with
`RemoteLoadError` when the remote `./di` fails, so only the remote pages that await it fail. On
`cb7b54f2a` no file outside `src/providers/di` and the user module calls `useService`, so today
only remote pages await the container.

**Error inversion (R2).** `src/modules/user/lib/api-errors/*` and
`src/modules/user/types/api-errors/*` move to `src/platform/errors/`; `ErrorParser`
(`src/utils/error/`) moves to `src/platform/errors/` too. `instanceof` holds across builds because
the class is evaluated once, from the shared platform.

**Observability (R11).** `PiiScrubber` gains `use(scrubber: TextScrubber)`; the remote registers
`SocialCallbackTextScrubber` and `TwoFactorTextScrubber` when its `./routes` expose evaluates.
`ApolloLinkFactory` leaves observability for the remote (`src/modules/user/lib/apollo/`), because
only the remote uses Apollo and Apollo is not shared (D5). The platform therefore has no Apollo
peer.

**Move map** (directory granularity; research §1 buckets):

- `src/config/{runtime,env,zod.ts,types}` (not the seed file) →
  `src/platform/{runtime-config,env,config}`.
- `src/services/{https-client,resilience,error,error-reporting,security-events,locale-formatter,types}`
  → `src/platform/<same>`; `src/services/observability` minus three files → same.
- `src/utils/{error,use-focus-on-mount.ts,types/error}` → `src/platform/{errors,hooks}`.
- `src/lib/{reliability,connectivity,live-region,locale-catalog,notifications}` → same names.
- `src/hooks/{use-page-title,use-arrival-focus,use-notifications}.ts`, with
  `src/hooks/types/notifications-port.ts` → `src/platform/hooks/` (Story 2.8). Each has a shell or
  platform importer. The five hooks only the module imports go to the module (list below).
- `src/providers/{di,mui-theme}`, `src/styles/{theme,colors,focus-ring}.ts`, `src/styles/types/`
  and `src/components/types/providers/` → `src/platform/{di,ui/theme}` (Story 2.10).
- `src/routes/types/*` minus `protected-layout.ts` → `src/platform/routes/`; this includes
  `navigation-state.ts`, which Story 2.8 moves with its platform importer `use-arrival-focus`
  (export `./routes`).
- `src/components/{ui-button,ui-live-status,ui-link,route-fallback}` → `src/platform/ui/<same>`;
  `@auth` session pieces (§5) → `src/platform/session/`.
- `src/components/{ui-breakpoints,ui-typography,ui-container}` and
  `src/components/render-with-theme.tsx` → `src/platform/ui/<same>`, each its own `ui/*` entry
  (Story 2.10), because moved platform and module files render them.
- `src/components/ui-color-theme/index.ts` and `src/components/types/ui-color-theme` →
  `src/platform/ui/ui-color-theme/` (Story 2.10). It is its own folder, and its one importer is
  `ui-typography/theme.ts`, a platform file, so it is platform-internal and gets no `exports`
  entry.
- `src/components/error-boundary/` splits (Story 2.10): `ui-error-boundary.tsx`,
  `error-fallback.tsx`, `styles.ts`, `i18n/` and `types/error-boundary` →
  `src/platform/ui/error-boundary` (the module's `AuthErrorBoundary` renders them directly); the
  route-error family (`route-error*.tsx`, `error-page-loader.ts`, `error-page-status-detector.ts`)
  stays shell, because only `route-composer.tsx` and `route-mapper.tsx` import it. No error-page
  code enters the platform and no shell prop is needed.
- `src/components/ui-notification-outlet/`, `src/hooks/use-notification-announcement.ts` and their
  types → `src/platform/ui/notification-outlet` (Story 2.10): the module renders the outlet
  (`settings/routes/user-profile/index.tsx:6`), it imports only platform code, and the
  notifications module consumes it from the platform.
- `src/components/types/{ui-app-shell,ui-sidebar}` → `src/platform/ui/types` (export `./ui/types`,
  Story 2.10): type-only, importing only `react` and platform `routes` types.
- `src/components/{ui-footer,ui-shell-content}` → platform `ui` entries, with
  `src/assets/icons/logo/vilna-logo.svg` (Story 2.19), because the remote's public pages use them;
  `AppLayout`'s width does not change (NFR-7).
- To the module's `lib/`: `src/utils/{user-service-api-url,get-graphql-url}.ts`,
  `apollo-link-factory.ts`, the
  social-callback and two-factor text scrubbers. To module `components/` and feature `assets/`:
  the remote-only `ui-*` seams and the users of `@/assets/{icons,notification}`.
- **D4 applied file by file** (grep at `cb7b54f2a`, with the planned moves of the notifications
  module, `ui-form` and `ui-password-field` taken into account). A file is platform only when a
  shell file (the notifications module counts as shell) or another platform file imports it at the
  end state; otherwise it moves into the module in Story 2.11:

  | File                                    | End-state importers                          | Destination     |
  | --------------------------------------- | -------------------------------------------- | --------------- |
  | `src/hooks/use-abortable-submit.ts`     | auth and settings hooks only                 | `u/hooks/`      |
  | `src/hooks/use-submit-retry.ts`         | auth and settings only                       | `u/hooks/`      |
  | `src/hooks/use-once-callback.ts`        | `auth/routes/two-factor` only                | `u/hooks/`      |
  | `src/hooks/use-arrival-notice.ts`       | `auth/routes/sign-in` only                   | `u/hooks/`      |
  | `src/hooks/use-connectivity.ts`         | `ui-form` (moves to the module), settings    | `u/hooks/`      |
  | `src/components/ui-form-field`          | `ui-password-field` (module), auth, settings | `u/components/` |
  | `src/components/ui-form-input-field`    | `ui-form-field` (module), auth               | `u/components/` |
  | `src/components/ui-link-button`         | `ui-form` (module), auth, settings           | `u/components/` |
  | `src/components/ui-offline-notice`      | `ui-form` (module) only                      | `u/components/` |
  | `src/components/ui-notification-outlet` | settings; two notifications-module stories   | platform `ui/`  |
  | `src/hooks/use-arrival-focus.ts`        | `layouts/use-frame-focus` (shell), auth      | platform        |
  | `src/hooks/use-page-title.ts`           | `coming-soon`, `error-page`, `home` (shell)  | platform        |
  | `src/hooks/use-notifications.ts`        | the outlet (platform), notifications (shell) | platform        |
  | `src/utils/use-focus-on-mount.ts`       | `error-fallback` (platform), `error-page`    | platform        |
  | `src/lib/connectivity`                  | `src/index.tsx` (shell), the module hook     | platform        |

  Here `u/` is `src/modules/user/`. The hook types under `src/hooks/types/` follow their hook
  (`u/types/hooks/` for the first three rows), as do the `src/components/types/*` folders of the
  moved seams. The module's `use-connectivity` reads the store from the `connectivity` entry.

> Assumption: `ui-notification-outlet` stays a platform `ui` entry although no file of the shell
> **build** imports it: only `settings/routes/user-profile` renders it in production, but two
> notifications-module stories import it, and a shell file may not import the user module (FR-7).
> It is therefore the platform entry that proves the path-request provide of §7: without it the
> remote would find no provider.

- `src/modules/user/features/notifications`, notification-only hooks, `ui-bell-notice`,
  `ui-notification-history` and `ui-notification-content` (only `ui-bell-notice` imports it) →
  `src/modules/notifications` (Story 1.2).

Stays shell: `src/routes/{routes,registry,app-routes,route-composer,route-mapper,route-validator}`,
`protected-layout*`, `shell-slot-factory`, layouts, `ui-app-*`, `coming-soon`, the route-error
family above, `src/i18n.js`, `src/config/env/preloaded-auth-token.ts` (D9), the DI aggregator and
`src/lib/federation/` (the remote loader and `RemoteEntryUrl`, §7). `src/api/{generated,
contracts}`, `codegen.ts` and the contract scripts stay where they are (run summary M6): the module
owns them through the FR-6 and FR-7 rules, and they leave with it.

**Move-map check.** Every `@/…`, `@auth/…` and relative import target of a file bound for the
platform or the module was resolved at `cb7b54f2a` against this map. No target is unplaced. The
eleven edges that still cross a boundary are each removed by a named story: `use-shell-layout`
(2.18), the DI aggregator and `use-service` (2.9), the seed file (2.14), `@/i18n` (2.21),
`ROUTE_PATHS` including `error-fallback`'s home link (2.13, `PLATFORM_ROUTE_PATHS.home`), the error
parser's module barrel (2.4), and `apollo-link-factory` plus the two scrubbers (2.7). Story 2.21's
full-tree `make lint-deps` AC proves the result.

> Assumption: the module story `social-networks-comparison.stories.tsx` imports
> `@/components/layouts/app-layout.styles`; Story 2.19 replaces that with story-local `sx` staging,
> because a module story may not import a shell layout.
>
> Assumption: `RouteValidator` and the `RouteMapper` stay shell, because only the shell composes;
> the remote ships data typed by the platform `routes` entry.

## 5. Session split (AD-4, D3)

```ts
// @vilnacrm/crm-platform/session — types in session/types/, logic in session/session-store.ts
type SessionEnd = 'signed-out' | 'refused' | 'expired';
interface SessionGrant {
  readonly token: string;
  readonly refreshToken: string | null;
  readonly email?: string | undefined;
}
interface SessionRenewer {
  refresh(): Promise<SessionRefreshKind>;
  signOut(token: string): Promise<void>;
}
interface PlatformSession extends ProtectedSession {
  // token(), rejected()
  subscribe(listener: () => void): () => void;
  establish(grant: SessionGrant): void;
  end(reason: SessionEnd): void; // clears, observabilityCore.clearUser(), demo signOut
  provide(renewer: SessionRenewer): void;
  seed(token: string | null): void; // shell boot only (preloaded seed / demo restore)
}
```

`SessionStore` (`*Store`) implements it over a zustand store `{ token, refreshToken, email }`;
`rejected()` and `refresh()` answer `refused` with no renewer (FR-10). Platform hooks:
`useSessionToken`, `useSessionRefresh` (generic JWT `exp` timer: `SessionExpiryHandler` and
`AccessTokenExpiryParser` move unchanged), `useSignOut` (`renewer?.signOut(token)` then
`end('signed-out')`; a renewer failure is captured and still clears locally). Sandbox restore
moves to `session/sandbox-demo-session-provider.ts`; the credential match stays in the remote.

**Seeding.** `src/index.tsx` calls `sessionStore.seed(sessionSeedSource.read())` before
`root.render`. `SessionSeedSource` (`src/config/env/session-seed-source.ts`, shell source, covered
and mutated) returns the demo-restore token when there is one, otherwise
`preloadedAuthTokenSeed.read()`, so that choice is not a branch in the uncovered entry (readiness
R4-9). The seed method stays the single guarded method in shell source (D9 invariants 1–3
unchanged); `sessionStore` never imports it.

**Shell.** `ProtectedRoute` moves to `src/components/layouts/protected-route.tsx` (re-exported
from `src/routes/protected-layout.ts`, keeping the lazy `protected-layout` chunk), reads
`useSessionToken`, arms `useSessionRefresh`, keeps `useSessionRedirectState`, and redirects to
`PLATFORM_ROUTE_PATHS.signIn` (`src/platform/routes/platform-route-paths.ts`, value `/sign-in`;
it also carries `settings`, which the shell navigation links, and `home`, which the module and the
platform `ErrorFallback` link to; a Story 2.13 unit test asserts each value equals the shell's
`ROUTE_PATHS` value).
Outlet contract after the split: `ProtectedSessionContext = { signOut, session }`;
`twoFactorStatus`, `setTwoFactorStatus` and `banner` leave it (FR-11, FR-12).

**Slots.** `RouteModuleShell` gains `banner?: ShellBannerLoad` (`() => Promise<{ default:
ComponentType }>`); `ShellSlotKey` and `ShellChunkSource` gain `banner` / `app-shell:banner`.
`AppLayout` takes a `banner` slot and renders it where `outletContext.banner` renders today. Because
the remote is discovered after compose, the composer hands `ProtectedLayoutLoader` deferred loads,
`remoteRouteLoader.slot('userMenu' | 'banner')`, which load `user/routes` and resolve to the
contract's slot, or to an empty component when the contract declares none. A failed load goes
through the existing `slotFailureReporter`; the header and navigation stay usable (FR-37).

**Remote.** `SessionRenewalAdapter` (`*Adapter`) wraps `SessionTokenProvider` (single-flight
GraphQL refresh) and `RestSignOutRepository` into a `SessionRenewer`; the `./routes` expose calls
`sessionStore.provide(...)` on evaluation with a lazy adapter that loads the DI graph on first use,
so the paint path stays container-free (NFR-11). Sign-in, e-mail-token redemption and the sandbox
match call `establish`. `twoFactorStatus`, `pendingSessionId`, `recoveryCodesRemaining`, loading
and error flags stay in a remote store: `twoFactorStatus` in `src/modules/user/lib/two-factor/`
(module level, since auth writes and settings reads it), cleared through `sessionStore.subscribe`
when the token becomes `null`.

## 6. Routing (AD-5, AD-6, D2)

**Proof that `patchRoutesOnNavigation` fits.** In react-router 7.18.5:

1. Initial load. With the option set, `createRouter` runs `checkFogOfWar` on the initial matches
   (RR:1564-1572); an active fog sets `initialMatches = null` and `initialized = false`
   (RR:1574-1586); `initialize()` then calls `startNavigation(POP, …, { initialHydration: true })`
   (RR:1704-1707), whose `handleLoaders` calls `discoverRoutes` (RR:2307-2324), which awaits
   `patchRoutesOnNavigation({ path, matches, patch, signal })` (RR:3352-3370). **Yes on load.**
2. Paths matching only `*`. `checkFogOfWar` with matches is active when
   `Object.keys(matches[0].params).length > 0` (RR:3325-3350). A splat match sets `params['*']`,
   and `matchRouteBranch` gives every match one accumulated params object (RR:694, 729, 732), so
   `matches[0]` carries `*`. **Yes for `*`-only paths;** `/`, `/forbidden`, `/server-error` and
   the coming-soon paths match without params, so they never call it (FR-22).
3. After patching, a param-free match returns success (RR:3393-3394); an unknown path that matches
   nothing deeper returns its `*` matches as success (RR:3396-3408), so the 404 page renders.
4. A throw returns `{ type: 'error' }` (RR:3377-3378) and the error lands on the nearest boundary
   of the partial matches, or the root (RR:2327-2346) — `RouteError landmark="main"` today.
5. While the initial discovery runs, `renderFallback` is true; without a `hydrateFallbackElement`
   react-router warns "No `HydrateFallback` element" (RR:6396-6402), so the root route gets
   `hydrateFallbackElement: <RouteFallback />` (deferred 150 ms, polite live region; no CLS).

**Design.** `routes.tsx` stays the only `createBrowserRouter` call (issue-#116 selector):
`createBrowserRouter(composed.items, { patchRoutesOnNavigation })`, the option being
`(args) => remoteRouteLoader.discover(args)`.
The composer names three ids (`root`, `protected`, `app-layout`) and always emits the protected
branch. `RemoteRouteLoader` (`src/routes/remote-route-loader.ts`, `*Loader`):

- `discover({ patch, signal })`: return at once when already patched; else await
  `remoteModuleLoader.load('routes')` (a `ChunkRetryLoader`, so one retry), run `routeValidator`
  on the `RouteModuleRegistry`, map with `routeMapper` (landmark `region` under `app-layout`,
  `main` under `root`), then `patch('app-layout', protectedRoutes)` and `patch('root',
publicRoutes)` unless `signal.aborted`; mark patched only after a non-aborted patch.
- Failure: throws `RemoteLoadError` (`*Error`, platform `reliability/`) carrying `recoverable`,
  `strategy: 'reload'`, `messageKey: 'error_boundary.chunk_load'`, `severity`, `cause`;
  `recoverableErrorGuard` accepts it, so `RouteError` renders the existing reload copy (no new
  key, KPI-10) and `onRouteError` reports it with `surface: 'route'`. A malformed contract throws
  the same way (FR-25).
- Reload rule: the loader asks `ReloadOnceGuard` (key `remote:user`) for one document reload
  **only when `sessionStore.token()` is `null`**; with a token it never reloads (the token is
  memory-only). This is the equivalent of "public only", since the shell cannot know whether an
  undiscovered path is public.

`remoteModuleLoader` (`src/lib/federation/remote-module-loader.ts`, `*Loader`) reads
`appConfigSource` lazily on the first `load`, because `routes.tsx` evaluates (and the router starts
its first navigation) before the body of `src/index.tsx` runs.

> Assumption: with the remote down, every undiscovered path, including a mistyped one, shows the
> route error, not the 404 page (PRD FR-26 assumption); `/settings` then renders the route error
> at the root, without the header, because its protected parent is unknown until discovery.

## 7. Federation host, remote and serving (AD-7–AD-12, D5–D7)

**Shared map (AD-8)** — `config/federation-shared.mjs`, read by both rsbuild configs and by the
FR-15 unit test:

| Key                                                           | Host                       | Remote                     |
| ------------------------------------------------------------- | -------------------------- | -------------------------- |
| `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client` | singleton                  | singleton, `import: false` |
| `react/jsx-dev-runtime` (development maps only)               | singleton                  | singleton, `import: false` |
| `react-router`, `i18next`, `react-i18next`                    | singleton                  | singleton, fallback        |
| `@emotion/react`, `@emotion/styled`                           | singleton                  | singleton, fallback        |
| `@mui/system`, `@mui/system/`                                 | singleton                  | singleton, fallback        |
| `@mui/material/`, `@vilnacrm/ui-toolkit/`                     | singleton                  | singleton, fallback        |
| `react-hook-form`, `zustand`                                  | singleton                  | singleton, fallback        |
| `tsyringe`, `reflect-metadata`                                | singleton                  | singleton, `import: false` |
| each `@vilnacrm/crm-platform/<entry>`                         | singleton, `import` a path | singleton, `import: false` |

Keys whose remote side is `import: false` are **explicit** keys, never prefixes (run summary M1):
a provided prefix covers only the deep modules the providing build imports, so a platform entry or
a `react-dom` subpath only the remote imports would have no provider and no fallback. The platform
keys are generated from `src/platform/package.json` `exports`. The `react*` keys are written out
in the map (Story 3.1), not found by a grep: `react`, `react-dom`, `react-dom/client`,
`react/jsx-runtime` (the compiler's automatic JSX runtime emits it, and MUI and Emotion import it
from inside the bundles, so no source file names it) and, in development maps only,
`react/jsx-dev-runtime`. There is no `react/` or `react-dom/` prefix key.

**How each `import: false` key gets its provider.** Declaring a key is not enough. A provide whose
request is bare (a package name or `@vilnacrm/crm-platform/<entry>`) is provided only when the
host build itself resolves a module with that request; only a provide whose request is a path
(`./`, `../`, `/`) is force-included. Read in the installed packages:

- `@module-federation/enhanced/dist/src/lib/sharing/ProvideSharedPlugin.js:94-104` sorts provides
  into `resolvedProvideMap` (path requests), `prefixMatchProvides` and `matchProvides` (bare);
  `:107-116` acts on `matchProvides` only inside `normalModuleFactory.hooks.module`; `:183-200`
  (`finishMake`) calls `addInclude` for `resolvedProvideMap` entries only.
- `@rspack/core/dist/index.js` `SharePlugin` (the plugin the rsbuild plugin reaches through
  `@module-federation/rspack`, `compiler.webpack.container.ModuleFederationPlugin`) builds each
  provide as `[options.import || key]: { shareKey: options.shareKey || key, … }` and drops a key
  whose `import` is `false`. The native binding carries the same three maps
  (`ProvideSharedPluginInner provides resolved_provide_map match_provides prefix_match_provides`)
  and the `ProvideSharedPlugin:finish_make` and `normal_module_factory_module` hooks.

So the host side of the map is:

- **Platform keys:** `hostShared` gives every `@vilnacrm/crm-platform/<entry>` key an `import` that
  is a path request to its source file, `./src/platform/<exports target>`, derived from
  `src/platform/package.json` `exports`. `config/federation-shared.mjs` takes the platform source
  root as input and holds no repository path itself. The entry is then included as its own lazy
  chunk at `finishMake` whether or not a shell file imports it, and it costs the eager entry
  nothing. The share key stays the specifier, so the remote's `import: false` consume matches it.
- **Package keys** (`react`, `react-dom` and their listed subpaths, `tsyringe`,
  `reflect-metadata`) stay bare. They are provided because the shell build imports each one, read
  at `cb7b54f2a`: `react` and `react/jsx-runtime` from every shell component (in a development
  build `react/jsx-dev-runtime`, the only build whose map holds that key); `react-dom` from
  `@mui/material`'s `Portal` and react-router's DOM export, which the shell bundles;
  `react-dom/client` from `src/index.tsx`; `reflect-metadata` and `tsyringe` from the DI aggregator
  `src/config/dependency-injection-config.ts`, whose static imports are what provide the two
  keys. The platform's `ContainerProvider` adds a dynamic `import('tsyringe')` inside `load` and
  an `import type`; it has no static value import of tsyringe, which would put tsyringe in the
  awaited set on every URL and break NFR-11 (readiness R4-10; `paint-path-graph.test.ts` pins
  it). That is proved, not assumed: the Story 3.4 check below fails when a key is missing.

> Assumption: the Rust half of rspack's `ProvideSharedPlugin` could not be read (it ships as a
> native binary), and the rspack docs read through Context7 describe only bare `provides`. The JS
> wrapper and the binding's symbol names match the reference implementation line for line, so a
> path-request `import` is taken to be force-included at `finish_make`. The Story 3.4 share-scope
> check on the **built** shell is the proof; if it fails, the fallback is a lazy share-anchor
> module in the shell that imports every platform entry, which needs no other change here.

**Share-scope check (Story 3.4).** `make check-remote-contract` reads the built shell's share scope
(`federation/shell-manifest.json` `shared`) and fails unless it holds every key that
`remoteShared` marks `import: false`, at a version that satisfies the remote's `requiredVersion`.
Its must-fail fixture is a shell manifest with one such key removed. It runs in the `e2e testing`
job from Story 3.4 on, so a missing provider is found before the remote first loads in a browser
(Story 3.10). That job has no image-build step, so the target depends on `start-prod` (the build
`make test-e2e` then reuses), copies `/app/dist` out of the running `prod` container and runs the
script in the `playwright` service, between the route-coverage step and the Playwright step
(readiness R4-8). The same script fails when `dist/federation/` holds a file other than the
shell manifest, its stats file and `initial-load-set.json`: those files are served on purpose
and hold no secret (readiness R4-11). Two more checks close the list before that load (readiness
R3-4). The remote build
fails when it bundles an ordinary copy of a module from an `import: false` package or from
`src/platform/` (Story 3.5): a subpath key the map misses is not shared, so it shows up as exactly
such a copy. And from Story 3.6, when the images first carry the remote, the same target compares
the **built** remote's manifest with the built shell's scope. Story 3.15 adds the exposes shape.

Every entry sets `strictVersion: true` and an explicit `requiredVersion`. A mismatch then throws
in `loadShare`, the remote does not run, and §6's error path applies (Q-F, FR-16); the e2e console
gate cannot see the warning a non-strict singleton would log. Prefix keys keep a fallback in the
remote, because a host provides only the deep modules its own build imports: a toolkit subpath or
MUI component only the remote uses loads from the remote's copy while its own imports still
resolve to the shared singletons. `@apollo/client` is not shared (D5).

**Barrel (AD-9).** `@mui/material` (bare) is **not** shared: a provided module keeps all its
exports, so sharing the barrel would ship all of MUI (MF-docs "shared tree shaking"), and
`runtime-infer` falls back to the full bundle when usage differs. The 37 bare imports in `src` move
to deep imports and an ESLint `no-restricted-imports` entry with a must-fail fixture keeps them
out. The toolkit's prebuilt files import the barrel (335 sites in `build/`); each build tree-shakes
its own barrel copy, and the contexts that must be single live in the shared `@mui/system`,
`@mui/material/styles` and Emotion.

**Q-C.** `requiredVersion` and `version` for URL-spec and aliased dependencies are written out,
never inferred: rspack infers them in native code we cannot read, and the toolkit spec is a URL.
`config/federation-shared.mjs` derives them from the installed manifests
(`node_modules/@vilnacrm/ui-toolkit/package.json` → `version: '0.8.0'`, `requiredVersion:
'^0.8.0'`; `src/platform/package.json` likewise), so a pin bump moves both builds at once; a unit
test pins that each equals the installed version.

**Host options (AD-7)**, appended to `rsbuild.config.ts` plugins:

```ts
pluginModuleFederation({
  name: 'crm_shell',
  remotes: {},
  shared: hostShared,
  shareStrategy: 'loaded-first',
  dts: false,
  manifest: { fileName: 'federation/shell-manifest.json' },
  experiments: {
    asyncStartup: true,
    provideExternalRuntime: true,
    optimization: { disableSnapshot: true, target: 'web' },
  },
});
```

- `asyncStartup` replaces a manual `import('./bootstrap')` boundary and prevents eager-consumption
  errors (MF-docs `experiments.asyncStartup`); `src/index.tsx` keeps its synchronous body.
- `provideExternalRuntime` (allowed for a pure consumer) lets the remote use the host's runtime:
  MF-docs measure `remoteEntry.js` at 18.0 KB gzip with `disableSnapshot` + `target: 'web'` and
  5.4 KB with `externalRuntime` added.
- No `getPublicPath` (evaluated with `new Function`, `sdk/dist/utils.js:82-83`); the host keeps
  `assetPrefix` `/`. The shell manifest feeds the FR-40 contract test.

**Remote options (AD-11)** — `rsbuild.remote-user.config.ts`, sharing the SWC decorator settings,
the `define` block and the raw budgets with the host through `scripts/rsbuild/shared-config.ts`:

```ts
pluginModuleFederation({
  name: 'user',
  filename: 'remoteEntry.js',
  shared: remoteShared,
  dts: false,
  exposes: { './routes': './src/modules/user/index.ts', './di': './src/modules/user/config/di.ts' },
  shareStrategy: 'loaded-first',
  manifest: { fileName: 'mf-manifest.json' },
  experiments: { externalRuntime: true, optimization: { disableSnapshot: true, target: 'web' } },
});
// output: { assetPrefix: 'auto', distPath: { root: 'dist-remote-user' } }; tools.htmlPlugin: false
// splitChunks.cacheGroups: authFormsVendors, authForms, authPageVendors (moved from the host)
```

`./di` imports `reflect-metadata` first (it is a separate build entry; the "imported once" rule in
CLAUDE.md gains this second sanctioned site, pinned by a test). `./routes` default-exports the
module's `RouteModuleRegistry` (`authRoutes`, `settingsRoutes` with `shell.userMenu` and
`shell.banner`).

**Remote version.** While the remote is built in this repository, its version is the crm release
version: the root `package.json` `version`. `src/modules/user/package.json` `version`, the MF
manifest and the served path `/remotes/user/<version>/` all carry it, and a unit test fails when
the three (and the committed `public/index.html` pin) differ. The release train bumps the root
version on every release and stamps the other two places in the same release commit (Story 3.17:
`version-file` lists both manifests, and a `pre-commit` script rewrites the `public/index.html`
pin), so every released build is served from a new path and `immutable` stays true for
`remoteEntry.js`, which carries no content hash. After the split, `crm-user`'s own release train
owns the version.

> Assumption: builds between two releases (pull requests, `main` CI, sandboxes) reuse the last
> release version with different content. CI and local browsers start from an empty cache, so
> `immutable` does no harm there; the handoff (§13 item 5) asks the sandbox to serve `/remotes/**`
> with `no-cache`.

`scripts/build-remote-user.sh` (Story 3.5) is the single command that builds `dist-remote-user/`
and copies it to `dist/remotes/user/<version>/`. `make build-remote-user` runs it, and so do both
Dockerfile build stages after `bun x rsbuild build` (which covers `make build-out` and
`make start-prod`), the `check-auth-seed-gate` and `perf-budget` recipes, and the `bundle size`
workflow's PR build. `make build` builds the dev container, not a bundle, and is not edited.

**Q-D and AD-10.** No snapshot pre-seeding: `addGlobalSnapshot` is reachable only through the
runtime "helpers" utilities, not the runtime API that
`@module-federation/runtime/dist/index.d.ts:16` exports (`registerRemotes`, `loadRemote`,
`preloadRemote`, …). Instead the shell registers `{ name: 'user', entry: <dir>/remoteEntry.js }`:
an entry without `.json` is a pure remote entry (`runtime-core/dist/utils/tool.js:17-18`), so the
snapshot plugin never fetches a manifest (`plugins/snapshot/index.js:26`), which is what makes
`disableSnapshot` safe. `RemoteEntryUrl` (`*Url`, `src/lib/federation/remote-entry-url.ts`, next
to `remote-module-loader.ts`, shell-only like it) derives the entry from
the configured manifest path; the renderer fails a manifest whose `metaData.remoteEntry.name` is
not `remoteEntry.js`.

**Runtime config (FR-27–FR-30).** Schema: `remotes: z.strictObject({ user: ManifestPath
}).optional()`; `appConfigSource.remotePath('user')` validates with `split('/')` and one
per-segment pattern (a nested-quantifier regex trips `security/detect-unsafe-regex`): exactly
`['', 'remotes', 'user', <semver>, 'mf-manifest.json']`, semver core plus dot-separated non-empty
prerelease identifiers, so `..`, a query, a fragment or an origin cannot pass.
`scripts/render-app-config.js` gains `APP_CONFIG_REMOTE_USER_ENTRY` with the same rule (a shared
fixture table keeps the three layers equal, as for URLs today); it reads the manifest from the
served tree (`<dist>/remotes/user/<v>/mf-manifest.json`), fails when absent, and writes preload
links before the `app-runtime-config` element: `<link rel="preload" as="script">` for
`remoteEntry.js` and each `exposes[routes].assets.js.sync` file, no `crossorigin` (MF injects a
plain `<script>`, and the remote sets no `crossOriginLoading`). The committed default in
`public/index.html` names the root `package.json` version (Story 3.2);
`runtime-config-contract.test.ts` fails when the pin, the root version and
`src/modules/user/package.json` differ.
`src/index.tsx` then calls `remoteModuleLoader.warm('routes')` at boot, so every
preload is consumed on every page and Chrome never logs an unused-preload warning. The warm-up
never rejects: `RemoteModuleLoader.warm` starts the load and catches the failure, so no unhandled
rejection reaches the e2e console gate's zero-tolerance `pageerror` channel, and discovery
reports the failure once (NFR-18, Story 3.11). The catch is in the loader class, which is
covered and mutated, not in the entry (readiness R4-9).

**Serving (AD-12, FR-20, FR-21).** `config/security-headers.json` `cacheControl` gains
`/remotes/**` → `public, max-age=31536000, immutable`; `serve.json` is regenerated.
`serve -s` prepends `{ source: '**', destination: '/index.html' }` (`serve/build/main.js:541-550`),
which turns a missing remote file into a 200 HTML page. The Dockerfile `CMD` drops `-s` and the
generated `serve.json` carries `rewrites: [{ source: '!/remotes/**', destination: '/index.html' }]`:
serve-handler rewrites only when the file is missing (`serve-handler/src/index.js:618-620`) and
matches `source` with minimatch (`:59`), which honours a leading `!`. A bats case and the
`check-security-headers` probe pin the 404 and the immutable header on `/remotes/user/<v>/`.

**No directory listing (readiness R5-1).** The negated rewrite leaves more than missing files
unrewritten: a directory URL below `/remotes/` (`/remotes/user/`, `/remotes/user/<v>/`) exists on
disk and is no file. serve-handler lists a directory unless `directoryListing` says otherwise
(`serve-handler/src/index.js:256-275, 336`), and the listing branch answers 200 `text/html` without
calling `getHeaders` (`:644-672`), so the page would carry no CSP, `X-Frame-Options`, `nosniff`,
HSTS or CORP. Under `-s` those URLs were rewritten to the shell. The policy therefore carries
`"directoryListing": false`, the generator and the runtime renderer write it into `serve.json`,
and `loadPolicy()` refuses a policy without it. With the key `false` the request takes the 404
path (`:675-694`) and is answered with `404.html`, which the next paragraph covers. `/remotes` and
`/remotes/` do not match `/remotes/**` and are still rewritten to the shell. This also matches
CloudFront (D7), where a prefix is not a document.

**The 404 document (readiness R4-1).** The miss is not an empty response. serve-handler answers
it with `dist/404.html` (`serve-handler/src/index.js:492-511`), a byte copy of the shell that the
seed gate's sandbox check requires, and computes the headers for the path `/404.html`. With the
document rule on `/index.html` alone that response would be a bootable copy of the app with no
CSP, no `X-Frame-Options` and no `no-cache`; under `-s` it did not exist, because every path was
rewritten to `/index.html`. So the policy's document rule names both documents
(`document.sources`: `/index.html` and `/404.html`) and `cacheControl` gives `/404.html`
`no-cache`; the generator emits the rule per source, the runtime renderer extends `connect-src`
and `img-src` on both, and `loadPolicy()` refuses a policy that lacks either path. The probe
fetches a missing `/remotes/user/<v>/…` file and the directory URLs `/remotes/user/` and
`/remotes/user/<v>/`, and asserts on each status 404, the full document header set and a CSP equal
to the one on `/`, with fixture servers that drop each and one that answers a directory with a
200 listing. No CSP directive or source changes and no floor moves: the `404.html` answer, for a
missing file and for a directory alike, carries the same headers as the shell (NFR-13).

> Assumption (readiness R5-8, accepted warning): serve-handler sends a 404 as a bare JSON error,
> without `getHeaders`, when the request's `Accept` includes `application/json`
> (`serve-handler/src/index.js:476-486`, `:554-557`). No `serve.json` key reaches that branch. A
> navigation, a script request and a preload do not send that header, and the body is a fixed
> error object, not a document. It is a known limit of the local server, named in the handoff.

**Dev.** `docker-compose.yml` gains a `dev-remote-user` service on the same bind mount running the
remote config's dev server on a port declared in `.env.example` beside `DEV_PORT`; the host dev
server proxies `/remotes/user/<v>` to it. Same
origin, same dev CSP.

> Assumption: remote HMR through the proxy needs `dev.client` pointed at the proxied path; if it
> does not connect, the remote dev server still rebuilds and a reload picks the change up.

**Telemetry (NFR-18).** `RemoteModuleLoader.load` tags observability with `remote.user.version`.

> Assumption: the remote's source maps are symbolicated by Sentry debug IDs, not by release name,
> because an event carries the shell's release; `crm-user`'s release job uploads them.

## 8. Localization (AD-13, AD-14, Q-G)

**Q-G.** `src/modules/user/index.ts` (the `./routes` expose) calls
`lazyCatalogLoader.register(i18next, { en, uk })` with the auth catalog at module evaluation,
before its default export is returned. `RemoteRouteLoader` patches routes only after that module
resolves, so the 113 keys (and every `meta.titleKey`) exist before any user route renders; the
user-menu and banner slots load through the same module. Lazy catalogs (237 keys) keep registering
in their own chunks. The remote uses the shared `i18next` default instance, which the shell's
`src/i18n.js` initialises with the formatters; `@/i18n` imports in the module become `i18next`.

**Gate split (AD-14).** `config/i18n-catalog-policy.json` gains `remoteCatalogSets: { user: {
root: 'modules/user', eager: ['modules/user/features/auth/i18n'], registeredBy:
'modules/user/index.ts' } }`. `scripts/localization-generator.js` merges only the shell set
(shell + the platform catalogs under `src/platform/ui/*/i18n/`: `error-boundary` and
`route-fallback`) into `src/i18n/localization.json` (143 → 30 keys plus platform keys). `make
lint-i18n` keeps checks 1–4 per set: a `t()` under `src/modules/user/**` must resolve in the remote
set or the platform catalog, a shell `t()` in the shell set; duplicate keys are checked across
**all** sets, since `addResourceBundle(…, true)` would overwrite silently; a set with no catalogs or
no keys fails. Must-fail fixtures: one per set plus one cross-set duplicate.

## 9. Performance (D10, NFR-9–NFR-11)

**Request chain.** H = `index.html`; E = shell entry chunks; S = the shared-module chunks the
shell's start-up awaits; R = `remoteEntry.js`; X = the `./routes` expose chunk; P = page
chunk(s); F = form sections. "Hinted" is the build served after the Story 3.11 render step.

| URL                           | Today           | After, hinted                        | After, no hints                  |
| ----------------------------- | --------------- | ------------------------------------ | -------------------------------- |
| `/sign-in`, `/sign-up`        | H → E → P → F   | H → (E ∥ S ∥ R ∥ X) → P → F          | H → E → S → R → X → P → F        |
| recovery, reset, e-mail × 3   | H → E → P       | H → (E ∥ S ∥ R ∥ X) → P              | H → E → S → R → X → P            |
| `/` (seeded)                  | H → E → P, menu | H → (E ∥ S ∥ R ∥ X) → P, menu from X | H → E → S → P; R → X for menu    |
| `/forbidden`, `/server-error` | H → E → P       | H → (E ∥ S ∥ R ∥ X) → P; R, X unused | H → E → S → P                    |
| `/definitely-not-a-route`     | H → E → P       | H → (E ∥ S ∥ R ∥ X) → discover → P   | H → E → S → R → X → discover → P |

**The S hop (readiness R3-1, R3-11).** `shareStrategy: 'loaded-first'` with `asyncStartup` makes
the entry's start-up await every shared module the entry consumes before the entry module runs,
and a non-eager shared module is its own async chunk: `ProvideSharedModule.js:81-83` and
`ConsumeSharedModule.js:88-90` put it behind an `AsyncDependenciesBlock`. The federated shell
therefore has one hop today's build lacks, E → S, on **every** URL, shell routes included. An
earlier draft said the serial depth matches today on every URL; that held for R and X only. It
holds for S as well once Story 3.11 renders one preload link per S file, read from
`federation/initial-load-set.json`: the parser then fetches S beside E. Between Story 3.4 and
Story 3.11 the hop is serial (series L), and it stays serial wherever no render step runs (the
sandbox today, §13 item 5). ADR-007 as written added three hops (research §7.4).

**Bytes.** The two initial-entrypoint budgets are held on the **initial load set**, E + S, not on
E alone. After federation react, react-dom, the router, the MUI deep modules, emotion, i18next and
the platform entries the shell imports sit in S, under `dist/static/js/async/`, where neither the
Rspack hint nor today's `bundle-size-report.mjs` counts them (`bundle-size-report.mjs:14-16,
88-90`). Counting E alone would leave both budgets passing while they measure only the shell's own
code and the MF runtime: a gate weakened in effect with no value edited. So Story 3.4 derives the
set from the build's stats into `federation/initial-load-set.json` (entry chunks plus every
shared-module or build-time-remote chunk that start-up awaits; a key the host only provides is not
in it), fails every production build whose raw sum exceeds `raw.maxInitialEntrypointBytes` in an
rsbuild `onAfterBuild` hook beside the unchanged Rspack hint, and makes the report enforce
`gzip.maxInitialEntrypointBytes` on the same sum. Each has a must-fail fixture.

Estimate for E + S: today's measured entry (388 / 125 KB) + MF runtime (≈ 56 KB raw / 18 KB gzip
after `disableSnapshot` + `target: 'web'`, MF-docs table; research's unoptimised upper bound
108 / 30.7 KB) − the auth catalog (15.7 KB raw / 5.1 KB gzip JSON, measured with `zlib` on
`auth/i18n/{en,uk}.json`) ≈ 428 / 138 KB of the 470 / 165 KB budgets.

> Assumption: ≈ 428 / 138 KB is a floor, not a mid-point. A provided module keeps all its exports
> (AD-9, §7), so `react-router`, `i18next`, `react-i18next` and the other
> whole-package keys lose the export-level tree shaking they have in today's entry, and every S
> chunk adds its own wrapper. The headroom is 42 KB raw / 27 KB gzip and nothing was built to
> size those two terms. Story 3.4 AC 6 decides on the first host build; it is the fallback-C
> trigger and no budget is edited to make room.
>
> Assumption: that non-eager shared modules become separate async chunks was read in
> `@module-federation/enhanced` 2.9.4 and in rsbuild's output layout (`distPath.jsAsync`), not
> seen in a build; rspack's native plugins are taken to mirror the reference. If the libraries
> stay in E, the summed check measures what the hint measures and is kept: it is right either way.

Per URL Lighthouse script transfer: + R (≈ 5.4 KB gzip) + X (route data and
catalog, estimated < 10 KB); `/sign-in` ≈ 196 + 13 + 15 ≈ 224 KB of 265 KB. Remote chunks are
assets under the same 400 KB raw / 130 KB gzip per-asset budgets, enforced by the remote config's
hints and by `bundle-size-report.mjs` over `dist-remote-user/`. All figures except the catalog are
estimates; the measurement below decides.

**Per user route (readiness R4-6).** The estimate above subtracts the auth catalog and the user
route contracts from the entry, yet those bytes still block the first paint of every user URL.
Story 4.1 therefore holds, per user route, the initial load set plus `remoteEntry.js` plus that
route's chunks to both entry budgets, raw and gzip: in the report, and at the end of
`scripts/build-remote-user.sh` for the raw sum, so every build that produces both dists fails on
it. No budget value changes, and each sum has a must-fail fixture.

**The set is asserted, not trusted (readiness R4-3).** A derivation that returned an empty or
one-level set would pass every summed check. `scripts/initial-load-set.js` therefore fails
closed: the set is non-empty, and it holds the provider chunk, as a whole chunk group, of every
shared key the start-up consumes, followed transitively. A spec on the built shell
(`tests/e2e/federation/initial-load-set.spec.ts`) proves it in a browser from both sides: with
every `static/js` request outside the set aborted React still mounts, and with one awaited file
aborted it does not.

**Mitigations**, all in this design: synchronous router (AD-5); `loaded-first`; preload hints plus
boot warm-up; external runtime; `disableSnapshot` + `target: 'web'`; no barrel sharing; no Apollo
sharing; auth cache groups recreated in the remote build (FR-19).

**Measurement and decision rule (FR-48).** Phase 2, before the `crm-user` bootstrap: the
`bundle size` workflow reports the initial load set and per-asset raw and gzip for both dists;
Lighthouse CI runs desktop and mobile, median of 3, on all 11 URLs of `lighthouse/constants.js`
against `main` on the same runner (compared by benchmark index). Fallback C applies when, after the
mitigations above, any CI assertion fails: a category floor (mobile 0.84 …), a `resource-summary`
budget, an Rspack hint, the raw initial-load-set check or a gzip budget (the last three already in
Story 3.4). Never a budget or floor edit. The PR body and ADR-007 record the numbers either way.

**Fallback C (ADR-007 option C)** is defined once, here, and used by that name in Story 4.3, PRD
FR-48 and ADR-007: the shell imports the user module's route registry (`./routes`) and DI
registrar (`./di`) at build time instead of through federation — from source in this PR, and from
the `crm-user` package after the split. It keeps §3–§5 and §8 and replaces §6–§7; the platform,
the session split, the boundary rules and the catalog split stand unchanged.

## 10. Gates and tooling (FR-34, FR-35, NFR-19)

Every rewrite keeps or adds a must-fail fixture; none is loosened and the gate ratchet runs
unlabelled.

- **`auth-runtime-deps.test.ts`**: the MF-off pin becomes `federation-shape.test.ts`: host has no
  `exposes`, `remotes: {}`, `shareStrategy: 'loaded-first'`, `asyncStartup`,
  `provideExternalRuntime`, `dts: false`, no `getPublicPath`; remote exposes exactly `./routes`
  and `./di`; both read `config/federation-shared.mjs`; every entry strict; no `@apollo/client`,
  no bare `@mui/material`.
- **Dependencies (FR-17, run summary M2).** `@module-federation/runtime` (2.9.4, already in
  `bun.lock`) is added to `dependencies`, and `src` imports the runtime API only from it; the
  rspack plugin aliases `@module-federation/runtime$` to its bundled runtime
  (`@module-federation/rspack/dist/ModuleFederationPlugin.js`), so it is the same instance. Its
  closure (`runtime-core`, `sdk`, `error-codes`) enters the licence, Trivy and SBOM scope.
  `@module-federation/enhanced` and `@module-federation/rsbuild-plugin` stay devDependencies:
  `enhanced` would pull the DTS plugin (`ws`, `undici`, `adm-zip`), the CLI and the manifest
  plugin into the production closure. `federation-shape.test.ts` pins the single import site.
  The ADR drift gate is met by §14.

- **dependency-cruiser** (each with a fixture in `scripts/ci/depcruise-rule-fixtures.mjs`):
  `platform-is-leaf` (`^src/platform/` → nothing else under `src/`);
  `user-module-platform-toolkit-only` (FR-6: `^src/modules/user/` → `^src/` only into itself,
  `src/platform/` or `src/api/generated/`, M6); `shell-no-user-module` (FR-7: no `src/**` file
  outside the module reaches it,
  no exemption); `notifications-module-self-contained` (renamed from line 605);
  `platform-declared-entries-only` (NFR-17, §3: from `^src/` outside the platform into
  `^src/platform/`, `pathNot` the `exports` target files read from `src/platform/package.json`, so
  an undeclared deep import fails in both builds);
  `no-paint-path-import-di-bridge` (reachable) and `no-eager-shell-import-di-bridge` (direct
  edge) both retarget the bridge file `src/platform/di/use-service.ts` and keep their `from`; each
  has a must-fail fixture that reaches the bridge and a silent one that reaches the holder
  `container-provider.ts` (readiness R4-5, Story 2.9);
  `no-di-config-import-outside-composition-root` loses its dead `use-service` exemption (the
  bridge no longer imports the aggregator) and names `src/config/shell-registrar-source.ts`, the
  class that now holds that import, in its place, so the list keeps its length;
  `no-routes-import-feature-internals` loses its `protected-route/` exemption (line 573).
- **The generated contract (M6).** dependency-cruiser's `options.exclude.path:
'^src/api/generated/'` drops every edge whose target is the generated contract, so FR-6 admitting
  it is checked by a fixture that stays silent, and FR-7's ban on shell files is ESLint's: a
  `no-restricted-imports` entry for `@/api/generated`, `@/api/generated/*` and relative paths into
  `src/api/generated` in every `src/**` block outside the module, with a shell must-fail case in
  `eslint-policy.test.ts` (Stories 2.21, 3.12).
- **ESLint**: `no-restricted-imports` for `@/platform*`, bare `@vilnacrm/crm-platform`, bare
  `@mui/material`, and `@/api/generated*` outside the module (M6); `componentDiGateIgnores` keeps
  the auth path; messages naming `@/modules/user`
  updated; `eslint-gate-fixtures`, `sonarjs-gate-fixtures` and `probe-di-component-gates` probe
  paths moved where their folders moved.
- **`config/di-collaborator-policy.js`**: scope adds `src/platform/{services,utils,…}/**` mirrors
  of today's globs; render-path entries re-pointed; the `@auth` barrel stays the module's public
  barrel; the platform entries join the public-barrel carve-out list.
- **`config/class-naming-policy.js`**: no new suffix (§16 lists the new classes).
- **Seed gate (FR-13, NFR-14)**: Story 3.8 edits the `check-auth-seed-gate` recipe: the production
  image carries `dist/remotes/user/<v>/` through the Dockerfile stages, and the two host builds
  (production and opted-in) run `scripts/build-remote-user.sh` after `$(RSBUILD_BUILD)`. The scan
  covers `dist/remotes/user/*/` in both builds, fails when it scanned no remote file in either, and
  keeps the opted-in shell control. The MF runtime is bundled into the shell eager entry and the
  remote uses `externalRuntime`, so the runtime is scanned through the shell `dist/`.
- **Security headers**: the gate probes `/remotes/user/<v>/remoteEntry.js` (immutable, CORP,
  nosniff) and a missing file: status 404 with the full document header set and the exact CSP,
  since that response is the `404.html` copy of the shell (§7, readiness R4-1).
- **Path filters (readiness R4-4)**: `bundle size` is the one path-filtered workflow that builds
  the bundle. Its filter gains `config/federation-shared.mjs`, `scripts/rsbuild/**`,
  `scripts/initial-load-set.js` and `scripts/security-headers.js` (Story 3.4), then
  `rsbuild.remote-user.config.ts` and `scripts/build-remote-user.sh` (Story 4.1).
  `tests/unit/tooling/build-input-path-filters.test.ts` fails when a file either rsbuild config
  imports, transitively, outside `src/` and `node_modules` is missing from such a filter.
  `dockerfile performance` keeps its image-keyed filter (epics A45).
- **The entry file (readiness R4-9)**: `src/index.tsx` stays excluded from coverage, so
  `tests/unit/tooling/entry-wiring.test.ts` pins its count of functions, `catch` clauses and
  branches to today's; the plan adds calls to it and no logic.
- **Initial-entrypoint budgets (NFR-10, readiness R3-1)**: `scripts/initial-load-set.js`, the
  `onAfterBuild` hook `scripts/rsbuild/initial-load-budget-plugin.ts` and the summed check in
  `bundle-size-report.mjs` (§9, Story 3.4), each with a must-fail fixture whose sizes are computed
  from the budget file. The Rspack `performance` block and `config/performance-budget.json` are
  untouched, so the gate ratchet sees no change and both budgets measure more, never less. The
  derivation fails closed and a spec proves the set on the built shell (§9, readiness R4-3); Story
  4.1 adds the raw and gzip sums per user route (readiness R4-6).
- **Coverage, mutation, metrics, jscpd** cover `src/platform` and the moved module with no
  config change; `collectCoverageFrom` exclusions do not grow, and no moved file goes from counted
  to excluded (`src/styles/colors.ts` leaves the `**/styles/**` exclusion and becomes counted;
  Story 2.10 pins it). Mutation shards grow if a shard
  nears its kill switch, never the timeout.
- **Tooling tests** (research §5): `performance-serving` follows the remote's named chunks and the
  root `hydrateFallbackElement`; `user-module-composition-root` drops tokens that moved to the
  platform; `state-architecture-contract` points at `SessionStore`; `runtime-config-contract`
  covers `remotes.user`; `route-registry-boundary`, `paint-path-graph`, `modules-layer-import`,
  `notification-graphql-only`, `storybook-*` re-pointed; `ci-job-hygiene` covers new jobs.
- **Route coverage (FR-24)**: `make check-e2e-route-coverage` reads shell `route-paths.ts` and the
  remote's `src/modules/user/lib/route-paths.ts`; a key in both sets fails (fixture).
- **Make targets**: `build-remote-user`, `platform-package`, `lint-platform-api`,
  `check-platform-version`, `check-remote-contract`, `publish-test-harness-image`,
  `pack-gate-policies` — each with a `tests/bats/make-target-coverage.tsv` row. The edited recipes
  `check-auth-seed-gate` (Story 3.8) and `perf-budget` (Story 4.1) update their existing rows and
  their `tests/bats/makefile_targets.bats` evidence.

## 11. Testing lanes (D12, FR-37–FR-40)

- **Unit and integration.** Platform tests mirror the source under `tests/{unit,integration}/
platform/`; module tests stay under `tests/**/modules/user/` (they leave with the module);
  notifications under `tests/**/modules/notifications/`. Jest runs without MF; the alias resolves
  the platform from source. The router unit test drives `createMemoryRouter` with a fake
  `RemoteModuleLoader`: known shell path never calls it, user path patches, `*` path ends at 404,
  rejection renders `RouteError`, aborted signal does not patch.
- **Composed lane.** `make test-e2e`, `test-visual`, `test-a11y-e2e`, Lighthouse and memlab already
  run against the `test-harness` image; it now serves `/remotes/user/<v>/` built from the same
  commit (the pin for this PR; a `crm-user` release tarball later, digest-verified).
- **Remote-down spec.** `tests/e2e/federation/remote-unavailable.spec.ts`, three desktop engines,
  seeded session, `page.route('**/remotes/user/**')` fulfilled with abort, 404 and 500 in turn:
  `/` renders header and navigation; `/settings` and `/sign-in` show the route error with focus on
  its `<h1>`; `/forbidden` is unaffected. The deliberate `console.error`s are allowlisted per test
  through `allowedConsoleErrors`, never globally.
- **Initial-load-set spec.** `tests/e2e/federation/initial-load-set.spec.ts` (Story 3.4) is the
  control of §9. Its second case expects an uncaught start-up error, which the shared console
  guard has no option for, so the spec records `pageerror` and console errors itself and asserts
  both lists in full; it sets no `allowedConsoleErrors` and the guard is not edited.
- **One-retry spec.** `tests/e2e/federation/remote-retry.spec.ts` (Story 3.14) fails the
  `remoteEntry.js` requests until the first script load has failed, lets the next one through, and
  asserts the user route renders with no document reload. It proves the single retry of AD-6
  against the real runtime, not a mock.
- **Contract, shell side.** `make check-remote-contract` (a step of `e2e testing`, before the
  Playwright step; recipe in §7) lands in two halves. From Story 3.4: the built shell's share scope
  holds every key `remoteShared` marks `import: false` (§7). From Story 3.15: against the pinned
  remote `mf-manifest.json`, exposes are exactly `./routes`, `./di`, and every host version
  satisfies the remote's `requiredVersion`. `tests/e2e/federation/remote-contract.spec.ts` asserts
  zero `[ Federation Runtime ]` console warnings on a user route. A unit test runs `routeValidator`
  on the module's registry from source.
- **Contract, remote side; harness image.** `make publish-test-harness-image` pushes
  `ghcr.io/vilnacrm-org/crm-test-harness:<version>` by digest in the release job, attested and
  signed like the deployable image. `crm-user` mounts its build at `/remotes/user/<v>/` in that
  image and runs the same contract script against the pinned harness and platform.

## 12. Notifications extraction and the new repository (D8, D11, Q-B)

**Notifications (FR-33), first commit series:** `git mv` the feature to
`src/modules/notifications/{features/notifications,config,…}` with `package.json`, `README.md`,
`index.ts`; DI root to `modules/notifications/config/{di,tokens}.ts`; registry import and route id
`notifications`; the notification-only `ui-*` components and hooks (research §1 `platform*` rows)
into the module; `i18n-catalog-policy.json` entry; depcruise rule rename plus fixture; 39 test
files and `tests/builders/notification-record.ts` re-pointed; `.storybook` decorators; docs.

**Bootstrap (FR-41), companion pull request:**

1. Org admin creates empty `VilnaCRM-Org/crm-user` (Q-A, provisional).
2. Fresh clone of crm, then `git filter-repo` (not on any image or on the host today; the
   bootstrap installs one pinned release and verifies its pinned sha256 first, the
   `scripts/docker/install-bun.sh` pattern, Story 6.1) keeping: `src/modules/user`,
   `tests/unit/modules/user`, `tests/integration/modules/user`, `tests/e2e/modules/user`, the 16
   user visual specs and their snapshot folders, `tests/apollo-server`, `docker/apollo-server`,
   `Mockoon.Dockerfile`, `codegen.ts`, `src/api/{generated,contracts}` (same paths, M6), the user
   builders and utils of research §6, the three user memlab and k6 scenarios,
   `.github/workflows/contract-*.yml`.
3. Copied tooling (not history): Makefile subset, compose files, Dockerfiles, eslint, depcruise,
   jest, stryker, tsconfig, `.jscpd.json`, the `config/` policies, `scripts/ci/*` the gates use,
   commitlint and Husky, `.gitleaks.toml`, the workflows of research §7.7.
4. `package.json` pins `@vilnacrm/crm-platform` and `@vilnacrm/ui-toolkit` tarball URLs + digests.
5. CI points its browser lanes at the pinned shell harness image (§11).

**Q-B (AD-15).** Each crm release attaches `crm-gate-policies-<version>.tgz` and its sha256 list,
built by `make pack-gate-policies` (the one target name, also in Story 5.4). The pack has two
parts, and this is the one list:

- **(a) Byte for byte** — files that hold no repository path: `config/module-shape.json`,
  `config/class-naming-policy.js`, `config/metrics-policy.json`, `config/performance-budget.json`,
  `config/federation-shared.mjs` (made repository-agnostic: it takes the platform and toolkit
  manifests as inputs; crm passes `src/platform/package.json`, `crm-user` the installed package's
  manifest), `.markdownlint.yaml`, `config/gate-thresholds.manifest.json`, the rules half of the
  DI collaborator policy (below), and the comparison code itself:
  `scripts/ci/gate-ratchet/{extractors,load-extractors,snapshot,compare,extract-cli}.mjs` and
  `scripts/ci/check-gate-copies.mjs`.
- **(b) Extracted values** — `pack-manifest.json`: the gate-ratchet snapshot
  (`{ numeric: { key: { value, direction } }, sets: { key: { items, rule } } }`) of every file
  `config/gate-thresholds.manifest.json` guards, per Jest environment, each entry with a `scope`.
  Repository-specific items carry `scope: "crm"` and are not compared: the k6 endpoints
  `homepage` and `errorPages`, and the Jest inclusions `scripts/localization-generator.js` and
  `scripts/ci/ui-toolkit/**`.

`crm-user` checks both offline in `make lint-gate-copies` (in `make lint`): (a) by digest, where
any byte change is drift; (b) by running the same extractors over its own files and calling
`compareSnapshots(file, packSnapshot, local)` — the ratchet's per-key direction (`min`, `max`,
`no-grow`, `no-shrink`) — so an equal or stricter value passes and a weaker one fails.
`compareSnapshots` has no notion of `scope`, so `check-gate-copies.mjs` itself drops every numeric
key and every set item marked `scope: "crm"` from **both** snapshots before the call; a unit test
pins that a `crm`-scoped difference is ignored and an unscoped one is not.
`make update-gate-copies` (networked) rewrites the copies and pins on a reviewed bump. A weekly
drift job in the `crm-user` overlay (Story 6.7) opens or updates one `gate-policy-drift` issue when
crm released newer policies. Why not a package import: the gate ratchet and every gate read local
files, and the digest pin is the ui-toolkit precedent. Must-fail fixtures: an edited (a) copy and
a weakened (b) value.

**Not in the pack.** `config/di-collaborator-policy.js` holds about 57 crm `src/` paths, and
`di-collaborator-gate.test.ts` fails on a stale entry, so a byte copy would break `crm-user`.
Story 5.4 splits its repository paths into `config/di-collaborator-paths.js`, which each repository
owns; the rules half travels in (a). The paths half takes everything that names a repository
path: the scope (`LOGIC_SOURCE_GLOBS`, `LOGIC_SOURCE_PATHS`, today `src/services/**` and the
like), `EXEMPT_RENDER_PATH_FILES` and the `path` and `sample` values of `ALLOWED_TARGETS`. The
rules half keeps what is path-free: the file-kind `EXEMPT_PATTERNS`, `ALLOWED_LIBRARIES`, the
carve-out kinds and the selector and rule builders, which read the paths half as input.
`eslint.config.mjs`, `config/docs-policy.json` and `.prettierrc` are repository-specific and stay
out.

> Assumption: feasibility was checked against `scripts/ci/gate-ratchet/extractors.mjs`, which
> already yields per-file snapshots, and `compare.mjs`, whose `compareSnapshots` takes two
> snapshots of one file; no extractor change is needed.
> Assumption: the ratchet scripts travel in (a) so the comparison code in `crm-user` cannot drift
> from crm's.

## 13. Infrastructure handoff (D7, D14, FR-50)

`docs/infrastructure/user-remote-handoff.md`, linked from the PR, no crm-infrastructure PR:

1. **Layout.** `remotes/user/<version>/` in **both** buckets of the blue/green pair; no third
   origin (`deploy_content.py` `origin_pair_role()` needs exactly two).
2. **Routing.** `/remotes` added to `routing.js` `reserved`, with `routing.test.cjs` cases
   `/remotes`, `/remotes/user/1.2.3/missing.js` (404, never `index.html`).
3. **Caching.** Every object under a versioned path `public, max-age=31536000, immutable`, set by
   the remote deploy itself (the hash regex would miss `remoteEntry.js`); `index.html` `no-cache`.
4. **Deploy.** A remote pipeline uploads a verified `crm-user` release to both buckets, never
   deletes, needs no invalidation; a shell "config deploy" re-renders `index.html` with
   `APP_CONFIG_REMOTE_USER_ENTRY` (added to `deploy.yml`'s `docker run -e`), the remote tree on
   disk for the preload render, uploads it, invalidates `/index.html`.
5. **Sandbox.** The sandbox bucket gets the shell build, the PR's remote and a render step. Today
   it is built with `make build-out` and has no render step (research §7), so until this item
   lands it serves no preload hints, neither for R and X nor for the shared chunks S: it works,
   with the extra serial hops of §9, and its timings are not production's (readiness R3-13). A
   sandbox build reuses the last release version (§7), so the sandbox serves `/remotes/**` with
   `no-cache`, not `immutable`.
6. **Rollback.** Re-render to the previous version; versions are never deleted.
7. **CSP.** `headers.tf` unchanged; same-origin covers scripts and fetches.
8. **Acceptance checks.** Curl recipes for each item above, run by the team lead.

Local parity is AD-12; until the team lead lands items 1–4, production keeps serving the remote
the shell image builds (D13).

## 14. ADRs (AD-16, FR-46)

**ADR-007 revision.** The content is revised now; the status stays Proposed until the owner
approves and the FR-48 measurement passes, then moves to Approved in the PR (run summary M5).
Context counts 4 shell files and 73 paths; exposes `./routes` + `./di` only (D1); the session split
of §5; the platform as `src/platform` released through the
ui-toolkit pipeline, not Rslib (D4); the amended shared map with `strictVersion`, no barrel, no
Apollo; navigation-time discovery replacing the async bootstrap (D2) with the RR proof; host
`asyncStartup` and external runtime; pure `remoteEntry` registration; same-origin bucket prefix,
no second origin, immutable versioned manifest (D7); deploy-time render as the runtime discovery
(D6); D13's order (federate here, bootstrap `crm-user`, delete later); D14; the measured FR-48
outcome and the fallback C rule of §9; Deciders @kravalg.

**ADR-008 (new):** "A versioned platform package shared by the shell and every remote" — the
`src/platform` + specifier structure, entry granularity, the release and digest pipeline, the
version rule tied to the API report, and gate-policy distribution (AD-15), because issue #123's
modules will build on it independently of the user module. Row added to `docs/adr/README.md`.

## 15. UI component inventory

- Remote load failure: the existing `RouteError` + `ErrorFallback` (reload strategy).
- Initial discovery wait: the existing `RouteFallback` as the root `hydrateFallbackElement`.
- Recovery-codes banner: the existing markup, moved into the remote's `shell.banner` slot, which
  `AppLayoutFrame` renders where the banner renders today.
- User menu: the existing `shell.userMenu` slot through `ShellSlotFactory`.

No new component, copy, token or visual; the Figma gate has nothing to check.

## 16. Diagrams and new classes

```mermaid
flowchart TB
  subgraph Shell["crm shell build"]
    IDX["index.tsx: seed session, warm remote"] --> RT["routes.tsx: router + patchRoutesOnNavigation"]
    RT --> RRL["RemoteRouteLoader"] --> RML["RemoteModuleLoader"]
    AGG["DI aggregator"] --> CP
    PR["ProtectedRoute, AppLayout, slots"]
  end
  subgraph Platform["@vilnacrm/crm-platform (shared singleton)"]
    CP["ContainerProvider"]
    SS["SessionStore"]
    INF["http, observability, errors, reliability, ui/*"]
  end
  subgraph Remote["remote user (/remotes/user/v/)"]
    ROUTES["./routes: registry, catalog, renewer"]
    DI["./di: registrar"]
  end
  RML -->|loadRemote| ROUTES & DI
  PR & ROUTES --> SS
  DI --> CP
  Shell & Remote --> Platform
```

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Shell entry
  participant R as React Router
  participant M as RemoteModuleLoader
  B->>B: index.html, preload remoteEntry + routes chunk
  B->>S: entry chunks (async startup, share scope)
  S->>R: createBrowserRouter (path /sign-in matches only *)
  R->>M: patchRoutesOnNavigation({ path: '/sign-in' })
  M->>B: remoteEntry.js and routes chunk from the preload cache
  M-->>R: patch(root, public routes); catalog registered
  R->>B: sign-in page chunk, then form sections
  Note over S,R: For / the index route matches without params, so no discovery runs;
  Note over S,R: the user-menu slot loads the routes module the boot warm-up started.
```

New classes and suffixes, all from the existing table: `ContainerProvider`, `SessionStore`,
`RemoteLoadError`, `RemoteModuleLoader`, `RemoteRouteLoader`, `RemoteEntryUrl`,
`SessionRenewalAdapter`, and the three shell `*Source` classes that keep boot logic out of the
uncovered entry: `ShellRegistrarSource`, `RemoteRegistrarSource`, `SessionSeedSource`; moved
unchanged: `SessionExpiryHandler`, `AccessTokenExpiryParser`,
`SandboxDemoSessionProvider`, `ApolloLinkFactory`, the scrubbers. **No new suffix.**

## 17. FR traceability

| FR    | Component (§)                             | FR    | Component (§)                      |
| ----- | ----------------------------------------- | ----- | ---------------------------------- |
| FR-1  | `src/platform`, release targets (3)       | FR-26 | `RemoteLoadError`, reload rule (6) |
| FR-2  | `ContainerProvider` (4)                   | FR-27 | schema, source, renderer (7)       |
| FR-3  | `platform/errors` (4)                     | FR-28 | `remotePath`, renderer, bats (7)   |
| FR-4  | scrubbers, `components/`, `ui/*` (3, 4)   | FR-29 | semver-only manifest path (7)      |
| FR-5  | `app-routes.ts` coming-soon (4)           | FR-30 | preload render + warm-up (7)       |
| FR-6  | `user-module-platform-toolkit-only` (10)  | FR-31 | `./routes` registration (8)        |
| FR-7  | `shell-no-user-module` (10)               | FR-32 | catalog sets (8)                   |
| FR-8  | `SessionStore`, `ProtectedRoute` (5)      | FR-33 | notifications module (12)          |
| FR-9  | `SessionRenewalAdapter`, `establish` (5)  | FR-34 | gate rewrites (10)                 |
| FR-10 | no-renewer path (5)                       | FR-35 | `src` scoping (3, 10)              |
| FR-11 | module `lib/two-factor` (5)               | FR-36 | gate-policy digests (12)           |
| FR-12 | `shell.banner` slot (5)                   | FR-37 | remote-unavailable spec (11)       |
| FR-13 | seed gate over remotes (10)               | FR-38 | composed lane (11)                 |
| FR-14 | host options (7)                          | FR-39 | harness image publish (11)         |
| FR-15 | `federation-shared.mjs` (7)               | FR-40 | contract checks (11)               |
| FR-16 | `strictVersion`, `RemoteLoadError` (6, 7) | FR-41 | filter-repo bootstrap (12)         |
| FR-17 | `runtime` to `dependencies` (10, M2)      | FR-42 | copied gates (12)                  |
| FR-18 | remote options (7)                        | FR-43 | contracts in `crm-user` (12)       |
| FR-19 | remote cache groups (7)                   | FR-44 | harness-image lanes (11, 12)       |
| FR-20 | Docker copy, release version, header (7)  | FR-45 | `crm-user` release (12)            |
| FR-21 | negated rewrite, 404 headers (7)          | FR-46 | ADR-007, ADR-008 (14)              |
| FR-22 | synchronous router (6)                    | FR-47 | docs (10, 14)                      |
| FR-23 | `RemoteRouteLoader.discover` (6)          | FR-48 | measurement rule (9)               |
| FR-24 | `route-paths.ts`, coverage gate (10)      | FR-49 | readiness, gate (process)          |
| FR-25 | validator + mapper on patch (6)           | FR-50 | handoff doc (13)                   |

## 18. Risks

| #   | Risk                                                                                 | Handling                        |
| --- | ------------------------------------------------------------------------------------ | ------------------------------- |
| K1  | MF runtime and un-shaken shared packages push the initial load set past 470 / 165 KB | Story 3.4 AC 6; fallback C (§9) |
| K12 | Shared chunks add a serial hop after the entry                                       | Story 3.11 hints (§9)           |
| K2  | Toolkit barrel copies duplicate MUI bytes in the remote                              | per-asset budgets; measured     |
| K3  | `!` rewrite negation misbehaves in serve-handler                                     | bats 404 case before merge      |
| K4  | `strictVersion` blocks a one-sided toolkit patch bump                                | one shared map; contract check  |
| K5  | Prefix sharing provides only what the host imports                                   | remote keeps fallbacks (§7)     |
| K11 | A path-request `import` is not force-included by rspack                              | Story 3.4 check; share anchor   |
| K6  | esbuild-only platform build drops decorator metadata                                 | tsc-first pipeline (§3)         |
| K7  | Remote HMR through the proxy                                                         | assumption §7                   |
| K8  | Discovery adds a remote load before the 404 page                                     | in the 11-URL measurement       |
| K9  | `crm-user` not created in time (org admin)                                           | PRD §4 fallback branch          |
| K10 | Profile 0.85 vs CI 0.84 leaves a 0.84–0.85 band                                      | gate FAIL, not fallback C       |

## 19. PRD changes this architecture needs

- **FR-15:** drop the bare `@mui/material` key (AD-9); `react-router`, `i18next`, `react-i18next`,
  the prefixes and `zustand` keep a remote fallback; `reflect-metadata` and `react*` join
  `import: false`; every entry `strictVersion`; each platform key gets a host `import` that is a
  path request, and the built shell's share scope is checked (§7).
- **FR-20, FR-29:** the served version is the root `package.json` version while the remote is
  built here (§7).
- **FR-16 / KPI-11:** the e2e console gate rejects errors only; a mismatch fails as a thrown load
  failure plus the `remote-contract` spec, not through a warning.
- **FR-17 / D5:** only `@module-federation/runtime` joins `dependencies` (M2).
- **FR-28:** unchanged input; the shell derives `remoteEntry.js` and never fetches the manifest.

- **NFR-10:** the two initial-entrypoint budgets are held on the initial load set, the entry
  chunks plus every shared-module or remote chunk start-up awaits (§9); no value changes.

No FR is infeasible.
