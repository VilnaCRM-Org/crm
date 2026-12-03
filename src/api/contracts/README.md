# API contracts & the REST-vs-GraphQL boundary

This document is the single, enforced rule for how the frontend talks to the backend
(issue #111). It defines which transport a feature uses, how the request/response types are
generated, and how both boundaries are runtime-validated. Every agent applies the same rule
so 50+ pages do not each guess a different transport or hand-write drifting types.

## Single source of truth per transport

Backend shapes are **generated**, never hand-written:

- **GraphQL** — the upstream user-service SDL (`GRAPHQL_SCHEMA_VERSION` in `.env.example`) plus the
  operation documents colocated with their repositories (`src/modules/**/*.graphql`) generate
  `src/api/generated/graphql.ts` (operation + result types and `TypedDocumentNode`s) via
  `codegen.ts` (`@graphql-codegen/*`).
- **REST** — the upstream user-service OpenAPI spec (`OPENAPI_SPEC_VERSION` in `.env.example`)
  generates `src/api/generated/openapi.ts` (path/operation/response types) via
  `openapi-typescript`.

Both run through `make codegen` (script: `scripts/codegen.sh`). The two upstream versions are
reconciled to a single pinned version and asserted equal by
`scripts/check-contract-versions.sh`.

## The transport decision rule

Choose the transport by the nature of the endpoint, not by convenience:

- **Use GraphQL (Apollo `ApolloClient`)** for reads and mutations of the user/account domain
  graph — the entities the GraphQL schema models (`User` and its relations) and their
  create/update/delete mutations. New user-graph features add a colocated `*.graphql` operation
  next to their repository and consume the generated `TypedDocumentNode`.
- **Use REST (`HttpsClient`)** for endpoints that are **not** part of the GraphQL schema:
  health checks, binary/file transfer, and any infrastructure or third-party endpoint the
  OpenAPI spec models but the graph does not.
- **Sign-in is GraphQL.** The token exchange is the `signInUser` mutation (and the 2FA
  mutations after it), reached through `GraphQLSignInRepository`; no REST login exists.
- **When both transports expose the same resource** (today `/api/users`), use GraphQL.
- **Social account linking starts over REST.** user-service has no GraphQL link start, so the
  link start is `POST /api/social-identities/{provider}/link`; the linked list and the unlink stay
  on GraphQL (see "Pending contracts").

The transport is an implementation detail of the **repository** layer. Components and hooks
never see transport types — they consume repository return types (see the layered architecture
in `.claude/skills/architecture/SKILL.md`).

## Runtime validation at both boundaries

Data is **parsed, never cast**, before it leaves the repository layer:

- **REST** — every `HttpsClient` call carries `RequestConfig.schema`, and
  `HttpResponseProcessor.process(response, schema)` validates the JSON body with that zod schema.
  There is no unchecked `as T`. A schema violation becomes a typed `HttpError`
  (`INVALID_RESPONSE_SHAPE`), not a crash or a corrupted record.
- **GraphQL** — `RegistrationAPI` validates the Apollo result with `CreateUserResultSchema`
  before returning; an invalid payload becomes a typed `ApiError` (`VALIDATION`).

Hand-authored zod schemas live beside their repository (`@auth/utils/response-schemas.ts`) and
mirror the generated types; a parity test asserts the schema accepts the generated shape so the
two cannot drift silently.

## Generated artifacts are build output

Files under `src/api/generated/**` are **generated** and must never be hand-edited. To change
them, change the source spec/operation and rerun `make codegen`. They are excluded from the
source gates (ESLint, dependency-cruiser, jscpd, rust-code-analysis metrics, Prettier, Jest
coverage) the same way generated i18n JSON is — via the gate configs, never with inline
lint-suppression directives.

CI enforces sync: the `static testing` workflow runs `make codegen-check`, which reconciles the
pinned versions, regenerates, and fails on any diff under `src/api/generated/**`.

## Reconciling / bumping the contract version

1. Update `GRAPHQL_SCHEMA_VERSION` and `OPENAPI_SPEC_VERSION` in `.env.example` (keep them
   equal) and the OpenAPI pin in `Mockoon.Dockerfile`. The template is the tracked home of the
   pins (issue #142): codegen and the contract gates read them there, and `make check-env-sync`
   fails until your local `.env` carries the same values.
2. Run `make codegen` and commit the regenerated `src/api/generated/**`.
3. `make codegen-check` must pass. A deliberate, temporary skew must be documented here and
   opted in with `ALLOW_CONTRACT_VERSION_SKEW=1`.
4. `make contract-diff` must pass — the semantic gates below classify what the bump actually
   changed, for the OpenAPI spec and the GraphQL schema alike.

## Pending contracts

A pending contract is a declaration the pinned version does not carry yet. It is either copied
verbatim from user-service (an upstream declaration awaiting a release) or, when user-service has no
declaration at all, a provisional contract written here in its style for user-service to adopt; each
entry below says which. Either kind is read by codegen (`codegen.ts` lists
`src/api/contracts/pending` beside the pinned SDL) and by the local Apollo mock (`Apollo.Dockerfile`
copies the folder, and `loadTypeDefs` in `docker/apollo-server/lib/schema-loader.ts` passes every
`*.graphql` file in it, in name order, as `typeDefs` after the pinned SDL), and deleted by the pin
bump that brings the declarations in. `tests/apollo-server/pending-schema.test.ts` runs a reset
mutation through a server built from two pending files and pins that the folder `server.mts`
resolves from `out/` is the one `Apollo.Dockerfile` copies. graphql-codegen and Apollo Server merge
a duplicate declaration silently, so each pending file opens with `# pending-against: <version>` and
`scripts/ci/check-pending-contracts.sh`, the first step of `scripts/codegen.sh` (so of both `make
codegen` and `make codegen-check`), fails when that header is missing or no longer names
`GRAPHQL_SCHEMA_VERSION`. The pin bump that brings the declarations in deletes the file.

`src/api/contracts/pending/social-sign-in.graphql` (`specs/social-sign-in/`):

- **Pending against:** `v2.9.0`.
- **Upstream source:** none yet; this is a provisional local contract. user-service `v2.9.0` still
  exposes social sign-in only as REST (`GET /api/auth/social/{provider}` and its callback);
  `initiateSocialSignInUser` and `completeSocialSignInUser` are declared here in its API Platform
  style, for user-service to add. Failures carry the REST `error_code` values in
  `extensions.error_code`. A completion must carry `twoFactorEnabled` `true` or `false`; a missing
  or `null` flag does not say whether a challenge is due, so it is rejected, never read as
  `false`.
- **Mock answers:** `docker/apollo-server/lib/social-sign-in-resolvers.ts` issues a state per
  initiate, consumes it once on complete and checks the provider. `OAUTH_MODE=mock` sends every
  provider to the Mockoon mock consent page; `OAUTH_MODE=provider` sends a provider to its real
  screen only when its `OAUTH_<PROVIDER>_CLIENT_ID` is set, and keeps the rest on the mock page
  (see `docs/social-sign-in-local.md`).
- **Removed by:** the contract pin bump to the first user-service release that declares both
  mutations.

The mock is stateless by default: `requestPasswordResetUser` and `confirmPasswordResetUser`
answer every valid input with the same payload, so domain refusals, `429`, `503` and aborts are
exercised in the browser lanes (`page.route`) and the integration suite (msw) instead. The dev
compose alone sets `MAILPIT_API_URL`, which turns on the mail flow: a request for a known address
mails a single-use, one-hour token through Mailpit, and a confirm rejects a token it never mailed
(a token whose e-mail Mailpit refused or never received is revoked on the spot), or one already
used or expired, as a `token` violation (`password-reset-mail.ts`; see
`CONTRIBUTING.md`, "Password reset e-mails in development"). The test compose and the unit
suites never set it, so they keep the stateless answers. Deleting one extension
means removing its file; the two resolvers stay. Deleting the last one removes the folder, so it
also removes the `codegen.ts` entry, the `Apollo.Dockerfile` copy and the pending folder read in
`schema-loader.ts`: the mock refuses to start without the folder it was told to read.

## Released in v2.9.0

`v2.9.0` declares password reset, the two-factor operations and the linked-identity operations
with the inputs and payloads crm selects, so the bump to it deleted `password-reset.graphql`,
`two-factor-authentication.graphql` and `social-account-linking.graphql`. The mock resolvers stay,
because the pinned schema now declares the same operations and `scalar Iterable` (`codegen.ts`
maps it to `unknown`, never `any`). The Apollo mock suites build their servers from upstream
excerpts of the release in `tests/apollo-server/fixtures/user-service-v2.9.0/`, so they no longer
read a pending file for those operations.

Two-factor mock rows (`docker/apollo-server/lib/two-factor-resolvers.ts`; the only state is the
account's `twoFactorEnabled` flag that `meUser` reports, see the current-user rows below):

- `signInUser` with a valid e-mail answers `accessToken` and `twoFactorEnabled: false`; with the
  local part `2fa` it answers `pendingSessionId` and `twoFactorEnabled: true`, and no token.
- `completeTwoFactorUser` with any well-formed code answers `accessToken` and
  `twoFactorEnabled: true`; a wrong-code 401 comes only from msw and `page.route` (FR-4).
- `setupTwoFactorUser` answers a fixed `otpauthUri` and a 32-character `secret`.
- `confirmTwoFactorUser` and `regenerateRecoveryCodesUser` answer the same eight fixed
  `recoveryCodes`.
- `disableTwoFactorUser` answers `success: true`.
- A malformed e-mail or a blank `password` on sign-in, a blank `pendingSessionId` on complete, or
  a malformed `twoFactorCode` on complete, confirm or disable, answers one GraphQL error
  `<property>: <reason>` with `extensions: { code: 'BAD_USER_INPUT', status: 422, violations:
[{ path, message }] }` and no token (FR-4; `violations` is the user-service GraphQL shape). A
  blank value reads `This value should not be blank.`

A recovery code is `XXXX-XXXX` from `A-Z0-9`, in either case. Confirm takes a six-digit code only,
as upstream does. The mock answers only manual clicking through the local stack. Every other
upstream answer (401 and 403 on the protected operations, 409, 423, 429, 5xx, no answer) is
exercised where CI runs it: Playwright `page.route` stubs in the browser lanes and msw handlers in
the integration suite.

Current-user mock rows (`docker/apollo-server/lib/profile-resolvers.ts`, v2.9.2):

- `meUser` answers the seeded user with `avatarUrl: null`; `hasPassword` and `pendingEmail` come
  from the mock's one account (`docker/apollo-server/lib/profile-account.ts`). Like every other
  mock operation it reads no token, so it never answers `null` or a 401; those come from msw and
  `page.route`. crm no longer reads `users(first: 1)`, which the mock still answers for the same
  seeded user.
- `twoFactorEnabled` is the one value the mock remembers for its single account: `signInUser`
  sets it to whether the e-mail's local part is `2fa`, `completeTwoFactorUser` and
  `confirmTwoFactorUser` set it on, `disableTwoFactorUser` sets it off. It starts off, so a
  reload after turning 2FA on in the local stack shows the on card, as the real API does.
- `updateUser` answers the same fields and, as v2.9.2 does, takes no password for a rename or an
  e-mail change. A new e-mail is only requested: the address stays the seeded one and the new one
  is remembered as `pendingEmail` (sending the seeded address clears it). The request needs a
  sign-in within the last 300 s, recorded by `signInUser`, `completeTwoFactorUser` and the social
  sign-in completion, else `REAUTHENTICATION_REQUIRED` (403); a mock restart forgets the sign-in.
  With two-factor on it also needs `twoFactorCode`: none is `FORBIDDEN`
  `Two-factor code required.` (403), and a malformed code or `000000` is
  `TWO_FACTOR_CODE_INVALID` (401). A password change still needs `password`, else
  `INVALID_PASSWORD` (400).
- `setPasswordUser` answers `PASSWORD_ALREADY_SET` (409) first while the account has a password,
  then applies the same step-up checks, then records `hasPassword: true`. A social sign-in
  completion records the account as password-less, which is how the first-password section shows
  in the local stack.

E-mail link mock rows (`docker/apollo-server/lib/email-token-resolvers.ts`, v2.9.2). crm reaches
them from the public `/confirm-email`, `/email-change/confirm` and `/email-change/cancel` pages,
which read `?token=` once, strip it from the address and send `confirmUser`,
`confirmEmailChangeUser` or `cancelEmailChangeUser` with `{ token, clientMutationId }`:

- Each operation answers a fixed, reusable demo token: `confirm-email-demo-token`,
  `email-change-confirm-demo-token` and `email-change-cancel-demo-token`. Any other token is
  `CONFIRMATION_TOKEN_NOT_FOUND` or `EMAIL_CHANGE_TOKEN_NOT_FOUND` (404); a blank token is a
  `token` violation (422).
- `email-change-expired-demo-token` is `EMAIL_CHANGE_TOKEN_EXPIRED` (400) and
  `email-change-taken-demo-token` is `EMAIL_ALREADY_REGISTERED` (409); both clear the pending
  address first, as upstream discards the pending change. `rate-limited-demo-token` answers HTTP
  `429` on all three operations.
- An `updateUser` e-mail change also issues a one-shot confirmation and cancellation token pair,
  printed in the Apollo log as the two page URLs. Redeeming either voids both.
- A confirmed change clears the pending address and revokes every refresh token the mock has
  issued (`resetSessionTokens`), as upstream revokes every session; crm then ends only its local
  session and sends no `/api/signout`.

Social account linking (`specs/social-account-linking/`) spans both transports in `v2.9.0`:

- **List (GraphQL):** `socialIdentities(first: …)`, a cursor connection whose
  `edges.node.provider` is the lowercase provider name (`google`, `github`, `facebook`, `twitter`).
- **Unlink (GraphQL):** `unlinkSocialIdentityUser(input: { provider, clientMutationId })`,
  selecting `user { success }`. Refusals carry an upper-case `extensions.code`:
  `REAUTHENTICATION_REQUIRED`, `SOCIAL_IDENTITY_NOT_FOUND`, `LAST_SIGN_IN_METHOD`,
  `TWO_FACTOR_CODE_INVALID` and `FORBIDDEN`. `FORBIDDEN` is user-service's code for any 403
  without a code of its own, so only `FORBIDDEN` with the message `Two-factor code required.`
  means a missing second factor; any other `FORBIDDEN`, such as `Access Denied.`, is generic.
- **Link start (REST):** `POST /api/social-identities/{provider}/link` with the session's bearer
  token and `credentials: 'include'`, because the answer sets the `oauth_flow_binding` cookie. It
  answers `200 {"authorization_url": "…"}`. user-service has no GraphQL link start.
- **Link finish (user-service):** the provider returns to user-service, which links the account
  and redirects the popup to `FRONTEND_BASE_URL + OAUTH_SOCIAL_LINK_REDIRECT_PATH` with
  `?social_link=<result>&provider=<provider>`. Every deployment sets
  `OAUTH_SOCIAL_LINK_REDIRECT_PATH=/auth/social-link`, crm's public `socialLinkReturn` route,
  which hands the result to the settings tab and closes the popup.
- **Mock answers:** `docker/apollo-server/lib/social-link-resolvers.ts` lists and unlinks in
  memory. A provider that is not linked, or that the mock does not know, is refused with
  `SOCIAL_IDENTITY_NOT_FOUND`. The mock's user always has a password and the mock checks no sign-in
  age or second factor, so `LAST_SIGN_IN_METHOD`, `REAUTHENTICATION_REQUIRED`, `FORBIDDEN` and
  `TWO_FACTOR_CODE_INVALID` come only from msw and `page.route`.
  `scripts/mockoon-social-oauth.js` answers the REST start in Mockoon, in place of the spec's
  unreachable `oauth.mock.example` example, with a mock link consent page whose links send the
  popup to `/auth/social-link` with each `social_link` result (see `docs/social-sign-in-local.md`).

### Mock drift (two-factor)

Every place where the local Apollo mock, the msw handlers or the Playwright stubs differ from real
user-service for the two-factor operations, copied from §9 of the
[two-factor PRD](../../../specs/two-factor-authentication/planning-artifacts/prd-two-factor-authentication-2026-10-06.md#9-mock-drift),
which FR-41 points here; "§N", "FR-N" and "Follow-up N" refer to that PRD and its epics. The pin
bump to the first release that declares the operations (Follow-up 5.1) re-checks each item against
a real environment before production enablement.

- **MD-1 — Schema source.** The operations come from the `v2.9.0` release; the pending file copied
  from `main` at `a95c1e85` was deleted by that bump, and `make contract-diff` found no breaking
  change for them.
- **MD-2 — Error codes.** Closed by `v2.9.2`: every real error carries `extensions.code` and
  `extensions.status`, and the mock, msw and the Playwright stubs send the same codes. The client
  classifies by `code` first and reads a message only for the two `FORBIDDEN` texts (#416).
- **MD-3 — Error messages.** Only `Access Denied.` and `Two-factor code required.` under
  `FORBIDDEN` are read, matched whole; a wording change to any other message cannot change a
  result. The mock mirrors the real messages, but nothing depends on them (#416).
- **MD-4 — `429` shape.** Real: HTTP `429` problem+json with `Retry-After`. The local mock has no
  `429`; the msw handlers and the Playwright stubs answer HTTP `429` with `Retry-After`. The
  client reads the status and never the body, so the body cannot reach it.
- **MD-5 — HTTP status of GraphQL errors.** Real: the status travels in `extensions.status`; the
  transport status is reportedly 200, unverified; mock: Apollo Server's status. The shared error
  transformer reads a GraphQL error's `code` before its `extensions.status` and reads a transport
  `401` as `unauthenticated` without reading its body, so an operation-specific `401` sent as a
  transport `401` would still read as a session end; user-service sends its 2FA `401`s as coded
  GraphQL errors, and Follow-up 5.1 re-checks that against the released server (FR-34 accepted
  risk).
- **MD-6 — TOTP.** Real: SHA-1, current and previous window, replay-protected; mock: fixed codes.
- **MD-7 — Secret and URI.** Real: random per setup; mock: fixed (keeps QR baselines stable).
- **MD-8 — Recovery codes.** Real: random, hashed, single use; mock: a fixed list, never consumed
  (the mock is stateless).
- **MD-9 — Pending session.** Real: 300 s TTL, five attempts; mock: none, any pending id passes.
- **MD-10 — Rate limits and lockout.** Real: counters per IP, e-mail and user; mock: none (msw and
  the route stubs inject `423` and `429`).
- **MD-11 — Sudo window.** Real: session age under 300 s; mock: the time of its last sign-in
  under 300 s, for `updateUser` e-mail changes and `setPasswordUser`; everywhere else the stubs
  inject the `403`.
- **MD-12 — Other sessions.** Real confirm revokes other sessions; not modelled.
- **MD-13 — Bearer validation.** Real: JWT validated, cookie also accepted; mock: header presence.
- **MD-14 — Enumeration timing.** Real dummy-hash timing not modelled; message uniform in both.
- **MD-15 — Tokens.** Real JWTs with lifetimes (900 s access token); mock opaque
  `mock-access-*` / `mock-refresh-*` strings with no expiry, so the client falls back to the
  900 s TTL. `rememberMe` is sent from the sign-in checkbox; the mock ignores it.
- **MD-26 — Refresh rotation.** Real: each refresh token is single use, with a 60 s grace window
  for one reuse, and a second reuse revokes the session; mock: single use with no grace window,
  held in process memory, so a superseded or unknown token is refused at once with
  `UNAUTHORIZED` / `401` and a mock restart refuses every token issued before it.
- **MD-27 — Server sign-out.** Real: `POST /api/signout` revokes the session and clears the
  cookie; the Apollo mock has no REST surface, Mockoon answers it from the v2.9.2 spec without
  credentialed CORS, and the e2e auto fixture `signOutBackend` and the msw default handler answer
  it with `204`.
- **MD-28 — E-mail link tokens.** Real: random tokens with server-side expiry, sent by e-mail;
  confirm checks expiry before a taken address; cancel never expires. Mock: fixed demo tokens that
  never expire plus a one-shot pair per `updateUser` change, logged instead of mailed; expiry and
  a taken address are fixed tokens, not computed.
- **MD-29 — Session revocation on a confirmed e-mail change.** Real: every session and refresh
  token of the user is revoked; mock: every refresh token it issued, for its single account.
  msw and `page.route` answer a confirm without revoking anything; the client ends its local
  session either way.
- **MD-30 — Avatar storage and processing.** Real: the upload is sniffed from its bytes (JPEG,
  PNG or WebP), size- and dimension-limited, re-encoded to a 512×512 WebP without metadata, stored
  under a fresh 32-hex key, and the previous photo is deleted. Mockoon (`scripts/mockoon-avatar.js`)
  checks only the Bearer header, a local `Origin` and a multipart `Content-Type`, and answers every
  upload with the same fixed key; `GET /api/avatars/{key}` serves one fixed WebP
  (`docker/mockoon/avatar.webp`) for any well-formed key. `413`, `415`, `422 INVALID_AVATAR`,
  `429` and `503` come only from msw and `page.route`.
- **MD-31 — Avatar state across mocks.** The Apollo mock's `currentUser.avatarUrl` defaults to
  `null` and `removeAvatarUser` sets it back to `null`; it never learns of a Mockoon upload, so a
  reload after a local upload shows the monogram again. The page and the chip keep the uploaded
  URL until then through the adopted profile and the per-user override.
- **MD-32 — Photo origin.** Real: `avatarUrl` is absolute on the user-service origin, or 404s with
  the s3 driver when a CDN serves the photos (hence `APP_CONFIG_AVATAR_ORIGIN`); Mockoon answers
  it on the `Host` the upload reached, and the Playwright stubs on the app's own origin.
- **MD-16 — `warning`, `id`, `_id`.** Never selected, so differences cannot reach the client.
- **MD-17, MD-18 — Dropped (2026-10-08).** The mock holds no state, and no REST login remains.
- **MD-19 — Third mock.** The msw handlers in integration tests share every drift class above.
- **MD-20 — CORS.** Closed upstream: user-service#514 allows `Authorization`, `X-Request-Id` and
  `X-Correlation-Id`; the test stack is same-origin, so it never exercises CORS.
- **MD-24, MD-25 — Dropped (2026-10-08).** The mock reads no token, as #330's does; every
  401/403 branch comes from msw and `page.route`.

## Semantic breaking-change gate (issue #177)

`make codegen-check` is **syntactic**: it proves the pins agree and that `src/api/generated/**`
was regenerated. It cannot see what the delta _means_, so a bump that makes a request field
required, narrows an enum, changes a branched-on status code, or removes an error response
regenerates cleanly and merges green while breaking this client against the real backend.

`scripts/ci/contract-diff.sh` (`make contract-diff`, run by the `contract testing` workflow on
every pull request) closes that. It compares `OPENAPI_SPEC_VERSION` against the base branch and:

- fast-exits 0 when the pin is unchanged, so the check is safe to require on every pull request
  — there is deliberately no `paths:` filter, because a path-filtered required check never
  reports on the pull requests it skips;
- otherwise fetches both pinned specs and runs digest-pinned `oasdiff breaking --fail-on ERR`,
  appending the full `oasdiff changelog` to the job summary for review;
- fails loudly on any fetch or base-ref failure, never skipping as a pass.

WARN-level findings do not fail the gate; they appear in the changelog. `ERR` is the bar that
binds, which keeps the false-positive rate low enough that the gate is never routed around.

### Acknowledging an upstream break

An upstream break that this client is verified unaffected by is recorded in
[`breaking-changes-approved.txt`](breaking-changes-approved.txt), which the gate passes to
`oasdiff --err-ignore`. There is no env-var bypass: every acknowledgement is a reviewed diff.
Each entry needs a comment naming the change and why it is safe here, and stale entries are
pruned on the next bump.

### The GraphQL half (issues #178 phase 2, #136 E)

The same `make contract-diff` target, and the same `contract testing` job, also runs
`scripts/ci/graphql-contract-diff.sh` against `GRAPHQL_SCHEMA_VERSION`, the pin this client's
operations are generated from. The GraphQL half runs even when the OpenAPI half fails, and the
target and the job fail when either half fails, so a bump that moves both pins reports every
unapproved break in one run. It follows the OpenAPI half step for step:

- fast-exits 0 when the pin is unchanged, with no fetch and no container;
- otherwise fetches both SDLs from `GRAPHQL_SCHEMA_URL` (each side with its own URL template,
  bounded in time and size) and runs digest-pinned `graphql-inspector diff`
  (`kamilkisiela/graphql-inspector:v3.4.0`), appending its full report to the job summary;
- fails on any **breaking** change that is not approved. **Dangerous** and safe changes appear
  in the report and never fail the gate;
- fails closed on a fetch failure, an empty or oversized SDL, a base-ref failure, or an
  inspector run that ends without a readable verdict. graphql-inspector exits 1 for its own
  crashes as well as for breaking changes, so the script only accepts a run whose
  `Detected N breaking changes` line agrees with the number of breaking lines it listed.

The image is pinned to v3.4.0 on purpose: the published v4.0.0 and `master` images ship
workspace links to `dist/` folders with no `package.json`, so every command dies resolving its
loaders before it reads a schema. Move the pin, tag and digest together, only to an image
whose `graphql-inspector diff` runs.

Approved GraphQL breaks live in
[`graphql-breaking-changes-approved.txt`](graphql-breaking-changes-approved.txt). Its format is
deliberately different from the oasdiff file, and unambiguous:

- one breaking-change message per line, copied exactly as graphql-inspector prints it after the
  cross mark — for example `Field emptyResponse was removed from object type Query`;
- matching is exact and whole-line (`grep -Fx`, trailing whitespace ignored), so a prefix, a
  substring or a paraphrase approves nothing;
- lines starting with `#` and blank lines are dropped before matching, so the file can document
  itself and a comment-only file approves nothing.

As with OpenAPI, each entry needs a comment naming the upstream change and why this client is
unaffected, and entries are pruned on the next bump.

## Upstream drift monitor (issue #178)

Every gate above answers "does the app match the pin?". `scripts/ci/check-contract-drift.sh`
(`make check-contract-drift`, run weekly by the `contract drift` workflow) answers the other
question: "does the pin still match reality?" It resolves the highest upstream version as the
maximum of `releases/latest` and the highest semver tag — `releases/latest` is the most
recently _published_ release, which upstream does not publish in version order — and upserts a
single `contract-drift`-labelled issue when the pins fall behind.

The policy is asymmetric on purpose: a bare version gap never fails the run (red-run spam while
intentionally behind trains everyone to ignore the signal), while an upstream lookup failure
always does — a dead monitor is worse than none.
