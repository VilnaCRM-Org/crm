# ADR-006: Sign in with social providers over user-service's REST flow

- Status: Approved
- Deciders: [@kravalg](https://github.com/kravalg)
- Date: 2026-12-03

**Technical Story**: crm wires every flow to the released user-service v2.9.2 contract, and social
sign-in leaves the provisional GraphQL contract it was built on
([#330](https://github.com/VilnaCRM-Org/crm/issues/330), PR
[#416](https://github.com/VilnaCRM-Org/crm/pull/416)).

## Context and Problem Statement

crm's social sign-in was written before user-service shipped one. It ran on a provisional GraphQL
contract (`initiateSocialSignInUser` / `completeSocialSignInUser`) kept in
`src/api/contracts/pending/`, answered by the local Apollo mock, with crm storing the OAuth
`state` in `sessionStorage` and checking it on the way back. user-service never released that
contract. v2.9.2 serves social sign-in over REST only:

- `GET /api/auth/social/{provider}` redirects to the provider and sets the `oauth_flow_binding`
  cookie (HttpOnly, `SameSite=Lax`, `Path=/api/auth/social`) that binds the `state`.
- The provider redirects to `OAUTH_<PROVIDER>_REDIRECT_URI`, one URI per provider.
- `GET /api/auth/social/{provider}/callback?code&state` answers `{"2fa_enabled": false,
"access_token", "refresh_token"}` or `{"2fa_enabled": true, "pending_session_id"}`, a
  problem+json body with an `error_code`, or, for a link that settings started (ADR-005), a
  redirect to `FRONTEND_BASE_URL/auth/social-link`.

The same redirect URI serves sign-in and linking, so whatever page it names has to tell the two
apart. crm needs a transport for each step, a page for the provider's redirect, and a way for that
page to know which flow it is in.

## Decision Drivers

- The released user-service contract: there is no GraphQL social sign-in to call.
- user-service, not crm, owns the `state` check; crm cannot read the HttpOnly flow cookie.
- The access token and the refresh token stay in memory only (decision D3 of the wiring plan).
- Sign-in keeps the existing callback page, its error views, its 2FA hand-off and its
  return-to-destination behaviour (issue #150).
- The settings link popup (ADR-005) must keep working although the provider now returns to crm.
- GraphQL stays the default transport; REST is used only where user-service offers nothing else.

## Considered Options

1. **crm callback page, credentialed REST callback** — the provider redirects to
   `/auth/callback/{provider}` on crm; for sign-in the page fetches the user-service callback
   with `credentials: 'include'`; a link popup, marked before it leaves, navigates to the same
   callback instead.
2. **user-service callback, tokens in the redirect** — the provider redirects to user-service,
   which would redirect back to crm with the tokens in the URL.
3. **Keep the provisional GraphQL contract** — ask user-service to add the two mutations.

## Decision Outcome

Chosen option: **"crm callback page, credentialed REST callback"**, because it is the only one the
released contract supports without putting tokens in a URL, and it keeps the existing page and its
states.

- The sign-in buttons navigate the tab through `/auth/callback/{provider}` (`socialStart`) to
  `RestSocialSignInRepository.startUrl()`; crm no longer sees or stores the `state`.
- On the provider's redirect the page reads and strips `code`, `state` and `error`. A denial
  or a missing parameter ends there. Otherwise `RestSocialSignInRepository.complete()` makes a
  credentialed `GET` (`retry: false`, since the code is single-use) and
  `SocialSignInTransformer` maps the body or the problem `error_code`;
  `social_identity_unlinked` has its own copy.
- `SocialLinkFlowSource` writes `crm.socialLink.flow` into the linking popup's
  `sessionStorage` while the popup is still a same-origin `about:blank` page. The callback page
  reads and clears it; a marked popup is navigated to the user-service callback with the query,
  and user-service links the account and redirects to `/auth/social-link` as ADR-005 describes.
- The pending GraphQL contract, its documents, the Apollo mock resolvers and the client state
  check are deleted; Mockoon answers the REST start and callback for local runs.

Deployment needs `OAUTH_<PROVIDER>_REDIRECT_URI=https://<crm>/auth/callback/<provider>`,
`FRONTEND_BASE_URL` pointing at crm, `CORS_ALLOW_ORIGIN` admitting crm with credentials, and crm
and the API on the same site over HTTPS, because the flow cookie is `SameSite=Lax` and must ride
the credentialed callback request.

## Positive Consequences

- crm calls only released user-service endpoints for social sign-in; the pending-contract folder
  holds no contract.
- The `state` check happens where the binding cookie lives, so a forged or replayed `state` is
  refused by user-service (`invalid_state`) instead of by a check crm could only approximate.
- Sign-in and linking share one provider configuration per provider.

## Negative Consequences

- crm and the API must share a site. A deployment that serves them from unrelated sites loses the
  flow cookie on the callback request, and every social sign-in fails with `invalid_state`.
- The popup marker relies on `sessionStorage` surviving the cross-origin round trip in the same
  browsing context. A browser that refuses storage leaves the popup unmarked, so it runs the
  sign-in branch and signs the popup in instead of linking; the settings tab then reports no
  answer.
- A start error is user-service's own page in the tab, not a crm error view, because the start is
  a top-level navigation.

## Pros and Cons of the Options

### crm callback page, credentialed REST callback

The provider returns to crm, which completes over a credentialed REST request.

#### Good (crm callback page, credentialed REST callback)

- Uses the released contract unchanged; tokens arrive in a response body, never in a URL.
- Keeps the existing callback page, error views and 2FA hand-off.

#### Bad (crm callback page, credentialed REST callback)

- Needs the popup marker to tell linking from sign-in.
- Needs same-site hosting and a CORS allowance with credentials.

### user-service callback, tokens in the redirect

The provider returns to user-service, which redirects to crm with the result.

#### Good (user-service callback, tokens in the redirect)

- No marker: user-service already knows which flow it started.

#### Bad (user-service callback, tokens in the redirect)

- Not offered by v2.9.2 for sign-in.
- Tokens in a URL reach history, logs and the `Referer` header.

### Keep the provisional GraphQL contract

Keep the mutations and wait for user-service to ship them.

#### Good (Keep the provisional GraphQL contract)

- No transport change in crm.

#### Bad (Keep the provisional GraphQL contract)

- user-service released a REST flow instead, so crm would keep running on a mock.

## Links

- [Issue #330: the user settings page and its user-service wiring](https://github.com/VilnaCRM-Org/crm/issues/330)
- [PR #416: wire crm to user-service v2.9.2](https://github.com/VilnaCRM-Org/crm/pull/416)
- [ADR-005: social account linking transport](./005-social-account-linking-transport.md)
- [Local setup: social sign-in](../social-sign-in-local.md)
