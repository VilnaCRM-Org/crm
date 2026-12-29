# ADR-004: Read notification-service through GraphQL only

- Status: Approved
- Deciders: [@kravalg](https://github.com/kravalg)
- Date: 2026-12-01

**Technical Story**: The bell reads live broadcasts from notification-service. Issue
[#408](https://github.com/VilnaCRM-Org/crm/issues/408) moves that read from the service's REST event
stream to its GraphQL subscription, and its later tasks add an inbox and catch-up on the same
service.

## Context and Problem Statement

notification-service offers two ways in: a REST event stream (`/api/events/stream`) and a GraphQL
endpoint (`/api/graphql`) with a subscription `events` over server-sent events. The CRM bell used
the REST stream. The inbox and catch-up that follow in #408 tasks 2 and 3 would add a second
contract to the same service if they used REST for the inbox while the stream stayed on REST, or a
third if the stream moved to GraphQL and the inbox stayed on REST.

On 2026-12-01 the owner ruled that the CRM reads notification-service through GraphQL only, and
that the live stream uses the subscription in its GET form for a browser `EventSource`, with no
new dependency.

## Decision Drivers

- One contract per service: every read of notification-service goes through its GraphQL schema.
- No new runtime dependency. A new package would trip five gates: the ADR drift gate, the licence
  gate (`make lint-licenses`), the production dependency scan, the bundle budgets, and the
  `notifications-shell` heavy-edge test in `tests/unit/tooling/performance-serving.test.ts`, which
  fails on any `graphql*` or `@apollo/*` module reachable from the shell slot.
- The browser's own resume: an `EventSource` stores the `id:` line and sends it as `Last-Event-ID`
  on its own reconnect, so the page does not have to track a position for the common fault.
- A request the page builds uses constants and validates its `lastEventId` variable, so a page
  reopen never sends a malformed cursor. The browser's own reconnect does not pass through the
  page: it repeats the same URL and sends the stored `Last-Event-ID` header separately.
- The notifications feature may not import the auth feature's Apollo client, and a second client
  would put Apollo into the chunk every protected page loads.

## Considered Options

1. **A. A native `EventSource` with the GET form of the GraphQL request.**
2. **B. `graphql-sse` with the POST form.**
3. **C. An Apollo link.**
4. **D. A hand-written `fetch` stream reader.**

## Decision Outcome

Chosen option: **"A. A native `EventSource` with the GET form"**, because it adds no dependency,
trips none of the five gates, needs no preflight, and lets the browser carry `Last-Event-ID`.

- The CRM reads notification-service through GraphQL only. Live events arrive through the
  subscription `events` over server-sent events, opened with a native `EventSource` on
  `/api/graphql` with the query parameters `query` and `variables`. An inbox and catch-up, when
  they land, use GraphQL queries and mutations, never a REST route.
- `BroadcastSubscriptionUrl` builds the request from constants and admits only a decimal cursor of
  at most 20 digits that does not exceed the unsigned 64-bit maximum.
- `BroadcastEventClient` owns one stream: it reads each `next` block, drops duplicates by envelope
  id, stops for good on `complete` or on an error result, and reopens a closed source after a
  jittered backoff.
- `BroadcastRefusalSignal` carries a refused subscription to the observability boundary with only
  its code, property path and violation code in the message.
- `tests/unit/tooling/notification-graphql-only.test.ts` fails when `src` names `/api/events`, when
  the feature holds an `/api/` literal other than `/api/graphql`, or when it uses `WebSocket`.
- **Retry rule.** The browser keeps the one reconnect that follows a cut of a stream that had
  opened, and in every other case the page closes the source and reopens it after a jittered,
  growing delay, passing its last position as the `lastEventId` variable.
- **Amendment of 2026-12-28 (issue #417).** The stream also needs the feature flag
  `broadcastEvents`, off by default. `notificationEventsUrl` is a required setting that names the
  public API gateway, which has no route for the subscription yet, so the setting alone would make
  every protected page retry for good. See
  [`docs/feature-flags.md`](../feature-flags.md#broadcastevents).

## Positive Consequences

- One contract per service, so tasks 2 and 3 do not reopen "REST inbox or GraphQL".
- No change to `package.json`, `bun.lock`, the CSP or the runtime configuration schema.
- A bell that resumes from its last position after a cut, by the browser or by the page.
- A guard that turns the boundary into a red `unit testing` check instead of a reviewer's memory.

## Negative Consequences

- The one browser reconnect after each cut is not jittered. It is bounded: tabs that lose a node
  together return together once, and from the second attempt each tab follows its own delay.
- A closed request hides its HTTP status, so a 4xx reads as a 503 and is retried. The page builds
  its URL from constants and a validated cursor, which rules out the 4xx a malformed request would
  get. A 4xx from the deployment, such as a 404 from a gateway without the route or a wrong
  configured origin, stays hidden and is retried after the same jittered, growing delay.
- One stream per tab.
- `BroadcastEventParser.parse` takes an `unknown` envelope. The typed-boundary rule TB-1 (d)
  allows an `unknown` parameter only on a method that narrows a caught error, so this one is a
  justified exception to TB-1 (d), recorded as a review item, not something the rule permits. The
  method narrows an unvalidated wire value, and nothing is known about the envelope until it has
  been checked. Keeping a `string` parameter would serialize the envelope the result parser has
  just parsed and parse it again for every event.

## Pros and Cons of the Options

### A. A native `EventSource` with the GET form

The page opens one `EventSource` on the GraphQL endpoint with the document and variables in the
query string.

#### Good (A)

- No new dependency, no extra chunk weight, and no preflight for a cross-origin request.
- The browser resumes by itself with `Last-Event-ID`.
- One small test double of a browser API.

#### Bad (A)

- The page owns the retry loop for every failure the browser does not keep.
- The status of a closed request is not visible.

### B. `graphql-sse` with the POST form

A client library sends the subscription as a POST and reads the stream itself.

#### Good (B)

- It exposes the status of a failed request and ships its own retry.

#### Bad (B)

- A new production dependency that trips five gates: the ADR drift gate, the licence gate, the
  production dependency scan, the bundle budgets, and the `notifications-shell` heavy-edge test.
- A preflight on every open, and a second retry loop beside the page's own.

### C. An Apollo link

The subscription goes through a link of the Apollo client.

#### Good (C)

- It reuses a library the repository already ships.

#### Bad (C)

- It needs B or A underneath, because the installed `HttpLink` sends no `text/event-stream` range.
- It breaks the feature boundary or doubles Apollo, and it trips the same five gates, the
  heavy-edge test among them, because Apollo would sit in the chunk every protected page loads.

### D. A hand-written `fetch` stream reader

The page reads the response body and parses the event stream itself.

#### Good (D)

- It sees the HTTP status, so it can tell a 4xx from a 503.

#### Bad (D)

- An event-stream line parser and a self-managed reconnect under a 100 % coverage and mutation bar.
- Little benefit here: the request is built from constants and a validated cursor, so a 4xx can
  only come from the deployment, not from the request.

## Links

- [Issue #408](https://github.com/VilnaCRM-Org/crm/issues/408)
- [notification-service ADR 0021, GraphQL subscriptions over server-sent
  events](https://github.com/VilnaCRM-Org/notification-service/blob/e0dd2f36/docs/adr/0021-graphql-subscriptions-over-server-sent-events.md)
- [notification-service streaming protocol](https://github.com/VilnaCRM-Org/notification-service/blob/e0dd2f36/docs/streaming-protocol.md)
- [Planning bundle: architecture](../../specs/408-graphql-notification-subscription/planning-artifacts/architecture-408-graphql-notification-subscription-2026-12-01.md)
