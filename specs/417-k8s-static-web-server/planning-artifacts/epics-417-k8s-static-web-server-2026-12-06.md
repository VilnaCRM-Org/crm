---
status: complete
workflowType: epics-and-stories
project_name: crm
date: 2026-12-06
feature: k8s-static-web-server
issue: 417
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/417
inputDocuments:
  - specs/417-k8s-static-web-server/planning-artifacts/prd-417-k8s-static-web-server-2026-12-06.md
  - specs/417-k8s-static-web-server/planning-artifacts/architecture-417-k8s-static-web-server-2026-12-06.md
---

# Epics and stories: crm on Kubernetes (#417)

Predecessors: [PRD](./prd-417-k8s-static-web-server-2026-12-06.md) and
[architecture](./architecture-417-k8s-static-web-server-2026-12-06.md). Org story ids are inherited
from `specs/issue-307-k8s-native-platform/epics.md` in VilnaCRM-Org/bootstrap-infrastructure#311.
Each story lists its tasks (`T<story>.<n>`), the files they touch, the make targets that prove
them, and acceptance criteria in Given/When/Then form. Every pull request names the issue:
`type(#417): subject`.

**Pull-request slicing.** Protected paths (`Dockerfile`, `scripts/`, `config/`, `Makefile`,
`.github/workflows/`, `docker-compose*.yml`, `SECURITY.md`) need the code owner, so each story is
cut into pull requests that finish one at a time (CI is never flooded). Suggested order:
S28.3, S18.1, S18.2, S18.3, S20.2, S20.3, S18.4, S18.5, S18.6.

## Epic E18: Serve crm from Kubernetes with static-web-server

Phase P4. Org dependencies: E3, E7, E8, E14, E24, E28. FR and NFR: FR-22, FR-25, FR-60, FR-74,
FR-75. Org estimate 15 engineer-days for six stories; the repo-level breakdown below sums to 19
days because the org text omitted the sandbox-code removal, the header renderer and the
generator profile (research R§2, R§4). Variance recorded in the readiness report.

### S18.1 static-web-server image with runtime config (3 days)

Refines CRM-FR-1 to CRM-FR-7, CRM-FR-24. Blocked by S7.8 (init-container pattern in the library
chart) for the chart half only; the image half can start at once. Depends on S24.1 for the arm64
verification of the static-web-server base.

| Task    | Work                                                                                                                                                                                                                                                                                                     | Files                                                                                                                                                                                     |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T18.1.1 | Pin the static-web-server release at least 14 days old; record its capability list against R§3 (incl. 404 for a missing path with an extension, gzip, header rules on fallback responses, request logging off as `--no-request-logging` does today) in a test file that fails when an option is missing. | `Dockerfile` (stage `sws-tools`), `tests/unit/tooling/sws-capabilities.test.ts` (new)                                                                                                     |
| T18.1.2 | Replace `serve-tools` and the `serve` copy with the binary; keep the ENTRYPOINT (init renderer, then `exec` of the CMD) and set the CMD to the server; keep user `node`, port 3001.                                                                                                                      | `Dockerfile`                                                                                                                                                                              |
| T18.1.3 | Add `scripts/render-runtime.js`: copy `dist` to `/runtime/dist`, call the two renderers there, write `/runtime/sws.toml`; add cluster mode (`APP_CONFIG_REQUIRE`).                                                                                                                                       | `scripts/render-runtime.js` (new), `scripts/render-app-config.js`, tests under `tests/unit/scripts/`                                                                                      |
| T18.1.4 | Add `renderServerConfig` and the profile argument; add `config/sws.baseline.toml`; retire the root `serve.json` and the image path `/app/config/serve.json`; rename `scripts/generate-serve-config.js` to `scripts/generate-server-config.js`.                                                           | `scripts/security-headers.js`, `scripts/generate-serve-config.js` renamed to `scripts/generate-server-config.js`, `serve.json` (delete), `config/sws.baseline.toml`, `Makefile` variables |
| T18.1.5 | Add `public/ping`; point the Docker `HEALTHCHECK` and compose probes at `/ping`.                                                                                                                                                                                                                         | `public/ping` (new), `Dockerfile`, `docker-compose.test.yml`                                                                                                                              |
| T18.1.6 | Make the stages build for both architectures: `--platform=$BUILDPLATFORM` on `base` and `build`, digest-pinned indexes.                                                                                                                                                                                  | `Dockerfile`                                                                                                                                                                              |
| T18.1.7 | Container test target `test-image`: read-only root, tmpfs `/runtime`, `/` 200, deep link 200, missing asset 404, missing variable fails; record the `docker image inspect` size and fail above 1.25 times 57 MB (CRM-NFR-4); run on both architectures in CI.                                            | `Makefile` (new target), `scripts/ci/check-image-readonly.sh` (new), `tests/bats/image_readonly.bats` (new), `tests/bats/make-target-coverage.tsv`                                        |
| T18.1.8 | Extend `check-security-headers.mjs` to read the new baseline, assert cache classes and the profile; keep the two-boot design.                                                                                                                                                                            | `scripts/ci/check-security-headers.mjs`, `scripts/ci/check-security-headers.sh`                                                                                                           |
| T18.1.9 | Write ADR 007 (static-web-server runtime) and its index row; update `README.md`, `CONTRIBUTING.md` (security headers section), `docs/feature-flags.md` and the `serve@14` notes in `config/performance-budget.json` (rationale only, no limit changed).                                                  | `docs/adr/007-static-web-server-runtime.md`, `docs/adr/README.md`, docs                                                                                                                   |

Acceptance:

- Given the `production` image run with `--read-only` and a tmpfs at `/runtime`, When `GET /`,
  `GET /forbidden` and `GET /static/<hashed>.js` are requested, Then they return 200, 200 and 200,
  and `GET /static/missing.js` returns 404.
- Given `APP_CONFIG_REQUIRE=true` and no `APP_CONFIG_API_BASE_URL`, When the init command runs,
  Then it exits 1 with `render-runtime: APP_CONFIG_API_BASE_URL is required` and nothing is served.
- Given `APP_CONFIG_REQUIRE=true` and each of `APP_CONFIG_API_BASE_URL`, `APP_CONFIG_GRAPHQL_URL`,
  `APP_CONFIG_NOTIFICATION_EVENTS_URL` and `APP_CONFIG_FLAGS_ENDPOINT` set to a non-HTTP(S) value
  such as `ftp://flags`, When the init command runs, Then it exits 1 with
  `render-runtime: <VARIABLE> is invalid` naming that variable and nothing is served.
- Given the committed policy, When `make lint-security-headers` runs after a manual edit of the
  baseline file, Then it fails.
- Given the built image index, When `docker buildx imagetools inspect` runs, Then it lists
  `linux/amd64` and `linux/arm64`.

Verification: `make test-image` (new), `make check-security-headers`, `make lint-security-headers`,
`make test-unit-client`, `make test-e2e`, `make scan-image`, `make lint`.

### S18.2 CSP, header variables and sandbox workflows (3 days)

Refines CRM-FR-8 to CRM-FR-11. Depends on S18.1 and S30.6 (decision D3 recorded).

| Task    | Work                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Files                                                                                                                                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T18.2.1 | Add the `production` and `harness` profiles to the renderer; the `production` target uses the first; the `test-harness` target the second.                                                                                                                                                                                                                                                                                                                  | `scripts/security-headers.js`, `Dockerfile`, tests                                                                                                                                                                        |
| T18.2.2 | Remove `REACT_APP_CONTINUOUS_DEPLOYMENT_HEADER_*`: `.env.example`, `playwright.config.ts` (`cdHeaderName`, `cdHeaderValue`, the extra HTTP headers), `tests/memory-leak/utils/scenario-builder.js` (required-variable list and `setExtraHTTPHeaders`), `docker-compose.memory-leak.yml`, `scripts/ci/batch_lhci_leak.sh`; keep `make check-env-sync` green.                                                                                                 | listed files, `tests/unit/` cases that mention the names                                                                                                                                                                  |
| T18.2.3 | Add the `localhost` assertion and a repository grep test for the removed names (`aws-cf-cd`, `CONTINUOUS_DEPLOYMENT`, `sandbox-crm`) outside `specs/`, `CHANGELOG.md` and the test's own source; build the search terms indirectly or exclude the test file, so the test does not match itself. Until the T18.2.5 hand-off lands, the test carries an explicit allowlist of the steering files (`AGENTS.md`, `CLAUDE.md`, `SECURITY.md`) that only shrinks. | `scripts/ci/check-security-headers.mjs`, `tests/unit/tooling/legacy-delivery-gone.test.ts` (new)                                                                                                                          |
| T18.2.4 | Delete `sandbox-creating.yml` and `sandbox-deleting.yml`; remove the two README rows.                                                                                                                                                                                                                                                                                                                                                                       | `.github/workflows/`, `README.md`                                                                                                                                                                                         |
| T18.2.5 | Rewrite the contributor guide section "Pull-request sandboxes and the demo login" to the development demo login only; ask a maintainer for the `SECURITY.md` demo-credential lines, the `CLAUDE.md` sandbox section, the `AGENTS.md` demo-login note (`sandbox-crm-*` host) and the `.claude/react-sdlc.yml` workflow list (steering files, never edited by an agent).                                                                                      | `CONTRIBUTING.md`; hand-off note in the pull request                                                                                                                                                                      |
| T18.2.6 | Remove the sandbox hostname branch of `SandboxDemoSessionProvider` and its tests; remove `pluginSpaFallbackDocument` (the `404.html` copy) and its registration; invert `check-auth-seed-gate.mjs`: the deployable bundle must no longer carry the demo markers or a `404.html`; update its fixtures and `src/config/env/README.md`; keep 100 per cent coverage and mutation score.                                                                         | `src/config/env/sandbox-demo-session-provider.ts`, `rsbuild.config.ts`, `scripts/spa-fallback-document-plugin.ts` (delete), `scripts/ci/check-auth-seed-gate.mjs`, `src/config/env/README.md`, unit and integration tests |
| T18.2.7 | Ask a maintainer to remove the repository variables `AWS_REGION` and `PROD_AWS_ACCOUNT_ID` after the workflows are gone (settings, human-only).                                                                                                                                                                                                                                                                                                             | pull-request note                                                                                                                                                                                                         |

Acceptance:

- Given the production profile, When the header lint runs, Then the CSP contains no `localhost`,
  `127.0.0.1` or `[::1]` and the locked directives and floors are unchanged.
- Given the repository, When the legacy-delivery test scans tracked files, Then it finds no
  `sandbox-crm`, `aws-cf-cd` or `CONTINUOUS_DEPLOYMENT` outside `specs/`, `CHANGELOG.md` and the test's own source.
- Given a non-development hostname, When the demo provider is asked to sign in, Then it is inert.

Verification: `make lint`, `make test-unit-all`, `make test-integration`, `make test-mutation`,
`make test-memory-leak`, `make check-auth-seed-gate`, `make check-security-headers`.

### S18.3 OpenFeature web SDK and caller-side ladder (4 days)

Refines CRM-FR-12 to CRM-FR-16. Depends on S18.1, S9.6 (relay) and S28.5 (spike record). The
org wording is corrected by erratum 1 (R§2): there is no GrowthBook in crm, so T18.3.1 to T18.3.8 replace the HTML-shell flag source, not GrowthBook settings.

| Task    | Work                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Files                                                                                                                                                                                                    |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T18.3.1 | Add `flagsEndpoint` to the runtime schema, the URL settings of the renderer, `.env.example`, compose and the CSP `connectSrcFromEnv.runtime` list.                                                                                                                                                                                                                                                                                                                                                                                                                                      | `src/config/runtime/**`, `scripts/render-app-config.js`, `config/security-headers.json`, `.env.example`                                                                                                  |
| T18.3.2 | Add the SDK and the provider chosen by S28.3 at exact versions; update `bun.lock`, the licence allowlist if needed, and the bundle budget check.                                                                                                                                                                                                                                                                                                                                                                                                                                        | `package.json`, `bun.lock`                                                                                                                                                                               |
| T18.3.3 | Provider factory and evaluation context (CRM-AD-4, CRM-FR-15), with a unit test of the exact context shape; the factory also latches synchronous UI reads per document: the first value `useFeatureFlag` or `isEnabled` reads for a flag is kept for that document, even if the provider becomes ready later (CRM-FR-14). The latch does not apply to `waitForFlag`.                                                                                                                                                                                                                    | `src/config/runtime/flags/` (new)                                                                                                                                                                        |
| T18.3.4 | `waitForFlag(name, maxMs)`: a fresh evaluation outside the UI latch, at once when the provider is already ready, otherwise after the provider's ready event or the timeout; never throws; timeout resolves false.                                                                                                                                                                                                                                                                                                                                                                       | `src/config/runtime/flags/`                                                                                                                                                                              |
| T18.3.5 | Extend `FeatureFlag` with `userServiceK8sExposure` (camelCase, as `toCamelCase` in `scripts/render-app-config.js` derives it from `APP_CONFIG_FLAG_USER_SERVICE_K8S_EXPOSURE`), default false; the provider maps it to the relay flag key `user-service.k8s-exposure`; keep the signature of `useFeatureFlag` and the DI token unchanged (its value is latched per document by T18.3.3).                                                                                                                                                                                                | `src/config/runtime/types/feature-flag.ts`, `feature-flag-service.ts`, `public/index.html` flags block                                                                                                   |
| T18.3.6 | Gate the user-service transports (CRM-AD-5): the Apollo client built in `registerGraphqlClient`, `UserServiceGraphQLClient.send`, and the `HttpsClient` REST repositories; render the unavailable state; add the cohort storage reader and a test that lists every caller of `UserServiceApiUrl` and `UserServiceGraphQLClient`.                                                                                                                                                                                                                                                        | `src/modules/user/config/di.ts`, `src/modules/user/lib/graphql/user-service-graphql-client.ts`, `src/modules/user/features/*/repositories/rest-*.ts`, `src/utils/user-service-api-url.ts`, auth features |
| T18.3.7 | Tests: both providers, relay down, slow relay, malformed relay answer, flag on and off, no PII in the request body; a latch test (first read before the provider is ready returns the default, and a re-read after ready still returns that first value); a transport test (after an initial default UI read, a relay that enables the flag still lets the user-service transport through `waitForFlag`); a ready-path test (`waitForFlag` called after the ready event has fired resolves at once with the fresh value); Playwright with a fake relay route; mutation score stays 100. | `tests/unit/**`, `tests/integration/**`, `tests/e2e/**`                                                                                                                                                  |
| T18.3.8 | Update `docs/feature-flags.md` and `src/config/runtime/README.md` (flags now come from the relay; shell block kept for local runs); rewrite the "constant for the lifetime of the document" paragraph of `docs/feature-flags.md` to describe the relay-backed, per-document latch: the first value read for a flag is kept for the document, `waitForFlag` alone observes the ready event, so a flag read during first render keeps its default for the document and any future UI-level flag must also go through `waitForFlag`.                                                       | docs                                                                                                                                                                                                     |
| T18.3.9 | Clean-up task, opened but not executed here: remove the gate and the flag after 100 per cent (OQ-5).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | issue                                                                                                                                                                                                    |

Acceptance:

- Given the flags endpoint and the flag on for the QA cohort, When a QA session signs in, Then the
  SPA calls the user-service route.
- Given the flag off, When any session signs in, Then no request reaches the route and the
  unavailable state shows.
- Given the relay unreachable, When the SPA starts, Then it loads, the flag reads off and no
  uncaught error or console error is emitted.
- Given a request body to the relay, When inspected, Then it holds only `targetingKey`, `app` and
  optional `cohort`.
- Given the provider becomes ready after the first render, When a component re-reads a flag it read
  before, Then it still gets the first value for the rest of the document.
- Given a UI read of the exposure flag returned the default before the provider was ready, and the
  relay then enables it, When the user-service transport calls `waitForFlag`, Then the call goes
  through.

Verification: `make test-unit-all`, `make test-integration`, `make test-e2e`, `make test-mutation`,
`make lighthouse-mobile`, `make lint-licenses`, `make lint`.

### S18.4 Chart, `HTTPRoute`, publish wiring and stream test (4 days)

Refines CRM-FR-17 to CRM-FR-23. Depends on S18.1 and S3.10; the publish half depends on S6.1 to
S6.3 and S8.3.

| Task    | Work                                                                                                                                                                                                                                                                                   | Files                                                                                                                                                                                        |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T18.4.1 | `deploy/chart` skeleton, `Chart.yaml`, `Chart.lock`, `values*.yaml`, `values.schema.json`, `templates/crm.yaml`.                                                                                                                                                                       | `deploy/chart/**` (new)                                                                                                                                                                      |
| T18.4.2 | helm-unittest cases: init container and emptyDir, read-only root, probes `/ping`, `HTTPRoute`, missing Service fails, required values missing fails.                                                                                                                                   | `deploy/chart/tests/**`                                                                                                                                                                      |
| T18.4.3 | Make targets `lint-chart`, `test-chart`; add to `CI_LINT_TARGETS` and the help list; a CI workflow `ci.yml` calling `service-ci.yml`.                                                                                                                                                  | `Makefile`, `tests/bats/make-target-coverage.tsv`, `.github/workflows/ci.yml` (new)                                                                                                          |
| T18.4.4 | `deploy/flags/{test,prod}.yaml` with the schema header and no flags (OQ-1).                                                                                                                                                                                                            | `deploy/flags/**`                                                                                                                                                                            |
| T18.4.5 | `deploy/Tiltfile` fragment and the local values; document in `README.md` (lint-doc-references must resolve every target named).                                                                                                                                                        | `deploy/Tiltfile`, `README.md`                                                                                                                                                               |
| T18.4.6 | `publish.yml` calling the org publish workflow; remove the image, attestation and cosign steps for the image from `autorelease.yml`; update the bats and unit pins in the same change; delete `make publish-image` and `scripts/ci/push-release-image.sh` once the org digest is live. | `.github/workflows/publish.yml` (new), `autorelease.yml`, `Makefile`, `tests/bats/release_train.bats`, `tests/bats/make-target-coverage.tsv`, `tests/unit/tooling/main-verification.test.ts` |
| T18.4.7 | `promote.yml` calling `service-promote.yml`; docs in `CONTRIBUTING.md` "Releases and the changelog" (new image path, how to verify with `cosign verify`).                                                                                                                              | workflow, docs                                                                                                                                                                               |
| T18.4.8 | Playwright spec: hold the notification subscription across two heartbeats from the app origin; runs against the Tilt stack, tagged so it is skipped in the compose lanes.                                                                                                              | `tests/e2e/modules/user/features/notifications/`                                                                                                                                             |
| T18.4.9 | Ask a maintainer for the Prettier and yamlfmt ignore rule for `deploy/chart/templates/**` under the approval label (protected configuration).                                                                                                                                          | pull-request note                                                                                                                                                                            |

Acceptance:

- Given the chart, When rendered with each values file, Then it passes `helm lint`, kubeconform and
  the platform admission fixtures, and an `HTTPRoute` that names a missing Service fails the unit test.
- Given a push to `main`, When `publish.yml` finishes, Then the digest has two architectures, a
  keyless and a key signature and a release pull request that edits only `deploy/chart/release.yaml`.
- Given a subscription held across two heartbeats, When the stream is observed, Then it stays
  connected.

Verification: `make lint-chart`, `make test-chart`, `make lint-actionlint`, `make lint-shell`,
`make lint-docs`, bats (`make test-bats`), org `service-ci.yml`.

### S18.5 Parallel host and asset check (3 days)

Refines CRM-FR-19, CRM-FR-25, CRM-FR-26. Depends on S18.4, S3.11 and S3.12. Partly human-only: the
test-zone switch rehearsal (T18.5.5) is approved and run by a human in the Pulumi single-writer lane.

| Task    | Work                                                                                                                                                                                                                                      | Files                                                                                               |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| T18.5.1 | `scripts/ci/check-asset-parity.mjs` (Node, no dependency beyond built-ins) with fixture tests (complete, missing asset, asset answered with the SPA shell, a 200 with a `text/html` type that is not the shell, redirect, non-200 index). | `scripts/ci/check-asset-parity.mjs` (new), `tests/unit/scripts/`                                    |
| T18.5.2 | Make target `check-asset-parity ORIGIN_OLD=... ORIGIN_NEW=...`; add to docs.                                                                                                                                                              | `Makefile`, `tests/bats/make-target-coverage.tsv`, docs                                             |
| T18.5.3 | `tests/load/cutover.js` k6 probe: both hosts, fail on any non-2xx, p95 report; wire to the existing load config.                                                                                                                          | `tests/load/cutover.js` (new), `tests/load/config.json.dist` (protected ratchet: add, never loosen) |
| T18.5.4 | `values-prod.yaml` second host `app-k8s.<domain>` and its removal task after the switch.                                                                                                                                                  | `deploy/chart/values-prod.yaml`                                                                     |
| T18.5.5 | Human-only: test-zone `app` record switched to the edge and back with the S3.11 change while the k6 probe runs; agent attaches the record.                                                                                                | switch record in the pull request (human, Pulumi lane)                                              |

Acceptance:

- Given both origins, When the check runs, Then every hashed asset of the CloudFront `index.html`
  returns 200 from the cluster.
- Given one missing asset, When the check runs, Then it exits 1 and names the asset, and the switch
  is blocked.
- Given the cluster answers a missing asset with the SPA shell and status 200, When the check runs,
  Then it counts the asset as missing.
- Given the cluster answers an asset with status 200 and any `text/html` content type that is not the
  shell (for example an error page), When the check runs, Then it counts the asset as missing (rule:
  an asset fails if its response is not 200 or its Content-Type is `text/html`).
- Given the crm Rollout in test, When the test-zone `app` record is switched to the edge and back
  (S3.11) before any prod switch, Then the k6 probes show zero failed requests.

Verification: `make test-unit-all`, `make test-load` (cutover scenario), `make lint-shell`.

### S18.6 crm DNS switch and 14-day soak (2 days, human-only)

Refines CRM-FR-26, CRM-FR-27, CRM-NFR-12. Pulumi single-writer lane; prod DNS approval and run by a
human. Depends on S18.5, S3.11, S14.13, S3.12.

| Task    | Work                                                                                                                               | Owner      |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| T18.6.1 | Evidence pack: asset check output, k6 report, Rollout and analysis status, rollback command, TTL drop timestamp.                   | agent      |
| T18.6.2 | Preview, approval, apply of the Pulumi change; disable the old deploy action in the same change.                                   | human      |
| T18.6.3 | Soak watch: SLO breach triggers the reverse change.                                                                                | human, SRE |
| T18.6.4 | After 14 days and the Terraform destroy (E11), remove legacy references from crm docs and the second host from `values-prod.yaml`. | agent      |

Acceptance: as in the org story; k6 probes show zero failed requests and a breach restores
CloudFront by the reverse change.

## Epic E28 (crm slice)

### S28.3 Rust and web providers: the web slice (2 days, phase P0)

Refines CRM-FR-30. Depends on S28.1. Runs on a throwaway branch of crm; no production code merges.
The org story also holds a Rust provider slice (`cargo test`); crm has no Rust code, so that slice is
not planned here and its owner is an open item for E0 (run summary erratum 6).

| Task    | Work                                                                                                                                           |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| T28.3.1 | Install the two candidate providers in a scratch workspace at exact versions; list the routes each calls.                                      |
| T28.3.2 | Playwright slice against the k3d relay: evaluate a boolean through `POST /ofrep/v1/evaluate/*` only; capture requests to prove no other route. |
| T28.3.3 | Negative case: an origin not on the CORS list is rejected; relay down returns the default.                                                     |
| T28.3.4 | Measure gzip cost on the initial entrypoint against `config/performance-budget.json`.                                                          |
| T28.3.5 | Write the record `specs/417-k8s-static-web-server/planning-artifacts/spike-417-web-flag-provider-<date>.md` and link it from S28.5.            |

Acceptance: as in the org story, plus the recorded route list, gzip cost and chosen package.
Verification: Playwright slice output attached to the record.

## Epic E20 (crm slice)

### S20.2 Consumer verification step: the crm part (2 days, phase P4)

Refines CRM-FR-28. Depends on S20.1.

| Task    | Work                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Files                                                                                                                          |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| T20.2.1 | `scripts/ci/update-ui-toolkit.mjs`: download the `.sigstore.json` bundle beside the tarball and verify the exact tarball with cosign (pinned binary), requiring the certificate identity `https://github.com/VilnaCRM-Org/ui-toolkit/.github/workflows/autorelease.yml@refs/heads/main` (the ui-toolkit release workflow) and the OIDC issuer `https://token.actions.githubusercontent.com`, before writing digests; fail closed if the bundle is absent or the signer does not match. | `scripts/ci/update-ui-toolkit.mjs`, `scripts/ci/ui-toolkit/`, the dev-image cosign pin (`Dockerfile` `base`, protected), tests |
| T20.2.2 | CI step in the existing ui-toolkit lint path: re-verify the committed tarball URL's bundle on a schedule (network, not on pull requests, like the docs link audit).                                                                                                                                                                                                                                                                                                                    | `.github/workflows/` (new or existing scheduled job), `Makefile`                                                               |
| T20.2.3 | Fixture tests: a bundle with the expected identity passes; a bundle signed by another identity or issuer fails; a tampered tarball fails; an unsigned release fails.                                                                                                                                                                                                                                                                                                                   | `tests/unit/scripts/`                                                                                                          |
| T20.2.4 | Update `docs/ui-toolkit.md` "What is installed" with the verification step.                                                                                                                                                                                                                                                                                                                                                                                                            | docs                                                                                                                           |

Acceptance: Given a release signed by the ui-toolkit release workflow, When `make update-ui-toolkit`
runs, Then verification passes; Given a tarball signed by another identity, or a tampered tarball,
Then the command fails and writes nothing.

### S20.3 Automated bump rule: the crm part (2 days, phase P4)

Refines CRM-FR-29. Depends on S20.1. The bump automation lives in ui-toolkit (org story); crm makes
the bump safe to receive.

| Task    | Work                                                                                                                                                                                | Files                                                                         |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| T20.3.1 | Make `update-ui-toolkit.mjs` rewrite all five pin locations (package, two lockfile lines, checksum file, registry script) in one run and print a diff summary.                      | `scripts/ci/update-ui-toolkit.mjs`, `scripts/ci/check-lockfile-registries.sh` |
| T20.3.2 | Document the bump pull request contract: title `chore(#<issue>): bump ui-toolkit to <version>`, labels, required gates; the bot commit config applies (`commitlint.bot.config.js`). | `CONTRIBUTING.md`, `docs/ui-toolkit.md`                                       |
| T20.3.3 | Dry-run: a bump pull request on a fork with an inconsistent pin is red, a consistent one green.                                                                                     | pull-request evidence                                                         |

Acceptance: as in the org story; a failing consumer build blocks the merge by the existing
required checks.

## Totals

| Epic part | Stories | Tasks | Days |
| --------- | ------- | ----- | ---- |
| E18       | 6       | 43    | 19   |
| E28 crm   | 1       | 5     | 2    |
| E20 crm   | 2       | 7     | 4    |
| Total     | 9       | 55    | 25   |

## FR coverage

Every CRM-FR-1 to CRM-FR-30 is delivered by at least one story: FR-1 to 7 and 24 by S18.1; 8 to 11
by S18.2; 12 to 16 by S18.3 and S28.3; 17 to 23 by S18.4; 25 and 26 by S18.5; 26 and 27 by S18.6;
28 by S20.2; 29 by S20.3; 30 by S28.3. The CRM-NFRs are verified by the gates named in the PRD in
every story's verification line.
