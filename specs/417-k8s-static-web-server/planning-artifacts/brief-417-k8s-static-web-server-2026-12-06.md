---
status: complete
workflowType: product-brief
project_name: crm
date: 2026-12-06
feature: k8s-static-web-server
issue: 417
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/417
inputDocuments:
  - specs/417-k8s-static-web-server/planning-artifacts/research-417-k8s-static-web-server-2026-12-06.md
---

# Product brief: crm served from Kubernetes (#417)

Predecessor: [research](./research-417-k8s-static-web-server-2026-12-06.md), cited as R§n.

## 1. Problem

The live CRM at `app.vilnacrm.com` is a static site on S3 and CloudFront, fed by a CodePipeline
layer in the frozen-to-be crm-infrastructure repository. The GHCR image that crm builds and signs is
never served. The approved Kubernetes-native plan (strategy v1.0, 2026-12-06) retires the AWS
layer: crm becomes a container image served by static-web-server (a Rust server) in the k3s clusters
behind the edge, and the live site moves by one origin switch: the alias moves to a CloudFront
distribution whose origin is the cluster edge (a DNS switch where CloudFront is off). crm itself must
change so that the same image digest runs in test and prod, with no writable root, no localhost in
the production CSP, no legacy delivery code, and flags decided through OpenFeature.

The product owner adds one requirement (org NFR-33, amended plan of 2026-12-07): crm on Kubernetes
must give the same or better capabilities than today's crm-infrastructure. Today a merged commit passes
unit, lint and integration tests, deploys to a staging distribution, passes a content healthcheck,
Lighthouse, memlab, Playwright and k6, and is then released behind a WAF, a rate limit and a country
block, with alarms, Slack notices, per-pull-request sandboxes and 365 days of access logs (research
R§6). Every one of these has to exist again, or be better, before the prod switch.

## 2. Goals

| Id   | Goal                                                                                                                                                                                                                                                                                                                     | Org anchor          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| G-1  | One image digest, read-only root, serves the SPA on static-web-server in test and prod                                                                                                                                                                                                                                   | FR-60, NFR-14       |
| G-2  | The security-header and cache policy stays the single source of truth and reaches the new server                                                                                                                                                                                                                         | FR-60               |
| G-3  | The production CSP carries no loopback origin (`localhost`, `*.localhost`, `127.0.0.0/8`, `[::1]`, `[::ffff:127.0.0.0/104]`), and no floor in `security-headers.json` is relaxed                                                                                                                                         | FR-60               |
| G-4  | crm carries no AWS delivery code: sandbox workflows, CloudFront CD header, sandbox-host login branch; pull-request previews in the test cluster replace the sandboxes                                                                                                                                                    | FR-60, FR-86        |
| G-5  | Flags come from OpenFeature with an OFREP web provider; defaults are off; the SPA loads with no relay                                                                                                                                                                                                                    | FR-52, FR-60        |
| G-6  | The caller-side exposure ladder (QA, 1, 5, 25, 50, 100 per cent) gates calls to the user-service route                                                                                                                                                                                                                   | FR-75               |
| G-7  | A thin chart on the shared library chart, an `HTTPRoute` for `app.<domain>`, a Tilt fragment                                                                                                                                                                                                                             | FR-22, NFR-28       |
| G-8  | Images are published multi-arch, signed and promoted by the org workflows, not by crm's own release job                                                                                                                                                                                                                  | NFR-11, NFR-25      |
| G-9  | A parallel host, an asset check and one origin switch (a DNS switch where CloudFront is off) with a 14-day soak move the live site with no failed request                                                                                                                                                                | FR-74, FR-83        |
| G-10 | crm verifies the ui-toolkit release signature and receives automated bump pull requests                                                                                                                                                                                                                                  | FR-62               |
| G-11 | Publish is binding: the declared quality target (unit, lint, TypeScript, integration) passes on the exact commit before any image is built                                                                                                                                                                               | FR-81               |
| G-12 | Every old pipeline test still runs and blocks prod: the full e2e and visual suites against the `test-harness` build with the Mockoon and Apollo mocks, the `@deployed` subset (and k6, the content check) on the deployed test origin, with Lighthouse and memlab on the harness build, which carries the seed they read | FR-81, FR-91        |
| G-13 | Prod has a read-only post-sync smoke and one content probe per minute; the full suites also run every night against test                                                                                                                                                                                                 | FR-81               |
| G-14 | Reviewers get a clickable preview per pull request (at most 3, 72 hours)                                                                                                                                                                                                                                                 | FR-86               |
| G-15 | The edge protects the crm host as AWS WAF does today (rules, rate limit, country block, redirect, TLS floor), and the header baseline loses nothing the CDN sends today                                                                                                                                                  | FR-82, FR-91        |
| G-16 | Delivery signals match today's alarms, Slack notices, dashboards and 365-day access logs; brotli is served and the user-visible change is measured                                                                                                                                                                       | FR-84, FR-85, FR-91 |
| G-17 | A release and rollback runbook with a delivery diagram exists, and crm has a recorded availability target                                                                                                                                                                                                                | FR-89, FR-90, FR-91 |

## 3. Non-goals

- No production code in this pull request: it is the planning bundle.
- No change to the product's screens, routes, i18n or accessibility behaviour.
- No change to the 408 notification work, only a test that proves the stream survives the edge.
- Not owned by crm: the library chart, the publish and promote workflows, the edge routes, the
  Pulumi origin-switch change and the destruction of the Terraform stack (E3, E6, E7, E8, E11).
- Not owned by crm, only integrated: the edge WAF, rate limit, country block, redirect and TLS floor,
  the CloudFront values switch, the log archive, the Slack receiver, the dashboards platform, the
  verify and smoke Job templates, the nightly workflow template and the preview generator (E36:
  S36.1, S36.2, S36.4 to S36.12, S36.15, S36.17 to S36.20, S36.44).
- No lowering of any gate: coverage, mutation score, header floors, metrics and duplication stay at
  their ceilings.

## 4. Users and value

- **Developers**: one `make` flow locally (compose and Tilt), the same digest everywhere.
- **Release manager**: a signed multi-arch digest, a release that is tested on the real test origin
  before `deploy/prod` moves, a rehearsed switch, a rollback that is the same change in reverse.
- **QA**: a cohort flag that exposes the new backend route to them first.
- **Product owner**: the AWS static-site stack and its cost leave the budget after the soak, and no
  capability of today's pipeline is lost (same or better).
- **Reviewers**: a clickable preview of every opened pull request from a branch of the repository (not forks), with at most 3 open at once; a pull request beyond the cap waits, and its comment says the queue is full until a slot frees (closed pull request or 72 hours).
- **SRE**: the old alarms, notices and logs have successors, and a release that serves a wrong shell or
  missing chunks stops before users see it.

## 5. Decisions taken for this plan (assumptions, recorded)

- **Assumption D-1:** static-web-server runs on an Alpine-based image with the existing Node binary
  copied in, so one digest has both the server and the init renderer (ADR CRM-AD-1).
- **Assumption D-2:** the exposure flag `user-service.k8s-exposure` is defined in the user-service
  repository (`deploy/flags`) and only evaluated here; crm's own `deploy/flags/{test,prod}.yaml`
  exist with no flags until crm owns one.
- **Assumption D-3:** the demo login stays in development; only the sandbox-hostname branch is removed.
- **Assumption D-4:** the asset check is a Node script (`.mjs`), not the Python helper named in the
  org story, because the repo's toolchain is Bun and Node.
- **Assumption D-5:** crm keeps its changelog, version bump and release tarball; only image build,
  signing and release-record writing move to the org workflows.
- **Assumption D-6:** the suites run in cluster from one test-only `verify` image that crm builds, with
  one base URL variable and one summary file (ADR CRM-AD-8). The org publish workflow publishes it
  beside the production image, as a second call for `Verify.Dockerfile`; the way it does so is an
  open item of S36.2 (PRD OQ-10).
- **Assumption D-7:** the declared quality target is a new `ci-publish-gate` = `ci-setup`,
  `ci-lint` (18 lint targets, including TypeScript), `check-auth-seed-gate` and `ci-test` (unit and
  integration); that is `make ci` without `ci-mutation`, `ci-prod-setup` and `ci-test-prod`. Mutation
  keeps parity because it was deferred in AWS (crm#285). The org plan confirms the target (S18.9). A bats
  test keeps the gate inside the `ci` recipe. Both land in S18.4, so the first publish is gated. Until S18.9 retires the old image publisher in `autorelease.yml`, S18.4 also makes that publisher wait for the integration tests, so no image leaves either path without them.
- **Assumption D-8:** the preview host gets demo sign-in through a runtime setting that only
  `values-preview.yaml` turns on, not through a hostname check (PRD OQ-6).
- **Assumption D-9:** the SPA pod keeps `--no-request-logging`; request counters and access logs come
  from the edge (S36.10), and static-web-server metrics are used only if the pinned version has them
  (PRD OQ-7).

## 6. Success metrics

| Metric                                                                                                                                            | Target                                                               | Check                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------- |
| Image runs with a read-only root under `--read-only` and the prod chart sets `readOnlyRootFilesystem`; serves `/`, a deep link and a hashed asset | 100 per cent of probes                                               | container test (S18.1) and chart test (S18.4) |
| Header and cache parity with the committed policy                                                                                                 | 0 differences                                                        | `make check-security-headers` (extended)      |
| Loopback origins (`localhost`, `*.localhost`, `127.0.0.0/8`, `[::1]`, `[::ffff:127.0.0.0/104]`) in the production CSP                             | 0 occurrences                                                        | S18.2 header lint                             |
| Legacy delivery references (`sandbox-crm`, `aws-cf-cd`, `CONTINUOUS_DEPLOYMENT`)                                                                  | 0 outside `specs/`, `CHANGELOG.md` and the test's own source         | grep gate (S18.2)                             |
| SPA start with the relay unreachable                                                                                                              | loads, flags off, no uncaught error                                  | Jest and Playwright (S18.3)                   |
| Lighthouse mobile performance score                                                                                                               | not below 0.84 (current floor)                                       | `make lighthouse-mobile`                      |
| Failed k6 requests during the switch                                                                                                              | 0                                                                    | S18.6 probes                                  |
| Seeded failure in each of the content check, e2e, visual, Lighthouse, memlab and k6 in the verify Job                                             | each one makes `deploy/verify` failure and stops `deploy/prod`       | S18.7, S18.8 seeded run in test               |
| Lighthouse floors in the verify Job (harness build)                                                                                               | unchanged (desktop 0.95, mobile median 0.84)                         | S18.7 verify run                              |
| Red unit, lint, TypeScript or integration result on a merged commit                                                                               | no image is built                                                    | S18.4 and S18.9 workflow run                  |
| Pull-request preview                                                                                                                              | URL in a comment, at most 3 open, deleted on close or after 72 hours | S36.20 test with the crm values (S18.4)       |
| Brotli and time to first byte                                                                                                                     | brotli served; two distant regions measured against the old stack    | S18.11 header test and k6 measurement         |
| Old alarms with a successor (5xx, latency, flood, traffic drop)                                                                                   | every one fires in a seeded test for the crm host                    | S18.11, S36.11 rule tests                     |

## 7. Scope by org story

| Org story | Where | crm-level work                                                                                                       |
| --------- | ----- | -------------------------------------------------------------------------------------------------------------------- |
| S18.1     | crm   | image, init renderer, config renderer, probes, container test                                                        |
| S18.2     | crm   | CSP profile, CD header removal, sandbox removal, header lint                                                         |
| S18.3     | crm   | OpenFeature seam, relay setting, caller-side gate, tests                                                             |
| S18.4     | crm   | `deploy/chart`, HTTPRoute values, Tilt fragment, publish wiring with the `ci-publish-gate` target, stream e2e        |
| S18.5     | crm   | parallel-host values, asset check script, k6 probes                                                                  |
| S18.6     | crm   | human-run origin switch: crm supplies the evidence pack, the gate check and the retirement edits                     |
| S18.7     | crm   | `verify` image, `make test-deployed`, deployed Playwright project, chart `verify` block, full Mockoon lane           |
| S18.8     | crm   | `check-deployed-shell.mjs`, release manifest, prod smoke values, probe markers                                       |
| S18.9     | crm   | push trigger, failure tests and removal of the old image publisher (the target and its declaration are in S18.4)     |
| S18.10    | crm   | header baseline additions, `www.app` decision, deployed header test                                                  |
| S18.11    | crm   | brotli, delivery metrics, crm alert fixtures, dashboard values, TTFB record                                          |
| S18.12    | crm   | release and rollback runbook, delivery diagram, nightly workflow (after S36.5)                                       |
| S36.x     | org   | crm integrates and supplies inputs: S36.1, S36.2, S36.4 to S36.12, S36.15, S36.17 to S36.20, S36.44 (research R§6.5) |
| S28.3     | crm   | web-provider spike slice                                                                                             |
| S20.2     | crm   | signature verification step in the toolkit update flow and CI                                                        |
| S20.3     | crm   | bump pull request acceptance (deterministic update, gates)                                                           |
