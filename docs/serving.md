# Serving

The VilnaCRM clusters run the CRM as one image: static-web-server with the built files (issue #417,
[ADR-007](adr/007-static-web-server-runtime.md)). This page is the contract of that image. The chart
that runs it is in `deploy/chart`, and the platform rules are in
[bootstrap-infrastructure](https://github.com/VilnaCRM-Org/bootstrap-infrastructure).

## The image

`serving` is the last stage of the `Dockerfile`, because the org workflow publishes the last stage.
Its files come from the stage `build`, never from the test harness.

| Contract                      | Value                                               |
| ----------------------------- | --------------------------------------------------- |
| Port                          | 8080                                                |
| Health path                   | `/health`                                           |
| User and group                | 65532                                               |
| Root file system              | read-only; the server writes nothing                |
| Site root                     | `/srv/crm/site`                                     |
| Server configuration          | `/etc/static-web-server/static-web-server.toml`     |
| Runtime configuration         | one mounted file, `/srv/crm/site/runtime-config.js` |
| Commit of the running release | `/version.json`, field `commit`                     |
| SHA-256 of its app shell      | `/version.json`, field `indexSha256`                |

Build it with `make build-image` and test it with `make test-image`. The test runs the image as the
cluster does and checks the table above, every route, the headers and the compressed copies. The
workflow `image testing` does the same on every pull request, and `publish.yml` on the published
image. In both the image may have at most 71.25 MB uncompressed. The published one also holds the
files of earlier releases.

`make test-image-e2e` runs the E2E specs tagged `@deployed` on that image in Chromium, and then
`tests/e2e/flag-relay` with a local flag relay beside it
([Feature flags](feature-flags.md#the-flag-relay)). The job `cluster image` runs it on every pull
request that is no draft. All other browser lanes use the image `test-harness`, which has another
server. The specs without the tag need its mock server or its seed.

`make scan-image` scans this image too, but Trivy finds no package list in it: the server is one
static binary. A green scan therefore says nothing about the server. Follow the advisories of
static-web-server and move the pin when one is published.

`/version.json` also has the fields `version` and `builtAt`. The version is the one in
`package.json` at the published commit. The release job raises it in a later commit, so it names the
release before. Identify a running image by `commit`.

## What an address answers

| Address                               | Status | `Cache-Control`                       |
| ------------------------------------- | ------ | ------------------------------------- |
| `/` and every route of the app        | 200    | `no-cache`                            |
| An unknown address                    | 404    | `no-cache`, with the app shell        |
| A hashed file of the image            | 200    | `public, max-age=31536000, immutable` |
| Any other address below `/static/`    | 404    | `no-store`                            |
| `/runtime-config.js`, `/version.json` | 200    | `no-store`                            |

The routes are listed in `config/serving-policy.json`, and a test compares them with
`src/routes/route-paths.ts`. An unknown address gets the shell with status 404, so the router shows
its own page and a crawler or a monitor sees the truth. This differs from CRM-FR-5; the
[ADR](adr/007-static-web-server-runtime.md) has the reason. The server reads this page as text and
drops the last line break, so the body is one byte shorter than that of `/`. It sends the page
without compression.

The server cannot set a header by status. A rule for `/static/**` would let a browser or a CDN keep
the 404 of a missing file for a year. So the build lists the exact files that may be kept, and
everything else below `/static/` is `no-store`.

The server compresses nothing itself. The build writes a brotli and a gzip copy beside each text
file, when the copy is smaller.

## Logs

The server logs nothing of a request. The configuration sets `log-level = "error"` and turns off the
logging of the remote address, `X-Real-IP` and `X-Forwarded-For`; at `warn` it would write whole URIs
with their queries. The file overrides the `SERVER_LOG_*` variables and the command line.

`make test-image` checks this. It fails if `deploy/` sets such a variable, names another config file
or mounts below `/etc`. It runs the server with variables that ask for every line, sends marked
requests and fails when a marker is in the container log. A second server at `warn` must log the
query marker, so an unread log cannot pass.

## Runtime configuration

The chart mounts one generated script. The shell loads it before the app starts, and it replaces the
text of the `app-runtime-config` block:

```js
document.getElementById('app-runtime-config').textContent =
  '{"apiBaseUrl":"https://…","graphqlUrl":"https://…","notificationEventsUrl":"https://…","flags":{}}';
```

The image does not hold this file, so a readiness probe on `/runtime-config.js` fails without the
mount. The app shows its error page when the script is missing or when one of the three addresses is
absent or is not an `http(s)` URL ([runtime configuration](../src/config/runtime/README.md)).

| Setting                 | Variable of the other stacks         |
| ----------------------- | ------------------------------------ |
| `apiBaseUrl`            | `APP_CONFIG_API_BASE_URL`            |
| `graphqlUrl`            | `APP_CONFIG_GRAPHQL_URL`             |
| `notificationEventsUrl` | `APP_CONFIG_NOTIFICATION_EVENTS_URL` |
| `flagsEndpoint`         | `APP_CONFIG_FLAGS_ENDPOINT`          |
| `flags.<name>`          | `APP_CONFIG_FLAG_<NAME>`             |

`flagsEndpoint` is optional, and no environment sets it ([feature flags](feature-flags.md)).

`APP_CONFIG_AVATAR_ORIGIN` is not in the script. It only widens the Content-Security-Policy.

## Headers

The image sends the baseline of `config/security-headers.json` on every answer. It sends no
`Content-Security-Policy`, because that names the origins of an environment. The route of the chart
sends it, and it has to be this policy:

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data: <API origin> <avatar origin>; font-src 'self';
connect-src 'self' <API origin> <GraphQL origin> <notification events origin> <Sentry origin>;
manifest-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'
```

Leave out an origin that the environment does not use. `<Sentry origin>` is the origin of
`REACT_APP_SENTRY_DSN`, which is empty in the image build today, so no image reports to Sentry yet.

`Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` are not sent.
[ADR-007](adr/007-static-web-server-runtime.md) has the reasons.

## Files of earlier releases

A page that was opened before a release still loads its lazy chunks afterwards. So an image also
holds the hashed files of earlier releases, which the build copies from the released image
(`PREDECESSOR_DIGEST` and the build context `predecessor`). The rules are those of the website:

- A release stays for 14 days after its service ended. The first build that sees it replaced records
  the end as seven days later, which leaves time for a rollout.
- The two releases that served last always stay. A release that was aborted before any user reached
  it does not count.
- The release that production serves stays too, whatever its age, if two conditions hold.
  `https://app.vilnacrm.com/version.json` must answer during the publish, and the predecessor image
  must still hold the release. If the site does not answer, only the two rules above apply. If the
  predecessor no longer holds the release, the build goes on with a warning, and an open page of that
  release can miss a script.

`/srv/crm/retention-manifest.json` lists the releases and their files. It is not served. Without a
predecessor the image holds only its own files. A predecessor that cannot be read or verified stops
the publish.

Both rules together keep a release about 21 days after the build that sees it replaced. There is no
upper limit on releases, because an open page may still need the files of any of them. One release
adds at most 3.6 MB (files that releases share count once), so about 16 earlier releases fit in the
71.25 MB. If every merge to `main` had been a release, the image would have held up to 23 in
September 2026, at most 95.8 MB. Several merges in one release make it smaller.

When the job `smoke` fails on the size, nothing is proposed for release and the sites keep their
release. Do not delete files from the image. Release less often until old releases leave the image,
and publish again with the next merge. If the release cannot wait, raise the limit in `publish.yml`
and `image-testing.yml` in a reviewed pull request.

### Check that an image has the files of the release before

`PREVIOUS_SITE_URL` names a site that still serves the release before. The check then asks `SITE_URL`
for the files under `/static/` that the shell of that other site names. Run it for a release that is
on test, before its promotion to prod:

```bash
make check-deployed-site SITE_ENV=test PREVIOUS_SITE_URL=https://app.vilnacrm.com
```

It is red when a file is missing, empty, answered with the shell or not cached for a year. It is
also red when the other site does not answer or serves the same commit, as it does after the
promotion, because then nothing can be compared. It cannot see the lazy chunks, because no page names
them. For those the image build compares the files with the retention manifest and stops when one is
missing.

Each file is asked with a query that is new in every request (`?retained=…`). Cloudflare keeps a
copy per address, query included, so it has none and the site itself answers. An answer that
Cloudflare still marks as cached is red. When the other site names no `indexSha256`, the check says
that it did not compare that shell, and a mix of two releases there stays unseen.

## The suites on a deployed site

Seven suites run against a published site (S18.7). Each is one make target that reads `SITE_URL`
and ends with an error when its suite fails, misses a floor or lacks a baseline.
`scripts/ci/deployed-suite.sh` accepts `https://app.vilnacrmtest.com`, `https://app.vilnacrm.com`
and a local address, and refuses anything else. These targets have no default address: without
`SITE_URL` they end with an error.

- `check-deployed-content`: `check-deployed-site.mjs`. The environment follows the address.
- `test-deployed-e2e`: the Playwright specs tagged `@deployed`, desktop and phone, in Chromium. No
  retry.
- `test-deployed-visual`: the visual specs tagged `@deployed`, against the committed baselines of
  the project `chromium`. A missing baseline is a failure.
- `test-deployed-lighthouse-desktop` and `test-deployed-lighthouse-mobile`: the pages of
  `lighthouse/constants.js` that answer 200, with the floors of `lighthouserc.desktop.js` and
  `lighthouserc.mobile.js`.
- `test-deployed-memory-leak`: the Memlab scenarios that need no session, with the gate of the
  nightly run.
- `test-deployed-load`: the k6 smoke on pages and one script, about 50 `GET`, with the floors of
  the homepage smoke in `config.json.dist`. The scenarios average, stress and spike do not run here.

Each target has a twin that ends in `-prod-safe`. The production address accepts only the twins. A
twin runs what submits no form: the Playwright specs that also have the tag `@prod-safe`, and
Memlab without `password-recovery`, which presses the submit button of an incomplete form. The
other suites only read, so their twins run the same.

- **Tags.** A spec gets `@deployed` when it needs neither a mock server nor the preloaded-auth
  seed. A route that Playwright answers inside the browser is fine. A request that would write and
  that no stub answers is aborted, and the test fails (`tests/e2e/utils/read-only-test.ts`). Memlab
  and Lighthouse have no such guard; what they open here sends no form. `tests/unit/tooling/deployed-suites.test.ts`
  keeps the number of tagged files from falling.
- **Not covered.** Pages behind the sign-in have no session here, so the app shell and the settings
  run only in the pull request lanes, and the Memlab scenario `home` only at night. The specs
  without the tag also stay in the pull request lanes: the other accessibility specs, those that submit
  the sign-in, registration, two-factor and social forms, and the visual specs of notifications, the
  submit loader and phones. Nobody has checked yet which of them could run here with their stubs,
  and S18.7 asks for all that can. Lighthouse and the visual suite leave out the page for an unknown
  address, because both refuse a page with status 404. The e2e suite opens it.
- **Links in an e-mail.** The pages that confirm an address redeem their token as soon as they load,
  which is a mutation. Lighthouse opens them without a token here, so it audits the message for a
  broken link.
- **One audit less in test.** Lighthouse skips `is-crawlable` on the test site, which must not be
  indexed. The floor of the category stays. Its floor of `best-practices` checks nothing
  today, here and in the pull request lanes, because the configs name the category wrongly (issue
  #337).
- **Tools.** The browser suites run in the Playwright image of `Playwright.Dockerfile`, and k6 in
  the pinned image of `tests/load/deployed.Dockerfile`. `DEPLOYED_SUITE_HOST=1` with `CHROME_PATH`
  uses the browser of the machine instead, for a proof by hand. The visual suite refuses that,
  because its baselines need the fonts of the image. With Google Chrome the three tests of
  `error-pages-offline.spec.ts` fail: it also loads the favicon, which is not there offline.
- **Console.** Cloudflare adds two scripts to the pages of a browser: its bot detection (prod) and
  the beacon of Web Analytics (test and prod). The policy blocks both, and the browser logs an
  error for each. The console guard of the e2e suite passes over those lines on a deployed site.
  The line about an inline script names no source, so any other blocked inline script passes too.
  In Lighthouse the same errors lower `best-practices` to 0.92 on the test site, below the 0.95 of
  the desktop config. So turn both additions off at Cloudflare before issue #337 is fixed.

### Reports

Every suite writes to `reports/deployed/<suite>` and deletes what an older run left there:

| Folder below `reports/deployed`           | Content                               |
| ----------------------------------------- | ------------------------------------- |
| `content`                                 | `check.log`                           |
| `e2e`                                     | `html`; `output` (traces of failures) |
| `visual`                                  | the same, with the differing images   |
| `lighthouse-desktop`, `lighthouse-mobile` | the reports as HTML and JSON          |
| `memory-leak`                             | `memlab.log`                          |
| `load`                                    | `summary.md` and `summary.json`       |

### The caller, still to be added

`deployed-verify.yml` of bootstrap-infrastructure runs the suites on GitHub runners and is not on
its `main` yet (pull request 926). It prepares each job with
`.github/actions/deployed-verify-setup`, which takes no input. Its checkout needs
`persist-credentials: false` and its job only `contents: read`, because the browser container mounts
the whole checkout. When it is merged, one pull request
here replaces `deployed-site.yml` with `.github/workflows/deployed-verify.yml`, made from the
platform's `docs/examples/deployed-verify.yml` and pinned to a commit of its `main`, with these
inputs:

```yaml
suites: >-
  ["check-deployed-content", "test-deployed-e2e", "test-deployed-visual",
  "test-deployed-lighthouse-desktop", "test-deployed-lighthouse-mobile",
  "test-deployed-memory-leak", "test-deployed-load"]
reports: reports/deployed
```

The workflow adds `-prod-safe` itself for the profile `prod`. It then needs the seeded failures of
S18.7 as a dispatched run, and the variables `DEPLOYED_VERIFY_ENABLED` here and
`DEPLOYED_VERIFY_REQUIRED` in the platform. Cloudflare can answer a run on GitHub
against production with 403
([runbook](./runbooks/uptime-alert.md#cloudflare-refuses-the-check)). That run is then red.

Also open in S18.7, and not part of the suites here: the k6 scenarios average, stress and spike as
a job inside the cluster, their start from the analysis of a rollout (S37.4), and the link from the
commit status to the reports, which the platform writes.

## Metrics

The metrics of static-web-server stay off. It would serve them on the port that serves the site,
so anyone could read them, and the chart library has one port. The platform counts the requests at
Traefik instead, by service and status, on a Service that no route reaches (`docs/edge.md` and
`scripts/platform_edge.py` of bootstrap-infrastructure). This replaces the metrics endpoint of
S18.11:

- The analysis of a canary reads those series: `charts/vilna-service/templates/_analysis.tpl`,
  with the rules in `platform/addons/observability/templates/rules.yaml`.
- On its `main` these alerts exist: `ErrorBudgetBurnFast`, `ErrorBudgetBurnSlow` and
  `CanaryNeedsAttention` for each service, and `MetricsSourceMissing`, `MetricsVolumeFilling`,
  `MetricsDiskLow` and `AlertsReachNobody` for the measurement itself. Nobody receives them yet
  (`docs/observability.md`).
- Its pull request 906, a draft, adds a receiver and, for each service, `ServiceDown`,
  `ServerErrors`, `SlowResponses`, `TrafficFlood`, `TrafficDrop`, `ReplicasMissing` and
  `ContainerRestarts`. It also adds alerts for the tunnel, the nodes and Argo CD.

Traefik counts what reaches the cluster. An answer from the Cloudflare cache, which is most hashed
files, is in no series.

## Delivery

`test-deployed-load` prints the time to first byte and the time of the whole request for the two
cache classes, without the time to connect. On 2026-12-26 a workstation in Georgia sent 52 `GET` to
each site, five a second. A page is `no-cache` and comes from the origin; a hashed script was a `HIT`
at Cloudflare:

| Site | Cache class   | Requests | First byte, median | First byte, p95 | Whole, p95 |
| ---- | ------------- | -------- | ------------------ | --------------- | ---------- |
| test | page          | 26       | 108 ms             | 269 ms          | 270 ms     |
| test | hashed script | 25       | 13 ms              | 26 ms           | 31 ms      |
| prod | page          | 26       | 148 ms             | 374 ms          | 374 ms     |
| prod | hashed script | 25       | 15 ms              | 26 ms           | 35 ms      |

Cloudflare answers with brotli or gzip, as the client asks (`check-deployed-content`). A page always
comes from the cluster, so its time depends on the distance to it. This is one place and a small
sample. The second region of S18.11 is still open: the first run of `test-deployed-load` on a GitHub
runner prints the same table in its log and writes it to `summary.md`.

## Publish and promote

`publish.yml` runs on every push to `main`, except one that changes only
`deploy/chart/release.yaml`:

1. `quality` runs `make ci-publish-gate`: all linters, the seed gate over the images, and the unit
   and integration tests. Any red check stops the publish. The org workflow has no input for such a
   gate, so it is a job that the publish needs.
2. `predecessor` finds the released image and verifies its signature.
3. `publish` calls the org workflow `service-publish.yml`, which builds, signs and pushes by digest
   and packages the chart.
4. `smoke` verifies the signature of the new digest and runs the container test on it.

A failed `smoke` leaves a digest that is published and signed. It is not released: `release-pr.yml`
proposes a commit only when every publish run of it has ended as a success. Publish a fix.

The workflow `release-pr.yml` of bootstrap-infrastructure then writes `deploy/chart/release.yaml`
in a pull request, and `promote.yml` moves the release to production.

### The publishing switch

The repository variable `CRM_PUBLISH_ENABLED` decides which workflow pushes
`ghcr.io/vilnacrm-org/crm`:

| `CRM_PUBLISH_ENABLED` | `publish.yml`            | Image steps of `autorelease.yml`       |
| --------------------- | ------------------------ | -------------------------------------- |
| not `true`            | every job is skipped     | push the old `production` image        |
| `true`                | pushes the cluster image | skipped; the tarball is still released |

Both read the variable when their run starts. Change it only while no `main verification` run is in
progress. Before the first `true`:

1. `deploy/chart` is on `main`, with the placeholder `release.yaml` and the digest of the library
   chart. The placeholder names no digest.
2. The environment `publish` exists, admits only `main`, and holds `COSIGN_PRIVATE_KEY` and
   `COSIGN_PASSWORD`. Never store them as repository or organisation secrets.
3. bootstrap-infrastructure lists `crm` in `PREDECESSOR_SERVICES`, so an image without the files of
   the last release is not proposed.
4. The check `release / Release shape` of `service-ci.yml` is required on `main`. Without it a pull
   request can put any digest into `deploy/chart/release.yaml`.
5. The check `crm chart` of `chart-testing.yml` is required on `main`.

The packages `crm` and `charts/crm` may stay private until the release App is installed; the
[runbook](runbooks/k8s-release-and-rollback.md) and the platform's `docs/crm-launch.md` have the
order. They must be public before the second publish, which reads the image of the first release.

To move the pin of the org workflow, change the SHA in the job `publish` and `SIGNER_REF` in the job
`smoke` together.
