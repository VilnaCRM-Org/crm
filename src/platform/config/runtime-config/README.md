# Runtime configuration (`@vilnacrm/platform-module/runtime-config`)

Deployment-time configuration that an administrator can change **without a rebuild**, plus the
typed feature-flag service that reads it (issue #145).

`@vilnacrm/platform-module/env` (issue #112) is the **build-time** layer: `REACT_APP_*` values are
inlined into the JS bundle by RSBuild, so changing one requires a new build. This module is the
**runtime** layer: its values live in the HTML shell, which the production container rewrites at
start-up. Build-time values remain as defaults; runtime values win.

## Where the configuration lives

The configuration is an inline JSON block in the HTML shell, `public/index.html`:

```json
{ "flags": {} }
```

No feature flag is declared today, so the committed `flags` object is empty (see
`docs/feature-flags.md`, "Current flags").

It is carried by a `script` element with `id="app-runtime-config"` and
`type="application/json"` — a data block, not executable code, so it stays valid under a strict
Content-Security-Policy without a nonce.

`serve.json` already sends `Cache-Control: no-cache` for `/` and `/index.html`, so a redeploy is
never served from a stale cache.

### Why inline and not a fetched `app-config.json`

The auth pages are gated by a Lighthouse mobile performance floor that has no headroom
(`lighthouse/lighthouserc.mobile.js`). A separate config request is **not** discoverable by the
preload scanner — it can only start after `index.js` executes — so awaiting it before
`root.render()` serializes a full round trip onto FCP and LCP. An inline block costs zero
requests and zero added latency, and it is read synchronously, which also keeps the module-eval
router construction in `src/routes/routes.tsx` working unchanged.

## Why two layers

Same reasoning as `@vilnacrm/platform-module/env`, and measured on this codebase before choosing:

| File                              | Deps  | Reads          | Use it from                    |
| --------------------------------- | ----- | -------------- | ------------------------------ |
| `app-config-source.ts`            | none  | lazy, memoized | paint path / any zod-free code |
| `app-config.ts`                   | `zod` | once, frozen   | typed container-resolved code  |
| `app-config-schema.ts`            | `zod` | —              | the zod contract (constraints) |
| `../../types/runtime-config/*.ts` | none  | —              | the hand-authored interfaces   |

The first three live in this folder; the interfaces live in
[`src/platform/types/runtime-config/`](../../types/runtime-config/index.ts).

Importing `zod` from the boot path was measured against a production build: the eager entrypoint
grows from 373 kB to 436 kB raw (+62 kB) with `zod`, or to 418 kB (+45 kB) with `zod/mini`,
against a hard 470 kB `raw.maxInitialEntrypointBytes` budget. Both fit the byte budget, but the
extra parse and evaluation work lands on the critical path that the 0.84 mobile floor cannot
absorb. So the split mirrors `../env/raw-env.ts` / `../env/env.ts` exactly.

- **`appConfigSource`** (`@vilnacrm/platform-module/runtime-config`) — dependency-free singleton and
  the only place that touches the DOM block. It memoizes on the block's text, so repeated reads are
  free and a test that rewrites the block is picked up. Import it **directly** on the paint path.
- **`appConfig`** (`app-config.ts` in this folder) — validates the same raw block, received
  through `appConfigSource.validated`, against the zod schema **once** at module load, freezes it,
  and **fails fast** with an aggregated (`z.prettifyError`) message. No export key serves the file:
  the registrar behind `@vilnacrm/platform-module/runtime-config/di` registers it as
  `RUNTIME_TOKENS.AppConfig` (`@vilnacrm/platform-module/runtime-config/tokens`), and consumers
  inject it through that token, typed as `AppConfigReader`. It is injected into `GraphQLUrl` and
  `UserServiceApiUrl`, which live behind the dynamic-import DI composition root — so `zod` never
  reaches the auth paint path.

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
   the shell's `ErrorFallback` instead of silently degrading to defaults.
3. **Container-resolved code** — `appConfig` validates the same raw block, received through
   `appConfigSource.validated`, against the zod schema when the DI graph loads, and
   `tests/unit/tooling/runtime-config-defaults.test.ts` validates the **committed** block in
   `public/index.html` against the schema, so the shipped default cannot drift from the contract.

## Settings

| Key                     | Environment variable                 | Falls back to           |
| ----------------------- | ------------------------------------ | ----------------------- |
| `apiBaseUrl`            | `APP_CONFIG_API_BASE_URL`            | `REACT_APP_MOCKOON_URL` |
| `graphqlUrl`            | `APP_CONFIG_GRAPHQL_URL`             | `REACT_APP_GRAPHQL_URL` |
| `notificationEventsUrl` | `APP_CONFIG_NOTIFICATION_EVENTS_URL` | none (no stream)        |
| `flags.<name>`          | `APP_CONFIG_FLAG_<UPPER_SNAKE_NAME>` | the declared default    |

`graphqlUrl` is injected into `GraphQLUrl` (the Apollo endpoint), and flags are read through
`featureFlagService`. `apiBaseUrl` is read by `UserServiceApiUrl`
(`src/modules/user/lib/user-service/user-service-api-url.ts`), the base of user-service's REST
paths; the one REST caller today is the social link start,
`POST /api/social-identities/{provider}/link`, because user-service has no GraphQL link start. A
trailing slash is dropped and `/api/…` is appended, so the value is the user-service origin, with a
path prefix only when the API is served under one. Without it the build-time
`REACT_APP_MOCKOON_URL` applies, and a production build with neither refuses to resolve. The
container entrypoint adds its origin to the CSP `connect-src`.

The same `apiBaseUrl` also bases the profile-photo upload, `POST /api/users/{id}/avatar`
(multipart, PR #416 story S8), and its origin is added to the CSP `img-src` as well, because
user-service answers `avatarUrl` on that origin.

`APP_CONFIG_AVATAR_ORIGIN` is not an `app-config` key and nothing in the browser reads it. When
profile photos are served from another origin (a CDN or an object store), the container entrypoint
adds that origin to `img-src` and refuses to start on a value that is not an absolute `http(s)` URL.
It is empty by default.

`notificationEventsUrl` is read by the notifications shell slot (`useBroadcastEvents`) and is off
by default: while it is absent no stream is opened. While it names notification-service, each
protected page keeps one server-sent-events stream open: the GraphQL subscription `events` on
`/api/graphql` of that origin, for broadcast events only
([ADR-004](https://github.com/VilnaCRM-Org/crm/blob/main/docs/adr/004-notification-service-graphql-only.md)).
The named service must serve that subscription (notification-service ADR 0021). A service on another
origin must list the CRM's origin in its `CORS_ALLOWED_ORIGINS`; unset, it sends no CORS header and
the browser cannot read the stream. When the request fails (no CORS header, an answer other than 200
such as a 503, a response that is not an event stream, or a network fault), the bell stays quiet and
the browser does not reveal which one failed. The page then retries after a jittered delay: each
wait is a random point between half of and the full ceiling, and the ceiling doubles from 1 s up to
30 s and resets once a stream opens. After a cut of a stream that was open, the browser first
reconnects once by itself, at a delay the user agent chooses. A service that accepts the stream and
answers the subscription with a GraphQL error result (a non-empty `errors` and no `data.events`) is
a refusal, not a failure: the page closes the stream, never retries it, and reports it once as
`app-shell:notifications-subscription` (a `BroadcastRefusalSignal`; see [Broadcast
events](https://github.com/VilnaCRM-Org/crm/blob/main/src/modules/notifications/features/notifications/README.md#broadcast-events)).
A service that serves `/api/graphql` but whose schema has no `events` subscription answers with such
an error result (a document error); when its error has no token-shaped `extensions.code` (letters,
digits, `_`, `.` and `-`, at most 64 characters), it is reported with the code `document_error`, and
it is not retried either.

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

## Remote manifest paths

`remotes.user` is the path of the user remote's federation manifest,
`/remotes/user/<version>/mf-manifest.json`. It is optional: a block with no `remotes` is valid, and
the schema rejects any other remote name. Both layers check the value against one rule in
`app-config-value-guard.ts` (`AppConfigValueGuard.isRemotePath`): the path starts with
`/remotes/<name>/`, ends with `/mf-manifest.json`, and holds only a version between them, so an
absolute or protocol-relative URL, another prefix or remote, a `..` segment, a query, a fragment,
a double slash and a missing version all fail. The version splits on `-`: its first part is
exactly three dot-separated numbers, and every later part is dot-separated letters and digits, so
`0.3.0-gabc1234`, `1.2.3-rc.1` and `2.0.0-beta-2.1` pass while `latest`, `v1.0.0`, `1.x.0`,
`1.0.0.0` and `1.0.0-rc_1` fail. Each segment is tested by its own anchored pattern, so no pattern
nests a quantifier. `appConfigSource.remotePath('user')` returns
the path unchanged or `undefined`; `appConfig` fails fast on an invalid one.

The accepted and rejected rows live in one table, `remote-path-cases.json`, served as
`@vilnacrm/platform-module/runtime-config/remote-path-cases`, so the tests of the renderer that
writes the setting at container start (Story 3.2 of #419) and those of the remote read the same rows
as the tests here. Nothing reads the table at run time.

## Feature flags

`featureFlagService` (`@vilnacrm/platform-module/runtime-config/feature-flag-service`) is a
container-free class exported as a module singleton and registered as
`RUNTIME_TOKENS.FeatureFlagService`, mirroring the observability render-path leaves (issue #115).
Registering the instance as a value is what lets container-resolved classes inject it instead of
value-importing it (issue #130), while the auth paint path can still read a flag without loading
tsyringe.

React components read a flag through crm's `useFeatureFlag(name)` (`src/hooks/use-feature-flag.ts`).
The flag name is a `FeatureFlag` union member, so a typo is a compile error. Flag lifecycle —
introduce, roll out, remove — is documented in `docs/feature-flags.md`.

## Adding a setting

1. Add the key to the JSON block in `public/index.html` (this block is the source of truth for
   which flags exist — `render-app-config.js` rejects any flag it does not find there).
2. Add the field to `app-config-schema.ts` and to the matching interface in
   [`../../types/runtime-config/app-config.ts`](../../types/runtime-config/app-config.ts).
3. For a flag: add the name to the `FeatureFlag` union in
   [`../../types/runtime-config/feature-flag.ts`](../../types/runtime-config/feature-flag.ts) and to
   `FEATURE_FLAG_DEFAULTS` in `feature-flag-service.ts`.
4. For a URL setting: add the `APP_CONFIG_*` variable to `URL_SETTINGS` in
   `scripts/render-app-config.js`.
5. Declare the environment variable in the tracked `.env.example` and in your local `.env`
   (crm's `check-env-sync` target checks the pair), and pass it through the `prod` service in
   `docker-compose.test.yml`.
6. Read it through `appConfigSource` (paint path) or an `AppConfigReader` injected as
   `RUNTIME_TOKENS.AppConfig` (container-resolved code) — never from the DOM directly.
