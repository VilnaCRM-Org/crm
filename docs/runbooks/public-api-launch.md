# Runbook: opening the public API

For the first hour after `api.vilnacrm.com` gets its public address. The check needs no account, no
secret and no access to a cluster.

```bash
make check-deployed-site SITE_ENV=prod
```

```bash
make check-public-api SITE_ENV=prod
```

The first proves that the site is whole, the second that it reaches the API.

Run both when the address is public, again after 15 minutes and at the end of the hour.
`SITE_ENV=test` asks the test site. Each ends
with `PASS`, or fails with one `FAIL` line per problem. `VOID` from the first means that a release is
running and two versions answer: run it again later.

## What it does

| Step                        | Must be seen                                         |
| --------------------------- | ---------------------------------------------------- |
| `GET /sign-in`              | 200 with the page; `connect-src` names the API       |
| `GET /runtime-config.js`    | `graphqlUrl` is `/api/graphql` on a host of the zone |
| Preflight as the CRM        | 204, `POST`, the headers of the CRM, no credentials  |
| Preflight as another site   | 403 `cors_rejected`, no permission                   |
| One sign-in that is refused | `Invalid credentials.` with status 401, no cookie    |

**What it leaves behind.** It creates no account and sends no mail, but the last step is a real
sign-in. user-service writes one audit entry and counts one failure for the address. The address is
new and random in every run, under `example.invalid`, which can belong to nobody. The sign-in is
sent once and never repeated. It also uses one attempt of the sign-in limits per network and per
address. So run the check by hand and not on a schedule.

The output has statuses and header values, and never the body of an answer. It names the
`x-request-id` of a sign-in that went wrong, to find it in the logs of the gateway.

## What it does not prove

Sign-up, the confirmation mail, a sign-in that works and every call after it. They need an account.
Social sign-in does not work through the gateway yet: its routes ask for a token that a browser does
not send there. A browser sends and removes a photo through the gateway, but reads it from
`avatars.vilnacrm.com`, the public host of the bucket of user-service. Without the bucket token an
upload answers 503, and the CRM says that the photo storage is unavailable.

## When it fails

1. `fetch failed`, `ENOTFOUND` or a timeout: the address is not public yet, or the tunnel is down.
   The CRM then shows its connection error.
2. `Cloudflare probably refused this check itself`: look for the user agent `crm-public-api-check`
   in Security, Events of the zone, as in [uptime-alert](./uptime-alert.md#cloudflare-refuses-the-check).
   Try the sign-in page in a browser with an invented address.
3. The preflight of the CRM answers 503: the gateway has no policies yet. 403: the origin is
   missing from the reviewed route. 404: the gateway does not have the route. The last two belong
   to `api-gateway-service` and `user-service`.
4. The preflight passes and the sign-in answers 502 or 503: user-service, or something it needs, does
   not run. No answer after 10 seconds is a failure too, because the CRM gives up then.
5. `connect-src` or `graphqlUrl` is wrong: `deploy/chart` of this repository.

The site itself stays up without the API. Go [back a release](./k8s-release-and-rollback.md#go-back)
only when step 5 is the cause.
