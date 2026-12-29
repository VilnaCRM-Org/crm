# Security policy

This repository is the template every VilnaCRM microservice frontend is derived from, so a flaw
here is a flaw in every service that copied it. Report it privately through the channel below and
expect the response targets that follow.

## Supported versions

| Version              | Supported                                                |
| -------------------- | -------------------------------------------------------- |
| `main`               | Yes — every fix lands here first                         |
| The highest `v*` tag | Yes — the release `autorelease.yml` last cut from `main` |
| Older tags           | No — move to the latest tag                              |
| Downstream services  | Each tracks its own copy; a fix here does not reach it   |

`main` is the only branch that receives fixes, and the release workflow tags it directly, so the
highest `v*` tag is always a snapshot of `main` and nothing is ever backported. A microservice
built from this template owns the copy it took: a fix landing here reaches it only when it is
ported, and a flaw in service-specific code is reported to that service's repository. A flaw in
the template itself — the shared shell, the workflows, the images — belongs here even when it was
found downstream.

## Reporting a vulnerability

Use GitHub private vulnerability reporting:
[open a draft advisory](https://github.com/VilnaCRM-Org/crm/security/advisories/new). It is the
only reporting channel. There is no security mailing address and no bug bounty, and neither is
promised here, so a report never waits on a mailbox nobody reads.

Never open a public issue, pull request, or discussion for a suspected vulnerability, and never
describe one in a commit message: the repository is public, and an exploit path on the issue
tracker is disclosed before anyone can act on it. A private report that turns out not to be a
vulnerability is moved to a public issue with the reporter's agreement.

A useful report names the affected surface (a path under `src/`, a workflow, the Docker image, a
generated artifact), the commit or tag it was observed on, the steps that reproduce it, and the
impact the reporter believes it has. A proof of concept is welcome; a working exploit against a
deployed VilnaCRM environment is not — stop at demonstrating the flaw.

## Response targets

| Stage               | Target                               |
| ------------------- | ------------------------------------ |
| Acknowledgement     | Within 3 business days of the report |
| Triage and severity | Within 7 days of the report          |
| Fix — critical      | Within 14 days of triage             |
| Fix — high          | Within 30 days of triage             |
| Fix — medium        | Within 90 days of triage             |
| Fix — low           | In the next release                  |

These are targets, not guarantees: the repository is maintained by a small team with no dedicated
security function. Severity follows the CVSS base score the advisory form computes, adjusted for
the exposure this codebase actually has — a finding in a development-only dependency that no
production artifact ships is rated by that reduced exposure, and "Automated controls" below is
how that is established. The reporter is kept informed in the advisory thread and credited in
the published advisory unless they ask otherwise.

## Scope

In scope:

- the source under `src/`, `scripts/`, `config/`, `docker/`, and the root configuration files
- the workflows under `.github/workflows/`, including the actions, tokens, and permissions they use
- the images built from `Dockerfile` and `Mockoon.Dockerfile`, and the compose files that run them
- the generated artifacts — `src/api/generated/`, `src/i18n/localization.json`, the SBOMs — and
  the generators that produce them

Out of scope, with where to report instead:

- the upstream `user-service` API, whose OpenAPI and GraphQL contracts this repository only pins
  and validates — report to
  [VilnaCRM-Org/user-service](https://github.com/VilnaCRM-Org/user-service)
- the third-party services the pipeline uses (GitHub, Sentry, Codecov, Mockoon, OpenSSF) — report
  to the vendor
- downstream forks and the microservices derived from this template — report to that repository,
  unless the flaw is in code it inherited unchanged
- a vulnerability in a development-only dependency that no production artifact ships — it is
  tracked by the weekly full-tree audit below, not disclosed as an advisory
- signing in to a pull-request sandbox with the published demo credentials
  (`demo@vilnacrm.com` / `Demo1234`, issue #309) — they are public by design, and a sandbox is an
  S3 website with no backend and no data. Making them sign anyone in on any other host, or
  restoring a demo session there, **is** in scope: the demo login ships in the production bundle
  and must stay inert off `sandbox-crm-*` S3 website hosts
  (`src/config/env/sandbox-demo-session-provider.ts`)

## Automated controls

Every control below already runs, except the one entry marked **(pending)**; no other control
is planned. Each one runs in CI and, unless noted, locally through the same `make` target, so a
scanner result can be reproduced without opening a pull request. The complete workflow inventory
is in [README.md](README.md#ci-checks).

- **CodeQL, `security-extended` suite** —
  [`security-testing.yml`](.github/workflows/security-testing.yml), on every pull request, on
  push to `main` (the baseline the pull-request diff needs), and weekly. Findings block a merge
  only through the code-scanning ruleset recorded in
  [`docs/governance/branch-protection.md`](docs/governance/branch-protection.md), which is still
  a pending maintainer action.
- **Preloaded-auth seed gate** — the same workflow, pull requests only;
  `make check-auth-seed-gate`. Proves against the emitted bundle that the test-only auth seam is
  compiled out of the deployable image.
- **Browser security headers** — the same workflow, pull requests only;
  `make check-security-headers`. Boots the deployable `production` image and asserts every
  header of the baseline below on its responses; `make lint-security-headers`, part of
  `make lint`, fails when `serve.json` drifts from the policy that generates it. See
  [Browser security headers (issue #113)](#browser-security-headers-issue-113).
- **Secret scan** — [`supply-chain-security.yml`](.github/workflows/supply-chain-security.yml),
  pull requests and weekly; `make scan-secrets`. gitleaks over the full git history, followed by
  a positive control that seeds a synthetic AWS key id and fails unless the scanner detects it, so
  a misconfigured scanner cannot pass vacuously. The two allowlists in `.gitleaks.toml` — the
  upstream documentation examples inside the generated OpenAPI artifact and the sha256 checksum
  line in `Mockoon.Dockerfile` — are pinned by `tests/unit/tooling/supply-chain-gates.test.ts`.
- **Dependency scan** — the same workflow; `make scan-dependencies`. Trivy over the production
  dependency closure of `bun.lock`; a fixable HIGH or CRITICAL advisory fails the build.
  `devDependencies` are excluded on purpose: they never reach the deployable artifact, and the
  weekly audit covers them.
- **Image scan** — the same workflow; `make scan-image`. Builds the deployable `production`
  target and runs Trivy over it with the same policy. The runtime image is Alpine plus the `node`
  binary and `serve`, with no npm, corepack, or yarn, so its attack surface is the two binaries it
  runs rather than a package manager it never uses.
- **Full-tree dependency audit** — the same workflow, scheduled and manual runs only;
  `make report-dependency-audit`. Scans the whole lockfile, dev tooling included, and maintains
  one `dependency-audit` tracking issue instead of failing a build, because an advisory in a test
  runner is a maintenance item rather than a shipped exposure.
- **SBOM** — [`sbom.yml`](.github/workflows/sbom.yml); `make sbom`. CycloneDX 1.7 JSON for the
  production image and for the production dependency closure, uploaded as a workflow artifact by
  the `supply-chain scan` of every pull request and attached to a release after it is published. The
  attachment is best effort: a failure files an `sbom-missing` tracking issue naming the retry
  command, so a release without its inventory is visible rather than silent.
- **Workflow security** — [`quick-checks.yml`](.github/workflows/quick-checks.yml);
  `make lint-zizmor`. zizmor over the workflows themselves: mutable action refs, over-broad
  permissions, restored credential persistence, script injection.
- **Scorecard** — [`scorecard.yml`](.github/workflows/scorecard.yml), push to `main` and weekly.
  OpenSSF Scorecard over the live repository state no pull-request diff can show; results land in
  the Security tab beside the CodeQL findings.
- **Gate ratchet** — [`quick-checks.yml`](.github/workflows/quick-checks.yml), every pull
  request. No binding threshold in `config/gate-thresholds.manifest.json` can be weakened without
  the `gate-relaxation` label turning the relaxation into a reviewed decision.
- **Lockfile provenance** — `make lint-lockfile`, part of `make lint` and therefore of
  `static testing`. Every package in `bun.lock` must resolve from the npm registry allowlist,
  with one exception: `@vilnacrm/ui-toolkit` may resolve from the single release-tarball URL
  pinned in `package.json` (a `github.com/VilnaCRM-Org/ui-toolkit/releases/download/` asset),
  and only as that package's own resolution; the same URL under any other package name fails.
  The bytes installed from that tarball are then checked offline by the `make lint-ui-toolkit`
  digest gate below.
- **UI toolkit digest** — `make lint-ui-toolkit`, part of `make lint` and therefore of
  `static testing`. Installed build artifacts are verifiable offline: every installed toolkit
  file must match the sha256 digest committed in `config/ui-toolkit-checksums.json`, and no
  extra file may appear. `bun install --frozen-lockfile` itself fetches unverified bytes —
  `bun.lock` pins the tarball's URL, not its bytes — so the gate detects a tampered, drifted or
  stale install afterwards rather than preventing the download. See
  [`docs/ui-toolkit.md`](docs/ui-toolkit.md).

- **Build provenance** — [`autorelease.yml`](.github/workflows/autorelease.yml), every release
  (issue #136). The release tarball and the GHCR image (by manifest digest) carry a SLSA build
  provenance attestation signed through Sigstore; verify with
  `gh attestation verify <tarball> --repo VilnaCRM-Org/crm` or
  `gh attestation verify oci://ghcr.io/vilnacrm-org/crm:<version> --repo VilnaCRM-Org/crm`.
- **Release signatures (pending)** — `autorelease.yml` and `sbom.yml`, intended for every release
  once the release App bypass is configured (issue #136). The image (by digest), the tarball and
  both SBOM documents will carry a keyless cosign signature for the workflow's GitHub OIDC
  identity; verify with `cosign verify` / `cosign verify-blob --bundle` as `CONTRIBUTING.md`,
  "Releases and the changelog", shows.

Not yet in place: the SBOMs are signed but not attested to the artifact they describe, and no
deployment enforces provenance or signature verification.

## Published advisories

Disclosed vulnerabilities are published as GitHub security advisories at
[VilnaCRM-Org/crm/security/advisories](https://github.com/VilnaCRM-Org/crm/security/advisories),
each naming the affected versions, the fixed tag, and a CVE where one applies. That page is the
record and this file does not duplicate it, so the two can never disagree; an empty list there
means nothing has been published, not that this file was forgotten. An advisory that reaches this
repository only through a dependency is not republished: the dependency bump the scanners demand
resolves it, and the Dependabot pull request or the `dependency-audit` issue is the record.

## Changing security-relevant configuration

Security-relevant configuration lives in paths that [`.github/CODEOWNERS`](.github/CODEOWNERS)
assigns an explicit owner: the workflows, `.github/dependabot.yml`, the Dockerfiles and compose
files, `scripts/`, `config/` (every gate threshold and policy), the `Makefile`, `.gitleaks.toml`,
this file, `CODE_OF_CONDUCT.md`, and `docs/governance/`. Once branch protection requires a
code-owner review — a maintainer action recorded in
[`docs/governance/branch-protection.md`](docs/governance/branch-protection.md) — a change to any
of them cannot merge on the author's approval alone.

The rules for those changes are the repository-wide ones, restated for the security surface:

- A scanner is satisfied by fixing the finding — rotating and removing a secret, bumping the
  vulnerable dependency, rebuilding the image — never by widening a `.gitleaks.toml` allowlist,
  narrowing `TRIVY_SEVERITY`, or shrinking what is scanned. A new allowlist entry is a reviewed
  change that arrives with a stated reason and updates the pin in
  `tests/unit/tooling/supply-chain-gates.test.ts`.
- A committed secret is compromised the moment it is pushed, whether or not the commit is later
  rewritten: rotate the credential first, then remove it.
- A threshold under `config/` moves only through the gate ratchet, which makes the relaxation
  visible in review.
- Scanner images and actions are pinned by digest or release commit; a bump is its own reviewed
  change, never folded into unrelated work.

## Browser security headers (issue #113)

Every response of the production server carries the baseline below. The single source of truth is
[`config/security-headers.json`](config/security-headers.json), validated by
[`config/security-headers.schema.json`](config/security-headers.schema.json); the `headers` block
of [`serve.json`](serve.json) is generated from it and never edited by hand, and the RSBuild dev
server emits the same headers from the same file, so local and production cannot drift apart.

| Header                         | Scope    | Value                                     |
| ------------------------------ | -------- | ----------------------------------------- |
| `Strict-Transport-Security`    | response | `max-age=31536000; includeSubDomains`     |
| `X-Content-Type-Options`       | response | `nosniff`                                 |
| `Cross-Origin-Resource-Policy` | response | `same-origin`                             |
| `Content-Security-Policy`      | document | the directive set below                   |
| `X-Frame-Options`              | document | `DENY`                                    |
| `Referrer-Policy`              | document | `strict-origin`                           |
| `Permissions-Policy`           | document | camera, microphone, geolocation, payment, |
|                                |          | usb — all `()`                            |

`response` headers ride every response, hashed assets included. `document` headers govern a
document and ride the HTML shell only — every SPA route resolves to `/index.html` under `serve`,
so every page gets them — because a CSP, a frame policy, a referrer policy or a permissions
policy on a `.woff2` or a hashed chunk changes nothing in the browser and only adds bytes to
each request on the mobile critical path, where the Lighthouse budget has no headroom.

`Referrer-Policy` is `strict-origin`, not the browser default `strict-origin-when-cross-origin`:
the password-reset link carries its token in the query string, and every same-origin request the
page makes before it strips the token (the entry chunks, the fonts) would otherwise send the whole
URL in `Referer`, straight into the static server's access log (issue #315). With `strict-origin`
a request only ever names the origin.

The Content-Security-Policy:

| Directive         | Sources                  | Why                                              |
| ----------------- | ------------------------ | ------------------------------------------------ |
| `default-src`     | `'self'`                 | nothing foreign loads unless a directive says so |
| `script-src`      | `'self'`                 | no `'unsafe-inline'`, `'unsafe-eval'`, or host   |
| `style-src`       | `'self' 'unsafe-inline'` | the Emotion/MUI accommodation, see below         |
| `img-src`         | `'self' data:` + photos  | inlined icons, and profile photos, see below     |
| `font-src`        | `'self'`                 | Golos and Inter are self-hosted woff2            |
| `connect-src`     | `'self'` + API origins   | derived from the environment, see below          |
| `manifest-src`    | `'self'`                 | `/site.webmanifest`                              |
| `frame-ancestors` | `'none'`                 | never embedded; pairs with `X-Frame-Options`     |
| `form-action`     | `'self'`                 | forms submit through JavaScript, never by URL    |
| `base-uri`        | `'self'`                 | no `<base>` hijack                               |
| `object-src`      | `'none'`                 | no plugins                                       |

**Why there is no `Cross-Origin-Opener-Policy`.** Browsers honour COOP only on a potentially
trustworthy origin (HTTPS or `localhost`) and otherwise ignore it with a console error on every
document. The Playwright and Lighthouse suites reach the harness at `http://prod:3001`, where that
error trips the zero-tolerance console gate, and no popup of the app needs opener isolation: the
one it opens, for linking a social account, keeps its handle so that it can be sent to the provider
and drops its opener first (`SocialLinkWindowNavigator`). COOP would sever that handle. Revisit it
with any cross-origin-isolation work
(`SharedArrayBuffer`, `Cross-Origin-Embedder-Policy`).

**The `style-src` decision.** The app injects styles at runtime: Emotion and MUI write `<style>`
elements into the document (`StyledEngineProvider injectFirst`, no custom cache), MUI sets inline
`style` attributes on components such as `CircularProgress`, and the production build inlines the
global stylesheet into the HTML shell (`output.inlineStyles`). A nonce would need a per-response
value threaded through an Emotion cache, and `serve` is a static file server with no per-response
rendering, so a nonce would be a constant and protect nothing. `'unsafe-inline'` is therefore
granted to `style-src` only. `script-src` stays strict: the shell carries no inline script — the
runtime configuration block is `type="application/json"`, data rather than code — so an injected
script cannot execute, which is the property the CSP exists to protect.

**How `connect-src` is derived.** It admits the origins RSBuild inlined at build time
(`REACT_APP_MOCKOON_URL`, `REACT_APP_GRAPHQL_URL`, and the Sentry ingest host from
`REACT_APP_SENTRY_DSN` when it is set), and the runtime overrides an operator sets at container
start (`APP_CONFIG_API_BASE_URL`, `APP_CONFIG_GRAPHQL_URL`; issue #145,
`APP_CONFIG_NOTIFICATION_EVENTS_URL`; issue #391, and `APP_CONFIG_FLAGS_ENDPOINT`, the feature flag
relay, which no environment sets; issue #417). The browser talks to the GraphQL, REST API and
Sentry origins today, and to notification-service where that last setting names it. That connection
is the GraphQL subscription `events` on `/api/graphql`, and the CRM calls no REST or WebSocket route
of the service ([ADR-004](docs/adr/004-notification-service-graphql-only.md)). The setting is absent
by default. Connecting to the service directly departs from the rule that the frontend reaches
services through the API gateway; it follows the owner's decision of 2026-11-23 to take broadcast
events only (PRD items 37 to 40), and the setting may name a gateway origin instead without a code
change. The service authorizes no subscriber, so the CRM takes broadcast events only from it, sends
it no token, and shows no text an event carries, except the string values a catalog key
interpolates, which must not carry personal data (feature
[README](src/modules/user/features/notifications/README.md), "Broadcast events"); a stream served
from the app's own origin would receive that origin's cookies. Neither the first GET nor a browser
reconnect that carries `Last-Event-ID` is preflighted: the Fetch standard preflights a request with
a non-safelisted header only when its unsafe-request flag is set, and an `EventSource` request does
not set it, because the browser adds the header, not page script. Should an engine preflight all the
same, the service's preflight answer allows `last-event-id` for a listed origin. The service sends
no `Access-Control-Allow-Credentials`, which is why `withCredentials` stays off: with it on, the
cross-origin read would fail. The REST base URL (`REACT_APP_MOCKOON_URL`,
`APP_CONFIG_API_BASE_URL`) is read by the four REST callers user-service has no GraphQL operation
for: server sign-out, the social sign-in start and callback, the social link start, and the
profile-photo upload (`POST /api/users/{id}/avatar`, multipart). The generator reads the
build-time values from the tracked `.env.example` — never from the untracked local `.env`
(issue #142) — so the committed `serve.json` is identical on every machine; the container
entrypoint renders the served `/app/serve.json` from the immutable baseline the image ships
(`/app/config/serve.json`) plus the origins of the runtime overrides, after it renders the same
values into the HTML shell, so a repointed API or a configured notification event stream is
reachable under the enforced policy and an override that is changed or cleared between restarts
leaves no stale origin behind. Runtime overrides extend the list rather than replace it, and the
entrypoint refuses to start on a value that is not an absolute `http(s)` URL. Sentry is a build-time
value: a DSN set at build time allows its ingest origin, an empty DSN allows nothing extra.

**How `img-src` is derived.** `'self' data:` covers the bundle: RSBuild inlines icons under
4 KiB as `data:`. A profile photo is the one foreign image (PR #416, story S8): user-service answers
`avatarUrl` on its own origin, `GET /api/avatars/{key}`, so `img-src` admits the build-time
`REACT_APP_MOCKOON_URL` origin and, at container start, the `APP_CONFIG_API_BASE_URL` origin
(`imgSrcFromEnv` in `config/security-headers.json`). A deployment that serves photos from a CDN or
an object-store origin instead names it in `APP_CONFIG_AVATAR_ORIGIN`; the entrypoint refuses to
start on a value that is not an absolute `http(s)` URL, and nothing in the browser reads it — it
only extends `img-src`. The photo is rendered as an `<img>` with an empty `alt`, never fetched by
script, so no `connect-src` entry is needed for it.

**The build-time origins are the template's.** The committed `serve.json` allows
`http://localhost:8080` and `http://localhost:4000` because the tracked `.env.example` points the
app there, and the image build inlines exactly that file: `.dockerignore` keeps the untracked
`.env` out of the build context and the `build` stages copy `.env.example` to `.env` before
`rsbuild build` (issue #142), so the bundle and the CSP are generated from the same values and a
machine-local `.env` can neither drift the policy nor leak into an image. A deployment that
changes the `REACT_APP_*` URLs at build time changes them in the template and regenerates
`serve.json` in the same change (the drift gate refuses anything else); a local `.env` that
points elsewhere changes the dev server's bundle only. A deployment that repoints the API at
container start gets its origins appended by the entrypoint.
Removing the localhost fallbacks from the consumers themselves is a separate, runtime-behaviour
change, not a header-policy change.

**Enforcement.** Three checks, none of which relies on the Lighthouse `best-practices` score:

- `make lint-security-headers` (in `make lint`, so in `static testing` on every pull request)
  regenerates the `headers` block from the policy and fails when `serve.json` differs.
- `make check-security-headers` (the `auth seed gate and security headers` job of
  [`security-testing.yml`](.github/workflows/security-testing.yml), every pull request) builds
  the deployable `production` image, boots it, and asserts every header on the HTML shell, a deep
  route, the manifest and a hashed static asset — then boots it again with the
  `APP_CONFIG_*` URL overrides, the notification events origin included, and asserts they reached
  `connect-src`, so the entrypoint's rendering step cannot go dead unnoticed. `connect-src` is an
  exact-set comparison against the committed `serve.json`
  plus the expected overrides, every other directive must equal the policy, and a repeated
  directive fails the check because browsers enforce only the first occurrence. `/index.html`
  itself is a `301` to `/` under `serve`'s clean URLs and is not probed.
- `tests/unit/tooling/security-headers-contract.test.ts` and
  `tests/unit/scripts/security-headers.test.ts` pin the policy: the loader refuses a policy that
  drops `nosniff`, shortens HSTS below 180 days or without `includeSubDomains`, widens
  `frame-ancestors`, `object-src`, `base-uri` or `default-src`, or puts `'unsafe-inline'`,
  `'unsafe-eval'` or a wildcard on `script-src` — so a weakened baseline cannot be generated,
  shipped, or pass the gate. The CI gate has its own must-fail fixtures in
  `tests/unit/scripts/check-security-headers.test.ts`.

**Changing a header.** Edit `config/security-headers.json`, run `make security-headers-generate`,
commit the regenerated `serve.json`, and let the three checks above prove the change. A new
foreign origin the app must reach is a new entry in `connectSrcFromEnv` (an environment variable
the app reads) rather than a hard-coded host. The floors are deliberate: relaxing one is a policy
decision that changes the loader and its tests in the same reviewed change, never a lone edit to
`serve.json`, which the drift gate rejects.

**Access logs.** The password-reset link carries a single-use credential in its query string
(`/password-reset?token=…`, issue #315). The deployable image therefore starts `serve` with
`--no-request-logging`, so no request URL reaches the container log. A reverse proxy or CDN placed
in front of the container must not log query strings either.

## Client security events (issue #159)

The frontend emits structured security signals so authentication abuse and client-side
exploitation attempts are visible to monitoring instead of terminating silently in UI state.
Every signal is produced by `src/services/security-events/` and leaves the process through the
observability boundary (`src/services/observability/`), which means it inherits the correlation
IDs, the PII scrubbing pass, and the DSN gate. With an empty `REACT_APP_SENTRY_DSN` the whole
path is a verified no-op.

A QA run sets the cookie `vilna_synthetic=qa-agent` before the first page. Every Sentry event of that
browser then has the tag `synthetic: qa-agent`, so its errors can be told from those of visitors.
Anyone can set the cookie, so it only labels events: nothing is allowed, hidden or skipped because
of it. For the same reason a Sentry filter or alert must never leave out events with this tag. The app
loads no analytics, with or without the cookie.

### Emitted events

| Event                   | Category                 | Raised by                                  |
| ----------------------- | ------------------------ | ------------------------------------------ |
| `auth_failure`          | `login` / `registration` | a rejected login, registration or 2FA code |
| `auth_failure_burst`    | `login` / `registration` | a failure past the threshold               |
| `unauthorized_response` | `transport`              | a `401` or `403` REST response             |
| `error_boundary_catch`  | `render`                 | a boundary or route catching a crash       |

Each event reaches Sentry as a `SecurityEventSignal` exception named `security.<event>`, with
the structured payload in `extra`:

```json
{
  "event": "auth_failure_burst",
  "category": "login",
  "reason": "authentication",
  "severity": "critical",
  "failureCount": 5,
  "windowMs": 60000,
  "threshold": 5,
  "thresholdCrossed": true,
  "X-Correlation-Id": "5e0e…",
  "X-Request-Id": "9c11…"
}
```

### Credential discipline

The payload is credential-free by construction, not by filtering. `reason` is a bounded code in
every case, but the set it is drawn from depends on the event: `auth_failure` and
`auth_failure_burst` use `authentication`, `validation`, `conflict`, `server`, `network`,
`rate_limited`, `locked`, `invalid_code`, `expired_session` or `unknown`, derived from the auth
error kind or the HTTP status (a sign-in refused with HTTP 423 records `locked`, and a pending
two-factor challenge records nothing: it is not a sign-in). The second step, completing that
challenge, is emitted by `AuthSecuritySignals.challengeSettled` under the `login` category with
the challenge's own reason — `invalid_code`, `expired_session`, `locked`, `rate_limited`,
`network` or `server` — so five wrong codes inside the window raise the same
`auth_failure_burst` as five wrong passwords; a completed challenge records no failure and only
tags the opaque session identity, and the submitted code and the pending session id never reach
the reporter;
`unauthorized_response` uses `http_401` or `http_403`; and `error_boundary_catch` uses the
boundary surface — `app` for the shell's root `UIErrorBoundary`, `auth` for the auth feature's
boundary, and `route` for a route error reported through the router's `onError` seam behind each
route's `RouteError` (issue #116); all three go through the container-free
`boundaryErrorReporter`. The submitted password, the session token, the email
address, and the user id are never passed to the reporter. `piiScrubber` remains the
second line of defence in Sentry's `beforeSend`. Aborted attempts (navigation away, cancelled
requests) emit nothing, so user-initiated cancellation is not mistaken for abuse.

### Raw errors stay out of the console (issue #417)

An error object can hold personal data: a server message, the body of an answer or an address. Every
`console.*` and logger call under `src/` therefore prints a fixed text and, at most, facts such as
the name of the error and an HTTP status. The error itself goes to the observability boundary, which
scrubs it. `src/index.tsx` replaces React's own output for errors a boundary caught for the same
reason. `tests/unit/tooling/console-raw-error-gate.test.ts` reads every source file and fails on any
other argument. The browser itself still prints an uncaught exception and the address of a failed
request; the page cannot change that, and no address the CRM requests holds an e-mail address or a
token of the session.

### Two-factor authentication (issue #331)

Two-factor adds one emitter, `AuthSecuritySignals.challengeSettled`, and no event. The sign-in
challenge is the only place a failed code becomes a signal:

- **Call site:** `AuthSecuritySignals.challengeSettled`, under the `login` category.
- **Events:** `auth_failure`, and `auth_failure_burst` past the threshold.
- **Reasons:** `invalid_code`, `expired_session`, `locked`, `rate_limited`, `network` or `server`.

A completed challenge records no failure and only tags the opaque session identity. The settings
operations (set up, confirm, disable, regenerate) emit no security event: their failures are
shown to the person who is signed in, a wrong code there is not a sign-in attempt, and a `401`
ends the session through the Apollo session link as for every other protected operation. A route
or boundary crash on the challenge or the settings page is `error_boundary_catch` with the usual
surface.

`piiScrubber` redacts a record key containing any of `password`, `token`, `authorization`,
`cookie`, `secret`, `apikey`, `email`, `initials`, `pendingsession`, `twofactorcode`,
`recoverycode` or `otpauth` (matched case-insensitively), and rewrites any `otpauth://` URI, e-mail
address, bearer token, JWT or `token=` value found inside a string, the value of a serialized JSON
member whose name ends in `token`, `password` or `secret`, and the value after a
`pendingSessionId`, `twoFactorCode`, `recoveryCode` or `recoveryCodes` label followed by `=` or
`:` in free text or JSON (an unlabelled six-digit number is left alone). The label and the value
may each sit in double quotes, single quotes or the backslash-escaped quotes of JSON serialized
inside a string (`{\"twoFactorCode\":\"123456\"}`). After a `recoveryCodes` label it also
replaces a bracketed array whole, quoted or not, and every code of a comma-separated list with or
without spaces around the commas, each code bare or in any of those quotes. The list match runs
over letters, digits, `_`, `-`, spaces, commas, quotes and backslashes and stops at a word followed
by `=` or `:`, so the next member of a JSON object survives; it can still redact prose that follows
the list, because a scrubber errs towards removing more. The code list of a setup or regenerate
response is redacted in any of these forms.
Two-factor relies on `secret`, `pendingsession`, `twofactorcode`, `recoverycode` and `otpauth`:
the setup secret, the pending session id, the submitted code, a recovery code and the `otpauth`
URI never reach Sentry.
The end-to-end specs also assert that none of them is left in the URL, the title, the history
state, `localStorage`, `sessionStorage` or IndexedDB (`expectNoSecrets`).

### Session lifetime and sign-out (user-service v2.9.2)

The access token (900 s) and the refresh token live in memory only, in `useAuthStore`, and never
reach storage, a URL, the history state or a telemetry payload (`piiScrubber` redacts any key
containing `token`). While a protected page is open, the client rotates both through
`refreshTokenUser` one minute before the access token expires. A transport `401` on a request that
carried the current access token runs the same single-flight refresh before anything ends: a
rotation lets the request be sent once more with the new token, and only a refused refresh ends the
session, which is never retried, because user-service revokes a session whose refresh token is
reused outside its 60 s grace window. Transient failures keep the session and retry every 15 s.
Sign-out calls `POST /api/signout` with the Bearer token and `credentials: 'include'` before
clearing the local session, so user-service revokes the server session and its `refresh_token`
cookie; a failed or timed-out call still clears the local session. A tab closed without signing out
leaves the server session to expire on its own.

### Correlation

A per-session `X-Correlation-Id` is generated once at bootstrap and attached to every outbound
REST request, every Apollo operation, and every captured event. The per-request `X-Request-Id`
continues to identify the individual call. Responders join a client session to backend log lines
through the session id, and a single request through the request id. Both are opaque v4 UUIDs.

### Alert threshold

`AuthFailureMonitor` tracks auth failures in a rolling window:

| Variable                                 | Default | Meaning                                  |
| ---------------------------------------- | ------- | ---------------------------------------- |
| `REACT_APP_AUTH_FAILURE_ALERT_THRESHOLD` | `5`     | failures inside the window that escalate |
| `REACT_APP_AUTH_FAILURE_ALERT_WINDOW_MS` | `60000` | length of the rolling window (ms)        |

Crossing the threshold escalates that one observation to `auth_failure_burst` with
`severity: "critical"`. Only the crossing escalates: later failures inside the same breach stay
`auth_failure`, so a sustained attack raises one critical event per breach rather than one per
request. The window has to drain below the threshold before another crossing can escalate again.
A configured threshold above the 1000-failure tracking cap is clamped to the cap, so a large
value cannot silently make the burst unreachable.
Configure the monitoring backend to alert on it — in Sentry, an issue alert on
`message:"security.auth_failure_burst"` (or on the `severity:critical` tag) notifying the
security channel on the first occurrence in a 5-minute window. The client-side counter is a
per-session signal, not an enforcement control: authoritative rate limiting and lockout stay
server-side.
