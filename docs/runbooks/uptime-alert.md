# Runbook: `uptime-alert`

**Signal.** `.github/workflows/uptime-check.yml` runs `scripts/ci/check-prod-site.sh`
against `https://app.vilnacrm.com`. When the check fails four times in a row, the script opens or
updates one issue labelled `uptime-alert`. The next pass closes it.

**What it means.** The site is down, or it answers but is not whole: a route, a script, a header, the
runtime config or the version is wrong. The issue lists what failed. It says nothing about the API.
The schedule asks for two runs an hour, but GitHub leaves many out: the same schedule of `website` ran
about every six hours in December 2026. So an outage can be hours older than its issue. The uptime page
of the platform, `https://uptime.vilnacrm.com`, asks every minute.

While a canary runs, two versions answer and the check has no result. The run is then green and
changes no issue.

## Triage

1. Run the check yourself:

   ```bash
   make check-deployed-site SITE_ENV=prod
   ```

2. Open `https://uptime.vilnacrm.com`. If the website is down too, the cause is in the platform or at
   Cloudflare, not in the crm.
3. Every line fails with a network error or a 5xx: the pods, the gateway or the tunnel. A person of
   the team `infra-admins` looks at `crm-prod` in `https://cluster.vilnacrm.com`.
4. Every line names status 403, and the site works in a browser: Cloudflare refuses the runner of
   GitHub. The check of `website` had this in December 2026. The site is up; tell the owner of the zone.
5. `the check itself broke`: the site may be up. The log of the run shows the error of the script.
6. Only `the document differs from the shell of /` fails: compare two answers of the site. Cloudflare
   puts a script into each page. The check knows its exact text (`scripts/ci/deployed-site/cloudflare.mjs`)
   and fails when Cloudflare changes it.
7. `its renewal has failed`, or a line about plain http, TLS 1.1 or an encoding: a setting or a
   certificate at Cloudflare, not the crm. Tell the owner of the zone. A certificate that ends within
   14 days leaves that long to act.

## Fix

- A bad release: [go back](./k8s-release-and-rollback.md#go-back).
- A new text of the Cloudflare script: read it first. Only when it is theirs, put the new text into
  `scripts/ci/deployed-site/cloudflare.mjs` and `tests/fixtures/deployed-site/cloudflare-script.html`.
  Never loosen the comparison.

## Resolution

The next pass closes the issue. Do not close it by hand.
