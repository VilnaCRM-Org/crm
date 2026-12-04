---
title: 'Wire crm to user-service v2.9.2'
date: 2026-12-03
pr: 416
upstream: 'VilnaCRM-Org/user-service v2.9.2 (issues #512–#529)'
---

# Wire crm to user-service v2.9.2

user-service released every feature crm asked for in issues #512–#529. crm still runs several flows
on workarounds, provisional contracts and mocks written while those features were missing, and some
flows are broken against the released backend. This plan wires crm to the released API. It lands in
PR #416 by the maintainer's decision.

The upstream contract is the source of truth: the GraphQL SDL and OpenAPI spec at tag `v2.9.2`,
the error-code table in user-service `docs/graphql-error-codes.md`, and the merged PRs #538–#560.

## Decisions (maintainer, 2026-12-03)

| ID  | Decision                                                                                                                                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Social sign-in moves from the provisional GraphQL contract to user-service's REST flow. The provider redirect URI points at crm, and crm's callback page branches between the sign-in flow and the settings link flow.                  |
| D2  | Four surfaces without a Figma frame are built now from existing patterns: `/confirm-email`, the e-mail change flow, setting a first password, and the avatar. Screenshots went to the maintainer on 2026-12-03, before they were final. |
| D3  | Sessions: server sign-out on logout, the refresh token kept in memory with a single-flight refresh before the access token expires, and `rememberMe` sent from the sign-in checkbox.                                                    |
| D4  | Errors are classified by `extensions.code` first. Message matching survives only for the two refusals upstream still sends without a code of their own (`Two-factor code required.` and `Access Denied.`, both `FORBIDDEN`).            |

## Stories

### S1 — Contract pins to v2.9.2

- `GRAPHQL_SCHEMA_VERSION` and `OPENAPI_SPEC_VERSION` move to `v2.9.2` in `.env.example`; the
  Mockoon spec URL and `OPENAPI_SPEC_SHA256` move with them.
- `src/api/generated/openapi.ts` is regenerated. The approved oasdiff breaks are pruned to what the
  v2.9.0 → v2.9.2 delta reports (only `/api/oauth/token`, which crm never calls).
- The pending social sign-in contract is re-pinned until S9 deletes it.

### S2 — Error codes first

- The shared user-service error transformer maps `extensions.code` to a reason before anything
  else, and reads validation failures from `extensions.violations[]` (`path`, `message`, `code`).
- Password reset: `PASSWORD_RESET_TOKEN_{NOT_FOUND,EXPIRED,ALREADY_USED,MISMATCH}` show the invalid
  link view (today they show a retryable server error); `PASSWORD_RESET_RATE_LIMITED` is rate
  limited.
- Sign-up and settings: `EMAIL_ALREADY_REGISTERED` (top level or violation code) is a taken e-mail.
- Two-factor: the six `TWO_FACTOR_*` / `REAUTHENTICATION_REQUIRED` codes replace the message table;
  confirming while already enabled (`TWO_FACTOR_ALREADY_ENABLED`) shows the existing "already on"
  view, as setup already does.
- The local mock, msw handlers and Playwright stubs answer with the real codes.

### S3 — `meUser` and the new user fields

- The current user is read with `meUser`, selecting `id email initials confirmed twoFactorEnabled
hasPassword pendingEmail avatarUrl`; `updateUser` selects the same fields.
- A non-null `twoFactorEnabled` seeds the two-factor status, so a seeded session or a change made
  in another session shows the right card.
- The mock answers `meUser`; the shared stubs and builders carry the new fields.

### S4 — Sessions

- Sign-in, two-factor completion and social sign-in keep the `refreshToken` in memory beside the
  access token; nothing is written to storage.
- One refresh at a time (`refreshTokenUser`) runs shortly before the access token's `exp`; a failed
  refresh ends the session the way a 401 does. Concurrent refreshes would trip the v2.9.2 rotation
  theft detection, so the refresh is single-flight.
- Logout calls `POST /api/signout` with the bearer token and `credentials: 'include'` before the
  local session is cleared; a failed call still clears it.
- The sign-in form sends `rememberMe` from its checkbox.

### S5 — Profile changes without the current password

- Renaming sends no password.
- An e-mail change sends no password. When two-factor is on, the e-mail section asks for a code
  and sends `twoFactorCode`. `REAUTHENTICATION_REQUIRED` explains that a recent sign-in is needed
  and offers to sign in again, returning to `/settings`. A missing or wrong code is a field error.
- After a successful request the section shows the pending state from `pendingEmail`: the current
  address stays active until the link sent to the new one is confirmed.
- With `hasPassword: false` the password section sets a first password with `setPasswordUser`
  (new password only, the same step-up handling, `PASSWORD_ALREADY_SET` handled).

### S6 — E-mail change pages

- Public routes `/email-change/confirm` and `/email-change/cancel` read and strip `?token=`, call
  `confirmEmailChangeUser` / `cancelEmailChangeUser`, and show success, invalid or expired link
  (`EMAIL_CHANGE_TOKEN_NOT_FOUND` / `_EXPIRED`), taken address (409), rate limited and network
  states on the auth card layout.
- A confirmed change revokes every session upstream, so a local session is ended and the page
  points to sign-in with the new address.

### S7 — `/confirm-email`

- A public route reads and strips `?token=` and calls `confirmUser`; success, invalid or expired
  link (`CONFIRMATION_TOKEN_NOT_FOUND`), rate limited and network states on the auth card layout.
  A signed-out visitor with a dead link is told to sign in and resend from settings.

### S8 — Avatar

- The settings header and the user chip show `avatarUrl`, falling back to the monogram.
- The header's pencil badge becomes a control: upload a JPEG, PNG or WebP up to 2 MiB
  (`POST /api/users/{id}/avatar`, multipart part `avatar`) or remove the photo
  (`removeAvatarUser`). `INVALID_AVATAR`, 429 and 503 have their own messages.
- The CSP `img-src` gains the avatar origin: the API origin at build time, extended at container
  start by the runtime API origin and an optional avatar origin (CDN), the way `connect-src` is.
- Mockoon answers the upload and serves a real WebP on its own origin.

### S9 — Social sign-in over REST

- The sign-in buttons navigate the tab to `GET /api/auth/social/{provider}`; crm no longer sees the
  OAuth `state`, which the HttpOnly flow-binding cookie now binds.
- `/auth/callback/:provider` reads and strips `code`, `state` and `error`:
  - sign-in flow: a credentialed `GET /api/auth/social/{provider}/callback`, then the existing
    signed-in or two-factor paths;
  - link flow (the settings popup, marked before it leaves for the provider): a top-level
    navigation to the same API callback, which redirects to `/auth/social-link` as today.
- Errors are read from the problem+json `error_code`; `social_identity_unlinked` gets its own copy.
- The pending GraphQL contract, its documents, mock resolvers and schemas are deleted; Mockoon
  answers the REST start and callback.
- Deployment: `OAUTH_<P>_REDIRECT_URI=https://<crm>/auth/callback/<p>`, `FRONTEND_BASE_URL`,
  `CORS_ALLOW_ORIGIN` admitting crm, and crm and the API on the same site over HTTPS (the flow
  cookie is `SameSite=Lax`). An ADR records the transport change.

### S10 — Documentation

- Every "waits for user-service #NNN", resolved mock-drift item, CORS rationale and upstream-request
  list is updated; the local real stack documents the user-service settings these flows need.

## Verification

Focused Jest suites per story, then the full unit and integration suites in chunks, the affected
Playwright specs on chromium, the static gates, and a manual pass against a local user-service
v2.9.2. Visual baselines for changed and new screens come from CI.

## Out of scope

Personal notifications (blocked on notification-service filtering by user; user-service #527 was
closed as not planned), passkeys, account deletion and "sign out of all devices".
