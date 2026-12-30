# `user` module

Auth, registration, 2FA, and profile for VilnaCRM. This document is the
**public API contract** for the module: what other modules and the app shell
may import, and how the boundary is machine-enforced (issue #107).

## Public API

Code outside a boundary imports the `user` module **only** through a public
barrel — never a deep internal path.

### Module barrel — `@/modules/user` (`src/modules/user/index.ts`)

- `ApiError` — the module's public error type (consumed by the shared
  `error-parser`).
- `AuthRepository` (type) — the public repository interface.
- `UserEntity`, `SignInDto`, `SignUpDto`, `RestorePasswordDto`, `CreateNewPasswordDto`,
  `TwoFactorDto`, `RecoveryCode`, `RecoveryCodeSet`, `TwoFactorSettingsEntity` (types) — the
  board's User domain, see "The User domain types" below.

Two deliberate deviations from the issue's illustrative example, both forced by
this codebase:

- **Route entry components stay out of the barrel.** The issue example shows
  `Authentication` / `ProtectedRoute` here, but the feature owns its routes
  through its `routes/index` **route contract** (`@auth/routes`), which
  **code-splits** the page entries (`load: () => import('./sign-up|sign-in')`);
  the app-shell registry consumes that contract and the composer imports the
  `protected-route` guard directly. Re-exporting components from this barrel
  would (a) defeat lazy-loading (the auth page's mobile Lighthouse budget) and
  (b) pull React into every consumer of the barrel — including the plain
  `error-parser` util. They remain the documented router-only exception below.
- **The feature interface/response types are re-exported by their leaf type
  paths, not through the `@auth` barrel.** The `@auth` barrel re-exports
  `AuthErrorHandler`, whose implementation imports `error-parser`, which imports
  this barrel for `ApiError`; routing the module barrel through `@auth` therefore
  forms a `module ↔ feature` cycle (`no-circular`, verified). The module root
  `index` is the module's sanctioned composition point (`no-feature-internal-imports`
  intentionally exempts it), so it re-exports the feature's **leaf type files**
  directly — matching the issue's own example.

### Feature barrel — `@auth` (`src/modules/user/features/auth/index.ts`)

- `RegistrationResponseSchema` — the registration response validator.
- `AuthErrorHandler` (type) — the injected error-handler type; the concrete
  class is DI-wired, not exported as a value.
- `RegistrationResponse`, `SafeUserInfo` (types).

Everything else is **private** to the module and must not cross the boundary:
`repositories/*-impl.ts`, `store/*-mapper.ts`, the `lib/api-errors/*`
subclasses, factories, and every file under `types/**` and `utils/**`. The User domain types
below are no exception to the file rule: they cross the boundary only as re-exports of the module
barrel, never by a deep `types/user/*` import.

### The User domain types (TB-2)

`src/modules/user/types/user/` holds the `[type]` cards of the Miro board's User module frame,
one type-only file per card: `UserEntity`, `SignInDto`, `SignUpDto`,
`RestorePasswordDto`, `CreateNewPasswordDto`, `TwoFactorDto` (the board's `2FADTO`, one
`twoFactorCode` field holding a canonical TOTP or recovery code) and `TwoFactorSettingsEntity`
(`two-factor-settings-entity.ts`: the status, the setup `otpauthUri` and `secret`, and the
recovery codes). That last file also holds its two member types, `RecoveryCode` and the named
collection `RecoveryCodeSet`, the one exception to one type per file. They are plain `readonly`
data interfaces with no logic; the business rules stay in user-service.

The two-factor code unions the sign-in challenge and the settings section share live in
`src/modules/user/types/two-factor/code.ts`, and `TwoFactorCodeNormalizer`
(`src/modules/user/lib/two-factor-code-normalizer.ts`) turns what a person typed into the canonical
code or `null`. It is an undecorated class with one public method and no collaborator, never
registered in the container; each hook builds one per mount.

TB-2: a board type crosses component and form boundaries as itself (`UIForm<SignInDto>`), and
form values may only `extends` a DTO to add UI-only fields. The `*Dto` and `*Entity` names are
reserved for this folder. `sign-in-dto.ts` also holds `SignInCredentials`, the `email` and
`password` pair that `SignInDto` (adding the boolean `rememberMe`) and `SignUpDto` both extend.
The login field components name it rather than `SignInDto`: `UIFormField` and `UIPasswordField`
type `rules` over every path of their form type, so `rememberMe` would widen each string
validator's value to `string | boolean | undefined`. The form itself stays `UIForm<SignInDto>`.
[`tests/unit/tooling/domain-type-names.test.ts`](../../../tests/unit/tooling/domain-type-names.test.ts)
fails when an interface or alias with either suffix is declared anywhere else in `src/`.

## Two sanctioned exceptions

Both are narrow, documented, and enforced by dependency-cruiser — not a
free-for-all.

1. **DI composition roots** (issue #109) — the thin aggregator
   (`src/config/dependency-injection-config.ts`) holds no registrations; it
   collects the per-module / per-infra registrars. The **user-module root**
   (`src/modules/user/config/di.ts`) wires this module's concrete
   implementations (Apollo, auth repositories, mappers, auth utils) into the
   tsyringe container against its own token module
   (`src/modules/user/config/tokens.ts`, `AUTH_TOKENS`) and may deep-import
   them. The impls stay private to everyone else.
2. **App-shell router** (`src/routes/`) mounts the feature through its
   module-owned **route contract barrel** (`@auth/routes` →
   `features/auth/routes/index`), which lazy-`load`s the page entries, plus the
   `protected-route` guard (resolved by the composer for `guard: 'protected'`).
   The router may reach a feature **only** through that `routes/index` contract
   and the guard — deep-importing a page (`@auth/routes/sign-up`) is forbidden.
   A single eager barrel would pull the whole feature into one chunk and defeat
   lazy-loading (the auth page's mobile Lighthouse budget), so the pages stay
   `import()`-split inside the contract. Governed by
   `no-routes-import-feature-internals` (issue #105); see `src/routes/README.md`.

## Session refresh (user-service v2.9.2)

`signInUser` and `completeTwoFactorUser` return a `refreshToken` beside the `accessToken`. Both
are written to `useAuthStore` together (`AuthSessionTokens`,
`@auth/types/session/session-tokens.ts`) and cleared together. The sign-in form sends
`rememberMe` from its checkbox (`false` when unchecked).

`ProtectedRoute` mounts `useSessionRefresh`, which arms one timer while both tokens are in memory:
it fires one minute before the access token's JWT `exp`, never later than 840 s (the 900 s TTL
minus that minute) and never sooner than 15 s, so a token that already looks expired (a client
clock running ahead of user-service) cannot drive refreshes back to back; an access token whose
`exp` cannot be read falls back to the TTL. The timer resolves `SessionTokenProvider` from the lazily
loaded container and calls `refresh()`:

- **Single flight.** Concurrent calls for the same held refresh token share one `refreshTokenUser`
  request; a call made after the session changed starts its own, so a new session never takes the
  dropped result of an old one.
- **Rotated.** The new access and refresh tokens replace both held ones, which re-arms the timer
  from the new `exp`.
- **Refused.** Any answer that is not a rotation — `Invalid refresh token.` (`UNAUTHORIZED`,
  `401`), a malformed payload, or no refresh token held — ends the session through
  `SessionLinkFactory.endSessionFor(token)`, the way `logout()` does, and is never retried:
  user-service treats a second reuse of a refresh token as theft.
- **Transient.** A network, server, rate-limited or aborted failure, or a container chunk that
  cannot load, keeps the session, and the timer tries again every 15 s until the refresh rotates
  or is refused.
- **Renewal on a `401`.** A transport `401` on a request sent with the token the store still holds
  does not end the session by itself. The session link, the chip's `currentUserSource` and the
  avatar and social-link providers hand that token to the outlet's `session.rejected(token)`
  (`sessionRenewalLoader`, which loads `SessionTokenProvider` on demand), which runs the same
  single-flight refresh. `refreshed`: the link sends the operation once more with the new Bearer
  header, `currentUserSource` reads once more and the avatar provider uploads once more; a second
  `401` is not renewed again. A social link start is not resent: after `refreshed` or `transient`
  it answers `unavailable`, and the user starts it again.
  `refused`: the refresh has already ended the session. `transient`: the caller shows its failure
  and the session stays. A `401` for a token the store no longer holds answers `refreshed` without
  a request, and with no session held it answers `refused`.
- **Compare and set.** A result applies only while the store still holds the refresh token it
  was sent with, so a sign-out or a new sign-in during a refresh is never undone. Its caller then
  hears `transient`, not `refreshed`, so nothing is resent with the new session's token.

`RefreshTokenUser` is an anonymous operation of the session link: it never carries the Bearer
header, so an expired access token is not sent and a `401` on it never ends a session by itself.
Unmounting the protected layout, signing out, or a session without a refresh token (the seeded
Lighthouse and e2e token, a sandbox demo session) clears or never arms the timer. The timer runs
on the client clock, so a large skew between it and user-service shifts the refresh; a refresh
that arrives after expiry is still accepted, because the refresh token outlives the access token.

## Sign-out through the protected outlet context (issue #106)

The module barrel cannot export `authActions` (it would close a `no-circular`
cycle and break barrel purity), and code outside the module may not import
`@auth/stores`. The sign-out action therefore reaches protected pages through
react-router **outlet context**: `ProtectedRoute` renders
`<Outlet context={…} />` typed as `ProtectedOutletContext`
(`src/routes/types/protected-outlet-context.ts`), and `AppLayout` forwards it. The context
`ProtectedRoute` builds is a `ProtectedSessionContext`: beside `signOut` and the two-factor state
it carries `session`, the container-free `sessionRenewalLoader`
(`@auth/stores/session-renewal-loader.ts`), whose `token()` reads the in-memory token and whose
`rejected(token)`, which loads `SessionTokenProvider` on demand, answers a `401` for that token: it
refreshes the session while the store still holds the token and reports `refreshed`, `refused` or
`transient` (see "Renewal on a `401`"). The shell's current-user read uses it (issue #362).

The outlet context is the **only seam** through which a non-auth feature reads or writes auth
state. Besides `signOut` it carries the known two-factor status (`twoFactorStatus`, a
`TwoFactorStatus` of `'enabled'`, `'disabled'` or `'unknown'`) and `setTwoFactorStatus`.
`ProtectedRoute` reads the status from `useAuthStore` with a selector, and `setTwoFactorStatus`
calls `useAuthStore.setState` with an `AuthStatePatch` holding that one field and nothing else, so
the settings feature never imports the auth stores. The status lives in memory beside the token and
returns to `'unknown'` with it when the session ends. The app shell and its user-menu slot keep
receiving `signOut` alone, typed as `SignOutContext`
(`Pick<ProtectedOutletContext, 'signOut'>`).

`AppLayout` also forwards `signOut` to the app shell, and the shell's user chip and menu are the
one piece of this module that appears in it. They are not exported through the barrel: the
settings route contract declares them as `shell.userMenu` (a lazy `user-menu` chunk), and the
route composer hands `AppLayout` the loaded component as a prop (see "Shell slots" in
`src/routes/README.md`). The shell user-menu code stays out of every public page's chunks.

`signOut` comes from the `useSignOut` hook (`stores/use-sign-out.ts`). It loads `@auth/stores` with
a **dynamic** `import()` through a `ChunkRetryLoader`, so the eager entrypoint does not grow, and
calls `authActions.logout()` on the singleton. `logout()` first signs the session out on the
server — it loads the token module through its own `ChunkRetryLoader`, so one stale chunk is retried
before the server step is skipped, and resolves `SessionTokenProvider`
(`AUTH_TOKENS.SessionTokenProvider`) from the lazily loaded container, whose `signOut()` has
`RestSignOutRepository` send `POST /api/signout` with an empty body, the in-memory access token as a
Bearer header and `credentials: 'include'`, so
user-service revokes the session and clears its `refresh_token` cookie — and then clears the local
session through `authSessionProvider.signOut()`. The request runs under the usual request deadline
and is never retried; a refused, failed or timed-out call, or a container that cannot be loaded,
still clears the local session, so the user is never kept signed in because the server could not
be reached. With no token in memory nothing is sent. A final load failure is reported through
`observabilityCore` with `source: 'auth:sign-out'` and leaves the user on the protected page.
`useSignOut` holds one re-entry latch for every shell sign-out control (the sidebar or drawer row
and the chip-menu item): a second activation while a sign-out is pending does nothing, and the
failure path clears the latch, so any control can retry. This failure is deliberately silent
(accepted in the approved design: no live region
on the page), and there is no busy state while the chunk loads; surfacing either is a design-owner
follow-up. Once the token is cleared, the guard redirects to `/sign-in` with `state.focusMain: true`
— set only after a sign-out, never for an unauthenticated visit — and `AuthPageLayout` moves focus
to its `<main>` once, through the same `useArrivalFocus` hook (`src/hooks/use-arrival-focus.ts`)
that `AppLayout` uses after a login. The hook then replaces the entry's state with
`focusMain: false` (keeping `from`), so returning to that entry with Back never moves focus again,
even though `AuthPageLayout` remounts with every auth page. It replaces the entry only while the
router is settled on it: when Back or another navigation has already left, a replace would
overwrite the newer entry, and while a data router is still loading one (a route with a `loader`,
a route-level `lazy` or `middleware`; no route declares one today), a replace would cancel it.
Either way the marker stays and the next visit clears it. A Back or Forward arrival never takes
focus, so that visit does not move it either.

## Password recovery decisions

The durable decisions of the password recovery flow
([issue #315](https://github.com/VilnaCRM-Org/crm/issues/315)). They live here rather than in
an ADR by the maintainer's decision, and each one states its context, the decision and the
options it rejected. The full design is
[the password recovery architecture](../../../specs/create-new-password/planning-artifacts/architecture-create-new-password-2026-10-05.md).

### Layers follow the Miro board

**Context.** The board's User/Auth frame draws a root page component, React hooks, a
`[Data provider]`, `[Transformer]`s and a `[Repository]`; it draws no frontend controller or
service. The auth tree cannot reach `@/providers/di` (the paint-path carve-out).

**Decision.** A root page `[component]<route>` renders React hooks built on the shared
`useAbortableSubmit`. The hooks reach the Data provider `PasswordRecoveryProvider` through one
container-free `AuthProviderLoader` in `@auth/stores/index.ts`. The provider calls the Repository
`GraphQLPasswordRecoveryRepository` and hands every result to two Transformers:
`UserServiceErrorTransformer` (module-shared, GraphQL failure → `UserServiceFailure`) and
`PasswordRecoveryTransformer` (failure or success → recovery outcome). Data providers live in
`features/<f>/data-providers/`, feature Transformers in `features/<f>/transformers/` and
module-shared ones in `src/modules/<m>/transformers/`; all three folders are in
`config/module-shape.json`, the DI-collaborator gate and the component gate
`components-no-direct-injectable-import`.

**Rejected.** Controller and service classes (not on the board); a proxy, a factory and an
interface per flow (one implementation needs none of them); error translation inside the
repository (the board puts it on the Data provider ⇄ Transformer edge).

### The Data provider loads through `AuthProviderLoader`

**Context.** The auth render path cannot reach `@/providers/di` (`useService`), and only the
feature's composition root, `@auth/stores/index.ts`, may import the DI container. Sign-in already
solves this with `DeferredAuthActions`, which loads the container on the first auth action.

**Decision.** `AuthProviderLoader` sits beside `DeferredAuthActions` in `@auth/stores/index.ts`
and serves the board's `[Data provider]` layer: `resolve(token)` imports
`@/config/dependency-injection-config` through a `ChunkRetryLoader` on the first call (memoized,
a failed import forgotten), resolves the token from the container, and captures a final import
failure once with the source `auth:provider-load` and a failed `container.resolve` (a DI wiring
error, such as an unregistered token) once with the source `auth:provider-resolve`, rethrowing
both. `useAuthProviderLoader`
builds one loader per page mount in a `useState` initializer, so no module-level instance exists.
The page hands that loader to `useResetPassword` or `useCreateNewPassword` as a parameter, so
their tests pass a stub loader and the loader hook's test checks mount-local identity. The pages
therefore reach `PasswordRecoveryProvider` without tsyringe, zod, Apollo or the repository on the
paint path.

**Rejected.** `useService` (forbidden on the auth paint path); a module-level loader singleton
(untestable without module mocking); adding the provider's steps to `DeferredAuthActions` (it
writes the auth store, and the recovery outcomes are page-local).

### GraphQL through the container's Apollo client

**Context.** Both steps are user-service GraphQL mutations. The variables carry an e-mail, a
reset token and a new password, and the process-wide `InMemoryCache` would keep them.

**Decision.** The repository calls the container's `AUTH_TOKENS.ApolloClient` with two
generated documents, `RequestPasswordReset` and `ConfirmPasswordReset`, each selecting only
`clientMutationId`, with `fetchPolicy: 'no-cache'`. The link chain gains no retry link: a reset
request sends an e-mail and a confirm consumes a token, so a retry is user-initiated only. Both
methods resolve `void` whatever the payload. No failure is silenced: the link's error link reports
every network and GraphQL error it sees, and the repository reports a rejection that never reached
the link (a client-side bug, not an abort) through the injected `UnseenFailureReporter` with the
source `auth:password-recovery`, then rethrows it for the Data provider to classify. That reporter
(`OBSERVABILITY_TOKENS.UnseenFailureReporter`) owns the one "never reached the link" check both
this repository and `ProfileProvider` use: an `Error` carrying a network error or a non-empty
GraphQL error list was already reported by the link; anything else, including a non-`Error`
rejection, is captured once.

**Rejected.** REST transport (the user-service contract for these steps is GraphQL); the
default cache policy (it writes the token and password under `ROOT_MUTATION`); a transport retry
(duplicate side effects); selecting `user` (nothing identifying is needed).

### Failures are classified in two steps

**Context.** user-service answers an input violation with `<property>: <reason>` and
`extensions.status` 422, a domain refusal with a bare translated message and no code, and an
endpoint limiter with HTTP 429.

**Decision.** `UserServiceErrorTransformer.normalize` classifies by shape first — abort, network
status, a violated input property prefix on any line of the message (a `token` violation in any
line or any GraphQL error takes precedence, FR-22), a numeric `extensions.status`, then, for an
error with neither, a message with no `extensions.code` as a refusal and a coded one
(`INTERNAL_SERVER_ERROR`, `GRAPHQL_VALIDATION_FAILED`, `BAD_REQUEST`, …) as unknown; no GraphQL
error at all is unknown too — and `PasswordRecoveryTransformer.fromFailure` then maps that failure
by step (`request` or `confirm`) to one recovery outcome through a data table. No step reads a
translated message for meaning.

**Rejected.** Classification by message text (translated, unstable); one transformer per
operation (#330 and #331 reuse the shape step and append rows only).

**Superseded in part (#416).** user-service `v2.9.2` codes every error; the record "Failures are
classified by `extensions.code` first" below replaces the message and refusal steps.

### One request outcome for every address

**Context.** A reset request must not tell an attacker whether an address has an account.

**Decision.** Every resolved request becomes the same `RecoverySentOutcome` with the masked
address; only an invalid e-mail, the per-address rate limit, a network or a server failure
differ, and none of those depends on the account existing.

**Rejected.** A "no such account" message (account enumeration).

### Pending schema extension until user-service releases the mutations

**Context.** user-service declared both mutations on `main` only; the then pinned contract
v2.8.0 had neither.

**Decision.** The declarations are copied verbatim from user-service `main` into one pending
extension under `src/api/contracts/` that codegen and the stateless local Apollo mock read (see
[the contracts guide](../../api/contracts/README.md)). The follow-up contract pin bump to the
first release that declares them deletes the extension and its wiring.

**Rejected.** Waiting for a release (blocks the feature); a commit-SHA pin (the pin check needs
equal `vX.Y.Z` tags); a self-expiring checker (a manual follow-up deletion is simpler).

**Resolved (v2.9.0).** user-service `v2.9.0` declares both mutations, and the pin bump to it
deleted `password-reset.graphql`. The pending mechanism stays for the next contract that needs it.

### The reset token stays in memory

**Context.** The reset link carries a credential in its query string.

**Decision.** `useResetToken` reads the `token` parameter once, keeps it only in memory, and
strips it from the URL with a `replace` navigation in a layout effect before the form paints. No
input renders it, and it never reaches the cache, the history or telemetry. The hook returns
the usable token as a plain `string | null` (issue #315's layer stack), which the form section
hands to the confirm form as its `token` default. `useCreateNewPassword` never sees the token
outside the submitted `CreateNewPasswordDto`; when the API reports the link as invalid it
returns the `invalid` view, so the form unmounts and no retry is offered with the token; the page
then passes `active = false` to `useResetToken`, which drops the token from memory (FR-22).

**Rejected.** Keeping the token in the URL or in storage (history, referrers, logs); a token
handle that the flow hook writes back into, an edge the board does not draw.

### One shared password policy

**Context.** The new password must satisfy the same policy as sign-up, and the live rule list
must not drift from the validator.

**Decision.** The shared `PasswordValidator` enforces the policy and exposes the rule results
the live list renders; it is never weaker than the API.

**Rejected.** A second recovery-only policy; a policy copied rule for rule from the API.

### Retry is the form's own submit

**Context.** Issue #315's sequence diagrams show a transient failure as "banner + Retry", and
both recovery cards end in a single primary button.

**Decision.** While the transient banner shows (`network` or `server`, which are retryable),
`useRecoveryFailureBanner` reports `retry`, and the form's submit reads
`auth.error.tryAgain` ("Спробувати ще раз") instead of "Підтвердити". It resubmits the current
values; the rate-limit banner keeps "Підтвердити". When the banner hides after five seconds the
label returns to "Підтвердити".

**Rejected.** A second Retry button beside the banner (two primary actions for one request).

### Sign-in and sign-up results use one notification

**Context.** Sign-up already replaced its form with the website's full-card notification for
every server result; sign-in showed failures as red text under the form, always reading "unknown
error", and redirected silently on success.

**Decision.** Sign-in uses the same lazily loaded `RegistrationNotification` with
`flow="signIn"`. A settled failure shows the error card: a focused h2 "Трапилась помилка", the
message in an alert filled after mount (mapped from the `AuthError` kind and HTTP 429, never the
backend text), and both "Спробувати ще раз" (resubmits the last values) and "Назад" (aborts any
running request, returns to the form with the values kept and focuses the e-mail field). A sign-in
shows the success card (focused h2 "Вітаємо!", "Ви успішно увійшли" in a status region,
"Продовжити"); its button performs the existing redirect to the preserved destination with focus on
`<main>`, and nothing redirects on a timer. While a card shows, the form, its submit and the OAuth
row are inert; its buttons use `aria-disabled` while busy so focus is never dropped. A page that
mounts with a token already present never shows the card.

**Rejected.** The red banner (no heading, no recovery action, easy to miss); a notice on the
destination page (still a silent swap to `/`); a timed auto-redirect (WCAG 2.2.1).

### The local stack mails the reset link to Mailpit

**Context.** user-service delivers the reset link only by e-mail, with SMTP pointed at a mail
catcher in development. A reviewer has to be able to walk the whole flow, from the request to the
e-mail to the new password, on a local stack without running user-service.

**Decision.** `make start` also runs Mailpit (`Mailpit.Dockerfile`, inbox at
`http://localhost:8025`), and the dev compose gives the Apollo mock `MAILPIT_API_URL`. In that
mode a request for an address signed up in the session, or for `demo@vilnacrm.com`, issues a
random single-use token valid for one hour and posts the user-service reset e-mail (subject,
template copy and token) through Mailpit's send API, with the link built from
`PASSWORD_RESET_LINK_BASE_URL` (default `http://localhost:3000`), the mock's counterpart of
user-service's `FRONTEND_BASE_URL` (user-service#512). A confirm with a token the mock never
mailed, a used one or an expired one is rejected as a `token` violation, which the page shows as
the invalid link. Without `MAILPIT_API_URL` (the test compose, the unit suites) the mock stays
stateless. The frontend has no demo path for the reset: it always calls the API.

**Rejected.** A demo reset token and a "open the link from the e-mail" button on the sent step
(it skipped the API, so the mail was never exercised); SMTP from the mock (it would add a mail
client dependency for what Mailpit's HTTP send API already does).

### Both routes are public

**Context.** A signed-in user may still follow a reset link.

**Decision.** Both recovery routes use `guard: 'public'`; neither redirects a signed-in user nor
touches `useAuthStore`.

**Rejected.** Redirecting signed-in users away (breaks a link opened in a signed-in browser).

### The "Назад" colour follows the Figma token

**Context.** Figma `72:5605` draws the "Назад" row of the recovery cards in `Font/300`
`#969B9D`, about 2.81:1 on white, below WCAG 1.4.3.

**Decision.** `CardBackControl` renders the text and chevron in the Figma `#969B9D`
(`customColors.text.secondary`) with the Golos Medium 15/18 type of the frame, by the user's
decision of 2026-10-21; its focus ring stays `#404142` (10.2:1), so focus visibility still passes
WCAG 2.4.7 and 1.4.11. The primary result links ("До входу", "Запросити нове посилання") keep the
Figma pill, white on `#1EAEFF` (2.45:1). Two scoped `color-contrast` entries in `A11Y_EXCEPTIONS`
cover exactly those links and the back row under issue #276. The owner confirmed the pill on
2026-10-14, following the DEV-67 decision for the sign-in "Забули пароль?" link: the brand
colours stay until #276 resolves the palette for every exempted control at once.

**Rejected.** `Font/200` `#404142` for the back row (about 10:1, but unlike the Figma frame the
pixel-parity tests compare against); a grey focus ring (2.81:1 fails the 3:1 of WCAG 1.4.11 and
cannot take an exception); an accessible `#0074B5` fill or a dark label on the two links alone,
which would leave them unlike the Figma frames and every other brand-colour control before #276
decides.

### The recovery cards follow the Figma tablet frames

**Context.** Figma draws the recovery cards 636 px wide at tablet width (`72:5617`, `360:11937`);
the shared `formWrapper` that `/sign-in` and `/sign-up` use is 632 px there.

**Decision.** From 768 to 1439 px `AuthCard variant="recovery"` sets `maxWidth: '39.75rem'`
(636 px) with the Figma padding, by the user's decision of 2026-10-21; desktop and mobile keep the
shared widths, and `/sign-in` and `/sign-up` keep 632 px and their baselines. The recovery visual
spec pins 636 against `/sign-in`'s 632.

**Rejected.** Reusing the 632 px `formWrapper` (it would leave the recovery cards unlike the
frames the pixel-parity tests compare against); widening `formWrapper` for every auth page (it
would re-baseline `/sign-in` and `/sign-up`).

### The new-password form has no "Назад"

**Context.** The plan drew the in-card back control on both recovery forms; the `/password-reset`
form has no Figma frame.

**Decision.** By the user's decision of 2026-10-21 the "Створіть новий пароль" form renders no
"Назад"; the invalid-link state keeps it, linking to `/sign-in`. Leaving the page by any in-app
navigation still aborts a confirm in flight. The keyboard spec asserts the form's tab order without
a "Назад" stop.

**Rejected.** A back control on the form, which the owner removed.

### No feature flag

**Context.** The planning bundle kept a `forgotPassword` flag `false` by default and enabled it
in the test stack after the route registration. Issue #309 has since removed that flag: the
sign-in "Забули пароль?" link renders unconditionally and points at
`ROUTE_PATHS.passwordRecovery`.

**Decision.** The flow ships without a flag; registering the route contract is what makes the
link land on the recovery page instead of the not-found page.

**Rejected.** Re-introducing the flag (it would gate a link that already ships, see
[the feature-flag lifecycle](../../../docs/feature-flags.md)).

### Domain Outcome

**Context.** The board's User module draws `UserEntity` and its DTOs, and the business rules
live in user-service.

**Decision.** `UserEntity` and the DTOs (`SignInDto`, `SignUpDto`, `RestorePasswordDto`,
`CreateNewPasswordDto`) are data-only interfaces in `src/modules/user/types/user/`, exported
from the module barrel. `RestorePasswordDto` is the forgotten-password request;
the sign-in and sign-up credential types of the auth feature were renamed to `SignInDto` and
`SignUpDto`, and the forms are typed by the DTOs.

**Rejected.** Per-feature DTO copies; a parallel `*FormValues` copy of each DTO; behaviour or
validation on the domain types.

### Upstream requests

The flow depended on user-service for three things, all resolved upstream: a reset link host on
the SPA origin (`FRONTEND_BASE_URL`,
[user-service #512](https://github.com/VilnaCRM-Org/user-service/issues/512)), a release tag that
declares both mutations (`v2.9.0`), and a machine-readable code on GraphQL errors (`v2.9.2`,
[#522](https://github.com/VilnaCRM-Org/user-service/issues/522)). The GraphQL limiter gaps are
tracked upstream in [#469](https://github.com/VilnaCRM-Org/user-service/issues/469), which
[#462](https://github.com/VilnaCRM-Org/user-service/issues/462) and
[#470](https://github.com/VilnaCRM-Org/user-service/issues/470) were closed as duplicates of.

## E-mail link pages (user-service v2.9.2)

Three public auth-card pages answer the links user-service e-mails:

| Route key            | Path                    | Mutation                 |
| -------------------- | ----------------------- | ------------------------ |
| `confirmEmail`       | `/confirm-email`        | `confirmUser`            |
| `emailChangeConfirm` | `/email-change/confirm` | `confirmEmailChangeUser` |
| `emailChangeCancel`  | `/email-change/cancel`  | `cancelEmailChangeUser`  |

### One state machine behind all three

**Decision.** `emailTokenRedeemHandler` (`features/auth/utils/email-token-redeem-handler.ts`) sends
one of
the three mutations with `{ token, clientMutationId }` and no Bearer token, since the mutations
are public, over `UserServiceGraphQLClient` (`src/modules/user/lib/graphql/`), the same
container-free transport the app-shell chip reads `meUser` through. `UserServiceErrorTransformer`,
now an undecorated class the composition root builds with a factory, classifies the answer the way
the Apollo path did: a status of 300 or more by its status, otherwise the first token error or the first
GraphQL error. `EmailTokenTransformer` turns that failure into one reason (`invalid_link`,
`expired_link`, `email_taken`, `rate_limited` or `transient`), and the handler returns a
`redeemed` or `failed` outcome, never throwing, and reports a failure through `observabilityCore`
with the request id. The pages share `EmailTokenPage`; `useEmailTokenRun` reads `?token=` once
through `useResetToken`, which strips it from the address with a history replace, and keeps one
request per attempt in a ref, so StrictMode's second effect reuses the first request instead of
sending another. `useEmailTokenView` maps the action and outcome to one row of copy and a next
step. A missing or oversized token is the invalid link without a request.

**Revised in PR #416.** The first version resolved an `EmailTokenProvider` from the container over
`GraphQLEmailTokenRepository` and Apollo. Each page sends its mutation as soon as it mounts, so
Lighthouse counted the container, tsyringe and Apollo in every page load: about 312 kB of script
against the 265 kB `resource-summary` budget. The handler keeps that request off the container.

**Rejected.** One hook per page (three copies of the same machine under the zero-tolerance jscpd
gate) and routing the pages through the protected settings feature (a link opened in a signed-out
browser would stop at sign-in and lose its token).

### The pages stay off the eager bundle

Each page is its own `webpackChunkName` chunk and its copy is the lazy `email-token-catalog`
(`config/i18n-catalog-policy.json`). The request never loads the container, tsyringe, Apollo or
zod; `tests/unit/tooling/performance-serving.test.ts` walks each page's static graph to keep it
that way, and Lighthouse audits all three pages against the same budgets as the sign-in page.

### A confirmed e-mail change ends the local session only

**Context.** user-service revokes every session of the user when it confirms an e-mail change.

**Decision.** The handler ends the local session through `authSessionProvider.signOut()` when the
store still holds the token it held when the request was sent, and sends no `/api/signout`: the
server session is already gone, and a request with a revoked session would only fail. A session
that replaced it while the request was in flight (a sign-out and a new sign-in) is kept; a token
the refresh timer rotated meanwhile is kept too and ends on its next `401`, when its revoked
refresh token is refused. The page then points to sign-in with the new address.

### Next steps per state

- Retry re-sends the same in-memory token; if the first request had already used it, the retry
  lands on the invalid link.
- A rate-limited answer offers sign-in, not a retry: the visitor opens the e-mail link again later.
- An e-mail confirmation that succeeds points to sign-in, or to the app when signed in. A dead
  confirmation link tells a signed-out visitor to sign in and resend from settings, and points a
  signed-in one straight to the settings resend (`resendEmailToUser`).
- The e-mail change pages point to `/settings`; a signed-out visitor passes through sign-in on
  the way, as `ProtectedRoute` keeps the destination.

## User Settings decisions

The durable decisions of the user settings page
([issue #330](https://github.com/VilnaCRM-Org/crm/issues/330)). They live here rather than in an
ADR by the maintainer's decision, and each one states its context, the decision and the options
it rejected. The full design is
[the settings architecture](../../../specs/user-settings/planning-artifacts/architecture-user-settings-2026-10-06.md).
What [Password recovery decisions](#password-recovery-decisions) already record — the board's
layers and folders, `UserServiceErrorTransformer`, the lazy-catalog mechanism and the shared
password policy — is referenced below, not repeated.

### No feature flag for the settings page

**Context.** user-service v2.8.0 authenticated nobody, and an earlier revision of this work
shipped the page behind a `userSettings` runtime flag, off in production and on in the test
stack. The product owner decided not to wait for the backend.

**Decision.** `/settings` and its three coming-soon sub-pages (issue #362) are ordinary protected
routes, registered in every environment, and the app shell's sidebar, drawer and user menu always
link to them. No flag is declared and the route registry has no flag gate, so the router tree is
the one `ProtectedRoute` and `AppLayout` already build.

**Consequence, accepted.** Until user-service shipped its authentication surface (G1), every
environment that deployed this page read and updated whichever user the unauthenticated API
returned, not the signed-in one. The product owner accepted that exposure in production. It is
gone: the pinned `v2.9.2` authenticates every call, and the page reads the token's own user
through `meUser` (see the next record).

**Rejected.** A `flag` field on route contracts with a gate that renders the not-found page while
the flag is off, and a matching `flag` on shell navigation items that the shell filtered out
(machinery kept for routes that no longer need it); gating inside the page chunk
(`ProtectedRoute` redirects first and the chunk is requested).

### The current user is `meUser`

**Context.** user-service v2.9.2 answers `meUser` with the user the access token belongs to (or
`null` when that user no longer exists). Earlier pins had no such query, so the page read the
first edge of `users(first: 1)`, which upstream scopes to its owner.

**Decision.** The page and the shell chip read `meUser`, selecting `id email initials confirmed
twoFactorEnabled hasPassword pendingEmail avatarUrl`, and the page sends that IRI back verbatim in
`updateUser`, which selects the same fields; nothing decodes the JWT. A `null` `meUser` is a
rejected read. A non-null `twoFactorEnabled` seeds the two-factor status in the auth store
through `setTwoFactorStatus`.

**Rejected.** Decoding the token for an id (a second source of identity, and a format the SPA
does not own); keeping `users(first: 1)` once the backend offers a query for exactly this.

### Profile changes carry step-up proof, not the current password

**Context.** user-service v2.9.2 dropped the current password from renames and e-mail changes. A
rename needs no proof; an e-mail change needs a sign-in within the last five minutes
(`REAUTHENTICATION_REQUIRED` otherwise) and, with two-factor on, a code (`FORBIDDEN`
`Two-factor code required.` without one, `TWO_FACTOR_CODE_INVALID` for a wrong one). The address
only changes once the new one is confirmed, and `pendingEmail` reports the request. An account
created through a social sign-in has `hasPassword: false` and sets its first password through
`setPasswordUser`, which answers `PASSWORD_ALREADY_SET` when one exists.

**Decision.** The name and e-mail forms carry no password field. The e-mail form shows a
`twoFactorCode` field, which takes an authenticator code or a recovery code, when the outlet's
two-factor status is `enabled` or once the server has answered `code_required`; both code answers
are field errors on that field. `REAUTHENTICATION_REQUIRED` is a notification whose
"sign in again" action calls the outlet's `signOut`. The e-mail field keeps the stored address
and a pending row shows `pendingEmail`, after a save and on load. With `hasPassword: false` the
password form asks only for the new password (plus the code with two-factor on) and saves through
`setPasswordUser`; `PASSWORD_ALREADY_SET` adopts `hasPassword: true` and shows the change form.
The password change form still sends `currentPassword`.

**Rejected.** Keeping a password field "for safety" (upstream ignores it); a modal re-sign-in
inside the page (only a fresh session satisfies the window); a confirmation field for the first
password (the change form has none either).

### One mapper names the user for the settings header and the shell chip

**Context.** The settings header already derived a display name and monogram from the full name;
the header chip in the app shell shows the same two values.

**Decision.** `UserDisplayNameMapper` (`store/user-display-name-mapper.ts`, token
`AUTH_TOKENS.UserDisplayNameMapper`, registered as a singleton) is the only place the rule lives.
A name of three or more words reads as `<first> <last>` from the first two words reversed, and the
monogram is the upper-cased first letter of each word of the display name; an empty name yields an
empty monogram, which both consumers draw as the person glyph. `useDisplayName` serves the
settings header and `useCurrentUser` the chip, which reads the user through the container-free
`currentUserSource` (it constructs the dependency-free mapper itself) once per pathname change,
keeps the last good identity when a later read fails for any reason but `session_ended`, and
resets the identity to the name-less pending state when a read reports `session_ended`.

**Rejected.** A copy of the rule in the chip (it would drift from the header); resolving the user
from the JWT (see the previous record).

### The settings layers follow the Miro board

**Context.** The folders, the Data provider ⇄ Transformer edge and the container-free loader
belong to the recovery flow above. The settings page is the board's
`UserProfile [component]<route>`.

**Decision.** A `UserProfile` route renders the `UserProfileSettings` and `ChangePassword`
components, which run React hooks over `useAbortableSubmit`. The `ProfileProvider` Data provider
is the translation boundary: it takes three injected collaborators (the Repository, the
Transformer and `UnseenFailureReporter`), hands every result and every rejection to
`GraphQLProfileTransformer`, which composes `ProfileFailureTransformer` (itself over #315's
`UserServiceErrorTransformer`), calls
`GraphQLProfileRepository`, and captures a failure that never reached the link, as #315's
recovery flow does. Every value that crosses a layer carries a named type (TB-1), and the
recovery flow's `UserEntity` is passed down as itself rather than copied (TB-2).

**Rejected.** Controller, service and handler classes (not on the board); a deps bag in place of
three injected collaborators; a fourth collaborator on `ProfileProvider` for failures (the rca
constructor cap is three).

**Amended (#416).** The failure tables and the field-error rule moved from
`GraphQLProfileTransformer` into `ProfileFailureTransformer`, which the profile Transformer
injects and delegates `failure`, `invalid` and `failed` to. The shape step stays shared; the
split exists because one file is the unit a mutation shard cannot divide, and the profile
Transformer alone held 152 runnable mutants, over the 147 a shard holds at 96 shards.

### Only changed fields travel, through the container's Apollo client

**Context.** A password change carries the current password and a new one, and the
process-wide `InMemoryCache` would keep them; a retried update could be applied twice.

**Decision.** `updateUser` receives a change-only input that always carries the `id`; since
`v2.9.2` only a password change adds the current password, and an e-mail change adds the
`twoFactorCode` when one is asked for. It runs with `fetchPolicy: 'no-cache'`, the profile
selection of "The current user is `meUser`", the abort signal and no retry link.
`resendEmailToUser` selects only `id` and `confirmed`.

**Rejected.** Sending the whole form (it would overwrite unchanged fields and re-trigger the
uniqueness check on an unchanged e-mail); the default cache policy (it would keep passwords); a
transport retry (duplicate side effects).

### Settings appends rows to the two-step classification and amends it for five texts

**Context.** #315's "Failures are classified in two steps" rejects classification by message
text. user-service answers the owner refusal and the wrong current password with a bare message
and no code (user-service G8), and the e-mail uniqueness violation differs from other e-mail
violations only by its text.

**Decision.** `UserServiceErrorTransformer` gains a 401 status row and the `initials` and
password properties. This entry amends #315's decision by name: whole-message matching is allowed
for exactly the listed upstream texts until G8 ships codes. Three rows in a new exact-message
step between the violation step and the generic refusal step cover "Access Denied.", "Old
password is invalid" and "Старий пароль невірний"; the e-mail uniqueness text, in en and uk, is
a set read inside the violation step that yields the taken reason. Every other message still
classifies by shape, so #315's "never reads the message for meaning" case stays green.
`ProfileFailureTransformer` then maps the failure to field errors or to one of four reasons.

It also amends #315's violation step by name. API Platform reports several constraint violations
of one `updateUser` as a multi-line message, so the step reads one `FieldViolation` per line
instead of one for the whole message. A line with an unknown property is flagged, not dropped:
the set carries `complete: false` and keeps every recognised line. The rule that an unknown line
means no field errors and one notification lives in `ProfileFailureTransformer`, the settings consumer,
so the shared step stays shape-only. On the confirm step of password recovery a `token` line
anywhere in the message still gives `invalid_link`, before or after a `newPassword` line and
beside an unknown line.

**Rejected.** Matching `extensions.code` (upstream drops it); a substring or case-insensitive
match of a message (it would turn a translation change into a silent misclassification); half
field errors and half notification for one failure.

**Superseded in part (#416).** The exact-message rows are gone: `v2.9.2` sends
`INVALID_PASSWORD`, `EMAIL_ALREADY_REGISTERED` and a per-violation `code`, read as described in
"Failures are classified by `extensions.code` first" below. Only "Access Denied." keeps a message
row, under the `FORBIDDEN` code.

### One rule ends a session, in the link

**Context.** A token the backend no longer accepts leaves the user on a page whose every call
fails.

**Decision.** `SessionLinkFactory` adds the Bearer token to every non-anonymous operation and,
on a transport 401, ends the session exactly as `logout()` does: observability, the sandbox demo
session and the cleared store. It records the token each request carried on the operation
context and ends the session only while the store still holds that token, so a late 401 for a
request sent with an earlier token, or with none, leaves a session begun since, or a sign-out
already done, alone. Whether a network error is a 401 is asked of #315's
`UserServiceErrorTransformer` (`reason === 'unauthenticated'`), so the link and the settings
hooks read the status in one place. The settings page hooks do nothing on `session_ended` and rely
on the link to end a session whose request came back as a transport 401; the chip's
`useCurrentUser` reads without Apollo, so its `currentUserSource` ends the session itself on a
transport 401 through the outlet `session.end(token)`, with the same current-token check. A
GraphQL `Access Denied.` error (`access_denied`) does not reach the link, and neither reader ends
the session on it. The settings Transformer has no mapping for it, so the settings page settles it
as `rejected` and shows its failure state while the token stays. The chip's
`CurrentUserResponseParser` reads it as `unavailable`, so `currentUserSource` returns `unavailable`
and the chip keeps the name it already shows (FR-5.3).

**Revised in PR #416.** With the refresh token held in memory, a `401` first asks the outlet's
`session.rejected(token)` for a refresh instead of ending the session at once, and the outlet
session's `end(token)` became `rejected(token)`; the current-token check is unchanged. Only a
refused refresh ends the session (see "Renewal on a `401`").

The link receives its six collaborators as one `SessionLinkDeps` value
(`AUTH_TOKENS.SessionLinkDeps`): the store, `CLEARED_AUTH_STATE` itself rather than a copy, the
sandbox demo session, `ObservabilityService`, the error transformer and the session renewal
(`session.rejected(token)`), because a constructor may
take three arguments under `make lint-metrics`. `ProtectedRoute`, which now remembers that it saw a
token, then shows the `session_ended` notice on `/sign-in`, in its own neutral info tone. #315's
`RequestPasswordReset` and `ConfirmPasswordReset` are anonymous, so a reset link opened while
signed in never ends the session.

**Rejected.** Ending a session on a GraphQL error or on another status (a validation failure is
not a dead session); a per-feature 401 rule (every feature would repeat it); the green success
check for the notice (it is not a success); a sign-out class shared by `logout()` and the link
(a new `*Handler` module singleton, which the board rules out); injecting the render-path
`authActions` (the container would import the auth composition root that lazily imports the
container, a cycle dependency-cruiser's `no-circular` rejects), so `logout()` and the link each
run the three steps against the same `CLEARED_AUTH_STATE`.

### Two-factor authentication has its own page

**Context.** Figma `72:4846` draws the 2FA code entry as a standalone page.

**Decision.** That challenge is #331's own public route, not part of `/settings`. The settings
grid keeps only a slot for the 2FA settings card of Figma `313:10242`, and a one-child grid keeps
the profile card's width.

**Rejected.** Rendering the challenge inside `/settings` (the user is not signed in yet).

### Notifications: one port, the bell notice, a bell on every page (issue #391)

**Context.** The name, the e-mail and the password are saved separately and each can succeed, fail
or be rejected on its own, and a confirmation that disappears can be missed. The team lead
reported that the first version, a toast, "is not clearly seen", and the measurements agreed: its
pale success surface `#E8F4EF` separated from the page `#FBFBFB` by 1.09:1 (the error surface by
1.10:1), with no border, shadow or motion, and at 1440 × 900 it appeared about 555 px from the Save
just pressed
(`specs/notification-visibility-variants/planning-artifacts/prd-notification-visibility-variants-2026-11-11.md`,
"Measured pair" table, from research §2.1). Three variants of the transient surface were built
behind a temporary runtime setting and compared: an elevated toast stack (A), an inline status
below the Save that sent the outcome (B) and a merged card under the header bell (C).

**Decision.** The bell variant (C) won (owner decision 2026-11-23). Outcomes are raised through the
notifications port, `useNotifications()` in `src/hooks/`, over the container-free outlet store in
`src/lib/notifications/`, and a page never names a renderer. The outcome shows in the merged card
under the header bell (`BellOutcomeNotice`, chunk `notifications-notice`), and opening the bell
hides it. The card's edge is neutral for every kind: `border.strong` (`#80878A`), 3.65:1 on white
and 3.53:1 on the page `#FBFBFB`, above the 3:1 floor modelled on WCAG 1.4.11 and pinned by
`tests/unit/components/ui-bell-notice/styles.test.ts` and
`tests/e2e/modules/user/features/notifications/bell-notice-edge.spec.ts`. Only the status icon
keeps its colour (`success.text` `#2E7D32`, `error.main` `#DC3939`), and its shape differs per
kind, so the status never rests on colour alone.

The outlet's two always-mounted regions (polite for success texts, assertive for error texts)
announce each outcome, no outcome has a timer, at most three are shown, and the notifications
feature (`features/notifications/`) records every outcome and shows the enabled bell, its unread
badge and the history panel with mark-all-read on every protected page (owner decision
2026-11-12). A field error is still shown on its field, never as a notification.

**Removal plan.** Carried out on 2026-11-23: one follow-up removed the two losing renderers, their
stories, tests and baselines, the comparison sheet, and the temporary setting with its compose and
`.env.example` entries and its docs rows. It kept the enabled bell, the badge, the count
description, the history panel and mark-all-read, the repository's four operations of that day (a
fifth, `claim`, follows PRD item 57), the seed, the notifications shell slot, the broadcast events,
the feature, and the merged card with its chunk.

**Rejected.** A timer (a confirmation could be lost before it is read); a toast per field error
(the user would fix the wrong place); a toned edge on the card (the owner wants the notice
neutral, and the icon already carries the status).

### The settings copy is a lazy catalog

**Context.** `src/i18n.js` imports the merged catalog into the eager `index.js` that `/sign-in`
downloads, and its mobile Lighthouse budget has no headroom.

**Decision.** `settings/i18n` is listed in `config/i18n-catalog-policy.json` and registered
when the route module evaluates, by the mechanism #315 introduced. The rule list's
`password_policy.*` keys leave the recovery catalog for a catalog the shared
`UIPasswordPolicyRules` component owns, so a key resolves wherever the component renders, and the
close label `ui_notification.close` is a lazy catalog `components/ui-notification-content`
owns, since only the bell notice uses it. Every lazy catalog registers through one container-free
`lazyCatalogLoader` (`src/lib/locale-catalog`) that takes the owner's JSON as a named
`LocaleCatalogPair`, so the owner keeps its static import and a new catalog adds no class.

**Rejected.** The eager merged catalog (it grows `index.js` on `/sign-in`); reusing #315's lazy
recovery keys outside their owners (they would render raw); one loader class and module singleton
per catalog (three byte-identical copies, and #331 would add a fourth).

### Field-error contrast is fixed at the source

**Context.** `MuiFormHelperText` error text uses `paletteColors.error.main` (`#DC3939`), about
4.48:1 on white at 14 px, below WCAG 1.4.3.

**Decision.** A new token, `paletteColors.error.text`, colours the field-error text and the
`UIForm` error banner app-wide. It is `#D63333` (about 4.79:1), the value #315 chose for the banner
to stay close to the Figma red; it was `#C62828` (5.62:1) until the product owner unified the two
on 2026-11-02; borders and the banner's focus outline
keep `error.main`. The resend control uses a token that already
passes (`linkText` `#0074B5`, 5.04:1); the greeting keeps the Figma grey under its own entry, below.

**Rejected.** A new contrast exception for the field errors (the defect is fixable at the token);
darkening `error.main` itself (it would change every border and icon that meets 3:1 today).

### The settings greeting keeps the Figma grey

**Context.** The Figma frames of section `6242:41691` draw "Вітаємо!" in the grey `#969B9D`, about
2.81:1 on white, below WCAG 1.4.3; the plan (PRD FR-26, architecture §5.10) proposed `#57595B`
(7.03:1) at the source, as the field errors are fixed above.

**Decision.** The product owner kept the Figma token (2026-10-21). `#settings-greeting` carries a
scoped `color-contrast` exception in `tests/utils/a11y/axe-config.ts`, matched by that selector,
tracked with the other palette debt in [issue #276](https://github.com/VilnaCRM-Org/crm/issues/276)
and deleted when it closes; the name beside the greeting stays `#1A1C1E`.

**Rejected.** `#57595B` at the source (the page would stop matching the frames); an unscoped
exception (the gate accepts one rule, one selector, a reason and a tracking issue per entry).

### The local mock is a stateless happy path

**Context.** The local Apollo mock is for development, and the browser lanes cannot reach it.

**Decision.** `meUser`, `updateUser`, `setPasswordUser`, `resendEmailToUser` and
`removeAvatarUser` answer from one seeded user (`docker/apollo-server/lib/profile-resolvers.ts`),
with the owner check and the few rows the contracts guide lists under "Current-user mock rows".
Every other error shape — the transport 401, the taken e-mail, 429, 5xx, the time-out — lives in
msw and `page.route`.

**Rejected.** A stateful mock that models 401, 429, 5xx and the time-out (it would be a second,
untested implementation of the backend).

### Upstream requests of the settings page

The page depended on user-service for the items below, filed as issues. Every one is resolved:
G1–G6 and G8 shipped by `v2.9.2`, which crm pins and uses (#416), and G7 was closed as a duplicate
of the open limiter issue [#469](https://github.com/VilnaCRM-Org/user-service/issues/469). The page
is tracked in [crm #330](https://github.com/VilnaCRM-Org/crm/issues/330).

- **G1** — release `main`'s authentication surface:
  [user-service #513](https://github.com/VilnaCRM-Org/user-service/issues/513). Shipped; the
  exposure under "No feature flag for the settings page" is gone.
- **G2** — a `me` query for the signed-in user:
  [#515](https://github.com/VilnaCRM-Org/user-service/issues/515). Shipped as `meUser`.
- **G3** — the caller's own unchanged e-mail is rejected as already taken:
  [#516](https://github.com/VilnaCRM-Org/user-service/issues/516). Fixed.
- **G4** — profile changes without the current password, and OAuth users:
  [#518](https://github.com/VilnaCRM-Org/user-service/issues/518), with the password-policy
  mismatch in [#517](https://github.com/VilnaCRM-Org/user-service/issues/517). Shipped; the page
  sends no password for a rename or an e-mail change and sets a first password through
  `setPasswordUser`.
- **G5** — avatar field, upload and storage:
  [#519](https://github.com/VilnaCRM-Org/user-service/issues/519). Shipped; see "Profile photo"
  below.
- **G6** — signed-in social link, list and unlink:
  [#520](https://github.com/VilnaCRM-Org/user-service/issues/520). Shipped in `v2.9.0`.
- **G7** — GraphQL `updateUser` and `deleteUser` bypass the rate limiters:
  [#521](https://github.com/VilnaCRM-Org/user-service/issues/521). Closed as a duplicate of #469.
- **G8** — a machine-readable `extensions.code` on domain errors:
  [#522](https://github.com/VilnaCRM-Org/user-service/issues/522). Shipped in `v2.9.2`; the
  client reads it (#416).

[#514](https://github.com/VilnaCRM-Org/user-service/issues/514) (CORS headers for `X-Request-Id`
and `X-Correlation-Id`) was the production blocker for every GraphQL call from the SPA; it has
shipped upstream. The page,
its shared pieces and its layer stack are described in the
[settings feature README](features/settings/README.md).

### Profile photo: REST upload, GraphQL removal, a per-user override for the chip

**Context.** user-service v2.9.2 accepts a profile photo only as `multipart/form-data` on
`POST /api/users/{id}/avatar` (no GraphQL upload), removes it both over REST
(`DELETE /api/users/{id}/avatar`) and over GraphQL (`removeAvatarUser`), and answers `avatarUrl`
on its own `GET /api/avatars/{key}`, or on the public host of its photo bucket in test and prod
(PR #416, story S8). The header reads the photo from the
loaded profile, but the app-shell chip reads the signed-in user through its own container-free
`currentUserSource`, so a change adopted by the page does not reach it.

**Decision.** The upload goes over REST through `HttpsClient` (`RestAvatarRepository`), with
`retry: false`, and the removal over GraphQL (`GraphQLProfileRepository.removeAvatar`), the same
client every other profile write uses. After a change the page adopts the URL into its profile
and writes a zustand override keyed by the user id; `useCurrentUser` lays it over the chip's
identity only while the ids match, so a photo never shows on another account after a sign-out and
sign-in, and `resetClientStores` clears it. The CSP `img-src` admits the API origin and the
optional `APP_CONFIG_AVATAR_ORIGIN` (see `SECURITY.md`).

**Rejected.** Re-reading the chip identity after a change (an extra request per change, and on the
local stack the Apollo mock and Mockoon keep separate state, so it would read the old photo back);
removal over REST (a second transport for a write GraphQL already offers); retrying the upload (a
create-like write, the same rule as `RegistrationAPI`).

## Two-factor authentication decisions

The durable decisions of two-factor authentication
([issue #331](https://github.com/VilnaCRM-Org/crm/issues/331)). They live here rather than in an
ADR by the maintainer's decision, and each one states its context, the decision and the options
it rejected. The full design is
[the two-factor architecture](../../../specs/two-factor-authentication/planning-artifacts/architecture-two-factor-authentication-2026-10-06.md).
What [Password recovery decisions](#password-recovery-decisions) and
[User Settings decisions](#user-settings-decisions) already record — the board's layers, the
container-free provider loader, `UserServiceErrorTransformer`, the pending-schema mechanism, the
session link and the `/settings` page — is referenced below, not repeated.

### GraphQL-only sign-in, with the REST login removed

**Context.** Sign-in was a REST placeholder that posted to the create-user endpoint and could not
express a second step. user-service implemented `signInUser` and the 2FA mutations over GraphQL on
`main` only, the then pinned `v2.8.0` had none of them, and the user's rule is that every
user-service operation goes through a GraphQL repository.

**Decision.** `useSignInSubmit` writes the loading state, then loads `SignInSubmitProcessor`
(`@auth/utils/sign-in-submit-processor`) behind a `ChunkRetryLoader`, so the processor and
`AUTH_TOKENS` reach the browser on the first submit rather than with the `/sign-in` form chunk
(the mobile Lighthouse script budget). The hook builds that loader once per mount, inside its
`useState` initializer, so the only module-level instance on this path is the processor's own
singleton in its lazily loaded chunk, the one exception the owner accepted on 2026-11-10. The
processor resolves `GraphQLSignInProvider` through the container-free `AuthProviderLoader`, writes
the result to `useAuthStore` and records the security signal; a processor or provider that cannot
load leaves the retryable load error. `useRecoveryRun` loads `AUTH_TOKENS` for the two
password-recovery pages through a `ChunkRetryLoader` it also builds once per mount in a `useState`
initializer. The provider calls the transport-only
`GraphQLSignInRepository` and translates through `GraphQLSignInTransformer` and
`UserServiceErrorTransformer`. The REST login client, its API config, its response mapper and
`AuthRepositoryImpl.login` are deleted; registration (`createUser`) is unchanged. Production
sign-in had no backend until a release carried `signInUser`; the pinned `v2.9.2` does, and
sign-in, the 2FA challenge and the session refresh run against it.

**Rejected.** Keeping the REST placeholder behind a flag-selected sign-in Strategy (a Strategy over
a placeholder with no working backend); waiting for the user-service release before building
(it blocks on an unscheduled tag).

### The sign-in failure card

The result card reads its text from the failure reason of the `AuthError`
(`invalid_credentials`, `locked`, `rate_limited`, `transient`), never from the upstream message,
so two different 401 answers render the same card. `LoginSubmitter.retryable` mirrors
`AuthError.retryable`, which only `transient` sets, and the card offers "Спробувати ще раз" only
then; "Назад" is always there. When a retry settles with a reason that offers no Retry, the
focused button leaves the card, so the heading takes focus back and the alert announces the new
text.

**Open design decision.** The card's contained button (white on the brand `#1EAEFF`, 2.45:1) and
the outlined one match no `A11Y_EXCEPTIONS` entry, and no browser axe scan opens this card, so the
`color-contrast` rule is not exercised for it. A scan needs a scoped exception under issue #276,
which is the owner's call; none was added here.

### The challenge page against Figma (frames 72:4846, 72:4882, 72:4918)

The page follows the three frames and the owner decisions of 2026-11-04: the shared card with
"Назад" in the Figma grey `#969B9D`, the title, the Figma subtitle "Перевірте додаток Google
Authenticator" and a row of six cells above "Підтвердити". The cells keep the frames' states: a
`#E1E7EA` rest border, a visible `#D0D4D8` placeholder digit, and a focused cell marked by a soft
shadow and the caret with no outline. Focus lands on the first cell on arrival, and the sixth
digit submits the code by itself. From the `md` breakpoint to just below `xl` the cells copy the
1024 frame: a sixth of the content box less the 8 px gaps (about 86 px wide) and 130 px tall, as
the FR-14 supersession of 2026-11-04 requires. From `xl` up they are 64 × 86 px with an 8 px gap,
and below `md` at most 49 × 64 px with a 4 px gap, so the phone card keeps the sign-in card's
width.

The title wraps instead of holding one line (2026-11-16, gate finding under WCAG 1.4.12 and
1.4.10). The frames draw it on one line, but their string is the shorter misspelled "Двухфакторна
аунтефікація"; the shipped "Двофакторна автентифікація" already ran past its box at 375 px and at
1440 px under the old `nowrap`, and user text spacing pushed it off the card. The heading now uses
`text-wrap: balance` with `overflow-wrap: break-word`, so it takes two balanced lines at 375 px and
from 1440 px up and stays on one line where it fits; a text-spacing spec pins it.

The contrast and focus-indicator gaps these states leave, the "Назад" exception and the WCAG 3.2.2
gap of the auto-submit are recorded, with their owner decisions, in
[`docs/accessibility/acceptance-standard.md`](../../../docs/accessibility/acceptance-standard.md).

- **No e-mail copy (D1).** The frames carry an e-mail wording and a "Надіслати код ще раз" row
  with a `00:34` countdown; the page has no e-mail, resend row or countdown.
- **Recovery mode (D12).** No frame draws it. It is one labelled field with the `XXXX-XXXX` helper,
  no placeholder, the strong grey `#80878A` border and the shared invalid state, and a
  `UILinkButton` toggle in the form footer. Design owns the final look.

**Superseded plan (2026-10-27).** The first cut used the authenticator copy from the PRD in place
of the Figma subtitle, an `#80878A` cell border with the shared two-colour focus ring, a hidden
placeholder and an explicit submit only. The owner decisions of 2026-11-04 replaced all four.

### The pending file lives in #315's mechanism

**Context.** No user-service tag declares the six operations, and the pinned schema is what
codegen and the local mock read.

**Decision.** `src/api/contracts/pending/two-factor-authentication.graphql` opens with
`# pending-against: v2.8.0` and holds one `extend type Mutation`, the input, payload and
payload-data types in the upstream field order, and `scalar Iterable`, declared once. `codegen.ts`
maps `Iterable` to `unknown`, never `any`, and the stateless mock answers the six operations from
`docker/apollo-server/lib/two-factor-resolvers.ts`. The pin bump deletes the file by hand; there
is no expiry checker.

**Resolved (v2.9.0).** `v2.9.0` declares the six operations and `scalar Iterable`, and the pin bump
to it deleted the pending file. `codegen.ts` still maps `Iterable` to `unknown`, and the mock
resolvers stay.

**Rejected.** A second mechanism for this feature (two ways to extend the schema); hand-written
operation types (they would drift from the contract); a stateful mock (every refusal is exercised
by `page.route` stubs and msw handlers, where CI runs it).

### The token and the pending session stay in memory, in `useAuthStore`

**Context.** A pending session id is a credential for one challenge, and the access token must
not outlive the tab. The auth paint path stays free of tsyringe, Apollo and zod.

**Decision.** `pendingSessionId`, `twoFactorStatus` and `recoveryCodesRemaining` live in the
Zustand store `useAuthStore` beside the token, never inside it, and hooks write them with
`setState`; the store gains no action and no `persist` middleware. A reload, a logout and arrival
on `/sign-in` clear the pending session, and a challenge answer to sign-in clears any token the
store still held, so completing the challenge is always the null-to-token change the post-login
redirect waits for. The refresh token user-service returns with the access token is kept in the
same store, in memory only, and is cleared with it; the id never appears in a URL or in
`history.state`. See
[`docs/state-architecture.md`](../../../docs/state-architecture.md).

**Rejected.** Persisting either value (a stolen tab or a stray log would replay a session);
carrying the id in the URL or router state (it would reach history and referrers); a challenge
actions class on the store (the board draws the hook writing State directly).

### The challenge is a page-guarded public route

**Context.** A sign-in can return a challenge in every environment, so the route must be reachable
wherever sign-in is, yet it must not render without a pending session.

**Decision.** `/sign-in/two-factor` is registered with `guard: 'public'` and no flag. The page
renders only while a pending session id exists in the store; without one — a typed URL, a reload,
a new tab or Forward — it replaces itself with `/sign-in`, with no notice and no request. A
completed challenge calls the same `postLogin.proceed()` as a password sign-in, and the redirect
target never lands on the challenge itself.

**Rejected.** Gating the route behind a flag (a challenge could not complete where the flag is
off); a protected route (the user has no token yet); keeping the challenge across a reload (the
server session lives 300 s and allows five attempts, and the client holds no copy of it).

### The 2FA section lives in `features/settings` and reaches auth state through the outlet context

**Context.** Sibling features may not import each other, yet the section must know whether 2FA is
on and tell the app when that changes.

**Decision.** `TwoFactorSettings` fills the slot of the settings `UserProfile` page and reaches
`TwoFactorSettingsProvider` through React hooks. The known status — `'enabled'`, `'disabled'` or
`'unknown'` — is read and written only through the protected outlet context that `ProtectedRoute`
provides: `signOut`, `twoFactorStatus` and `setTwoFactorStatus`, the last of which calls
`useAuthStore.setState` with an `AuthStatePatch` and nothing else. That context is the only seam
through which a non-auth feature reads or writes auth state; `SignOutContext` stays the pick of
`signOut` that the shell and its user-menu slot receive.

**Rejected.** Importing `useAuthStore` from the settings feature (a feature-to-feature edge that
dependency-cruiser forbids); a status query of its own (`meUser.twoFactorEnabled`, which the
profile read already returns, seeds the same outlet status instead, see "The current user is
`meUser`"); a second store for the status (two sources for one fact).

### No feature flag for the two-factor section

**Context.** The 2FA operations were mocked until a user-service release carried `signInUser` and
the 2FA mutations, and an earlier revision of this work hid the section behind a `twoFactorAuth`
runtime flag, off in production and on in the test stack. The product owner decided not to wait
for the backend, as for the settings page itself.

**Decision.** `UserProfile` always renders `TwoFactorSettings` as the second child of
`SettingsGrid`. No flag is declared, so every environment, the browser lanes included, renders the
section, and the challenge at `/sign-in/two-factor` stays registered everywhere as before.

**Consequence, accepted.** Until that user-service release shipped, a deployment that talked to
the real user-service offered turning 2FA on, turning it off and regenerating the codes against a
backend that could not answer them, so those operations ended in the section's error banner. The
product owner accepted that in production. It is gone: the pinned `v2.9.2` (and `v2.9.0` before
it) answers every 2FA operation. The local dev and test stacks answer them from the Apollo mock.

**Rejected.** A `twoFactorAuth` flag that hides the section (a second page variant to keep
tested, for a section the product owner chose to ship); a flag that selects the sign-in transport
(the decision above removed the choice); a route-level flag on the challenge (see the previous
records).

### 2FA failures are classified by rows appended to the shared transformer

**Context.** user-service answers the 2FA refusals with a status and an English message and no
`extensions.code`, and two 401s on one operation (a wrong code and an expired session) differ only
by their text.

**Decision.** `UserServiceErrorTransformer` gains the reasons `locked`, `invalid_code`,
`expired_session`, `setup_not_initiated`, `already_enabled`, `not_enabled` and `reauth_required`.
A `423` gives `locked`; six exact messages give the others, matched whole, with or without a
status; `twoFactorCode` joins the properties whose violations classify as `violation`. The rows
are appended to the two-step classification above, and every earlier row keeps its result. The
sign-in and settings Data providers map the reason to their own outcome; no hook reads a GraphQL
shape or an English message. `GraphQLSignInTransformer` decides a sign-in answer on its status
before its reason, so every `401` and `422` gives the one invalid-credentials failure whatever its
message (NFR-3), and on completion any `401` that is not `invalid_code` is the expired session
(FR-20).
The input-property step lives in the injected `FieldViolationParser`, split out of the transformer
so the file fits one mutation shard; its rows and order are the transformer's.

**Rejected.** A contains-match on the message (`Invalid two-factor code. Retry` must not classify
as a wrong code); reading `extensions.code` (upstream sends none); a second classifier per feature
(the shape step is shared).

**Superseded (#416).** The six message rows and the sign-in status-before-reason rule are replaced
by the codes of the next record; a `423` still gives `locked`.

### Failures are classified by `extensions.code` first

**Context.** user-service `v2.9.2` (G8, user-service#522) gives every GraphQL error an
upper-case `extensions.code` and an `extensions.status`. Input violations arrive as
`VALIDATION_FAILED` (422) with `extensions.violations: [{ path, message, code? }]`; a taken e-mail
is the violation code `EMAIL_ALREADY_REGISTERED`, or the same code at the top level with the
status 409. A 403 with no code of its own is `FORBIDDEN`, so two different refusals share that
code and differ only by their message.

**Decision.** `UserServiceErrorTransformer` reads the first GraphQL error (or the one carrying a
`token` violation) in this order: `VALIDATION_FAILED` gives `violation` with the field set
`FieldViolationParser` reads from `extensions.violations` (path, plus `taken` for the
`EMAIL_ALREADY_REGISTERED` violation code); a top-level `EMAIL_ALREADY_REGISTERED` gives the same
`violation` with a taken `email`; one data table maps every domain code to a reason (the four
`PASSWORD_RESET_TOKEN_*` codes all give `invalid_reset_token`, which password recovery shows as the
invalid link, never retryable); `FORBIDDEN` with exactly `Access Denied.` gives `access_denied`
and with exactly `Two-factor code required.` gives `two_factor_required`; anything else falls back
to `extensions.status` (401, 422, 423, 429), and an error with neither code nor status is
`unknown`. The two `FORBIDDEN` texts are the only messages read. Settings shows its own notice
for `reauth_required` and for `two_factor_required`; sign-in maps by reason only, so a wrong
password (`UNAUTHORIZED` 401) is still the one invalid-credentials failure. The local Apollo mock,
msw and the Playwright stubs send these shapes.

**Rejected.** Keeping the message rows as a fallback (two sources of truth for one failure); a
`refused` reason for an uncoded message (`v2.9.2` sends no such error); matching `FORBIDDEN` by
code alone (it would show a 2FA prompt for any denied access).

### The QR encoder is `qrcode-generator`, drawn as SVG in the settings chunk

**Context.** user-service returns an `otpauthUri` and the raw `secret`, never an image. The
secret must not leave the browser, and the content security policy allows only same-origin
images, `data:` and the profile-photo origins.

**Decision.** `qrcode-generator` (MIT, pinned exactly) encodes the URI at error correction `M`.
`qr-code-image.tsx` is the only file that imports it; it reads the module matrix and draws one
`<svg role="img">` path on a white quiet zone of four modules, with no `dangerouslySetInnerHTML`,
no `data:` URI, no network and no `eval`. The encoder is loaded with the settings chunk, never
the eager entry or the auth chunks. A decoder (`jsqr`, Apache-2.0) is a `devDependency` used only
by a round-trip test that decodes the drawn path back to the exact URI.

**Rejected.** A QR image service (it would send the secret to a third party); a canvas or
`data:` image (a second rendering path outside the security headers' review); hand-rolling the
encoder (an untested numeric core).

**Built in Story 3.1.** `QrCodeImage` takes a `value` and a `label` (`QrCodeImageProps`), merges
each row's runs of dark modules into one subpath and caps its width at 200 px; the Figma size is
measured where Story 3.4 composes it. `useCopyToClipboard` publishes `ClipboardCopy` (`status`
`idle` / `copied` / `failed` and `copy({ text, fallbackTarget })`): it writes through
`navigator.clipboard.writeText`, and when the API is missing (an insecure origin) or rejects it
selects the target's contents and reports `failed`, never moving focus.
`tests/unit/tooling/qr-code-containment.test.ts` pins that `qrcode-generator` has one importer
and that nothing outside the settings feature imports the image or the hook.

### The 2FA settings path is a Data provider, a Transformer and a transport-only Repository

**Context.** The four settings mutations carry secrets: the setup answer holds the TOTP secret
and the otpauth URI, confirm and regenerate hold the recovery codes. None of them may reach the
Apollo cache, a log or a type that is not named.

**Decision.** `TwoFactorSettingsProvider` (`settings/data-providers/`) takes exactly three
collaborators: `GraphQLTwoFactorSettingsRepository`, `GraphQLTwoFactorSettingsTransformer` and the
shared `UserServiceErrorTransformer`. Each of its four methods resolves a
`TwoFactorSettingsOutcome`: `changed` with a `TwoFactorSettingsEntity`, or `failed` with one of ten
reasons. The repository only sends: one uncached `mutate` per call with a fresh `clientMutationId`,
the caller's signal and, for confirm and disable, the `TwoFactorDto` code; an already aborted signal
throws an `AbortError` before Apollo is called. The transformer holds the failure table as
module-level data and narrows each answer through the zod schemas in
`settings/utils/response-schemas.ts`, so a recovery code list that is not an array of strings is a
`server` failure. The documents select only `otpauthUri` and `secret`, `recoveryCodes`, or
`success`. The provider records no security signal; `session_ended` covers a transport 401, and the
session link has already ended the session by then. "Access Denied." is `forbidden` since issue #417:
the section shows a banner that names the missing access, without a retry.

**Code fact (2026-10-27).** The settings feature gains `data-providers/index.ts`, which default
exports the profile provider and names the 2FA one. `repositories/` and `transformers/` already had
such barrels, and the 2FA provider's file name is too long to import on one line under the 100
column limit, which prettier cannot wrap for a single specifier.

### The 2FA section is coordinated by hooks that hold the secrets in React state

**Context.** The settings section turns 2FA on, off and regenerates its recovery codes. The TOTP
secret, the otpauth URI and the recovery codes must live only as long as the view that shows them.

**Decision.** `useTwoFactorSettings` resolves the provider with `useService`, reads
`twoFactorStatus` and `setTwoFactorStatus` from the outlet context, builds one
`TwoFactorCodeNormalizer` per mount and composes `useTwoFactorSetup`, `useTwoFactorDisable` and
`useRecoveryCodesRegenerate`. Nothing is sent on mount. Each operation is a `TwoFactorOperationPlan`:
typed module-level data naming the view after a changed outcome, the status to record and one row
per expected failure. `useTwoFactorSettle` applies a plan; a failure with no row becomes the
`rate_limited` or `forbidden` banner or the Retry-able `transient` one, and `session_ended`
publishes nothing and calls neither `recordStatus` nor a sign-out, because the session link has
ended the session and the
`ProtectedRoute` redirect unmounts the section. `useSettledSubmit` and `useCodeSubmit` wrap
`useAbortableSubmit` with the settle step and the code normalisation (six digits to confirm, six
digits or `XXXX-XXXX` to disable). Retry keeps no captured input: the banner action clicks the
form's own submit through `useSubmitRetry`, so react-hook-form validates and the normaliser reads
the field as it is now, and a submit that is disabled while a request runs cannot send twice. The
same holds for the sign-in challenge. Each banner failure bumps `bannerOccurrence`, which `UIForm`
keys its banner by, so a second failure in a row mounts a fresh banner that takes focus and is
announced again; offline, the Retry action is `aria-disabled` and described by the offline
notice. `useTwoFactorTransition` keeps the
entity and the view state, and reconciles every transition: the URI and key survive only in the
`setup` view, the recovery codes only in `codes`, and the status follows the view, so "Готово", a
stale setup and unmount all leave an entity with `null` secrets. Until the first transition is
applied it also follows the outlet status, so a `twoFactorEnabled` that `useTwoFactorSeed` records
after the profile read turns the off card on (or back off); once the user has started an action
on the card, a later status no longer replaces the view.

### The 2FA card against the Figma frames

The card's frames, measurements and deliberate differences (the "Налаштуйте 2FA" and "2FA
підключено" headers with the logo, the step badges, the info tooltip, the second key chip, the
kept start view and the confirmation below step 3) are recorded in one place, "The two-factor
card" in [`src/modules/user/features/settings/README.md`](features/settings/README.md). The
first cut recorded here on 2026-10-27 (no logo, no tooltip, one key chip and an added `h2`) was
replaced by that card and is not repeated.

### The codes view and the status headings

The codes view is a `UIForm` whose submit is "Готово". It shows the eight codes as a list of
monospaced chips (`#1A1C1E` on `#EAECEE`, tabular figures; no frame draws the codes view, FR-30),
an outlined "Скопіювати коди" button that copies them newline-separated through
`useCopyToClipboard`, and a `UICheckbox` "Я зберіг(-ла) коди в надійному місці". While the box is
unticked the form passes `submitBlockedReason`, so "Готово" stays focusable, is `aria-disabled`
and described by the reason, and sends nothing; the ticked state is local to the view, and the
view that replaces it holds no code. Leaving the page drops the codes with the hooks' state, so a
return to Settings shows the on view. Each result has one focused heading, the only
announcement: in the on view the card heading, "2FA підключено" or, after a conflict, "Двофакторну
автентифікацію вже ввімкнено."; in the off view a level-3 status heading, "Налаштування
застаріло. Почніть знову.", "Двофакторну автентифікацію вимкнено." or "вже вимкнено.". The card
itself is described in "The two-factor card" in
[`src/modules/user/features/settings/README.md`](features/settings/README.md).

### Turning 2FA off and regenerating the codes

**Figma.** The three frames (313:10242, 313:10480, 313:10606) draw only the setup card; they hold no
on view, no disable or regenerate confirmation and no re-authentication message, so these views are
built from the story copy and the card's tokens, and no state is invented beyond it.

**Behaviour.** The on view keeps its status heading and adds two kit outlined pills
(`UIButton variant="outlinedPill"`), "Вимкнути" and "Створити нові резервні коди" (border
`#80878A`, text `#1B2327`). Each opens a `UIForm` confirmation
with a focused level-3 title, "Скасувати" in the form's footer, and the banners of the other views.
The disable form has one labelled "Код підтвердження" text field with no placeholder; it takes six
digits or `XXXX-XXXX` (the hook normalises it) and shows the format or wrong-code text with
`aria-invalid`, described by the helper text, with focus back in the field after every settle.
"Скасувати" or Escape returns to the on view with focus on the button that opened the confirmation:
`usePreviousView` records the view each view came from once per change, and the panel hands it to
the views through `ArrivalContext`, so the plain on view takes focus on its heading only when a
transition (done, setup 409) brought the user there and never on first render. A regenerate refused
for a stale sign-in shows the re-authentication message, focused, with an outlined pill "Увійти
знову" (text `#1A1C1E`, NFR-6) that runs the outlet `signOut` as
`callbacks.signInAgain`; the section never ends a session on its own.

### The low recovery codes notice

**Figma.** There is no frame for the notice, so it takes the settings card tokens (white, 1 px
`#E1E7EA` border, 12 px radius) and the story's colours: the link `#0074B5`, the compact kit pill
(`UIButton variant="outlinedPill" size="small"`) "Закрити сповіщення" with border `#80878A` and
text `#1B2327`, and the shared `2px #404142` focus ring. Every outlined pill of the 2FA surfaces
is that declared `UIButton` variant: its look lives in `src/components/ui-button/theme.ts`, and
the features add layout (the on view's per-breakpoint height and padding, the footer's top
margin) and one type override: the on view's two pills (`actionButton`) set their font per
breakpoint, weight 600 at 18 px on tablet and 500 at 15 px on desktop.

**Behaviour.** A challenge that completed with a recovery code and reported two or fewer remaining
codes leaves that number in the auth store. `ProtectedRoute` reads it through
`useRecoveryCodesBanner` and puts the lazily loaded `RecoveryCodesNotice` into the outlet context as
`banner`; `AppLayout` renders it first inside `<main>`, so a page without one keeps exactly the DOM
it had. The hook builds its loader and the lazy component once per mount in a `useState`
initializer: a `ThemedChunkLoader` over a `ChunkRetryLoader` for the `recovery-codes-notice` chunk
and `muiThemeShellLoader`, behind the non-null `RouteFallback`. No module exports a loader or a
module-level instance (FR-37); a `ProtectedRoute` remount builds a new loader, and the bundler's
module cache serves a chunk that already loaded. With no count the chunk is never requested, and a
chunk that cannot load renders nothing rather than breaking the page. The notice is a polite
`role="status"` region that mounts empty, is filled in an effect and never takes focus; the count
has uk one, few, many and other forms and en one and other forms, and zero reads "Резервні коди
закінчилися". The link goes to `/settings` client-side and, like the button and arriving on
`/settings`, clears the count; sign-out and a reload clear it because the store is memory-only.

### The challenge and notice copy are lazy catalogs

**Context.** The first cut put `two_factor.*` and `recovery_codes_notice.*` in the auth catalog,
so 3,749 B of the minified merged catalog (about 0.9 KB gzip) shipped in the eager `index.js` of
every page, and the CI Lighthouse `resource-summary:script:size` budget failed on `/sign-in`, the
two recovery pages and `/`.

**Decision.** Both are lazy catalogs in `config/i18n-catalog-policy.json`. The challenge copy lives
in `features/auth/routes/two-factor-catalog/i18n` and registers when the `two-factor-challenge`
route module evaluates, before `RecoveryPageLayout` sets the title; its owners are that route, the
`components/two-factor` folder, the two challenge hooks that name its keys and the auth route
contract for `meta.titleKey`. The notice copy lives in `components/recovery-codes-notice/i18n` and
registers when the lazy `recovery-codes-notice` chunk evaluates; its owners are that component
and `use-recovery-notice-message.ts`. The sign-in notices the challenge sends back
(`sign_in.notices.two_factor_expired`, `sign_in.notices.account_locked`) stay in the auth catalog,
because `/sign-in` renders them. Tests use `createTwoFactorLocaleI18n` and
`createCodesNoticeLocaleI18n`; the `performance serving` test pins that no eager module
imports either catalog or a challenge or notice component.

**Rejected.** Keeping the copy eager (it costs every page, including those that never show a
challenge); one catalog for both (the notice renders in the protected shell, the challenge on a
public route, so either owner would pull the other's keys into its chunk).

### The 2FA card in the browser lane

`tests/e2e/modules/user/features/settings/two-factor-settings.spec.ts` drives the card with a seeded
token, with the setup and confirm answers stubbed by `two-factor-settings-responses.ts` (each with a
unit test) and the profile by `stubProfile`. It covers the section's place beside the profile
column, the Authorization header, the busy status, focus on each new heading, the QR image, the
key in groups of four, both clipboard paths, the three confirm outcomes, the recovery codes and
the acknowledgement, Retry that sends exactly one more request, the shared
`2px #404142` focus ring and the pin cells inside the card at 320, 360, 600, 767, 768 and 1024 px.
`expectNoSecrets` runs after the steps that hold a secret. Playwright and the production stack are
CI-only, so this spec ran nowhere in the local loop. `two-factor-manage.spec.ts` does the same for
turning 2FA off and regenerating the codes, and also drives the re-authentication sign-in back to
`/settings`. The same applies to the bundle-size report that
must show `qrcode-generator` only in the `settings` chunk: the PR comment is the evidence, and a
sighting in the eager entry, an auth chunk or the deferred DI chunk is a defect to fix, not a budget
to raise.

### `UIForm` explains a submit that cannot be pressed yet

**Context.** The recovery codes view of Story 3.4 must not let "Готово" send before the user
confirms they saved the codes, but a natively disabled button leaves keyboard and screen reader
users without the reason, because it drops out of the tab order.

**Decision.** `UIForm` takes a scalar `submitBlockedReason`. While it is set, the submit is
`aria-disabled="true"` instead of `disabled`, keeps its contained style and stays focusable; the
form refuses the submit event, so click, Enter and Space call neither `onSubmit` nor validation;
and the reason shows under the button in `#404142`, its id appended to `aria-describedby` after the
offline notice id. A native disabled state wins: offline, `isSubmitDisabled` and submitting hide
the reason and set `disabled`. Without the prop every existing form renders as before. The wiring
sits in `use-form-submission.ts` and `use-submit-block.ts`, each with its own test.

### `UIPinInput` adopts the toolkit pin input with the Figma states

**Context.** The code is six digits typed or pasted. The toolkit's `UiPinInput` supplies the cells,
paste handling and per-cell navigation.

**Decision.** `src/components/ui-pin-input/` is the only file importing
`@vilnacrm/ui-toolkit/ui-pin-input`. It sets the Figma states on the owner's decision of
2026-11-04: the `#E1E7EA` rest border, `#D0D4D8` on hover, the error red on an invalid cell, no
outline on focus (the toolkit's soft shadow and the caret mark the focused cell), and the toolkit's
`placeholder="0"` left visible in `#D0D4D8`. It sets the cell gap and size per breakpoint (8 px
and at most 64 × 86 px from `md`; 4 px and at most 49 × 64 px below it), takes the group label and
a per-cell label from the caller, and focuses the first empty cell (the first cell on arrival)
when the form asks for focus. It adds no live region: one element carries the error message.
`docs/ui-toolkit.md` lists the overrides, and the SC 1.4.11 gaps of the rest border and the focused
cell are recorded in
[`docs/accessibility/acceptance-standard.md`](../../../docs/accessibility/acceptance-standard.md).

**Rejected.** Forking the toolkit component (it would stop tracking the pin); six separate text
inputs (no paste handling); an `sx` breakpoint key for the sizes (the project's `md` comes from
`breakpointsTheme`, not the MUI default).

**Superseded plan (2026-10-27).** The first cut overrode the rest border with `#80878A`, painted
the shared `2px solid #404142` focus ring and hid the placeholder; the owner decisions of 2026-11-04
replaced those three overrides with the Figma states above.

### Both surfaces are scanned and tabbed in every state

**Context.** The challenge and the settings card each have several states that only differ by
what a screen reader announces and where Tab goes, and the route scan alone sees one of them.

**Decision.** Four Playwright specs under `tests/e2e/a11y/` cover them in all three desktop
engines: `two-factor-challenge-states` and `two-factor-settings-states` run the allowlisted axe
scan plus the no-positive-`tabindex` check (`expectCleanScan`) on every state, and
`two-factor-challenge-keyboard` and `two-factor-settings-keyboard` walk the tab order with
`expectTabOrder`, then check Enter, Space, Escape, the focus target of each change and the
colours with `toHaveCSS`. `A11Y_EXCEPTIONS` has thirteen entries, and the unit test pins the count;
one of them is the challenge's grey "Назад" (`#969B9D`, 2.81:1), kept on the owner's decision of
2026-11-04 and recorded in
[`docs/accessibility/acceptance-standard.md`](../../../docs/accessibility/acceptance-standard.md),
with the pin cells' contrast and focus gaps and the auto-submit's WCAG 3.2.2 gap, which no axe
rule tests. The keyboard specs start from the heading that holds focus after the
transition; the challenge climbs with Shift+Tab to reach back-to-main, and the off view starts
from a click on the section heading. The
2FA card paints its buttons and focusable headings with the shared `focusVisibleRing`
(`src/styles/focus-ring.ts`), `2px solid #404142`, offset 2 px, as NFR-9 and the architecture's
"Focus ring" require; the challenge's own controls keep `#404142` and the mode toggle `#0074B5`,
and a focused pin cell draws no outline (the keyboard spec pins `outline-style: none`). Amended
2026-11-11: until then the card reused #330's settings ring, `2px solid #1A1C1E`, which no owner
decision recorded, and the specs pinned that colour. #330's profile forms keep it.
Until 2026-11-04 the pin cells also carried the `#404142` ring and
the scan kept ten exceptions.

**Not done here.** The NVDA and VoiceOver pass (group name, cell names, one error, whether the
hidden `placeholder="0"` is read) needs a person with both screen readers; its evidence is
listed for Follow-up 5.7, and the specs above do not stand in for it.

### Both surfaces have a touch lane

**Context.** The cells, the toggle and the confirmation controls are new tap targets whose size
and layout only a device context measures.

**Decision.** `tests/e2e/mobile/two-factor-challenge-touch.spec.ts` and
`two-factor-settings-touch.spec.ts` run on `mobile-chrome` and `mobile-safari` against GraphQL
stubs per `operationName`. Sign-in, the challenge in both modes, enrolment, turning 2FA off and
regenerating the codes finish with `tap()`; the code is typed with the keyboard after the first
cell is tapped, as a phone keyboard would. They pin 44 CSS px for the cells, the fields and every
submit, 24 CSS px for "Назад", the mode toggle, the copy buttons and the checkbox, no horizontal
overflow at 320, 390 and 412 px, every setup or challenge cell inside its card's content box at 320,
360, 600 and 767 px, and a submit that stays in view when the layout viewport shrinks to keyboard
height. The reduced-motion check pins what the feature itself declares: the card, the section and
the heading carry no `transition-duration` or `animation-name`, and the page's `scroll-behavior`
is not `smooth`; MUI's own button transitions are the toolkit's and are not measured.

### The visual baselines come from CI

**Context.** Baselines recorded on a laptop differ from the pinned Playwright image by font
hinting and sub-pixel rasterisation, so a local run would fail the first CI run.

**Decision.** `tests/visual/visual-comparison.two-factor.spec.ts` and
`tests/visual/mobile/two-factor.spec.ts` are committed without images. The first CI `visual
tests` run on the branch fails on the missing baselines and uploads the actual screenshots as an
artifact; those files, copied unchanged into the matching `-snapshots` folders, are the baselines.
Existing baselines change too, by the owner decisions of 2026-11-05 (2FA PRD, NFR-15): the
`/settings` page around the section, home and the shell baselines are re-recorded with #377,
because the profile card splits into three forms and the sidebar shows from 768 px with a
full-screen drawer below it; and the recovery-code baselines change because the code chips use a
monospace font (FR-30). They are re-recorded from the CI artifact the same way.
The desktop spec records the challenge in authenticator mode and the
settings off state on the full 13-size matrix, and recovery mode, the wrong-code error, setup with
the fixed secret and QR, the recovery codes, on, the disable confirmation, re-authentication,
`/sign-in` with the expired notice and `/` with the low-codes notice at desktop, tablet and mobile
sizes. The mobile spec records the challenge and the settings off state on both device projects.
Each test asserts the expected heading before the snapshot's `waitForStableDom` runs, so a redirect
or a not-found page is never recorded in its place.

## Enforcement

`make lint` runs all three gates; fix a violation by routing through the
barrel, never with a suppression.

- **dependency-cruiser** `no-module-internal-imports` — outside-module code may
  reach a module only through its `index`.
- **dependency-cruiser** `no-feature-internal-imports` — module-level
  `store` / `types` / `lib` / `hooks` / `utils` / `config` may reach a feature
  only through its `index` (except the module DI composition root
  `config/di.ts`, which wires the feature's internals — issue #109).
- **ESLint** `no-restricted-imports` — a fast in-editor signal that blocks deep
  imports under `@/modules/*/*` and `@auth/*/*` from outside the boundary.

dependency-cruiser is the authoritative graph-level gate; ESLint is the fast
signal. Neither may be weakened to pass.

## Adding a compliant module or feature

Generate it — `make new-module name=<m> feature=<f>` (or `make new-feature
module=<m> feature=<f>`) emits the folders, barrels, DI wiring, i18n pair and
test skeletons already compliant with every gate. The folder law and the full
file list live in [`docs/scaffolding.md`](../../../docs/scaffolding.md).

The barrel rules the generator follows, and that you must keep following as the
module grows:

1. Keep the barrel(s): `src/modules/<m>/index.ts` (module) and the feature entry
   `src/modules/<m>/features/<f>/index.*`. This feature uses a re-export barrel
   (`index.ts`); a generated feature ships an entry component (`index.tsx`) that
   the route contract lazy-loads. Either way it is the **only** path in, so expose
   only what must cross the boundary — if you are unsure, it is private.
2. Keep the barrel lean and one-way (module `index` → feature internals) so
   `no-circular` stays green. Export a service's **type** and DI-wire its class
   when only the type crosses the boundary.
3. Import across the boundary through the barrel. For a deeply nested feature,
   add a bare alias like `@auth` in `tsconfig.paths.json`, `jest.config.ts`,
   and `rsbuild.config.ts`.
4. Run `make lint-deps` and iterate until green. Never weaken a rule.

## Social sign-in decisions

The Google, GitHub, Facebook and Twitter/X buttons sign in through user-service's REST flow,
`GET /api/auth/social/{provider}` and `GET /api/auth/social/{provider}/callback` (v2.9.2; planning
in `specs/social-sign-in/`, transport in [ADR-006](../../../docs/adr/006-social-sign-in-over-rest.md)).

- **Flow.** A button opens `/auth/callback/:provider` with `{ socialStart: true }`; the page
  replaces its history entry with user-service's start URL. user-service stores the `state`, sets
  the `HttpOnly` flow-binding cookie and redirects to the provider, which redirects back to the
  same page. The page strips `code`, `state` and `error`, then sends the code to the callback with
  `credentials: 'include'`, so the cookie (not the tab) binds the attempt to the browser.
- **Link flow.** The settings linking popup is marked in its own `sessionStorage`
  (`socialLinkFlowSource`, `src/modules/user/lib/social-link/`) before it leaves for the provider.
  A marked callback replaces itself with user-service's callback URL instead of fetching it, and
  user-service redirects the popup to `/auth/social-link`, the relay of ADR-005.
- **Layers.** `useSocialCallback` (hook) → `SocialSignInProvider` (data provider, resolved through
  `AuthProviderLoader`) → `RestSocialSignInRepository`, with `SocialSignInTransformer` mapping the
  snake_case body to a completion and the problem+json `error_code` to a `SocialSignInErrorKind`
  (`social_identity_unlinked` has its own copy). Like a password sign-in, the provider first signs
  out any earlier session the store still holds, then writes
  `{ ...CLEARED_AUTH_STATE, token, refreshToken, twoFactorStatus: 'disabled' }` and emits
  `signedIn()`.
- **Paint path.** The buttons only add a `sessionStorage` write and an in-app navigation. The
  page and its hooks load with the `social-callback` chunk; the data provider, repository and
  schemas come with the DI container chunk `AuthProviderLoader` loads.
- **Single use.** The callback request runs once per `code`, even under StrictMode, and is
  never retried; "Try again" starts a new round trip and replaces the failed attempt's entry. The
  start marker is spent when the page reads it, so Back to a failed start never starts again.
- **Leaving.** The relay counts the pages that share a request and aborts it once none is left. A
  completion whose page is gone changes no session and reports nothing. One that another sign-in,
  sign-out or 2FA challenge overtook changes no session either, and reports only a refusal.
- **Destination.** The page a protected route sent the user from survives the round trip in
  `sessionStorage` and is validated by `loginRedirectTarget` when saved and when read.
- **2FA.** A `pendingSessionId` answer stores `{ ...CLEARED_AUTH_STATE, pendingSessionId }`, never a
  token, and replace-navigates to `/sign-in/two-factor` (`ROUTE_PATHS.twoFactorChallenge`) with the
  saved destination as `state.from`; the challenge route finishes the sign-in.
