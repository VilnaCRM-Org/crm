---
status: complete
workflowType: research
project_name: crm
date: 2026-12-01
feature: graphql-notification-subscription
issue: 408
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/408
author: 'analyst, autonomous run'
inputDocuments:
  - https://github.com/VilnaCRM-Org/crm/issues/408
  - src/modules/user/features/notifications/README.md
  - src/modules/user/features/notifications/utils/broadcast-event-client.ts
  - src/modules/user/features/notifications/utils/broadcast-event-parser.ts
  - src/modules/user/features/notifications/hooks/use-broadcast-events.ts
  - src/modules/user/features/notifications/types/broadcast-event.ts
  - src/config/runtime/README.md
  - SECURITY.md
  - .claude/skills/architecture/SKILL.md
  - config/di-collaborator-policy.js
  - config/metrics-policy.json
  - config/docs-policy.json
  - config/i18n-catalog-policy.json
  - tests/unit/utils/fake-event-source.ts
  - tests/e2e/utils/notification-footprint.ts
  - tests/utils/override-runtime-config.ts
  - specs/notification-visibility-variants/planning-artifacts/research-notification-visibility-variants-2026-11-11.md
  - notification-service@e0dd2f36:docs/streaming-protocol.md
  - notification-service@e0dd2f36:docs/adr/0021-graphql-subscriptions-over-server-sent-events.md
  - notification-service@e0dd2f36:.github/graphql-spec/spec
  - notification-service@e0dd2f36:features/graphql_subscription.feature
  - notification-service@e0dd2f36:crates/service/tests/integration/graphql_sse.rs
---

# Research: broadcast bell over the notification-service GraphQL subscription

This is the research for #408 task 1 and the first artifact of the
`408-graphql-notification-subscription` bundle, so it has no predecessor in the bundle. Its format
follows the committed [notification-visibility-variants research][nvv-research], which covers the
same feature area.

[nvv-research]: ../../notification-visibility-variants/planning-artifacts/research-notification-visibility-variants-2026-11-11.md

**Evidence base.**

- **CRM code:** worktree `/home/dima/Desktop/crm-worktrees/408-graphql-subscription`, branch
  `feat/408-graphql-notification-subscription`, at `59a3a299` (origin/main). CRM paths are
  repository-relative, and `path:line` refers to that commit. `notifications/` is short for
  `src/modules/user/features/notifications/`.
- **notification-service:** commit `e0dd2f36` (2026-11-30), the tip of `origin/main`, read with
  `git show` only. `SP:n` is line `n` of `docs/streaming-protocol.md` at that commit.
- **Issue text:** `gh issue view 408 -R VilnaCRM-Org/crm`, as rewritten on 2026-12-01.

**Decision under study.** On 2026-12-01 the owner decided that the CRM talks to notification-service
through GraphQL only:

- live events come from the subscription `events` on `/api/graphql` (GraphQL over SSE,
  notification-service ADR 0021);
- the future inbox and catch-up also use GraphQL;
- the CRM never calls `/api/events/stream`, `/api/events/ws` or the REST inbox routes.

**Scope of this plan.** #408 task 1, plus the two acceptance criteria it can satisfy:

- **AC2:** no request goes to the REST stream, the WebSocket route or a REST inbox route.
- **AC3:** an error result closes the stream with no resend; a 503 or a cut resumes after the last
  id with no duplicate envelope.

Tasks 2 to 5 are out of scope (§10), so the PR says "Refs #408".

## 0. Findings at a glance

1. **Today's client would receive nothing from the GraphQL endpoint.** It listens on the SSE event
   name `crm.broadcast` (`notifications/utils/broadcast-event-client.ts:41`), but the GraphQL stream
   writes only the event names `next` and `complete` (SP:432-444).
2. **Operation faults reach the page.** Validation and document errors come back as a 200 stream:
   one error result, then `complete` (SP:467-470, SP:477).
   - Only query-string transport faults (414/400/422) and 503s arrive before the stream
     (SP:467-472).
   - The CRM builds its query string from constants, so a transport fault can only be a programming
     error, and unit tests of the URL builder guard against it.
   - This settles the crm-code scout's doubt: the client will not confuse an error result with a 503.
3. **A native `EventSource` with the GET form covers the protocol, with no new dependency.** It
   needs four things:
   - listeners for `next` and `complete`;
   - `close()` on `complete`;
   - leaving CONNECTING reconnects to the browser, which sends `Last-Event-ID`;
   - on CLOSED, reopening with the `lastEventId` variable after the existing jittered backoff.

   This is the shape of the service's own browser recipe (SP:596-623) and of today's client
   (`broadcast-event-client.ts:32-69`).

4. **The header wins over the variable** (SP:520). The browser's own reconnect resends the original
   URL, which may carry an older `lastEventId` variable, with a newer `Last-Event-ID`, and it still
   resumes correctly. Pinned by `crates/service/tests/integration/graphql_sse.rs:157-180`.
5. **The dedupe key's location changes.** The key is still the envelope `id`, now found at
   `data.events.data.id`. `data.events.id` is the stream position, which is the `id:` line and the
   cursor (SP:339, SP:539).
6. **The REST route appears only in one source file and its test.** A grep for `/api/events` hits
   `broadcast-event-client.ts:3` and `broadcast-event-client.test.ts:48,74,136` only. The docs say
   "stream" or "SSE" and never spell out the route.
7. **The e2e "no notification request" assertions are vacuous for AC2.** The setting is empty in
   e2e (`docker-compose.test.yml:21`), so no stream ever opens. A mocked GraphQL-over-SSE spec is
   feasible with limits (§7).

## 1. Current state

### 1.1 `BroadcastEventClient` (`notifications/utils/broadcast-event-client.ts`)

- **Route:** `STREAM_PATH = '/api/events/stream'` (`:3`). `new URL(STREAM_PATH, base)` (`:45`)
  resolves an absolute path, so a path prefix in the setting is dropped.
- **Query:** `types=<parser.type>`, plus `lastEventId=<cursor>` only when the cursor is not null
  (`:46-47`).
- **Credentials:** `new window.EventSource(url)` with no init (`:33`), so `withCredentials` is false.
- **Listener:** `addEventListener(parser.type, …)` (`:41`); the SSE event name is `crm.broadcast`.
- **Cursor:** `frame.lastEventId || null`, set before parsing (`:52`), so a garbage frame still
  advances it.
- **Dedupe:** a `Set` of envelope ids; the oldest is evicted once the size exceeds `SEEN_LIMIT = 500`
  (`:9`, `:59-63`).
- **Open:** `onopen` resets `attempt` to 0 (`:35-37`).
- **Error:** `onerror` calls `retry()` only when `readyState === CLOSED` (`:38-40`). Otherwise the
  browser's own reconnect runs.
- **Backoff:** `min(30 000, 1 000 · 2^attempt) · (0.5 + random / 2)`, then `connect()` again
  (`:65-69`).
- **Stop:** the closure from `open()` clears the timer and closes the source (`:24-30`). There is no
  stopped flag.
- **`complete`:** no handling.
- **Metrics load:** 7 methods and 5 closures (`:26`, `:35`, `:38`, `:41`, `:68`).

The options `{ base, parser, receive }` arrive through the constructor (`:22`). This is the DI seam:
the client value-imports nothing, which keeps it inside the DI collaborator policy (§5.2).

### 1.2 `BroadcastEventParser` (`notifications/utils/broadcast-event-parser.ts`)

- `type = 'crm.broadcast'` (`:13`) plays three roles today: the SSE event name, the `types` query
  value and the envelope type check.
- `parse(text)` runs `JSON.parse` inside try/catch and returns `null` on failure (`:15-21`). Its
  input is the **bare envelope** as a string.
- `eventOf` (`:23-33`) requires:
  - `type === 'crm.broadcast'`;
  - a string `occurredAt`;
  - a non-empty string `id`;
  - a code known to `MESSAGE_KEYS`, a `Map<unknown, …>` so prototype keys miss (`:5-8`);
  - an instant on a day that exists, in the `T..:..:ss(.f)` form with `Z` or an offset (`:10`,
    `:35-40`).
- It returns `{ id, draft: { kind: 'success', messageKey, createdAt } }` and never carries event
  text.
- The GraphQL envelope is equal to the REST `data:` line (SP:341), so all the validation carries
  over. Only the entry point changes: the envelope arrives as a nested **value** at
  `data.events.data`, not as a JSON string.

### 1.3 Hook, mount and types

- **Hook** (`notifications/hooks/use-broadcast-events.ts:16-26`): reads
  `appConfigSource.url('notificationEventsUrl')`.
  - When the setting is undefined, it opens nothing.
  - Otherwise it builds `new BroadcastEventClient({ base, parser: new BroadcastEventParser(),
receive })` and returns `open()`'s stop function as the effect cleanup.
  - `receive` records the draft through `repository.record`. It counts the draft on success and
    reports `'app-shell:notifications-record'` on rejection.
- **Mount** (`notifications/components/notifications-shell-slot.tsx:13`): adds the count to the
  recorder revision. The slot is in the `notifications-shell` chunk on every protected page
  (`notifications/README.md:199`).
- **Types** (`notifications/types/broadcast-event.ts:1-21`): `BroadcastEvent`,
  `BroadcastEventReader { type; parse(text) }`, `BroadcastEventReceiver`, `BroadcastEventStop` and
  `BroadcastEventClientOptions`.

### 1.4 Configuration and CSP

- `src/config/runtime/app-config-source.ts:31-35`: `url()` returns an absolute http(s) URL, or
  `undefined`.
- `app-config-schema.ts:18` declares `notificationEventsUrl` as `HttpUrl.optional()`.
  `scripts/render-app-config.js:39` renders it.
- **CSP:** `config/security-headers.json:52-58` lists `APP_CONFIG_NOTIFICATION_EVENTS_URL` under
  `connectSrcFromEnv.runtime`, and `scripts/security-headers.js` keeps only the **origin**, so
  `/api/graphql` on the same origin needs **no CSP change**. `connect-src` also holds `'self'`
  (`config/security-headers.json:44`).
- `docker-compose.test.yml:21` passes `APP_CONFIG_NOTIFICATION_EVENTS_URL=${…-}`, empty by default.

### 1.5 Tests that pin today's behaviour

Under `tests/unit/modules/user/features/notifications/` unless the path says otherwise:

- `tests/unit/utils/fake-event-source.ts`: `send()` fires only the `crm.broadcast` listener
  (`:37-39`), and `fail(state)` sets `readyState` and calls `onerror`.
- `utils/broadcast-event-client.test.ts`, 12 tests:
  - the exact REST URL (`:48`, `:74`, `:136`), loaded through `loadIsolated` (`:35`);
  - `withCredentials` is false (`:52`);
  - an empty id gives no cursor (`:67`);
  - duplicates, and the 500-id window;
  - no reopen on a non-CLOSED error;
  - the cursor taken from a garbage frame;
  - the backoff sequence and jitter;
  - stop during backoff, and stop while open.
- `utils/broadcast-event-parser.test.ts`: codes, instants, 15 drop cases, non-object frames, and no
  text leak.
- `hooks/use-broadcast-events.test.tsx`, 5 tests: no setting, record and count, a failed record,
  reopen on a new reporter, and close on unmount.
- `components/notifications-shell-slot.test.tsx:142-184`: the badge goes 1→2, and an outcome plus a
  broadcast gives 3.
- `tests/integration/modules/user/features/notifications/broadcast-events.integration.test.tsx`,
  3 tests: mixed frames, and `lastEventId=900` after a CLOSED reopen (`:81`).
- `tests/builders/broadcast-event.ts`: an envelope builder only, with no GraphQL result builder.

**E2E.** `tests/e2e/utils/notification-footprint.ts:11-12` records `fetch`, `xhr`, `eventsource` and
`websocket` requests that match `/notification|settings\.toasts|\/api\/events\//i`. The `[]`
assertions in `bell-history.spec.ts:105-115` and `settings-save.spec.ts:245-281` pass only because
the setting is empty.

## 2. Target protocol (notification-service `e0dd2f36`)

### 2.1 Field and request

- **Schema** (`.github/graphql-spec/spec:2-9,57-60`):
  `events(lastEventId: String, projectId: String, types: [String!]!, userId: String): Event!`,
  where `Event { data: JSON! id: String! type: String! }`. There is no mutation root.
- **Types:** 1 to 100 names matching `^[a-z][a-z0-9]*([._-][a-z0-9]+)*$`; `crm.broadcast` matches
  (SP:337). Broadcasts have no scope, so task 1 sends neither `userId` nor `projectId`.
- **Complexity:** `data` costs 501 of the 1 000 limit, so it is selected exactly once.
  `{ id type data }` costs 504 and runs (SP:342). Do not alias the field, because the result key is
  the response name (SP:344).
- **GET form** (SP:402-418): `/api/graphql?query=…&variables=<JSON object>`, encoded as
  `application/x-www-form-urlencoded`, which `URLSearchParams` produces.
  - Unknown parameters are ignored.
  - A known parameter given twice is a 400.
  - `variables` that is not a JSON object is a 422.
  - `query` may hold up to 4 096 characters.
- **Accept:** a browser `EventSource` always sends `Accept: text/event-stream`, which selects the
  stream (SP:348-368).

The document the issue fixes:

```text
subscription ($types: [String!]!, $lastEventId: String) {
  events(types: $types, lastEventId: $lastEventId) {
    id
    type
    data
  }
}
```

The first open sends `variables` = `{"types":["crm.broadcast"]}`. A left-out variable does not count
as a carrier (SP:520), so one constant document serves both the first open and every reopen.

### 2.2 Head and blocks

The answer is `200` with `content-type: text/event-stream`, `cache-control: no-cache` and
`vary: accept`, plus CORS headers for an allowed origin (SP:422-428). Exactly four kinds of block are
written (SP:432-445):

| Block               | Bytes                                        | When                       |
| ------------------- | -------------------------------------------- | -------------------------- |
| keep-alive comment  | `:\n\n`                                      | first; then every 15 s     |
| subscription result | `event: next\nid: <pos>\ndata: <result>\n\n` | once per event             |
| single result       | `event: next\ndata: <result>\n\n`            | query result or error      |
| complete            | `event: complete\ndata:\n\n`                 | after a single result only |

- **Subscription result:**
  `{"data":{"events":{"id":"<pos>","type":"…","data":{<envelope>}}}}`. The envelope members are
  `id` (a lowercase UUID), `type`, `occurredAt` and `data`, in that order (SP:45-58, SP:341).
- **No other names or fields:** no other event name and no `retry:` field is ever written (SP:444),
  so `onmessage` never fires.
- **Single result:** it has no `id:` line, so it never changes the browser's last event id
  (SP:442).

### 2.3 Answers before the stream and inside it

The service answers by the first rule that applies (SP:462-474):

1. A CORS preflight is answered by the CORS layer.
2. A GET transport fault gets a 414, 400 or 422 problem, and no stream.
3. A document error, or a breach of the one-root-field rule, gets a 200 stream holding one error
   result and then `complete`.
4. Invalid `events` arguments, a malformed cursor included, are answered the same way as rule 3.
5. A node that is shutting down, starting or at capacity answers with a 503 problem and no stream.
   An expired request budget before the head is also a 503.
6. Otherwise the subscription stream opens.

An error result looks like `{"data":null,"errors":[{"message":"The request failed validation.",
…,"extensions":{"code":"VALIDATION_FAILED",…}}]}` (SP:497-503).
`features/graphql_subscription.feature` pins rules 3 and 4 for both forms (`:58-84`) and the 503
(`:86-100`).

### 2.4 Cursor

- **Carriers:** the `Last-Event-ID` header and the `lastEventId` argument or variable. Each carrier
  that is present must hold a decimal u64. A malformed argument is an error result even beside a
  valid header (SP:520).
- **Precedence:** when both carry a cursor, **the header wins**. Pinned by SP:520,
  `graphql_sse.rs:157-180` and `graphql_subscription.feature:26-56`.
- **No cursor** means live events only.
- **`0` replays every retained event**, up to `EVENT_REPLAY_MAX_EVENTS`. Never send `0`, or `''`
  (malformed, so it gets an error result), as a default.

### 2.5 Endings and retry

- A subscription stream **never** writes `complete`. It ends without one when the node shuts down,
  when a replay cannot read Kafka, or when the reader stops; each of these means "resume"
  (SP:528-535).
- `complete` follows only a single result and means "finished, do not send again" (SP:535, SP:545).
- An error result followed by `complete` is never resent unchanged. The same holds for a 400, 413,
  414, 415 or 422 (SP:545).
- A 503, or a stream that ended without `complete`, is retried after a growing, jittered delay:
  `min(30 s, 1 s · 2^attempt) · [0.5, 1]`, with `attempt` reset once a stream opens (SP:270). This
  is the same formula as today's `retry()`.

### 2.6 Delivery and dedupe

- **Delivery** is at least once, in id order. The service removes no duplicates, and a producer
  that writes twice produces one envelope id and two event ids (SP:186-191, SP:539).
- **Dedupe** is therefore keyed on `data.events.data.id`. On one connection the ids strictly
  increase (SP:522).
- **Dedupe memory** should reach back over the producers' retry horizon and the resume distance
  (SP:188). Today it holds 500 ids.

### 2.7 What a browser `EventSource` can see

These points come from the protocol's own text (SP:273, SP:596):

- **Open stream ends:** the browser reconnects by itself with `Last-Event-ID`, after its own default
  delay (no `retry:` field is sent); `readyState` is `CONNECTING`.
- **Non-200 answer or wrong MIME type:** the source closes, `readyState` is `CLOSED`, and `error`
  fires. The page cannot read the status. It validates its types and cursor before connecting, so a
  refusal it sees is treated as a 503 or a network fault and retried with the growing delay.
- **No `close()` on `complete`:** the browser treats the end of the body as a cut and resends the
  failed request (SP:596).

## 3. Gap analysis

| #   | Concern           | Today                        | Target                               |
| --- | ----------------- | ---------------------------- | ------------------------------------ |
| G1  | Route             | `/api/events/stream`         | `/api/graphql`                       |
| G2  | Request           | `types`, `lastEventId` query | constant `query` + `variables` JSON  |
| G3  | Event name        | `crm.broadcast`              | `next`, `complete`                   |
| G4  | Payload           | bare envelope string         | envelope at `data.events.data`       |
| G5  | Error result      | n/a                          | `{data:null,errors}`: no envelope    |
| G6  | `complete`        | not handled                  | `close()`; no reconnect, no backoff  |
| G7  | Dedupe key        | envelope `id`                | `data.events.data.id` (same meaning) |
| G8  | Cursor source     | `frame.lastEventId`          | the `id:` line, so the same          |
| G9  | Reopen carrier    | `lastEventId` query param    | `lastEventId` variable               |
| G10 | Browser reconnect | left to the browser (`:39`)  | same; the header beats a stale var   |
| G11 | 503 / CLOSED      | jittered backoff             | same formula                         |
| G12 | Parser entry      | `parse(text: string)`        | an envelope value, after unwrapping  |
| G13 | Test fake         | `crm.broadcast` only         | `next` and `complete` by name        |
| G14 | Docs              | "protocol over SSE"          | `events` on `/api/graphql`           |

**G10 against the issue wording.** The issue says that "a 503 or a stream that ends without
`complete` is retried with the current backoff". The same issue says that "the browser sends
`Last-Event-ID` itself when it reconnects". With a native `EventSource`, a cut stream is retried by
the browser's own reconnect while the source is CONNECTING, not by the page backoff, which runs only
after CLOSED. The page cannot stop the browser's reconnect without closing the source.

> Assumption: AC3 ("resumes after the last event id with no duplicate envelope") is met by the
> browser's reconnect, which carries the header, followed by the page's dedupe. The plan therefore
> keeps today's split: the browser owns CONNECTING, and the page backoff owns CLOSED. The service's
> browser recipe does the same (SP:615-616). The architecture stage may override this with
> evidence, for example by closing on every `error` so that every retry is jittered, at the cost of
> the header-based resume.

**An error result whose `complete` never arrives.** If the stream is cut between an error result and
its `complete`, the browser reconnects. It then resends a request the protocol says must not be
resent. This is open choice C4 (§9).

## 4. Transport options (evidence for the architecture stage)

| Option                     | New runtime dependency | Resume                        |
| -------------------------- | ---------------------- | ----------------------------- |
| A. `EventSource`, GET form | none                   | browser header, page variable |
| B. `graphql-sse`, POST     | `graphql-sse`          | `headers()` function          |
| C. Apollo link             | `graphql-sse`          | through B                     |
| D. `fetch` stream reader   | none                   | page sets the header          |

- **A. `EventSource` with the GET form.** This is the form the issue names: "GET form for a browser
  `EventSource` (no new dependency)". The protocol says the GET form "exists for the browser
  `EventSource`" (SP:404). It needs no preflight cross-origin (SP:541), and the existing DI seam and
  metrics shape carry over.
- **B. `graphql-sse` with the POST form.**
  - It retries 4xx transport problems too, up to `retryAttempts` (ADR 0021 point 5), and then calls
    `error`, so the CRM would still need its own resubscribe loop.
  - It must keep `singleConnection: false`, because that mode's PUT gets a 405 (SP:670).
  - The POST is preflighted cross-origin (SP:541).
  - `graphql-sse` is in neither `package.json` nor `bun.lock`. `graphql-ws@6.3.0` is only a
    transitive dev dependency and speaks a WebSocket protocol the service does not serve.
  - A new production dependency trips four gates: ADR drift (`package.json` `dependencies`), the
    license gate, the Trivy production closure and the bundle budgets. On top of that, the DI policy
    allows only `tsyringe`, `reflect-metadata` and `uuid` as third-party imports in `utils/`.
- **C. An Apollo link.** The installed `@apollo/client` 3.14.1 `HttpLink` sends a multipart
  `Accept` (`node_modules/@apollo/client/link/http/createHttpLink.js:92-100`). The service answers
  such a request on JSON with "Subscriptions are not supported on this transport." (SP:352,
  SP:370). Apollo therefore works only through a graphql-sse or `EventSource` custom link. Apollo is
  also deferred off the auth paint path.
- **D. A `fetch` stream reader.** It can read the HTTP status and follow rule 4 exactly (SP:273).
  The cost is an SSE line parser (event, id, data, comments, CRLF, chunk boundaries) and a
  self-managed reconnect. jsdom supports this (`tests/jsdom-fetch-environment.cjs` injects
  `ReadableStream`, `TextDecoder` and `AbortController`). But all that code falls under 100 %
  coverage and the mutation gate with no matching benefit, because a constant query string cannot
  produce a transport fault.

> Assumption: the analyst recommends option A to the architecture stage, which makes the final
> call. A adds no runtime dependency and no parsing surface. It keeps the DI seam and matches both
> the issue text and the service's browser recipe. A page can implement every protocol rule it can
> observe. The one it cannot observe, telling a 4xx from a 503, is covered by unit tests of the URL
> builder.

## 5. Constraints and gates

### 5.1 Code metrics (`config/metrics-policy.json`)

- **Per file:** at most 10 functions, 6 closures and 15 in total (`:14-16`).
- **Per function:** LLOC ≤ 10, cyclomatic ≤ 10, cognitive ≤ 15, exits ≤ 3, arguments ≤ 3.
- **Per class:** at most 8 public methods and 2 public attributes.
- **Effect on the client:** it already has 5 closures, and a `complete` listener makes 6, the cap.
  Reading `next` results with an `errors` branch inside the client would go over the cap. That work
  has to move to a collaborator (a result reader or parser), and probably also a request or address
  builder.

### 5.2 DI collaborator policy (`config/di-collaborator-policy.js`)

- `src/modules/*/features/*/utils/**/*.ts` is a gated scope (`:43`), and neither broadcast file is
  exempt.
- A logic class may not value-import a sibling project class. The only third-party value imports
  allowed are `tsyringe`, `reflect-metadata` and `uuid` (`:381`).
- A new collaborator class (a request builder or result reader) therefore arrives through
  `BroadcastEventClientOptions` and is built in the hook. Hooks are exempt: see
  `new BroadcastEventParser()` at `use-broadcast-events.ts:25`.
- A `graphql-sse` import inside `utils/` would fail ESLint.
- The precedent for a container-free GraphQL fetch transport is
  `settings/utils/current-user-client.ts` (exempted at `:226-230`). Option A needs no such
  exemption.

### 5.3 Feature boundary

The depcruise rule `notifications-feature-self-contained` (`.dependency-cruiser.js:605-611`) blocks
imports from the rest of `src/modules/user/**`, so the settings GraphQL client and `lib/api-errors`
cannot be reused. Only `@/lib/**` and `@/config/**` remain open. jscpd allows zero clones, so a
fetch transport cannot be copied in either.

### 5.4 Naming and type files

- Classes need an approved suffix from `config/class-naming-policy.js`, such as `*Client`,
  `*Parser`, `*Builder`, `*Detector`, `*Handler`, `*Mapper`, `*Strategy` or `*Source`. `Manager`,
  `Helper` and `Util` are banned.
- Every new interface or type lives under `types/` (issue #88). The GraphQL result shape goes in
  `types/broadcast-event.ts` or in a new sibling type file.
- Non-React `.ts` files may not use `static` members or free functions.

### 5.5 Mutation and coverage

- Every non-type `.ts`/`.tsx` under `src` is mutated (`scripts/ci/mutation-scope.mjs:10-23,62-66`).
  The `break` threshold is 100 and `ignoreStatic` is true.
- Module constants are evaluated at import, so each needs a `loadIsolated` test to be killable. That
  covers the query text, the path, the variable names, the delays and the limit. The pattern is
  today's URL test at `broadcast-event-client.test.ts:35`.
- Branches that need an explicit kill:
  - `errors` present vs absent;
  - `data.events` missing;
  - `data` that is not an object;
  - an empty `lastEventId` (the `|| null` case, `:67` today);
  - the first open without the variable vs a reopen with it;
  - `complete` closes the source and schedules nothing;
  - a stop after `complete`.
- Jest coverage must be 100 % on every dimension, in both the unit and integration roots.

### 5.6 Other repository rules

- **Console gate:** an unexpected `console.error` or `console.warn` fails a Jest test, so the client
  must not log an error result.
- **No suppressions or comments:** no `eslint-disable`, no `@ts-ignore`, and no added explanatory
  comments (owner rule).
- **Faker builders:** `tests/builders/` provides the envelope, and needs new result and error-result
  builders.
- **i18n:** there is no new key. Both `config/i18n-catalog-policy.json:87` and `CLAUDE.md:2022`
  name `utils/broadcast-event-parser.ts` as a catalog owner. Renaming or moving that file means
  updating both in the same change, or `make lint-i18n` fails.
- **Markdown:** markdownlint with a 100-character limit that includes tables and code blocks
  (`.markdownlint.yaml:69-81`), plus Prettier.
- **ADR drift:** `src/config/**` is a significant path (`config/docs-policy.json:62`), and the glob
  also matches `.md` files. Editing `src/config/runtime/README.md` alone therefore trips the gate.
  The PR then needs one of: a changed `docs/adr/NNN-*.md`, a whole-line `[no-adr]` in the PR body,
  or the `adr:not-required` label. A change to the `package.json` `dependencies` map (options B and
  C) also trips it. The next ADR number is 004 (`docs/adr/` holds 001 to 003).

### 5.7 Machine limits

Jest, tsc, rsbuild, Playwright, Docker and `make` do not run on the host during planning. Later
stages run the heavy gates one at a time under the owner's global limits, or leave them to CI.

## 6. Surface area

### 6.1 Source

Under `src/modules/user/features/notifications/`:

- MODIFY `utils/broadcast-event-client.ts`: the GraphQL route, `next` and `complete` listeners, and
  the variable carrier.
- MODIFY `utils/broadcast-event-parser.ts`: take the envelope as a value; `type` still drives the
  `types` variable and the envelope check.
- MODIFY `types/broadcast-event.ts`: the reader and options shapes, and the GraphQL result type.
- MODIFY `hooks/use-broadcast-events.ts`: build and inject the new collaborators.
- NEW, depending on the architecture: `utils/<request>-builder.ts` (the URL) and
  `utils/<result>-parser.ts` (reading `next` results).
- No change to `components/notifications-shell-slot.tsx`, which only sums revisions.

### 6.2 Tests

Under `tests/unit/modules/user/features/notifications/` unless the path says otherwise:

- MODIFY `tests/unit/utils/fake-event-source.ts`: dispatch `next` and `complete` by name.
- REWRITE `utils/broadcast-event-client.test.ts`: the GraphQL URL, `complete`, error results and
  the variable on reopen.
- MODIFY `utils/broadcast-event-parser.test.ts`: the value entry point.
- MODIFY `hooks/use-broadcast-events.test.tsx` and `components/notifications-shell-slot.test.tsx`
  (`:142-184`): GraphQL blocks sent through the fake.
- MODIFY
  `tests/integration/modules/user/features/notifications/broadcast-events.integration.test.tsx`:
  the `lastEventId` variable (`:81`) and error results.
- MODIFY `tests/builders/broadcast-event.ts` and `tests/builders/index.ts` (`:11`): add result and
  error-result builders.
- NEW: a unit test for each new `utils/` class.
- CONDITIONAL: a mocked e2e spec under `tests/e2e/modules/user/features/notifications/` (§7).

### 6.3 Documentation

- MODIFY `src/modules/user/features/notifications/README.md` at `:5-6`, `:130-156` and `:199`. The
  "Delivery" bullet describes the subscription `events` over SSE: `next` and `complete`, dedupe by
  envelope id, the two cursor carriers, and the retry split.
- MODIFY `src/config/runtime/README.md` at `:91` and `:100-107`. The stream becomes the GraphQL
  subscription, and the path prefix is still dropped. This edit trips the ADR drift gate (§5.6).
- MODIFY `SECURITY.md` at `:266-286`. The stream is now the GraphQL subscription, and it still goes
  directly to the service until task 2.
- MODIFY `.claude/skills/architecture/SKILL.md` at `:276-278` and `:287-288`. notification-service is
  Rust (its README says "Rust 1.99.1 … in a workspace"), not Golang, and the CRM uses its GraphQL
  subscription over SSE.

  > Assumption: the skill line should name only duties the service README verifies, which are
  > real-time event delivery and the GraphQL subscription. The unverified "emails, alerting" claim
  > should be dropped rather than carried forward.

- CHECK the wording, with no change expected:
  - `CLAUDE.md:2819-2820` and `:3302-3303`; "opens no stream" stays true;
  - `AGENTS.md:1837`;
  - `.env.example:32-34` and `:68-70`;
  - the comment at `scripts/render-security-headers.js:6-9`.

  `CLAUDE.md` and `AGENTS.md` are long and change often, so re-check their line numbers at edit
  time.

- CONDITIONAL: NEW `docs/adr/004-*.md`, if the architecture stage chooses an ADR.
- Leave untouched: `specs/notification-visibility-variants/`, which is a historical record.
  `.github/copilot-instructions.md` mentions neither the service nor the stream.

### 6.4 Not touched

- `src/config/runtime/app-config-schema.ts`, `app-config-source.ts`, `types/app-config.ts` and
  `scripts/render-app-config.js`: the setting stays an origin.
- `config/security-headers.json`: the CSP is origin-only.
- `docker-compose.test.yml`: that is task 4.
- `package.json` and `bun.lock`, under option A.

## 7. E2E feasibility (mocked GraphQL-over-SSE answer)

**Harness pieces that already exist.**

- `overrideRuntimeConfig(page, config)` (`tests/utils/override-runtime-config.ts:20-47`) rewrites
  the inline `#app-runtime-config` block for one page.
  - A spec can set `notificationEventsUrl` to the app's own origin, `http://prod:3001`, which
    `'self'` in `connect-src` admits.
  - `tests/e2e/modules/user/features/auth/runtime-config.spec.ts` is the same-origin precedent.
  - No compose change is needed, and no other spec starts opening streams.
- `page.route('**/api/graphql?**', …)` can answer `200` as `text/event-stream` with a
  canned body. `tests/e2e/utils/two-factor-responses.ts:44,85-86` shows fulfilled responses.
  - The app's own GraphQL is on another origin and path (`REACT_APP_GRAPHQL_URL`, port 4000,
    `/graphql`).
  - The existing `**/graphql` stubs fall back on non-POST requests
    (`tests/e2e/utils/current-user-backend.ts:10`), so they do not swallow a GET to `/api/graphql`.
- `watchNotificationFootprint` already records `eventsource` requests. With the setting on, the
  assertion "no URL matches `/api/events/(stream|ws)`" becomes real AC2 evidence.

  > Assumption: `NOTIFICATION_PATTERN` does not match `/api/graphql`. The spec collects the
  > `/api/graphql` requests with its own `page.on('request')` listener rather than widening the
  > shared pattern, because widening it would change what two other specs assert.

- `page.clock` (`tests/e2e/utils/freeze-clock.ts:6`) drives the page's own `window.setTimeout`
  backoff.

**What an e2e can prove.**

1. The stream request is a GET to `/api/graphql` of resource type `eventsource`. Its `query` is the
   constant document, its `variables` are `{"types":["crm.broadcast"]}`, and nothing is sent to
   `/api/events/stream` or `/api/events/ws` (AC2).
2. A `next` block with a known code raises the bell badge.
3. When the first answer is a 503 and the next is a 200 stream, the page backoff reopens with
   `variables.lastEventId` (the 503 branch of AC3).

**What it cannot prove reliably.**

- **"An error result + `complete` never reconnects."** This is a timed negative.
  `waitForTimeout` is a lint error (`playwright/no-wait-for-timeout`), and the browser's reconnect
  timer is not under `page.clock`. Unit tests own this check.
- **The browser-reconnect path with `Last-Event-ID`.** `route.fulfill` delivers a finite body, so
  every mocked 200 stream reads as cut. The browser then reconnects after its own default delay
  (about 3 s in Chromium, unverified elsewhere), so the request count depends on timing.
  - The handler has to answer by call count and stop the loop, for example with an error result and
    `complete` on the second call.
  - Whether Firefox and WebKit show the browser-added header on `route.request()` is unverified,
    because no Playwright run is allowed during planning.
  - Conditional skips are lint errors (`playwright/no-conditional-in-test`, `no-skipped-test`), so a
    failure in one engine has no escape.
- **The console gate** (`tests/e2e/utils/fixtures.ts:49-79`). Lines starting `Failed to load
resource:` are already exempt. Firefox "connection interrupted" messages and MIME-type aborts on
  an `EventSource` may not be, and would need a per-test `allowedConsoleErrors` entry, visible in
  the diff.

> Assumption: whether to add the e2e spec is for the architecture stage to decide. The analyst's
> finding is that a narrow spec is **feasible**. It would cover AC2 and "a `next` block raises the
> badge", and it would end every mocked stream with an error result and `complete` so the request
> count is deterministic. Resume and never-resend belong to the unit and integration tests. A spec
> that depends on browser reconnect timing in three engines would be likely to flake, and the
> zero-flake policy forbids that. Tasks 4 and 5 (a real container, and CI against it) stay out of
> scope either way.

## 8. Implementation risks

- **R1. No `close()` on `complete`.** The browser would resend the failed request forever.
  - _Mitigation:_ a unit test that `complete` closes the source, opens no new one and schedules no
    timer.
- **R2. A 4xx caused by a malformed query string looks like a 503.** The client would back off
  forever.
  - _Mitigation:_ pin the exact URL: the document, the variables JSON, and no extra parameters.
- **R3. Deduping by `data.events.id` lets a producer's double write through.**
  - _Mitigation:_ a builder that puts one envelope id under two positions, and an assertion that
    the event is received once.
- **R4. The first open sends `lastEventId: ''` or `0`.** That causes an error result or a full
  replay.
  - _Mitigation:_ a first-open test that asserts the variable is absent.
- **R5. A cursor is taken from an error result.** Error results carry no `id:` line.
  - _Mitigation:_ assert that the cursor is unchanged after an error result.
- **R6. The browser reconnect has a fixed delay and no jitter.** Clients could herd back after a
  node shutdown.
  - _Mitigation:_ accepted, as in the protocol's own recipe; record it in the README.
- **R7. Splitting the client breaks the DI collaborator policy.**
  - _Mitigation:_ pass collaborators through the options and build them in the hook.
- **R8. The client file exceeds the closure cap (6) or the function cap (10).**
  - _Mitigation:_ split it into builder, reader and client classes.
- **R9. Static constants survive under `ignoreStatic`.**
  - _Mitigation:_ a `loadIsolated` test for each module that holds constants.
- **R10. Renaming the parser breaks `i18n-catalog-policy.json:87` and `CLAUDE.md:2022`.**
  - _Mitigation:_ keep the file name, or update both in the same change.
- **R11. A doc edit under `src/config/**` trips the ADR drift gate.**
  - _Mitigation:_ ADR 004 or a `[no-adr]` line, decided at the architecture stage.
- **R12. `new URL('/api/graphql', base)` drops a gateway path prefix.**
  - _Mitigation:_ record it as a known limit; task 2 decides.
- **R13. E2E flakes from finite mocked bodies and browser reconnect timing.**
  - _Mitigation:_ see §7: a count-based handler, with timed negatives kept in unit tests.
- **R14. `SEEN_LIMIT = 500` may fall short of the producer retry horizon (SP:188).**
  - _Mitigation:_ see open choice C6.
- **R15. A cross-origin reconnect carrying `Last-Event-ID` may need a preflight (unverified).**
  - _Mitigation:_ the service allows `last-event-id` in its preflight answer
    (`crates/service/src/http/origin.rs:35-37`), so a listed CRM origin works either way.

## 9. Open choices for later stages

- **C1. Transport:** A (`EventSource` GET), B (`graphql-sse`), C (Apollo link) or D (`fetch`).
  - _Lean:_ A (§4).
- **C2. Class split:** builder, result parser and client, or fewer classes.
  - _Lean:_ split, because the metric caps force it (§5.1).
- **C3. Selection set:** the issue's `{ id type data }`, or the minimal `{ data }` (the `id:` line
  is written whatever the selection holds, SP:442).
  - _Lean:_ the issue's form. It is valid at cost 504.
- **C4. Error result whose `complete` never arrives:** close on an `errors` result as well, or only
  on `complete`.
  - _Lean:_ close on both. It is cheap, and it honours the never-resend rule even when a cut falls
    between the two blocks.
- **C5. Reporting an error result:** close silently, or report through the hook's `report`.
  - _Lean:_ none. `report` is a `ShellChunkFailureHandler` that today reports record failures. An
    error result on a constant query is a programming fault and might be worth the telemetry. The
    architecture stage decides, within the console gate.
- **C6. Dedupe memory:** keep 500, or raise it.
  - _Lean:_ keep 500, recorded as an assumption. Broadcasts are rare and come from one producer,
    and the page resumes only from the last id it received. Raise the limit when task 3 brings
    personal types.
- **C7. Who retries a cut stream:** the browser (CONNECTING) or the page backoff.
  - _Lean:_ the browser (§3, G10).
- **C8. Mocked e2e in this change:** a narrow AC2 spec, a broad spec, or none.
  - _Lean:_ narrow (§7).
- **C9. ADR:** ADR 004 "CRM ↔ notification-service over GraphQL only", or a `[no-adr]` line.
  - _Lean:_ none; the architecture stage decides. The drift gate fires on the runtime README edit
    either way (§5.6).
- **C10. Parser entry point:** `parse(value: unknown)`, or unwrap the result and re-serialize the
  envelope.
  - _Lean:_ the value entry point, with no re-serialization.

## 10. Out of scope (recorded)

- **Task 2:** point `APP_CONFIG_NOTIFICATION_EVENTS_URL` at the API gateway, with the
  `__Host-auth_token` cookie, `withCredentials` and a narrowed CSP. It depends on
  VilnaCRM-Org/api-gateway-service#17 and #14. In this change, `withCredentials` stays off.
- **Task 3:** personal notifications, the GraphQL inbox and catch-up, and the `userId` /
  `projectId` scope. It waits on notification-service #17 and #18.
- **Task 4:** a notification-service container, or a compose-level mock, in
  `docker-compose.test.yml`.
- **Task 5:** Playwright against a real container in CI. AC4 and AC6 (scenario 8 of
  notification-service #25) go with it.
- **AC1 and AC5:** AC1 (gateway, authentication, gateway-only CSP) and AC5 (personal notifications)
  cannot be met by task 1. The PR says "Refs #408", not "Closes #408".
