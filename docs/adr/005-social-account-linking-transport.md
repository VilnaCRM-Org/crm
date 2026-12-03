# ADR-005: Link social accounts over GraphQL, with a REST link start and a public relay route

- Status: Approved
- Deciders: [@kravalg](https://github.com/kravalg)
- Date: 2026-12-01

**Technical Story**: Settings links and unlinks Google, GitHub, Facebook and Twitter sign-in on
the real user-service v2.9.0 contract
([#150](https://github.com/VilnaCRM-Org/crm/issues/150), PR
[#402](https://github.com/VilnaCRM-Org/crm/pull/402)).

## Context and Problem Statement

Every user operation crm performed went through GraphQL, and `HttpsClient` never sent
cookies. user-service v2.9.0 lists linked providers (`socialIdentities`) and unlinks one
(`unlinkSocialIdentityUser`) over GraphQL, but starts a link only over REST:
`POST /api/social-identities/{provider}/link` answers `{"authorization_url": "…"}` and sets the
`oauth_flow_binding` cookie the provider callback needs. The provider then returns to
user-service, which links the account itself and redirects the popup to
`FRONTEND_BASE_URL + OAUTH_SOCIAL_LINK_REDIRECT_PATH` with `?social_link=<result>&provider=<p>`.
crm needs a transport for each step and a page for that redirect, and it has to know when no
redirect will ever come.

## Decision Drivers

- The user-service contract: no GraphQL link start exists in v2.9.0.
- GraphQL stays the default transport for user operations.
- The flow cookie must reach user-service, so the start needs `credentials: 'include'`, without
  sending cookies on any other request.
- The popup lands on crm before the settings tab knows the result, possibly signed out of the
  popup's memory-only session, so the landing page cannot sit behind `ProtectedRoute`.
- user-service refuses some callbacks (invalid or expired state, a missing flow cookie, a
  provider mismatch) on its own problem+json page, without the redirect.

## Considered Options

1. **GraphQL for list and unlink, REST for the link start only, a public relay route** — the
   start opts into cookies per request.
2. **Wait for a GraphQL link start upstream** — ship nothing until user-service adds one.
3. **REST for every social-identity operation** — one transport for the feature.

## Decision Outcome

Chosen option: **"GraphQL for list and unlink, REST for the link start only, a public relay
route"**, because it is the only option the v2.9.0 contract allows while keeping GraphQL the
default. The artifacts:

- `GraphQLSocialLinkRepository` lists and unlinks; `RestSocialLinkRepository` sends the start
  through `HttpsClient` with the opt-in `RequestConfig.credentials: 'include'`, against
  `UserServiceApiUrl`, never retried.
- The public `socialLinkReturn` route (`/auth/social-link`) relays `{ provider, result }` on the
  `crm.socialLink` `BroadcastChannel` and closes the popup. Every deployment sets
  `OAUTH_SOCIAL_LINK_REDIRECT_PATH=/auth/social-link`.
- `socialLinkChannelAdapter.next` ends the wait as `link_session_ended` 600 s after the popup
  leaves, user-service's flow lifetime, because a refused callback never reaches the relay.
- An unlink refused with `FORBIDDEN` means a missing second factor only with the message
  `Two-factor code required.`; user-service gives `FORBIDDEN` to every 403 without a code.

## Positive Consequences

- Linking works against the released user-service, with no pending contract.
- Cookies are sent on one request only; every other request keeps the default.
- A refused callback ends the attempt as `expired` instead of leaving it pending forever.

## Negative Consequences

- crm calls user-service over two transports, and the REST start is the only REST user call;
  `src/api/contracts/breaking-changes-approved.txt` says so. It moves to GraphQL once user-service
  offers a link start there.
- The 600 s deadline mirrors user-service's default `OAUTH_STATE_TTL_SECONDS`; a deployment that
  raises it must raise the deadline too.
- A popup closed at the provider leaves the wait open until the deadline, the next click or
  leaving the card, because `popup.closed` cannot be trusted once a provider page sends
  `Cross-Origin-Opener-Policy`.

## Pros and Cons of the Options

### GraphQL for list and unlink, REST link start, public relay route

The contract as user-service v2.9.0 ships it.

#### Good (GraphQL plus REST start)

- Ships now, on the released contract.
- Keeps GraphQL the default transport.

#### Bad (GraphQL plus REST start)

- Two transports for one feature.

### Wait for a GraphQL link start upstream

Hold the feature until user-service adds the mutation.

#### Good (wait upstream)

- One transport.

#### Bad (wait upstream)

- No date for the mutation; issue #150 stays open.

### REST for every social-identity operation

Use REST for the list and the unlink as well.

#### Good (REST everywhere)

- One transport for the feature.

#### Bad (REST everywhere)

- Moves user operations off GraphQL, the repository's default.

## Links

- [Issue #150](https://github.com/VilnaCRM-Org/crm/issues/150)
- [PR #402](https://github.com/VilnaCRM-Org/crm/pull/402)
- [Settings feature README](../../src/modules/user/features/settings/README.md)
- [API contracts README](../../src/api/contracts/README.md)
