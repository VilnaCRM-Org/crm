# Notifications feature

The history of outcomes a user has seen, kept behind a repository contract so that it can become
its own module later (issue #391). No back end stores notifications (user-service #527 was closed
as not planned), so the only adapter is an in-memory mock; live broadcast events can be added
from notification-service through its GraphQL subscription (see "Broadcast events"). The design
decision (the bell notice as the
one transient surface, and its neutral edge at 3:1 or more) is recorded in the
[user module README](../../README.md).

## The port this feature listens to

Pages never import this feature. They raise outcomes through the port, which lives outside the
module so that any page can use it:

- `src/lib/notifications/`: the container-free Zustand outlet store
  (`use-notification-outlet-store.ts`), the actions that raise and dismiss
  (`notification-outlet-actions.ts`, `notification-raise-builder.ts`) and the port types in `types/`
  (`NotificationDraftSet`, `NotificationView`, `ShownNotification`, `NotificationOutletState` and
  the others). A `NotificationDraft` is `{ kind, messageKey, messageValues?, action? }`; the
  optional `messageValues` (`{ items: [{ name, value }] }`) are interpolated into the key wherever
  it is translated, stored with the record and shown in the history.
  `notification-values-adapter.ts` hands them to i18next under its `replace` option and nowhere
  else, so a value is never read as an option: one named `lng`, `ns` or `returnDetails` cannot
  change the language, the namespace or the type of the translated text.
- `src/hooks/use-notifications.ts`: `useNotifications()` returns the `NotificationsPort`
  (`src/hooks/types/notifications-port.ts`): `raise`, `dismiss`, `dismissAll`,
  `publishFocus` and `clear`.
- The read hooks beside it: `useShownNotifications`, `useNotificationViews`,
  `useRetiringNotificationViews`, `useNotificationFocus`, `useNotificationFocusReturn` and
  `useNotificationAnnouncement`. The focus return goes to the page's published control (on
  settings, the Save or the social tile control that took it last, or its fallback), then to the
  last resort the caller passes: the bell.

## The contract

`NotificationRepository` (`types/notification-repository.ts`) is the whole boundary. It has five
operations, and each one returns a promise:

| Operation        | Resolves with                               |
| ---------------- | ------------------------------------------- |
| `record(drafts)` | the new records, unread, with generated ids |
| `list()`         | every record, newest first                  |
| `countUnread()`  | how many records are unread                 |
| `markAllRead()`  | nothing; every record is read afterwards    |
| `claim(owner)`   | nothing; another owner starts from the seed |

A `NotificationRecord` holds only `id`, `kind`, `messageKey`, the optional `messageValues` the key
interpolates, `createdAt` (epoch milliseconds) and `read`. It stores an i18n key and its values,
never translated text, and carries no action. The values come from two places only: a social link
result in settings, whose one value is the provider name (`provider: Google`), and the
`data.values` of a broadcast event, kept with whatever names and strings the service sent (see
"Broadcast events"). They are interpolation variables and nothing else, and they must not carry
personal data (an e-mail, a name, a password, a token or a user id): the record cannot tell such a
value from any other, and a broadcast reaches every subscriber.

## The in-memory adapter and its seed

`InMemoryNotificationRepository` (`repositories/in-memory-notification-repository.ts`) keeps its
records in the instance, so a reload starts again from the seed. It touches neither the network
nor storage, and every operation resolves on a microtask. The file exports the class, the frozen
`NOTIFICATION_SEED` and a default instance built from that seed, so tests and Storybook import one
seed.

The seed holds three success rows: `seed-1` unread and `seed-2` and `seed-3` read. Their message
keys live in this feature's own lazy catalog (`i18n/`, namespace `notification_center`), and their
texts equal the shipped `settings.toasts.password_changed`, `email_sent` and `saved` texts.
`tests/unit/modules/user/features/notifications/i18n/seed-copy.test.ts` turns red when the
settings copy changes and the seed does not follow.

## Isolation rule: no user-module imports

Nothing in this folder may import from the rest of `src/modules/user/`; the dependency-cruiser rule
`notifications-feature-self-contained` fails the build on such an import. The feature reaches only
shared code outside the module: the port (`src/lib/notifications`, the hooks in `src/hooks/`),
shared components (`ui-app-header`, `ui-bell-notice`, `ui-notification-history`,
`ui-notification-outlet`), `src/lib/reliability`, `src/lib/locale-catalog`, `@/i18n`, the runtime
setting reader (`src/config/runtime/app-config-source`) and the route and registrar types. The
public barrel (`index.ts`) exports types only.

## The token and the hook seam

`NOTIFICATION_TOKENS.NotificationRepository` (`tokens.ts`) is the DI token, and
`NotificationsRegistrar` (`di.ts`) registers the in-memory singleton under it by value.
`src/config/dependency-injection-config.ts` applies the registrar with one import and one array
entry, after the user module registrar. Nothing in `src/` resolves the token today: the
registration is the seam for container code.

The container-free shell cannot resolve the token: resolving it would load tsyringe and the
composition root on the paint path of every protected page. `useNotificationRepository()`
(`hooks/use-notification-repository.ts`) reads `NotificationRepositoryContext`, exported from the
same file. Its default value is the singleton, and a unit test resolves the token and asserts it
is that very instance. The bell, the recorder and the broadcast hook never read that value
directly: the slot calls `useSessionRepository()`, which wraps it, or the value of a provider
placed around the slot, in a `SessionNotificationRepository`, and provides the wrapper to
everything below. A real adapter replaces the wrapped value and keeps the wrapper, so it has to
change two places: the registration in `di.ts` and the instance the hook returns at the slot (the
context default, or a `NotificationRepositoryContext.Provider` around the slot). Changing the
registration alone leaves the bell on the mock, and that unit test fails. Storybook's
`withFreshNotificationRepository(seed?)` provides a new `InMemoryNotificationRepository` per story
through that context, so one story marking rows read never reaches the next.

`features/notifications/di.ts` is not in `DI_COMPOSITION_ROOTS` (`.dependency-cruiser.js`), whose
module entry is `^src/modules/[^/]+/config/di[.]ts$`, so the
`no-di-config-import-outside-composition-root` rule does not guard it. The boundary rules do: an
importer outside the module is stopped by `no-module-internal-imports` (the aggregator is its one
exemption), a sibling feature by `no-cross-feature-imports`, and the module's shared layers by
`no-feature-internal-imports`. The file imports tsyringe as a type only. The gap is recorded here
rather than closed by widening that list.

## Hooks

All hooks in `hooks/` are container-free. The ones that read or write the history reach the
repository through `useNotificationRepository()`.

- `useNotificationRecorder(report)` records every raise of the outlet store once and reports a
  failed write as `app-shell:notifications-record`. The store's `recorded` field holds the revision
  of the last recorded raise, so the batch raised before this lazy slot mounts is recorded on mount
  and a remount never records a batch twice. The store keeps every batch nobody has recorded, in
  order, and drops them once they are recorded; a batch whose page was left before the mount is not
  recorded. A batch counts as recorded when its write starts, so a rejected write is reported and not
  tried again, on a remount either; the outcome stays shown and announced.
- `useNotificationHistory(revision, report)` returns the records newest first, the unread count,
  `markAllRead` and `refresh`; it reloads on mount, on each revision and after `markAllRead`. A
  rejected `list` or `countUnread` is reported as `app-shell:notifications-list` and keeps the last
  snapshot; a rejected `markAllRead` is reported as `app-shell:notifications-mark-read` and leaves
  the rows unread.
- `useBellDisclosure(layout)` owns the bell's open state, `visited` and `opens`, the number of
  times the panel was opened. Opening dismisses the
  merged card; an outcome raised while the panel is open is listed there, and its card waits until
  the panel closes. A pointerdown outside, focus leaving the bell wrapper or arriving elsewhere, a
  route change and a layout change close it. Escape closes it and focuses the bell when the key lands
  on the panel or when nothing holds focus, never when another control takes it. It is built from
  `useBellEscape`, `useBellOutsideClose`,
  `useBellFocusOut`, `useBellDismissal` and `useBellContextClose`.

- `useSessionRepository()` wraps the adapter in a `SessionNotificationRepository`, which claims the
  history for the session before the first read or write, so another user of the tab starts from the
  seed however the earlier session ended and the same session keeps its rows. The slot provides it to
  everything below. A claim that rejects fails the waiting operation, which its caller reports, and
  the next operation claims again; nothing is read or written before a claim succeeds.
- `useBroadcastEvents(report)` opens the GraphQL subscription `events` while the
  `notificationEventsUrl` setting names a service and the flag `broadcastEvents` is on, records each
  event as unread through `useBroadcastRecorder`, reports a refused subscription as
  `app-shell:notifications-subscription`
  (a `BroadcastRefusalSignal`), and returns how many events were recorded; the slot adds it to the
  recorder's revision, so the bell reloads for either.
- `useBroadcastRecorder(report)` records one broadcast draft, counts the drafts whose write
  succeeded and reports a rejected write as `app-shell:notifications-record` without counting it.

## Broadcast events

[notification-service](https://github.com/VilnaCRM-Org/notification-service) streams the events of
one Kafka topic. It stores nothing and authorizes no subscriber: its `SECURITY.md` forbids anything
meant for one user on the topic. The owner therefore decided on 2026-11-23 that the bell takes
**broadcast events only**, and only when `APP_CONFIG_NOTIFICATION_EVENTS_URL` is set. The flag
`broadcastEvents` must be on as well (issue #417), because the public gateway has no route for the
service yet ([`docs/feature-flags.md`](../../../../../docs/feature-flags.md#broadcastevents)).
Personal notifications wait for authorized subscriptions there (filtering by user).
user-service #526 publishes account events to the topic behind a switch that stays off until then,
and #527 was closed as not planned. The CRM reads the service through GraphQL only (owner decision of
2026-12-01, [ADR-004](../../../../../docs/adr/004-notification-service-graphql-only.md)) and never
calls its REST stream, its WebSocket route or a REST inbox route.

- **Contract (ours, to be agreed with the service):** event type `crm.broadcast`, envelope
  `{ id, type, occurredAt, data: { code, values? } }`. `BroadcastEventParser` accepts the codes
  `maintenance_planned` and `new_version` and maps each to a `notification_center.broadcast.*` key
  of this catalog. The optional `data.values` is an object of string values the key interpolates
  (`{{name}}`), kept as the record's `messageValues` (`{ items: [{ name, value }] }`) whatever the
  names are, and translated as interpolation variables only; they must not carry personal data.
  Values that are not such an object, or hold anything but strings, are dropped while the event is
  kept. No other text in an event is shown, and the catalog key is always ours. An event with any
  other code, or with an `occurredAt` that is not an ISO 8601 date and time with seconds and a zone
  (`Z` or an offset) on a day that exists, is dropped. A broadcast records the kind `success`, the
  only kind beside `error`; a history row draws no icon, so the kind is not shown.
- **Request:** `BroadcastSubscriptionUrl` builds one GET to `/api/graphql` of the configured origin
  with two parameters, `query` and `variables`. The document is a constant, sent on one line:

  ```text
  subscription ($types: [String!]!, $lastEventId: String) {
    events(types: $types, lastEventId: $lastEventId) {
      id
      type
      data
    }
  }
  ```

  A first open sends `{"types":["crm.broadcast"]}` as `variables` and nothing else.

- **Reading:** the stream writes the events `next` and `complete`. `BroadcastResultParser` takes
  the envelope from `data.events.data` and hands it to `BroadcastEventParser`, which validates it.
  The envelope's own `data` is one level further in, so the `data.values` of the Contract bullet
  arrive at `data.events.data.data.values`. Blocks under any other event name are ignored.
- **Dedupe:** by the envelope id, never by `data.events.id`, which is the stream position. The
  service's sizing rule asks a client that keeps ids to reach back over the producers' retry
  horizon and the distance between the resume cursor and the last processed event. The page keeps
  a bounded window of the last 500 envelope ids. That covers the resume distance, because the page
  resumes from the last id it received. It covers a producer retry only while fewer than 500 other
  broadcasts arrive in between: with one low-volume type that is the expected case, not a
  guarantee. An envelope replayed after 500 newer distinct ids is recorded again. Raising the
  window, and sizing it for personal types, belongs to #408 task 3 (C6).
- **Resume:** there are two carriers of the position. The browser sends `Last-Event-ID` on its own
  reconnect. A stream the page reopens passes the last `id:` it saw as the `lastEventId` variable,
  and only when that is a decimal unsigned 64-bit integer.
- **Retry:** after a stream that was open is cut, the browser reconnects once by itself, at a
  delay the browser chooses and the page does not spread, and sends `Last-Event-ID`. The page
  retries everything else: a failed browser reconnect, a first request that cannot connect, and a
  request the browser closed (a 503, any other answer than 200, or a response that is not an event
  stream; the browser hides which). The page closes the source and reopens it after a delay that
  doubles from 1 s up to 30 s and is spread over its upper half, so during an outage the tabs do
  not return together.
- **Refusal:** an error result (`data` without `events`, and a non-empty `errors`) closes the
  stream and is never sent again; so does `complete`. An error result is reported once as
  `app-shell:notifications-subscription` (a `BroadcastRefusalSignal`) with its code, property path
  and violation code, never its message; an error without a token-shaped `extensions.code`, such as
  the document error of a schema that has no `events` subscription, is reported as `document_error`.
  A result that carries an event beside `errors` is read as an event.
- **Credentials:** no token and no cross-origin credentials (`withCredentials` stays off); an
  `EventSource` still sends the cookies of its own origin, so a stream served from the app's origin
  receives them.
- **Limits:** a page that loads receives live events only, and the in-memory records go with a
  reload, like every other record here.

## Components

- `BellNotifications` (`components/bell-notifications.tsx`) is the bell connector. It renders
  the enabled `HeaderIconButton` with its `disclosure` (the button draws the alert badge and the
  single unread-count description, `notification_center.bell.unread_count_*`, or none at zero), the
  always-present `UINotificationHistoryFrame` host its `aria-controls`
  names, and the merged outcome card. It reads
  `useNotificationHistory(revision)` and `useBellDisclosure(layout)`, anchors the panel under the
  bell through `useBellAnchor`, and registers this feature's catalog on `@/i18n` when the module
  evaluates, so the panel and the card translate on every protected page.
- `NotificationHistoryPanel` (chunk `notifications-history`) is the panel content. It mounts in
  the host on the first open and stays mounted, so its loader runs once unless it gave up; the
  host's deferred `RouteFallback` covers the wait. It receives the records and `onMarkAllRead` from
  the bell.
- `BellOutcomeNotice` (chunk `notifications-notice`) draws the shown items as `UIBellNotice`. It
  sits in its own `Suspense` with a `0 × 0` `aria-hidden` fallback, so neither the bell nor the
  badge suspends on it. Its edge is neutral for every kind; only the row icons keep the status
  colour.
- Each loader reports a final chunk failure as `app-shell:notifications-history` or
  `app-shell:notifications-notice` and resolves to an empty component, so the bell keeps
  working. `useRetryableChunk` loads that chunk again on the next open of the panel, or on the next
  recorded outcome or broadcast for the card, so a dropped connection does not cost the rest of the
  session.

- `NotificationsShellSlot` (`components/notifications-shell-slot.tsx`) is the shell slot of
  every protected page. It calls `useNotificationRecorder(onChunkFailure)`,
  which records each raise once and reports a rejected write as `app-shell:notifications-record`,
  and `useBroadcastEvents(onChunkFailure)`, and renders `BellNotifications` with the shell `layout`
  and the sum of both revisions, so the badge counts every recorded outcome and broadcast. It
  declares no `Suspense`: the shell slot factory's
  boundary waits for its chunk inside the fixed-size `BellSlotFrame`, and the panel and the card
  are caught by the boundaries `BellNotifications` owns.

The route contract `routes/index.ts` (`user.notifications`, no routes of its own) declares
`shell.notifications`, which lazily imports the slot as the `notifications-shell` chunk; the
route registry appends it, so the composer mounts the slot on every protected page.

## Chunks

| Chunk                   | Holds                                        | Loads                  |
| ----------------------- | -------------------------------------------- | ---------------------- |
| `notifications-shell`   | slot, recorder, broadcast subscription, bell | every protected page   |
| `notifications-history` | `NotificationHistoryPanel`                   | first open of the bell |
| `notifications-notice`  | `BellOutcomeNotice`, the merged card         | every protected page   |

## Extraction checklist

1. Move this folder (and its tests) to `src/modules/notifications/`.
2. Re-point `src/routes/registry.ts` and the `src/config/dependency-injection-config.ts` entry.
3. Rename this feature's catalog and owner paths in `config/i18n-catalog-policy.json`, and the path
   of `notifications-feature-self-contained` in `.dependency-cruiser.js`.
