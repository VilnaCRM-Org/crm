# Release and rollback on the Kubernetes clusters

How a commit of this repository reaches `https://app.vilnacrmtest.com` and
`https://app.vilnacrm.com`, how the first serve in test and in prod goes, and how to go back (S18.4,
S18.7, S18.8, S18.12, issue #417). It follows the website runbook `docs/runbooks/first-serve.md` of
the `website` repository. The platform half, with the cluster, the edge, Argo CD and the promotion,
is in `bootstrap-infrastructure` (`docs/service-release.md`, `docs/platform-tenancy.md`,
`docs/vilna-service-chart.md`). If two pages disagree about the platform, the platform page wins.

**A green check does not mean that users can sign in.** The app is a static single-page app. Every
check in this runbook proves that the site is served whole and configured: the shell, the files, the
headers, the runtime configuration and the version. None of them calls the API. While the backends
(`api`, `user-service`, `notification-service`) do not run in the clusters, a visitor sees the
sign-in page and cannot sign in. [What works](#what-works-without-the-backends) lists the rest.

## Who does what

- **Owner** (`@Kravalg`): merges the pull requests, approves environments, does the account steps
  (Cloudflare, DNS) and decides the open questions.
- **Claude**: prepares pull requests and runs the checks from outside. Never merges, never
  dispatches a workflow and never writes `release.yaml`.
- **Org GitHub App**: opens and merges the release pull request that changes
  `deploy/chart/release.yaml`, and moves `deploy/prod`. Until the first release the file is the
  placeholder (service name only, no digest), so nothing can be served and a render without a
  digest fails.
- **Owner merges every pull request to `main` of this repository himself, without auto-merge.**
  Another merge stops every release until the platform moves `BASELINES`
  (`docs/crm-launch.md`, step 2).
- **Argo CD**: applies the chart of the release to the cluster. The Argo Rollout runs the canary and
  its analysis.

## Delivery

```mermaid
flowchart TD
  push["push to main"] --> gate["quality gate: ci-publish-gate"]
  gate --> publish["publish: signed image and chart, tags source-COMMIT"]
  publish --> pr["release pull request: only deploy/chart/release.yaml"]
  pr -->|"owner merges"| argotest["Argo CD syncs crm-test with values-test.yaml"]
  argotest --> canarytest["canary 50 percent, analysis: error-rate, latency-p95, restarts"]
  canarytest -->|"analysis fails"| aborttest["rollout aborts, stable version serves"]
  canarytest --> checktest["check-deployed-site on app.vilnacrmtest.com"]
  checktest --> soak["promote.yml: 2 hours in test, no hold-prod issue"]
  soak --> promote["deploy/prod moves, tag prod/DATE.N"]
  promote --> argoprod["Argo CD syncs crm with values-prod.yaml"]
  argoprod --> canaryprod["canary 25 and 50 percent, each measured"]
  canaryprod -->|"analysis fails"| abortprod["rollout aborts"]
  canaryprod --> checkprod["check-deployed-site on app.vilnacrm.com"]
  checkprod --> watch["watch of prod: healthy tag, alerts"]
  watch -->|"bad release"| rollback["Service rollback workflow"]
```

The chart is `deploy/chart`: `values.yaml` for both environments, `values-test.yaml` and
`values-prod.yaml` for one each, `values.schema.json` for the rules, `vilna-service.digest` for the
library it depends on. `scripts/ci/test-chart.sh` lints, tests and renders it, and
`scripts/ci/check-chart-config.mjs` checks what it renders against the rules of the app. The check
of a deployed site is `scripts/ci/check-deployed-site.mjs`, with its rules in
`scripts/ci/deployed-site.mjs` and its steps in `scripts/ci/deployed-site/`.

The image holds no runtime configuration. The chart writes one script, `/runtime-config.js`, from
the `runtimeConfig` values and mounts it over the missing file. The same image digest therefore runs
in test and prod. The route sets the Content-Security-Policy of the environment from the same
values, so the policy never names `localhost`.

## What the checks prove

- `scripts/ci/test-chart.sh` proves that the chart lints, passes its unit tests and the platform
  admission rules, and refuses what it must refuse. It does not prove that a cluster accepts it.
- `scripts/ci/check-deployed-site.mjs` sends `GET` and `HEAD` only. It proves that:
  - one version answers, and it is the given commit;
  - every app route (also `/sign-in/` with the slash) returns the same shell, with the title
    `VilnaCRM` and exactly one `#root`, so a blank or wrong page fails. In prod Cloudflare puts a
    script with a new request id into each page. The check leaves out exactly that script
    (`scripts/ci/deployed-site/cloudflare.mjs`), and any other difference fails;
  - an unknown address answers **404 with the shell** and the same headers. The plan asked for 200
    (CRM-FR-5). The image answers 404 on purpose, so that no crawler keeps an address that does not
    exist (ADR 007 of the image). The check demands 404, and a 200 fails it;
  - every script and style the shell names answers with its type, is not HTML and is `immutable`;
  - a missing file is a 404 that nobody keeps;
  - the headers, the policy, the robots header and the runtime config are right;
  - on a public address, plain http redirects for good to the same address, TLS 1.1 is refused, the
    certificate matches the name for at least 14 more days, and brotli and gzip are answered. With
    `--direct` these are not checked, because Cloudflare gives them.

  It does not prove that the API answers or that anyone can sign in.

- The analysis of the canary compares the errors, the answer times and the restarts of the new
  version with the old one. A slower version passes while its p95 stays under 0.25 seconds
  (`latencyFloorSeconds` in `deploy/chart/values.yaml`). It does not prove that a feature works.

A script that only another script names at run time is out of the sight of the check, which requests
what the shell names. The image build keeps the hashed files of the previous release for that reason
(`docs/service-release.md` of `bootstrap-infrastructure`, "An image keeps the files of the last
release"). The signed provenance of the image names that release as `PREDECESSOR_DIGEST`. The platform
compares it for the crm only when `PREDECESSOR_SERVICES` of `scripts/release_pr.py` names `crm`, which
a platform pull request adds ([Merge order](#merge-order)).

### While a canary runs

The gateway splits the requests of the public host between the two versions by request, not by
visitor. A run of the check can then see the shell of one version and a script of the other. The
check does not report that as a broken site.

1. It asks `/version.json` `--samples` times (ten by default) at the start and as many at the end.
   More than one commit at the start, or another commit at the end, ends the run with exit code `3`
   and the line `VOID`. That is neither a pass nor a failure.
2. When a commit is given and only another one answers, the canary may be at a small weight. The
   check then asks 30 more times (or three times `--samples`, if that is more). If the given commit
   answers now, the run is void. If not, it fails: from outside, a single old version cannot be told
   from a wrong release. Run it again when the rollout has ended, or use `--direct`.
3. A bad answer of `/version.json` is a fault, also at the end of the run: it ends with exit code
   `1`, not `3`.
4. Repeat a void run when the rollout has ended: the status page shows the Rollout as Healthy and
   `/version.json` names one commit.
5. To check the canary itself, take the canary Service, which only the new version answers, and pass
   `--direct`. Without kube credentials this is not possible, and the public check waits for the end
   of the rollout.

```bash
kubectl -n crm-test port-forward service/crm-canary 8080:8080
node scripts/ci/check-deployed-site.mjs http://127.0.0.1:8080 \
  --env test --direct --commit <full commit>
```

`--direct` leaves out the headers that only the route sets: the policy, the security headers and the
robots header. An exit code of `1` is a failure of the site: do not serve that release.

## Missing scripts

A 404 under `/static/` must not be cached. During a rollout a visitor who gets the new page may ask
a pod of the old release for a new script. If the answer carries a long cache header, Cloudflare and
the browser keep the missing script for a year, and the site stays broken for that visitor.

The rule is Pulumi-managed. It is the switch `edgeCache.app` in the stack files of
`bootstrap-infrastructure`, not a hand edit in Cloudflare (`docs/cloudflare-edge-tls.md`,
"Static 404 cache rule"). It is `app: true` in the stack of test (`docs/crm-launch.md`, step 5) and
again in the stack of prod (step 10). A preview shows one update of `edge-cache-static-no-store` and
nothing else. Compare its path `/static/` with the built image before the apply.

**The chart guards this.** It refuses the host `app.vilnacrm.com` while `missingChunksNotCached` is
false. `values-prod.yaml` says `true` since 2026-12-25, when the check of step 8 of the launch passed
in test: a missing file under `/static/` was 404 with `no-store` twice and never
`cf-cache-status: HIT`. The same check passed on `app.vilnacrm.com` after the first serve in
prod on 2026-12-25.

## Pages after a rollback

The route removes `Last-Modified` from every response. Without it a browser could ask an older
release whether its page is still current, the server would say yes, and a rolled-back page would
stay alive. The deployed check fails a page that carries the header. The cost is small: a page is
sent whole on every revalidation, and files under `/static/` have a hash in their name and stay
cached for a year.

## First serve

**The ordered list is `docs/crm-launch.md` of `bootstrap-infrastructure`.** It is the only list of
steps, with who does each, what must be seen and the way back. This runbook does not repeat it: a
second list would drift from the platform (the switches, the listener, the load entry point, the
observability entries, the environment `publish`, the add-on `argo-rollouts-crm` and the order of
prod all live there). If the two disagree, the platform wins. The steps that belong to this
repository are the following. The numbers are those of that list.

- **Step 2: what this repository brings, with the publish switch off.** The image, the chart and the
  workflows come in **one** pull request, which the owner merges. The chart renders HTTPRoutes only
  for `app.vilnacrmtest.com` and `app.vilnacrm.com`, the file `deploy/chart/release.yaml` is the
  placeholder, and `/version.json` names the commit. `chart-testing.yml` reports the check
  `crm chart` on every pull request, `service-ci.yml` reports `release / Release shape`, and
  `deployed-site.yml` checks the test site after a release. `publish.yml` calls the org workflow
  after the quality gate, and runs only while the variable `CRM_PUBLISH_ENABLED` is `true`.
  [What the merge does](#what-the-merge-does) has the rest. `release / Release shape` runs from
  `main`, so it cannot report on this pull request. The next one is the first that reports it.
- **Step 3: the order of publishing.** (a) The rulesets `main: checks` and `main: history`, where
  `main: checks` requires **both** checks, `release / Release shape` and `crm chart`. Do it only
  after the merge of step 2: before it, no pull request can report them, and none can be merged.
  (b) The environment `publish` with its keys.
  (c) **Last**, the switch `CRM_PUBLISH_ENABLED`. **Never set it before both checks are required on
  `main`:** without them a pull request can put any digest into `deploy/chart/release.yaml`.
  (d) Then merge one more pull request, any that changes more than `deploy/chart/release.yaml`. Only
  a push to `main` publishes, so the merge of step 2 published nothing. Must be seen: a green
  publish run, with a signed image and a chart of the same commit.
  Step 4 (rulesets for the App, then the App) follows in the platform list.
- **Step 5 and step 10: the cache rule** of [Missing scripts](#missing-scripts).
- **Step 8: the first release in test.** Start the release with the command below and merge its
  pull request in this repository. The first release has no canary, because nothing is older.
  Then run the check from outside:

  ```bash
  gh workflow run release-pr.yml -R VilnaCRM-Org/bootstrap-infrastructure --ref main \
    -f service=crm
  node scripts/ci/check-deployed-site.mjs https://app.vilnacrmtest.com --env test \
    --commit <full commit of release.yaml> --samples 20
  ```

  `deployed-site.yml` runs the same check by itself after the merge. Must be seen: `PASS`, 20
  answers of `/version.json` that name the commit, and a missing file under `/static/` that is 404
  with `no-store` twice. Way back: a release of a newer commit, or the holding page. **A release
  pull request cannot be reverted.** The Release shape check refuses anything that is not a newer
  release. Revert the code on `main` and release again.

- **Step 9: the first promotion, then the second release.** The order matters:
  1. Set the switch and start **Promote** until the run says that test serves the first commit:

     ```bash
     gh variable set CRM_PROMOTION_AUTOMATION_ENABLED -R VilnaCRM-Org/bootstrap-infrastructure \
       --body true
     gh workflow run promote.yml -R VilnaCRM-Org/bootstrap-infrastructure --ref main \
       -f service=crm
     ```

  2. Only then merge the second release. These are two merges. First the pull request that sets
     `missingChunksNotCached: true`: it is a code change, so its merge publishes an image and a chart,
     and releases nothing. When its publish run is green, start **Release PR** with the command of
     step 8, and merge the release pull request too. Merge no other for about an hour after the
     canary. If the second release came before the first item, release one more.
  3. Wait until its canary has ended, run the check of step 8 again, and start **Promote** again
     with the same command.

  Without `-f service=crm` the run is for the website. The first promotion creates `deploy/prod` in
  this repository, and its soak is 30 minutes. Check `helm template` with the prod values for the
  commit that is promoted before the merge.

- **Step 12: `deploy/prod` exists.** Only then may the platform set `deploy.prod: true`. A missing
  branch stops the Argo CD ApplicationSet of **all** services, the website too.
- **Step 13: the first serve in prod.** Two platform pull requests: first only
  `deploy.prod: true`, then, at least ten minutes later and when the pods of the crm are Healthy, the
  holding page (`hostnames: []`, `parked: true`). Run the check on
  `https://app.vilnacrm.com --env prod --commit <full commit> --samples 20`, and check that
  `curl -sI https://app.vilnacrm.com/` has no `x-robots-tag` and that `/runtime-config.js` names
  `api.vilnacrm.com`. Nobody can see the pods in prod from outside, so prepare the commit of the way
  back before the second pull request.
- **Steps 14 and 15:** the promotion of the healthy release, the site probe and the uptime check
  (`uptime-check.yml`, [runbook](./uptime-alert.md)).

Open `/`, `/sign-in` and `/boards` in a browser once the site serves. The console shows no blocked
style and no blocked script of the crm. In prod it shows two blocked scripts of Cloudflare, the
inline one and `static.cloudflareinsights.com/beacon.min.js`: the policy allows only scripts of the
site (seen on 2026-12-25), and the app works without them. It also shows failed requests to
`api.<domain>` while the backends are missing, which is expected ([what
works](#what-works-without-the-backends)).

Every later release goes to 25 percent and then 50 percent of the requests in prod. The cluster
stops it when the analysis is bad. Wait 20 minutes before the next release after a stopped one.

## Go back

All workflows run in `bootstrap-infrastructure`. Every one takes `service`, and the default is
`website`: **always pass `-f service=crm`.**

- **Put the holding page back.** One new commit, never a revert of the pull request that serves: the
  procedure "Holding page back" of `docs/crm-launch.md`. It lists the host at the holding page again
  and takes the namespace of the CRM out of the listener `app` in the edge values. The pods keep
  running and visitors see the holding page. **`deploy.prod: false` does not stop a release that is
  serving**, and listing the host again is not enough alone: the younger route would lose the tie.
- **The first release is bad.** There is no older release, so use the holding page, then follow
  "After a failed first release" of `docs/crm-launch.md`: a repaired version, a prepared pull
  request that hands `app` back, and the owner closing the `hold-prod` issue only then.
- **A later release is bad during its canary.** The cluster stops it and the stable version serves
  everything. Wait 20 minutes before the next release.
- **A later release is bad after its canary.** Start **Service rollback**. Without a tag it takes
  the release before the current one. With a tag such as `prod/20261222.1` it takes that one:

  ```bash
  gh workflow run service-rollback.yml -R VilnaCRM-Org/bootstrap-infrastructure --ref main \
    -f service=crm -f tag=prod/20261222.1
  ```

  The platform estimates 11 to 22 minutes. A newer release is promoted again afterwards: open an
  issue with the label `hold-prod` in this repository first if it must not be, and close it, as the
  owner, when prod is healthy. To start a missed promotion by hand, use the command of step 9.

- **Test.** A release pull request cannot be reverted. Revert the code on `main`, or fix it, and
  release again.

After any way back, run the deployed check again. A holding page fails it, as it should. A void run
(exit code `3`) is repeated, not read as a pass.

## What works without the backends

The backends `api`, `user-service` and `notification-service` do not run in the clusters yet. The
runtime config still names `api.vilnacrmtest.com` and `api.vilnacrm.com`, because every address is
required and the policy is derived from them. The hosts have no service behind them.

- **Works:** the shell, every app route and the files, from the cluster and with the right headers;
  `/health`, `/version.json` and `/runtime-config.js`; the canary, its analysis and the rollback;
  the pages that need no session, whose forms render and validate.
- **Does not work:** sign-in, sign-up, password recovery, email confirmation and social sign-in;
  every call to the API or to GraphQL, which fails in the browser so that the pages show errors; the
  notification stream, which the browser tries to open and cannot; everything behind a session, such
  as boards, settings and profile pictures.

So the first serve proves **delivery**, not **use**. Say it in the pull request of the first serve.
The platform records the decision of the owner that the app may be public before the API exists
(`docs/crm-launch.md`, "Decisions of the owner"). To make a session possible later, the backends
must run behind `api.<domain>` with the origins that the runtime config names. Then the same chart
serves it with a new release and no change of the image. The sign-in flow needs its own check at
that time: a browser test against the real backends, which is not part of this runbook.

## Merge order

The order of the platform is in `docs/crm-launch.md`. Seen from this repository:

1. `bootstrap-infrastructure`: the platform pull request of step 1 (tenant `crm`, switched off), and
   the one of the branch `claude/crm-launch-order`, which adds `crm` to `PREDECESSOR_SERVICES`. Only
   from that merge on does `release-pr.yml` refuse a crm image without the files of the last release
   (`docs/service-release.md`).
2. The pull request of issue #417 (`feat/417-k8s`), with the publish switch off: the image, the chart,
   the checks, their workflows and this runbook. They belong together: `check-chart-config.mjs`
   compares the headers of the route with `config/security-headers.json`, and `publish.yml` needs
   `deploy/chart`.
3. Then the steps of [First serve](#first-serve), from step 3 of the platform list.

### What the merge does

With `CRM_PUBLISH_ENABLED` not set, the merge of the second item changes no live system:

- `publish.yml` starts and skips every job. No cluster image, no chart and no signature is published.
- `autorelease.yml` works as before: it cuts a release and pushes the old `production` image. That
  image is new in its content, as after any merge, but no cluster runs it.
- `deployed-site.yml` starts, because the placeholder is a new file. It finds no release, asks no site
  and ends green.
- The platform finds the placeholder and no published package, so `release-pr.yml` proposes nothing.

## Make targets and workflows

All of them run on the host, not in the dev container:

- `make test-chart` lints, tests and renders the chart. It needs helm with helm-unittest, and python3
  with PyYAML. `chart-testing.yml` runs it.
- `make test-chart-scripts` runs the bats suites of the chart, of the site checks and of this
  runbook. `chart-testing.yml` runs it too.
- `make check-deployed-site` checks a site once: `SITE_ENV=test` or `prod`, and `SITE_COMMIT`. With
  `PREVIOUS_SITE_URL` it also asks for the files of the release before
  ([Serving](../serving.md#check-that-an-image-has-the-files-of-the-release-before)).
- `make check-deployed-content` and the targets `test-deployed-*` run the suites on a deployed site
  ([Serving](../serving.md#the-suites-on-a-deployed-site)). Prod accepts only the targets that end in
  `-prod-safe`.
- `make check-released-site` waits until test serves the commit of `deploy/chart/release.yaml`, then
  checks the site. `deployed-site.yml` runs it.

The workflows:

- `chart-testing.yml` has no path filter, because its check `crm chart` is meant to be required. It
  verifies the signature of the library chart and takes the admission rules from one commit of
  `bootstrap-infrastructure`. Move that commit together with `deploy/chart/vilna-service.digest`.
- `service-ci.yml` calls the org workflow that lets only the release App change
  `deploy/chart/release.yaml`. Its event `pull_request_target` has the one exception of the workflow
  scan. Never add a checkout, a run step, a secret or another job to it
  ([why](../governance/branch-protection.md)).
- `uptime-check.yml` checks prod on a schedule and keeps one issue ([runbook](./uptime-alert.md)).
- `deployed-site.yml` runs after each push to `main` that changes `deploy/chart/release.yaml`. It
  repeats the check for 50 minutes, because the old version and then the canary answer first. Red
  means that the test site did not serve the release whole in that time. It stops nothing: look at the
  rollout, and do not promote. It is red too when a release is merged before the platform serves the
  crm in test (step 7). Start it again by hand then.

## Known limits of the library

- The library chart has no `setCanaryScale` step (`docs/vilna-service-chart.md` of the platform:
  `setCanaryScale` and `setHeaderRoute` are not in the schema). The canary has no step that sets how
  many pods the new version gets. What the library then does with the pods is not tested here: the
  first canary in test shows it.
- It renders one HTTPRoute with all the rules of the chart, so there is no second route that carries
  only `/static/` with different cache headers. The cache of `/static/` is set by the image, and
  its 404 by the Cloudflare rule.
- It always adds an emptyDir at `/tmp`, though the image needs no writable path.
- A script that only the loader names at run time is out of the sight of the deployed check.

## Open questions

- **Before test:** the addresses of the runtime config. The values use `api.<domain>` for the API,
  GraphQL and the notification stream, as the plan says. The photo origin has no source in the plan,
  and user-service answers a photo on the API origin, so `avatarOrigin` stays unset. Set it only
  when photos come from another origin. The owner confirms the hosts or names the real ones.
- **Request rate:** `minRequestRate: 0.5` is calculated, not measured on a cluster, as for the
  website. The first canary in test measures it.
