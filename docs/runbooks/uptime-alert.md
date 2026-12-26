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
4. `Cloudflare refused this check`: Cloudflare answered the runner of GitHub itself, so the run cannot
   tell whether the site is up. Step 1 and the uptime page can.
   See [below](#cloudflare-refuses-the-check). Only `/version.json` gets this text. When other lines
   name status 403 and the site works in a browser, the cause is the same.
5. `the check itself broke`: the site may be up. The log of the run shows the error of the script.
6. Only `the document differs from the shell of /` fails: compare two answers of the site. Cloudflare
   puts a script into each page. The check knows its exact text (`scripts/ci/deployed-site/cloudflare.mjs`)
   and fails when Cloudflare changes it.
7. `its renewal has failed`, or a line about plain http, TLS 1.1 or an encoding: a setting or a
   certificate at Cloudflare, not the crm. Tell the owner of the zone. A certificate that ends within
   14 days leaves that long to act.

## Cloudflare refuses the check

The first run, on 2026-12-26 (issue #462), got 403 four times for `/version.json`, without the
`cf-cache-status` header that Cloudflare adds to each answer of the site. So Cloudflare answered, not
the site. The same check passes from a workstation, and from GitHub against the test site. The check
of `website` had 403 as well and passes since 2026-12-24, when it got its own name; it uses curl. So
something in the production zone probably refuses some clients. The likely one is the bot protection:
Cloudflare puts its bot script into the pages of production and not into those of test. Nobody has
proven it.

The run stays red and the issue stays open, because the check is blind and a real outage would not show.
Watch `https://uptime.vilnacrm.com` until then. The remedy is a decision of the owner of the zone:

1. In the Cloudflare dashboard of `vilnacrm.com`, open Security, Events. Look for the `cf-ray` value
   of the issue or for the user agent `crm-deployed-site-check`. The event names the service that
   refused.
2. Decide whether that service lets this check through, or whether the uptime page is enough and the
   schedule of `uptime-check.yml` goes away.

Never let the check pose as a browser, and never count a refusal as a pass. A suite that
runs on GitHub against the deployed site can be refused in the same way.

## Fix

- A bad release: [go back](./k8s-release-and-rollback.md#go-back).
- A new text of the Cloudflare script: read it first. Only when it is theirs, put the new text into
  `scripts/ci/deployed-site/cloudflare.mjs` and `tests/fixtures/deployed-site/cloudflare-script.html`.
  Never loosen the comparison.

## Resolution

The next pass closes the issue. Do not close it by hand.
