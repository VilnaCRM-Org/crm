---
status: 'draft'
workflowType: 'architecture'
bmadCommand: 'create-architecture'
project_name: 'crm'
date: '2026-11-23'
revised: '2026-12-01'
iteration: 5
revisionPasses:
  - '2026-11-27 review: why the popup is not watched, and the ending rule (PRD FR6)'
  - '2026-11-27 owner: the tileStyle prop, three linked renderers and two trial toolkit seams (PRD L8, L9)'
  - '2026-12-01 owner: the user-service v2.9.0 flow — REST start, /auth/social-link relay, GraphQL list and unlink (PRD D1–D3)'
  - '2026-12-01 gate: the linkedTile renderer injected from .storybook/social-tile-styles.ts replaces the tileStyle prop (PRD L9, NFR4)'
slug: 'social-account-linking'
inputDocuments:
  - 'specs/social-account-linking/planning-artifacts/prd-social-account-linking-2026-11-23.md'
---

# Architecture: Social Account Linking in Settings

> **Amendment 2026-11-27, revised 2026-12-01 — three linked-tile styles (product owner).** A linked
> tile renders one of three renderers; only Storybook chooses one, by injecting it as the optional
> `linkedTile` renderer from `.storybook/social-tile-styles.ts` (PRD L8, L9). The settings page
> passes none and always renders `tinted`, so production code never imports the other two. Two
> trial seams carry the toolkit components those styles mount. §2 lists the pieces and §3 says why
> the choice is an injected renderer, not a runtime setting, and why each style is built as it is.

> **Amendment 2026-12-01 — the user-service v2.9.0 contract (product owner, PRD D1–D3).** §1, §2,
> §3 and §5 now describe the shipped contract. The link starts over REST
> (`RestSocialLinkRepository`, `HttpsClient` with the opt-in `credentials: 'include'`), user-service
> finishes it, and the popup returns to crm's public `/auth/social-link` relay route, which every
> deployment names in `OAUTH_SOCIAL_LINK_REDIRECT_PATH`. The `link.` state, the state guard, the
> link branch of `/auth/callback/:provider` and `completeSocialLinkUser` are gone; the settings tab
> matches an answer to its pending attempt by provider alone. The list and the unlink stay on
> GraphQL. Step-up refusals add the `reauthenticate` and `two_factor` notices (PRD D3).

## 1. Flow

```mermaid
sequenceDiagram
  participant S as Settings tab
  participant P as Popup
  participant U as user-service
  participant V as Provider
  S->>U: socialIdentities (GraphQL)
  S->>P: window.open (in the click)
  S->>U: POST /api/social-identities/{provider}/link (Bearer, credentials)
  U-->>S: authorization_url, Set-Cookie oauth_flow_binding
  S->>P: drop the opener, go to authorization_url
  P->>V: consent
  V-->>P: user-service callback
  P->>U: /api/auth/social/{provider}/callback (cookie)
  U-->>P: 302 OAUTH_SOCIAL_LINK_REDIRECT_PATH?social_link&provider
  P->>S: BroadcastChannel { provider, result }
  P->>P: strip the query, close
  S->>S: first answer for the pending provider
  S->>U: unlinkSocialIdentityUser (GraphQL, on request)
```

## 2. Pieces

| Piece         | Where                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| Contract      | user-service `v2.9.0`: `socialIdentities`, `unlinkSocialIdentityUser`, the REST link start                  |
| Shared leaves | `src/modules/user/lib/social-link/`: channel adapter, window navigator                                      |
| Repositories  | settings `GraphQLSocialLinkRepository` (list, unlink), `RestSocialLinkRepository` (start)                   |
| Transformers  | `GraphQLSocialLinkTransformer` (`extensions.code`), `SocialLinkStartTransformer` (REST, relay)              |
| Data provider | settings `SocialLinkProvider`: `linked`, `start`, `returned`, `unlink`                                      |
| API base URL  | `UserServiceApiUrl`: `apiBaseUrl`, falling back to `REACT_APP_MOCKOON_URL`                                  |
| Hooks         | `use-social-links`, `use-social-link-attempt`, `use-social-unlink`, `use-social-link-settle`                |
| View          | `social-networks` card and `social-tile`; notifications through `useNotifications().raise`                  |
| Linked tiles  | `social-tile` renders its `linkedTile` prop, default `LinkedTile`; `-badge`, `-labelled` are story-only     |
| Tile styles   | `styles.ts` for `tinted` and the shared tile; `variant-styles.ts` for `badge` and `labelled`                |
| Trial seams   | `src/components/ui-status-badge`, `ui-outlined-small-button`; `trial` in `docs/ui-toolkit.md`               |
| Trial stories | `Settings/SocialNetworks/Comparison` (375 to 1440 px); per-style `Settings/SocialTile`                      |
| Popup return  | auth route `socialLinkReturn` (`/auth/social-link`), `use-social-link-return`, the view                     |
| Local mocks   | Apollo `social-link-resolvers.ts`; Mockoon link start and consent page in `scripts/mockoon-social-oauth.js` |

## 3. Why these choices

- **`queryDeduplication: false`** on the list: StrictMode aborts the first request, and a
  deduplicated second one would reuse the aborted answer.
- **A relay route of its own** (2026-12-01) rather than the `link.` prefix: user-service finishes
  the link and redirects to `OAUTH_SOCIAL_LINK_REDIRECT_PATH`, so crm needs a public page that only
  relays `?social_link` and `?provider`. It sits outside `ProtectedRoute` because the popup has no
  session (the token is memory-only), and it never touches GraphQL, so a forged return can raise
  at most a wrong notice in a tab that has an attempt pending for that provider.
- **The start is REST, not GraphQL** (PRD D1): user-service v2.9.0 has no GraphQL link start.
  `HttpsClient` gains an opt-in `credentials` field, because the answer sets the
  `oauth_flow_binding` cookie the callback checks; no other request changes. The start is never
  retried: user-service allows five a minute per user.
- **A change touches one provider** (FR7): the tiles act only once the list has answered, and each
  result adds or removes its own provider, so the order of answers cannot undo a change.
- **The start checks its signal after it answers** (FR6): an abort that fired during the call has
  already happened, so a listener added afterwards would never run. It checks `popup.closed` at
  the same point, so a popup closed during the call is never navigated.
- **`popup.closed` is not watched once the popup leaves** (FR6, 2026-11-27): it is read only in
  the check above, while the popup is still the tab's own `about:blank` and the flag is reliable.
  A provider page that sends `Cross-Origin-Opener-Policy` moves the popup to another
  browsing-context group, and the tab's reference then reads `closed === true` while the user is
  still on the consent page. A watch would settle the attempt `cancelled` and drop the callback
  that arrives later over the `BroadcastChannel`, which still reaches the tab across groups; a
  false `cancelled` that loses a link the user is completing is worse than a silent wait. The wait
  therefore ends on an answer, the next click, leaving the card or the flow lifetime, and the
  tiles are never held while it waits. The lifetime (2026-12-01) is 600 s from the popup leaving,
  user-service's `OAUTH_STATE_TTL_SECONDS` and the `oauth_flow_binding` cookie's Max-Age. A
  callback after it, and an invalid state, a missing flow cookie or a provider mismatch, fail on
  user-service's own problem+json page before the link flow is recognised, so no relay answer
  ever comes; `socialLinkChannelAdapter.next` then answers `link_session_ended` (`expired`). The
  state exists before the popup leaves, so the deadline never ends a flow that could still
  succeed. How the real providers' pages behave is checked against a real provider before
  production.
- **Closing the popup is best effort** (FR6): every ending calls `popup.close()`. It is certain
  while the popup is `about:blank` (an ending during `initiate`). Once the popup has been on the
  provider's page, the tab has set `popup.opener = null`, and a provider that sends
  `Cross-Origin-Opener-Policy` detaches the tab's reference for the rest of the popup's life, so
  the browser can ignore the call even on the callback page. The callback page closes itself
  (FR4); a window abandoned at the provider stays the user's to close.
- **Channel messages are narrowed by hand**: any same-origin page can post to the channel, and zod
  would reach the auth paint path through the callback page.
- **The tile style is a renderer injected only in Storybook, not a runtime setting** (PRD L9,
  owner 2026-11-27; injection 2026-12-01): `SocialTile` takes an optional `linkedTile` renderer
  and falls back to the tinted one, and only the stories and their unit tests pass another, so
  production code never imports the trial styles. The styles are compared once, side by side at five widths, and the owner picks.
  A runtime setting would add a container-start check, a boot guard, a schema entry and a browser
  lane per style, all deleted again after the pick. The cost is the evidence limit in PRD L9:
  `badge` and `labelled` have no real-page browser or visual evidence during the trial.
- **One renderer per style, in its own file**: `LinkedTile` stays in `social-tile.tsx`;
  `BadgeLinkedTile` and `LabelledLinkedTile` have their own files and share `TileLabel` and the
  base tile style with it. `styles.ts` is near the rust-code-analysis file limits, so their own
  styles live in `variant-styles.ts`. `SocialTile` defaults to `LinkedTile` and imports neither
  trial renderer; Storybook injects them through the `linkedTile` prop (on `SocialNetworksCard`,
  `SocialList` and `SocialTile`) from `.storybook/social-tile-styles.ts`, so the settings chunk
  holds neither them nor the two trial seams (PRD NFR4). Removing the losers (S4.2) is file
  deletions plus that map, the `linkedTile` prop, the `SocialTileStyle` type and
  `LinkedTileRenderer`; the winner becomes the only linked renderer. Every renderer takes the same `SocialTileControlProps`, so the ref,
  `TileFocusHandler` and the L6 row are untouched (FR9, FR10).
- **Real toolkit components behind trial seams**: the status badge and the outlined small pill
  are the toolkit's own, mounted through `src/components/ui-status-badge` and
  `src/components/ui-outlined-small-button`, so the comparison shows what adopting them would
  ship. Each seam has a `uiToolkitSeams` entry, an ESLint policy pin, a story, a direct test and a
  `trial` row in `docs/ui-toolkit.md`, removed with its style if it loses.
- **The `UiActionIconBar` danger colours, not the component** (`badge`): its slot is 24 px, under
  NFR2's 44 px; it exposes no ref to its action, which FR9 and FR10 need; and it wraps one action
  in `role="group"`.
- **The status badge is `aria-hidden`** (`badge`): the hidden ", linked" status already speaks
  the state, so the tree stays identical to `tinted`'s. The toolkit needs a non-blank `label`
  (a blank one warns in development), hence the `settings.social.linked_badge` key.
- **A real 2px border and a container query** (`labelled`): an inset ring loses its weight in
  forced colours, and the pill folds by its tile's width, not the viewport's, because a tile in
  the two-column grid does not follow the viewport. jsdom cannot evaluate container queries, so
  the fold is shown in Storybook.
- **The neutral outlined pill and CRM's focus ring** (`labelled`): the danger pill's 3.89:1 text
  would need an axe exception, which NFR2 forbids, and the toolkit `focusOutline` is `#404142`,
  not the card's `#1A1C1E`.

## 4. Differences from the prototype

`crm-worktrees/social-account-linking` proved the flow. Changed here: results raise #392's
notifications, recorded in the bell history; the prefix instead of `isPopup()`; no cross-window storage; FR1, FR6, FR7 and the split
`already_linked` / `provider_linked` kinds.

## 5. Upstream

Settled 2026-12-01 by user-service v2.9.0 (PR #551), which superseded the #520 proposal. Each
deployment still has to set `OAUTH_SOCIAL_LINK_REDIRECT_PATH=/auth/social-link` and
`FRONTEND_BASE_URL` to the crm origin; how the real providers' pages treat the popup (FR6) is
checked against a real provider before production.
