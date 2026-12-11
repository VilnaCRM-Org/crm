# `@vilnacrm/platform-module` staging folder

This folder is a **staging area only** (#419, ADR-008, phase A of RP-6). It collects the shared
infrastructure that the shell and the user module both use, under the package name
`@vilnacrm/platform-module`, so that every import already reads the way it will once crm installs
the real package. crm never packs, versions for release or publishes this folder: the Story 8.1
bootstrap script extracts it with its history into `VilnaCRM-Org/platform-module`, Story 8.4 cuts
the first release there, and Story 8.5 deletes this folder and switches crm to the installed
package. The `0.0.0` version in `package.json` here is never released.

platform-module releases start at `0.1.0` (tag `v0.1.0`, tarball
`vilnacrm-platform-module-0.1.0.tgz`) and stay on `0.x` until the owner declares the public API
stable (owner decision O7, 2026-12-10, which reverses RP-9's `1.0.0` start; ADR-008, "Version
line"). While the major is 0, a breaking change needs at least a minor bump, a compatible change at
least a patch bump and a `fix` a patch bump. A bump from `0.x` to `1.0.0` or above passes only when
a commit in the checked range carries the git trailer `Release-As: <head version>` (for example
`Release-As: 1.0.0`); from `1.0.0` on a breaking change is a major, a compatible one a minor and a
`fix` a patch. Because `^0.1.0` admits only `0.1.x`, every minor release on `0.x` is a coordinated
release of the shell and every remote; patches stay host first.

## How code reaches it

Code outside this folder imports it only as `@vilnacrm/platform-module/<key>`, where `<key>` is an
entry of the `exports` map in this package's `package.json`. The bare `@vilnacrm/platform-module`
specifier is never an entry. A key does not have to follow the file path, so every tool gets one
exact alias per key rather than a `@vilnacrm/platform-module/*` path pattern:

- `tsconfig.paths.json` holds one static entry per key;
- `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts` generate theirs from the
  `exports` map at config load through `scripts/platform-staging-aliases.ts`, with the `$`
  exact-match suffix for rspack and webpack and a `^…$` pattern for Jest.

`tests/unit/tooling/platform-specifier.test.ts` holds all four alias sets equal to the `exports`
map, and fails when a key is missing, points at another target, is replaced by a wildcard, or
loses its `$` suffix. It also fails when the `Makefile`, `.github/workflows/autorelease.yml` or
`.github/workflows/main-verification.yml` packs, tars or uploads this folder.

Four keys are data, not code (Story 2.22 of #419): `./runtime-config/remote-path-cases`, the
remote-path fixture table, and the three platform catalogs `./ui/error-boundary/i18n/*.json`,
`./ui/route-fallback/i18n/*.json` and `./ui/ui-footer/i18n/*.json`. A catalog key holds exactly one
`*`, the only form Node, TypeScript and the Jest resolver read as a pattern: `tsconfig.paths.json`
and Jest keep the one `*`, and rspack and Storybook get one exact alias per `en` and `uk` file. The
same test fails a key with two `*` and a catalog whose `en` and `uk` key sets differ. The code key
`./reliability/remote-load-error` serves `RemoteLoadError`, which `containerProvider.load` throws
when a named source other than `shell` fails, so a remote that does not load is recovered with a
reload (`error_boundary.chunk_load`).

## Session

`./session` serves the shell-owned `sessionStore` (Story 2.14 of #419): the access token, the
refresh token and the e-mail in one Zustand store, with `token`, `refreshToken`, `subscribe`,
`establish`, `end`, `seed`, `provide` and `rejected`. `provide` registers the `SessionRenewer` the
user module supplies (`src/modules/user/features/auth/routes/index.ts`). `rejected` takes the token
the API rejected and resolves to `refreshed`, `refused` or `transient`: with no renewer or no
current token it is `refused`, a token that is no longer the current one is `refreshed`, and the
current token is renewed through the renewer. `end` also forgets the sandbox demo session
and clears the observability user.

The other session keys:

- `./session/use-session-token` is the React hook over the token;
- `./session/use-session-refresh` arms a timer that renews the session before the access token
  expires, while a refresh token is held (Story 2.15);
- `./session/use-sign-out` returns `signedOut` and `signOut`, which signs the token out through the
  renewer and then ends the session (Story 2.15);
- `./session/use-session-redirect-state` picks the navigation state of the redirect to sign-in:
  signed out, session ended, or a cold visit (Story 2.20);
- `./session/sandbox-demo-restore-source` restores the sandbox demo token, kept only while crm#417
  has not removed the sandbox branch (Story 2.15);
- `./session/types` is the type-only barrel.

`src/index.tsx` seeds the store once before the first render with
`sessionStore.seed(sessionSeedSource.read())`. The seed source, which tries the sandbox demo token
first and then the preloaded-token seam, stays in the shell (`src/config/env/`) with that seam, so
nothing in this folder can read the preloaded test seed.

## Key table

Every `exports` key and its target, grouped under the folder the target sits in; a row gives the
target relative to that folder. `tests/unit/tooling/platform-specifier.test.ts` holds this table
equal to the `exports` map, so a key added, removed or re-pointed without its row fails.

### `components/`

| Key                      | Target                  |
| ------------------------ | ----------------------- |
| `./ui/render-with-theme` | `render-with-theme.tsx` |

### `components/error-boundary/`

| Key                                  | Target                  |
| ------------------------------------ | ----------------------- |
| `./ui/error-boundary`                | `ui-error-boundary.tsx` |
| `./ui/error-boundary/error-fallback` | `error-fallback.tsx`    |
| `./ui/error-boundary/i18n/*.json`    | `i18n/*.json`           |
| `./ui/error-boundary/styles`         | `styles.ts`             |

### `components/route-fallback/`

| Key                               | Target        |
| --------------------------------- | ------------- |
| `./ui/route-fallback`             | `index.tsx`   |
| `./ui/route-fallback/i18n/*.json` | `i18n/*.json` |

### `components/types/`

| Key                         | Target                    |
| --------------------------- | ------------------------- |
| `./ui/error-boundary/types` | `error-boundary/index.ts` |
| `./ui/types`                | `index.ts`                |

### `components/ui-breakpoints/`

| Key                   | Target     |
| --------------------- | ---------- |
| `./ui/ui-breakpoints` | `index.ts` |

### `components/ui-button/`

| Key                          | Target           |
| ---------------------------- | ---------------- |
| `./ui/ui-button`             | `index.tsx`      |
| `./ui/ui-button/phone-media` | `phone-media.ts` |

### `components/ui-container/`

| Key                 | Target      |
| ------------------- | ----------- |
| `./ui/ui-container` | `index.tsx` |

### `components/ui-footer/`

| Key                          | Target        |
| ---------------------------- | ------------- |
| `./ui/ui-footer`             | `index.tsx`   |
| `./ui/ui-footer/i18n/*.json` | `i18n/*.json` |

### `components/ui-link/`

| Key            | Target      |
| -------------- | ----------- |
| `./ui/ui-link` | `index.tsx` |

### `components/ui-live-status/`

| Key                   | Target      |
| --------------------- | ----------- |
| `./ui/ui-live-status` | `index.tsx` |

### `components/ui-shell-content/`

| Key                     | Target      |
| ----------------------- | ----------- |
| `./ui/ui-shell-content` | `index.tsx` |

### `components/ui-typography/`

| Key                  | Target      |
| -------------------- | ----------- |
| `./ui/ui-typography` | `index.tsx` |

### `config/`

| Key            | Target   |
| -------------- | -------- |
| `./config/zod` | `zod.ts` |

### `config/env/`

| Key             | Target       |
| --------------- | ------------ |
| `./env`         | `index.ts`   |
| `./env/raw-env` | `raw-env.ts` |

### `config/runtime-config/`

| Key                                     | Target                    |
| --------------------------------------- | ------------------------- |
| `./runtime-config`                      | `app-config-source.ts`    |
| `./runtime-config/di`                   | `di.ts`                   |
| `./runtime-config/feature-flag-service` | `feature-flag-service.ts` |
| `./runtime-config/remote-path-cases`    | `remote-path-cases.json`  |
| `./runtime-config/tokens`               | `tokens.ts`               |

### `features/connectivity/`

| Key                                           | Target                                  |
| --------------------------------------------- | --------------------------------------- |
| `./connectivity`                              | `stores/use-connectivity-store.ts`      |
| `./connectivity/browser-connectivity-adapter` | `utils/browser-connectivity-adapter.ts` |
| `./connectivity/types`                        | `types/index.ts`                        |

### `features/notification-outlet/`

| Key                                           | Target                                     |
| --------------------------------------------- | ------------------------------------------ |
| `./hooks/use-notifications`                   | `hooks/use-notifications.ts`               |
| `./notifications`                             | `stores/use-notification-outlet-store.ts`  |
| `./notifications/notification-outlet-actions` | `stores/notification-outlet-actions.ts`    |
| `./notifications/notification-values-adapter` | `utils/notification-values-adapter.ts`     |
| `./notifications/types`                       | `types/index.ts`                           |
| `./ui/notification-outlet`                    | `components/notification-outlet/index.tsx` |

### `features/session/`

| Key                                     | Target                                 |
| --------------------------------------- | -------------------------------------- |
| `./session`                             | `stores/session-store.ts`              |
| `./session/sandbox-demo-restore-source` | `utils/sandbox-demo-restore-source.ts` |
| `./session/types`                       | `types/index.ts`                       |
| `./session/use-session-redirect-state`  | `hooks/use-session-redirect-state.ts`  |
| `./session/use-session-refresh`         | `hooks/use-session-refresh.ts`         |
| `./session/use-session-token`           | `hooks/use-session-token.ts`           |
| `./session/use-sign-out`                | `hooks/use-sign-out.ts`                |

### `hooks/`

| Key                          | Target                  |
| ---------------------------- | ----------------------- |
| `./di`                       | `use-service.ts`        |
| `./hooks/use-arrival-focus`  | `use-arrival-focus.ts`  |
| `./hooks/use-focus-on-mount` | `use-focus-on-mount.ts` |
| `./hooks/use-page-title`     | `use-page-title.ts`     |

### `lib/api-errors/`

| Key            | Target     |
| -------------- | ---------- |
| `./api-errors` | `index.ts` |

### `lib/di/`

| Key              | Target                  |
| ---------------- | ----------------------- |
| `./di/container` | `container-provider.ts` |

### `lib/error-handling/`

| Key                       | Target      |
| ------------------------- | ----------- |
| `./error-handling`        | `index.ts`  |
| `./error-handling/di`     | `di.ts`     |
| `./error-handling/tokens` | `tokens.ts` |

### `lib/error-reporting/`

| Key                    | Target     |
| ---------------------- | ---------- |
| `./error-reporting`    | `index.ts` |
| `./error-reporting/di` | `di.ts`    |

### `lib/https-client/`

| Key                                     | Target                      |
| --------------------------------------- | --------------------------- |
| `./https-client`                        | `tokens.ts`                 |
| `./https-client/deadline-fetch-adapter` | `deadline-fetch-adapter.ts` |
| `./https-client/di`                     | `di.ts`                     |
| `./https-client/http-error`             | `http-error.ts`             |
| `./https-client/http-error-guard`       | `http-error-guard.ts`       |

### `lib/locale-catalog/`

| Key                | Target                   |
| ------------------ | ------------------------ |
| `./locale-catalog` | `lazy-catalog-loader.ts` |

### `lib/locale-formatter/`

| Key                     | Target                     |
| ----------------------- | -------------------------- |
| `./locale`              | `locale-formatter-core.ts` |
| `./locale-formatter/di` | `di.ts`                    |

### `lib/observability/`

| Key                                       | Target                       |
| ----------------------------------------- | ---------------------------- |
| `./observability`                         | `observability-core.ts`      |
| `./observability/correlation-id-provider` | `correlation-id-provider.ts` |
| `./observability/di`                      | `di.ts`                      |
| `./observability/pii-scrubber`            | `pii-scrubber.ts`            |
| `./observability/session-correlation`     | `session-correlation.ts`     |
| `./observability/tokens`                  | `tokens.ts`                  |
| `./observability/unseen-failure-reporter` | `unseen-failure-reporter.ts` |

### `lib/reliability/`

| Key                                        | Target                          |
| ------------------------------------------ | ------------------------------- |
| `./reliability`                            | `chunk-retry-loader.ts`         |
| `./reliability/font-face-loader`           | `font-face-loader.ts`           |
| `./reliability/page-reload-navigator`      | `page-reload-navigator.ts`      |
| `./reliability/post-load-prefetcher`       | `post-load-prefetcher.ts`       |
| `./reliability/recovery-strategy-detector` | `recovery-strategy-detector.ts` |
| `./reliability/reload-once-guard`          | `reload-once-guard.ts`          |
| `./reliability/reloading-chunk-loader`     | `reloading-chunk-loader.ts`     |
| `./reliability/remote-load-error`          | `remote-load-error.ts`          |
| `./reliability/request-deadline-factory`   | `request-deadline-factory.ts`   |

### `lib/resilience/`

| Key               | Target                     |
| ----------------- | -------------------------- |
| `./resilience`    | `request-retry-service.ts` |
| `./resilience/di` | `di.ts`                    |

### `lib/routing/`

| Key        | Target     |
| ---------- | ---------- |
| `./routes` | `index.ts` |

### `lib/security-events/`

| Key                        | Target                   |
| -------------------------- | ------------------------ |
| `./security-events`        | `security-event-core.ts` |
| `./security-events/di`     | `di.ts`                  |
| `./security-events/tokens` | `tokens.ts`              |

### `lib/theme/`

| Key                                 | Target                      |
| ----------------------------------- | --------------------------- |
| `./ui/theme`                        | `theme.ts`                  |
| `./ui/theme/colors`                 | `colors.ts`                 |
| `./ui/theme/focus-ring`             | `focus-ring.ts`             |
| `./ui/theme/mui-theme-shell-loader` | `mui-theme-shell-loader.ts` |
| `./ui/theme/themed-chunk-loader`    | `themed-chunk-loader.ts`    |

### `types/di/`

| Key          | Target     |
| ------------ | ---------- |
| `./di/types` | `index.ts` |

### `types/error-parsing/`

| Key                     | Target     |
| ----------------------- | ---------- |
| `./error-parsing/types` | `index.ts` |

### `types/https-client/`

| Key                    | Target     |
| ---------------------- | ---------- |
| `./https-client/types` | `index.ts` |

### `types/observability/`

| Key                     | Target     |
| ----------------------- | ---------- |
| `./observability/types` | `index.ts` |

### `types/reliability/`

| Key                   | Target     |
| --------------------- | ---------- |
| `./reliability/types` | `index.ts` |

### `types/runtime-config/`

| Key                      | Target     |
| ------------------------ | ---------- |
| `./runtime-config/types` | `index.ts` |

### `types/security-events/`

| Key                       | Target     |
| ------------------------- | ---------- |
| `./security-events/types` | `index.ts` |

### `types/theme/`

| Key                | Target     |
| ------------------ | ---------- |
| `./ui/theme/types` | `index.ts` |

### `utils/error-parsing/`

| Key                                    | Target                    |
| -------------------------------------- | ------------------------- |
| `./error-parsing/abort-error-detector` | `abort-error-detector.ts` |
| `./error-parsing/di`                   | `di.ts`                   |
| `./error-parsing/tokens`               | `tokens.ts`               |

### `utils/live-region/`

| Key                              | Target                |
| -------------------------------- | --------------------- |
| `./live-region/alternating-mark` | `alternating-mark.ts` |
