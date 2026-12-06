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
ADR-15 in `specs/issue-307-k8s-native-platform/architecture.md` in VilnaCRM-Org/bootstrap-infrastructure#311.
This file holds the crm-level decisions, numbered `CRM-AD-n`.

## 1. Current and target

```text
Today
  push to main -> main-verification -> autorelease
       -> changelog, tarball, GitHub Release
       -> make publish-image (single-arch) -> attest -> cosign (keyless)
  S3 + CloudFront site fed by the AWS CodePipeline layer (not in this repo)
  PR -> sandbox-creating.yml -> CodePipeline -> S3 sandbox site

Target
  push to main -> main-verification -> autorelease   (changelog, tarball, Release: unchanged)
  push to main -> publish.yml -> org service-publish.yml
       -> multi-arch image by digest, SBOM, provenance, cosign keyless + key
       -> chart pushed to oci://ghcr.io/vilnacrm-org/charts/crm
       -> release PR editing only deploy/chart/release.yaml
  Argo CD ApplicationSet (test: main, prod: deploy/prod) -> Rollout of 2 pods
       pod: init container (render) -> emptyDir -> static-web-server (read-only root)
       edge HTTPRoute app.<domain>   (parallel app-k8s.<domain> until the switch)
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

**Multi-arch.** Base images are pinned by index digest (S24.1 verifies arm64). The `rca` stage
already branches on `TARGETARCH` and stays test-only. `make publish-image` is kept until the org
workflow is live (OQ-4), then deleted.

## 3. Runtime configuration (S18.1)

Today `scripts/docker-entrypoint.sh` renders at start. Target: a `render-runtime.js` wrapper.

| Setting                              | Mode                | Notes                                                               |
| ------------------------------------ | ------------------- | ------------------------------------------------------------------- |
| `APP_CONFIG_API_BASE_URL`            | required in cluster | existing key `apiBaseUrl`                                           |
| `APP_CONFIG_GRAPHQL_URL`             | required in cluster | existing                                                            |
| `APP_CONFIG_NOTIFICATION_EVENTS_URL` | required in cluster | existing                                                            |
| `APP_CONFIG_AVATAR_ORIGIN`           | optional            | existing, CSP `img-src` only                                        |
| `APP_CONFIG_FLAGS_ENDPOINT`          | required in cluster | new key `flagsEndpoint`, schema `HttpUrl`, CSP `connect-src`        |
| `APP_CONFIG_FLAG_<NAME>`             | optional            | existing, feeds the in-memory provider only when no endpoint is set |
| `APP_CONFIG_REQUIRE`                 | switch              | new; `true` in the chart, unset in compose. Selects cluster mode.   |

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
   Compression stays gzip so the Lighthouse byte budgets in `config/performance-budget.json`
   (measured with `serve` gzip) keep their meaning.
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
    release.yaml          written only by the org GitHub App
    templates/crm.yaml    {{ include "vilna-service.all" . }}
    tests/                helm-unittest
  flags/{test,prod}.yaml
  Tiltfile
```

New make targets (added with help text, listed in the story): `lint-chart` (helm lint and
kubeconform over the three values files), `test-chart` (helm-unittest) and `test-image` (the
read-only container test). They run in a pinned container like `lint-shell` and `lint-actionlint`.
Chart templates are named `*.yaml`; the repository's Prettier and yamlfmt configuration needs one
ignore rule for `deploy/chart/templates/**`, which is protected configuration and goes to a
maintainer under the approval label (the org plan records the same step, strategy 4.2).

**CRM-AD-6: SSE does not traverse the crm pods.** `notificationEventsUrl` points at
`api.<domain>`; the browser opens the stream cross-origin. crm therefore owns a test and the CSP
entry, and E26 and E17 own the idle timeout. The Playwright spec runs against the local Tilt stack
or the test cluster and holds the subscription across two heartbeats (CRM-FR-20).

## 7. Release train (S18.4, E6, E8)

| Step today (autorelease.yml)                    | Target                                                                                                   |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| verify main tip, version check, changelog, push | unchanged                                                                                                |
| `make release-tarball`, `gh release create`     | unchanged (D-5)                                                                                          |
| login GHCR, `make publish-image`                | removed after the org workflow is live                                                                   |
| `attest-build-provenance` image and tarball     | image: org workflow; tarball: unchanged                                                                  |
| cosign keyless image, `sign-blob` tarball       | image: org workflow (keyless and key); tarball: unchanged                                                |
| none                                            | `publish.yml`: on push to `main`, `paths-ignore: deploy/chart/release.yaml`, calls `service-publish.yml` |
| none                                            | `ci.yml` calls `service-ci.yml`; `promote.yml` calls `service-promote.yml`                               |

`.github/workflows/**` is CODEOWNERS-protected, so these edits ride a maintainer-reviewed pull
request. During the overlap both paths push the image; the digest recorded by the org workflow is
the one Argo CD uses. `tests/bats/release_train.bats` and `tests/unit/tooling/main-verification.test.ts`
pin the old steps and are edited in the same change as the workflow, never relaxed.

## 8. Cutover (S18.5, S18.6)

1. Until the switch the old pipeline keeps feeding S3; CloudFront stays current and is the rollback.
2. The prod Rollout is promoted through `deploy/prod`, canary and analysis as for any service, and is
   reachable on `app-k8s.<domain>` (values-prod adds the second `HTTPRoute` host).
3. `scripts/ci/check-asset-parity.mjs <cloudfront-origin> <cluster-origin>` fetches both
   `index.html`, extracts every `src`, `href` and preload reference under `/static/`, requests each
   from the cluster, and exits 1 listing the missing ones; an asset fails if its response is not 200 or its Content-Type is `text/html` (the SPA
   shell is a special case). A page that is already open keeps requesting chunks of its own release
   after the switch, so the image also retains static assets of older releases (CRM-AD-7 below). Network access only to the two origins named on the command line.
   Fixture tests cover complete, missing asset, shell-instead-of-asset, other-HTML-instead-of-asset and redirect cases.
4. k6 probes (`tests/load/cutover.js`, new) run against both hosts for the window, and include a lazy
   route chunk of an older release requested as an already-open document would (see CRM-AD-7).
5. A human runs the Pulumi change (S3.11 rehearsed it on the test zone). crm provides the evidence
   pack: asset check output, k6 report, Rollout status and the rollback command.
6. After the 14-day soak, crm edits its contributor docs to drop the legacy references.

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
type.

## 9. Architecture decision summary

| Id       | Decision                                                        | Status   |
| -------- | --------------------------------------------------------------- | -------- |
| CRM-AD-1 | One Alpine image: static-web-server plus the Node renderer      | proposed |
| CRM-AD-2 | Init renders a copy of `dist` into an emptyDir, server reads it | proposed |
| CRM-AD-3 | Keep `security-headers.json`; add a TOML renderer and a profile | proposed |
| CRM-AD-4 | Non-blocking flag init with a bounded gate and default off      | proposed |
| CRM-AD-5 | Gate in the user-service client layer; flag removed at 100 %    | proposed |
| CRM-AD-6 | SSE test in crm, timeout owned by edge and gateway              | proposed |
| CRM-AD-7 | Image retains hashed assets of previous releases                | proposed |

`config/docs-policy.json` marks `.dependency-cruiser.js`, `rsbuild.config.ts`, `src/config/**` and
the dependency map as architecture-significant, so the implementation pull request adds
`docs/adr/007-static-web-server-runtime.md` from `docs/adr/template.md` (Deciders line names the
maintainer as the template requires) and the index row, or carries the documented waiver. This
bundle does not write the ADR; S18.1 does.

## 10. Risks

| Id  | Risk                                                                     | Mitigation                                                                  |
| --- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| K-1 | static-web-server lacks an option the plan assumes (R§3)                 | S18.1 starts with a container test per capability; deviations recorded      |
| K-2 | Protected files wait on the code owner                                   | One protected area per pull request; list each in the pull request body     |
| K-3 | The web provider uses a route the edge denies                            | S28.3 checks it; fall back to the generic OFREP provider                    |
| K-4 | A flag default off breaks sign-in while the relay is down                | Visible unavailable state; the ladder starts with QA only; alert in E9      |
| K-5 | Hashed assets differ between CloudFront and cluster after a late release | The asset check runs on the day; a release freeze during the window         |
| K-6 | 100 per cent mutation score on new flag code                             | Small pure functions, injected provider; no `Stryker disable` without proof |
| K-7 | Removing the sandbox branch changes `check-auth-seed-gate.mjs` markers   | Update gate and its fixtures together (T18.2.6)                             |
| K-8 | The org workflow is not ready when crm is                                | Keep `make publish-image`; the chart story is blocked, not forked           |
