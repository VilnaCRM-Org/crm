---
status: complete
workflowType: research
project_name: crm
date: 2026-12-06
feature: k8s-static-web-server
issue: 417
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/417
base: 'origin/main cb7b54f'
inputDocuments:
  - specs/issue-307-k8s-native-platform/ in VilnaCRM-Org/bootstrap-infrastructure#311 (see Sources)
  - Dockerfile
  - serve.json
  - config/security-headers.json
  - scripts/docker-entrypoint.sh
  - scripts/render-app-config.js
  - scripts/security-headers.js
  - scripts/generate-serve-config.js
  - scripts/render-security-headers.js
  - scripts/ci/check-security-headers.mjs
  - scripts/spa-fallback-document-plugin.ts
  - .github/workflows/autorelease.yml
  - .github/workflows/sandbox-creating.yml
  - .github/workflows/sandbox-deleting.yml
  - src/config/runtime/feature-flag-service.ts
  - docs/ui-toolkit.md
---

# Research: serving crm from Kubernetes with static-web-server (#417)

**Date:** 2026-12-06. **Issue:** [#417](https://github.com/VilnaCRM-Org/crm/issues/417), epic E18,
plus the crm slices of E28 (flag providers spike) and E20 (ui-toolkit bump rule). Planning only:
this bundle changes no production code.

## Sources

The org plan is in `specs/issue-307-k8s-native-platform/` in VilnaCRM-Org/bootstrap-infrastructure#311:
`migration-strategy.md` (approved 2026-12-06; sections 3.6, 3.8, 4.2, 5.5, 7), `prd.md` (FR-22,
FR-25, FR-52, FR-53, FR-60, FR-62, FR-74, FR-75, NFR-11, NFR-14, NFR-25), `architecture.md` (ADR-15)
and `epics.md` (E18 with S18.1 to S18.6, E28 with S28.3, E20 with S20.2 and S20.3). Everything
below about crm was read from the code at `origin/main` `cb7b54f`.

## R1. What crm ships today

| Area           | Today (file)                                                                                                                                                                                                                                                                                                                                                                                                                                              | Consequence for the plan                                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server         | `serve@14.2.8` (a Node program) installed in the `serve-tools` stage and run by `CMD ["serve", "-s", "dist", "-l", "tcp://0.0.0.0:3001", "-c", "/app/serve.json", "--no-request-logging"]`                                                                                                                                                                                                                                                                | Replace with static-web-server and keep request logging off, as `--no-request-logging` does today; the Node binary stays only for the init renderer.                                                                                                                                                                                                                                     |
| Image          | `Dockerfile` target `production` on stage `serve-base` (Alpine 3.24, non-root user `node` uid 1000, port 3001, `HEALTHCHECK` on `/`)                                                                                                                                                                                                                                                                                                                      | Already non-root; read-only root is not yet proven: `serve` and the entrypoint write into `/app/dist/index.html` and `/app/serve.json`.                                                                                                                                                                                                                                                  |
| Runtime config | `scripts/docker-entrypoint.sh` runs `render-app-config.js` (rewrites the inline `<script id="app-runtime-config">` block of `dist/index.html`) and `render-security-headers.js` (renders `/app/serve.json` from `config/serve.json`) at container start                                                                                                                                                                                                   | This is the seam the org plan calls the init container. It writes next to the served files, so a read-only root fails.                                                                                                                                                                                                                                                                   |
| Settings       | `APP_CONFIG_API_BASE_URL`, `APP_CONFIG_GRAPHQL_URL`, `APP_CONFIG_NOTIFICATION_EVENTS_URL` and `APP_CONFIG_FLAG_<NAME>` booleans are HTML-shell settings; `APP_CONFIG_AVATAR_ORIGIN` is CSP-only                                                                                                                                                                                                                                                           | API and GraphQL fall back to build-time values; the notification stream and the avatar origin are disabled when unset (no fallback); flags use their declared defaults. Invalid non-empty values fail startup. S18.1 needs a fail-clearly mode for required deployment settings.                                                                                                         |
| Headers        | `config/security-headers.json` is the policy; `scripts/generate-serve-config.js` writes the `headers` block of `serve.json`; `make lint-security-headers` fails on drift; `scripts/ci/check-security-headers.mjs` boots the image twice                                                                                                                                                                                                                   | The headers pipeline emits the `serve` JSON format. static-web-server reads TOML, so the generator and the gate need a second renderer.                                                                                                                                                                                                                                                  |
| CSP            | The committed `serve.json` CSP carries `http://localhost:8080` and `http://localhost:4000` in `connect-src` and `img-src`                                                                                                                                                                                                                                                                                                                                 | They come from the build-time list `connectSrcFromEnv.build` (`REACT_APP_MOCKOON_URL`, `REACT_APP_GRAPHQL_URL`, `REACT_APP_SENTRY_DSN`) resolved from `.env.example`, because the image build copies `.env.example` to `.env`. Removing them means a production profile with no loopback origin; the Sentry DSN (empty today, inlined in the bundle) is not a loopback origin and stays. |
| Cache classes  | `/` and `/index.html` no-cache, `/site.webmanifest` 3600 s, `/static/**` one year immutable                                                                                                                                                                                                                                                                                                                                                               | Must be reproduced one for one by static-web-server rules.                                                                                                                                                                                                                                                                                                                               |
| SPA fallback   | `serve -s` answers every unknown path with the shell, including a missing `/static/*.js` (200 with HTML); `scripts/spa-fallback-document-plugin.ts` also writes a `404.html` copy of `index.html` for S3 sandboxes                                                                                                                                                                                                                                        | static-web-server needs its page-fallback setting; the `404.html` copy has no consumer after the sandboxes go.                                                                                                                                                                                                                                                                           |
| Release train  | `main-verification.yml` calls `autorelease.yml`: changelog and version bump, `make release-tarball`, GitHub Release, `make publish-image` (`docker build --target production`, tags `<version>` and `sha-<sha>`, `scripts/ci/push-release-image.sh` records the digest), `actions/attest-build-provenance` for image and tarball, keyless `cosign sign` of the image digest and `cosign sign-blob` of the tarball (cosign v3.1.3), all on `ubuntu-latest` | Single-arch (the runner's), keyless only, no SBOM, no chart, no `release.yaml`. The org `service-publish.yml` (S6.1 to S6.3) replaces the image half.                                                                                                                                                                                                                                    |
| Sandboxes      | `.github/workflows/sandbox-creating.yml` (`sandbox`) starts the AWS CodePipeline `sandbox-crm-creation` through an OIDC role; `sandbox-deleting.yml` (`Trigger Sandbox Deletion`) tears it down; both read the repository variables `AWS_REGION` and `PROD_AWS_ACCOUNT_ID`                                                                                                                                                                                | Remove both (decision D3). Code that exists only for them is listed in R4.                                                                                                                                                                                                                                                                                                               |
| Flags          | `src/config/runtime/feature-flag-service.ts`: `FeatureFlag` is `never`, `FEATURE_FLAG_DEFAULTS` is `{}`; values come from the `flags` object in the HTML shell through `appConfigSource.flag()`; `docs/feature-flags.md` documents the lifecycle                                                                                                                                                                                                          | **There is no GrowthBook in crm** (a case-insensitive search of `src`, `scripts`, `docker*`, `Makefile`, README and CLAUDE.md finds none). The org text "replace GrowthBook settings" is wrong for crm: the real source is the HTML-shell flag block.                                                                                                                                    |
| ui-toolkit     | One pin, the release tarball URL in `package.json`, `bun.lock` (two lines), `config/ui-toolkit-checksums.json` and `scripts/ci/check-lockfile-registries.sh`; `make lint-ui-toolkit` verifies bytes against SHA-256 digests; `make update-ui-toolkit` rewrites the digests; Dependabot has no entry for it                                                                                                                                                | Checksums are verified; the release signature is not. S20.2 adds the signature check, S20.3 needs a rule that produces all five places.                                                                                                                                                                                                                                                  |
| Notifications  | `notificationEventsUrl` (runtime setting) is opened by `use-broadcast-events.ts`; spec 408 moves it to a GraphQL subscription over SSE on the API gateway                                                                                                                                                                                                                                                                                                 | Browsers call `api.<domain>` directly (strategy 3.6): the crm static pods never carry the stream.                                                                                                                                                                                                                                                                                        |

## R2. Findings that correct or extend the org plan

1. **GrowthBook does not exist in crm.** S18.3 and strategy 5.5 item 3 say "replace GrowthBook". The
   task is a replacement of the HTML-shell flag source by the OpenFeature web SDK, and the first
   real flag (`FeatureFlag` is `never`) is the caller-side exposure flag of FR-75.
2. **CSP localhost is a build-time artefact.** It is removed by a production profile of the
   header generator, not by editing `serve.json`. `config/` and `scripts/` are CODEOWNERS-protected
   (`@Kravalg`), so the implementing pull request needs the maintainer review the repo already
   requires.
3. **`REACT_APP_CONTINUOUS_DEPLOYMENT_HEADER_*` is not in `src`.** It is a test-side CloudFront
   continuous-deployment header: `.env.example`, `playwright.config.ts`,
   `tests/memory-leak/utils/scenario-builder.js` (which throws when the variables are missing),
   `docker-compose.memory-leak.yml` and `scripts/ci/batch_lhci_leak.sh`. S18.2 removes it there.
4. **The SSE acceptance criterion of S18.4 is not a crm-pod property.** The stream goes
   browser to `api.<domain>`, so the idle timeout lives on the edge and the gateway (E26, E17). crm
   owns only the end-to-end test that holds a subscription across two heartbeats from the app
   origin, and the CORS and CSP entries that let `app.<domain>` call `api.<domain>` and
   `flags.<domain>`.
5. **The asset check is Node here.** The org story names a Python helper; crm's toolchain is Bun and
   Node (ADR-003), most gate scripts are `.sh`, `.mjs` or `.ts`; the exceptions are `.js` files such as `scripts/generate-serve-config.js`, which `lint-security-headers` runs. The check is written as
   `scripts/ci/check-asset-parity.mjs` (new). Language policy for platform components does not
   apply to a gate script inside a TypeScript repository.
6. **The `index.html` is the problem for read-only roots.** The shell must be rewritten per
   environment, and `serve.json`/the server config too. The design copies the built `dist` into an
   `emptyDir` in the init container, renders there, and serves from there (ADR CRM-AD-2).

## R3. static-web-server facts used (to be confirmed in S18.1 against the pinned version)

static-web-server (Rust, MIT or Apache-2.0) is configured by TOML or command-line options or
`SERVER_*` environment variables. The plan relies on these capabilities, each checked by a
container test in S18.1 so a wrong assumption fails the build and not the cluster:

- document root and port options, TOML `[[advanced.headers]]` rules with a glob `source`, and a
  per-rule header table (needed for the CSP and the cache classes);
- an SPA page-fallback option that serves `index.html` with status 200 for an unknown path;
- compression, a log-level option, and an option to ignore hidden files;
- an optional health endpoint: not relied on. Probes use a static file (`public/ping`, new) so the
  plan holds whether or not the pinned version has the option;
- official images are `scratch`-based (no shell, no Node) and Alpine-based. The init renderer needs
  Node and a shell, so the plan builds its own image on the Alpine variant plus the existing copy
  of the Node binary (ADR CRM-AD-1). Digest pin and arm64 manifest are verified by S24.1 (org) and
  by a local `docker buildx imagetools inspect` step in S18.1.

> Assumption: version, digest and the exact option names are read from the upstream release the
> day S18.1 starts, and the version must be at least 14 days old (org NFR-28).

## R4. Legacy delivery code in crm, from a repository scan

| Item                                | Where                                                                                                                                                                                                                                                     | Removal task                                         |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Sandbox workflows                   | `.github/workflows/sandbox-creating.yml`, `.github/workflows/sandbox-deleting.yml`                                                                                                                                                                        | T18.2.4                                              |
| Workflow list in the plugin profile | `.claude/react-sdlc.yml` `ci.workflows` names `sandbox` and `Trigger Sandbox Deletion`                                                                                                                                                                    | maintainer (steering file, never edited by an agent) |
| README rows                         | `README.md` lines 504 and 505                                                                                                                                                                                                                             | T18.2.4                                              |
| Sandbox contributor guide           | `CONTRIBUTING.md` "Pull-request sandboxes and the demo login", `SECURITY.md` demo-credential notes, `CLAUDE.md` "Sandbox demo login and deep-link fallback (issue #309)"                                                                                  | T18.2.5 (CLAUDE.md and SECURITY.md by a maintainer)  |
| Sandbox-host demo login branch      | `src/config/env/sandbox-demo-session-provider.ts` (hostname check `sandbox-crm-*.s3-website*.amazonaws.com`), its DI token, `tests/unit/config/env/sandbox-demo-session-provider.test.ts`, `scripts/ci/check-auth-seed-gate.mjs` (`SANDBOX_DEMO_MARKERS`) | T18.2.6                                              |
| `404.html` copy                     | `scripts/spa-fallback-document-plugin.ts` and its registration in `rsbuild.config.ts`                                                                                                                                                                     | T18.2.6                                              |
| CloudFront CD header                | `.env.example`, `playwright.config.ts`, `tests/memory-leak/utils/scenario-builder.js`, `docker-compose.memory-leak.yml`, `scripts/ci/batch_lhci_leak.sh`                                                                                                  | T18.2.2                                              |
| Repository variables                | `AWS_REGION`, `PROD_AWS_ACCOUNT_ID` (settings, not files)                                                                                                                                                                                                 | maintainer, after the workflows are gone             |
| AWS OIDC role                       | `sandbox-crm-creation-trigger-role` (in crm-infrastructure, frozen with the Terraform stack)                                                                                                                                                              | E11, not crm                                         |

> Assumption: the demo login stays in development (`NODE_ENV !== 'production'`) because the local
> e2e flow uses it; only the sandbox hostname branch goes. A maintainer can widen this to deleting
> the provider; the tasks make that a one-file change.

## R5. Risks found while reading

- **Protected paths.** `/Dockerfile`, `/scripts/`, `/config/`, `/Makefile`, `/.github/workflows/`,
  `/docker-compose*.yml`, `/SECURITY.md` are CODEOWNERS-protected. Every implementation pull request
  of this epic touches them, so each one waits for the owner.
- **Gates at 100 %.** Coverage, mutation score, jscpd and rust-code-analysis metrics are all at their
  ceilings (`.claude/react-sdlc.yml` `quality`). Code added for the flag provider needs full branch
  and mutation coverage in the same change.
- **Lighthouse mobile floor has no headroom** (comment in `scripts/render-app-config.js`). A flags
  call must never sit on the first-paint path.
- **A flag defaulting to off is a hard dependency during the ladder.** Until the exposure flag is
  removed after 100 %, an unreachable relay means the SPA does not call the user API route. That is
  the designed fallback (route disabled) and must be visible in the UI, not a silent failure.
- **Cross-origin calls.** From `app.<domain>` the browser calls `api.<domain>` and
  `flags.<domain>`. CORS is owned by E16 and S3.10; crm owns the CSP side.
- **Hashed assets and the DNS switch.** Rollback to CloudFront serves the last pre-switch build, so
  between a release made after the switch and a rollback the two origins differ. Accepted by the
  strategy (5.5 item 5), recorded here as an operations note.
- **arm64.** The runtime stages are plain Alpine; the build stages run Bun. Building the bundle on
  the build platform and copying it into per-architecture runtime stages avoids emulating `bun install`.
