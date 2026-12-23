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
`scripts/ci/deployed-site.mjs`.

The image holds no runtime configuration. The chart writes one script, `/runtime-config.js`, from
the `runtimeConfig` values and mounts it over the missing file. The same image digest therefore runs
in test and prod. The route sets the Content-Security-Policy of the environment from the same
values, so the policy never names `localhost`.

## What the checks prove

- `scripts/ci/test-chart.sh` proves that the chart lints, passes its unit tests and the platform
  admission rules, and refuses what it must refuse. It does not prove that a cluster accepts it.
- `scripts/ci/check-deployed-site.mjs` sends `GET` and `HEAD` only. It proves that one version
  answers, with the given commit; that every app route returns the same shell; that every script and
  style the shell names answers with its type, is not HTML and is `immutable`; that a missing file
  is a 404 that nobody keeps; and that the headers, the policy, the robots header and the runtime
  config are right. It does not prove that the API answers or that anyone can sign in.
- The analysis of the canary proves that the new version has no more errors, no slower answers and
  no more restarts than the old one. It does not prove that a feature works.

A script that only another script names at run time is out of the sight of the check, which requests
what the shell names. The image build keeps the hashed files of the previous release for that reason
(`docs/service-release.md` of `bootstrap-infrastructure`, "An image keeps the files of the last
release").

### While a canary runs

The gateway splits the requests of the public host between the two versions by request, not by
visitor. A run of the check can then see the shell of one version and a script of the other. The
check does not report that as a broken site.

1. It asks `/version.json` ten times at the start and three times at the end. More than one commit,
   or another commit at the end, ends the run with exit code `3` and the line `VOID`. That is
   neither a pass nor a failure.
2. Repeat a void run when the rollout has ended: the status page shows the Rollout as Healthy and
   `/version.json` names one commit.
3. To check the canary itself, take the canary Service, which only the new version answers, and pass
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

**Prod does not render until this is solved.** `values-prod.yaml` has `missingChunksNotCached:
false`, and the chart refuses the host `app.vilnacrm.com` while it is false. The owner owns the fix:
one Cloudflare Cache Response Rule per zone (`bootstrap-infrastructure` S36.12). The rule of the
website covers `/_next/static/`, not `/static/`, and does not apply to `app.*`.

- Phase `http_response_cache_settings`.
- Expression:

```text
http.host in {"app.vilnacrm.com"}
and starts_with(http.request.uri.path, "/static/")
and http.response.code ge 400
```

- Action `set_cache_control` with `no-store` set, and `public`, `immutable` and `max-age` removed.
- The test zone gets the same rule for `app.vilnacrmtest.com`.

Proof, on the test zone first: ask twice for a file that does not exist.

```bash
curl -sI https://app.vilnacrmtest.com/static/js/nope.js
curl -sI https://app.vilnacrmtest.com/static/js/nope.js
```

Both answers are 404 with `cache-control: no-store`, and neither has `cf-cache-status: HIT`. The
deployed check does the same with random names. Only then does a pull request set
`missingChunksNotCached: true` in `values-prod.yaml`. The owner merges it by hand.

## Pages after a rollback

The route removes `Last-Modified` from every response. Without it a browser could ask an older
release whether its page is still current, the server would say yes, and a rolled-back page would
stay alive. The deployed check fails a page that carries the header. The cost is small: a page is
sent whole on every revalidation, and files under `/static/` have a hash in their name and stay
cached for a year.

## First serve in test

Test serves `app.vilnacrmtest.com`. The holding page answers that host until the platform gives it
up. Do the steps in this order.

1. **Claude, owner merges.** Platform pull request in `bootstrap-infrastructure`: the tenant `crm`
   (namespaces `crm-test` and `crm`, `deploy.test: true`, `deploy.prod: false`, synthetic load in
   both), the `app` listener of the edge admits `crm-test` and `crm`, the observability entry.
   - Seen: the status page lists `crm-test` and no error. `app.vilnacrmtest.com` still shows the
     holding page.
   - Way back: revert the merge.

2. **Claude, owner merges.** The image pull request and this pull request, in this order (see [merge
   order](#merge-order)).
   - Seen: `test-chart` and the bats tests are green on `main`.
   - Way back: revert.

3. **Claude, owner merges.** The workflows pull request: `chart-testing`, `publish` and the deployed
   check.
   - Seen: the run of `publish` on `main` is green and tags the image and the chart with
     `source-<commit>`.
   - Way back: revert.

4. **Owner.** Start **Release PR** in `bootstrap-infrastructure` if no pull request came in 15
   minutes. Merge `chore(#438): release ...` in this repository.
   - Seen: the pull request changes only `deploy/chart/release.yaml` and names the commit of step 3.
   - Way back: close the pull request, which rejects that build.

5. **Argo CD.** Syncs `crm-test`. **The first release has no canary**, because nothing is older to
   compare with.
   - Seen: the Rollout is Healthy and `/health` answers 200 through the Service.
   - Way back: revert the release pull request.

6. **Claude.** With kube credentials: check the Service before the hand-over, with the command under
   [While a canary runs](#while-a-canary-runs) on `service/crm`. Without them, step 8 is the first
   check.
   - Seen: `PASS`.

7. **Owner.** Cloudflare, zone `vilnacrmtest.com`: the rule of [Missing scripts](#missing-scripts)
   for `app.vilnacrmtest.com`. Then purge `app.vilnacrmtest.com`.
   - Seen: the two `curl` requests of that section give 404, `no-store` and no `HIT`.
   - Way back: delete the rule.

8. **Claude, owner merges.** Platform pull request: take `app.vilnacrmtest.com` out of the hosts of
   the holding page. This is the hand-over: the route of `crm` already lists the host and wins when
   the holding page lets go. Then run `node scripts/ci/check-deployed-site.mjs
   https://app.vilnacrmtest.com --env test --commit <full commit>`.
   - Seen: the check ends with `PASS`.
   - Way back: a pull request that lists the host at the holding page again. The pods keep running.

9. **Claude.** Open `/`, `/sign-in` and `/boards` in a browser. The console shows no blocked script
   or style. It shows failed requests to `api.vilnacrmtest.com` while the backends are missing,
   which is expected.
   - Seen: the pages render. See [what works](#what-works-without-the-backends).

10. **Owner.** Merge a second release, any later commit, the same way.
   - Seen: the canary goes to 50 percent, the analysis passes and `/version.json` names the new
     commit. Run the check again when the rollout has ended.
   - Way back: abort the rollout; the stable version serves again.

A release that goes to prod must be a second release, because the analysis of the first one had
nothing to compare with. `promote.yml` also needs two hours of healthy test (30 minutes for the very
first promotion of a service) and another commit served before it.

## First serve in prod

Prod serves `app.vilnacrm.com`. Prepare the pull requests of steps 3 and 4 before you begin, and do
not stop between steps 5 and 8: nobody watches prod in that time.

1. **Owner.** Cloudflare, zone `vilnacrm.com`: the rule of [Missing scripts](#missing-scripts) for
   `app.vilnacrm.com`. Purge `app.vilnacrm.com`.
   - Seen: the two `curl` requests on `https://app.vilnacrm.com` give 404 and `no-store`.
   - Way back: delete the rule.

2. **Owner.** Answer the [open questions](#open-questions) that are marked "before prod".
   - Seen: the answers are written in the pull request of step 3.

3. **Claude, owner merges, no auto-merge.** `missingChunksNotCached: true` in
   `deploy/chart/values-prod.yaml`. Merge it only after step 1 and the proof in test.
   - Seen: the run of `publish` on `main` is green.
   - Way back: revert.

4. **Claude, owner merges.** One platform pull request: `deploy.prod: true` for `crm`, and
   `app.vilnacrm.com` out of the hosts of the holding page in prod. Never before the release of step
   3 has been healthy in test for two hours.
   - Seen: the checks are green.
   - Way back: list the host at the holding page again. Do not revert the whole pull request:
     `deploy.prod: false` stops the deployment.

5. **Org App.** `promote.yml` moves `deploy/prod` to the release of step 3 when its gates pass.
   **The first deployment has no canary.** Watch it by hand.
   - Seen: tag `prod/<date>.<n>` and Argo CD syncs `crm`.
   - Way back: **Service rollback** (see below). For the first release there is nothing older:
     `deploy.prod: false` and a prod apply.

6. **Claude.** Run `node scripts/ci/check-deployed-site.mjs https://app.vilnacrm.com --env prod
   --commit <full commit> --samples 20`.
   - Seen: `PASS`; 20 answers of `/version.json` name the commit of `release.yaml` on `deploy/prod`.
   - Way back: as step 5.

7. **Claude.** Check that `curl -sI https://app.vilnacrm.com/` has no `x-robots-tag`, and that
   `/runtime-config.js` names `api.vilnacrm.com` and no flag that the app does not declare.
   - Seen: both are true.
   - Way back: as step 5.

8. **Owner.** Open `/` and `/sign-in` in a browser. Start **Contabo Site Probe** and the uptime
   check that the platform names for the service.
   - Seen: the pages render and both runs are green.

Every later release goes to 25 percent and then 50 percent of the requests. The cluster stops it
when the analysis is bad. Wait 20 minutes before the next release after a stopped one.

## Go back

- **The first release is bad.** There is no older release. Use the way back of prod step 5: stop the
  deployment (`deploy.prod: false`) and let the hosts answer 404, or list the host at the holding
  page again. The second is quicker and has the same effect for visitors.
- **A later release is bad during its canary.** The cluster stops it and the stable version serves
  everything. Wait 20 minutes before the next release.
- **A later release is bad after its canary.** Start the workflow **Service rollback** in
  `bootstrap-infrastructure` on `main`. Without a tag it takes the release before the current one;
  with a tag such as `prod/20261222.1` it takes that one. The platform estimates 11 to 22 minutes. A
  newer release is promoted again afterwards: open an issue with the label `hold-prod` in this
  repository first if it must not be.
- **Test has no rollback.** Revert on `main` and release again.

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

So the first serve proves **delivery**, not **use**. Say it in the pull request of the first serve
and let the owner accept it. To make a session possible later, the backends must run behind
`api.<domain>` with the origins that the runtime config names. Then the same chart serves it with a
new release and no change of the image. The sign-in flow needs its own check at that time: a browser
test against the real backends, which is not part of this runbook.

## Merge order

1. `bootstrap-infrastructure`: the tenant `crm`, the edge listener and the observability entry
   (first serve in test, step 1). No change to the hand-over of the hosts yet.
2. The image pull request (`feat/417-k8s-image`).
3. This pull request (`feat/417-k8s-chart`): the chart, the checks and this runbook.
4. The workflows pull request: `chart-testing.yml`, `publish.yml` with the chart, the post-deploy
   check and the targets below. It needs the chart and the checks.
5. Then the steps of [First serve in test](#first-serve-in-test).

## Make targets and workflow calls that these changes need

They are not part of this pull request, which must not touch the `Makefile` or `.github/workflows/`.

- Target `test-chart` (host only): `bash scripts/ci/test-chart.sh`, with `CHART_ADMISSION_CHECKER`
  and, locally only, `VILNA_SERVICE_CHART_DIR`.
- Target `check-deployed-site` (host): `node scripts/ci/check-deployed-site.mjs "$(SITE_URL)" --env
  "$(ENV)"`, with `--commit "$(COMMIT)"` when `COMMIT` is set.
- Target `test-bats` (exists) picks up `check_deployed_site.bats`, `check_chart_config.bats`,
  `helm_chart.bats` and `runbook_references.bats` in `tests/bats/`.
- Workflow `chart-testing.yml`: the pinned helm and helm-unittest, a cosign check of the library
  against `deploy/chart/vilna-service.digest`, the admission rules of `bootstrap-infrastructure`,
  then `test-chart`. As in `website`.
- Workflow `publish.yml`: packages `deploy/chart` with the image digest through the org publish
  workflow.
- A workflow after a test release: runs `check-deployed-site` against `app.vilnacrmtest.com` with
  the commit of `release.yaml` and retries a void run.
- `tests/bats/make-target-coverage.tsv`: a row for each new target.

## Open questions

- **Before test:** the addresses of the runtime config. The values use `api.<domain>` for the API,
  GraphQL, the notification stream and the avatars, as the plan says. The owner confirms them or
  names the real hosts.
- **Before test:** whether `bootstrap-infrastructure` already has the tenant `crm`, the admitted
  listener and the observability entry. This runbook assumes it does not.
- **Before prod:** whether prod opens to visitors who cannot sign in. The website opened without its
  sign-up form for the same reason. The owner decides, and the answer goes into the pull request of
  prod step 3.
- **Before prod:** whether `app.vilnacrm.com` has a DNS record. The holding page of the platform
  lists the host, so it should, but this runbook has not seen it.
- **Canary and hashed files:** the image keeps the files of the last release only if the image build
  does it. If it does not, a canary can answer a script request with a 404, and the Cloudflare rule
  only keeps that 404 from being stored. The image pull request must say which.
- **Request rate:** `minRequestRate: 0.5` is calculated, not measured on a cluster, as for the
  website. The first canary in test measures it.
