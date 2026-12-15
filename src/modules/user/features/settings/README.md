# Settings feature

The user settings page (issue #330): `/settings`, a protected route registered in every
environment, with no feature flag. A signed-in user reads their profile, changes the name, the
e-mail and the password in three forms, one thing saved at a time, resends the confirmation link
and sees every outcome as a notification (the card under the header bell) or a field error. The
decisions are recorded in `## User Settings decisions` of the [user module README](../../README.md).

## What is here

- `routes/index.ts` — the `user.settings` route contract.
- `routes/user-profile/index.tsx` — `UserProfile`, the page: title, heading, subtitle, grid,
  and the `UINotificationOutlet` that announces its outcomes.
- `components/` — `user-profile-settings` (states), `profile-header`, `profile-form`
  (`ProfileSectionForm`, `SectionFields` with its `EmailField` and `EmailNotes`, `ClearButton`,
  `EmailStatusRow`), `change-password`,
  `settings-grid`, `social-networks`, `two-factor-settings` (the two-factor card, issue #331),
  `qr-code-image` (the setup QR code, drawn as one inline SVG path) and `user-menu` (the
  app-shell chip and menu, issue #362, with its own lazy `user_menu.*` catalog).
- `components/two-factor-settings/` — `TwoFactorSettings` takes the loaded user's
  `twoFactorEnabled` (or `null`), calls `useTwoFactorSettings` with it and hands
  the result to `TwoFactorPanel`, which picks one view from a `Record<TwoFactorSettingsView, …>`
  table: `OffView`, `SetupView`, `CodesView`, `OnView`, `DisableView`, `RegenerateView` and
  `ReauthView`. The pieces they share are the card header and status heading, the setup guide
  (`SetupGuide`, `StepItem`, `ScanStepBody`, `KeyBlock` with its copy button and info tooltip), the
  confirmation form and its code fields, the recovery `CodesBlock` and `SavedCheckbox`, and
  `OnActions`.
- `components/user-menu/user-menu-slot.tsx` — `UserMenuSlot`, the `user-menu` chunk entry. It
  mounts one `UserMenu` for its whole life and owns the identity it shows. It lazy-loads only the
  identity source, `CurrentUserMenu` (chunk `current-user`), which
  renders nothing, calls `useCurrentUser()` and reports the identity through `onIdentity`. The
  Suspense fallback around it renders nothing too, because the loading UI is the name-less chip
  outside the boundary. So the chip, its focus, an open menu with its focused item, the menu id and
  the once-only Sign out survive the chunk arriving: only the chip's name and monogram change. A
  failed chunk is reported once as `app-shell:current-user` and the chip stays name-less.
- The chip's read is container-free, so a protected page never downloads tsyringe, the
  composition root, Apollo or zod for it (mobile Lighthouse script budget on `/`).
  `useCurrentUser` takes the `session` from `ProtectedRoute`'s outlet context
  (`ProtectedSessionContext`) and calls `currentUserSource.read(session, signal)`
  (`utils/current-user-source.ts`). `CurrentUserClient` posts the same `CurrentUser` document the
  profile repository sends (a unit test pins it to the generated `CurrentUserDocument`) to the
  runtime GraphQL URL, falling back to the build-time one, with the Bearer token, `X-Request-Id`,
  `X-Correlation-Id` and the request deadline. `CurrentUserResponseParser` narrows the answer by
  hand and reads `meUser.initials` (the full name), `meUser.id` and `meUser.avatarUrl`; a `null`
  `meUser` is a failed read. A
  transport 401 hands the token to the outlet `session.rejected(token)`: a refreshed session reads
  once more, a refused refresh has ended the session, and a transient one keeps it; like
  `SessionLinkFactory`, only a 401 for the token the store still holds renews; a GraphQL error with
  extension status 401 only resets the chip to pending. Every other failure, a GraphQL
  `Access Denied.` included, keeps the last good name or shows the name-less chip, and is
  captured through `observabilityCore` (`source: 'settings:current-user'`) unless the caller
  aborted the read; a transport 401 is captured only when the renewal did not read again. The
  settings page itself still reads through `ProfileProvider`.
- The chip follows the settings page without a reload. Every profile the page adopts
  (`useUserAdoption.adopt`, after a rename, an e-mail change or a photo change) is published to
  `stores/use-current-user-override-store.ts` as `{ userId, fullName, avatarUrl }`, and every
  publish raises the store's `revision`. `useCurrentUser` notes the revision when its read starts
  and lays the published name and photo over the read's identity only while the publish is newer
  than that read and names the same user, so a rename shows in the chip at once, and a read that
  starts after the publish (the next navigation) replaces it instead of keeping a stale photo URL.
- `components/social-networks/` — `SocialNetworksCard` and `SocialTile`, which draws a linked tile
  with `LinkedTile` unless Storybook hands it one of the two trial renderers (`BadgeLinkedTile` in
  `social-tile-badge.tsx` and `LabelledLinkedTile` in `social-tile-labelled.tsx`, over
  `variant-styles.ts`), all sharing `TileLabel`; see [Linked tile styles](#linked-tile-styles).
  The card, failure and unlink-confirmation styles live in `styles.ts`, the tile and label styles
  in `tile-styles.ts`, and the disabled and forced-colours selectors both share in
  `style-states.ts`.
- `hooks/` — `useProfileLoad`, `useProfileSave`, `useSaveSettle`, `useEmailResend`, `useEmailRow`,
  `useProfileFormRules`, `useProfileFormModel`, `useSettledFocus`, `useSectionReveal`,
  `useCollapseFocus`, `useBlurHold`, `useDisplayName`,
  `useCurrentUser`, `useChipLabel`, `useUserMenu`, `useUserMenuKeys`.
- `hooks/` for social accounts — `useSocialLinks` over `useSocialLinkAttempt`, `useSocialUnlink`,
  `useSocialLinkSettle` and `useSocialBusy`; `useUnlinkConfirmation` asks before an unlink; a tile
  keeps the keyboard through `useTileFocus`.
- `hooks/` for two-factor — the compose hook `useTwoFactorSettings` over `useTwoFactorSeed` (records
  the loaded user's `twoFactorEnabled` as the outlet status), `useTwoFactorTransition` (the view
  state store) and the three operations `useTwoFactorSetup`, `useTwoFactorDisable` and
  `useRecoveryCodesRegenerate`, which settle through `useTwoFactorSettle`. The panel reads
  `useTwoFactorHeading`, `usePreviousView`, `useStatusText` and `useTwoFactorBanner`; the views
  build their forms with `useSetupFormProps`, `useCodesFormProps`, `useDisableFormProps`,
  `useRegenerateFormProps`, `useCodeFormProps`, `useCodeSubmit`, `useSettledSubmit` and
  `useConfirmationShell`. Focus and feedback are `useConfirmFieldFocus`, `useOptionalFocus`,
  `useEscapeCancel`, `useCopyToClipboard`, `useCopyAnnouncement`, `useKeyInfoTooltip`,
  `useKeyInfoControls` and `useKeyInfoDismissal`.
- `data-providers/` — `ProfileProvider`, `TwoFactorSettingsProvider`, `SocialLinkProvider` and
  `AvatarProvider`, the translation boundaries.
- Profile photo (PR #416, S8) — `components/avatar-image` (`AvatarImage`, the photo or its
  fallback), `components/profile-header/avatar-control.tsx` (`AvatarControl` with its
  `AvatarMenuButton`, `AvatarMenu`, `AvatarFileInput` and `AvatarBusyStatus`), the hooks
  `useAvatarChange` over `useAvatarSubmit` and `useAvatarSettle`, `utils/avatar-file-validator.ts`
  (`AvatarFileValidator`), `AvatarTransformer`, and
  `RestAvatarRepository` with `GraphQLProfileRepository.removeAvatar`; see
  [Profile photo](#profile-photo).
- `transformers/` — `GraphQLProfileTransformer` over `ProfileFailureTransformer` (the failure
  tables), `GraphQLTwoFactorSettingsTransformer`,
  `GraphQLSocialLinkTransformer`, `SocialLinkStartTransformer` (the REST start) and
  `AvatarTransformer` (the photo upload and removal).
- `repositories/` — `GraphQLProfileRepository` and its three GraphQL document seams, and
  `GraphQLTwoFactorSettingsRepository` with its four (`setup`, `confirm`, `disable` and
  `regenerate-recovery-codes` mutations, each a `.graphql` document beside its typed
  mutation), `GraphQLSocialLinkRepository` with one query (`socialIdentities`) and one mutation
  (`unlinkSocialIdentityUser`), and `RestSocialLinkRepository` for the link start
  (`POST /api/social-identities/{provider}/link`); all three are on the pinned user-service
  contract (`v2.9.2`), see `src/api/contracts/README.md`.
- `utils/` — `ProfileChangeDetector`, `TileFocusHandler`, the zod `response-schemas`, and the
  container-free chip read: `currentUserSource`, `CurrentUserClient`, `CurrentUserResponseParser`.
- `types/` — type-only files, grouped by source area (TB-1).
- `i18n/{en,uk}.json` — the lazy settings catalog.

## Contract

- The route is always registered and guarded by `ProtectedRoute`; the home page links to it
  (see `src/routes/README.md`).
- The page registers its catalog through the shared `lazyCatalogLoader`
  (`src/platform/lib/locale-catalog`) when the route module evaluates,
  before `usePageTitle('settings.title')` runs. The catalog is listed in
  `config/i18n-catalog-policy.json`, so the merged `localization.json` holds no `settings.*` key.
- The page imports nothing from the auth feature: shared form pieces live in
  `src/modules/user/components`, `src/modules/user/hooks` and `src/modules/user/lib`.
  `tests/unit/tooling/settings-layer-edges.test.ts` pins that no settings source file imports
  `@auth` or `src/modules/user/features/auth`, and the layer edges below.

## Shared pieces

Each shared piece has one owner (architecture §15.2). Imported from #315 (password recovery), not
copied:

- `UserServiceErrorTransformer` (`src/modules/user/transformers`) and `UserEntity`.
- `UIForm`, the name, e-mail and password validators, `useAbortableSubmit` and `useOfflineSubmit`.

Built here:

- The `submitRef`, `submitSx` and `footer` props of `UIForm`.
- `SessionLinkFactory` (`@auth/repositories`), where a transport 401 on an Apollo operation asks
  the session renewal for a refresh and ends the session only when it is refused. No settings file
  imports it: the user module's composition root
  (`src/modules/user/config/di.ts`) puts its link on the Apollo client the settings repositories
  receive by injection. The chip's container-free read renews through the outlet `session`
  instead.
- The `UI*` moves of #315's field pieces (`UIFormField`, `UIPasswordField`,
  `UIPasswordPolicyRules`, `UIServerFieldError`) and the policy catalog.
- The outcome surface: every save and resend outcome is raised through the notifications port
  (`useNotifications` from `@vilnacrm/platform-module/hooks/use-notifications`, in
  `src/platform/features/notification-outlet/hooks/`), as `settings.toasts.*` message keys, and
  the page renders `UINotificationOutlet` (`@vilnacrm/platform-module/ui/notification-outlet`),
  which announces it (a polite region for success texts and an assertive one for error texts, both
  always mounted). The shell's bell shows it in its card: no timer, at most three on screen. The
  page draws no outcome itself. The two-factor card reports inside its own card.
- The `SettingsGrid`, whose second slot holds the two-factor card.
- The two-factor card itself (#331): `TwoFactorSettings` in that slot, the `TwoFactorSettingsEntity`,
  the `TwoFactorDto` and `TwoFactorCodeNormalizer` in the user module, and the module's
  `twoFactorStatusStore` (`src/modules/user/lib/two-factor/`), read through `useTwoFactorStatus`,
  through which the card reads and records the account's two-factor status (Story 2.16 of #419).
- The current user (user-service v2.9.2): both reads, the page's `ProfileProvider` and the chip's
  `CurrentUserClient`, send the `CurrentUser` document, which selects `meUser { id email initials
confirmed twoFactorEnabled hasPassword pendingEmail avatarUrl }`; `UpdateUser` selects the same
  fields. `UserEntity` carries the last four as nullable values (`twoFactorEnabled`, `hasPassword`,
  `pendingEmail`, `avatarUrl`) for the profile, pending e-mail, first-password and avatar surfaces.
  The page hands the loaded user's `twoFactorEnabled` to `TwoFactorSettings`; `useTwoFactorSeed`
  records a non-null value as `'enabled'` or `'disabled'` through `useTwoFactorStatus().record`, and
  `useTwoFactorTransition` follows a status that arrives that way until the user starts a two-factor
  action on the card, so a seeded session or a change made in another session shows the right card.
  A `null` flag records nothing and the card keeps the status the sign-in left (`'unknown'` shows
  the off view).

Two-factor authentication (#331) reuses these rather than rebuilding them (architecture §15.3):
it imports the `UserProfile` shell and its grid slot, the `UIForm` `footer` slot, the `error.text`
token and the `session_ended` notice, and it reaches the `SessionLinkFactory` link only through the
Apollo client the user module's composition root injects into its repository; no two-factor file
imports `SessionLinkFactory`. The card reuses `UserServiceErrorTransformer` through
`TwoFactorSettingsProvider` and signs the user out through the outlet `signOut`.

## Page tree

```text
UserProfile [component]<route>          title, useProfileLoad
└ UIShellContent                      15 / 26 / 12 px insets, shared with home
  ├ h1 "Налаштування", subtitle
  ├ SettingsGrid                        profile column; the second column holds the 2FA card
  │ ├ UserProfileSettings               loading | failed | ready
  │ │ ├ UILiveStatus                    "Завантаження профілю…" while loading, set after mount
  │ │ ├ UILiveStatus (assertive)        "Не вдалося завантажити профіль" while failed
  │ │ ├ ProfileSkeleton (aria-hidden) | ProfileLoadError (message; the alert announces it)
  │ │ └ card: ProfileHeader, ProfileForm
  │ │     ├ ProfileSectionForm fullName     UIForm key=saved, submitRef, onInvalid
  │ │     │ ├ "Ваше ПІБ"; once changed: "Зберегти ім’я", ClearButton
  │ │     │ └ UIServerFieldError per field, p role=status
  │ │     ├ h2 "Особисті дані"
  │ │     ├ ProfileSectionForm email        UIForm key=saved, submitRef, onInvalid
  │ │     │ ├ e-mail + EmailStatusRow, the pending row while `pendingEmail` is set; once
  │ │     │ │ changed: the change hint, TwoFactorCodeField (2FA on or a code was asked for),
  │ │     │ │ "Зберегти пошту", ClearButton
  │ │     │ └ UIServerFieldError per field, p role=status
  │ │     └ ProfileSectionForm password     UIForm key=saved, submitRef, onInvalid, ClearButton
  │ │       ├ ChangePassword key=cleared: h2 "Пароль", both passwords, policy rules; with
  │ │       │ `hasPassword: false` the first-password note, the new password only,
  │ │       │ TwoFactorCodeField when 2FA is on, "Встановити пароль"
  │ │       └ UIServerFieldError per field, p role=status
  │ ├ SocialNetworks                    h2 "Соціальні мережі", four tiles, notifications
  │ └ TwoFactorSettings                 section, useTwoFactorSettings; reports inside its card
  │   └ TwoFactorPanel                  CardHeader (key=view) + one view, ArrivalContext
  │     ├ OffView                       off: UIForm "Почати налаштування", OffGuide, banner
  │     ├ SetupView                     setup: SetupGuide (QrCodeImage, KeyBlock), code field
  │     ├ CodesView                     codes: CodesBlock, SavedCheckbox, confirm
  │     ├ OnView                        on: OnActions (disable, regenerate)
  │     ├ DisableView                   disable: code field, Cancel
  │     ├ RegenerateView                regenerate: confirm, Cancel
  │     └ ReauthView                    reauth: message, "sign in again" button
  └ UINotificationOutlet                announces outcomes; the shell's bell shows them
```

## Layer stack

The board's `React hook ⇄ Data provider ⇄ Transformer → Repository → API` stack. A component never
reaches a Repository, a Transformer or a Data provider; a hook reaches the Data provider through
`useService`, by type only.

| Board box             | Implemented by                                                   |
| --------------------- | ---------------------------------------------------------------- |
| `UserProfile` route   | `routes/user-profile/index.tsx`                                  |
| `UserProfileSettings` | `components/user-profile-settings` and its child components      |
| `ChangePassword`      | `components/change-password`                                     |
| `TwoFactorSettings`   | `components/two-factor-settings` and `components/qr-code-image`  |
| React hook            | `useProfileLoad`, `useProfileFormModel` over `useProfileSave`, … |
| React hook (2FA)      | `useTwoFactorSettings` over the three two-factor operation hooks |
| Data provider         | `ProfileProvider` (three `@inject` collaborators)                |
| Data provider (2FA)   | `TwoFactorSettingsProvider` (three `@inject` collaborators)      |
| Transformer           | `GraphQLProfileTransformer` over `ProfileFailureTransformer`     |
| Transformer (2FA)     | `GraphQLTwoFactorSettingsTransformer`                            |
| Repository            | `GraphQLProfileRepository` and the three document seams          |
| Repository (2FA)      | `GraphQLTwoFactorSettingsRepository` and the four document seams |
| Repository → API edge | the container's Apollo client with the `SessionLinkFactory` link |
| State                 | `sessionStore` (the token) and `useAuthStore` (the auth state)   |

No file names a controller, a service or a handler: the board has none. Gaps that remain gaps: the
board draws no popup or callback for linking a social account (see the
[social account linking PRD](../../../../../specs/social-account-linking/planning-artifacts/prd-social-account-linking-2026-11-23.md)).
The header menu with the "Log-out" edge is now drawn (the app-shell user menu in
`components/user-menu/`, declared as `shell.userMenu` in `routes/index.ts`, issue #362) and is no
longer one of them, nor is the two-factor card (#331), whose layers are in the rows above. The
session link reads the token from the platform `sessionStore` and, when the session is refused, ends
it and clears `useAuthStore`, without a Repository → State edge on the board.

## Data provider outcomes

`ProfileProvider` never throws and never leaks a status, a server message or a generated type.
Its collaborators are the Repository, the Transformer and `UnseenFailureReporter`: a failure that
never reached the link (a programming error) is captured once, as #315's recovery flow does,
before it becomes `failed: rejected`.

| Method           | Outcome                        | Meaning                                    |
| ---------------- | ------------------------------ | ------------------------------------------ |
| `read`, `update` | `ok` with a `UserEntity`       | the profile as stored                      |
| `update`         | `invalid` with field errors    | name, e-mail, a password or a code refused |
| `update`         | `ok` after a `set_password`    | the first password is stored               |
| `resend`         | `sent`                         | the link was sent; carries the stored flag |
| any              | `failed: session_ended`        | HTTP 401                                   |
| any              | `failed: rate_limited`         | HTTP 429                                   |
| any              | `failed: reauth_required`      | `REAUTHENTICATION_REQUIRED`                |
| `update`         | `failed: password_already_set` | `PASSWORD_ALREADY_SET` (409)               |
| any              | `failed: transient`            | network, 5xx, time-out or abort            |
| `update`         | `ok` or `failed: unconfirmed`  | no answer, then the re-read decides        |
| any              | `failed: rejected`             | any other answer, even "Access Denied."    |

An `update` that gets no answer at all (a dropped connection or the request deadline) may still
have been applied, so `ProfileProvider` reads the profile again. When it finds the change in
that read (the new name, the new address as `pendingEmail`, or
`hasPassword: true` after a first password), the outcome is `ok` with the read profile; otherwise,
and always for a password change, which a read cannot show, it is `failed: unconfirmed`. That
outcome notifies `settings.toasts.save_unconfirmed` without a "Спробувати ще раз" action, so the
user checks the value before sending it again rather than repeating a change that may have landed.
A 5xx keeps `transient` and its retry.

`session_ended` is the one outcome the page answers with nothing, because the link has already
cleared the token and `ProtectedRoute` redirects. "Access Denied." clears no token, so a page that
receives it is still signed in; it is `rejected` and gets the same error notification as any refused
Save, read or resend (amended 2026-11-02, superseding the earlier `session_ended` mapping).

Field error reasons are `name_rejected`, `email_taken`, `email_invalid`, `password_wrong`,
`new_password_rejected`, `code_required` and `code_invalid`; a taken e-mail arrives as the
`EMAIL_ALREADY_REGISTERED` violation code or as the same code at the top level with status 409,
and both give `email_taken`. The two code reasons belong to the `twoFactorCode` field: `FORBIDDEN`
with the message `Two-factor code required.` is `code_required`, and `TWO_FACTOR_CODE_INVALID` is
`code_invalid`. `code_required` also keeps the code field shown for the rest of the page's life,
so a server that asks for a code the outlet did not know about still gets one.
`reauth_required` gets its own notification (`settings.toasts.reauth_required`) with a
"sign in again" action that calls the outlet's `signOut`, because only a fresh sign-in satisfies
the five-minute window. `password_already_set` notifies and adopts `hasPassword: true`, so the
password section turns into the change form. The hooks turn every notification reason into an
i18n key; a field error reason is copy that `ServerFieldErrors` (`server-field-errors.tsx`) looks up
in its module-private `ERROR_MESSAGES` table when it renders the error under its field, and it focuses
the first field, in field order, that has one. A `currentPassword` error goes to the password field
of the section that sent it. A Save that settles with a notification moves focus when focus has
fallen to the page body or is still inside the form, as after Enter in a field (`useSettledFocus`),
so a control the user moved to outside the form keeps focus: to that form's Save, or to the text input
when a name or e-mail save succeeded and hid its Save. When Save is itself disabled as it settles,
because the connection dropped during the Save, focus that fell to the page body moves to the `h1`,
the same fallback closing a notice row uses, and a field the user is still in keeps focus.
`useCollapseFocus` does the same for a Clear that removes itself.

Every Save outcome belongs to the section that sent it. The drafts carry no return target of their
own: the page publishes one `saveRef` to the outlet as `returnFocusRef` and hands the same ref to
`SocialNetworks`. A profile section takes it as soon as it sends a save (`useProfileSave`), even
a save that then raises nothing, and `useSettledFocus` points it at that section's Save, or at its
text input when a name or e-mail save hid the Save. A social link result points it at its tile's
control once the tile has changed (`useSocialLinkSettle`): the unlink control after a link or a
`provider_linked` refusal (which shows the tile as linked), the link button after an unlink, the
unchanged control after any other failure; an aborted attempt raises nothing and leaves it alone.
Closing the last notice row returns focus to whichever of them took the target last, and to the
`h1` when that control cannot take focus, so after a failed name save and a
successful e-mail save it lands on the e-mail field, and after a Google link on Google's unlink
control. The transient-failure "Спробувати ще раз"
clicks the Save of the section that failed, so a name failure followed by an e-mail save retries
the name alone.

Since user-service v2.9.2 a rename and an e-mail change send no password. A rename needs no
proof. An e-mail change needs a sign-in within the last five minutes and, with two-factor on, a
code from the authenticator app or a recovery code (`twoFactorCode`, normalized by
`TwoFactorCodeNormalizer` with `'any'`); the stored address does not change until the new one is
confirmed, so the e-mail field keeps the current address and the pending row shows
`pendingEmail`, after a save and on every load. The e-mailed links land on the public
`/email-change/confirm` and `/email-change/cancel` auth pages (see the user module README, "E-mail
link pages"), whose failure states point back here; a confirmed change signs the user out
everywhere, so the next visit starts at sign-in. A password change still sends `currentPassword`.
An account with `hasPassword: false` (a social sign-up) sets its first password through
`setPasswordUser` with `newPassword` and, with two-factor on, `twoFactorCode`; the change is a
`FirstPasswordChange` (`kind: 'set_password'`) next to the `ProfileUpdateChange`
(`kind: 'update'`).

Each section sends only its own field (`ProfileChangeDetector.detect`), and a
form remounts only on its own successful save (`key=saved`), so a draft in another form survives.
`ProfileSectionForm` calls one compose hook, `useProfileFormModel`, which calls `useProfileSave` and
`useProfileFormRules`; `EmailNotes` (in `section-fields.tsx`, under `EmailField`) calls
`useEmailRow` (over `useEmailResend`) and draws one wrapping row holding `EmailStatusRow` while the
address is unconfirmed and the full-width pending line while `pendingEmail` is set, and nothing
when neither applies; all take the hook-owned
`ProfileEditContext`. A resend that settles after a Save changed the address has no visible effect:
before it confirms, notifies or moves focus it asks `adoption.isCurrent(email)` with the e-mail it was
issued for, which `adopt` answers synchronously (a ref written before the dispatch), so even a
resend that settles before React commits the adopted entity is dropped. The reducer's `confirm`
still carries the e-mail as a second guard. Save is never held by a resend. A Save for the unchanged
address that succeeds while a resend is in flight moves `adoption.revision()` on, so the resend
still shows its notice, because the link was sent, but drops its older `confirmed` flag. A failed
Save adopts nothing, so the revision stays and the resend applies its confirmation. The one
exception is `password_already_set`: it adopts `hasPassword: true` into the latest loaded user
(`useSaveSettle` reads it through a ref, as `useAvatarSettle` does, so a change adopted while the
Save was in flight survives), and like any adoption it moves the revision on, so an in-flight
resend drops its older `confirmed` flag until the next load.

## Profile photo

PR #416, story S8, on the user-service v2.9.2 contract. The header monogram and the app-shell chip
show `avatarUrl` as an `<img>` with an empty `alt` inside the existing `aria-hidden` disc, so the
name is never announced twice; `AvatarImage` falls back to the monogram while the URL is `null` and
after the image fails to load (`onError`), and keeps a failed URL down until the URL changes. The
chip stays container-free: `CurrentUserResponseParser` also reads `meUser.id` and
`meUser.avatarUrl`, and `AvatarImage` imports no DI.

The pencil badge is a real button (`settings.avatar.change`, `aria-haspopup="menu"`,
`aria-expanded`, `aria-controls` while open) that opens an MUI menu: "Upload photo" clicks a
visually hidden, labelled file input (`accept="image/jpeg,image/png,image/webp"`), and "Remove
photo" is listed only while a photo exists. Closing the menu returns focus to the button. A file of
another type or over 2 MiB is refused before anything is sent, each with its own message. While a
change runs the button is `aria-disabled`, shows a spinner and a polite status announces it; a
second change is ignored until it settles.

- Upload — `RestAvatarRepository.upload`: `POST /api/users/{id}/avatar` with one `avatar` part in a
  `FormData` body (no manual `Content-Type`), the Bearer token, the request deadline and
  `retry: false`, so a create-like write is never sent twice.
- Removal — `GraphQLProfileRepository.removeAvatar`, the `removeAvatarUser` mutation.
- Outcomes — `AvatarProvider.change` answers `changed` with the new URL (`null` after a removal)
  or `failed` with a reason, and never throws.
- Adoption without a reload — `useAvatarSettle` adopts the URL into the loaded profile
  (`adoption.adopt`), which updates the header and publishes the change to the chip through
  `useCurrentUserOverrideStore` (see the app-shell chip above); an override for another user is
  ignored.

| Upload answer | Removal failure        | Reason          | Message key                          |
| ------------- | ---------------------- | --------------- | ------------------------------------ |
| 422           | —                      | `invalid`       | `settings.avatar.failures.invalid`   |
| 413           | —                      | `too_large`     | `settings.avatar.failures.too_large` |
| 429           | `rate_limited`         | `rate_limited`  | `…failures.rate_limited`             |
| 503           | —                      | `unavailable`   | `…failures.unavailable`              |
| 0, other 5xx  | network, server, abort | `transient`     | `…failures.transient`                |
| 401           | `unauthenticated`      | `session_ended` | `…failures.session_ended`            |
| anything else | anything else          | `rejected`      | `…failures.rejected`, reported once  |

A 401 upload hands the token it carried to `session.rejected(token)`: a refreshed session uploads
once more (a second 401 answers `transient`), a transient refresh answers `transient` and keeps
the session, and only a refused refresh ends it (`session_ended`). Every outcome is raised through the
page's notifications, success as a status and failure as an alert, and the button takes the
`saveRef` return target, so closing the notice returns focus to it.

## Figma parity

Figma section `6242:41691` is the source of truth; the frames are 1440 (`313:10242`), 1024
(`313:10480`) and 375 px (`313:10606`).

| Layout  | Viewport          | Card                    | Field row                        |
| ------- | ----------------- | ----------------------- | -------------------------------- |
| Phone   | below 768 px      | 8 px from the edges     | label over a 48 px input         |
| Tablet  | 768 px to 1024 px | one 749 px column       | 173 px label column, 70 px input |
| Desktop | above 1024 px     | 675 px, 2FA card beside | 152 px label column, 64 px input |

- **Desktop starts above 1024 px**, so the 1024 px tablet frame gets its own layout. The
  2FA card sits in an implicit grid column: with one section there is no empty column.
- **Desktop content is centred beside the sidebar** (owner decision of 2026-11-04,
  [DV-12](../../../../components/ui-app-shell/README.md#dv-12-the-settings-page-centres-beside-the-sidebar-owner-decision-2026-11-04)).
  Above 1024 px the heading and the grid shrink to the grid's columns (`width: fit-content`) and
  centre in the content column. Where the columns need all the room there is nothing to centre, so
  the expanded sidebar keeps Figma's x 262 at 1440 and x 263 at 1024; on the rail at 1440 the gaps
  to the rail and to the screen edge are both 95 px (x 179), where Figma draws x 137. The toolkit
  `UIContainer` pads 32 px at 1024 and 124 px at 1440 (AV-7 measured it and found it does not yield
  the Figma start), so the page renders inside the shared `UIShellContent` (15 / 26 / 12 px insets;
  see
  [frame and settings alignment](../../../../components/ui-app-shell/README.md#measured-against-figma-frame-and-settings-alignment-issue-362)
  in the shell README).
- **The name row sits under the header, above "Особисті дані"**, as `315:11316` draws it: the
  header leaves 20 / 25 / 28 px to it, its label is "Ваше ПІБ" (Figma "Ваше ФИО"), and the
  "Особисті дані" section holds the e-mail only. The loading skeleton follows the same order.
  The field holds the full ПІБ (surname, first name, patronymic), while the header greets by
  first name and surname: three or more words show as the second then the first ("Маслова
  Євгенія Олегівна" → "Євгенія Маслова"), one or two words show as typed, and the monogram
  follows the greeted name.
- **"Новий пароль" shows nothing extra at rest.** Figma draws no hint and no rule list, so the
  field's hint is visually hidden (still in `aria-describedby`) and the four policy rules
  appear while the field has focus or a value. When an empty field loses focus `useBlurHold` keeps
  them for 200 ms more, so a click on Save that starts the blur lands before Save moves up. A new
  password equal to the current one is refused once the policy passes.
- **"Вітаємо!" uses the Figma grey `#969B9D`** at 2.81:1, below the 4.5:1 text minimum, by the
  product owner's call; `#settings-greeting` carries a scoped `color-contrast` exception in
  `tests/utils/a11y/axe-config.ts`, tracked with the other palette debt in #276.
- **The pencil badge** (`315:11418`) is a 26 px `#1EAEFF` disc with the white `edit-02` outline
  at the monogram's corner, 5 px lower on a phone. It is the button that uploads or removes the
  photo, see [Profile photo](#profile-photo).
- **The social networks card sits under the profile card in one column** (`476:46530`,
  `386:27239`, `386:27457`), 12 / 15 / 19 px below it, so the 2FA card still takes the second
  grid column. Its tiles follow each frame as drawn, including the ones that disagree: a 1 px
  border below 1025 px and 2 px above, 9 / 12 / 4 px between columns, a 42 px bottom inset on
  desktop against 23 px at the top, icon-only tiles below 768 px that fill the columns first
  (Google and GitHub on top, as on the sign-in provider grid), and the Figma heading copy
  "Социальные сети" translated to "Соціальні мережі" / "Social networks".
- **The tiles link and unlink through a popup** (since user-service v2.9.0; the plan is the
  [social account linking PRD](../../../../../specs/social-account-linking/planning-artifacts/prd-social-account-linking-2026-11-23.md)).
  The list is the `socialIdentities` query and unlinking is `unlinkSocialIdentityUser`, both
  GraphQL; starting a link is REST, because user-service has no GraphQL start:
  `RestSocialLinkRepository` posts `{}` to `POST /api/social-identities/{provider}/link` through
  `HttpsClient` with the bearer token, `credentials: 'include'` (user-service sets the
  `oauth_flow_binding` cookie the provider callback checks) and no retry (5 starts a minute per
  user), and reads `authorization_url`. The base URL is `apiBaseUrl`
  (`APP_CONFIG_API_BASE_URL`), falling back to `REACT_APP_MOCKOON_URL`, read by
  `UserServiceApiUrl`. The token lives in memory, so the settings tab never leaves:
  `useSocialLinkAttempt` opens the popup in the click, starts the link, sends the popup to the
  provider and waits on the `crm.socialLink` `BroadcastChannel`. The provider returns to
  user-service, which links the account itself and redirects the popup to
  `FRONTEND_BASE_URL + OAUTH_SOCIAL_LINK_REDIRECT_PATH` with `?social_link=<result>&provider=<p>`.
  **Every deployment sets `OAUTH_SOCIAL_LINK_REDIRECT_PATH=/auth/social-link`**, the public
  `socialLinkReturn` route: it strips the query before the first paint, posts
  `{ provider, result }` on the channel and closes the popup. The settings tab takes the first
  answer for the provider it started; there is no state to match and nothing to complete. The
  results are `linked`, `cancelled`, `link_session_ended` (expired), `provider_already_linked`,
  `provider_account_already_linked` (already linked to another user) and
  `provider_unavailable`; anything else is a generic failure. Link start and unlink refuse a
  sign-in older than five minutes (REST 403 `Re-authentication required.`, GraphQL
  `REAUTHENTICATION_REQUIRED`) and, with two-factor on, a missing or wrong code (REST 403 / 401,
  GraphQL `FORBIDDEN` with the message `Two-factor code required.` /
  `TWO_FACTOR_CODE_INVALID`; any other `FORBIDDEN`, such as `Access Denied.`, is generic); each
  shows a notice (`reauthenticate`, `two_factor`) and nothing prompts for a code yet.
  A link start refused with a 401 other than the wrong-code answer hands the token it was sent
  with to `session.rejected(token)`, the renewal the GraphQL link uses. A refused refresh has ended
  the session and shows nothing; a refreshed or transient one keeps it and answers `unavailable`,
  so the user starts the link again. Like the GraphQL link, only a 401 for the token the store
  still holds renews, so a late 401 never signs out a newer session. An unlink answered
  `SOCIAL_IDENTITY_NOT_FOUND` is already done, so the tile shows unlinked. An attempt ends on its
  answer, on the next click, when the card goes away, or 600 s after the popup leaves for the
  provider. That is how long user-service keeps the flow (`OAUTH_STATE_TTL_SECONDS`, the
  `oauth_flow_binding` cookie's lifetime); a callback after it, like an invalid state or a missing
  flow cookie, fails on user-service's own JSON page and never reaches the relay, so the tab
  settles `link_session_ended` (`expired`) itself. It cannot cut off a user who could still
  finish, because the state was created before the popup left. A popup closed before it leaves for the
  provider settles `cancelled`; `popup.closed` is read only then, while the popup is still the
  tab's `about:blank`. It is not watched at the provider: a provider page that sends
  `Cross-Origin-Opener-Policy` moves the popup to another browsing-context group, where the
  reference reads closed while the user is still on the consent page, and the answer still
  arrives over the channel. Every ending asks the popup to close, which is certain only on
  `about:blank`; once the popup has been at the provider, the browser can ignore it, the return
  page closes itself, and a window abandoned at the provider is the user's to close. The tiles are
  not held while the popup waits.
  A result changes its own provider's tile alone, raises one notification through
  `useNotifications().raise` (the provider name travels as `messageValues`, and the result is
  recorded in the bell history), and leaves the keyboard on the tile; closing it as the last notice
  row returns the keyboard to the tile's control, unless a profile save was sent since. The tile
  remembers that its control was pressed, so when its control is replaced it hands the keyboard to
  the new one if the old one held it or if it had fallen to the page meanwhile; while the popup
  takes the window's focus the page can land on `<body>` when the window comes back, so the next
  window `focus` puts it back on the new control, once, and only from `<body>` (a window `blur`
  first cancels that). Focus the user moved to another control is never taken. Until
  `socialIdentities` answers, and after it fails, the tiles offer nothing to press; a list
  read refused with a 401 shows nothing, as `session_ended` does on the profile card.
  `SocialLinkProvider` reports a failure that never reached the link through
  `UnseenFailureReporter` (`source: 'settings:social-link'`), as `ProfileProvider` does. A linked
  tile on the page is the `tinted` style, `315:11754` (see
  [Linked tile styles](#linked-tile-styles)). The unlink control asks first in one row under the
  tiles (PRD L6); Figma draws none.
- **Card padding is the Figma inset minus the 1 px border.** The card declares the inline
  insets as `--settings-card-inset-start` / `--settings-card-inset-end`, and the section
  titles and the divider above Save and "Очистити" bleed through them to the card edges.
- **Every override is scoped to the settings styles.** The shared auth field, label, input and
  submit styles are untouched, so `/sign-in`, `/sign-up` and the recovery pages do not move.
- **Rhythm.** Phone: 16 px around every divider and between fields. Tablet: 24 px above and
  below a divider, 13 px from a title to its first field and between fields, 16 px from the last
  divider to the pills. Desktop: 24 px around a divider, 16 px from a title to its first field,
  12 px between fields, 24 px from the last divider to the pills. The unconfirmed row sits 8 /
  10 / 9 px under the input and 15 / 17 / 24 px above the next divider, as each frame draws it.
- **Page top.** The heading starts 24 px below the top of the content on a phone and tablet and
  28 px on desktop, the offsets each frame draws under its top bar.
- **Heading size.** The 1024 px tablet frame draws "Налаштування" at 28 px (`313:10484`, 34 px
  tall) and the 1440 and 375 px frames at 22 px (`313:10257`, `313:10628`, 26 px tall), so the
  28 px rule starts at 1024 px, not above it, and 1440 px returns to 22 px.

Where the frames contradict each other or the copy, the page follows one reading:

- **Card top (F-02).** Desktop follows `313:10242`: 12 px between the subtitle and the card.
- **Tablet pills.** The frame draws two 339 px pills and an 8 px gap, 686 px, in a 685 px content
  box; the pills are 339 and 338 px, so 339 + 8 + 338 fills the 685 px box and both edges sit on
  whole pixels.
- **Labels.** The Ukrainian labels can wrap in the label column, so a label is as tall as its
  input and centres its text on it, also when a field error grows the row.
- **Phone values (M-20).** Field values are `#1A1C1E` as on desktop and tablet, not the
  placeholder grey the phone frame draws.

### Linked tile styles

A linked social tile has three trial styles (owner, 2026-11-27, L8 and L9 of the
[social account linking PRD](../../../../../specs/social-account-linking/planning-artifacts/prd-social-account-linking-2026-11-23.md)),
compared in Storybook. `SocialNetworksCard` takes an optional `linkedTile` renderer and passes it
through `SocialList` to `SocialTile`, which falls back to the tinted `LinkedTile`. Only the stories
and unit tests pass one: `.storybook/social-tile-styles.ts` maps a story's `tileStyle` arg
(`'tinted' | 'badge' | 'labelled'`) to its renderer, and it, the stories and their unit tests are
the only importers of `BadgeLinkedTile` and `LabelledLinkedTile`. `SocialNetworks` and the page
take no renderer, so the page always renders `tinted`, and the lazy settings chunk holds neither
trial renderer nor the two toolkit seams they mount (PRD NFR4); no environment variable, runtime
setting or flag chooses a style. Unlinked, display-only and loading tiles and the unlink row are
the same in all three, and
so is the contract: the hidden ", підключено" status, one unlink button named
"Відключити {provider}", `aria-disabled` while busy, the same confirmation row and the same focus
hand-over through `TileFocusHandler`.

- **`tinted`** is the shipped tile, `315:11754`: fill `#E8F7FF`, a `#1EAEFF` border, 1 px below
  1025 px and 2 px from 1025 px, and a `#1EAEFF` `trash-04` bin. The phone frame `386:27719` draws
  a 2 px border; the owner keeps 1 px. The bin (2.2:1 on the fill) and the border (2.2:1 on the
  fill, 2.5:1 on the card) are under the 3:1 of SC 1.4.11, owner-accepted until #276.
- **`badge`** is the white social-button tile with its `#E1E7EA` border (UI kit `439:19329`), the
  toolkit status badge in its "done" state (`451:25845`, `#38B386` as the toolkit ships it, not
  CRM's `#4CAF50`) and a `#DC3939` `trash-04` bin on the action-icon-bar danger ramp
  (`632:46703`–`632:46710`: `#DF7878` on hover and pressed, a pressed plate of `#DC3939` at 10%,
  `#D0D4D8` while busy). The badge is `aria-hidden`, so the state is spoken once; its required
  label is `settings.social.linked_badge`. The badge (2.64:1) and the bin on hover (2.96:1) and
  pressed (2.57:1) are accepted gaps under #276; the bin at rest is 4.48:1.
- **`labelled`** is a white tile with a 2 px `#1EAEFF` selected-card border (`439:19640`) and the
  toolkit outlined small pill (`439:19257`–`439:19260`): `#1B2327` on white, a 1 px `#969B9D`
  border, `#EAECEE` on hover. The tile is an inline-size container: the pill reads "Відключити"
  from a 16rem content box, the word beginning its accessible name, and folds to a 44 px bin
  circle below that. It has no contrast gap.

The toolkit components arrive only through the trial seams
`src/modules/user/components/ui-status-badge` and
`src/modules/user/components/ui-outlined-small-button` (the `trial` rows of the
[keep-local register](../../../../../docs/ui-toolkit.md#keep-local-register)).
`Settings/SocialNetworks/Comparison` sets the three styles side by side at 375, 768, 1025, 1100
and 1440 px, idle and busy, and `Settings/SocialTile` shows each style linked, busy and with the
confirmation open; jest-axe runs over every comparison story. Only `tinted` has browser,
accessibility-lane and visual evidence, because every browser lane runs the page; `badge` and
`labelled` are proven in Storybook and jsdom only. The owner picks one style, and the losers with
their seams, stories, tests, `.storybook/social-tile-styles.ts` and the `linkedTile` prop are
removed in one change.

### The two-factor card

Frames `313:10242`, `313:10480`, `313:10606` (setup) and `315:11502`, `315:12300`, `318:13133`
(connected), measured in Firefox and Chromium against the live page, relative to the card. Every
value below is both the Figma value and the rendered one:

| Property       | 1440            | 1024            | 375        |
| -------------- | --------------- | --------------- | ---------- |
| Card width     | 479             | 749             | 359        |
| Logo           | 32,24 73        | 32,32.5 73      | 18,27 40   |
| Title start    | x 125           | x 125           | x 70       |
| Step 1         | 32,147          | 36,150          | 20,99      |
| Step 2         | 32,206          | 36,223          | 20,152     |
| QR frame       | 72,275 250      | 84,287 297      | 62,202 210 |
| First key chip | 72,533          | 84,593          | 62,421     |
| Info button    | x 312           | x 354           | x 279      |
| Tooltip        | x 155, 334 wide | x 179, 373 wide | not drawn  |

Deliberate differences, each for a reason a frame cannot show:

- **Start stays** (owner decision of 2026-11-04). Figma opens on the QR; requesting a secret on page
  load would burn one for every settings visit, so the off view shows the header, the three steps
  and "Почати налаштування".
- **The key wraps.** Figma's sample key has 16 characters and its chip is 226 px; a real key has 32,
  so the chip grows to the column and wraps to two lines where it must. Everything below it moves
  down by that difference.
- **Confirmation stays below step 3.** No frame draws the six cells or "Підтвердити", which setup
  cannot complete without, so the setup card is taller than the frame's 748 px.
- **The info glyph is `#57595B`, not `#969B9D`** (WCAG 1.4.11: 2.81:1 on white for the only visible
  sign of the control; 7.03:1 now), the colour of the copy glyph beside it.
- **The phone "Вимкнути" is 44 px, not 40**, keeping the mobile lane's primary-control floor, and the
  regenerate button, which no frame draws, stacks under it in the same text column.
- **Copying gives visible feedback**: the glyph becomes a check on success and the manual instruction
  appears on failure, because an icon-only button has no label to change.
- **Copying the recovery codes changes the button's own text** (owner decision of 2026-11-23,
  superseding the separate line of 2026-11-18): "Скопіювати коди" reads "Коди скопійовано" for 3 s and
  returns. Both texts share one grid cell and the one not shown is hidden, so the button keeps its
  size. A new copy restarts the 3 s and a failed one drops the copied text at once. The polite status
  region still carries the announcement. Only the manual instruction shows above the button, on
  failure and until the next copy, in the key's failure-line type (Inter 14 px, #404142) and
  `aria-hidden`. It sits in a 16 px slot that replaces the list's 16 px bottom margin, so nothing moves
  at rest; the shortened line stays on one line down to 320 px, and if text spacing or zoom ever wraps
  it, it pushes the button down rather than overlap the codes (WCAG 1.4.10, 1.4.12).

The tooltip has no frame at 1025 to 1439 px, where the card is narrower than it: there it aligns to
the step's right edge without an arrow, and on a phone it fills the step, so it can never add
horizontal scroll. It opens on hover, focus and tap, stays while hovered, and closes on Escape, on
leaving and on a press elsewhere. It drops the frame's second sentence, that a reset takes at
least 7 days (owner decision of 2026-11-04): nothing confirms that process exists.

States Figma does not draw follow the card: the skeleton and the load failure render inside the
card, the skeleton reserves the loaded card's height at each layout, and "Спробувати ще раз" is
the outlined "Очистити" pill. The card's buttons and focusable headings take the shared
`focusVisibleRing` (`src/platform/lib/theme/focus-ring.ts`, 2 px `#404142`, offset 2 px, NFR-9);
the profile forms' buttons and the page `h1` keep #330's 2 px `#1A1C1E` ring. Text links (the
resend control and the home "Налаштування" link) use a 2 px `#0074B5` ring and darken to
`#00588A` on hover.
Deliberate colour deviations (greeting, resend link, field errors, notification
icon and text) are recorded in the user module README.
