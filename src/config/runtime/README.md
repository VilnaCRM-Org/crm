# Runtime configuration (`@/config/runtime`)

Deployment-time configuration that an administrator can change **without a rebuild**, plus the
typed feature-flag service that reads it (issue #145).

`@/config/env` (issue #112) is the **build-time** layer: `REACT_APP_*` values are inlined into the
JS bundle by RSBuild, so changing one requires a new build. This module is the **runtime** layer:
its values live in the HTML shell, which the production container rewrites at start-up. Build-time
values remain as defaults; runtime values win.

## Where the configuration lives

The configuration is an inline JSON block in the HTML shell, `public/index.html`:

```json
{ "flags": { "broadcastEvents": false } }
```

One feature flag is declared today, `broadcastEvents`, off by default (see
`docs/feature-flags.md`, "Current flags").

It is carried by a `script` element with `id="app-runtime-config"` and
`type="application/json"` — a data block, not executable code, so it stays valid under a strict
Content-Security-Policy without a nonce.

`serve.json` already sends `Cache-Control: no-cache` for `/` and `/index.html`, so a redeploy is
never served from a stale cache.

### In the cluster: a mounted script

The cluster image runs a static server with a read-only root and has no entrypoint, so nothing can
rewrite the shell there. The chart mounts one generated script at `/runtime-config.js`, and the
shell loads it with `defer`, after the block and before the bundle. The script replaces the text of
the block:

```js
document.getElementById('app-runtime-config').textContent = '{"apiBaseUrl":"https://…","flags":{}}';
```

The image does not hold the file, and its block carries
`data-required="apiBaseUrl graphqlUrl notificationEventsUrl"`. `appConfigGuard` refuses to start
the app when one of these is absent or is not an `http(s)` URL, so a missing mount shows the
error page and never the addresses of the local mocks. Every other stack serves the empty
`public/runtime-config.js`. See [`docs/serving.md`](../../../docs/serving.md).

### Why inline and not a fetched `app-config.json`

The auth pages are gated by a Lighthouse mobile performance floor that has no headroom
(`lighthouse/lighthouserc.mobile.js`). A separate config request is **not** discoverable by the
preload scanner — it can only start after `index.js` executes — so awaiting it before
`root.render()` serializes a full round trip onto FCP and LCP. An inline block costs zero
requests and zero added latency, and it is read synchronously, which also keeps the module-eval
router construction in `src/routes/routes.tsx` working unchanged.

## Why two layers

Same reasoning as `@/config/env`, and measured on this codebase before choosing:

| File                   | Deps  | Reads          | Use it from                            |
| ---------------------- | ----- | -------------- | -------------------------------------- |
| `app-config-source.ts` | none  | lazy, memoized | paint path / any zod-free code         |
| `app-config-guard.ts`  | none  | when called    | `src/index.tsx`, before the render     |
| `app-config.ts`        | `zod` | once, frozen   | container-resolved code wanting typing |
| `app-config-schema.ts` | `zod` | —              | the zod contract (constraints)         |
| `types/*.ts`           | none  | —              | the hand-authored interfaces           |
| `flags/*.ts`           | below | on demand      | `feature-flag-service.ts` and `di.ts`  |

Importing `zod` from the boot path was measured against a production build: the eager entrypoint
grows from 373 kB to 436 kB raw (+62 kB) with `zod`, or to 418 kB (+45 kB) with `zod/mini`,
against a hard 470 kB `raw.maxInitialEntrypointBytes` budget. Both fit the byte budget, but the
extra parse and evaluation work lands on the critical path that the 0.84 mobile floor cannot
absorb. So the split mirrors `raw-env.ts` / `env.ts` exactly.

- **`appConfigSource`** (`@/config/runtime/app-config-source`) — dependency-free singleton and the
  only place that touches the DOM block. It memoizes on the block's text, so repeated reads are
  free and a test that rewrites the block is picked up. Import it **directly** on the paint path.
- **`appConfig`** (`@/config/runtime/app-config`) — validates the same raw block, received
  through `appConfigSource.validated`, against the zod schema **once** at module load, freezes it,
  and **fails fast** with an aggregated (`z.prettifyError`) message. It is registered as
  `RUNTIME_TOKENS.AppConfig` and injected into `GraphQLUrl`, which lives behind the dynamic-import
  DI composition root — so `zod` never reaches the auth paint path.

The `AppConfigValues` interface is hand-authored rather than `z.infer`, because a `types/` file
may not import the runtime schema (dependency-cruiser `type-files-no-runtime-imports`, issue #88).
The `private readonly values: AppConfigValues` assignment in `app-config.ts` is the compile-time
check that the two stay in sync.

## Where invalid configuration is caught

Fail-fast happens at the earliest point that can act on it, not only in the browser:

1. **Container start** — `scripts/docker-entrypoint.sh` runs `scripts/render-app-config.js`,
   which rejects a non-`http(s)` URL, a flag value that is not exactly `true`/`false`, and an
   `APP_CONFIG_FLAG_*` variable naming a flag that does not exist. The entrypoint exits non-zero,
   so a misconfigured deployment never starts serving.
2. **Browser boot** — `src/index.tsx` calls `appConfigSource.load()` before rendering the app, so
   a malformed or non-object JSON block raises a named error that is reported and rendered through
   the shell's `ErrorFallback` instead of silently degrading to defaults. In the cluster image
   `appConfigGuard.assertComplete()` then requires the three addresses.
3. **Container-resolved code** — `appConfig` validates the same raw block, received through
   `appConfigSource.validated`, against the zod schema when the DI graph loads, and
   `tests/unit/config/runtime/app-config-defaults.test.ts` validates the **committed** block in
   `public/index.html` against the schema, so the shipped default cannot drift from the contract.

## Settings

| Key                     | Environment variable                 | Falls back to           |
| ----------------------- | ------------------------------------ | ----------------------- |
| `apiBaseUrl`            | `APP_CONFIG_API_BASE_URL`            | `REACT_APP_MOCKOON_URL` |
| `graphqlUrl`            | `APP_CONFIG_GRAPHQL_URL`             | `REACT_APP_GRAPHQL_URL` |
| `notificationEventsUrl` | `APP_CONFIG_NOTIFICATION_EVENTS_URL` | none (no stream)        |
| `flagsEndpoint`         | `APP_CONFIG_FLAGS_ENDPOINT`          | none (relay off)        |
| `flags.<name>`          | `APP_CONFIG_FLAG_<UPPER_SNAKE_NAME>` | the declared default    |

`graphqlUrl` is injected into `GraphQLUrl` (the Apollo endpoint). Behind the public API gateway it
must be `<apiBaseUrl>/api/graphql`, the only GraphQL path the gateway routes. GraphQL requests carry
the token in `Authorization` and never include credentials
(`tests/unit/tooling/api-gateway-contract.test.ts`). Flags are read
through `featureFlagService`. `apiBaseUrl` is read by `UserServiceApiUrl` (`src/utils/user-service-api-url.ts`),
the base of user-service's REST paths; the one REST caller today is the social link start,
`POST /api/social-identities/{provider}/link`, because user-service has no GraphQL link start. A
trailing slash is dropped and `/api/…` is appended, so the value is the user-service origin, with a
path prefix only when the API is served under one. Without it the build-time
`REACT_APP_MOCKOON_URL` applies, and a production build with neither refuses to resolve. The
container entrypoint adds its origin to the CSP `connect-src`.

The same `apiBaseUrl` also bases the profile-photo upload, `POST /api/users/{id}/avatar`
(multipart, PR #416 story S8), and its origin is added to the CSP `img-src` as well, because
user-service answers `avatarUrl` on that origin when it keeps the photos itself.

`APP_CONFIG_AVATAR_ORIGIN` is not an `app-config` key and nothing in the browser reads it. When
profile photos are served from another origin (a CDN or an object store), the container entrypoint
adds that origin to `img-src` and refuses to start on a value that is not an absolute `http(s)` URL.
It is empty by default. The chart sets the same thing as `runtimeConfig.avatarOrigin`: in test and
prod it is the host of the photo links of user-service.

`notificationEventsUrl` is read by the notifications shell slot (`useBroadcastEvents`) and is off
by default: while it is absent, or while the flag `broadcastEvents` is off
([`docs/feature-flags.md`](../../../docs/feature-flags.md#broadcastevents)), no stream is opened.
While the flag is on and it names notification-service, each
protected page keeps one server-sent-events stream open: the GraphQL subscription `events` on
`/api/graphql` of that origin, for broadcast events only
([ADR-004](../../../docs/adr/004-notification-service-graphql-only.md)). The named service must
serve that subscription (notification-service ADR 0021). A service on another origin must list the
CRM's origin in its `CORS_ALLOWED_ORIGINS`; unset, it sends no CORS header and the browser cannot
read the stream. When the request fails (no CORS header, an answer other than 200 such as a 503, a
response that is not an event stream, or a network fault), the bell stays quiet and the browser does
not reveal which one failed. The page then retries after a jittered delay: each wait is a random
point between half of and the full ceiling, and the ceiling doubles from 1 s up to 30 s and resets
once a stream opens. After a cut of a stream that was open, the browser first reconnects once by
itself, at a delay the user agent chooses. A service that accepts the stream and answers the
subscription with a GraphQL error result (a non-empty `errors` and no `data.events`) is a refusal,
not a failure: the page closes the stream, never retries it, and reports it once as
`app-shell:notifications-subscription` (a `BroadcastRefusalSignal`; see
[Broadcast events](../../modules/user/features/notifications/README.md#broadcast-events)).
A service that serves `/api/graphql` but whose schema has no `events` subscription answers with
such an error result (a document error); when its error has no token-shaped `extensions.code`
(letters, digits, `_`, `.` and `-`, at most 64 characters), it is reported with the code
`document_error`, and it is not retried either.

Each open tab holds one stream, so the origin should be served over HTTP/2: at most six HTTP/1.1
connections per origin are shared by all tabs. The stream sends no token, no user id and no
cross-origin credentials (`withCredentials` stays off). A stream served from the app's own origin
still carries that origin's cookies, as any same-origin request does. An event carries a code and
an optional object of string values; the page keeps every entry as an i18n replacement without
checking it against the catalog key, so the service contract, not the page, keeps those values free
of personal data and free text. An accepted event stays in the in-memory history only: nothing is
persisted. The container entrypoint adds the setting's
origin to the CSP `connect-src`. The setting has no build-time default, so a malformed value reads
as absent in the browser and aborts the container start. It names an origin: the request path is
always `/api/graphql`, so a path prefix in the value is dropped.

`graphqlUrl` falls back to the build-time variable its consumer already read before this module
existed, so existing deployments behave exactly as before until an `APP_CONFIG_*` value is
supplied.

A runtime URL that is not an absolute `http(s)` URL is treated as absent by the paint-path reader,
so a malformed value falls back to the build-time default instead of reaching `fetch`. The zod
layer rejects it outright (`z.url({ protocol: /^https?$/ })`), matching what the container
entrypoint enforces. All three validators accept the same set, including single-label Docker
hostnames such as `http://prod:3001` — note `z.httpUrl()` would **not**, because it additionally
requires a dotted hostname, which would let a value pass container start and then fail in the
browser.

**Not covered:** `mainLanguage` / `fallbackLanguage` stay build-time. `src/i18n.js` initializes
i18next at module evaluation and is CommonJS, and `src/config/i18n-config.js` is `require`d by
node tooling without a TypeScript loader, so making the language runtime-configurable is a
restructuring of the i18n boot path rather than a config change. Tracked separately.

## Feature flags

`featureFlagService` (`@/config/runtime/feature-flag-service`) is a container-free class exported
as a module singleton and registered as `RUNTIME_TOKENS.FeatureFlagService`, mirroring the
observability render-path leaves (issue #115). Registering the instance as a value is what lets
container-resolved classes inject it instead of value-importing it (issue #130), while the auth
paint path can still read a flag without loading tsyringe.

React components read a flag through `useFeatureFlag(name)` (`@/hooks/use-feature-flag`).
The flag name is a `FeatureFlag` union member, so a typo is a compile error. Flag lifecycle —
introduce, roll out, remove — is documented in `docs/feature-flags.md`.

`flagsEndpoint` names an optional flag relay and is set nowhere today. `flagRelaySource`
(`flags/flag-relay-source.ts`) has no SDK dependency. Only when the setting is present does it load
`flags/flag-relay-client.ts`, the one module that imports OpenFeature, through a dynamic import, so
the main bundle does not grow. `di.ts` starts it when the DI graph loads (without a session,
usually at the first submit), and does not wait for it. `flags/flag-targeting-key-source.ts` holds
the random key of the session. The precedence, the latch, `waitForFlag` and the open work are in
[`docs/feature-flags.md`](../../../docs/feature-flags.md#the-flag-relay).

## Adding a setting

1. Add the key to the JSON block in `public/index.html` (this block is the source of truth for
   which flags exist — `render-app-config.js` rejects any flag it does not find there).
2. Add the field to `app-config-schema.ts` and to the matching interface in `types/`.
3. For a flag: add the name to the `FeatureFlag` union in `types/feature-flag.ts` and to
   `FEATURE_FLAG_DEFAULTS` in `feature-flag-service.ts`.
4. For a URL setting: add the `APP_CONFIG_*` variable to `URL_SETTINGS` in
   `scripts/render-app-config.js`, and add the key to `requiredRuntimeConfig` in
   `config/serving-policy.json` when the cluster cannot run without it. An optional one is excepted
   by name in `tests/unit/tooling/serving-image.test.ts`.
5. Declare the environment variable in the tracked `.env.example` and in your local `.env`
   (`make check-env-sync`), and pass it through the `prod` service in `docker-compose.test.yml`.
6. Read it through `appConfigSource` (paint path) or `appConfig` (container-resolved code) — never
   from the DOM directly.
