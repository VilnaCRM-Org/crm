# `@vilnacrm/platform-module` staging folder

This folder is a **staging area only** (#419, ADR-008, phase A of RP-6). It collects the shared
infrastructure that the shell and the user module both use, under the package name
`@vilnacrm/platform-module`, so that every import already reads the way it will once crm installs the
real package. crm never packs, versions for release or publishes this folder: Story 8.1 extracts it
with its history into `VilnaCRM-Org/platform-module`, and Story 8.5 deletes it and switches crm to the
installed package. platform-module releases start at `1.0.0` (Story 8.2); the `0.0.0` version in
`package.json` here is never released.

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
`establish`, `end` and `seed`. `./session/use-session-token` is the React hook over it and
`./session/types` the type-only barrel. `src/index.tsx` seeds it once before the first render with
`sessionStore.seed(sessionSeedSource.read())`; the seed source and the preloaded-token seam stay in
the shell (`src/config/env/`), so nothing in this folder can read the seed.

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
