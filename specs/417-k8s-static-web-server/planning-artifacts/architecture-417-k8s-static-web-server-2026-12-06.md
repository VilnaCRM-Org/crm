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
| `test-harness`  | `serve-base`                                           | Unchanged purpose (a separate build of the same commit): compiles the preloaded-auth seed for Playwright and Lighthouse only.                                                            |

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
`scripts/ci/check-deployed-shell.mjs` (the read-only prod smoke, CRM-AD-8) with its shared module `scripts/ci/lib/asset-references.mjs`, both copied by the `Dockerfile` into `/app/scripts/ci/` and `/app/scripts/ci/lib/`, `release-manifest.json`
(written at build, completed by init) and `.br` and `.gz` copies of the compressible files, except `index.html`, which init renders at start and which is therefore never precompressed but compressed at response time by the dynamic `compression` setting of `config/sws.baseline.toml`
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
   Compression is precompressed brotli and gzip (CRM-AD-11), except the rendered shell, which the dynamic `compression` setting compresses at response time; the gzip byte budgets in
   `config/performance-budget.json` (measured with `serve` gzip) keep their meaning.
2. `profile` is `production` or `harness`. `production` drops the loopback entries of
   `connectSrcFromEnv.build` (`REACT_APP_MOCKOON_URL`, `REACT_APP_GRAPHQL_URL`) and of
   `imgSrcFromEnv.build` (`REACT_APP_MOCKOON_URL` only), so the `http://localhost:8080` and `:4000` origins never enter the CSP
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
read-only container test), `ci-publish-gate` (S18.4), `build-verify` and `test-deployed` (S18.7) and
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

| Step today (autorelease.yml)                    | Target                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| verify main tip, version check, changelog, push | unchanged                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `make release-tarball`, `gh release create`     | unchanged (D-5)                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| login GHCR, `make publish-image`                | removed after the org workflow is live                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `attest-build-provenance` image and tarball     | image: org workflow; tarball: unchanged                                                                                                                                                                                                                                                                                                                                                                                                                  |
| cosign keyless image, `sign-blob` tarball       | image: org workflow (keyless and key); tarball: unchanged                                                                                                                                                                                                                                                                                                                                                                                                |
| none                                            | `publish.yml`: calls `service-publish.yml` for the production image with `quality_target: ci-publish-gate` (S18.4; started with `workflow_dispatch` until S18.9 adds the trigger on push to `main` with `paths-ignore: deploy/chart/release.yaml`) and for the rollback image of the release (CRM-AD-7); a second call publishes the verify image with `dockerfile: Verify.Dockerfile` (S18.7); a `pull_request` job calls it in preview mode (CRM-AD-9) |
| none                                            | `ci.yml` calls `service-ci.yml`; `promote.yml` calls `service-promote.yml`                                                                                                                                                                                                                                                                                                                                                                               |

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
3. `scripts/ci/check-asset-parity.mjs <old-origin> <new-origin>` reads the complete asset list of the
   release behind each origin and requests every file of it from the new origin, and exits 1 listing
   the missing ones. The list is the `release-assets.json` of the release (every hashed file of
   `static/`, lazy route chunks included, written by the build from the file listing and not from the
   HTML), or, for an S3 release that has none, the listing of its staged `static/` directory
   (hand-off). A lazy chunk is named in no `index.html`, so the references of the two `index.html`
   files under `/static/` are checked as well but are not the whole check. Every retained release
   (CRM-AD-7), enumerated from the served `release-retained.json`, is checked the same way; an asset fails if its response is not 200 or its Content-Type is `text/html` (the SPA
   shell is a special case). It runs against the cluster origin and, where `cloudfront.enabled` is on,
   against the new distribution under its own `cloudfront.net` name before the alias moves, and the
   deployed-shell check (CRM-FR-33) runs against the same two. A page that is already open keeps requesting chunks of its own release
   after the switch, so the image also retains static assets of older releases (CRM-AD-7 below). Network access only to the two origins named on the command line.
   Fixture tests cover complete, missing asset, a lazy chunk that is in the asset list and in no `index.html`, shell-instead-of-asset, other-HTML-instead-of-asset and redirect cases.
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
   rollback is a new rollback commit on `deploy/prod` only, naming the rollback image of A in the newest rollback map of `release.yaml` (a clean base plus A's own files and the files of the newest image), and it deploys that image (CRM-AD-7), not the
   bare image of the earlier release: a document opened on release B must still load B's own lazy
   chunks after `deploy/prod` goes back to release A, and image A, built before B, does not hold them.
8. After the 14-day soak, crm edits its contributor docs to drop the legacy references.

**CRM-AD-7: the image retains hashed assets of previous releases, and a rollback keeps those of the release it leaves.** Hashed `static/` chunks are
immutable and their names change per release, so a document opened before a release that later
requests a lazy chunk would get a 404 once its release is gone.

_What is copied._ Every image carries `release-assets.json`, the list of its own hashed files (path
and size). The build stage writes it from the file listing of `build/static/`, lazy route chunks
included, before the retained-assets stage runs, so a file inherited from an older release is never
in it. The retained-assets stage copies from each selected image only the files that image's list
names (`COPY --from` the previously promoted image digests; a Dockerfile cannot read JSON, so the
build passes those digests as build args, or a script generates the stage list from the committed
manifest `config/retained-assets.json`; never `index.html` or other unhashed files). Copying a whole
`static/` directory would carry old files forward again: a release would outlive the cap and the
size gate would fail for files nobody asked to keep. With the lists a file exists once, in the image
that built it, and every image serves its own assets plus those of the retained releases.

_The index of retained releases._ An image exposes only its own `release-assets.json`, so the
check could not enumerate the files of the releases it retains. The retained-assets stage therefore
also writes `release-retained.json` into `dist`: one entry per retained release (release id, end of
service, and that release's own file list, copied from the `release-assets.json` of its image).
The file is served, with the `no-cache` class of the shell, the manifest and `release-assets.json` and the normal baseline
headers (the CSP applies as to any response): it holds only file names and sizes of assets that are
served anyway, so it discloses nothing. `no-cache` lets a cache store it but requires revalidation with
the origin before every reuse, so no cache serves a copy from an earlier release without revalidating.
`check-asset-parity.mjs` iterates every entry and requests every listed file, so a retained release
whose lazy chunk is missing fails and is named. A release dropped by the cap leaves the index, which
is the bounded guarantee stated above. The build fails when a release that
`config/retained-assets.json` names, and the cap did not drop, has no entry.

_Which releases, and which limit wins._ Retention is measured from the end of service of a release
(the moment it stopped being the promoted one), not from its build date. That moment is the commit time of
the `deploy/prod` commit that replaced the release as the promoted digest, a rollback commit included; the
publish workflow reads it from the `deploy/prod` history when it writes `config/retained-assets.json`. crm
reads the source; what it means depends on how the org `service-promote.yml` and `service-rollback.yml`
write `deploy/prod`, so the rule needs these write rules. Every promotion and every rollback adds a new
commit to `deploy/prod`: no fast-forward to a `main` commit, no force reset, and the history is never
rewritten. A promotion whose canary aborts is reverted on `deploy/prod` by a new commit, and the derivation
ignores a promotion that a revert undid: that release never became the promoted release (its canary pods may have served traffic, K-17), so it takes no retention slot and is
never the base of a rollback image. The commit time comes before the Rollout completes, by at most the
canary length, so end of service errs early by at most that; this is accepted. Release identity: each
release counts once, keyed by its release id. A rollback commit makes A the current release again, served
from the rollback image; A is not a new release and not a previous one while it serves, and the digest of
the rollback image is never a release of its own. The end of service of a release is the commit time of the
commit that most recently replaced it. The served release is retained too: while A serves, A has no end of
service, yet during the canary of B every `/static/` request reaches the canary Service, so the image of B
must hold A's lazy chunks. The build of B therefore reads the currently served digest from `deploy/prod`
and adds that release's files, from its `release-assets.json`, to the retained set with a provisional end of
service equal to the build time of B's image, recorded as provisional in the entry. It is safe for the
reason given under "Rollback direction": the served release is the newest previous release, so rule (1) keeps
it whatever its timestamp. The next publish replaces the value with the commit time of the `deploy/prod`
commit that replaced it. Releases that have already ended service keep the handling above. The limits apply in this
order. (1) The two previous releases are always kept. (2) A further release is kept for 7 days
(assumption) after its end of service. (3) Never more than five previous releases (the cap): when
six releases end service inside 7 days the cap wins, the oldest is dropped and the build log names
it. (4) The byte ceiling below fails the build; it never drops a release silently. The guarantee for
an open document is therefore bounded: it keeps loading its lazy chunks for as long as its release is
one of the retained ones, and a document of a release dropped by the cap is outside it. The first
cluster image is seeded from the S3 `static/` objects of the releases still inside that window,
copied in by the same Dockerfile stage from a directory staged by a maintainer script, which also
writes the `release-assets.json` of each S3 release from its listing.

_Size._ The size is bounded in uncompressed bytes, the unit of CRM-NFR-4 (`docker image inspect`
reports uncompressed layers). No release build exists in this checkout, so the per-release figure is
an assumption to be replaced by the first measured `build/static/`: at most 3 MB uncompressed per
release (the measured initial entrypoint is 388 kB raw and the largest chunk 318 kB raw in
`config/performance-budget.json`; the rest is route chunks, fonts and styles). With the cap of five
previous releases the retained assets add at most 15 MB, more than the 14.25 MB headroom of the 1.25
times 57 MB (71.25 MB) budget over the 57 MB baseline (today's `serve` image as recorded in the
contributor guide; S18.1 re-measures it). The new base drops `serve` and its `node_modules` but adds
the static-web-server binary; the research measures neither, so the estimate does not show that five
releases fit. The retained-assets ceiling is therefore the smaller of 15 MB and 71.25 MB minus the
measured size of the image without retained assets, and the size gate decides, not the estimate. The
image-size gate (`make test-image`) fails the build above 71.25 MB, and the retained-assets stage
fails the build when the own files of the retained releases exceed that ceiling (uncompressed), so
the image never grows silently past the budget. The cutover test requests a lazy chunk that only a
retained older release names (in its asset list or its `index.html`) and expects 200 with a
JavaScript type. The retention of chunks (at most five previous releases) is not the retention of
image digests in the registry; the GHCR retention of previous digests is a separate figure that
S36.44 records (CRM-FR-46), and a rollback needs those digests to exist.

_Rollback direction._ The retention above looks back; a rollback looks forward. After `deploy/prod`
goes back from release B to release A, a document opened on B asks for B's own chunks, and image A,
built before B, cannot hold them. So every publish of a new release N rebuilds, for every kept previous
release X, a rollback image (Dockerfile target `rollback`) from a clean runtime base: `FROM` the runtime
base stage (the same static-web-server base and configuration layer as a normal release, with no release
files), then `COPY --from` X's digest only X's own files (the files its `release-assets.json` lists, with
its shell template, init files and manifest, and its public-root files: the unhashed files at the
root of `dist`, such as `site.webmanifest`, the favicons and `/ping`, which the shell references) and, explicitly, X's own `release-assets.json`, which is
not among the hashed files it lists and which the next publish reads from the served digest; then
`COPY --from` N's digest N's own files and the set in N's `release-retained.json` except X, excluding
every path that X's own copy already provides (its hashed files, shell template, init files, manifest and public-root files, so N's public-root files are left out too), so each path is in exactly one layer and is never counted
twice against the 71.25 MB gate; and, from N's digest, the smoke checker
`scripts/ci/check-deployed-shell.mjs` with its shared module `scripts/ci/lib/asset-references.mjs`,
because the prod smoke Job runs the checker from the deployed image and the clean base does not carry it;
the index is rewritten; the rewritten index already drops X, because X is the current release
in that image. X's digest is never the `FROM` of the
build: it already holds X's retained set in its layers, and bytes removed in a later layer still count in
the uncompressed image size, so a rollback image started from it could fail the size gate and would grow
when the base is itself a rollback image. Nothing accumulates across rebuilds, because each image is the
clean base plus X's own files plus N's own files and N's set except X, so each file is present once and the size stays about the size of the main image (the same set of files). The rebuilt digests are
recorded in the `release.yaml` of N as a map from release id to rollback digest; they are signed and
admitted like any other image, and the registry retention of S36.44 keeps them while a record references
them. Every rebuilt image passes the same 71.25 MB size gate; if any rebuild fails the gate or the build,
the publish fails, and nothing is skipped silently. The rollback workflow reads the newest record: the map
in the `release.yaml` at the `deploy/prod` tip, which a rollback commit copies unchanged while it sets the
served digest to the rollback image, so the newest record survives consecutive rollbacks. After promoting
A, B and C, rolling C back to B and then B back to A, each deployed image comes from C's record and holds
the files of A, B and C. A rollback, including the rollback commit after day 14, deploys the rollback-image
digest mapped to the target release in that map and not the bare image of the target; the org rollback workflow must
read that map (readiness N-14). The base of the rollback image of C is the release that serves when C is promoted, and `release.yaml`
records the exact digest of that base (A's digest, or the rollback image while one serves). `service-promote.yml` refuses the promotion when the recorded base digest is not the digest
`deploy/prod` currently serves, which covers B's canary aborting and being reverted after C was published;
the recovery is to publish C again, which rebuilds its rollback images from the served release (readiness
N-14, C-8). The size gate runs on every rebuilt image; when the files of A plus those of the new image exceed 71.25 MB the rollback is a revert
release instead: a publish from A's commit with B among the retained releases. Image A carries A's
`release-retained.json`, which does not list B, so the `rollback` target rewrites it. Rule: the index of
the rollback image for X built at the publish of N holds every entry of N's `release-retained.json`
except X, because X is the current release in that image, plus one entry for N (its id, a provisional
end of service equal to the build time of the `rollback` image, recorded as provisional in the entry, and
N's file list from N's `release-assets.json`). The real time does not exist yet, because the image is
built at the publish of N. The provisional value is safe: N is the newest previous release; when the
served release that N retained is not X (a rollback image for an older release), it is the second
newest; rule (1) "the two previous releases are always kept" keeps both whatever their timestamps;
the 7-day window only decides releases beyond the newest two, and the cap counts releases and ignores
timestamps. The next publish rebuilds the index from `config/retained-assets.json` with the real end of
service of B, read from the `deploy/prod` history under the write rules stated in "Which releases, and which limit wins". The cap applies: when adding B makes six releases the oldest is dropped and the
build log names it, and the build fails when a release that `config/retained-assets.json` names, and the
cap did not drop, has no entry, or when B itself has no entry. A fixture proves it (T18.1.7). An abort during a
canary goes back to the stable ReplicaSet, which is image A, so a document that the canary served
can lose a B-only lazy chunk after the abort. That exposure is bounded by the canary weight and step
time and is recorded as K-17.

_Canary direction._ During a canary the stable and the canary pods serve different releases. The
shell of a document may come from either, and its later chunk request can reach the other. The canary
image holds the assets of the stable release (it retains them), so every `/static/` request goes to
the canary Service. The crm chart renders a second `HTTPRoute` that lists the same hostnames as the first (`app`,
`app-k8s` while the parallel host exists, and the edge origin host), with the match
`PathPrefix /static/`, its own route name and the canary Service as its only backend (the Rollouts
plugin edits the weights of the first route only); the shell, the manifest and the API keep the
weighted split. Outside a canary both Services select the same pods, so the rule changes nothing.
This is the behaviour CRM-NFR-7 requires. The mechanism is a choice for the chart and the routing
story: if the library chart or the plugin cannot express it, the route is a template in
`deploy/chart/templates/crm.yaml`, and the open item goes to org S7.8 (the `HTTPRoute` of the
library chart) and S7.2 (its Rollout and canary steps) (readiness N-15).

_Exposure and capacity of the `/static/` route._ The route has a cost. From the first canary step
every `/static/` request, those of documents that the stable pods served included, is answered by
canary pods, whatever the weight of the first route. So the canary must be able to carry all asset
traffic from its first step: the canary steps set `setCanaryScale` (Argo Rollouts) to the full
replica count of the stable set, so the canary runs as many pods as the stable set while it lasts,
and a render test pins it; the namespace quota must admit the doubled pod count (the check is
recorded in the pull request). In prod the canary takes the crm pods from 2 to 4, so the memory
budget of CRM-NFR-6 (about 0.12 GB for two replicas) is exceeded for the length of the canary; this
is accepted and recorded beside the quota check. A fault of the canary on `/static/` now hurts documents of both
releases, so the canary analysis carries a metric on the 5xx of `/static/` on the canary Service
series with `failureLimit: 0`: the first such 5xx aborts the canary. The route's own name lets the
per-route series separate `/static/` from the shell (T18.11.2). The exposure is risk K-17 and a
section of the runbook (T18.12.1). The verify Job is not affected: it is bound to the canary
revision by the canary-only host and the canary Service (CRM-AD-8).

**CRM-AD-10: the prod cutover is a CloudFront origin switch, and crm's origin must be CDN-correct.**
Decision P-D1 and ADR-27 put CloudFront in front of crm in VilnaCRM prod, as a Pulumi value
(`cloudfront.enabled`, S36.12) that is off on-prem, and the cluster edge carries the Coraza rule set,
the rate limit, the country block and the redirect (S36.7 to S36.9). crm does not own the
distribution; it owns what the distribution relies on: the pod sends `Cache-Control` per class
(`no-cache` shell, one year `immutable` hashed files, CRM-FR-6) and `Vary: Accept-Encoding`, so the
distribution needs no crm-specific rule; the distribution adds no response header, so
`config/security-headers.json` stays the single source (CRM-FR-40); and CloudFront fronts only the
`app` and `www.app` hosts, never `api` or `flags`, so the notification stream (CRM-AD-6) crosses no CDN
timeout. The stale-if-error window may serve a cached shell while the origin is down, and the edge cache may
hold the chunks that shell names, but only those it fetched earlier: a chunk the edge never fetched or
has evicted must come from the origin, and the retained assets of CRM-AD-7 sit in the origin image,
so they answer nothing during an origin outage. The cover is best effort, not a promise that a stale
shell loads. It belongs to the accepted single-node trade-off (P-D7, parity row PM-167); the crm row
of the availability record (S36.44, CRM-FR-46) states it, and the owner's signature is stored in
S0.13 with the other exceptions. Where `cloudfront.enabled` is off the cutover is a DNS change that replaces the alias with the
edge records (the on-prem path), and the same checks run. Consequences: the verify and smoke checks are written against a base URL
variable, so they run unchanged through CloudFront, directly against the edge origin host, against one
backend Service, or in test where there is no CloudFront; the prod probes watch both the public host and the origin host so
a CDN-masked origin fault is still seen; and the alias belongs to one distribution at a time, so the
only rollback inside the soak is the reverse move of S36.12. Rejected: importing the old distribution
(the old stack stays frozen and unchanged, ADR-27); AWS WAF on the distribution (not used, ADR-27); a
CDN response-headers policy (a second source of the headers).

## 9. Verification Jobs, probes and the publish gate (S18.7 to S18.9)

```text
push to main -> publish.yml -> org service-publish.yml
     1. make ci-publish-gate on the exact commit      (S18.4, S18.9, S36.1; red: no image, deploy/ci red)
     2. build and sign the production image and the verify image
Argo CD syncs the release to test
     3. verify Job (verify image)                      (S18.7; bound to the canary revision; reports and summary.json)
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
that `Playwright.Dockerfile` already uses. It adds the pinned k6 binary (the builder stage of
`tests/load/dockerfile`, redeclared in the file, see "The full lane in the Job"), the locked test dependencies (Playwright, Lighthouse CI, memlab), the test
trees (`tests/e2e`, `tests/visual`, `tests/memory-leak`, `tests/load`), the shared test trees `tests/builders` and `tests/utils` (the specs import `@tests/builders` and `@tests/utils`), the whole `src/` tree (the specs import `@/` modules, and at load read `src/i18n/localization.json`, the lazy catalog files `src/<catalog>/<locale>.json` of the 11 `lazyCatalogs` entries and `src/config/runtime/app-config-source.ts`) and `config/i18n-catalog-policy.json`, `docker/mockoon/avatar.webp` (read by `avatar-stub.ts` when the module loads), `tsconfig.json`, `tsconfig.paths.json` (the `@tests/*` and `@/*` mappings), `playwright.config.ts` and `.env.example` copied to `.env`, `lighthouse/`,
`config/performance-budget.json`, `config/gate-thresholds.manifest.json` and the scripts under
`scripts/ci/`. One Chromium (the Playwright-managed build, passed to Lighthouse as
`--collect.chromePath` and to memlab as `PUPPETEER_EXECUTABLE_PATH`, because memlab launches through its own puppeteer; the verify image sets `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` so no second browser is downloaded) serves all three browser suites. It is large and test-only: it is never in a prod
values file, and it is outside the 71.25 MB budget of CRM-NFR-4, which covers the production image.
The org publish workflow builds one image per call, so `publish.yml` calls it a second time for
this file (T18.7.1; the quality target has been declared since S18.4): the call names
`dockerfile: Verify.Dockerfile`, because the verify image is a separate file and not a `target` of the
production `Dockerfile`. The org plan does not yet say that the workflow takes a Dockerfile path, so
that input is an item of S36.2 (PRD OQ-10), and S36.2 blocks S18.7 for this image. The digest goes
into `release.yaml` and is signed and admitted like the production digest, and the `quality_target`
result must be shared between the two publish calls so the gate runs once. Rejected: one image per suite (six digests to sign and pin),
running the suites from a GitHub runner (it cannot see the test cluster and is not the Job analysis
that S36.2 requires), and putting the browsers in the production image (it must stay small and
shell-light, CRM-NFR-3).

_The base URL._ The chart sets `VERIFY_BASE_URL` to a canary-only host of the same release
(`https://app-canary.vilnacrmtest.com`, one fixed single-label name in the zone, so the edge, its headers and the rule set are still exercised) and
`VERIFY_API_URL` from `APP_CONFIG_API_BASE_URL`. The canary-only host is a third `HTTPRoute`,
rendered in `values-test.yaml` only, whose only backend is the canary Service (like the `/static/`
route of CRM-AD-7). The route host of the release is not used: in the test canary it is split
between the stable and the canary revision, so a run through it could gate the stable release and
let the canary through. Outside a canary both Services select the same pods, so the nightly run
(T18.12.5) and a rerun see the one running release. No wildcard is assumed: `canary.app.<zone>` would
sit two labels below the zone and no wildcard or preview pattern covers it, and HTTP-01 cannot issue
a wildcard (the preview issuer is still open, section 10). The name has its own DNS record in the
test zone (org S3.7, static A records) and its own HTTP-01 certificate for that single name (org S3.2),
requested as hand-offs in T18.7.7. Until both exist the fallback is the canary Service address for
every suite, and the edge assertions move to the header and rule checks of S18.10. The entrypoint maps them to the variables the suites
already read: `REACT_APP_PROD_CONTAINER_API_URL` (Playwright), `LHCI_TARGET_URL` (Lighthouse, pointed at the harness server on `localhost:3001` of the full lane, not at the canary-only host, and run with the Chromium path and chrome flags of the `Makefile`), the
memlab URL variables (`REACT_APP_PROD_CONTAINER_API_URL` and `REACT_APP_PROD_HOST_API_URL`, both pointed at the harness server on `localhost:3001` of the full lane, with `NODE_ENV=production` and `PUPPETEER_EXECUTABLE_PATH` set to the Chromium), `LOAD_TARGET_URL` (homepage, error pages, password recovery) and
`LOAD_TARGET_URL_SIGNUP` (sign-up, the API host). Nothing else changes in the suites, which is why
the floors stay where they are. The content check compares the shell with the manifest (CRM-FR-33), so it needs one revision and
no edge: the chart also sets `VERIFY_SERVICE_URL`, the address of the canary Service of the same
Rollout, and the runner passes it to the content check as its base URL. Every suite of the Job (the
browser suites, k6, the content check) is therefore bound to the canary revision: the content check
by the Service address, the others by the canary-only host that ends at the same Service. A render
test fails when any of the base URLs is the weighted route host. The Job holds no secret; its
network policy allows egress only to the canary-only host, the canary Service, the API host and the cluster DNS resolver (`kube-dns` in `kube-system`, label `k8s-app: kube-dns`, port 53 over UDP and TCP), without which none of the hostnames resolves. The sign-up suite imports `k6-utils` from `https://jslib.k6.io` through `tests/load/utils/test-data.js`, and k6 fetches a remote module when the script runs, so the verify image bundles every k6 suite with `k6 archive` at build time: the Job runs the archives and needs no egress to `jslib.k6.io`.

_The deployed subset and the full lane._ The specs that need no Mockoon carry the tag `@deployed`, and two
Playwright projects in `playwright.config.ts` select them with `VERIFY_BASE_URL` (the canary-only host) as their base: `deployed-desktop` reuses the `Desktop Chrome` descriptor and launch arguments of the `chromium` project with `testIgnore: DESKTOP_LANE_IGNORE`, and `deployed-mobile` reuses the `Pixel 7` descriptor and launch arguments of the `mobile-chrome` project with `testMatch: MOBILE_LANE`, so a qualifying spec under `tests/e2e/mobile/` or `tests/visual/mobile/` (for example `touch-affordances.spec.ts`) runs with touch and the device pixel ratio it needs, which a desktop project cannot give it. Both filter to `@deployed`, both are registered only when `VERIFY_BASE_URL` is set (the way the file already switches on `isDevMode`) and both are selected with `--project=deployed-desktop --project=deployed-mobile`; no existing `Makefile` command changes.

_Baselines of the deployed projects._ The default snapshot path of `playwright.config.ts` is `{snapshotDir}/{testFileDir}/{testFileName}-snapshots/{arg}{-projectName}{-snapshotSuffix}{ext}` (the dev mode overrides it with `devSnapshotPathTemplate`, which keeps the same tail under `tests/visual/__snapshots__-dev/`), so a project named `deployed-desktop` would look for `{arg}-deployed-desktop-linux.png`, and no spec has such a file: `tests/visual/visual-comparison.auth-skeleton.spec.ts-snapshots/` holds `-chromium-linux.png`, `-firefox-linux.png` and `-webkit-linux.png` files only. Each deployed project therefore sets its own `snapshotPathTemplate`, the default with the project name fixed in place of `{-projectName}`: `deployed-desktop` uses `-chromium`, so its `toHaveScreenshot` calls resolve to the existing `-chromium-linux.png` baselines, and `deployed-mobile` uses `-mobile-chrome`, so the visual specs under `tests/visual/mobile/` resolve to their existing `-mobile-chrome-linux.png` baselines (the auth-skeleton spec is outside the mobile lane and has no `mobile-chrome` baseline, so `deployed-mobile` does not run it). The deployed run never writes or updates a baseline: the Playwright command that `scripts/ci/verify-deployed.sh` runs for the deployed projects passes `--update-snapshots=none` (the cluster Job and `make test-deployed`, which runs the image, both reach that command), because the Playwright default `missing` would write the actual image when a baseline is absent, so a missing baseline fails the test and nothing is written.

The subset is counted in `tests/e2e/deployed-subset.tsv`, created by T18.7.2, which holds the no-Mockoon subset of the 85 spec files today (61 e2e, 24 visual, mobile included), and
may only grow. It does not replace today's binding lane: `batch_pw_load.sh:44-86` runs the full e2e and
visual suites after merge against the compose `prod` service, which builds the `test-harness` target
(a separate build of the same commit with the preloaded-auth seed folded in, `harness` profile) beside Mockoon and
Apollo. So the verify Job also runs every spec that way (T18.7.10), after the subset. A failure in
either step makes `deploy/verify` failure. The deployable production image cannot serve this lane as it ships:
its bundle excludes the seed (the auth-seed gate), so `tests/e2e/modules/home.spec.ts` and every
other spec that calls `seedPreloadedAuthToken` would be redirected to sign-in.

_The full lane in the Job._ The harness the full lane runs against is a separate build from the same commit: the seed is a build-time constant (`ENABLE_PRELOADED_AUTH_TOKEN_SEED`, folded by `rsbuild.config.ts` and tree-shaken to `return null` in production), so the shipped image cannot be turned into a harness by a layer. The justification is that the commit, the rsbuild configuration and the lockfile are the same, and the only difference is the folded seed constant, which the existing auth-seed gate polices. Suites by image: the published production digest, reached through the canary-only host, runs the `@deployed` subset, k6 and the content check; the harness build runs the full e2e and visual suites, Lighthouse desktop and mobile and memlab, with the mocks on localhost. Lighthouse reads the preloaded-auth token (`REACT_APP_LHCI_PRELOADED_AUTH_TOKEN`, `LHCI_PRELOADED_AUTH_TOKEN` in the `Makefile`; the compose file of the CI tests builds the `test-harness` target for it), and the production bundle folds the seed away, so Lighthouse needs the harness. Memlab runs on the harness too: the `target: final` of its compose file is memlab's own runner image, the application it tests is the compose `prod` service (`REACT_APP_PROD_CONTAINER_API_URL=http://prod:3001`), which is the `test-harness` build, and `tests/memory-leak/tests/home.js` navigates to `/` and fails when the page is redirected, which the production bundle does through its protected-route redirect to `/sign-in` (the scenario set is pinned by `tests/unit/memory-leak/scenario-inventory.test.ts`). Lighthouse and memlab therefore measure the harness, served locally by the same static-web-server configuration, and the header and deployed-shell checks on the deployed origin cover the headers and compression of the deployed path. The parity goal is automated tests in CD. The `Dockerfile` default is `REACT_APP_LHCI_PRELOADED_AUTH_TOKEN=""`, so a harness build has no token unless one is passed: the harness stage of `Verify.Dockerfile` is built with `ENABLE_PRELOADED_AUTH_TOKEN_SEED=true` and `REACT_APP_LHCI_PRELOADED_AUTH_TOKEN` set to the fixed non-secret test value of `LHCI_PRELOADED_AUTH_TOKEN` (`Makefile:53`, `lighthouse-preloaded-auth-token`). The harness build compiles that fixed token in, and the compiled fallback in `src/config/env/preloaded-auth-token.ts` signs Lighthouse and memlab in; the seeded specs inject their own window token through `seedPreloadedAuthToken` (`tests/utils/seed-preloaded-auth-token.ts`), which the app reads first; the lane passes no token at run time. It is a test constant for the harness only, and the auth-seed gate keeps it out of the production bundle. `Verify.Dockerfile` also holds the harness build output, the
static-web-server binary and the two mock servers, so the one verify digest holds everything and no
further image is published. A Dockerfile cannot `COPY --from` a stage of another Dockerfile (and
`Mockoon.Dockerfile` has no named stage), so the file is self-contained: it redeclares inside itself
the stages it needs, with the same digests and arguments as their sources: `base` and
`build-test-harness` of `Dockerfile`, the pinned static-web-server release of `sws-tools`, the
`builder` of `Apollo.Dockerfile` and the k6 `builder` of `tests/load/dockerfile`. Mockoon runs on
Alpine and the Playwright base is Ubuntu, so its CLI is not copied: the verify image installs
`@mockoon/cli` at the version of `Mockoon.Dockerfile` and imports the same OpenAPI spec after its
sha256 check. A bats test (T18.7.1) fails when a pin in a redeclared stage differs from its source.
The alternative, BuildKit named build contexts (`--build-context`), would remove the duplication but
needs the org publish workflow to pass them; it is raised with the Dockerfile-path input as an
item of S36.2 and is not assumed.
Inside the Job pod the runner starts Mockoon and Apollo, waits until both answer, starts the harness server on `localhost:3001` with the `harness`
profile, no `APP_CONFIG_REQUIRE`, no `APP_CONFIG_*` URL and `APP_CONFIG_FLAG_USER_SERVICE_K8S_EXPOSURE=true` in the environment of that server process (the shell declares the flag as false, the true value comes from the compose `prod` service (T18.3.5), which the Job bypasses, and the `.env` copy does not reach the renderer, which reads the process environment), so the committed defaults point at
Mockoon on `localhost:8080` and Apollo on `localhost:4000`, as the compose `prod` service does. It
waits until the harness answers on `localhost:3001` and only then calls Playwright directly (`playwright test tests/e2e`, then `playwright test tests/visual`, each with `--project=chromium --project=firefox --project=webkit --project=mobile-chrome --project=mobile-safari`, the five harness projects, so the two deployed projects run only in the deployed lane) with `CI=true` in the runner environment, so `forbidOnly` in `playwright.config.ts` binds and a stray `test.only` fails the Job; the test variables (`REACT_APP_GRAPHQL_URL`, `REACT_APP_MAIN_LANGUAGE=uk` and the rest) come from the `.env` that `Verify.Dockerfile` copies from `.env.example` into the Job workspace, because `playwright.config.ts` loads `.env` from the working directory and the direct commands skip the `make` bootstrap
with `REACT_APP_PROD_CONTAINER_API_URL=http://localhost:3001`, runs Lighthouse with `--collect.chromePath` set to the one Chromium and `--collect.settings.chromeFlags="--no-sandbox --disable-dev-shm-usage --disable-gpu --headless=new"` as the `Makefile` does (`LHCI_CHROME_PATH_ARG`, `LHCI_CHROME_FLAGS_ARG`; the `lighthouserc` files set neither, so the direct run needs them), and runs memlab with `NODE_ENV=production`, `PUPPETEER_EXECUTABLE_PATH` set to the one Chromium and both `REACT_APP_PROD_CONTAINER_API_URL` and `REACT_APP_PROD_HOST_API_URL` set to `http://localhost:3001` in the runner environment (memlab loads `.env` with plain dotenv, which does not expand the `${WEBSITE_DOMAIN}:${PROD_PORT}` placeholders of `.env.example` and does not override a variable already set, and with `NODE_ENV` unset `scenario-builder.js` reads the host variable; the compose stack of memlab sets `NODE_ENV=production` as the runner does, and points the container URL at `http://prod:3001` and the host URL at `http://localhost:3001`; the Job sets both URLs to `http://localhost:3001`, because the pod has no `prod` service), all inside the one Job deadline. It does not call `make test-e2e` or
`make test-visual`: both depend on `start-prod` and run Playwright through Docker Compose, which a Job
pod does not have. The cluster key `APP_CONFIG_API_BASE_URL` and `VERIFY_API_URL` feed the deployed
subset only, so this lane cannot reach the test API, and the `production` profile, which rejects
loopback values, applies to the deployed image only. The harness build carries the seed, so the
protected home route opens there. The deployed subset runs no spec that needs a login (a test fails
when a `@deployed` spec imports `seed-preloaded-auth-token`), and no run logs in on the deployed
origin, because the Job holds no secret (CRM-NFR-11, CRM-NFR-17) and the seed stays out of
production. Protected routes are therefore exercised in the harness lane only. The k6 sign-up suite runs
only its smoke profile, so the deployed run creates a handful of test users and never meets the
gateway rate limit scenario.

_From results to status._ `scripts/ci/verify-deployed.sh` (POSIX sh) runs the content check first,
because a broken shell makes every other result meaningless, then e2e, visual, Lighthouse desktop,
Lighthouse mobile, memlab and the four k6 suites. Every suite writes its report under `/reports`
(an `emptyDir`), and the runner writes `/reports/summary.json`: the source commit, the base URL and,
per suite, `name`, `status` (`passed`, `failed`, `skipped` or `timeout`), seconds and report path.
The runner exits non-zero unless every suite is `passed`, so a skipped or missing suite is a
failure (fail closed). The Job has `restartPolicy: Never`, `backoffLimit: 0` and one
`activeDeadlineSeconds` (assumption: 3600, set from the first measured run) that covers the whole
runner, the full lane included; the runner's own total deadline is 120 seconds lower, so that it
writes `summary.json` with `timeout` before the pod is stopped. A missed deadline is a failure, never
a retry or a pass (org S36.2). The Job exit code is what the Rollouts Job analysis
reads (S36.2); the org step reads `summary.json` from the Job and writes `deploy/verify` with the
report links, and the same file gives the Slack message its author, run link and report link
(S36.17). The Job never writes a GitHub status itself, because it holds no token (CRM-NFR-11, CRM-NFR-17).
Seeded failures are proved in two ways: bats fixtures run the runner with fake suites that exit 0, 1
and 124, and one run in test uses a throwaway values override that points one suite at a deliberate
failure, never a committed values file.

_The production layer._ The smoke Job in prod runs `node /app/scripts/ci/check-deployed-shell.mjs`
from the production image itself (Node is already there for the init renderer, and the script imports only its shared module `scripts/ci/lib/asset-references.mjs`, which the image carries too), so prod pulls no second image. The same command runs as a canary analysis step (an `AnalysisTemplate` with the Job provider), so a failed smoke during the prod canary aborts and rolls back the Rollout (P-D6(3)); the post-sync hook alone could not do that. The script issues only GET and HEAD, and a unit test
lists its methods. Its `--base-url` is the address of one backend Service of the chart, the canary
Service in the canary analysis step and the stable Service in the post-sync run, so the shell, the
manifest, the routes and the assets of one run come from one revision; the weighted public host
would split them, and the hash rule would then fail a healthy canary. A chart render test pins the
base URL to a Service address, and a split fixture shows that a bound run passes and a mixed run
fails (CRM-FR-33, CRM-FR-35). The probes of S36.4 reuse the same markers through the `probes:` values of the
chart: `/` must contain `<div id="root">`, and the first entry asset named in `/release-manifest.json`
must answer 200 with a type that is not HTML. A failure aborts the canary (S36.6, S36.4).

_The release manifest._ The build writes `release-manifest.json` into `dist` (source commit from a
build argument, hash of the built shell, entry assets; `release-assets.json` of CRM-AD-7 is written beside it). The init step adds `index_sha256`, the hash of
the shell it rendered, so the check compares the served shell with what this pod rendered, not with
the unrendered build (the runtime-config block differs per environment). The manifest and `release-assets.json` (which the checker reads, through the new
distribution as well) are served with the `no-cache` class; the manifest holds no environment value.

_The publish gate._ `make ci-publish-gate` is new and only composes existing phases: `ci-setup`,
`ci-lint` (the 18 `CI_LINT_TARGETS`, which include the TypeScript check), `check-auth-seed-gate` and
`ci-test` (unit and integration). It is `make ci` minus `ci-mutation`, `ci-prod-setup` and
`ci-test-prod`; mutation keeps parity because it was deferred in AWS (crm#285). A bats test fails when a
gate step is missing from the `ci` recipe (T18.4.13). The org plan confirms the target (S18.9). The declaration is a value of `publish.yml`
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
  S36.20), the `APP_CONFIG_*` values of test, `verify` off, the shell check as the post-sync healthcheck added by T18.8.4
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
written at image build (the rendered `index.html` excepted, compressed at response time by the dynamic `compression` setting), so brotli and gzip are served without runtime cost; the gzip byte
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

| Id        | Decision                                                                                          | Status   |
| --------- | ------------------------------------------------------------------------------------------------- | -------- |
| CRM-AD-1  | One Alpine image: static-web-server plus the Node renderer                                        | proposed |
| CRM-AD-2  | Init renders a copy of `dist` into an emptyDir, server reads it                                   | proposed |
| CRM-AD-3  | Keep `security-headers.json`; add a TOML renderer and a profile                                   | proposed |
| CRM-AD-4  | Non-blocking flag init with a bounded gate and default off                                        | proposed |
| CRM-AD-5  | Gate in the user-service client layer; flag removed at 100 %                                      | proposed |
| CRM-AD-6  | SSE test in crm, timeout owned by edge and gateway                                                | proposed |
| CRM-AD-7  | Image retains hashed assets of previous releases; a rollback keeps those of the release it leaves | proposed |
| CRM-AD-8  | One test-only verify image, one base URL variable, one summary                                    | proposed |
| CRM-AD-9  | A preview is the crm chart with `values-preview.yaml`                                             | proposed |
| CRM-AD-10 | The prod cutover is a CloudFront origin switch; the origin is CDN-correct                         | proposed |
| CRM-AD-11 | Edge or pod counters feed analysis and alerts; the pod stays quiet                                | proposed |

`config/docs-policy.json` marks `.dependency-cruiser.js`, `rsbuild.config.ts`, `src/config/**` and
the dependency map as architecture-significant, so the implementation pull request adds
`docs/adr/007-static-web-server-runtime.md` from `docs/adr/template.md` (Deciders line names the
maintainer as the template requires) and the index row, or carries the documented waiver. This
bundle does not write the ADR; S18.1 does.

## 13. Risks

| Id   | Risk                                                                                                                                                                                                                                                         | Mitigation                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K-1  | static-web-server lacks an option the plan assumes (R§3)                                                                                                                                                                                                     | S18.1 starts with a container test per capability; deviations recorded                                                                                                                                                                                                                                                                                                                                              |
| K-2  | Protected files wait on the code owner                                                                                                                                                                                                                       | One protected area per pull request; list each in the pull request body                                                                                                                                                                                                                                                                                                                                             |
| K-3  | The web provider uses a route the edge denies                                                                                                                                                                                                                | S28.3 checks it; fall back to the generic OFREP provider                                                                                                                                                                                                                                                                                                                                                            |
| K-4  | A flag default off breaks sign-in while the relay is down                                                                                                                                                                                                    | Visible unavailable state; the ladder starts with QA only; alert in E9                                                                                                                                                                                                                                                                                                                                              |
| K-5  | Hashed assets differ between CloudFront and cluster after a late release                                                                                                                                                                                     | The asset check runs on the day; a release freeze during the window                                                                                                                                                                                                                                                                                                                                                 |
| K-6  | 100 per cent mutation score on new flag code                                                                                                                                                                                                                 | Small pure functions, injected provider; no `Stryker disable` without proof                                                                                                                                                                                                                                                                                                                                         |
| K-7  | Removing the sandbox branch changes `check-auth-seed-gate.mjs` markers                                                                                                                                                                                       | Update gate and its fixtures together (T18.2.6)                                                                                                                                                                                                                                                                                                                                                                     |
| K-8  | The org workflow is not ready when crm is                                                                                                                                                                                                                    | Keep `make publish-image`; the chart story is blocked, not forked                                                                                                                                                                                                                                                                                                                                                   |
| K-9  | The org publish workflow publishes one image; the verify image is a second one                                                                                                                                                                               | Open item of S36.2 (PRD OQ-10); until it lands S18.7 runs locally with `make test-deployed` and the status stays red                                                                                                                                                                                                                                                                                                |
| K-10 | Suites that were stable on a local container flake or score lower on the real origin and the cluster CPU                                                                                                                                                     | Same floors, median of the same runs, fixed CPU requests for the Job, `check-flakes` budget; a floor is never lowered and a quarantine is never allowed                                                                                                                                                                                                                                                             |
| K-11 | The k6 sign-up smoke creates users in the test API and can meet its rate limit                                                                                                                                                                               | Smoke profile only, fixed test-user prefix, cleanup left to the user-service test data policy                                                                                                                                                                                                                                                                                                                       |
| K-12 | static-web-server exposes no counters, so the analysis finds no series                                                                                                                                                                                       | Edge per-host metrics of S36.10 are the planned source; T18.11.2 records which one is used                                                                                                                                                                                                                                                                                                                          |
| K-13 | Previews exhaust node memory, lack a trusted certificate or fail CORS                                                                                                                                                                                        | Cap of 3 and quota (S36.20); issuer decided there; preview origin on the test CORS list (S3.10)                                                                                                                                                                                                                                                                                                                     |
| K-14 | The WAF rule set blocks a crm request (a false positive)                                                                                                                                                                                                     | The deployed e2e subset runs in blocking mode in test; 7 days of detection mode first (S36.7); no per-route exception in crm                                                                                                                                                                                                                                                                                        |
| K-15 | The demo sign-in seam weakens the auth-seed gate                                                                                                                                                                                                             | The init step rejects it outside preview mode; the gate asserts the seam is inert when unset (T18.2.8)                                                                                                                                                                                                                                                                                                              |
| K-16 | Precompressed copies push the image over the size budget                                                                                                                                                                                                     | `make test-image` counts them; the retained-assets ceiling shrinks first (CRM-AD-7)                                                                                                                                                                                                                                                                                                                                 |
| K-17 | A document opened on a canary release that is aborted, or on a release that a rollback leaves, asks for a lazy chunk that no running pod holds; and from the first canary step every `/static/` request, stable documents included, is served by canary pods | The rollback image covers a rollback (CRM-AD-7); an abort leaves an exposure bounded by canary weight and step time, written in the runbook (T18.12.1); the canary runs at the full replica count of the stable set (`setCanaryScale`, T18.4.2) and the analysis aborts on the first 5xx of `/static/` on the canary Service (`failureLimit: 0`, T18.11.2); continuity test and rollback drill (T18.11.5, T18.12.4) |
