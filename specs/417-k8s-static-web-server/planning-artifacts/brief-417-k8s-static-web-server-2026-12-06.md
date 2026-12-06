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
behind the edge, and the live site moves by one DNS change. crm itself must change so that the same
image digest runs in test and prod, with no writable root, no localhost in the production CSP, no
legacy delivery code, and flags decided through OpenFeature.

## 2. Goals

| Id   | Goal                                                                                                                                                                             | Org anchor     |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| G-1  | One image digest, read-only root, serves the SPA on static-web-server in test and prod                                                                                           | FR-60, NFR-14  |
| G-2  | The security-header and cache policy stays the single source of truth and reaches the new server                                                                                 | FR-60          |
| G-3  | The production CSP carries no loopback origin (`localhost`, `*.localhost`, `127.0.0.0/8`, `[::1]`, `[::ffff:127.0.0.0/104]`), and no floor in `security-headers.json` is relaxed | FR-60          |
| G-4  | crm carries no AWS delivery code: sandbox workflows, CloudFront CD header, sandbox-host login branch                                                                             | FR-60, D3      |
| G-5  | Flags come from OpenFeature with an OFREP web provider; defaults are off; the SPA loads with no relay                                                                            | FR-52, FR-60   |
| G-6  | The caller-side exposure ladder (QA, 1, 5, 25, 50, 100 per cent) gates calls to the user-service route                                                                           | FR-75          |
| G-7  | A thin chart on the shared library chart, an `HTTPRoute` for `app.<domain>`, a Tilt fragment                                                                                     | FR-22, NFR-28  |
| G-8  | Images are published multi-arch, signed and promoted by the org workflows, not by crm's own release job                                                                          | NFR-11, NFR-25 |
| G-9  | A parallel host, an asset check and a DNS switch with a 14-day soak move the live site with no failed request                                                                    | FR-74          |
| G-10 | crm verifies the ui-toolkit release signature and receives automated bump pull requests                                                                                          | FR-62          |

## 3. Non-goals

- No production code in this pull request: it is the planning bundle.
- No change to the product's screens, routes, i18n or accessibility behaviour.
- No change to the 408 notification work, only a test that proves the stream survives the edge.
- Not owned by crm: the library chart, the publish and promote workflows, the edge routes, the
  Pulumi DNS change and the destruction of the Terraform stack (E3, E6, E7, E8, E11).
- No lowering of any gate: coverage, mutation score, header floors, metrics and duplication stay at
  their ceilings.

## 4. Users and value

- **Developers**: one `make` flow locally (compose and Tilt), the same digest everywhere.
- **Release manager**: a signed multi-arch digest, a rehearsed switch, a rollback that is the same
  change in reverse.
- **QA**: a cohort flag that exposes the new backend route to them first.
- **Product owner**: the AWS static-site stack and its cost leave the budget after the soak.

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

## 6. Success metrics

| Metric                                                                                                                                            | Target                                                       | Check                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------- |
| Image runs with a read-only root under `--read-only` and the prod chart sets `readOnlyRootFilesystem`; serves `/`, a deep link and a hashed asset | 100 per cent of probes                                       | container test (S18.1) and chart test (S18.4) |
| Header and cache parity with the committed policy                                                                                                 | 0 differences                                                | `make check-security-headers` (extended)      |
| Loopback origins (`localhost`, `*.localhost`, `127.0.0.0/8`, `[::1]`, `[::ffff:127.0.0.0/104]`) in the production CSP                             | 0 occurrences                                                | S18.2 header lint                             |
| Legacy delivery references (`sandbox-crm`, `aws-cf-cd`, `CONTINUOUS_DEPLOYMENT`)                                                                  | 0 outside `specs/`, `CHANGELOG.md` and the test's own source | grep gate (S18.2)                             |
| SPA start with the relay unreachable                                                                                                              | loads, flags off, no uncaught error                          | Jest and Playwright (S18.3)                   |
| Lighthouse mobile performance score                                                                                                               | not below 0.84 (current floor)                               | `make lighthouse-mobile`                      |
| Failed k6 requests during the switch                                                                                                              | 0                                                            | S18.6 probes                                  |

## 7. Scope by org story

| Org story | Where | crm-level work                                                              |
| --------- | ----- | --------------------------------------------------------------------------- |
| S18.1     | crm   | image, init renderer, config renderer, probes, container test               |
| S18.2     | crm   | CSP profile, CD header removal, sandbox removal, header lint                |
| S18.3     | crm   | OpenFeature seam, relay setting, caller-side gate, tests                    |
| S18.4     | crm   | `deploy/chart`, HTTPRoute values, Tilt fragment, publish wiring, stream e2e |
| S18.5     | crm   | parallel-host values, asset check script, k6 probes                         |
| S18.6     | crm   | human-run switch: crm supplies the evidence pack and the retirement edits   |
| S28.3     | crm   | web-provider spike slice                                                    |
| S20.2     | crm   | signature verification step in the toolkit update flow and CI               |
| S20.3     | crm   | bump pull request acceptance (deterministic update, gates)                  |
