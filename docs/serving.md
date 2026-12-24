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

Build it with `make build-image` and test it with `make test-image`. The test runs the image as the
cluster does and checks the table above, every route, the headers and the compressed copies. The
workflow `image testing` does the same on every pull request, and `publish.yml` on the published
image. In both the image may have at most 71.25 MB uncompressed. The published one also holds the
files of earlier releases.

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
| `flags.<name>`          | `APP_CONFIG_FLAG_<NAME>`             |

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
