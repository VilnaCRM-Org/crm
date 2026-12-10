# Route registry

Routing in this CRM is **module-owned data**, not a hand-edited tree in the app
shell. Each module/feature declares its routes through a small typed **public
route contract**; a registry collects the contracts and a composer assembles the
`createBrowserRouter` tree. Adding a page touches only the owning module — never
`routes.tsx` or the composer (issue #105).

## Why

A 50+ page CRM built by many parallel human and AI contributors cannot route
through one shared file. A single `createBrowserRouter([...])` literal is a
merge-conflict hotspot and a central coupling node that reaches across every
module boundary. Module-owned contracts give each page a bounded blast radius,
keep a feature's URLs/guards/lazy chunks colocated with the feature, and make the
route set discoverable (audit, nav, sitemap).

## Files

| File                         | Responsibility                                                   |
| ---------------------------- | ---------------------------------------------------------------- |
| `app-routes.ts`              | Shell contract: home, the coming-soon routes, 404, 403, 5xx      |
| `coming-soon-routes.ts`      | The eight coming-soon routes that `app-routes.ts` spreads in     |
| `protected-banner-loader.ts` | The lazy `shell.banner` slot over the `protected-layout` chunk   |
| `protected-layout-loader.ts` | Lazy guard, layout and shell slots over one retried chunk        |
| `protected-layout.ts`        | The `protected-layout` chunk: guard, layout, `ShellSlotFactory`  |
| `registry.ts`                | Collects every module contract into one list                     |
| `route-composer.tsx`         | Validates, partitions by guard, assembles the tree, `onError`    |
| `route-mapper.tsx`           | Maps one contract route → a lazy route with an `errorElement`    |
| `route-paths.ts`             | Shell URL constants; the user module's live in its `lib/`        |
| `route-validator.ts`         | Rejects an invalid contract when the router is built (see below) |
| `routes.tsx`                 | Wiring only: `createBrowserRouter(...)` + `onRouteError`         |
| `shell-slot-factory.ts`      | Wraps a slot or banner loader in a lazy, retrying component      |
| `types/protected-layout.ts`  | Types of the `protected-layout` chunk and its three shell loads  |

The contract types are not in this folder. They live in the platform package, in
`src/platform/types/routing/`, and every route file reaches them through
`@vilnacrm/platform-module/routes` (`src/platform/lib/routing/index.ts`): `app-route.ts`
(`AppRouteObject`: path/index, lazy `load`, `guard`, `meta`), `route-module.ts` (`RouteModule`,
`id` + `routes` + optional `shell`, and `RouteModuleRegistry`) and `shell-slot.ts`
(`RouteModuleShell` with three slot loaders, `userMenu`, `notifications` and `banner`, the slot
props and `onAvatar`).

`route-validator.ts` throws when two modules share an `id`, when more than one module declares
`shell.userMenu`, more than one declares `shell.notifications` or more than one declares
`shell.banner`, when a nested route declares a `guard` (guards are top-level only), and when a route
has neither a `path` nor `index: true`.

The composer, mapper, and validator are container-free **module singletons**
(`export default new X()`), so no tsyringe is pulled into the auth page's paint
path (mobile Lighthouse budget).

The mapper does not hand `route.load` to `React.lazy` bare (issue #147):
every page loader is wrapped in a `ChunkRetryLoader`, which re-imports once when the
chunk fails to load, and a **public** route's loader is further wrapped in a
`ReloadingChunkLoader`, which reloads the document once per session (a
`sessionStorage` flag keyed by the route path) when the retry also fails. A
protected route never auto-reloads — the auth token is memory-only — so its second
failure reaches the route `errorElement` and its **Reload the page** button.

## Registered routes

| Key                    | Path                       | Contract                   | Guard     |
| ---------------------- | -------------------------- | -------------------------- | --------- |
| `home`                 | `/` (index)                | `app-routes.ts`            | protected |
| `signUp`               | `/sign-up`                 | `@auth/routes` (user.auth) | public    |
| `signIn`               | `/sign-in`                 | `@auth/routes` (user.auth) | public    |
| `passwordRecovery`     | `/password-recovery`       | `@auth/routes` (user.auth) | public    |
| `passwordReset`        | `/password-reset`          | `@auth/routes` (user.auth) | public    |
| `twoFactorChallenge`   | `/sign-in/two-factor`      | `@auth/routes` (user.auth) | public    |
| `socialCallback`       | `/auth/callback/:provider` | `@auth/routes` (user.auth) | public    |
| `socialLinkReturn`     | `/auth/social-link`        | `@auth/routes` (user.auth) | public    |
| `confirmEmail`         | `/confirm-email`           | `@auth/routes` (user.auth) | public    |
| `emailChangeConfirm`   | `/email-change/confirm`    | `@auth/routes` (user.auth) | public    |
| `emailChangeCancel`    | `/email-change/cancel`     | `@auth/routes` (user.auth) | public    |
| `settings`             | `/settings`                | settings routes            | protected |
| `forbidden`            | `/forbidden`               | `app-routes.ts`            | public    |
| `serverError`          | `/server-error`            | `app-routes.ts`            | public    |
| `boards`               | `/boards`                  | `app-routes.ts`            | protected |
| `products`             | `/products`                | `app-routes.ts`            | protected |
| `orders`               | `/orders`                  | `app-routes.ts`            | protected |
| `contacts`             | `/contacts`                | `app-routes.ts`            | protected |
| `analytics`            | `/analytics`               | `app-routes.ts`            | protected |
| `settingsIntegrations` | `/settings/integrations`   | `app-routes.ts`            | protected |
| `settingsWebhooks`     | `/settings/webhooks`       | `app-routes.ts`            | protected |
| `settingsBilling`      | `/settings/billing`        | `app-routes.ts`            | protected |
| `notFound`             | `*`                        | `app-routes.ts`            | public    |

`/settings` (issue #330) and the three `/settings/…` coming-soon routes are registered in every
environment, with no feature flag. `/settings` is declared by
`src/modules/user/features/settings/routes/index.ts` and renders the lazy `settings` chunk; the
three coming-soon routes are shell-owned in `coming-soon-routes.ts` (#419).

## Coming-soon routes (issue #362)

The eight planned sections (`boards`, `products`, `orders`, `contacts`, `analytics`,
`settingsIntegrations`, `settingsWebhooks`, `settingsBilling`) are protected routes whose loaders
all `import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon')`, so Rspack emits
one shared chunk. `ComingSoonPage` finds its section from the pathname in the typed
`comingSoonSections` list, so no contract passes the section down. The five product routes are
shell-owned until their modules exist; each then moves to that module's
contract with the same path and the same key. All eight live in `coming-soon-routes.ts`, which
`app-routes.ts` spreads into the `app.shell` contract. The three settings routes are shell-owned too
(#419), so the user module, which becomes a federated remote, imports no `@/components/coming-soon`
and those pages never wait on the remote.

`/password-recovery` and `/password-reset` (issue #315) render the `ResetPassword` and
`CreateNewPassword` pages; signed-in users are not redirected away from either.

## Shell slots (issue #362)

A module may put one piece of its UI into the app shell without the shell importing the module.
`RouteModule.shell` is an optional `RouteModuleShell` with three slot keys (`ShellSlotKey`):
`userMenu`, `notifications` and `banner`. The first two are each a loader of a component that
takes the shell `layout` (`ShellSlotLayout`: `mobile`, `tablet` or `desktop`), `signOut`, an
`onChunkFailure` callback and an `onAvatar` callback (`ShellSlotProps`). The settings contract
declares `userMenu` (`webpackChunkName: "user-menu"`) and the notifications contract
(`notifications.notifications`) declares `notifications`
(`webpackChunkName: "notifications-shell"`), which enables the bell on every
protected page; without a declaring contract the header keeps its disabled bell. `RouteComposer`
finds, per key, the one module that declares it and passes the three loaders to
`protectedLayoutLoader.create`, which hands `AppLayout` one slot per declared key; the `userMenu`
and `notifications` slots are each built by `ShellSlotFactory.create(load, source)` in the
`protected-layout` chunk: a lazy component wrapped like a page chunk (one re-import, the MUI theme
shell loaded in parallel), reporting through `routeMapper.slotFailureReporter()`. `RouteValidator`
rejects a registry in which two modules declare the same key
(`Only one route module may declare shell.<key> (<ids>)`).

The `banner` key (Story 2.17 of #419) is a loader of a component that takes no props
(`ShellBannerLoad`). The auth contract declares it (`webpackChunkName: "recovery-codes-banner"`)
for the recovery-codes notice. `protectedLayoutLoader.create` hands `AppLayout` a banner built by
`ShellSlotFactory.banner(load)` through `protectedBannerLoader`, wrapped like the other slots, and
`AppLayoutFrame` renders it first inside `<main>`, above the page. Without a declaring contract
nothing renders there, so the layout does not move. A twice-failed banner chunk renders nothing and
is captured with `'app-shell:banner'`; the header, the navigation and the page are untouched.

- **The avatar copy (`onAvatar`):** the host (`UIAppShell`) renders the slot with
  `ShellSlotHostProps` — the shell `layout`, `signOut` and `onAvatar`, its own state setter — and
  the factory passes all three through. The loaded slot calls `onAvatar` with an aria-hidden,
  non-focusable copy of the avatar it is showing, and with `null` when it unmounts; the shell hands
  that node to the mobile drawer, whose opaque header covers the header avatar. It is the slot's
  output, not a second slot: a second component reading the user would issue a second `currentUser`
  query (the read is `no-cache` and re-runs on every navigation) and flash the glyph before the
  monogram on every drawer open, and copying the user into a client store is what the state rules
  forbid. So the copy costs no request, no chunk and no new contract key. Before the slot loads,
  after its chunk fails twice, or without a declaring module, `onAvatar` is never called and the
  drawer keeps its 40 px `#E1E7EA` placeholder with the no-data glyph, the same size, so nothing
  shifts and nothing is announced.

- **Second failure of the slot chunk:** the slot frame stays empty and keeps its size, and the
  failure is captured with the slot's own `ShellSlotSource`: `'app-shell:user-menu'` for the user
  menu, `'app-shell:notifications'` for the notifications slot. The page and the rest of the shell
  are untouched and nothing reloads. Each mount of the slot creates its own lazy component and
  holds its own `Suspense` boundary (an aria-hidden placeholder while the chunk loads), so a host
  that mounts again after a twice-failed load imports the chunk again instead of keeping the empty
  slot for the rest of the document.
- **The current-user chunk** carries only the identity source: the slot keeps one menu mounted
  and the chunk reports the identity it reads, so the chip keeps focus and an open menu when it
  arrives (see `src/modules/user/features/settings/README.md`). Its failure is reported through
  the `onChunkFailure` callback from `routeMapper.slotFailureReporter()`
  (`source: 'app-shell:current-user'`); the shell
  chunk's reporter, `routeMapper.chunkFailureReporter('app-shell:load')`, is passed by
  `RouteComposer` to `AppLayout` as `onShellFailure`, and `AppLayout` only forwards it.
- **Why the mapper captures:** capturing is a value import of the observability boundary
  (`@vilnacrm/platform-module/observability`, under `src/platform/lib/observability/`), one of the
  platform service areas `PLATFORM_SERVICES` lists in `.dependency-cruiser.js`: `https-client`,
  `resilience`, `error-handling`, `error-reporting`, `security-events`, `locale-formatter` and
  `observability` under `src/platform/lib/` or `src/platform/types/`, plus `error-parsing` under
  `src/platform/utils/` or `src/platform/types/`. A `.tsx` component under `src/components/` must
  not value-import one (`components-no-direct-injectable-import`). A settings component is held
  by that rule too and by `no-feature-ui-to-services`, which covers only the `components/`,
  `hooks/` and `routes/` folders of a module feature. `src/routes/route-mapper.tsx` is a named
  carve-out of `components-no-direct-injectable-import` (with the entrypoint `src/index.tsx` and
  the auth render path), so among the shell and settings components the route layer is the only
  place that reaches the observability boundary.
- **No ADR:** the composer change is recorded here and in the shell README rather than in
  `docs/adr/` (OQ-10), and the pull request carries the `adr:not-required` label (or a `[no-adr]`
  body line). Issue 362 supersedes enterprise-app-shell's prop-less `AppLayout` contract with an
  optional `userMenu` slot, an `onShellFailure` callback and the props type file
  `src/components/types/layouts/app-layout.ts`. Issue 391 adds the optional `notifications` slot.

## The contract

```ts
// src/platform/types/routing/app-route.ts — a discriminated union: exactly one of index | path
interface RouteCommon {
  readonly load: () => Promise<{ default: ComponentType }>; // per-route code split
  readonly guard?: 'protected' | 'public'; // top-level only; resolved by the composer
  readonly meta?: { titleKey?: string; permission?: string };
}
interface IndexRoute extends RouteCommon {
  readonly index: true; // a leaf — no path, no children
}
interface PathRoute extends RouteCommon {
  readonly path: string;
  readonly children?: readonly AppRouteObject[];
}
export type AppRouteObject = IndexRoute | PathRoute;
```

`guard: 'protected'` routes are nested under the `ProtectedRoute` guard and
`AppLayout`; everything else renders directly under `RootLayout`. The guard is
declarative data in the contract — it is never hand-wired in the shell. `guard`
applies to a module's **top-level** routes only; nested children inherit their
parent's protection context, so declaring a guard on a child is rejected by the
`RouteValidator` (it would otherwise render outside `ProtectedRoute`).

Neither `ProtectedRoute` nor `AppLayout` is in the eager entrypoint, so a public page downloads
neither. `protectedLayoutLoader` (`src/routes/protected-layout-loader.ts`) gives the composer two
`React.lazy` components, one per element, plus one per declared shell slot (the banner through
`protectedBannerLoader`), that all share one `ChunkRetryLoader` around a single
`import(/* webpackChunkName: "protected-layout" */ './protected-layout')`; that module re-exports
the guard, the layout and `ShellSlotFactory`, so a protected page waits for one request, not a
guard-then-layout waterfall. While it loads, `RootLayout`'s deferred `RouteFallback` shows, and a
signed-out visit redirects to `/sign-in` once the guard has arrived. Like a protected page chunk,
the chunk is retried once and never reloads the document: a second failure reaches the guard
route's `errorElement` and is reported through `onRouteError`. `performance-serving.test.ts`
fails when the eager graph reaches either component or a file only they import.

`AppLayout` is the shell chrome of every protected page (issues #106, #362). It hands
`appShellLoader` to `AppLayoutFrame`, a CSS grid frame that renders, in order, the lazy
`UIAppShell` (header, sidebar from 768 px or mobile drawer below it, per the owner decision of
2026-11-05, built by `useAppShell` from
that loader behind a `<Suspense>` whose fallback is `AppShellPlaceholders`, two `aria-hidden`
size-holding placeholders, a header slot and a navigation column), the page's `<main>` and, after it
as a sibling, the shared `UIFooter`, so the footer keeps its `contentinfo` role and never sits
inside `<main>`. A shell chunk that still fails after its retry resolves to the same placeholders
and is reported through the `onShellFailure` callback the composer passes beside the optional
`userMenu`, `notifications` and `banner` slots (see "Shell slots"). The frame reserves the 64 px
sticky header as `scroll-margin-top` on the sidebar, `<main>` and footer slots. With the shell's
browser-specific focus clearance (`useStickyFocusClearance`), that keeps a control that receives
keyboard focus from sitting under the header (WCAG 2.4.11); the shell README lists the Firefox
cases where a partly visible control stays under it until that follow-up runs.
The header stays out of it: as `scroll-padding-top` on the document, the clearance made
Chromium scroll the page whenever focus reached a header control. The footer is loaded lazily behind
its
own `<Suspense>`,
so the footer and its theme stay out of the `protected-layout` chunk the page waits for. Its
fallback is an empty, `aria-hidden` box that only holds the footer's
height: the page is already usable, so the chrome shows no loader and announces nothing while its
chunk loads. The chunk comes through a `ChunkRetryLoader`
(`src/components/layouts/footer-loader.ts`, issue #147), and a load that still fails resolves to an
empty component: a missing footer never reaches the `AppLayout` `errorElement` and never replaces
the page. `AppLayoutFrame`, which `AppLayout` renders, also forwards `ProtectedRoute`'s outlet
context (`ProtectedOutletContext`,
`{ signOut, session }` as a `ProtectedSessionContext`,
from
`src/platform/types/routing/protected-outlet-context.ts`) to the page with
`<Outlet context={outletContext} />` — a bare `<Outlet />` resets the context to `undefined` in
react-router 7 — and hands the same `signOut` to the lazy app shell, together with both shell
slots (`<AppShell signOut={…} userMenu={userMenu} notifications={notifications} />`), whose
sidebar, drawer and user menu are the sign-out controls (issue #362). The home page at `/` no
longer reads the context.

The two-factor status is not in the context (Story 2.16 of #419): the user module keeps it in its
own `twoFactorStatusStore` (`src/modules/user/lib/two-factor/`). The low-recovery-codes notice is
not in it either: the auth contract's `shell.banner` slot renders it (Story 2.17 of #419).

`ProtectedRoute` (`src/components/layouts/protected-route.tsx`, Story 2.20 of #419) is a shell
component that reads only the platform session: `useSessionToken`, `useSessionRefresh`, `useSignOut`
and `useSessionRedirectState` (`@vilnacrm/platform-module/session/use-session-redirect-state`). A
signed-out visit redirects to `PLATFORM_ROUTE_PATHS.signIn` with `state.from`; the
`protected-layout` chunk re-exports it.

## The sign-in challenge route (issue #331)

`USER_ROUTE_PATHS.twoFactorChallenge` (`/sign-in/two-factor`, key `twoFactorChallenge`) is a public
route owned by the auth feature's route contract (`@auth/routes`), rendered under `RootLayout` and
never guarded. It is reached only with a pending session from a sign-in that asked for a code: a
typed URL or a reload has none, so the route replaces itself with `/sign-in` and sends nothing. The
page lazy-loads its form section behind the `two-factor-form-section` chunk and completes back to
the destination `ProtectedRoute` preserved in `state.from`.

## Errors and fallbacks (issue #116)

Every route object the composer emits — the root route, the two layout routes of
the protected branch (`ProtectedRoute`, `AppLayout`), and every mapped page —
carries `errorElement: <RouteError landmark=… />`, so a page that throws is
caught by its own route and the surrounding layout survives. The `landmark`
follows the tree: pages under `AppLayout` render the fallback as an
`aria-labelledby` `<section>` (`'region'`), because `AppLayout` already owns
the page's `<main>` and two would nest; open routes and the layouts render
`<main>`. `RouteError` is presentational and dispatches on status first
(issue #309): `errorPageStatusDetector` reads a status from a router
error response, a render-thrown `Response` or a `data()` value, and maps 403,
404 and 500 to 599 to the designed `ErrorPage` (`@/components/error-page`),
which `RouteErrorPage` lazy-loads through `errorPageLoader` with the same
`landmark`. A 5xx route response therefore shows the 5xx page, whose only
action is the homepage link, and offers no in-place retry. Every other error
renders `RouteErrorFallback`, the previous body unchanged: it classifies
`useRouteError()` with `recoveryStrategyDetector`, its **Try again**
re-navigates to the current location so the route really re-renders, and the
fallback always offers a homepage link. When the error-page chunk still fails
after its retry, status errors render that fallback for the rest of the
session. The `*`, `/forbidden` and `/server-error` routes in `app-routes.ts`
deliberately share the `webpackChunkName: "error-page"` of `errorPageLoader`:
`PostLoadPrefetcher`, attached from `src/index.tsx`, loads that one chunk 2 s
after the first interaction on a loaded page, so every error page a navigation
then reaches renders with no network.
Do not give those routes their own chunk names; `performance-serving.test.ts`
pins the shared name. Reporting lives at the router seam:
`routeComposer.routeErrorHandler()` builds the callback that `routes.tsx`
exports as `onRouteError` and `src/app.tsx` passes to
`<RouterProvider onError>`; it reports through the container-free
`boundaryErrorReporter` with `surface: 'route'`, so the shell never touches the
DI container. Suspense fallbacks are `<RouteFallback />`, never `null` — see
"Route-level splitting" and pattern 14 in `CLAUDE.md`.

## Adding a page

1. **Existing module** — add a route object to that module's
   `features/<f>/routes/index.ts` contract:

   ```ts
   // src/modules/user/features/<f>/routes/index.ts
   const featureRoutes: RouteModule = {
     id: 'user.<f>',
     routes: [
       {
         path: ROUTE_PATHS.customers,
         guard: 'protected',
         load: () => import('./customers'), // own dynamic chunk
         meta: { titleKey: 'customers.title' },
       },
     ],
   };
   ```

2. **New module** — create its `routes/index.ts` contract, then append it (one
   line) to `src/routes/registry.ts`.

3. Add any new URL constant to the owner's table: the shell's `route-paths.ts`, or
   `src/modules/user/lib/route-paths.ts` (`USER_ROUTE_PATHS`) for a user module page.

4. Add the route's browser-coverage rows to `tests/e2e/route-coverage.tsv`
   naming the spec(s) that exercise it. `make check-e2e-route-coverage` (first
   step of the `e2e testing` job) fails on a route key that has neither a
   covering spec nor an allowlist entry with a stated reason (issue #169).

Never edit `routes.tsx`, `route-composer.tsx`, or `route-mapper.tsx` to add a
page.

## Enforcement

- **dependency-cruiser** `no-routes-import-feature-internals` — the shell may
  reach a feature only through its `routes/index` contract barrel; no feature
  component is exempt, because the `ProtectedRoute` guard is a shell component
  (`src/components/layouts/protected-route.tsx`, Story 2.20 of #419).
  Deep-importing a page (`@auth/routes/sign-up`) fails the gate. Verified by
  `tests/unit/tooling/route-registry-boundary.test.ts`.
- **ESLint** (`no-restricted-syntax`, `make lint-eslint`, issue #116) — a named
  `create{Browser,Hash,Memory}Router` import or an `import * as` from
  `react-router` anywhere in `src/` except `routes.tsx`, the single sanctioned
  construction site; inside `src/routes/**/*.tsx`, a route object literal with
  an `element` and no own `errorElement` (`:has(> …)`, so a child's does not
  satisfy its parent); and, everywhere, a `fallback={null|undefined|false|""}`
  or a `<Suspense>` with no `fallback`. Must-fail fixtures per selector live in
  `scripts/ci/eslint-gate-fixtures.mjs`. Honest limit: the shape selector sees
  object literals only, so the composer and mapper must keep building routes as
  literals.
- **Unit tests** — `tests/unit/routes/*` cover the composer (invariants A/B/D:
  single `RootLayout`, `protected`→`AppLayout`, public not; every route object
  in the composed tree carries a `RouteError` `errorElement` with the landmark
  its branch requires; `routeErrorHandler()` reports with `surface: 'route'`),
  the validator (duplicate id, duplicate shell slot key, nested guard, unlocatable
  route), and the registry; per-route code splitting is asserted in
  `tests/unit/tooling/performance-serving.test.ts`.
- **Route coverage inventory** — `scripts/ci/check-e2e-route-coverage.ts` reads
  the route **keys** from `route-paths.ts` and the user module's `lib/route-paths.ts`,
  fails on a key both declare, and reconciles them against
  `tests/e2e/route-coverage.tsv` in both directions (missing row, stale row,
  missing spec file, spec outside its suite root, allowlisted-and-covered, and
  an `allowlisted` row for a key some contract already binds to a `path:`).
  Fixtures in `tests/bats/ci_scripts.bats` pin every failure mode.

Never satisfy a gate with a suppression — route through the contract instead.
