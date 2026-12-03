# Social sign-in: local verification

How to try the Google, GitHub, Facebook and Twitter/X sign-in buttons on your machine. Social
sign-in follows user-service `v2.9.2`, which runs it over REST; the transport decision is
[ADR-006](adr/006-social-sign-in-over-rest.md) and the original design is in
[`specs/social-sign-in/`](../specs/social-sign-in/planning-artifacts/prd-social-sign-in-2026-11-18.md).

## 1. How a sign-in runs

1. A provider button opens `/auth/callback/<provider>`, which sends the tab to user-service's
   `GET /api/auth/social/<provider>` on `apiBaseUrl` (falling back to `REACT_APP_MOCKOON_URL`).
   user-service stores the OAuth `state`, sets a short-lived `HttpOnly` flow-binding cookie and
   redirects to the provider.
2. The provider redirects back to crm's `/auth/callback/<provider>` with the `state` and either a
   `code` or, when you cancel, `error=access_denied`. The page strips them from the address bar.
3. A cancel shows the cancelled view without calling user-service. A code goes to
   `GET /api/auth/social/<provider>/callback?code=…&state=…`, sent with credentials so the
   flow-binding cookie travels with it. user-service checks the state against the cookie, then
   answers with the tokens (`2fa_enabled: false`), with a pending two-factor session
   (`2fa_enabled: true`) or with a problem+json `error_code`.

crm never sees the state before the provider does: the cookie binds the flow to the browser that
started it, so the old per-tab `sessionStorage` state check is gone. The redirect URI registered
with each provider is always a **frontend** URL:

- dev server: `http://localhost:3000/auth/callback/<provider>`
- prod-parity stack: `http://localhost:3001/auth/callback/<provider>`
- local real stack: `http://vilnacrm.localhost/auth/callback/<provider>`

where `<provider>` is `google`, `github`, `facebook` or `twitter`. The flow-binding cookie is
`SameSite=Lax` and scoped to `/api/auth/social`, so crm and the API must be same-site (both on
`localhost`, or both under one registrable domain over HTTPS).

## 2. Mock flow (no accounts needed)

`make start` runs a Mockoon image whose `scripts/mockoon-social-oauth.js` overlay answers the two
REST routes and serves a mock consent page instead of the provider. The start only redirects a
local page (it reads the crm origin from the `Referer`), and the callback reflects only a local
`Origin`.

1. Start the stack:

   ```bash
   make start
   ```

2. Open `http://localhost:3000/sign-in` and activate the Google button.
3. The mock consent page lists one link per outcome. What you should see (English copy shown;
   Ukrainian is the main language):
   - **Allow**: signed in, on `/` or on the protected page you came from.
   - **Allow (2FA account)**: the two-factor challenge at `/sign-in/two-factor`. On the Apollo
     mock any six-digit code finishes the sign-in.
   - **Deny**: "Sign-in with Google was cancelled…", Try again and Back to sign in.
   - **Expired state** (`invalid_state`): "Your sign-in attempt expired…" and Try again.
   - **Unverified email** (`unverified_provider_email`) and **No email shared**
     (`provider_email_unavailable`): their own copy and Try again.
   - **Duplicate email** (`duplicate_email`): "…cannot be linked automatically…".
   - **Unlinked by the account** (`social_identity_unlinked`): the provider was unlinked in
     settings; sign in another way and link it again.
   - **Provider unavailable** (`provider_unavailable`, 503): "Google is not responding…".
4. After an error or a cancel the address bar shows `/auth/callback/google` with no `code` or
   `state`; after Allow it shows the page you were sent to.

The mock's access token is opaque (`mock-access-…`), which the Apollo mock accepts like any other.

## 3. Against a real user-service

A real provider screen needs user-service itself, because it holds the client secrets and does the
code exchange. Run it with `make start-local-stack` (see
[Local stack with the real user-service](../CONTRIBUTING.md#local-stack-with-the-real-user-service)
in `CONTRIBUTING.md`) and set, in user-service's untracked `.env.dev.local` (Symfony's `.env.dev`
overrides `.env.local`):

```text
OAUTH_GOOGLE_CLIENT_ID=<client id>
OAUTH_GOOGLE_CLIENT_SECRET=<client secret>
OAUTH_GOOGLE_REDIRECT_URI=http://vilnacrm.localhost/auth/callback/google
FRONTEND_BASE_URL=http://vilnacrm.localhost
OAUTH_SOCIAL_LINK_REDIRECT_PATH=/auth/social-link
CORS_ALLOW_ORIGIN=^https?://vilnacrm\.localhost$
```

and the same three `OAUTH_<PROVIDER>_*` lines for every other provider you registered. In a
deployment the same settings apply with the deployed crm origin, served over HTTPS on the same
site as the API.

## 4. Register a Google OAuth client

Needed to sign in through the real Google screen (§3).

1. Open <https://console.cloud.google.com/> and create a project, for example `vilnacrm-local`.
2. Open **APIs & Services → OAuth consent screen** (shown as **Google Auth Platform** in newer
   consoles):
   - **Branding:** app name `VilnaCRM (local)` and your support email.
   - **Audience:** user type **External**, status **Testing**, and your own Google account under
     **Test users**. Only test users can sign in while the app is in Testing.
   - **Data access:** the scopes `openid`, `.../auth/userinfo.email` and
     `.../auth/userinfo.profile`. They are non-sensitive, so no verification is needed.
3. Open **Clients → Create client** (older consoles: **Credentials → Create credentials → OAuth
   client ID**):
   - Application type **Web application**, name `crm-localhost`.
   - **Authorized JavaScript origins:** `http://localhost:3000` and `http://localhost:3001`.
   - **Authorized redirect URIs:** `http://localhost:3000/auth/callback/google` and
     `http://localhost:3001/auth/callback/google`.
4. Copy the **Client ID** (`….apps.googleusercontent.com`) and the **Client secret** into
   user-service's untracked `.env.dev.local` (§3), never into this repository.

A change to the redirect URIs can take a few minutes to apply.

## 5. Register a GitHub OAuth App

GitHub allows one callback URL per OAuth App and the port must match, so create one app per port
you use.

1. Open **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**
   (<https://github.com/settings/developers>).
2. Fill in:
   - Application name: `VilnaCRM local :3000`
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/auth/callback/github`
   - Leave **Enable Device Flow** off.
3. **Register application**, generate a client secret, and copy both into user-service's
   untracked `.env.dev.local` (§3).
4. Repeat with the `:3001` values if you also use the prod-parity stack.

An organization-owned app is created the same way under the organization's
**Settings → Developer settings → OAuth Apps**.

### Facebook and Twitter/X (optional)

- **Facebook:** <https://developers.facebook.com/apps> → Create app → use case "Authenticate and
  request data from users with Facebook Login" → Facebook Login → Settings → **Valid OAuth
  Redirect URIs**: the two Facebook callback URLs. Keep the app in Development mode and add
  yourself as a tester.
- **Twitter/X:** <https://developer.x.com/en/portal/dashboard> → your Project → App → **User
  authentication settings** → OAuth 2.0, type **Web App**, the two Twitter callback URLs, and
  website `http://localhost:3000`.

## 6. Troubleshooting

- **Google "Error 400: redirect_uri_mismatch".** The URI in the client differs from §1 (port,
  path or a trailing slash), or from user-service's `OAUTH_<PROVIDER>_REDIRECT_URI`. Fix it and
  wait a few minutes.
- **Google "Access blocked: … has not completed the Google verification process".** Your account
  is not a test user: add it under Audience → Test users.
- **GitHub "The redirect_uri is not associated with this application".** The app's callback URL
  has a different port or path; use one app per port.
- **"Your sign-in attempt expired".** user-service answered `invalid_state`: the state was already
  used, the flow-binding cookie did not reach the callback (crm and the API are not same-site, or
  the browser blocks third-party cookies across them), or the attempt is too old. Start again from
  the button.
- **"Google is not responding right now".** The callback request failed before an answer: check
  that `CORS_ALLOW_ORIGIN` admits the crm origin and allows credentials.
- **"Google did not return the sign-in details".** The callback was opened without its `code` or
  `state` (Back to a failed start, or a reload, opens it this way).

## 7. Safety

- Client IDs and secrets live only in user-service's untracked `.env.dev.local`. They never enter
  this repository, its issues or its pull requests; `make scan-secrets` would flag them.
- Keep the Google app in **Testing** and the Facebook app in **Development**, and delete the
  clients when you no longer need them.

## Linking an account in settings

Linking follows user-service `v2.9.2`. The `/settings` "Соціальні мережі" card lists linked
providers with the `socialIdentities` query and unlinks with `unlinkSocialIdentityUser`, both on
the local Apollo mock, which keeps the linked set in memory until it restarts and starts empty.
Starting a link is REST, `POST /api/social-identities/{provider}/link` on `apiBaseUrl`, which falls
back to `REACT_APP_MOCKOON_URL`. The spec's own example answer points at `oauth.mock.example`,
which does not resolve, so `scripts/mockoon-social-oauth.js` answers the start instead, and its
credentialed preflight, for a local `Origin` and a bearer token: the authorization URL is a mock
link consent page on Mockoon, `/__mock-oauth/<provider>/link`. Before the popup leaves for that
page, settings marks it as a link flow in the popup's own `sessionStorage`. Each link on the page
returns to crm's `/auth/callback/<provider>` the way a provider would; the marked popup forwards
the `code`, `state` or `error` to `GET /api/auth/social/<provider>/callback`, which the overlay
answers like user-service, with a redirect to crm's `/auth/social-link` relay route carrying
`?social_link=<result>&provider=<provider>`:

| Link                           | `social_link`                     | Settings notice            |
| ------------------------------ | --------------------------------- | -------------------------- |
| Allow                          | `linked`                          | `settings.social.linked`   |
| Deny                           | `cancelled`                       | `failures.cancelled`       |
| Link session ended             | `link_session_ended`              | `failures.expired`         |
| Provider already linked        | `provider_already_linked`         | `failures.provider_linked` |
| Account linked to another user | `provider_account_already_linked` | `failures.already_linked`  |
| Provider unavailable           | `provider_unavailable`            | `failures.unavailable`     |

The Apollo mock's list is not told about a mock link, so the tile shows linked until the page
reloads. The browser lanes stub the start and the GraphQL operations instead
(`tests/e2e/modules/user/features/settings/utils/social-links-page.ts`).

Against a real user-service, the provider returns to crm's callback, the marked popup forwards it
to user-service, which links the account and redirects the popup to
`FRONTEND_BASE_URL + OAUTH_SOCIAL_LINK_REDIRECT_PATH`. Set
`FRONTEND_BASE_URL` to the crm origin, `OAUTH_SOCIAL_LINK_REDIRECT_PATH=/auth/social-link`, and
`CORS_ALLOW_ORIGIN` to admit the crm origin; the start sets a `Secure`, `SameSite=Lax` cookie, so
crm and the API must be same-site and the API served over HTTPS (or on `localhost`). A link start
and an unlink also need a sign-in under five minutes old.

The mock consent page above belongs to the `make start` dev stack only: that Mockoon image loads
the `scripts/mockoon-social-oauth.js` overlay. `make start-local-stack` gives the SPA
`REACT_APP_MOCKOON_URL=http://vilnacrm.localhost`, and its gateway sends `/api/` paths to a
Mockoon that runs `docker/local-stack/sign-in.template.json` with `proxyMode` on. It answers only
`SignInUser` and proxies everything else to user-service on `host.docker.internal:8081`, the link
start (`POST /api/social-identities/{provider}/link`) included, so a link started on that stack
reaches user-service and its provider. user-service reads these settings from its
`.env.dev.local`, because Symfony's `.env.dev` overrides `.env.local`:
`FRONTEND_BASE_URL=http://vilnacrm.localhost`,
`OAUTH_SOCIAL_LINK_REDIRECT_PATH=/auth/social-link` and a `CORS_ALLOW_ORIGIN` that admits
`http://vilnacrm.localhost`. For a test with no real provider, wire user-service's
`DeterministicOAuthProvider` in an untracked `config/services_dev.yaml`. Planning is in
[`specs/social-account-linking/`](../specs/social-account-linking/planning-artifacts/prd-social-account-linking-2026-11-23.md).
