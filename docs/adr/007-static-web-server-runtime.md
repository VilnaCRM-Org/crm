# ADR-007: Serve the cluster image with static-web-server and a mounted runtime configuration

- Status: Proposed
- Deciders: [@kravalg](https://github.com/kravalg)
- Date: 2026-12-23

**Technical Story**: The CRM moves from S3 and CloudFront to the VilnaCRM Kubernetes clusters
([#417](https://github.com/VilnaCRM-Org/crm/issues/417), epic E18).

## Context and Problem Statement

The `production` image runs `serve` on Bun, starts through a shell entrypoint that rewrites
`index.html` and `serve.json` from `APP_CONFIG_*`, and needs a writable `/app`. The clusters admit
only pods with a read-only root file system, user 65532 and no capabilities. The website already runs
there on static-web-server, and its chart library, probes and publish workflow are proven. What
serves the CRM in a cluster, and how does one image learn the addresses of its environment?

## Decision Drivers

- One image runs in test and in production, so nothing of an environment is built in.
- The root file system is read-only, and the pod needs no writable path.
- A missing or incomplete configuration must be visible. The bundle has the addresses of the local
  mocks as build-time fallbacks, and a silent fallback would look like a broken API.
- A page that was opened before a release still needs its lazy chunks after it.
- The organisation maintains one way to serve a static site, not two.

## Considered Options

1. **static-web-server with one mounted script** — the model of the website.
2. **static-web-server with an init container** that renders `index.html` into a volume.
3. **The existing `production` image** with writable volumes.

## Decision Outcome

Chosen option: **"static-web-server with one mounted script"**, because it is the only one that needs
neither a writable path nor code that runs at start. These artifacts implement it:

- The stages `predecessor`, `served-root` and `serving` of the `Dockerfile`, with `serving` last, and
  the build scripts in `scripts/ci/serving/`.
- `config/serving-policy.json`: the root, the port, the routes and the required settings. The headers
  come from `config/security-headers.json`.
- `public/index.html` loads `/runtime-config.js` with `defer`, before the bundle. The image does not
  hold that file, and its configuration block names the required settings in `data-required`, which
  `appConfigGuard` checks before the first render.
- `make ci-publish-gate`, `make test-image` and `.github/workflows/publish.yml`.

[`docs/serving.md`](../serving.md) is the contract of the image.

An unknown address answers with the app shell and status **404**. The plan asked for status 200
(CRM-FR-5). The website answers 404 as well, a crawler does not index the address, and a monitor sees
a wrong link. The user sees the same page either way, because the router renders it. The routes of the
app are listed in `config/serving-policy.json`, so each of them still answers 200. The server reads
the page of the 404 as text: it drops the last line break, so the body is one byte shorter than that
of `/`, and it sends the page without compression.

Two headers that the plan asked for are not sent, which is a deviation too:

- **`Cross-Origin-Opener-Policy` is not sent.** Linking a social account opens a popup and keeps its
  handle to see that the user closed it. The popup goes to the provider and comes back to our
  origin. With an opener policy on our pages, a browser may move the returning page to another
  browsing context group, and the handle then reports a closed window while the user is still
  there. `SECURITY.md` records the same decision for the other stacks.
- **`Cross-Origin-Embedder-Policy` is not sent.** It has a use only together with the opener policy,
  for `SharedArrayBuffer` and precise timers, which the app does not use. `require-corp` would also
  block every avatar whose host does not send `Cross-Origin-Resource-Policy`.

`X-XSS-Protection` is not sent either. Browsers removed the filter that it controlled.
`Referrer-Policy` stays `strict-origin`, which never sends a path or a query to another site.

### Public host

Decided on 2026-12-26 for S18.10 and S18.11:

- **No record for `www.app.<domain>`.** The plan let 30 days of access logs decide. AWS and its
  logs are gone, so nobody can read them. On 2026-12-26 neither `www.app.vilnacrm.com` nor
  `www.app.vilnacrmtest.com` had an address in public DNS (1.1.1.1 and 8.8.8.8), so no visitor
  loses a working address. Universal SSL does not cover a second-level host either. _To be
  confirmed by the owner._
- **The metrics of static-web-server stay off.** They would be public on the port of the site.
  Traefik counts the requests by service ([Serving](../serving.md#metrics)). This replaces a
  criterion of S18.11. _To be confirmed by the owner._
- **`check-deployed-site.mjs` proves the transport of a public host:** plain http redirects for
  good to the same address, TLS 1.1 is refused, the certificate matches the name for 14 more days
  or longer, and brotli and gzip are answered. Cloudflare renews a certificate of 90 days about 30
  days before its end. With less than 14 days left, the renewal has failed for two weeks and two
  weeks remain.
- **Open: no firewall rule answers an injection.** `/?id=1' OR 1=1--` gets status 200 on both
  hosts and not 403. The rules are the stories S36.7 and S36.8 of bootstrap-infrastructure. The
  check asks for 403 only when they are live.

## Positive Consequences

- The pod runs with a read-only root, without a shell and without a writable path.
- The same digest runs in test and in production.
- Hashed files of earlier releases stay available, and a missing file is never cached.
- The production policy allows no loopback origin; only the test harness image does.

## Negative Consequences

- Every page load makes one more request, `/runtime-config.js`, before the app starts. It is
  `no-store`, and its effect on Lighthouse is not measured yet.
- The list of routes exists twice, in `config/serving-policy.json` and in
  `src/routes/route-paths.ts`. A unit test compares them.
- Until the old delivery is gone, the repository builds two deployable images. `CRM_PUBLISH_ENABLED`
  lets only one of them reach the package.
- An app shell without an opener policy can be referenced by a window that opened it.

## Pros and Cons of the Options

### static-web-server with one mounted script

The image is static, and a ConfigMap holds the only file that differs between environments.

#### Good (static-web-server with one mounted script)

- No code runs at start, and a readiness probe on the script proves the mount.
- The chart library already renders such a file for the website.

#### Bad (static-web-server with one mounted script)

- The configuration arrives in a second request instead of inside the HTML.

### static-web-server with an init container

The plan of 2026-12-06 rendered `index.html` in an init container.

#### Good (static-web-server with an init container)

- The configuration stays inside the HTML, so there is no extra request.

#### Bad (static-web-server with an init container)

- It needs a second image with Node.js, a writable volume and a copy of every served file.
- The website works without one, so the platform would have to support two designs.

### The existing `production` image

`serve` on Bun with its entrypoint, and volumes for the files it rewrites.

#### Good (The existing `production` image)

- Nothing new to build.

#### Bad (The existing `production` image)

- It needs a writable path, a shell and a full JavaScript runtime to serve files.
- `serve` answers no health path and sends no precompressed files.

## Links

- [Issue #417](https://github.com/VilnaCRM-Org/crm/issues/417)
- [Serving](../serving.md)
- [Runtime configuration](../../src/config/runtime/README.md)
