---
status: complete
workflowType: architecture
project_name: crm
date: 2026-12-06
feature: k8s-static-web-server
issue: 417
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/417
inputDocuments:
  - specs/417-k8s-static-web-server/planning-artifacts/research-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/prd-417-k8s-static-web-server-2026-12-06.md
---

# Architecture: crm on Kubernetes with static-web-server (#417)

Predecessors: [research](./research-417-k8s-static-web-server-2026-12-06.md) (R§n) and
[PRD](./prd-417-k8s-static-web-server-2026-12-06.md) (CRM-FR and CRM-NFR). The org decision is
ADR-15 in `specs/issue-307-k8s-native-platform/architecture.md` in VilnaCRM-Org/bootstrap-infrastructure#311,
amended on 2026-12-07 by ADR-27 to ADR-36 (edge protection and CloudFront, previews, log archive,
three CD test-gate layers, availability record). This file holds the crm-level decisions, numbered
`CRM-AD-n`.

## 1. Current and target

```text
Today
  push to main -> main-verification -> autorelease
       -> changelog, tarball, GitHub Release
       -> make publish-image (single-arch) -> attest -> cosign (keyless)
  S3 + CloudFront site fed by the AWS CodePipeline layer (not in this repo)
       stage 1: unit, lint, integration -> deploy to a staging distribution -> healthcheck
       -> Lighthouse, memlab, Playwright, k6 on a local container -> release (origin swap)
  PR -> sandbox-creating.yml -> CodePipeline -> S3 sandbox site

Target
  push to main -> main-verification -> autorelease   (changelog, tarball, Release: unchanged)
  push to main -> publish.yml -> org service-publish.yml
       -> make ci-publish-gate on the exact commit (red: no image)
       -> multi-arch image by digest, SBOM, provenance, cosign keyless + key
       -> the same for the test-only verify image
       -> chart pushed to oci://ghcr.io/vilnacrm-org/charts/crm
       -> release PR editing only deploy/chart/release.yaml
  Argo CD ApplicationSet (test: main, prod: deploy/prod) -> Rollout of 2 pods
       pod: init container (render) -> emptyDir -> static-web-server (read-only root)
       edge HTTPRoute app.<domain>   (parallel app-k8s.<domain> until the switch)
  test: PostSync verify Job (e2e, visual, Lighthouse, memlab, k6, shell check) -> deploy/verify
  prod: smoke Job as post-sync hook and as canary analysis step (fail: abort and roll back), one content probe a minute; CloudFront (cloudfront.enabled) in front
  PR -> pr-<n> preview namespace in the test cluster (at most 3, 72 hours), comment with the URL
  browser -> api.<domain> (GraphQL, SSE)      browser -> flags.<domain> (OFREP evaluate)
```

## 2. Image (S18.1, S24.1, S24.2)

Stages of the new `Dockerfile` (names kept where they exist, so the compose targets and the
`dockerfile performance` job keep their anchors):

| Stage           | Base                                                   | Change                                                                                                                                                                                   |
| --------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base`, `build` | Node 24 Alpine, digest-pinned                          | `FROM --platform=$BUILDPLATFORM`: the bundle is architecture-independent bytes, built once.                                                                                              |
| `sws-tools`     | upstream static-web-server Alpine image, digest-pinned | Supplies the `static-web-server` binary, replaces `serve-tools` (`npm install -g serve`).                                                                                                |
| `serve-base`    | Alpine 3.24, digest-pinned                             | Adds the binary, keeps the Node binary and the renderer scripts; drops `serve` and its `node_modules`. User `node` uid 1000 stays.                                                       |
| `production`    | `serve-base`                                           | Copies `dist-production`; the ENTRYPOINT runs the init renderer and then `exec`s the CMD, which is the server (compose); the chart sets the init and main container commands separately. |
| `test-harness`  | `serve-base`                                           | Unchanged purpose: compiles the preloaded-auth seed for Playwright and Lighthouse only.                                                                                                  |

**CRM-AD-1: Alpine static-web-server image plus the Node binary, one digest, two commands.**
The upstream scratch image has no shell and no Node. The renderer is Node (`render-app-config.js`
is tested at 100 per cent and shared with the compose flow), so a scratch image would need a second
image and a second digest, which breaks CRM-FR-4. The cost is the Node binary (already shipped
today) and `libstdc++`. Rejected: porting the renderer to shell (no JSON tool in the image, the
tested renderer would be lost) and a Rust renderer (a new language in a TypeScript repository).

**CRM-AD-2: render into an `emptyDir`, serve from it.** The init command (`node /app/scripts/render-runtime.js`,
a thin wrapper over the two existing renderers) copies `/app/dist` to `/runtime/dist`, renders the
shell `index.html` there, and writes `/runtime/sws.toml`. The server runs
`static-web-server --config-file /runtime/sws.toml` with root `/runtime/dist`. Alternatives
rejected: overlaying one file with a `subPath` mount (the server cannot serve two roots, and the
rendered CSP lives in the server configuration, not the file), and writing into `/app` (needs a
writable root). The copy is the size of the bundle; S18.1 measures it against `emptyDir.sizeLimit`
and sets the limit to three times the bundle size.

**Runtime directory outside a cluster.** Compose and the container test mount a tmpfs at
`/runtime`, and the entrypoint runs init then server in one container, so `make start-prod` and the
Playwright suites keep working with `docker compose` and no init container. The chart splits the
same two commands into an init container and the main container.

**Probes.** `public/ping` (new static file, content `ok`) is copied into `dist`. Startup, liveness
and readiness all request `/ping` on port 3001 (the library defaults `/ping` and `/api/health`
are overridden by values). The Docker `HEALTHCHECK` keeps its curl probe, aimed at `/ping`.

**Delivery files in the image.** Besides `dist`, the production image carries
`scripts/ci/check-deployed-shell.mjs` (the read-only prod smoke, CRM-AD-8), `release-manifest.json`
(written at build, completed by init) and `.br` and `.gz` copies of the compressible files
(CRM-AD-11). They count in the size gate of CRM-NFR-4.

**Multi-arch.** Base images are pinned by index digest (S24.1 verifies arm64). The `rca` stage
already branches on `TARGETARCH` and stays test-only. `make publish-image` is kept until the org
workflow is live (OQ-4), then deleted.

## 3. Runtime configuration (S18.1)

Today `scripts/docker-entrypoint.sh` renders at start. Target: a `render-runtime.js` wrapper.

| Setting                              | Mode                | Notes                                                                 |
| ------------------------------------ | ------------------- | --------------------------------------------------------------------- |
| `APP_CONFIG_API_BASE_URL`            | required in cluster | existing key `apiBaseUrl`                                             |
| `APP_CONFIG_GRAPHQL_URL`             | required in cluster | existing                                                              |
| `APP_CONFIG_NOTIFICATION_EVENTS_URL` | required in cluster | existing                                                              |
| `APP_CONFIG_AVATAR_ORIGIN`           | optional            | existing, CSP `img-src` only                                          |
| `APP_CONFIG_FLAGS_ENDPOINT`          | required in cluster | new key `flagsEndpoint`, schema `HttpUrl`, CSP `connect-src`          |
| `APP_CONFIG_FLAG_<NAME>`             | optional            | existing, feeds the in-memory provider only when no endpoint is set   |
| `APP_CONFIG_REQUIRE`                 | switch              | new; `true` in the chart, unset in compose. Selects cluster mode.     |
| `APP_CONFIG_PREVIEW`                 | switch              | new; `true` only in `values-preview.yaml` (CRM-AD-9)                  |
| `APP_CONFIG_DEMO_LOGIN`              | optional            | new; accepted only with `APP_CONFIG_PREVIEW=true`, rejected otherwise |

Cluster mode errors have two shapes, both exit 1: `render-runtime: APP_CONFIG_X is required` for a missing
setting and `render-runtime: APP_CONFIG_X is invalid` for a malformed one (for example a non-HTTP(S) URL), which the
pod reports as an init failure (CrashLoop with the message in the log, no traffic).

## 4. Headers, CSP and the server configuration (S18.1, S18.2)

`config/security-headers.json` stays the source (CRM-FR-7). Changes:

1. `scripts/security-headers.js` gains `renderServerConfig(policy, env, profile)` producing the
   static-web-server TOML: one `[[advanced.headers]]` rule per `document`, `response` and
   `cacheControl` entry, plus the page-fallback and compression settings. The `document` headers
   and the `/index.html` cache class must reach every response that serves the shell (`/`,
   `/index.html` and each fallback path such as `/sign-in`), which a request-path glob of
   `/index.html` alone does not give; the existing gate already probes `/` and `/sign-in`.
   Compression is precompressed brotli and gzip (CRM-AD-11); the gzip byte budgets in
   `config/performance-budget.json` (measured with `serve` gzip) keep their meaning.
2. `profile` is `production` or `harness`. `production` drops the loopback entries of
   `connectSrcFromEnv.build` and `imgSrcFromEnv.build` (`REACT_APP_MOCKOON_URL`,
   `REACT_APP_GRAPHQL_URL`), so the `http://localhost:8080` and `:4000` origins never enter the CSP
   (CRM-FR-8); `REACT_APP_SENTRY_DSN` stays because the same bundle calls it (empty today).
   `production` also rejects, before the CSP is rendered, every loopback origin in the runtime-config
   values (`APP_CONFIG_*` URLs such as `APP_CONFIG_GRAPHQL_URL`): the host `localhost` and any
   `*.localhost` host (browsers resolve those to loopback, so `api.localhost` is rejected), any
   address in `127.0.0.0/8` (so `127.0.0.2` is rejected too), `::1`, and IPv4-mapped IPv6 loopback
   `::ffff:127.0.0.0/104` (for example `[::ffff:127.0.0.1]`), with the
   error `render-runtime: <VARIABLE> is invalid`. Dropping the two build entries alone would leave
   a loopback value that reaches `connect-src` and `img-src` through the runtime lists.
   `harness` keeps loopback origins, because Playwright and Lighthouse reach Mockoon and Apollo on localhost.
   The `Dockerfile` selects the profile per target.
3. The root `serve.json` (copied into the image as `/app/config/serve.json`) is retired;
   `scripts/generate-serve-config.js` becomes `scripts/generate-server-config.js`, and
   `make lint-security-headers` and `make security-headers-generate` keep their names and now
   check the rendered baseline file (`config/sws.baseline.toml`, new, committed).
4. `scripts/ci/check-security-headers.mjs` boots the image twice as today and asserts, in addition,
   the cache classes and the absence of `localhost` in the production profile.

**CRM-AD-3: keep the policy file, change only the renderer.** The floors, the locked directives and
the checks in `assertBaselineFloors` do not change (CRM-NFR-2). This is the least risky way to
move servers: the 100 per cent tests of the policy stay valid and only the output format is new.

Server settings to confirm in S18.1 (R§3): root, port, config file path, page fallback, ignore
hidden files, log level, compression, and the rule globs. Any capability that the pinned version
lacks is recorded as a deviation in the story, never worked around by loosening a header.

**HSTS.** The edge terminates TLS, so the pod sees plain HTTP. The header is still emitted by the
pod and passes through; the floor test keeps it.

## 5. Flags (S18.3, S28.3)

Today: `FeatureFlag = never`, values from the shell block, constant per document.

Target seam, keeping `FeatureFlagService` and `useFeatureFlag` as the public surface:

```text
src/config/runtime/flags/
  flag-provider-factory.ts      choose OFREP web provider (endpoint set) or in-memory provider
  flag-evaluation-context.ts    targetingKey (sessionStorage id), app, env, cohort
  flag-gate.ts                  waitForFlag(name, maxMs) -> boolean, never throws
```

New names must follow the repo's class naming policy (`config/class-naming-policy.js`) and
public-API barrel rules (`make lint-deps`); the exact file split is fixed in S18.3 with the
architecture skill. The sketch fixes the responsibilities, not the file names.

**CRM-AD-4: non-blocking initialisation with a bounded gate.** The SDK is initialised with
`setProvider` (not `setProviderAndWait`) after first render. `isEnabled` answers synchronously:
the first read of a flag in a document evaluates it (the code default while the provider is not
ready) and every later read returns that latched value. A caller that
must act on a flag, the user-service client, calls `waitForFlag(name, maxMs)`, which evaluates at once
when the provider is already ready, and otherwise resolves on the provider's ready event or on the timeout (assumption: 1500 ms), whichever is first, and resolves
`false` on error. The provider factory (T18.3.3) latches synchronous UI reads per document: the first value `useFeatureFlag` or `isEnabled` reads for a flag is kept for that document even if the provider becomes ready later, so the
UI never flips mid-session and the "constant for the lifetime of the document" rule of
`docs/feature-flags.md` still holds for UI reads; `waitForFlag` is outside the latch and makes a fresh evaluation after the ready event or the timeout, so the transport gate still sees a relay that enables the flag after an initial default UI read, and
T18.3.8 rewrites that paragraph to say so. Rejected: `setProviderAndWait` before render (puts a
network call on the first paint path and the Lighthouse mobile floor has no headroom, R§5).

**CRM-AD-5: the exposure flag gates the user-service transports, not the UI tree.** One gate is
applied at each shared transport boundary: the Apollo client assembled in `registerGraphqlClient`
(`src/modules/user/config/di.ts`, link chain of `SessionLinkFactory` and `ApolloLinkFactory`),
`UserServiceGraphQLClient.send` (`src/modules/user/lib/graphql/user-service-graphql-client.ts`,
which calls `fetch` directly), and the `HttpsClient` REST repositories (`rest-sign-out`,
`rest-avatar`, `rest-social-link`, `rest-social-sign-in`) together with the social start and link-forwarding paths that
build a user-service URL and navigate the browser to it (`BrowserNavigator.replace`,
`SocialLinkWindowNavigator`), which bypass the transports. `src/utils/user-service-api-url.ts` only
builds URLs and is not a gate. A test lists every caller of `UserServiceApiUrl` and
`UserServiceGraphQLClient` and fails when one has no gate, so the set stays complete. Off returns the existing typed unavailable error, which the
screens already render.

**Legacy delivery before the cutover.** The S3 and CodePipeline bundle has no container renderer and
no flags endpoint, and the flag's code default is off, so without a rule the gate would cut the
existing sign-in and every other user-service call in the legacy site. Chosen rule (the simplest
that stays consistent): the legacy build runs `node scripts/render-app-config.js <build>/index.html`
with `APP_CONFIG_FLAG_USER_SERVICE_K8S_EXPOSURE=true` after the bundle build. A build-time variable
alone does nothing: the in-memory provider (selected whenever no `flagsEndpoint` is set) reads only
the rendered `#app-runtime-config` block, `public/index.html` ships `{ "flags": {} }` today, and only the
renderer fills the block (the container does it at start through `docker-entrypoint.sh`). The
renderer accepts only flag keys that the shell already declares (`assertKnownFlag`), so S18.3 adds
`"userServiceK8sExposure": false` to the `flags` object of `public/index.html`, which also lets the
compose `prod` service start with the variable set; the step therefore ships in the same release
as S18.3. A test asserts that the built `index.html` contains `"userServiceK8sExposure":true`. The
legacy site then keeps working unchanged; the cluster runs in
cluster mode with a required `flagsEndpoint`, selects the relay provider and keeps the route gated by
the relay value. The gate itself has no "legacy" branch. Rejected: treating "no flags endpoint" as
on, because a cluster misconfiguration would then open the route silently (cluster mode already
fails closed on a missing endpoint, but the gate must not depend on it). The legacy build step is
a task item of S18.3 (T18.3.5) and a hand-off to the pipeline owner, released with S18.3.

The flag is temporary: after 100 per cent a clean-up change removes the
gate and the flag name (OQ-5, `docs/feature-flags.md` lifecycle).

**Context.** `targetingKey` is a random id kept in `sessionStorage` (so "1 per cent of caller
sessions" is literal), `app` is `crm`, and `cohort` is `qa` only when the storage key written by QA
tooling holds `qa`. No identifier of the signed-in user is ever sent (CRM-FR-15).

> Assumption: because each cluster's relay reads only its own environment file, the environment
> needs no attribute; the context is `targetingKey`, `app` and the optional `cohort`.

**Provider choice (S28.3).** Candidates: the GO Feature Flag web provider and the generic OFREP web
provider. The plan needs only OFREP evaluate calls, because the edge route allows only
`POST /ofrep/v1/evaluate/*` (FR-22). The spike records: package and exact version (at least 14 days
old), whether it uses only that route (some web providers also use a polling or WebSocket route that
the edge denies), gzip cost on the initial entrypoint budget (470 kB raw, 165 kB gzip), behaviour
with the relay down, and the CORS result for an origin not on the list. The provider is loaded
lazily if it costs more than 5 kB gzip.

**Local and test runs.** Compose and Playwright set no endpoint, so the in-memory provider is fed
from `APP_CONFIG_FLAG_*`; the exposure flag is on by default in these workflows (`.env.example` and
the `prod` service of `docker-compose.test.yml` default it to `true`), so existing user-service
journeys such as the `ConfirmPasswordReset` Playwright route keep passing. Separate flag-off tests
(a Playwright project and unit cases) set the variable to `false` and assert the unavailable state;
both providers share the same flag-name union and test matrix.

## 6. Chart, routes and local run (S18.4)

```text
deploy/
  chart/
    Chart.yaml            dependency vilna-service (OCI, pinned, Chart.lock)
    values.yaml           image, port 3001, probes /ping, init container, emptyDir, env keys
    values.schema.json    requires apiBaseUrl, graphqlUrl, notificationEventsUrl, flagsEndpoint, host
    values-local.yaml     1 replica, crm.localhost, local relay URL
    values-test.yaml      1 replica, app.vilnacrmtest.com
    values-prod.yaml      2 replicas, app.vilnacrm.com, app-k8s.vilnacrm.com while parallel
    values-preview.yaml   1 replica, pr-<n> host, verify off, demo sign-in setting (CRM-AD-9)
    release.yaml          written only by the org GitHub App
    templates/crm.yaml    {{ include "vilna-service.all" . }}
    tests/                helm-unittest
  flags/{test,prod}.yaml
  Tiltfile
```

New make targets (added with help text, listed in the story): `lint-chart` (helm lint and
kubeconform over the four values files), `test-chart` (helm-unittest), `test-image` (the
read-only container test), `ci-publish-gate` (S18.9), `build-verify` and `test-deployed` (S18.7) and
`check-deployed-shell` (S18.8). They run in a pinned container like `lint-shell` and `lint-actionlint`.
Chart templates are named `*.yaml`; the repository's Prettier and yamlfmt configuration needs one
ignore rule for `deploy/chart/templates/**`, which is protected configuration and goes to a
maintainer under the approval label (the org plan records the same step, strategy 4.2).

**CRM-AD-6: SSE does not traverse the crm pods.** `notificationEventsUrl` points at
`api.<domain>`; the browser opens the stream cross-origin. `api` passes TLS through the edge and is
never behind CloudFront (CRM-AD-10), so neither the crm pods, the edge WAF nor a CDN timeout sit on
the stream. crm therefore owns a test and the CSP
entry, and E26 and E17 own the idle timeout. The Playwright spec runs against the local Tilt stack
or the test cluster and holds the subscription across two heartbeats (CRM-FR-20).

## 7. Release train (S18.4, E6, E8)

| Step today (autorelease.yml)                    | Target                                                                                                                                                                                                                                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| verify main tip, version check, changelog, push | unchanged                                                                                                                                                                                                                                                              |
| `make release-tarball`, `gh release create`     | unchanged (D-5)                                                                                                                                                                                                                                                        |
| login GHCR, `make publish-image`                | removed after the org workflow is live                                                                                                                                                                                                                                 |
| `attest-build-provenance` image and tarball     | image: org workflow; tarball: unchanged                                                                                                                                                                                                                                |
| cosign keyless image, `sign-blob` tarball       | image: org workflow (keyless and key); tarball: unchanged                                                                                                                                                                                                              |
| none                                            | `publish.yml`: on push to `main`, `paths-ignore: deploy/chart/release.yaml`, calls `service-publish.yml` with `quality_target: ci-publish-gate`, once for the production image and once for the verify image; a `pull_request` job calls it in preview mode (CRM-AD-9) |
| none                                            | `ci.yml` calls `service-ci.yml`; `promote.yml` calls `service-promote.yml`                                                                                                                                                                                             |

`.github/workflows/**` is CODEOWNERS-protected, so these edits ride a maintainer-reviewed pull
request. During the overlap both paths push the image; the digest recorded by the org workflow is
the one Argo CD uses. `tests/bats/release_train.bats` and `tests/unit/tooling/main-verification.test.ts`
pin the old steps and are edited in the same change as the workflow, never relaxed.

## 8. Cutover (S18.5, S18.6)

1. Until the switch the old pipeline keeps feeding S3; the old CloudFront distribution stays unchanged
   and is the rollback.
2. The prod Rollout is promoted through `deploy/prod`, canary and analysis as for any service, after
   `deploy/verify` and `deploy/test-e2e` are green in test (section 9), and is reachable on
   `app-k8s.<domain>` (values-prod adds the second `HTTPRoute` host).
3. `scripts/ci/check-asset-parity.mjs <old-origin> <new-origin>` fetches both
   `index.html`, extracts every `src`, `href` and preload reference under `/static/`, requests each
   from the new origin, and exits 1 listing the missing ones; an asset fails if its response is not 200 or its Content-Type is `text/html` (the SPA
   shell is a special case). It runs against the cluster origin and, where `cloudfront.enabled` is on,
   against the new distribution under its own `cloudfront.net` name before the alias moves, and the
   deployed-shell check (CRM-FR-33) runs against the same two. A page that is already open keeps requesting chunks of its own release
   after the switch, so the image also retains static assets of older releases (CRM-AD-7 below). Network access only to the two origins named on the command line.
   Fixture tests cover complete, missing asset, shell-instead-of-asset, other-HTML-instead-of-asset and redirect cases.
4. k6 probes (`tests/load/cutover.js`, new) run against the public host and the cluster origin host for
   the window, and include a lazy route chunk of an older release requested as an already-open
   document would (see CRM-AD-7).
5. The switch is blocked until S36.7 to S36.12, S18.7 to S18.12 and S36.44 are merged and signed
   (T18.6.5 checks the list), because the switch removes today's WAF, rate limit, alarms, logs and
   notices. TTL is lowered to 60 s 24 hours earlier.
6. A human runs one previewed Pulumi change (S3.11 and S36.12 rehearsed it on the test zone, in both
   directions): the `app` alias moves from the old distribution to the new CloudFront distribution
   whose origin is the cluster edge, and the old deploy action is disabled in the same change (CRM-AD-10).
   Where `cloudfront.enabled` is off the same change replaces the alias with the edge multivalue A
   records. crm provides the evidence pack: asset check and shell check output, k6 report, the last
   `deploy/verify` record, Rollout status and the rollback command.
7. The rollback is the same change in reverse. After day 14 and the Terraform destroy (S11.3) the
   rollback is the `deploy/prod` tag reset only.
8. After the 14-day soak, crm edits its contributor docs to drop the legacy references.

**CRM-AD-7: the image retains hashed assets of previous releases.** Hashed `static/` chunks are
immutable and their names change per release, so a document opened before a release that later
requests a lazy chunk would get a 404 once its release is gone.
The image build copies the `static/` files of the previous releases into the new image (`COPY --from`
the previously promoted image digests; a Dockerfile cannot read JSON, so the build passes those
digests as build args, or a script generates the stage list from the committed manifest
`config/retained-assets.json`; never `index.html` or other unhashed files), so every image serves its own assets plus those of the
retained releases. Retention is measured from the end of service of a release (the moment it stopped
being the promoted one), not from its build date: keep a release's chunks for at least 7 days
(assumption) after that moment and never fewer than the two previous releases, and never more than
five previous releases (the cap). The first cluster
image is seeded from the S3 `static/` objects of the releases still inside that window, copied in
by the same Dockerfile stage from a directory staged by a maintainer script. The size is bounded in
uncompressed bytes, the unit of CRM-NFR-4 (`docker image inspect` reports uncompressed layers).
No release build exists in this checkout, so the per-release figure is an assumption to be replaced
by the first measured `build/static/`: at most 3 MB uncompressed per release (the measured initial
entrypoint is 388 kB raw and the largest chunk 318 kB raw in `config/performance-budget.json`; the
rest is route chunks, fonts and styles). With the cap of five previous releases the retained assets
add at most 15 MB, more than the 14.25 MB headroom of the 1.25 times 57 MB (71.25 MB) budget over
the 57 MB baseline (today's `serve` image as recorded in the contributor guide; S18.1 re-measures it). The new base drops `serve` and
its `node_modules` but adds the static-web-server binary; the research measures neither, so the
estimate does not show that five releases fit. The retained-assets ceiling is therefore the smaller
of 15 MB and 71.25 MB minus the measured size of the image without retained assets, and the size
gate decides, not the estimate. Retention is max(two previous releases, releases inside 7 days of end of
service), capped at five. When the cap cuts a release that is still inside the 7 days, the oldest is
dropped and the build log names it. The image-size gate (`make test-image`) fails the build above
71.25 MB, and the retained-assets stage fails the build when `static/` of the retained releases
exceeds that ceiling (uncompressed), so the image never grows silently past the budget. The cutover test requests a
lazy chunk that only an older release's `index.html` references and expects 200 with a JavaScript
type. The retention of chunks (at most five previous releases) is not the retention of image digests in the registry; the
GHCR retention of previous digests is a separate figure that S36.44 records (CRM-FR-46), and a rollback
by tag reset needs those digests to exist.

**CRM-AD-10: the prod cutover is a CloudFront origin switch, and crm's origin must be CDN-correct.**
Decision P-D1 and ADR-27 put CloudFront in front of crm in VilnaCRM prod, as a Pulumi value
(`cloudfront.enabled`, S36.12) that is off on-prem, and the cluster edge carries the Coraza rule set,
the rate limit, the country block and the redirect (S36.7 to S36.9). crm does not own the
distribution; it owns what the distribution relies on: the pod sends `Cache-Control` per class
(`no-cache` shell, one year `immutable` hashed files, CRM-FR-6) and `Vary: Accept-Encoding`, so the
distribution needs no crm-specific rule; the distribution adds no response header, so
`config/security-headers.json` stays the single source (CRM-FR-40); and CloudFront fronts only the
`app` and `www.app` hosts, never `api` or `flags`, so the notification stream (CRM-AD-6) crosses no CDN
timeout. The stale-if-error window may serve a cached shell while the origin is down; that shell
names hashed chunks, which the edge cache and the retained assets of CRM-AD-7 still hold, so a stale
shell still loads. Where `cloudfront.enabled` is off the cutover is a DNS change that replaces the alias with the
edge records (the on-prem path), and the same checks run. Consequences: the verify and smoke checks are written against a base URL
variable, so they run unchanged through CloudFront, directly against the edge origin host, or in
test where there is no CloudFront; the prod probes watch both the public host and the origin host so
a CDN-masked origin fault is still seen; and the alias belongs to one distribution at a time, so the
only rollback inside the soak is the reverse move of S36.12. Rejected: importing the old distribution
(the old stack stays frozen and unchanged, ADR-27); AWS WAF on the distribution (not used, ADR-27); a
CDN response-headers policy (a second source of the headers).

## 9. Verification Jobs, probes and the publish gate (S18.7 to S18.9)

```text
push to main -> publish.yml -> org service-publish.yml
     1. make ci-publish-gate on the exact commit      (S18.9, S36.1; red: no image, deploy/ci red)
     2. build and sign the production image and the verify image
Argo CD syncs the release to test
     3. verify Job (verify image)                      (S18.7; reports and summary.json)
     4. Rollouts Job analysis -> deploy/verify         (S36.2; red: abort, deploy/prod does not move)
     5. deploy/prod moves only when deploy/verify and deploy/test-e2e are success (S8.4, S36.3)
prod sync
     6. smoke Job: post-sync and as canary analysis step; fail: abort, roll back (S18.8, S36.4)
     7. content probes every minute: public host and edge origin host (S36.4)
every night
     8. the verify image against test; a red run opens or updates one issue (T18.12.5, S36.5)
```

**CRM-AD-8: one test-only verify image, one base URL variable, one summary file.**

_The image._ The suites run in cluster from a new image, `Verify.Dockerfile` (beside
`Playwright.Dockerfile` and `MemoryLeak.Dockerfile`), on the digest-pinned Playwright base image
that `Playwright.Dockerfile` already uses. It adds the pinned k6 binary built by the builder stage of
`tests/load/dockerfile`, the locked test dependencies (Playwright, Lighthouse CI, memlab), the test
trees (`tests/e2e`, `tests/visual`, `tests/memory-leak`, `tests/load`), `lighthouse/`,
`config/performance-budget.json`, `config/gate-thresholds.manifest.json` and the scripts under
`scripts/ci/`. One Chromium (the Playwright-managed build, passed to Lighthouse and memlab as
`CHROME_PATH`) serves all three browser suites. It is large and test-only: it is never in a prod
values file, and it is outside the 71.25 MB budget of CRM-NFR-4, which covers the production image.
The org publish workflow builds one image per call, so `publish.yml` calls it a second time for the
`verify` target; the digest goes into `release.yaml` and is signed and admitted like the production
digest (open item of S36.2, PRD OQ-10; S36.2 blocks S18.7 for this image, and the `quality_target` result must be shared between the two publish calls so the gate runs once). Rejected: one image per suite (six digests to sign and pin),
running the suites from a GitHub runner (it cannot see the test cluster and is not the Job analysis
that S36.2 requires), and putting the browsers in the production image (it must stay small and
shell-light, CRM-NFR-3).

_The base URL._ The chart sets `VERIFY_BASE_URL` from the route host of the same release
(`https://<host>`, so the edge, its headers and the rule set are exercised) and
`VERIFY_API_URL` from `APP_CONFIG_API_BASE_URL`. The entrypoint maps them to the variables the suites
already read: `REACT_APP_PROD_CONTAINER_API_URL` (Playwright), `LHCI_TARGET_URL` (Lighthouse), the
memlab URL variables, `LOAD_TARGET_URL` (homepage, error pages, password recovery) and
`LOAD_TARGET_URL_SIGNUP` (sign-up, the API host). Nothing else changes in the suites, which is why
the floors stay where they are. The Job holds no secret; its network policy allows egress only to the
two hosts.

_The deployed subset and the full lane._ The specs that need no Mockoon carry the tag `@deployed`, and a
Playwright project `deployed` in `playwright.config.ts` selects them with `VERIFY_BASE_URL` as its base.
The subset is counted in `tests/e2e/deployed-subset.tsv`, created by T18.7.2, which holds the no-Mockoon subset of the 85 spec files today (61 e2e, 24 visual, mobile included), and
may only grow. It does not replace today's binding lane: `batch_pw_load.sh:44-86` runs the full e2e and
visual suites after merge against the production container with Mockoon, so the verify Job also runs
every spec against the published production image with a Mockoon sidecar (T18.7.9), after the subset. A
failure in either step makes `deploy/verify` failure. The k6 sign-up suite runs
only its smoke profile, so the deployed run creates a handful of test users and never meets the
gateway rate limit scenario.

_From results to status._ `scripts/ci/verify-deployed.sh` (POSIX sh) runs the content check first,
because a broken shell makes every other result meaningless, then e2e, visual, Lighthouse desktop,
Lighthouse mobile, memlab and the four k6 suites. Every suite writes its report under `/reports`
(an `emptyDir`), and the runner writes `/reports/summary.json`: the source commit, the base URL and,
per suite, `name`, `status` (`passed`, `failed`, `skipped` or `timeout`), seconds and report path.
The runner exits non-zero unless every suite is `passed`, so a skipped or missing suite is a
failure (fail closed), and the Job has `activeDeadlineSeconds` (assumption: 1800, set from the first
measured run) so a late run is a failure too. The Job exit code is what the Rollouts Job analysis
reads (S36.2); the org step reads `summary.json` from the Job and writes `deploy/verify` with the
report links, and the same file gives the Slack message its author, run link and report link
(S36.17). The Job never writes a GitHub status itself, because it holds no token (CRM-NFR-11, CRM-NFR-17).
Seeded failures are proved in two ways: bats fixtures run the runner with fake suites that exit 0, 1
and 124, and one run in test uses a throwaway values override that points one suite at a deliberate
failure, never a committed values file.

_The production layer._ The smoke Job in prod runs `node /app/scripts/ci/check-deployed-shell.mjs`
from the production image itself (Node is already there for the init renderer, and the script has no
dependency), so prod pulls no second image. The same command runs as a canary analysis step (an `AnalysisTemplate` with the Job provider), so a failed smoke during the prod canary aborts and rolls back the Rollout (P-D6(3)); the post-sync hook alone could not do that. The script issues only GET and HEAD, and a unit test
lists its methods. The probes of S36.4 reuse the same markers through the `probes:` values of the
chart: `/` must contain `<div id="root">`, and the first entry asset named in `/release-manifest.json`
must answer 200 with a type that is not HTML. A failure aborts the canary (S36.6, S36.4).

_The release manifest._ The build writes `release-manifest.json` into `dist` (source commit from a
build argument, hash of the built shell, entry assets). The init step adds `index_sha256`, the hash of
the shell it rendered, so the check compares the served shell with what this pod rendered, not with
the unrendered build (the runtime-config block differs per environment). The manifest is served with
the `no-cache` class and holds no environment value.

_The publish gate._ `make ci-publish-gate` is new and only composes existing phases: `ci-setup`,
`ci-lint` (the 18 `CI_LINT_TARGETS`, which include the TypeScript check), `check-auth-seed-gate` and
`ci-test` (unit and integration). It is `make ci` minus `ci-mutation`, `ci-prod-setup` and
`ci-test-prod`; mutation keeps parity because it was deferred in AWS (crm#285). A bats test fails when a
gate step is missing from the `ci` recipe (T18.9.4). The org plan confirms the target (S18.9). The declaration is a value of `publish.yml`
(`quality_target: ci-publish-gate`) and the org workflow fails closed when it is absent (S36.1).
`make ci` stays the full local flow. It is not the publish precondition, because its mutation phase
(96 shards) and its prod-side phase would duplicate pull-request runs and the verify Job; the
verify Job runs the prod-side suites on the real origin, which is stronger than today's local
container.

_Nightly._ `.github/workflows/nightly-deployed.yml` (T18.12.5, after S18.7, listed under org S36.5) calls the org nightly workflow (S36.5) on a
schedule; it runs the verify image against test and opens or updates one issue on red.

## 10. Previews (S18.2, S18.4, S36.20)

**CRM-AD-9: a preview is the crm chart with `values-preview.yaml`, installed by the org generator in
the test cluster.** Decision P-D2 and ADR-28 change decision D3 to (b): an Argo CD ApplicationSet
pull-request generator creates the namespace `pr-<n>` in the test cluster for crm and website, at
most 3 at once, with a 72 hour TTL, deletion on close and a comment with the URL (S36.20). crm
supplies what the generator installs:

- `deploy/chart/values-preview.yaml`: one replica, a plain Rollout with no canary, small requests set
  from the measured memory of S36.20, the host `pr-<n>.preview.<domain>` (assumption, fixed by
  S36.20), the `APP_CONFIG_*` values of test, `verify` off, the shell check as the post-sync healthcheck
  (it replaces the sandbox healthcheck of `aws/buildspecs/sandbox-crm/healthcheck.yml` in the crm-infrastructure repository: 200, content
  type, `<div id="root">`) and a failure comment on the pull request.
- The image of the pull request. `publish.yml` gains a `pull_request` job that calls the org
  workflow in preview mode for pull requests of the repository itself (never forks), producing a
  digest that is signed but never promoted and writes no release pull request. The exact trigger and
  tag form are fixed by S36.20.
- A demo sign-in seam. The sandbox code detected its host by name; the preview needs the demo login
  without that. `APP_CONFIG_DEMO_LOGIN` is a runtime setting, off by default, that only
  `values-preview.yaml` sets. The init step accepts it only together with `APP_CONFIG_PREVIEW=true`
  and rejects it otherwise, so a prod or test pod cannot enable it; the production CSP profile
  is unchanged. The auth-seed gate (T18.2.6) keeps proving that the preloaded-auth seed and the
  demo markers cannot ship as live code: it asserts the seam is inert when the setting is absent.
  This is an assumption (PRD OQ-6) that S36.20 confirms or replaces; the demo login for sandboxes
  stays removed.

Previews pass through the same edge protections as test (CRM-FR-39). They call the test API from
another origin, so the CORS list of the test gateway must accept the preview origin pattern (S3.10,
E16); the certificate issuer for preview hosts is decided by S36.20 because HTTP-01 cannot issue a
wildcard and Let's Encrypt limits new certificates per registered domain. Rejected: keeping the S3
sandbox (AWS-bound and HTTP only); a preview for every pull request without a cap (node memory);
verify Jobs on previews (they belong to the release in test).

## 11. Delivery signals (S18.10, S18.11)

**CRM-AD-11: the crm route has request counters, the old alarms have successors and the pod stays
quiet.** The pod keeps `--no-request-logging` (CRM-NFR-20). Counters for the Rollouts analysis
and the alerts come from the first source that exists: the pinned static-web-server, if T18.11.2
finds request and status counters, scraped through the chart `ServiceMonitor`; otherwise the edge
per-host metrics of S36.10 (`edge_request_duration_seconds{route="crm"}` or the gateway's
equivalent), which S36.6 maps to the recording rules `service:http_error_ratio:rate5m` and p95 of
S7.4, so the analysis templates need no change. Without a series the analysis would be
inconclusive at every canary and stall promotion, so the test cluster also gets the crm `page fetch`
scenario in the synthetic load of S9.9 (S36.6 uses probe traffic when real traffic is low). The
alert rules of CRM-FR-43 are `PrometheusRule` objects in the crm chart for the crm host (S36.11
holds the platform rules); a rule unit test per alert uses seeded series. The edge access line (S36.10)
carries host, path without query, status, bytes, duration, a hashed client address and a request
id, and S36.15 archives it 365 days. Compression: `compression-static` serves `.br` and `.gz` files
written at image build, so brotli and gzip are served without runtime cost; the gzip byte
budgets stay as measured (they bound the larger of the two encodings), the precompressed copies count
in the image size of CRM-NFR-4, and Lighthouse reads the same bytes the browser gets. The chart
enables the library dashboard (S36.19) with the crm panels of CRM-FR-45. Slack receives the alerts
and the deploy events from the platform (S36.17); crm holds no webhook. Delivery evidence is one
record: time to first byte and p95 from two distant regions for the old and the new stack, the
node-loss recovery time of the crm route (S29.4 drill), the IPv6 position (AAAA exists where
CloudFront is on, so IPv6 is kept; where it is off the ADR states it is not provided) and the GHCR
retention of previous digests, all feeding the crm row of S36.44. Rejected: a per-request log in the
pod (duplicate, and the edge line is archived); a crm-owned Slack webhook (platform concern).

## 12. Architecture decision summary

| Id        | Decision                                                                  | Status   |
| --------- | ------------------------------------------------------------------------- | -------- |
| CRM-AD-1  | One Alpine image: static-web-server plus the Node renderer                | proposed |
| CRM-AD-2  | Init renders a copy of `dist` into an emptyDir, server reads it           | proposed |
| CRM-AD-3  | Keep `security-headers.json`; add a TOML renderer and a profile           | proposed |
| CRM-AD-4  | Non-blocking flag init with a bounded gate and default off                | proposed |
| CRM-AD-5  | Gate in the user-service client layer; flag removed at 100 %              | proposed |
| CRM-AD-6  | SSE test in crm, timeout owned by edge and gateway                        | proposed |
| CRM-AD-7  | Image retains hashed assets of previous releases                          | proposed |
| CRM-AD-8  | One test-only verify image, one base URL variable, one summary            | proposed |
| CRM-AD-9  | A preview is the crm chart with `values-preview.yaml`                     | proposed |
| CRM-AD-10 | The prod cutover is a CloudFront origin switch; the origin is CDN-correct | proposed |
| CRM-AD-11 | Edge or pod counters feed analysis and alerts; the pod stays quiet        | proposed |

`config/docs-policy.json` marks `.dependency-cruiser.js`, `rsbuild.config.ts`, `src/config/**` and
the dependency map as architecture-significant, so the implementation pull request adds
`docs/adr/007-static-web-server-runtime.md` from `docs/adr/template.md` (Deciders line names the
maintainer as the template requires) and the index row, or carries the documented waiver. This
bundle does not write the ADR; S18.1 does.

## 13. Risks

| Id   | Risk                                                                                                     | Mitigation                                                                                                                                              |
| ---- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K-1  | static-web-server lacks an option the plan assumes (R§3)                                                 | S18.1 starts with a container test per capability; deviations recorded                                                                                  |
| K-2  | Protected files wait on the code owner                                                                   | One protected area per pull request; list each in the pull request body                                                                                 |
| K-3  | The web provider uses a route the edge denies                                                            | S28.3 checks it; fall back to the generic OFREP provider                                                                                                |
| K-4  | A flag default off breaks sign-in while the relay is down                                                | Visible unavailable state; the ladder starts with QA only; alert in E9                                                                                  |
| K-5  | Hashed assets differ between CloudFront and cluster after a late release                                 | The asset check runs on the day; a release freeze during the window                                                                                     |
| K-6  | 100 per cent mutation score on new flag code                                                             | Small pure functions, injected provider; no `Stryker disable` without proof                                                                             |
| K-7  | Removing the sandbox branch changes `check-auth-seed-gate.mjs` markers                                   | Update gate and its fixtures together (T18.2.6)                                                                                                         |
| K-8  | The org workflow is not ready when crm is                                                                | Keep `make publish-image`; the chart story is blocked, not forked                                                                                       |
| K-9  | The org publish workflow publishes one image; the verify image is a second one                           | Open item of S36.2 (PRD OQ-10); until it lands S18.7 runs locally with `make test-deployed` and the status stays red                                    |
| K-10 | Suites that were stable on a local container flake or score lower on the real origin and the cluster CPU | Same floors, median of the same runs, fixed CPU requests for the Job, `check-flakes` budget; a floor is never lowered and a quarantine is never allowed |
| K-11 | The k6 sign-up smoke creates users in the test API and can meet its rate limit                           | Smoke profile only, fixed test-user prefix, cleanup left to the user-service test data policy                                                           |
| K-12 | static-web-server exposes no counters, so the analysis finds no series                                   | Edge per-host metrics of S36.10 are the planned source; T18.11.2 records which one is used                                                              |
| K-13 | Previews exhaust node memory, lack a trusted certificate or fail CORS                                    | Cap of 3 and quota (S36.20); issuer decided there; preview origin on the test CORS list (S3.10)                                                         |
| K-14 | The WAF rule set blocks a crm request (a false positive)                                                 | The deployed e2e subset runs in blocking mode in test; 7 days of detection mode first (S36.7); no per-route exception in crm                            |
| K-15 | The demo sign-in seam weakens the auth-seed gate                                                         | The init step rejects it outside preview mode; the gate asserts the seam is inert when unset (T18.2.8)                                                  |
| K-16 | Precompressed copies push the image over the size budget                                                 | `make test-image` counts them; the retained-assets ceiling shrinks first (CRM-AD-7)                                                                     |
