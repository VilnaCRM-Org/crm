---
status: complete
workflowType: research
project_name: crm
date: 2026-12-07
revised: 2026-12-08
feature: user-module-microfrontend
issue: 419
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/419
inputDocuments:
  - docs/adr/007-user-module-federated-remote.md
---

# Research: the user module as a Module Federation remote

Evidence gathered read-only on `main` at `cb7b54f2a` (worktree `user-microfrontend-adr`). Counts
come from `grep`/`find` and a small import-closure script; nothing was built or tested.

## Re-plan addendum, 2026-12-08

This research stays as the evidence of 2026-12-07. Apart from this addendum, it has two kinds of
edit: two corrected counts, the user route keys in §5 (14 of 23, not 12) and the notifications
unit tests in §6 (34, not 39), and an inline mark on each body
passage a decision supersedes, in the form "(superseded by RP-n; see the re-plan addendum)". The
evidence text around each mark is unchanged. One mark, in §7.2, records the architecture review's
correction of the e2e console gate rather than an RP decision. The owner reviewed the plan on
2026-12-08 (run summary, "Owner review, 2026-12-08 (re-plan)"). Where a passage below conflicts
with a decision, the decision wins.

- **AWS hosting → RP-11, RP-16.** There is no Module Federation work on the AWS stack (O4).
  - §7.6 plans nothing any more: no CloudFront, bucket, `routing.js`, `deploy_content.py` or
    buildspec change. crm's static-web-server pods on Kubernetes serve the remote (RP-11).
  - §7.6 stays as evidence that the frozen AWS pipeline needs no change before the E18 DNS switch
    (RP-16). RP-31 renames it the S18.6 origin switch and drops the waiver.
  - Also superseded: the §7 opening assumption, an AWS crm-infrastructure hand-off (RP-18, as
    amended: #62 is rewritten in place for Kubernetes as a sub-issue of #417); the CloudFront
    rows of the §7.5 CSP table (RP-17); and B1 and B4 (RP-11).
  - The §7.5 `serve -s` paragraph and B12 → RP-14. PR #420 merges after #417 S18.6 (RP-16), so
    at merge the 404 floors live in the static-web-server TOML. Under `serve`, the floor also
    covers `/static/**`, which `serve -s` rewrites to 200 HTML today (`Dockerfile:174`).
  - The committed remote pin in the §7.5 local stacks → RP-12. The committed `public/index.html`
    block carries no `remotes` entry, and Jest supplies fixture pins. Inside PR #420, compose and
    e2e take the pin from the remote build on disk; after #417, from the chart values (RP-32
    narrows this to after D13; until then the image's own build-recorded version).
- **Notifications → RP-1, RP-2.** Notifications leave `src/modules/user` for their own crm module,
  `src/modules/notifications`, and stay in crm (O1, O2). This supersedes:
  - §3 and its closing assumption: the route id is `notifications.notifications`, and the module
    files are written by hand because `make new-module` refuses an existing destination
    (`plopfile.ts:394`) (RP-1);
  - the §3 rule rename: RP-3 deletes `notifications-feature-self-contained` instead;
  - "shell" as their home in §3 and the §6 builder row: they are a crm module (D8 as amended by
    RP-1 and RP-2);
  - the §7.7 keep-list, which must exclude both `src/modules/notifications/**` and the pre-move
    `src/modules/user/features/notifications/**`, with their tests (RP-5). The platform-module
    extraction carries no notifications path either, but keeps the listed pre-move history of
    platform files, such as `src/modules/user/lib/api-errors/**` (RP-5).
  - The counts in the executive summary and §6 include notifications. Without the 48-file
    feature the module is 662 files, 25,304 TypeScript lines and 362 unit test files (`find`,
    2026-12-08).
- **Platform package → RP-6, RP-7.** The platform moves to its own repository,
  `VilnaCRM-Org/platform-module`, before the user module is federated (O3). This supersedes:
  - §7.8: the platform package follows the ui-toolkit pipeline, but in `platform-module`, never in
    this repository (D4 as amended, RP-6). Its pin verifier adds a cosign identity check and a
    list of check runs that must be green on the tagged commit (RP-7);
  - §7.8's "either works" on the build tool: platform-module builds with tsc per-file ESM output and
    api-extractor. esbuild is not used, because it cannot emit the `design:paramtypes` metadata
    tsyringe needs (RP-7; ADR-008, Context);
  - the Bun workspace package of §7.2 and the workspace half of B10: crm installs the platform as
    a release tarball by URL (RP-7), and each host share key imports a path inside the installed
    package (RP-8);
  - §7.7 now covers `platform-module` too (D11, RP-6).

## Executive summary

- Seed counts hold: 710 files, 26,966 TS lines, 396 of 912 unit files. Split: auth 311 files
  (11,281 lines), settings 298 (12,855), notifications 48 (1,662), module-shared folders 53.
- The module imports **73** distinct shell paths, not 71: the 71 static ones plus two dynamic
  imports the seed grep misses — `@/components/coming-soon` (three settings sub-routes) and
  `@/config/dependency-injection-config` (the shell DI aggregator, loaded by the auth store).
- Shell → module is **4** source files (DI aggregator, route registry, `protected-layout.ts`,
  `error-parser.ts`), not 5 as ADR-007 and the issue state; plus 7 `.storybook/` support files.
- Two import cycles block packaging the platform layer as-is: `useService` statically imports the
  shell aggregator, which imports the user registrars; `utils/error/error-parser.ts` imports
  `ApiError` from the module barrel. Both need inversion, not just a move.
- The user-menu slot already travels inside the route contract (`RouteModule.shell.userMenu`), so a
  separate `./user-menu` expose is redundant: `./routes` + `./di` carry everything the shell needs.
- `ProtectedRoute` is not a pure session guard: it also carries `twoFactorStatus`, the recovery-codes
  banner and the sign-out transport. Only token gating, redirect state and the refresh timer are
  shell concerns; the GraphQL refresh and sign-out transports are user-service concerns.
- Notifications are already self-contained (zero imports from auth or the module's shared folders,
  pinned by the depcruise rule `notifications-feature-self-contained`); extraction is a path move.
- 113 of the 143 keys in the eager merged catalog `src/i18n/localization.json` are the user auth
  catalog; another 237 user keys are already lazy. The remote must own and register them.
- react-router 7.18.5 is installed and types `patchRoutesOnNavigation`; the router is built at
  module evaluation in `src/routes/routes.tsx`, reached synchronously from `src/index.tsx`.
- `tests/unit/tooling/auth-runtime-deps.test.ts` pins Module Federation **off** in
  `rsbuild.config.ts`; ~20 tooling tests and 5 config/fixture files name the user module.
- Many `ui-*` seams are local on purpose (upstream toolkit blockers tk#191–#199); "all `ui-*` go to
  the toolkit" is not achievable now. 11 of them have no shell consumer and can move with the remote.
- The main checkout's `node_modules` is stale (it lacks `@vilnacrm/ui-toolkit` and carries MF
  0.22.0). The install that matches this branch's `bun.lock` byte for byte is
  `crm-worktrees/.nm416`: MF 2.9.4, `@rsbuild/core` 2.3.5, `@vilnacrm/ui-toolkit` 0.8.0,
  react-router 7.18.5. The worktree now links to it. The toolkit export list below was read from
  `config/ui-toolkit-checksums.json`, the manifest of the same v0.8.0 artifact.

> Assumption: the toolkit export inventory is taken from the v0.8.0 checksum manifest and
> `docs/ui-toolkit.md`; the installed v0.8.0 package in `crm-worktrees/.nm416` is the same
> artifact the checksums pin.

## 1. Shell-path classification

Files = number of module files importing the path (static `from` plus dynamic `import()`); N =
how many of those are in `features/notifications`. Buckets: `toolkit`, `platform`, `remote`,
`shell-only`. "Shell users" = non-story shell files outside the path's own folder.

| Path                                      | Files (N) | What it is                               | Shell users | Bucket     | Toolkit / note                                                      |
| ----------------------------------------- | --------- | ---------------------------------------- | ----------- | ---------- | ------------------------------------------------------------------- |
| `@/components/ui-typography`              | 19        | text primitive seam                      | 8           | toolkit    | already toolkit `ui-typography` (adopted)                           |
| `@/components/ui-button`                  | 18        | button seam                              | 4           | toolkit    | toolkit `ui-button`; kept local R2 R3 R13 R14 (tk#191)              |
| `@/components/ui-breakpoints`             | 12        | breakpoint theme                         | 15          | toolkit    | already toolkit `ui-breakpoints` (adopted)                          |
| `@/components/ui-live-status`             | 6         | polite live region                       | 4           | toolkit    | none; local R8 (eager)                                              |
| `@/components/ui-link`                    | 1         | link seam                                | 1           | toolkit    | toolkit `ui-link`; local R17 (tk#194)                               |
| `@/components/ui-form-input-field`        | 1         | text field seam                          | 1           | toolkit    | toolkit `ui-text-field-form`; local R18 (tk#195/#196)               |
| `@/components/ui-form-field`              | 7         | form field wrapper                       | 1           | toolkit    | no direct equivalent                                                |
| `@/components/types`                      | 22 (6)    | prop types of components                 | many        | toolkit    | follows each owning component                                       |
| `@/styles/colors`                         | 29        | palette tokens                           | many        | toolkit    | toolkit `ui-color-theme`; local R9                                  |
| `@/styles/focus-ring`                     | 5         | focus-ring tokens                        | many        | toolkit    | none                                                                |
| `@/lib/live-region`                       | 2         | alternating-mark helper                  | 1           | toolkit    | travels with `ui-live-status`                                       |
| `@/routes/types`                          | 46 (8)    | route contract + outlet/session types    | many        | platform   | `protected-layout.ts` imports `components/types/layouts`            |
| `@/routes/route-paths`                    | 20        | `ROUTE_PATHS` (shell + user paths mixed) | many        | platform   | split: shell paths vs remote-owned paths                            |
| `@/services/observability`                | 16        | Sentry/web-vitals/correlation boundary   | many        | platform   | carries `social-callback-text-scrubber` (user-specific)             |
| `@/lib/reliability`                       | 15 (3)    | chunk loaders, recovery model            | many        | platform   | —                                                                   |
| `@/lib/notifications`                     | 14 (7)    | notification outlet store (zustand)      | 14          | platform   | singleton store; 7 settings files raise notices                     |
| `@/utils/use-focus-on-mount`              | 13        | focus hook                               | 4           | platform   | —                                                                   |
| `@/services/types`                        | 10        | service contract types                   | many        | platform   | —                                                                   |
| `@/hooks/use-abortable-submit`            | 8         | submit abort hook                        | 0           | platform   | module-only today, generic                                          |
| `@/hooks/types`                           | 8 (2)     | hook types incl. `NotificationsPort`     | many        | platform   | —                                                                   |
| `@/config/env`                            | 7         | `rawEnv`, sandbox demo, preloaded seed   | many        | platform   | seed must stay shell-built (see 2)                                  |
| `@/providers/di`                          | 7         | `useService` bridge                      | many        | platform   | **imports shell aggregator → cycle**                                |
| `@/lib/locale-catalog`                    | 7 (1)     | `lazyCatalogLoader`                      | 4           | platform   | —                                                                   |
| `@/i18n`                                  | 7 (1)     | the i18next instance                     | many        | platform   | replace by shared `i18next` default instance                        |
| `@/hooks/use-notifications`               | 7 (3)     | `NotificationsPort` hook                 | 1           | platform   | —                                                                   |
| `@/services/https-client`                 | 6         | `FetchHttpsClient`, deadline             | DI only     | platform   | —                                                                   |
| `@/utils/error`                           | 4         | `ErrorParser`                            | DI only     | platform   | **imports `ApiError` from module → cycle**                          |
| `@/services/error`                        | 4         | `ErrorHandler`, error codes              | DI only     | platform   | —                                                                   |
| `@/config/types`                          | 4 (1)     | `ModuleRegistrar`                        | many        | platform   | —                                                                   |
| `@/hooks/use-submit-retry`                | 3         | retry hook                               | 0           | platform   | module-only, generic                                                |
| `@/components/route-fallback`             | 4         | Suspense fallback                        | 4           | platform   | local R8; reliability UI                                            |
| `@/components/error-boundary`             | 2         | `UIErrorBoundary` + styles               | 3           | platform   | toolkit `ui-error-boundary`; local R7                               |
| `@/hooks/use-page-title`                  | 2         | document title hook                      | 3           | platform   | —                                                                   |
| `@/config/zod`                            | 2         | zod re-export                            | 4           | platform   | —                                                                   |
| `@/config/runtime`                        | 2 (1)     | `appConfigSource`                        | many        | platform   | remote reads graphql + events URLs                                  |
| `@/providers/mui-theme`                   | 1         | `ThemedChunkLoader`, theme loader        | 2           | platform   | pulls `styles/theme.ts`                                             |
| `@/services/security-events`              | 1         | security-event core                      | DI          | platform   | —                                                                   |
| `@/services/error-reporting`              | 1         | boundary reporter                        | 2           | platform   | —                                                                   |
| `@/hooks/use-once-callback`               | 1         | hook                                     | 0           | platform   | —                                                                   |
| `@/hooks/use-connectivity`                | 1         | offline state hook                       | 2           | platform   | connectivity store singleton                                        |
| `@/hooks/use-arrival-focus`               | 1         | arrival focus hook                       | 2           | platform   | —                                                                   |
| `@/hooks/use-arrival-notice`              | 1         | arrival notice hook                      | 0           | platform   | —                                                                   |
| `@/hooks/use-shown-notifications`         | 2 (2)     | outlet view hook                         | 0           | platform*  | *notifications module after extraction                              |
| `@/hooks/use-notification-views`          | 1 (1)     | outlet view hook                         | 0           | platform*  | *idem                                                               |
| `@/hooks/use-retiring-notification-views` | 1 (1)     | outlet view hook                         | 0           | platform*  | *idem                                                               |
| `@/hooks/use-notification-focus`          | 1 (1)     | outlet focus hook                        | 0           | platform*  | *idem                                                               |
| `@/components/ui-notification-outlet`     | 3 (2)     | toast outlet                             | 0           | platform*  | *idem                                                               |
| `@/components/ui-bell-notice`             | 2 (2)     | bell notice                              | 1           | platform*  | *idem                                                               |
| `@/components/ui-notification-history`    | 2 (2)     | history frame                            | 0           | platform*  | *idem                                                               |
| `@/api/generated`                         | 29        | codegen GraphQL + OpenAPI types          | 0           | remote     | only the module uses it                                             |
| `@/utils/user-service-api-url`            | 5         | user-service REST URL                    | 0           | remote     | also msw server in tests                                            |
| `@/utils/get-graphql-url`                 | 1         | user-service GraphQL URL                 | 0           | remote     | —                                                                   |
| `@/assets/icons`                          | 6         | social/edit/chevron SVGs                 | shell icons | remote     | `shell/chevron-left.svg` is shared; copy it                         |
| `@/assets/notification`                   | 2         | registration illustrations               | 0           | remote     | —                                                                   |
| `@/components/ui-password-policy-rules`   | 2         | password rules (+ lazy catalog)          | 0           | remote     | user domain                                                         |
| `@/components/ui-password-field`          | 4         | password field                           | 0           | remote     | no toolkit equivalent                                               |
| `@/components/ui-server-field-error`      | 5         | server field error                       | 0           | remote     | no toolkit equivalent                                               |
| `@/components/ui-form`                    | 13        | form chrome                              | 0           | remote     | toolkit `ui-form` blocked R15 (tk#192)                              |
| `@/components/ui-checkbox`                | 2         | seam                                     | 0           | remote     | seam over toolkit `ui-checkbox`                                     |
| `@/components/ui-pin-input`               | 2         | seam                                     | 0           | remote     | seam over toolkit `ui-pin-input`                                    |
| `@/components/skeletons`                  | 4         | seams                                    | 0           | remote     | seams over toolkit `ui-skeleton-*`                                  |
| `@/components/ui-back-to-main`            | 1         | seam                                     | 0           | remote     | seam over toolkit `ui-back-to-main`                                 |
| `@/components/ui-text-link`               | 1         | seam                                     | 0           | remote     | toolkit `ui-link` `appearance="text"`                               |
| `@/components/ui-status-badge`            | 1         | trial seam (stories only)                | 0           | remote     | toolkit `ui-status-badge`                                           |
| `@/components/ui-outlined-small-button`   | 1         | trial seam (stories only)                | 0           | remote     | toolkit `ui-button`                                                 |
| `@/components/ui-link-button`             | 2         | text button                              | 1           | toolkit    | —                                                                   |
| `@/components/ui-app-header`              | 3 (3)     | `header-icon-button`, `bell-slot-frame`  | —           | shell-only | notifications only; resolved by extraction                          |
| `@/components/ui-app-shell`               | 1         | `useShellLayout` in user menu            | —           | shell-only | use the `layout` prop `ShellSlotHostProps` already passes           |
| `@/components/ui-shell-content`           | 3         | content-width wrapper                    | 1           | shell-only | `AppLayout` should own it, or toolkit layout primitive              |
| `@/components/ui-footer`                  | 1         | footer on public auth pages              | 2           | shell-only | public pages have no shell layout; toolkit `ui-footer` blocked R16  |
| `@/components/layouts`                    | 1         | story frame                              | —           | shell-only | story only                                                          |
| `@/components/coming-soon`                | 1 (dyn)   | 3 settings sub-routes                    | —           | shell-only | move `/settings/{integrations,webhooks,billing}` to `app-routes.ts` |
| `@/config/dependency-injection-config`    | 1 (dyn)   | shell DI aggregator                      | —           | shell-only | replace by a platform container accessor                            |

> Assumption: a primitive with no shell consumer goes to `remote`, not the toolkit, even when it
> is a toolkit seam — moving it needs no upstream release and no blocker fix; it is promoted to the
> toolkit only when a second consumer appears. This refines ADR-007 part 3.

Second decision on the shell-shared seams:

> Assumption: the `ui-*` seams the shell also uses but the toolkit cannot take yet (tk#191–#199)
> ship from the platform package's UI entry until upstream fixes land, rather than being duplicated.

**Transitive closure of the `platform` bucket** (28 entry folders, 138 non-story files, closure
156 files). Extra shell files the package must pull in or cut:

| Pulled in                                                       | By                                            | Action                                                      |
| --------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------- |
| `src/config/dependency-injection-config.ts` (+ every registrar) | `providers/di/use-service.ts`                 | invert: platform exposes a container holder the shell fills |
| `src/modules/user/config/di.ts`, `features/notifications/di.ts` | the aggregator                                | stays in shell; remote registers through `./di`             |
| `src/modules/user/index.ts` (`ApiError`)                        | `utils/error/error-parser.ts`                 | move `lib/api-errors/*` + option types into platform        |
| `src/components/types/layouts/app-layout.ts`, `types/providers` | `routes/types/protected-layout.ts`, mui-theme | split shell-only types out of `routes/types`                |
| `src/styles/theme.ts`, `src/styles/colors.ts`                   | `providers/mui-theme/*`                       | theme stays shell-owned or moves to toolkit                 |
| `src/services/locale-formatter/*` (5)                           | `src/i18n.js`, observability                  | include                                                     |
| `src/services/resilience/*` (5)                                 | `https-client`                                | include                                                     |
| `src/lib/connectivity/*` (2)                                    | `hooks/use-connectivity`                      | include (singleton store)                                   |
| `src/utils/types/error/error-parser.ts`                         | `utils/error`                                 | include                                                     |

`services/observability/apollo-link-factory.ts` imports `@apollo/client`, so the platform package
gets Apollo as a peer; `social-callback-text-scrubber.ts` is user-specific and should move out.

## 2. Session core inventory

| Piece                             | File                                                                                                             | Imported by                                                                     | Owner after split                                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Token store (zustand `AuthState`) | `@auth/stores/use-auth-store.ts`                                                                                 | 15 module files, `user/config/di.ts`, `tests/utils/reset-client-stores.ts`      | split: session slice → platform; `twoFactorStatus`, `pendingSessionId`, `recoveryCodesRemaining`, loading/error → remote |
| Token selector hook               | `@auth/stores/use-auth-token.ts`                                                                                 | ProtectedRoute, `use-post-login-redirect`, `use-session-refresh`, stores barrel | platform (`useSessionToken`)                                                                                             |
| `ProtectedRoute`                  | `@auth/components/protected-route/index.tsx`                                                                     | `src/routes/protected-layout.ts` (lazy chunk)                                   | platform; minus banner and 2FA status                                                                                    |
| Redirect state                    | `@auth/hooks/use-session-redirect-state.ts`                                                                      | ProtectedRoute                                                                  | platform                                                                                                                 |
| Recovery-codes banner             | `@auth/hooks/use-recovery-codes-banner.ts`                                                                       | ProtectedRoute                                                                  | remote, via a new `shell.banner` slot                                                                                    |
| Refresh timer                     | `@auth/hooks/use-session-refresh.ts` + `utils/session-expiry-handler.ts` + `utils/access-token-expiry-parser.ts` | ProtectedRoute                                                                  | platform (generic JWT `exp` timer)                                                                                       |
| `session` object                  | `@auth/stores/session-renewal-loader.ts`                                                                         | ProtectedRoute, refresh hook                                                    | platform facade delegating to a registered renewer                                                                       |
| Renewal + single-flight           | `@auth/data-providers/session-token-provider.ts`                                                                 | `@auth/di.ts`, stores barrel, renewal loader                                    | remote (calls `RefreshTokenUser`)                                                                                        |
| Apollo session link               | `@auth/repositories/session-link-factory.ts`                                                                     | `user/config/di.ts`, repositories barrel                                        | remote (user-service transport)                                                                                          |
| Sign-out hook                     | `@auth/stores/use-sign-out.ts`                                                                                   | ProtectedRoute                                                                  | platform; transport (`RestSignOutRepository`) remote                                                                     |
| Earlier session                   | `@auth/stores/auth-session-provider.ts`                                                                          | `@auth/di.ts`, sign-in submit, email-token redeem                               | remote, over platform `establish`/`end`                                                                                  |
| Outlet types                      | `src/routes/types/protected-outlet-context.ts`                                                                   | 17 files (shell + module)                                                       | platform; drop `twoFactorStatus`/`setTwoFactorStatus`                                                                    |
| Preloaded seed                    | `src/config/env/preloaded-auth-token.ts`                                                                         | `use-auth-store.ts`, 1 integration test                                         | **shell app source**, never the prebuilt package                                                                         |
| Sandbox demo session              | `src/config/env/sandbox-demo-session-provider.ts`                                                                | 6 module files + `user/config/di.ts`                                            | split: restore → platform; credential match → remote                                                                     |

Consumers of the `session` context outside auth: notifications `hooks/use-session-repository.ts`,
settings `hooks/use-current-user.ts`, `utils/current-user-source.ts`, `types/social-link/session.ts`.
Settings reads `twoFactorStatus` and `signOut` through `useOutletContext` in
`routes/user-profile/index.tsx` and `hooks/use-two-factor-settings.ts`.

The seed's dead-code elimination relies on `process.env.NODE_ENV` and
`ENABLE_PRELOADED_AUTH_TOKEN_SEED` being folded in the bundle that compiles it (issue #158). An
Rslib-built package would fold them at package build time, so the seed must stay in the shell
build, and the remote image needs its own `check-auth-seed-gate` scan.

**Minimal session API** the remote calls, derived from `ProtectedSession`, `EarlierSession` and
the store writes the module makes today:

```ts
interface PlatformSession {
  token(): string | null; // read (ProtectedSession.token)
  subscribe(listener: () => void): () => void; // React bridge for useSessionToken
  establish(grant: { token: string; refreshToken: string | null; email?: string }): void;
  end(reason: 'signed-out' | 'refused' | 'expired'): void; // clears, clearUser(), demo signOut
  rejected(token: string | null): Promise<SessionRejection>; // delegates to the renewer
  provide(renewer: SessionRenewer): void; // remote plugs in its user-service transport
}

interface SessionRenewer {
  refresh(): Promise<SessionRefreshKind>; // GraphQL RefreshTokenUser, single-flight
  signOut(token: string): Promise<void>; // REST /api/signout
}
```

Without a registered renewer `rejected()` answers `refused` and sign-out only clears locally, so a
remote that fails to load costs the user its pages and a refresh, never the shell.

## 3. Notifications extraction

- Imports from auth: **0**. From the module's shared folders: **0**. From settings: **0**
  (pinned by depcruise `notifications-feature-self-contained`, `.dependency-cruiser.js:605`).
- From the shell: `@/routes/types/{shell-slot,route-module,protected-outlet-context}`,
  `@/components/types/ui-app-shell`, `@/lib/notifications/*`, `@/hooks/use-*notification*`,
  `@/components/ui-{notification-outlet,notification-history,bell-notice,app-header}`,
  `@/lib/reliability/chunk-retry-loader`, `@/lib/locale-catalog`, `@/i18n`,
  `@/config/types/module-registrar`, `@/config/runtime/app-config-source`.
- Session: reads `session` from the outlet context only (`use-session-repository.ts`).

Moving it to `src/modules/notifications` touches:

| Area         | Change                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DI           | `features/notifications/{di,tokens}.ts` → `modules/notifications/config/{di,tokens}.ts` (depcruise `DI_MODULE_COMPOSITION_ROOT`); aggregator import                                                                                   |
| Routes       | `src/routes/registry.ts` import; route id `user.notifications` → `notifications` (superseded by RP-1; see the re-plan addendum); `notifications` shell slot unchanged                                                                 |
| Module shape | new `package.json`, `README.md` (`make lint-doc-coverage`), `index.ts` barrel; prefer `make new-module` (superseded by RP-1; see the re-plan addendum)                                                                                |
| i18n         | `config/i18n-catalog-policy.json` lazy entry path; `localization.json` unaffected (lazy)                                                                                                                                              |
| Gates        | depcruise rule 605–611 becomes `notifications-module-self-contained` + fixture in `scripts/ci/depcruise-rule-fixtures.mjs:366` (superseded by RP-3; see the re-plan addendum); `notification-graphql-only.test.ts` `FEATURE` constant |
| Tests        | 39 files under `tests/**/modules/user/features/notifications` move; 12 other test files and `tests/builders/notification-record.ts` re-point                                                                                          |
| Storybook    | `.storybook/preview.tsx`, `notification-story-decorators.tsx`                                                                                                                                                                         |
| Docs         | `CLAUDE.md`, `AGENTS.md`, `src/modules/user/README.md`, the feature README (272 lines); ADR-004 has no path references                                                                                                                |
| Mutation     | path-based scope in `scripts/ci/mutation-scope.mjs` uses globs, no change expected                                                                                                                                                    |

Blockers: none structural. The shell-side hooks and components (`use-shown-notifications`,
`ui-bell-notice`, `ui-notification-history`, …) have no non-notification consumer and should move
into the new module in the same change, which shrinks the platform package.

> Assumption: notifications stay a shell-repository module (not a second remote) in this issue
> (superseded by RP-2; see the re-plan addendum); ADR-007 step 1 only extracts them.

## 4. Shell assumptions of a single build

- **Router at module eval.** `src/routes/routes.tsx` runs
  `createBrowserRouter(routeComposer.compose(registry).items)` at import; `registry.ts` statically
  imports `@auth/routes`, settings and notifications contracts.
- **Boot order** (`src/index.tsx`, all synchronous): `fonts.css` → `createRoot` →
  `observabilityCore.init()` → `muiThemeShellLoader.load()` (fire-and-forget) → connectivity attach
  → `appConfigSource.load()` (inline JSON) → `root.render(<App/>)` → `PostLoadPrefetcher`. `App`
  imports `router` statically. There is no `import('./bootstrap')` async boundary, which MF needs
  for shared-module negotiation.
- **i18n.** `src/i18n.js` initialises the default `i18next` instance with
  `resources: localization` and registers six formatters. The merged catalog has 143 `uk` leaves:
  113 from `modules/user/features/auth/i18n` (eager), 30 shell. Lazy user catalogs (237 keys:
  auth recovery/email-token/two-factor/recovery-codes 79, settings 139 + user-menu 5,
  notifications 14) register through `lazyCatalogLoader.register(i18n, {en, uk})`, which is just
  `i18n.addResourceBundle(lng, 'translation', bundle, true)` at chunk evaluation.
  `scripts/localization-generator.js` excludes the catalogs listed in
  `config/i18n-catalog-policy.json`. Route `meta.titleKey` values (`sign_in.title`, …) resolve
  against these keys.
- **Bundler.** `rsbuild.config.ts:177` aliases `@auth`; `splitChunks.cacheGroups` adds
  `authFormsVendors`, `authForms`, `authPageVendors` from `scripts/auth-forms-chunk-group.ts`,
  keyed on chunk names `sign-in-form-section`, `sign-up-form-section`, recovery, `settings`,
  `two-factor-form-section`, `sign-in`, `sign-up` — all user chunks, so the groups move to the
  remote build.
- **Paths.** `tsconfig.paths.json` (`@auth`, `@auth/*`), `jest.config.ts:99-100`
  `moduleNameMapper`, `.storybook/main.ts:85` alias.
- **react-router.** `node_modules/react-router` 7.18.5 (lock; `package.json` range `^7.18.2`);
  `PatchRoutesOnNavigationFunction` is typed in `dist/development/*.d.ts`, so lazy route
  discovery is available as an alternative to awaiting the remote before `createBrowserRouter`.
- **MF packages.** `@module-federation/enhanced` and `rsbuild-plugin` 2.9.4 are
  `devDependencies`; a runtime `registerRemotes` import from `src/` would move one into
  `dependencies`, which trips the ADR drift gate and enters the licence and Trivy production scans.

## 5. Gates and tooling that name the user module

| File                                                        | What it pins about the user module                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.dependency-cruiser.js`                                    | auth render-path carve-out of `components-no-direct-injectable-import` (467); `no-paint-path-import-di-bridge` from `^src/modules/user/features/auth/` (498); `no-routes-import-feature-internals` exemption for `components/protected-route/` (573); `notifications-feature-self-contained` (605)        |
| `eslint.config.mjs`                                         | `componentDiGateIgnores` `src/modules/user/features/auth/**/*.tsx` (443); `@auth/*/*` deep-import ban (513); messages citing `@auth` and `@/modules/user`                                                                                                                                                 |
| `config/di-collaborator-policy.js`                          | 13 `EXEMPT_RENDER_PATH_FILES` under auth/settings; `@auth` regexes for repositories/utils (261–262); public-barrel specifier `@auth`/`@/modules/user` (367); `ApiError` and `session-link-factory` samples                                                                                                |
| `config/i18n-catalog-policy.json`                           | 8 lazy catalogs + owners under `modules/user`, plus `ui-password-policy-rules`                                                                                                                                                                                                                            |
| `config/class-naming-policy.js`, `typed-boundary-policy.js` | no path references                                                                                                                                                                                                                                                                                        |
| `jest.config.ts`                                            | `@auth` mapper (99–100)                                                                                                                                                                                                                                                                                   |
| `stryker.config.mjs`, `scripts/ci/mutation-scope.mjs`       | no literal path; scope is globbed over `src/`                                                                                                                                                                                                                                                             |
| `rsbuild.config.ts`                                         | `@auth` alias; three auth cache groups                                                                                                                                                                                                                                                                    |
| `scripts/ci/depcruise-rule-fixtures.mjs`                    | 60 references: fixtures for the rules above                                                                                                                                                                                                                                                               |
| `scripts/ci/eslint-gate-fixtures.mjs`                       | probe paths `features/auth/types`, `stores/use-__probe__`, `components/__probe__`                                                                                                                                                                                                                         |
| `scripts/ci/sonarjs-gate-fixtures.mjs`                      | probe paths in auth and `modules/user/types`                                                                                                                                                                                                                                                              |
| `scripts/ci/probe-di-component-gates.mjs`                   | fixtures in `features/auth/components/` proving the carve-out                                                                                                                                                                                                                                             |
| `tests/unit/tooling/auth-runtime-deps.test.ts`              | **asserts `rsbuild.config.ts` contains no `pluginModuleFederation`**                                                                                                                                                                                                                                      |
| `tests/unit/tooling/performance-serving.test.ts`            | 87 refs: auth/settings route contracts use named `import()` chunks; registry imports settings                                                                                                                                                                                                             |
| `tests/unit/tooling/di-collaborator-gate.test.ts`           | 29 refs: policy entries and samples                                                                                                                                                                                                                                                                       |
| `tests/unit/config/user-module-composition-root.test.ts`    | every token the user registrar binds                                                                                                                                                                                                                                                                      |
| `tests/unit/tooling/settings-layer-edges.test.ts`           | settings never imports auth                                                                                                                                                                                                                                                                               |
| `tests/unit/tooling/modules-layer-import.test.ts`           | the matcher used by `coming-soon-contract` and `app-header-source` to keep shell code off modules                                                                                                                                                                                                         |
| `tests/unit/tooling/runtime-config-contract.test.ts`        | settings route registered and covered in e2e/visual (#330)                                                                                                                                                                                                                                                |
| `tests/unit/tooling/state-architecture-contract.test.ts`    | `create<AuthState>()` in the auth store path                                                                                                                                                                                                                                                              |
| `tests/unit/config/eslint-policy.test.ts`                   | severities incl. the `@auth` restriction                                                                                                                                                                                                                                                                  |
| others (1–3 refs each)                                      | `route-registry-boundary`, `domain-type-names` (`modules/user/types/user`), `storybook-story-coverage`, `storybook-provider-story-isolation`, `paint-path-graph`, `qr-code-containment`, `shell-chevron-direction`, `notification-graphql-only`, `mutation-checker-config`, `dependency-injection-config` |
| `tests/e2e/route-coverage.tsv`                              | 14 of 23 `ROUTE_PATHS` keys are user routes (signUp, signIn, twoFactorChallenge, passwordRecovery, passwordReset, socialCallback, socialLinkReturn, confirmEmail, emailChangeConfirm, emailChangeCancel, settings + 3 settings sub-routes)                                                                |
| `lighthouse/constants.js`                                   | audits `/sign-up`, `/sign-in`, `/password-recovery`, `/password-reset?token=…` (user) plus `/`, error pages; mobile floor 0.84                                                                                                                                                                            |

## 6. Test and fixture inventory

| Suite               | Total       | User module                                                                    | Note                                                         |
| ------------------- | ----------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Unit                | 912         | 396 under `modules/user` + 35 elsewhere importing it (17 in `tests/unit/a11y`) | 34 of the 396 are notifications (48 source files)            |
| Integration         | 71          | 35 under `modules/user` + 5 elsewhere                                          | msw `tests/integration/mocks/server.ts` is user-service only |
| E2E specs           | 61          | 27 under `modules/user`; 55 touch a user route                                 | most shell specs sign in or land on `/sign-in`               |
| Visual specs        | 24          | 16 touch user routes                                                           | 991 PNG baselines in total                                   |
| Memory leak         | 5 scenarios | 3 (`signup`, `password-recovery`, `auth-skeleton`)                             | `home`, `error-pages` stay                                   |
| Load (k6)           | 5 scenarios | 3 (`authentication`, `signup`, `password-recovery`)                            | —                                                            |
| Stories             | 183         | 90 in `src/modules/user` + 7 `.storybook/` helpers                             | —                                                            |
| Apollo server tests | 22 files    | all user-service                                                               | `tests/apollo-server`                                        |

| Infrastructure                                                                                                                             | Destination                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `tests/builders/{auth,credentials,user,profile,two-factor,graphql,user-service-error}.ts`                                                  | remote                                                                     |
| `tests/builders/{notification-record,broadcast-event,notification-draft}.ts`                                                               | shell (notifications) (superseded by RP-2; see the re-plan addendum)       |
| `tests/builders/{app-config,seed,avatar,index}.ts`, faker seeding                                                                          | both                                                                       |
| `tests/utils/{assert-auth-form-preload,intercept-auth-form-chunks}.ts`                                                                     | remote                                                                     |
| `tests/utils/{seed-preloaded-auth-token,override-runtime-config,a11y,assert-result,config-block}.ts`                                       | both                                                                       |
| `tests/utils/reset-client-stores.ts` (auth + settings + outlet + connectivity stores)                                                      | split                                                                      |
| `tests/console-gate/*`, `jest.setup.ts`, `tests/mutation/setup.ts`                                                                         | both (packaged or copied)                                                  |
| `docker/apollo-server` (user-service GraphQL mock), `Mockoon.Dockerfile` (user-service OpenAPI, SHA-pinned), `mailpit`                     | remote owns; shell's composed e2e consumes published images                |
| `docker-compose.yml` (`dev mockoon apollo mailpit rca`), `.test.yml` (`prod playwright apollo k6`), `.memory-leak.yml`, `.local-stack.yml` | both, with remote services added to the shell's test stack                 |
| `.env.example` `GRAPHQL_SCHEMA_VERSION`/`OPENAPI_SPEC_VERSION` v2.9.2 + URLs                                                               | remote                                                                     |
| `codegen.ts`, `src/api/generated/{graphql,openapi}.ts`, `src/api/contracts/**` (20 `.graphql` docs all in auth/settings repositories)      | remote, with `make codegen-check`, `contract-diff`, `check-contract-drift` |

> Assumption: the shell keeps a composed e2e/visual/Lighthouse lane that runs the shell against a
> pinned remote build, because 55 of 61 e2e specs and the Lighthouse pages cross the boundary.

## 7. Module Federation, performance and delivery

> Assumption: crm-infrastructure changes are out of this work's hands. The owner said on
> 2026-12-07 that infrastructure pull requests belong to the team lead, so §7.6 is input for a
> written handoff to the team lead, not a plan for a pull request this work opens (superseded by
> RP-18 as amended: crm-infrastructure#62 is rewritten for Kubernetes; see the re-plan addendum).

### 7.1 Installed Module Federation toolchain

| Package                                                                                                                        | `bun.lock` (main `cb7b54f2a`)                              | Host `node_modules` (main checkout, stale) |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------ |
| `@module-federation/rsbuild-plugin`                                                                                            | 2.9.4 (peer `@rsbuild/core ^1.3.21 \|\| ^2.0.0-0`)         | 0.22.0                                     |
| `@module-federation/enhanced`, `runtime`, `runtime-core`, `sdk`, `webpack-bundler-runtime`, `manifest`, `dts-plugin`, `rspack` | 2.9.4                                                      | 0.22.0                                     |
| `@module-federation/node`                                                                                                      | 2.7.54                                                     | 2.7.26                                     |
| `@module-federation/bridge-react`                                                                                              | **not in `bun.lock`, not installed, not in the Bun cache** | —                                          |
| `@rsbuild/core`                                                                                                                | 2.3.5 (peer range satisfied)                               | 2.1.7                                      |

> Assumption: the worktree's `node_modules` symlink points at a stale install (0.22.0 vs the
> locked 2.9.4), so every source-level reading below was taken from
> `/home/dima/Desktop/crm-worktrees/.nm416/node_modules`, which matches `bun.lock` exactly.

Options that matter, read from `sdk/dist/types/plugins/ModuleFederationPlugin.d.ts` (2.9.4) and
[module-federation.io](https://module-federation.io/configure/):

| Option                                                                     | What it does here                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`, `exposes`                                                          | remote: `user`, `{ './routes', './di', './user-menu' }`                                                                                                                                                                                                                            |
| `shared.{singleton, requiredVersion, strictVersion, eager, import}`        | `import: false` = consume only, no private fallback copy                                                                                                                                                                                                                           |
| `shared['pkg/']` (trailing slash)                                          | prefix match; without it `@mui/material/Box`, `react/jsx-runtime`, `react-dom/client` are bundled privately ([docs](https://module-federation.io/configure/shared.html))                                                                                                           |
| `shared.treeShaking { mode: 'runtime-infer' \| 'server-calc' }`            | MF 2.0 shared tree shaking; without it a shared package ships **whole** ([blog](https://module-federation.io/blog/v2-stable-version.html))                                                                                                                                         |
| `manifest`                                                                 | emits `mf-manifest.json` (`metaData.publicPath`, `remoteEntry`, `exposes[].assets`, `shared`)                                                                                                                                                                                      |
| `getPublicPath`                                                            | **evaluated with `new Function`** (`sdk/dist/utils.js:82-83`) — blocked by `script-src 'self'` (no `'unsafe-eval'`). Use `publicPath: 'auto'`: `generateSnapshotFromManifest` infers the base from the manifest URL (`inferAutoPublicPath`), which fits `/remotes/user/<version>/` |
| `dts`                                                                      | generate/consume `@mf-types.zip` (see 7.3) — set `false`                                                                                                                                                                                                                           |
| `runtimePlugins`                                                           | `errorLoadRemote`, retry, `beforeRequest` hooks                                                                                                                                                                                                                                    |
| `experiments.asyncStartup`                                                 | entry initialises asynchronously; **no manual `import('./bootstrap')` boundary needed** ([docs](https://module-federation.io/configure/experiments.html))                                                                                                                          |
| `experiments.optimization.{disableSnapshot, disableRemote, disableShared}` | trims runtime-core code paths                                                                                                                                                                                                                                                      |
| `shareStrategy`                                                            | default `version-first` **loads every registered remote entry during init**; `loaded-first` loads on demand ([docs](https://module-federation.io/configure/shareStrategy.html))                                                                                                    |

Runtime-only discovery: with the build plugin on the host,
`registerRemotes([{ name: 'user', entry: '/remotes/user/<v>/mf-manifest.json' }])` from
`@module-federation/enhanced/runtime` attaches to the instance the plugin created
([runtime guide](https://module-federation.io/guide/runtime/index.html)), then
`loadRemote('user/routes')`. The host **keeps the build plugin** with `remotes: {}` (or
none) and its `shared` map — that is what puts its react/router/MUI copies into the share scope.
The pure-runtime path (`createInstance` + `registerShared({ react: { lib: () => React } })`)
forces every shared lib into the eager host entry and loses version metadata; rejected.
`new Function` also appears in `runtime-core/dist/utils/load.js`, only for `esm`/SystemJS remote
entries behind `FEDERATION_ALLOW_NEW_FUNCTION`; the default `global`/script entry type loads via a
`<script>` element, which `script-src 'self'` admits same-origin (verified by reading the source).

### 7.2 Sharing app-level singletons

Mismatch semantics ([shared docs](https://module-federation.io/configure/shared.html), type
comments): `singleton` + version outside `requiredVersion` → **console warning**, the loaded
singleton is used anyway; `strictVersion: true` → **throws**. A warning reaches `console.warn`,
which the e2e console gate (`tests/e2e/utils/fixtures.ts`) rejects, so a mismatch fails e2e but
not unit CI (superseded by the architecture review's correction: the gate fails on
`console.error` and `pageerror` only, `tests/e2e/utils/fixtures.ts:60-65`, so a warning passes
e2e and only a thrown `strictVersion` load error fails it; see the run summary).

| Singleton                                                                       | Failure mode if two copies load                                                                                                                                    | Requirement                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tsyringe` 4.10                                                                 | `@injectable()` writes `typeInfo` into the copy the remote imported; the host container (other copy) then cannot resolve constructor params ("TypeInfo not known") | `singleton`, `strictVersion`, remote `import: false`                                                                                                                                                                                |
| `reflect-metadata` 0.2.2                                                        | tolerant: 0.2 keeps a global registry under `Symbol.for("@reflect-metadata:registry")` (`Reflect.js:83`), so a second copy co-operates                             | share anyway (bytes); SWC `decoratorMetadata` emits `Reflect.metadata` calls at class definition, so the remote's `./di` expose must import it before its classes evaluate (the host loads it only with the DI aggregator, ADR-011) |
| `react`, `react-dom` 19.3.1                                                     | invalid hook call / two roots                                                                                                                                      | `react`, `react/`, `react-dom`, `react-dom/` entries                                                                                                                                                                                |
| `react-router` 7.18                                                             | outlet / location contexts are module identities → `useOutletContext` returns `undefined` in remote pages                                                          | singleton + strict                                                                                                                                                                                                                  |
| `@emotion/react` 11.14, `@emotion/styled`, `@mui/material` 9, **`@mui/system`** | theme and cache contexts split → unstyled remote; Emotion warns on double load                                                                                     | add `@mui/system`, `@mui/material/` prefix (src has 106 `@mui/material/Box` deep imports, 37 barrel imports)                                                                                                                        |
| `i18next` 26 / `react-i18next` 17                                               | `initReactI18next` stores the instance module-level; a second `react-i18next` sees no instance                                                                     | singleton; remote catalogs via `addResourceBundle` on the host instance                                                                                                                                                             |
| `zustand` 5.1                                                                   | only bytes: stores are module instances, so cross-boundary state must live in the platform package, not in zustand being shared                                    | sharing optional                                                                                                                                                                                                                    |
| `@apollo/client` 3.14                                                           | context is keyed by a global symbol, so tolerant; sharing ships the **whole package** without `treeShaking`                                                        | measure before sharing                                                                                                                                                                                                              |
| **`@vilnacrm/ui-toolkit`** (missing from ADR-007)                               | toolkit components share MUI/Emotion contexts; per-component subpath exports (`ui-toolkit/ui-button`, 13 subpaths)                                                 | share as `@vilnacrm/ui-toolkit/` **together with `react-hook-form`** (a toolkit peer, 49 src imports): sharing one without the other splits `useFormContext`                                                                        |
| platform package                                                                | its session store, `observabilityCore`, correlation id, connectivity var must be one instance                                                                      | singleton + strict + remote `import: false`                                                                                                                                                                                         |

Tarball-URL dependencies: `requiredVersion` defaults to the range in `package.json`, which for
ui-toolkit is a release URL, not semver — so `requiredVersion` must be set explicitly
(**unverified** how 2.9.4 parses a URL spec; check in step 2). A Bun workspace package is shared
by request name; Rspack resolves the symlink and takes `version` from its `package.json`
(**unverified**) (superseded by RP-7 and RP-8; see the re-plan addendum). SWC `legacyDecorator` +
`decoratorMetadata` must be identical in both builds (`rsbuild.config.ts` `tools.swc`), and
`@swc/helpers` need not be shared.

### 7.3 Type sharing

| Approach                                   | CI fit                                                                                                                                                                                                          | Verdict                                                                |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| MF `dts` (`@mf-types.zip`, `consumeTypes`) | host downloads types from the remote URL (`remoteTypeUrls`, `typesOnBuild`) at build/dev time → `tsc --noEmit` depends on network and a deployed remote; types land in a generated folder the gates must ignore | reject (`dts: false`)                                                  |
| Contract types in the platform package     | `RouteModule`, `ModuleRegistrar`, the slot props and the session API are platform types; host writes `loadRemote<{ default: RouteModule }>('user/routes')`                                                      | **adopt**: hermetic `tsc`, versioned with the package, no new artifact |

The host never imports a remote-internal type, so no separate contract package is needed beyond
the platform package.

### 7.4 Performance on the auth paint path

Budget facts (`config/performance-budget.json`, `lighthouse/lighthouserc.mobile.js`): mobile
`categories:performance` floor **0.84** (median of 3), `/sign-in` = 196 KB script / 353 KB total
transfer against 265 KB / 480 KB budgets, gzip entry 124.7 KB of 165 KB; mobile config sets no
throttling override, so Lighthouse default simulated throttling applies.

> Assumption: Lighthouse uses its default mobile simulation (150 ms RTT, ~1.6 Mbps, 4× CPU),
> because `lighthouserc.mobile.js` overrides only form factor and screen.

MF runtime bytes (2.9.4, every `.js` of `runtime-core`, `runtime`, `webpack-bundler-runtime`,
`sdk`, terser-minified file by file): **108 KB raw / 30.7 KB gzip upper bound**; unminified gzip
41 KB. After tree shaking the injected runtime is plausibly 15–25 KB gzip (**unverified**; only a
step-2 build measures it). It joins the eager entry, leaving ~40 KB gzip of entry headroom.

Request chain for `/sign-in`:

| Today                                                  | Federated (ADR-007 as written)                                  |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| 1. `index.html`                                        | 1. `index.html`                                                 |
| 2. entry chunks (index, lib-react, lib-router, vendor) | 2. entry chunks **+ MF runtime**                                |
| 3. `sign-in` + `auth-page-vendors`                     | 3. `mf-manifest.json` (fetch)                                   |
| 4. `auth-forms` + `auth-forms-vendors` + form section  | 4. `remoteEntry.js`                                             |
|                                                        | 5. `./routes` expose chunk (router built only now — ADR part 4) |
|                                                        | 6. `sign-in` page chunk (+ remote vendor chunks)                |
|                                                        | 7. form-section chunks                                          |

Three extra **serial** hops ≈ 3 × 150 ms RTT plus transfer ≈ +0.5–0.7 s LCP under simulation.
In the 2.5–4 s mobile LCP band that is roughly −0.03 to −0.06 of the performance score (rough
Lantern reasoning, **unverified**), against a floor CLAUDE.md describes as having no headroom.
`version-first` (the default) is worse: it loads the remote entry during init on **every** page,
including `/`, error pages and the 404.

Mitigations, strongest first:

| Mitigation                                                                                                                                                                                                                   | Effect                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build the router synchronously: the shell already owns `route-paths.ts`; user routes become shell-declared stubs whose `load` calls `loadRemote`                                                                             | `/`, error pages and the 404 never wait on, or fail with, the remote                                                                                           |
| `shareStrategy: 'loaded-first'`                                                                                                                                                                                              | no remote fetch at init                                                                                                                                        |
| Render `<link rel="preload" as="script">` for `remoteEntry.js`, the `./routes` expose and the sign-in page assets into `index.html` at deploy/container start (the renderer reads the remote's `mf-manifest.json` from disk) | collapses hops 3–6 into parallel fetches; CSP unaffected (same origin)                                                                                         |
| Put the manifest's snapshot (or the bare `remoteEntry.js` URL) into `app-runtime-config`                                                                                                                                     | removes the manifest fetch; MF can pre-seed `__FEDERATION__.moduleInfo` (`runtime-core/dist/global.js` `addGlobalSnapshot`) — public-API status **unverified** |
| `preloadRemote` at boot on auth routes                                                                                                                                                                                       | parallelises but still starts after the host entry runs                                                                                                        |
| Re-create `auth-forms*` / `auth-page-vendors` cache groups in the remote build                                                                                                                                               | today's splitting lives in the host's `scripts/auth-forms-chunk-group.ts` and does not apply to remote chunks                                                  |
| `treeShaking` or no sharing for `@apollo/client`/`zustand`                                                                                                                                                                   | a shared package ships whole; sharing for "ship once" can add bytes to `/sign-in`                                                                              |

Verdict: **mobile floor at high risk as written** (manifest-first discovery, router blocked on the
remote, default `version-first`). With a synchronous router, `loaded-first` and rendered preload
links, the residual cost is the MF runtime bytes plus roughly one serial hop — plausibly inside
the floor, but only step 2 can say. Lighthouse was not run.

### 7.5 CSP and serving

| Concern                                                                                                                                                 | (a) same-origin `/remotes/user/<v>/` | (b) separate origin                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `script-src` (remoteEntry, chunks)                                                                                                                      | `'self'` covers it; no change        | needs the origin added; `config/security-headers.json` has no `scriptSrcFromEnv` and ADR-007 forbids the relaxation; `loadPolicy()` floors allow an explicit origin (only `*`, `http:`, `https:`, `data:`, `unsafe-*` are banned) but the decision driver does not |
| `connect-src` (manifest fetch)                                                                                                                          | `'self'` covers it                   | origin + CORS on the remote                                                                                                                                                                                                                                        |
| `Cross-Origin-Resource-Policy: same-origin` (serve.json `**`, CloudFront custom header) (CloudFront half superseded by RP-17; see the re-plan addendum) | fine                                 | blocks no-cors script loads cross-origin; remote must send `cross-origin`                                                                                                                                                                                          |
| CloudFront `Cross-Origin-Embedder-Policy: require-corp` (superseded by RP-17; see the re-plan addendum)                                                 | fine                                 | every remote asset needs CORP/CORS                                                                                                                                                                                                                                 |
| `getPublicPath`                                                                                                                                         | must not be used (`new Function`)    | same                                                                                                                                                                                                                                                               |

Changes needed for (a): `scripts/render-app-config.js` validates every URL with `assertHttpUrl`
(absolute http/https). A remote entry must instead be a **same-origin path** under `/remotes/`
(the container cannot know its public origin, and an absolute foreign URL would be CSP-blocked).
`serve.json`/policy `cacheControl` needs a `/remotes/**` rule (superseded by RP-14; see the
re-plan addendum). `serve -s` (Dockerfile `CMD`) rewrites any missing file to `index.html` with
**200**, so a missing remote chunk locally is a MIME error (nosniff), not a 404 as on CloudFront —
a parity gap the tests should pin (superseded by RP-14; see the re-plan addendum).

Local stacks:

| Stack                                                                                            | Proposal                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| dev (`rsbuild dev`, :3000)                                                                       | `server.proxy['/remotes/user']` → remote dev server (incl. HMR websocket); keeps same origin and the dev CSP                                                                                                                                                     |
| e2e / visual / Lighthouse (`prod` = `test-harness` image, Playwright `baseURL http://prod:3001`) | the image `COPY`s a pinned, checksum-verified remote release into `dist/remotes/user/<v>/` (like ui-toolkit's tarball digests); committed `app-runtime-config` default points there; no second service, no proxy (superseded by RP-12; see the re-plan addendum) |
| remote repo CI                                                                                   | runs the shell `test-harness` image with the PR's remote mounted at `/remotes/user/<v>/`; GHCR today publishes only the deployable image, so the shell must also publish a harness image (**gap**)                                                               |

### 7.6 crm-infrastructure delivery (main `8aaf27fe`, 2026-09-24)

Today (`terraform/app/modules/aws/cloudfront`): one distribution + a staging distribution
(continuous-deployment policy, `SingleWeight` 0.15 or header); each has **exactly two origins**
(S3 bucket + `-replication` bucket in an origin group, OAC sigv4); one default behaviour, cache
policy with no cookies/headers/query strings in the key, TTL 0 / 86400 / 31536000; response headers
policy with CSP `script-src 'self'`, CORP same-origin, COOP same-origin, COEP require-corp;
`routing.js` viewer-request function rewrites extensionless paths outside
`/api /graphql /assets /static /.well-known` to `/index.html`; prod tfvars map 403/404 →
`/index.html` with **404** status. Deploy (`aws/buildspecs/crm/deploy.yml`): `make build-out`,
render `app-runtime-config` **at deploy time** in a throwaway container (passes only
`APP_CONFIG_API_BASE_URL` and `APP_CONFIG_GRAPHQL_URL`), `deploy_content.py` syncs `./out` to the
non-live bucket of the blue/green pair (`<bucket>` vs `staging.<bucket>`, `aws s3 sync` **without
`--delete`**, `max-age=0,must-revalidate`, files matching `\.[0-9a-f]{8,}\.` re-uploaded
`immutable`), invalidates `/*`. Release (`release.yml`) swaps the whole `Origins` arrays between the
two distributions (`origin_change.py`); rollback re-swaps.

What a remote needs (superseded by RP-11 and RP-16; see the re-plan addendum):

| Item          | Recommendation                                                                                                                                                                                                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Origin        | **no new origin**: `deploy_content.py` `origin_pair_role()` returns `None` unless `len(origins) == 2`, `origin_change.py` and `cache_invalidation.py` classify distributions by that pair, so a third origin breaks blue/green deploy, release and invalidation                                     |
| Bucket layout | `remotes/user/<version>/` prefix in **both** bucket pairs (blue and green), because a release swaps origins; never deleted, so rollback = re-render `index.html` to the previous version                                                                                                            |
| Behaviour     | default behaviour suffices; optional `ordered_cache_behavior /remotes/*` without the routing function                                                                                                                                                                                               |
| `routing.js`  | add `/remotes` to `reserved` + `routing.test.cjs` cases (`/remotes/user/1.2.3/missing`, `/remotes`)                                                                                                                                                                                                 |
| Caching       | everything under a versioned path is immutable, including `mf-manifest.json` and the unhashed `remoteEntry.js`; only `index.html` (which names the version) stays `no-cache`. The current hash regex would mark `remoteEntry.js` `max-age=0` — the remote deploy script must set `immutable` itself |
| Version pin   | a new `APP_CONFIG_REMOTE_USER_ENTRY`, forwarded in `deploy.yml`'s `docker run -e` list; promotion = re-render + upload `index.html` + invalidate `/index.html`                                                                                                                                      |
| Pipeline      | separate CodeBuild deploy for the remote (sync to both pairs, no invalidation needed for new versioned keys) + a shell "config deploy"                                                                                                                                                              |
| Sandbox       | `sandbox-crm/deploy.yml` syncs `make build-out` to bucket `$PROJECT_NAME-$BRANCH_NAME` and **renders no runtime config**; a remote PR sandbox needs a released shell build + the PR remote in one bucket and a render step (**unverified** how the sandbox bucket is served)                        |

> Assumption: the remote version is pinned per shell deploy in `index.html`, not read from a
> floating "latest" manifest, because the deploy pipeline already renders `app-runtime-config` at
> deploy time and a floating pointer would need its own `no-cache` object and invalidation
> (superseded by RP-11 and RP-12; see the re-plan addendum).

### 7.7 New repository bootstrap

`VilnaCRM-Org/frontend-spa-template`: last commit 2025-07-16; CRA/craco + webpack 5, React 18.3,
MUI 6, ESLint 8 (`.eslintrc.js`), TypeScript 4.9, pnpm, 10 workflows. This repo: Rsbuild 2.3,
React 19.3, MUI 9, ESLint 9 flat config, Bun 1.4, ~60 workflows and gates. **Not usable as a base.**

> Assumption: create the repository from this repo's history with `git filter-repo` (paths:
> `src/modules/user`, its tests, the user-service contract/codegen/mocks) and copy the tooling
> files, because the template would need every gate rebuilt and history keeps blame for 27k lines
> (the path list is superseded by RP-5; see the re-plan addendum).

Minimum tooling for a standalone remote: Makefile + `docker-compose*.yml`, `Dockerfile`
(build + test-harness), `Playwright.Dockerfile`, `Mockoon.Dockerfile`; configs `eslint.config.mjs`,
`.dependency-cruiser.js`, `jest.config.ts` (+ integration, mutation), `stryker.config.mjs`,
the `config/` policies (metrics, class naming, DI collaborator, module shape, gate-threshold
manifest),
`.jscpd.json`, `tsconfig*.json`, i18n parity scripts, commitlint/Husky, `.gitleaks.toml`;
workflows static, unit, integration, mutation (sharded), e2e, visual, a11y, Lighthouse, bats,
commitlint, gate-ratchet, supply-chain, CodeQL, sbom, release/autorelease, contract-diff/drift.
Needing a running host: e2e, visual, a11y route scans, Lighthouse, memlab — all of them, since
pages render inside the shell's providers and router.

### 7.8 Precedent: `@vilnacrm/ui-toolkit`

| Aspect      | ui-toolkit 0.8.0                                                                                                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build       | `node ./build.config.mjs` — **esbuild**, one entry per public value export (module-scope `createTheme` calls defeat DCE otherwise), `tsc` for d.ts, `api-extractor run --local`                             |
| Package     | `make package` → `npm pack` + verifier script; licences gate on the tarball                                                                                                                                 |
| Release     | GitHub Release asset `vilnacrm-ui-toolkit-<v>.tgz`; workflows include `release-provenance`, `release-dry-run`, `release-asset-check`, `sbom`, `autoprerelease`                                              |
| Consumption | `package.json` dependency = release tarball URL; `config/ui-toolkit-checksums.json` holds tarball + per-file sha256; `make lint-ui-toolkit` (offline verify) / `make update-ui-toolkit` (networked rewrite) |
| Peers       | react/react-dom ^19, MUI ^9, Emotion ^11, react-hook-form ^7, i18next, react-i18next                                                                                                                        |

The platform package can follow the same pipeline unchanged (tarball URL, digests, verify target)
(superseded by RP-6 and RP-7; see the re-plan addendum). ADR-007 says Rslib; the precedent is
esbuild + tsc + api-extractor — either works (superseded by RP-7; see the re-plan addendum), but
diverging duplicates release tooling. Both packages become MF shared singletons, so both need
explicit `requiredVersion` (7.2).

### 7.9 Risks and open questions from part B

| #   | Risk / question                                                                                                                                                  | Evidence                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| B1  | "Second CloudFront origin" breaks blue/green deploy, release and invalidation scripts (superseded by RP-11; see the re-plan addendum)                            | `origin_pair_role()` requires exactly 2 origins              |
| B2  | Building the router after the remote loads makes every page wait on, and fail with, the remote                                                                   | ADR part 4; MF default `version-first` loads remotes at init |
| B3  | Mobile 0.84 floor: +3 serial hops and 15–31 KB gzip runtime on `/sign-in`                                                                                        | 7.4                                                          |
| B4  | "Runtime" discovery in production is deploy-time rendering; a remote bump is a shell config deploy (superseded by RP-11; see the re-plan addendum)               | `deploy.yml` render step                                     |
| B5  | Shared list misses `@vilnacrm/ui-toolkit` + `react-hook-form`, `@mui/system`, prefix keys                                                                        | 7.2                                                          |
| B6  | `getPublicPath` would need `'unsafe-eval'`                                                                                                                       | `sdk/dist/utils.js`                                          |
| B7  | `render-app-config.js` accepts only absolute URLs                                                                                                                | `assertHttpUrl`                                              |
| B8  | Remote CI has no shell harness image to test against                                                                                                             | GHCR publishes `production` only                             |
| B9  | Host `node_modules` is stale (MF 0.22.0 vs 2.9.4) — any local spike must reinstall first                                                                         | 7.1                                                          |
| B10 | Open: how MF 2.9.4 derives `requiredVersion`/`version` for tarball-URL and workspace deps (workspace half superseded by RP-7 and RP-8; see the re-plan addendum) | unverified                                                   |
| B11 | Open: whether pre-seeding the snapshot (`addGlobalSnapshot`) is a supported public API                                                                           | unverified                                                   |
| B12 | `serve -s` returns 200 HTML for missing remote files locally, CloudFront returns 404 (superseded by RP-14; see the re-plan addendum)                             | Dockerfile `CMD`, prod tfvars                                |

## 8. Risks and open questions

| #   | Risk / question                                                                 | Evidence                                                  | Suggested handling                                                       |
| --- | ------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------ |
| R1  | `useService` → shell aggregator → user registrars cycle                         | `providers/di/use-service.ts:4`                           | platform container holder; shell aggregator awaits remote `./di`         |
| R2  | `ApiError` `instanceof` across the boundary                                     | `utils/error/error-parser.ts:3,30`                        | move error classes to platform (shared singleton)                        |
| R3  | Auth store dynamically imports the shell aggregator                             | `@auth/stores/index.ts:18,117`                            | resolve through the platform holder                                      |
| R4  | ProtectedRoute mixes session and user concerns                                  | section 2                                                 | split; add `shell.banner` slot; drop 2FA from outlet context             |
| R5  | Preloaded seed DCE breaks in a prebuilt package                                 | `config/env/preloaded-auth-token.ts`                      | keep in shell source; scan remote image too                              |
| R6  | 79 % of the eager catalog becomes remote-owned                                  | section 4                                                 | remote registers its eager catalog before first render (part B measures) |
| R7  | Toolkit cannot absorb local seams (tk#191–#199)                                 | `docs/ui-toolkit.md` register                             | platform UI entry or remote-owned copies                                 |
| R8  | MF-off pin and MF packages in devDependencies                                   | `auth-runtime-deps.test.ts:32`; `package.json:55-56`      | rewrite pin to assert the intended federation shape; reclassify deps     |
| R9  | `ROUTE_PATHS` mixes shell and user paths; `ProtectedRoute` hardcodes `/sign-in` | `route-paths.ts`, `protected-route/index.tsx`             | platform owns `signIn` as a contract constant                            |
| R10 | Settings route contract lazy-loads a shell page                                 | `settings/routes/index.ts` (`coming-soon` ×3)             | move the three sub-routes to `app-routes.ts`                             |
| R11 | Observability carries a user-specific scrubber                                  | `services/observability/social-callback-text-scrubber.ts` | move to remote or make scrubbers pluggable                               |

Open questions:

- Q1. Does the shell await the remote route contract before `createBrowserRouter`, or use
  `patchRoutesOnNavigation` so shell-only routes paint without the remote? (part B / architecture)
- Q2. Is `ROUTE_PATHS` for user routes declared by the remote only, with the route-coverage gate
  reading the remote contract, or kept in platform as a shared constant?
- Q3. Are the shell-shared local seams (`ui-button`, `ui-live-status`, `ui-link`, `route-fallback`,
  error boundary) a platform UI entry or a toolkit release gated on tk#191–#199?
- Q4. Which repository owns the composed e2e/visual/Lighthouse lane, and against which remote pin?
- Q5. Does `twoFactorStatus` stay in the outlet context for compatibility, or move into a
  remote-internal store (settings is its only reader)?
