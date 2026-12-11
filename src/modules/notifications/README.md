# `notifications` module

The notifications module holds the bell, its unread badge, the history panel, the merged outcome
card under the bell and the broadcast events from notification-service. It moved out of the user
module in #419 (owner decisions O1 and O2), so the user module that becomes a federated remote
carries no notification code; it stays an ordinary crm module in this repository. This document is
the **public API contract** for the module (issue #107).

Owner: see `.github/CODEOWNERS` (`/src/modules/`).

## Public API

Code under `src/` outside this module imports it **only** through the module barrel
`@/modules/notifications` (`src/modules/notifications/index.ts`), which exports types only. Deep
imports fail `no-module-internal-imports` in `make lint-deps`, and `no-cross-module-imports` keeps
this module and the user module apart in both directions. The two sanctioned exceptions are the
ones every module has: the DI aggregator imports `config/di.ts`, and the route registry imports
the route contract `features/notifications/routes/index.ts`.

The Storybook harness in `.storybook/` deep-imports the module for its stories only, and no gate
covers it: `no-module-internal-imports` starts from `src/`, and ESLint ignores `.storybook/**`.
`preview.tsx` loads the feature and `ui-notification-content` catalogs,
`notification-story-decorators.tsx` the repository context and the in-memory repository, and
`bell-notice-stage.tsx` the `useBellAnchor` hook. Nothing under `src/` may import the module that
way.

## Layers

- `config/tokens.ts`: module DI symbols (`NOTIFICATION_TOKENS`).
- `config/di.ts`: module composition root (`NotificationsRegistrar`), applied by
  `src/config/dependency-injection-config.ts` after the user module registrar.
- `features/notifications/`: the feature; see its [README](features/notifications/README.md)
  for the repository contract, the hooks, the components, the chunks and the broadcast events.
- `features/notifications/routes/index.ts`: the route contract `notifications.notifications`,
  which declares only the `shell.notifications` slot.

Allowed folder names come from `config/module-shape.json`. See
[the scaffolding guide](../../../docs/scaffolding.md).

## Decision: one port, the bell notice, a bell on every page (issue #391)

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
notifications port, `useNotifications()` from `@vilnacrm/platform-module/hooks/use-notifications`
(`src/platform/features/notification-outlet/hooks/use-notifications.ts`), over the container-free
outlet store in `src/platform/features/notification-outlet/`, and a page never names a renderer. The
outcome shows in the merged card under the header bell (`BellOutcomeNotice`, chunk
`notifications-notice`), and opening the bell hides it. The card's edge is neutral for every kind:
`border.strong` (`#80878A`), 3.65:1 on white and 3.53:1 on the page `#FBFBFB`, above the 3:1 floor
modelled on WCAG 1.4.11 and pinned by
`tests/unit/modules/notifications/features/notifications/components/ui-bell-notice/styles.test.ts`
and `tests/e2e/modules/notifications/features/notifications/bell-notice-edge.spec.ts`. Only the
status icon keeps its colour (`success.text` `#2E7D32`, `error.main` `#DC3939`), and its shape
differs per kind, so the status never rests on colour alone.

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
