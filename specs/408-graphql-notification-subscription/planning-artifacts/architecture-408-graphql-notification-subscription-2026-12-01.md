---
status: complete
workflowType: architecture
stepsCompleted: [1, 2, 3, 4, 5, 6, 7, 8]
project_name: crm
date: 2026-12-01
feature: graphql-notification-subscription
issue: 408
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/408
author: 'architect, autonomous run'
revision: 3
inputDocuments:
  - specs/408-graphql-notification-subscription/planning-artifacts/research-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/brief-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/prd-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/epics-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/readiness-408-graphql-notification-subscription-2026-12-01.md
  - https://github.com/VilnaCRM-Org/crm/pull/402
  - https://github.com/VilnaCRM-Org/crm/issues/408
  - specs/notification-visibility-variants/planning-artifacts/architecture-notification-visibility-variants-2026-11-11.md
  - src/modules/user/features/notifications/README.md
  - src/modules/user/features/notifications/utils/broadcast-event-client.ts
  - src/modules/user/features/notifications/utils/broadcast-event-parser.ts
  - src/modules/user/features/notifications/hooks/use-broadcast-events.ts
  - src/modules/user/features/notifications/types/broadcast-event.ts
  - src/modules/user/features/notifications/repositories/in-memory-notification-repository.ts
  - src/routes/types/shell-slot.ts
  - src/routes/route-mapper.tsx
  - src/config/runtime/README.md
  - SECURITY.md
  - .claude/skills/architecture/SKILL.md
  - docs/adr/README.md
  - docs/adr/template.md
  - config/metrics-policy.json
  - config/di-collaborator-policy.js
  - config/class-naming-policy.js
  - config/typed-boundary-policy.js
  - eslint.config.mjs
  - .dependency-cruiser.js
  - src/services/security-events/security-event-signal.ts
  - tests/unit/tooling/performance-serving.test.ts
  - config/docs-policy.json
  - config/security-headers.json
  - config/i18n-catalog-policy.json
  - scripts/lint-metrics.sh
  - stryker.config.mjs
  - jest.config.ts
  - tests/unit/utils/fake-event-source.ts
  - tests/builders/broadcast-event.ts
  - tests/e2e/utils/notification-footprint.ts
  - tests/e2e/utils/fixtures.ts
  - tests/utils/override-runtime-config.ts
  - tests/e2e/modules/user/features/notifications/bell-history.spec.ts
  - scripts/docs/repository-markdown.ts
  - scripts/docs/lint-docs.ts
  - notification-service@d436ffba:docs/streaming-protocol.md
  - notification-service@d436ffba:docs/adr/0021-graphql-subscriptions-over-server-sent-events.md
  - notification-service@d436ffba:crates/service/src/http/origin.rs
  - https://html.spec.whatwg.org/multipage/server-sent-events.html
  - mozilla/gecko-dev:dom/base/EventSource.cpp
---

# Architecture: the broadcast bell over the notification-service GraphQL subscription

**Author:** architect, autonomous run **Date:** 2026-12-01 **Issue:**
[#408](https://github.com/VilnaCRM-Org/crm/issues/408), task 1 plus acceptance criteria AC2 and
AC3. The pull request says **"Refs #408"**, never "Closes #408".

Predecessors: the [research][research] (gaps `G1`-`G14`, risks `R1`-`R15`, open choices
`C1`-`C10`), the [brief][brief] (decisions `D1`-`D10`) and the [PRD][prd] (FR-1 to FR-24, NFR-1 to
NFR-18). The style follows the committed [notification-visibility-variants architecture][nvv-arch].
Decisions this stage took on the owner's behalf are marked `> Assumption:` and indexed in §15. This
document writes no production code; it gives interface signatures and describes each method.
**Revision 2** applied the architecture validation findings, and the PRD was corrected with it
(PRD revision 3). **Revision 3** applies the findings of implementation-readiness round 1 (the
[readiness report][readiness], IR-1, IR-2, IR-5, IR-7 and IR-8) and agrees with PRD revision 4.
§17 lists what each revision changed, what was declined and why.

[research]: ./research-408-graphql-notification-subscription-2026-12-01.md
[brief]: ./brief-408-graphql-notification-subscription-2026-12-01.md
[prd]: ./prd-408-graphql-notification-subscription-2026-12-01.md
[readiness]: ./readiness-408-graphql-notification-subscription-2026-12-01.md
[nvv-arch]: ../../notification-visibility-variants/planning-artifacts/architecture-notification-visibility-variants-2026-11-11.md

**Evidence base.**

- **CRM code:** worktree `/home/dima/Desktop/crm-worktrees/408-graphql-subscription`, branch
  `feat/408-graphql-notification-subscription` at `59a3a299` (origin/main). `path:line` refers to
  that commit. `notifications/` is short for `src/modules/user/features/notifications/`, and
  `tests/…/n/` for `tests/…/modules/user/features/notifications/`.
- **Pull request #402** (`feat/settings-social-linking`, open and mergeable on 2026-12-01): its
  head `6d5fc5ab`, read with `git show` and `git diff` against `59a3a299`, which is also its merge
  base. "`@402`" after a path or a line number means that commit. §2.4 says why it matters.
- **notification-service:** `origin/main` at `d436ffba`, read with `git show` only. `SP:n` is line
  `n` of `docs/streaming-protocol.md` there; "service ADR 0021" is
  `docs/adr/0021-graphql-subscriptions-over-server-sent-events.md`.
- **Measurements:** `rust-code-analysis-cli` 0.0.25 (the binary `make lint-metrics` uses) was run
  on today's three source files and on throw-away prototypes of the target files, kept in a
  scratch directory outside both repositories and not committed. Revision 2 measured the changed
  prototypes again, and revision 3 measured the envelope parser in the shape that #402 gives it.
  No Jest, tsc, ESLint, build, Playwright or Docker run was made (machine limits); the lint rules
  were read from their selectors, not run.
- **Browser behaviour:** the WHATWG HTML standard, section "Server-sent events" (processing
  model), and Firefox's `dom/base/EventSource.cpp` (`mozilla/gecko-dev`, `master`), both read on
  2026-12-01. No browser was run.

## 1. Decisions at a glance

| ID    | Decision                                                                        | See |
| ----- | ------------------------------------------------------------------------------- | --- |
| AD-1  | Transport: native `EventSource`, GET form; no new dependency                    | §3  |
| AD-2  | A cut of an open stream gets one browser reconnect; the page retries the rest   | §3  |
| AD-3  | Bounded take-over: the page closes a source whose browser reconnect failed      | §3  |
| AD-4  | One constant document, `{ id type data }`, anonymous, no codegen                | §4  |
| AD-5  | Two collaborators and two callbacks reach the client through its options        | §4  |
| AD-6  | `BroadcastSubscriptionUrl` builds the request and admits only a u64 cursor      | §4  |
| AD-7  | `BroadcastResultParser` turns a `next` block into a refusal or an event         | §4  |
| AD-8  | `BroadcastEventParser` keeps its file and rules; its entry takes a value        | §4  |
| AD-9  | Dedupe, cursor and backoff stay in `BroadcastEventClient`                       | §4  |
| AD-10 | A refusal closes the source and is reported once, as a bounded signal           | §6  |
| AD-11 | The hook is split in two to stay inside the function LLOC cap                   | §4  |
| AD-12 | `FakeEventSource` models names, the id buffer, "open first", "none after close" | §7  |
| AD-13 | The mocked Playwright spec stays, narrow; the badge reads 2, not 1              | §8  |
| AD-14 | ADR-004 is written; Deciders @kravalg; status Approved                          | §10 |
| AD-15 | CSP, schema, settings, compose file and `package.json` do not change            | §11 |
| AD-16 | A tooling test makes the GraphQL-only greps of FR-17 binding in CI              | §7  |
| AD-17 | Every exported shape obeys TB-1: no `unknown` member, no primitive array        | §5  |
| AD-18 | Built on `main` after PR #402 merges; the parser keeps #402's `valuesOf` as is  | §2  |

## 2. Context

### 2.1 What changes and what does not

The broadcast bell reads two notices from notification-service while
`APP_CONFIG_NOTIFICATION_EVENTS_URL` names it. Today `BroadcastEventClient` opens an `EventSource`
on the REST route `/api/events/stream?types=crm.broadcast` (`broadcast-event-client.ts:3,33,41`).
The owner ruled on 2026-12-01 that the CRM talks to notification-service through GraphQL only. This
change moves the stream to the subscription `events` on `/api/graphql` (GraphQL over SSE, service
ADR 0021). The user sees what they see today: no component, text, setting or CSP directive changes.

### 2.2 Constraints that shape the design

- **Metrics** (`config/metrics-policy.json`, checked by `scripts/lint-metrics.sh:284-318`): per
  function LLOC ≤ 10, cyclomatic ≤ 10, cognitive ≤ 15, exits ≤ 3, arguments ≤ 3; per file
  functions ≤ 10, closures ≤ 6, both together ≤ 15.
- **DI collaborator policy** (`config/di-collaborator-policy.js:34-44,381`):
  `features/*/utils/**/*.ts` is gated, so a class there value-imports no sibling project class and
  no library outside `tsyringe`, `reflect-metadata`, `uuid`. Hooks (`use-*.ts`) are exempt
  (`:79-84`), which is why today's hook builds the parser (`use-broadcast-events.ts:25`).
- **Feature boundary:** `notifications-feature-self-contained` (`.dependency-cruiser.js:605-611`)
  forbids imports from the rest of `src/modules/user/**`.
- **Typed boundaries, TB-1** (issue #332; `config/typed-boundary-policy.js`, spread into every
  `src` block at `eslint.config.mjs:110-114`, hooks included, and into the type-only block at
  `:1058`). In a type-only file no exported shape may hold a nested object literal, a tuple, an
  array whose element is not a named type, `any`, `object`, `Record`, an index signature, or an
  `unknown` member, method return or alias body (`unknown` stays legal as a member named `error`
  or `cause` and as a parameter). In a code file the same holds for the parameters and return of
  every non-private method, every constructor parameter property and every non-private property.
  `@typescript-eslint/consistent-type-definitions` is `error` (`interface`). An `unknown`
  parameter outside a method that narrows a caught error passes the lint and is a review item
  (worktree `CLAUDE.md:1786-1791`). §5 checks every shape against it.
- **Type files stay acyclic.** `no-circular` (`.dependency-cruiser.js:33-42`) runs with
  `tsPreCompilationDeps: true` (`:862`), so an `import type` cycle between two type files fails.
- **Mutation:** `break` = 100 with `ignoreStatic: true` (`stryker.config.mjs:10,31`). The mutator
  set of the installed Stryker 10.1.1 has no numeric-literal mutator; it mutates strings, regexes,
  arrays, objects, boolean literals, operators, conditions, blocks, arrow functions with an
  expression body, optional chains and a fixed list of method names (`min`, `filter`, `trimEnd`,
  …). Its `CallExpression` mutator
  (`node_modules/@stryker-mutator/instrumenter/dist/src/mutators/empty-expression-mutator.js`)
  writes `void 0` only in an expression context, which the instrumenter sets to `false` for every
  source file (`instrumenter.js:38`; `true` only for Svelte template expressions). In this
  repository it therefore does two things only: it replaces a **statement** that is one call
  (not `super(…)`) with an empty statement, and a `throw new …` likewise, and in both cases only
  when that statement's subtree holds no other mutant (`filter: mutantsInScope.length === 1`,
  applied in `transformers/babel-transformer.js`). There is no `void 0` mutant for a call that is
  an argument, an operand or an initializer. Regexes are mutated at weapon-regex level 1 only
  (`regex-mutator.js:22`): anchor removal, class negation, predefined-class negation, quantifier
  removal, lookaround negation.
- **Coverage:** 100 % on every dimension, in the unit root and, separately, in the integration
  root for every `src` file that root imports (`jest.config.ts:23-30`).
- **Code shape:** classes with instance methods only, every type in a type-only file, an approved
  class-name suffix whose role is true of the class, no `eslint-disable`, no added explanatory
  comments.
- **Eager graph of the shell chunk.** `tests/unit/tooling/performance-serving.test.ts:818,890-898`
  walks the static imports reachable from `notifications-shell-slot.tsx` and fails on any module
  that matches `^(tsyringe|reflect-metadata|zod|@apollo\/|graphql)`.

### 2.3 Where today's files stand against the caps (measured)

| File at `59a3a299`              | Functions | Closures | Highest LLOC    |
| ------------------------------- | --------- | -------- | --------------- |
| `utils/broadcast-event-client`  | 9 of 10   | 3 of 6   | `connect`: 10   |
| `utils/broadcast-event-parser`  | 3         | 0        | `parse`: 6      |
| `hooks/use-broadcast-events.ts` | 2         | 4        | the hook: 9     |
| cap                             | 10        | 6        | 10 per function |

Two facts follow. `connect` is already at the LLOC cap, so one more listener line does not fit;
and the hook has one line of room, so it cannot also build three more collaborators and a second
callback. The split in §4 is forced by these numbers, not chosen for its own sake.

The counting rule was observed, not read from documentation: rust-code-analysis counts a method,
a constructor and an arrow function **assigned** to a property or a `const` as a function, and an
arrow function **passed as an argument or returned** as a closure. Today's client holds 12 such
units (9 + 3) and passes on `main`, so the binding caps are the three policy keys above, not a
flat "10 including closures".

### 2.4 Sequencing with open pull request #402 (AD-18)

Pull request #402 ("link and unlink social accounts in settings") is open against `main`. It
waited on #409, which merged as `59a3a299`, so it can merge at any time. Revision 2 of this
document did not know it. It was read at its head `6d5fc5ab`; this is what it does to the files
this plan edits or leans on:

| File                             | What #402 does                           | Effect here      |
| -------------------------------- | ---------------------------------------- | ---------------- |
| `broadcast-event-parser.ts`      | `eventOf` adds values through `valuesOf` | §4.5, §4.8, §7.5 |
| `types/notification-record.ts`   | `messageValues?` on record and draft     | none (§5)        |
| the feature `README.md`          | contract bullet rewritten; lines move    | §9.1 anchors     |
| `SECURITY.md`                    | two lines more above our paragraph       | §9.3             |
| the parser unit test             | four cases on `data.values`              | U-EVT-8 to 11    |
| the broadcast integration test   | one case on `data.values`                | I-10             |
| panel, recorder, repository      | carry and interpolate `messageValues`    | none             |
| `eslint.config.mjs`, `CLAUDE.md` | a few lines more, far from our rules     | line numbers     |

**What the parser becomes there** (`broadcast-event-parser.ts@402:24-45`). `eventOf` reads
`Object(data)` once, takes the code from it, and spreads `this.valuesOf(body.values)` into the
draft. The new private `valuesOf` returns `{ messageValues: { items: [{ name, value }] } }` when
`values` is a plain object whose every member is a string, and `{}` otherwise; the event is kept
either way. `NotificationHistoryPanel` hands those values to i18next as interpolation variables
only (`src/lib/notifications/notification-values-adapter.ts@402`). The two broadcast catalog keys
hold no placeholder (`notifications/i18n/en.json:9-10`, which #402 does not touch), so nothing new
is drawn today; the path is there for a later key.

**What #402 leaves alone:** the rows of the in-memory seed (so the e2e badge still reads 2, §8),
`tests/builders/broadcast-event.ts`, `tests/unit/utils/fake-event-source.ts`, the client, the
broadcast hook and their tests, `types/broadcast-event.ts`, `docs/adr/` (004 stays the next free
number), `src/config/runtime/README.md`, the architecture skill, and every policy file that §2.2
cites.

> Assumption (AD-18; PRD revision 4, §13): **this change is implemented after #402 merges, on a
> branch rebased onto that `main`.** #402 is older, further through review and touches more of
> the feature, and rebasing a plan costs less than rebasing finished code. The design below is
> written for that head. Three rules make it hold in either order:
>
> 1. **The value entry wraps whatever `eventOf` is on the head.** §4.5 changes one method,
>    `parse`, and no line of `eventOf`, `valuesOf` or `instantOf`.
> 2. **Every statement about event text carries one exception:** the validated `data.values`
>    strings that a catalog key interpolates (§11). Before #402 that set is empty, and the
>    statement reads as it did.
> 3. **Items marked "with #402" exist only once it is on the head:** U-EVT-8 to 11, I-10, the
>    `valuesOf` rows of §7.5 and the `SECURITY.md` clause of §9.3.
>
> If the owner holds #402 instead, this change lands first without those items, and #402 rebases
> its `valuesOf` and its five cases onto `parse(envelope: unknown)` and onto the `next` blocks of
> the new fake. Nothing else in this document changes.

Line numbers in this document stay at `59a3a299`. Where #402 moves one, §9 gives the number at
`6d5fc5ab` beside it. #402 may still gain commits, so the implementer reads each anchor again on
the rebased head; every bullet of §9 quotes or names the text to change, and that text is what to
search for. `eslint.config.mjs` grows by three lines at `:538-581`, so `:744`, `:777` and `:1058`
each move down three. `CLAUDE.md` grows by one line at `:322`, so each later reference moves down
one.

## 3. Transport (AD-1, AD-2, AD-3)

### 3.1 Decision

**The client keeps the browser's native `EventSource` and sends the GET form of the GraphQL
request.** No runtime dependency is added. This is the form the service documents for a browser
page (SP:404, "It exists for the browser `EventSource`") and the form the rewritten issue names
("in the GET form for a browser `EventSource` (no new dependency)").

### 3.2 Options and evidence

| Criterion          | A `EventSource` GET | B graphql-sse POST   | C Apollo link     |
| ------------------ | ------------------- | -------------------- | ----------------- |
| New runtime dep    | none                | `graphql-sse`        | B plus a link     |
| Gates tripped      | none                | five (below)         | five, plus budget |
| Last-Event-ID      | browser, by itself  | page `headers()` fn  | through B         |
| Cross-origin       | no preflight        | preflight every time | preflight         |
| Retry of an error  | page closes         | client stops         | through B         |
| Retry of 4xx       | n/a (constant URL)  | retried by client    | through B         |
| Paint-path / chunk | +0 libraries        | library in the shell | Apollo in shell   |
| Test double        | existing fake       | fetch stream mocks   | link mocks        |

Evidence for each row:

- **Dependency.** `graphql-sse` is in neither `package.json` nor `bun.lock` (0 matches). Adding it
  changes the `dependencies` map, which trips the ADR drift gate
  (`config/docs-policy.json:57-69`, `manifestKeys: ["dependencies"]`), `make lint-licenses`,
  the production-closure Trivy scan and the bundle budgets, and its import inside `utils/` would
  fail the third-party allowlist (`config/di-collaborator-policy.js:381`). A fifth gate is a unit
  test: `graphql-sse` matches `^graphql` in the heavy-edge check of the `notifications-shell`
  chunk (`tests/unit/tooling/performance-serving.test.ts:818,890-898`), so an import of it that
  is reachable from `notifications-shell-slot.tsx` fails the `unit testing` check. It was not
  installed, so its size was not measured; the argument does not rest on a size figure.
- **Last-Event-ID.** An `EventSource` stores the `id:` line and sends it as `Last-Event-ID` on its
  own reconnect (SP:442). The graphql-sse and urql parsers ignore the `id:` line (service ADR 0021,
  point 4), so with B the page would track `data.events.id` itself and add the header through the
  client's `headers` function on every attempt (ADR 0021, point 3).
- **Cross-origin.** The GET form "as an `EventSource` sends it, needs no preflight" (SP:541). The
  POST form sends `Content-Type: application/json`, which is preflighted.
- **Retry.** The graphql-sse client "retries a request that cannot succeed" on a 4xx (ADR 0021,
  point 5) and re-sends its first body on a retry (point 3). The CRM would still need its own
  resubscribe loop once the client gave up, so B does not remove the page's retry code; it adds a
  second one beside it.
- **Apollo.** The installed `@apollo/client` 3.14.1 `HttpLink` sends a subscription with
  `Accept: multipart/mixed;boundary=graphql;subscriptionSpec=1.0,application/json`
  (`node_modules/@apollo/client/link/http/createHttpLink.js:92-105`). That header has no
  `text/event-stream` range, so the service keeps the POST on its JSON transport (SP:352), which
  runs no subscription (research §4). Apollo therefore works only behind a custom link that wraps
  B or A. The app's one Apollo client belongs to the auth feature and user-service; the
  notifications feature may not import from it (`notifications-feature-self-contained`), and a
  second client would put Apollo into the `notifications-shell` chunk that every protected page
  loads. The same heavy-edge test forbids exactly that: `@apollo/` and `graphql` are both in its
  pattern.
- **Testability.** Option A keeps one small test double of a browser API. B and C would be tested
  through streamed `fetch` bodies or library internals.

### 3.3 Rejected

- **B, `graphql-sse` with the POST form.** A new production dependency and five gates, the
  `notifications-shell` heavy-edge test among them, for no protocol rule the page cannot already
  follow; a preflight on every open; a second retry loop.
- **C, an Apollo link.** Needs B or A underneath, breaks the feature boundary or doubles Apollo,
  and moves Apollo onto every protected page's shell chunk, which the heavy-edge test rejects.
- **D, a hand-written `fetch` stream reader.** It could read the HTTP status and so tell a 4xx
  from a 503 (research §4). The cost is an SSE line parser (fields, comments, CRLF, chunk
  boundaries) and a self-managed reconnect, all under 100 % coverage and `break` = 100. The
  benefit is nil here: the page builds its URL from constants and a validated cursor (§4.3), so it
  cannot draw a pre-stream 4xx from a service that serves ADR 0021 (NFR-14).

> Assumption: when #408 task 2 moves the stream behind the API gateway's one composed endpoint,
> the transport is decided again there. The document selects `id` (AD-4) so that a client whose
> parser ignores the `id:` line could still resume.

### 3.4 Who retries what (AD-2, AD-3)

**Rule.** When `error` fires, the browser keeps the retry only if the source **has opened since
its previous `error`** and is **not `CLOSED`**. In every other case the page closes the source and
schedules the jittered reopen of FR-13.

| What happened                    | `readyState`   | Opened? | Who retries   | Cursor carrier  |
| -------------------------------- | -------------- | ------- | ------------- | --------------- |
| a stream that was open is cut    | `CONNECTING`   | yes     | browser, once | `Last-Event-ID` |
| that browser reconnect fails     | `CONNECTING`   | no      | page          | `lastEventId`   |
| the first request cannot connect | `CONNECTING`   | no      | page          | none yet        |
| 503, other non-200, wrong MIME   | `CLOSED`       | either  | page          | `lastEventId`   |
| an engine fails an open stream   | `CLOSED`       | yes     | page          | `lastEventId`   |
| error result (then `complete`)   | closed by page | n/a     | nobody        | none            |
| `complete`                       | closed by page | n/a     | nobody        | none            |

"Opened?" asks whether the source has opened since its previous `error`. "Page" means: close the
source, then reopen after the jittered delay.

The header wins over a stale variable on the original URL (SP:520), so the browser's reconnect of
a source the page had reopened resumes correctly.

**Why the browser does not keep every `CONNECTING` retry (AD-3).** Revision 1 of this document
followed the service's minimal browser recipe (SP:596-623) and left every `CONNECTING` error to
the browser. That is wrong for an outage, and the evidence is the processing model itself:

- The HTML standard re-establishes the connection on a network error ("if `res` is a network
  error, then reestablish the connection, unless the user agent knows that to be futile") and at
  the end of a body. Re-establishing sets `readyState` to `CONNECTING`, fires `error`, waits the
  reconnection time and fetches again. Only a non-200 status or a wrong `Content-Type` fails the
  connection (`CLOSED`).
- The reconnection time is "an implementation-defined value, probably in the region of a few
  seconds", and it stays fixed: the service writes no `retry:` field (SP:444). Firefox's is
  5 000 ms (`DEFAULT_RECONNECTION_TIME_VALUE`). Chromium's is commonly given as 3 s and was not
  re-read.
- The service's own text says a browser reconnects "only after a stream that was open ended"
  (SP:273). That is true of an answer other than 200. It is not true of a network error on a
  request that never opened, which the standard also re-establishes, so the page does not rely
  on that sentence.
- So a node that **answers** is bounded by the service (a 503 at capacity or during shutdown,
  SP:470, drives the source to `CLOSED` and hands the retry to the page). A node that **cannot be
  reached** (connection refused, DNS failure, TLS failure, a proxy reset before the head, the
  laptop offline) returns no 503. Every open tab would then retry at the same fixed delay, with
  no growth and no random part, for as long as the outage lasts. That breaks reconnecting rule 3
  (SP:270: "a delay that grows with each failed attempt and has a random part, so that the
  clients of a node that went away do not all return at the same moment") in the one case the
  rule exists for.

The PRD offered the remedy as an option (PRD §12, "after N consecutive `CONNECTING` errors with no
open in between, close the source and take over"). It is **adopted with N = 1**: the browser
makes the one reconnect that follows a cut, and if that fails the page closes the source and
retries with its own backoff, which grows to 30 s and is jittered.

**No resume is lost by the take-over.** The page's cursor is the `lastEventId` of the last `next`
block it read (§4.6), which is the browser's last-event-ID buffer for that source. A reopen that
passes it as the `lastEventId` variable resumes at the position the `Last-Event-ID` header would
have named.

**A source that never opened is the page's from its first error.** It has no browser reconnect to
wait for: nothing was received on it, so the header would carry nothing the variable does not.
The first retry then comes after 0.5 to 1 s with a random part, as rule 3's own example has it.

**Rejected: close on every `error`.** It would make every retry the page's. Two reasons against:

1. The attempt counter resets when a source opens. A proxy or node that accepts a stream and cuts
   it at once would be re-requested every 0.5 to 1 s for ever; with the browser owning the first
   reconnect after each open, that fault is paced at the browser's longer delay.
2. The issue names both carriers ("the browser sends `Last-Event-ID` itself when it reconnects; a
   stream the client reopens passes … the `lastEventId` variable"). Keeping the browser's first
   reconnect keeps the header in use for the common fault, a short blip, at no cost. This is a
   reading of the issue, not a correctness need: the two carriers name the same position.

> Assumption (defensive row of the table): by the standard an open stream that ends goes to
> `CONNECTING`, never straight to `CLOSED`. Firefox does otherwise for some failures:
> `EventSourceImpl::OnStopRequest` re-establishes only on a short list of statuses (connection
> refused, timeout, reset, interrupt, partial transfer, proxy refused, two more) and fails the
> connection on every other failure status. The function runs when any request ends, so this
> covers a stream that had opened as well as a first request (read in the source, not observed).
> The rule therefore reads `readyState` and treats "had opened, now `CLOSED`" as the page's turn;
> without that check such a source would wait for a browser reconnect that never comes, and the
> bell would stay quiet until the slot remounts. The fake lets a test reach this row (§7.1).

The delay of the browser's one reconnect is the last point.

> Assumption: the one browser reconnect per opened stream is unjittered (brief BR-6). It is
> accepted because it is bounded: tabs that lose a node together return together once, and from
> the second attempt on each tab follows its own jittered delay. The README says so (§9.1).

## 4. Component design (AD-4 to AD-9, AD-11)

### 4.1 Layout

```text
src/modules/user/features/notifications/
  hooks/
    use-broadcast-events.ts          MODIFY  composes and opens the stream
    use-broadcast-recorder.ts        NEW     records a draft, counts settled ones
  types/
    broadcast-event.ts               MODIFY  envelope-level contracts, recorder
    broadcast-subscription.ts        NEW     request, result, refusal, client options
  utils/
    broadcast-event-client.ts        MODIFY  stream lifecycle, dedupe, cursor, backoff
    broadcast-event-parser.ts        MODIFY  entry takes the envelope value
    broadcast-result-parser.ts       NEW     one `next` block: refusal or event
    broadcast-subscription-url.ts    NEW     the request URL; cursor admission
    broadcast-refusal-signal.ts      NEW     the signal reported for a refusal
src/routes/types/shell-slot.ts       MODIFY  one more `ShellChunkSource` member
```

No file under `notifications/components/` changes (PRD KPI-12). No file is renamed, so
`config/i18n-catalog-policy.json:87` and `CLAUDE.md:2022`, which name
`utils/broadcast-event-parser.ts` as a catalog owner, stay true (research R10).

### 4.2 Classes, roles and suffixes

Every suffix is in `config/class-naming-policy.js`; none is added.

| Class                      | Suffix   | Single role                                         |
| -------------------------- | -------- | --------------------------------------------------- |
| `BroadcastEventClient`     | `Client` | owns one stream: open, read, retry, stop            |
| `BroadcastSubscriptionUrl` | `Url`    | the URL of one subscription request                 |
| `BroadcastResultParser`    | `Parser` | parses one serialized GraphQL execution result      |
| `BroadcastEventParser`     | `Parser` | reads one wire envelope into a `BroadcastEvent`     |
| `BroadcastRefusalSignal`   | `Signal` | the error object that carries one refusal to report |

`BroadcastSubscriptionUrl` follows the repository's `GraphQLUrl` (`src/utils/get-graphql-url.ts:8`),
a class with a `resolve()` method that returns a URL string; `Builder` was not used because nothing
is built step by step.

`BroadcastRefusalSignal` is never thrown. It is handed to the failure reporter, which passes it to
`captureException` (`src/routes/route-mapper.tsx:42-44`), so it has to be an `Error`. The policy
gives `Error` the role "thrown error class" (`config/class-naming-policy.js:162`) and `Signal` the
role "error subclass carrying one typed event" (`:164-168`), with `SecurityEventSignal`
(`src/services/security-events/security-event-signal.ts`), which also travels to observability
without being thrown, as the precedent. The name and the role have to be true together, so the
class is a `Signal`. Revision 1 called it `BroadcastSubscriptionError`.

The dependency direction is one-way and type-only inside `utils/`:

```text
use-broadcast-events (hook, exempt from the DI policy)
  ├─ events  = new BroadcastEventParser()                  (its `type` names the event type)
  ├─ address = new BroadcastSubscriptionUrl({ base, type: events.type })
  ├─ results = new BroadcastResultParser(events)
  ├─ refuse  = refusal => report(source, new BroadcastRefusalSignal(refusal))
  ├─ receive (from use-broadcast-recorder)
  └─ new BroadcastEventClient({ address, results, receive, refuse }).open()
       -> stop function (effect cleanup)
```

`BroadcastResultParser` receives the envelope reader through its constructor, typed by the
interface `BroadcastEventReader`. It never imports `BroadcastEventParser`, so the wire envelope,
an unvalidated value, passes from one `utils/` class to the other and never appears in a hook or
as a member of a type (§5, TB-1).

No `utils/` file value-imports another project file: each imports only `import type` from
`types/`, which the policy allows (`di-collaborator-policy.js:357-363`). No policy entry, exemption
or allowlist line is added.

### 4.3 `BroadcastSubscriptionUrl` (AD-4, AD-6)

`utils/broadcast-subscription-url.ts`. Constructed with `{ base, type }`.

- **Module constants** (all literals, so each is evaluated at import):
  - the path `/api/graphql`;
  - the document, exactly the issue's text on **one line** (shown below; each line break with its
    indent stands for one space). It is written as two concatenated literals because `max-len` is
    100 with no string exemption (`eslint.config.mjs:744`);
  - the cursor pattern `^\d{1,20}$` with the `u` flag;
  - the largest cursor, the string `18446744073709551615`.

  ```text
  subscription ($types: [String!]!, $lastEventId: String) {
    events(types: $types, lastEventId: $lastEventId) {
      id
      type
      data
    }
  }
  ```

- **`resolve(cursor: string): string`** — builds `new URL(path, base)`, sets the query parameter
  `query` to the document and `variables` to `variables(cursor)`, and returns the URL as a
  string. `URLSearchParams` produces the `application/x-www-form-urlencoded` form the service
  reads (SP:404). No other parameter is set.
- **`variables(cursor): string`** (private) — returns the **serialized** variables:
  `JSON.stringify` of `{ types, lastEventId: cursor }` when `resumes(cursor)` is true, and of
  `{ types }` otherwise, where `types` is the one-entry list `[type]`. The object lives inside
  this private method and only a string leaves it, so no array of primitives appears in a
  signature or in a type file (TB-1 (c), §5).
- **`resumes(cursor)`** (private) — true when the cursor matches the pattern and is either shorter
  than 20 digits or not greater, as a string, than the largest cursor. Two decimal strings of
  equal length compare like their numbers, so no `BigInt` and no number conversion is needed.

Consequences:

- A first open passes the empty string, which fails the pattern, so `variables` is exactly
  `{"types":["crm.broadcast"]}`: never `''`, `"0"` or `null` (FR-2, R4).
- An absolute path drops a path prefix of the setting and keeps its port (FR-1, R12).
- The page cannot send a malformed cursor, so it cannot draw the `VALIDATION_FAILED` result on
  `lastEventId` (SP:493) that would close the bell (NFR-14).
- `0` is admitted because the service's cursor grammar admits it: a cursor is a decimal unsigned
  64-bit integer (SP:680). The service never writes `id: 0`, because an event id is its Kafka
  offset plus one (the event at offset 1042 has `id: 1043`, SP:385-398), and the cursor `0` would
  replay every retained event of the type (SP:522), up to `EVENT_REPLAY_MAX_EVENTS` offsets
  (SP:692). The page can therefore never hold `0` as a cursor; U-URL-8 pins it only as the lower
  edge of the pattern. Whoever builds catch-up (#408 task 3) must not read `0` as "after the
  first event".

> Assumption: PRD §6.4 decision 5 says an invalid `id:` line "clears the cursor". The client keeps
> the last `lastEventId` string as it is and `resumes()` leaves an inadmissible one out of the
> request. Every FR-3 criterion observes the request, so the two wordings cannot be told apart, and
> this one needs no branch in the client.

The document itself (AD-4) is settled as follows.

> Assumption (AD-4): the selection stays `{ id type data }` (research C3). It costs 504 of 1 000
> (SP:342), matches the issue and the service's examples, and keeps the position in the result for
> a later transport whose parser ignores the `id:` line. The operation is anonymous. The document
> is a hand-written constant: the repository's codegen pins the user-service schema only, and
> `graphql-tag` would add a parser to the shell chunk for a string that is sent as text.

### 4.4 `BroadcastResultParser` (AD-7)

`utils/broadcast-result-parser.ts`. Constructed with the envelope reader:
`constructor(private readonly events: BroadcastEventReader)`. No other state.

- **Module constants:** the classification `document_error`, and the token pattern
  `^[\w.-]{1,64}$` with the `u` flag.
- **`parse(text: string): BroadcastResult`** — returns `resultOf(JSON.parse(text))`; when
  `JSON.parse` throws it returns `{ event: null }`.
- **`resultOf(value)`** (private) — reads `data` and `errors` from `Object(value)`, with `errors`
  defaulting to an empty array when the member is absent, and `events` from `Object(data)`. Then,
  in this order:
  1. `errors` is not an array: return `{ event: null }` (a malformed block);
  2. `errors` is not empty **and** `events` is absent or `null`: return
     `{ refusal: refusalOf(errors[0]), event: null }` (an error result);
  3. otherwise: return `{ event: this.events.parse(Object(events).data) }`.
- **`refusalOf(error)`** (private) — reads the members in exactly this form, which has no array
  literal and no fallback:

  ```ts
  const { code, violations }: Record<string, unknown> = Object(Object(error).extensions);
  const first: Record<string, unknown> = Object(Object(violations)[0]);
  ```

  It returns a `BroadcastRefusal` with three members: `code` is `token(code)`, or `document_error`
  when that is `undefined`; `propertyPath` is `token(first.propertyPath)`; `violation` is
  `token(first.code)`.

- **`token(value)`** (private) — returns the value when it is a string that matches the token
  pattern, else `undefined`.

How a `next` block is classified (FR-7, FR-9):

| Block data                                         | Result              | Client does         |
| -------------------------------------------------- | ------------------- | ------------------- |
| not JSON                                           | `{ event: null }`   | drops, stays open   |
| JSON that is not an object                         | `{ event: null }`   | drops, stays open   |
| no `data`, `data: null`, no `events`, …; no errors | `{ event: null }`   | drops, stays open   |
| `errors` present and not an array                  | `{ event: null }`   | drops, stays open   |
| `errors: []` beside `data.events`                  | `{ event }`         | dedupes, hands over |
| `data.events.data` that fails envelope validation  | `{ event: null }`   | drops, stays open   |
| non-empty `errors`, `data.events` absent or `null` | `{ refusal, … }`    | closes, reports     |
| non-empty `errors` beside a present `data.events`  | `{ event }` or null | as a normal result  |

**An error result is the protocol's shape, not "any block with errors".** The service answers a
fault of the operation with one single result `{"data":null,"errors":[...]}`, without an `id:`
line, then `complete`, then the end of the body (SP:441, SP:477); only "an error result followed
by `complete`" is not sent again (SP:545), and `complete` is written only after a single result
(service ADR 0021, point 7). A block that carries `data.events` **and** a non-empty `errors` is a
subscription result with field errors: it has an `id:` line, no `complete` follows, and the
stream goes on. Revision 1 (and PRD revision 2, §6.4 decision 2) treated it as a refusal, which
would have closed the stream for the session on a block the protocol does not end with. It is now
read as any subscription result: its envelope is validated and its position becomes the cursor.
Today's schema cannot produce it (the `Event` fields are non-null scalars resolved from memory),
so the row is defensive.

> Assumption: a partial result is not reported. It delivers an event, the stream stays open, and
> the reporter is reserved for a refused subscription (FR-10). If the schema ever gains a field
> that can fail on its own, reporting it is a new requirement.

Design notes:

- `Object(x)` turns `null`, `undefined` and scalars into an object, so the chain to
  `data.events.data` has **no condition** of its own. The missing-member cases of FR-7 need no
  guard that could carry an unkillable mutant; they are still tested one by one, because the
  envelope reader is what drops them.
- **`refusalOf` holds no `[]` and no `?? []`.** A fallback such as
  `const [first] = Array.isArray(violations) ? violations : []` would give Stryker's
  `ArrayDeclaration` mutator an empty array to turn into `['Stryker was here']`. The first entry
  would then be a string, whose `propertyPath` and `code` are `undefined`, exactly what the
  original gives: a provably equivalent mutant. `Object(violations)[0]` reads the first entry of
  anything without a literal. The parser's only array literal is the `errors = []` default.
- `event` is a **required** member of `BroadcastResult` (§5). A mutated `{ event: null }`,
  `{ event }` or `{ refusal, event: null }` that became `{}` does not compile, so the TypeScript
  checker reports it `CompileError`, outside the score.
- An envelope that arrives as a JSON string is passed to the reader as a string and dropped
  there; nothing re-parses it (FR-7, research C10).
- New code types the destructured members with an annotation
  (`const { data, errors = [] }: Record<string, unknown> = Object(value)`), not with `as`. The
  annotation sits on a local inside a private method, which TB-1 does not gate.
- The bound on the three reported values is the token pattern: at most 64 characters of letters,
  digits, `_`, `.` and `-`. The service's codes and paths fit it (`VALIDATION_FAILED`,
  `Last-Event-ID`, `lastEventId`, `single_root_field`; SP:479-503). An error `message`, which may
  quote the request (SP:516), is never read.

### 4.5 `BroadcastEventParser` (AD-8)

`utils/broadcast-event-parser.ts`, same file, same class, same `type = 'crm.broadcast'`.

- **`parse(envelope: unknown): BroadcastEvent | null`** — returns `eventOf(envelope)`, or `null`
  when it throws. Only the entry changes: `JSON.parse` leaves, because the envelope now arrives as
  a value (G12).
- **`eventOf`, `instantOf` and, with #402, `valuesOf`** are unchanged, line for line (`:23-40`;
  `@402:24-51`): the type check, the string `occurredAt`, the non-empty string `id`, the code map,
  the day-exists and time-of-day checks, and with #402 the `messageValues` that `valuesOf` builds
  from `data.values` (§2.4). This change reads no more of the envelope than the head already
  does.

The `try`/`catch` stays because `eventOf` can still throw: an `occurredAt` string whose first ten
characters are not a date makes `toISOString()` throw a `RangeError` (`:37`; `@402:48`). That
input keeps the `catch` reachable, covered and killable.

Two members are called `data` on the wire, one inside the other. The GraphQL result holds the
envelope at `data.events.data`; the envelope's own `data` holds `code` and, with #402, `values`.
The values of an event are therefore at `data.events.data.data.values` in a `next` block. The
result parser reads the outer two levels and the envelope parser the inner one, so neither names
the other's path.

`type` stays a public field of the class and leaves the `BroadcastEventReader` interface: the
client no longer listens on the type name, and only the hook reads it, to hand the same value to
`BroadcastSubscriptionUrl` (FR-2, "one source for the type name").

**Why the entry takes `unknown`.** TB-1 lets `unknown` through as a parameter and names it a
review item when the method does not narrow a caught error (§2.2). This method narrows an
unvalidated wire value, which is the same job: nothing is known about the envelope until
`eventOf` has checked it, and any narrower annotation would be a claim the code has not earned.
The alternative, keeping `parse(text: string)`, would serialize the envelope the result parser
has just parsed and parse it a second time for every event (§4.9). The value travels only from
`BroadcastResultParser` to this class, both in `utils/`; no hook, component or exported shape
carries it. ADR-004 records the same reason for reviewers.

### 4.6 `BroadcastEventClient` (AD-9)

`utils/broadcast-event-client.ts`. Constructed with `BroadcastEventClientOptions` (§5).

- **State:** the set of seen envelope ids, the current source, the pending timer id, the attempt
  counter (starts at 0), the `opened` flag (starts `false`) and the cursor (starts as the empty
  string).
- **Module constants:** the first delay 1 000 ms, the ceiling 30 000 ms, the window of 500 ids.
  All three are numbers, which Stryker does not mutate; `STREAM_PATH` leaves the file.
- **`open(): BroadcastEventStop`** — calls `connect()` and returns the stop function, which clears
  the pending timer and closes the current source. Unchanged.
- **`connect()`** (private) — constructs `new window.EventSource(address.resolve(cursor))` with no
  init, so `withCredentials` is false; stores it; then wires four handlers:
  - `onopen`: set the attempt counter to 0 and the `opened` flag to `true`;
  - `onerror`: call `recover(source)`, written as an arrow with an expression body
    (`(): void => this.recover(source)`); with a block body `connect` measured 11 LLOC, one over
    the cap, and with the expression body 9;
  - listener `complete`: call `source.close()`; its data is never read;
  - listener `next`: call `accept(source, frame)`.
- **`accept(source, frame)`** (private) — asks `results.parse(frame.data)` for
  `{ refusal, event }`. With no refusal it calls `deliver(frame.lastEventId, event)` and returns.
  With a refusal it calls `source.close()` and then `refuse(refusal)`; it does not read
  `lastEventId` (PRD §6.4, decision 4).
- **`deliver(position, event)`** (private) — stores the position as the cursor **first**, returns
  when the event is `null` or its id is in the seen set, otherwise remembers the id and calls
  `receive(event.draft)`.
- **`remember(id)`** (private) — unchanged: add the id, and evict the oldest once the set holds
  more than 500 (`this.seen.size > SEEN_LIMIT`).
- **`recover(source)`** (private) — implements the rule of §3.4:
  1. read whether the browser keeps this retry: the `opened` flag is set **and**
     `source.readyState` is not `CLOSED`;
  2. clear the `opened` flag;
  3. return when the browser keeps the retry;
  4. otherwise call `source.close()`, compute `min(30 000, 1 000 · 2^attempt)`, add 1 to the
     attempt counter, and schedule `connect()` after that ceiling times `0.5 + Math.random() / 2`.

  `close()` on a source that is `CONNECTING` cancels the browser's pending reconnect; on a
  `CLOSED` source it does nothing. The delay arithmetic is today's `retry()`.

How the pieces behave:

- **`next` and `complete` are told apart by the SSE event name**, each with its own listener. No
  listener is registered for `crm.broadcast` or for unnamed messages, so a block under either name
  is ignored (FR-7).
- **An error result and a subscription result are told apart by `BroadcastResultParser`**, not by
  the presence of an `id:` line.
- **Dedupe** is keyed on the envelope id the envelope reader returns, `data.events.data.id`. The
  position is never a key (FR-8). Only ids of envelopes that passed validation are remembered, and
  an id is remembered before `receive` runs, so a rejected write does not let a duplicate in.
- **Cursor.** The `id:` line of every non-refusal `next` block, a dropped one included, becomes the
  cursor. The browser carries it on its own reconnect; the page passes it to `address.resolve` on a
  reopen. The memory and the cursor belong to the client, so they survive every reopen and start
  empty in a new client (FR-14).
- **The `opened` flag** answers one question: has this source opened since its previous `error`?
  `onopen` sets it; `recover` reads and clears it. It is always `false` when `connect()` runs,
  because `connect()` runs only at the start or after a `recover` that cleared it, so `connect()`
  does not reset it. The sequences it produces:
  - open, cut: the browser's turn; then that reconnect opens: the flag is set again, and the next
    cut is the browser's again;
  - open, cut, the reconnect fails: the page closes the source and waits the first delay;
  - never opened, an error of either kind: the page's turn, with growing delays.
- **Backoff** is today's formula and constants: 500, 1 000, 2 000, 4 000, 8 000, 15 000, 15 000 ms
  with `Math.random()` at 0; the attempt counter resets when any source opens (FR-13, FR-12).
- **Cleanup.** After a refusal or `complete` the source is closed and no timer exists, so nothing
  follows. The stop function is safe to call in every state: before any event, during a backoff
  (it clears the timer; the source it closes is already closed), while open (it closes), and after
  a refusal or `complete` (closing a closed source does nothing). No "stopped" flag is needed,
  because a browser dispatches nothing on a source after `close()` (the standard's dispatch task
  runs only "if the `readyState` attribute is set to a value other than `CLOSED`") and the only
  timer is cleared.

No guard is written for an event that arrives after `close()`. No browser delivers one, the fake
does not either (§7.1), and such a guard would be an unkillable mutant (PRD FR-11).

### 4.7 The hooks (AD-11)

- **`useBroadcastRecorder(report): BroadcastRecorder`** — `hooks/use-broadcast-recorder.ts`, new.
  It holds what the present hook does with the repository: the `received` counter and a `receive`
  callback, memoised on `[repository, report]`, that records `{ items: [draft] }`, adds 1 to the
  counter when the write settles and calls `report('app-shell:notifications-record', error)` when
  it rejects. It returns `{ received, receive }`.
- **`useBroadcastEvents(report): number`** — same file, same signature, same caller
  (`notifications-shell-slot.tsx:13`). It takes `{ received, receive }` from the recorder. Its
  effect reads `appConfigSource.url('notificationEventsUrl')`, returns when it is `undefined`,
  builds the three collaborators and the `refuse` callback as in §4.2, opens the client and
  returns the stop function. Its dependencies are `[receive, report]`, which change exactly when
  `[repository, report]` change today, so the effect re-runs in the same cases (FR-16). It
  returns `received`.

### 4.8 Measured budget of the target files

Prototypes of the seven logic files, measured with the gate's binary. Six are in their revision 2
shape. The envelope parser was measured again for revision 3 as the file #402 leaves
(`broadcast-event-parser.ts@402`) with the one-method change of §4.5:

| Target file                  | Fn  | Cl  | Max LLOC | Max cyc | Max exits |
| ---------------------------- | --- | --- | -------- | ------- | --------- |
| `broadcast-event-client`     | 9   | 4   | 9        | 5       | 1         |
| `broadcast-subscription-url` | 4   | 0   | 4        | 3       | 1         |
| `broadcast-result-parser`    | 5   | 0   | 7        | 4       | 3         |
| `broadcast-event-parser`     | 4   | 2   | 6        | 7       | 3         |
| `broadcast-refusal-signal`   | 1   | 1   | 3        | 2       | 0         |
| `use-broadcast-events`       | 2   | 1   | 7        | 4       | 1         |
| `use-broadcast-recorder`     | 1   | 4   | 4        | 5       | under 1   |
| cap                          | 10  | 6   | 10       | 10      | 3         |

Every other hard metric was inside its limit in the same runs: arguments at most 2, cognitive at
most 6, Halstead volume per function at most 702 of 1 000 and per file at most 3 516 of 8 000,
Maintainability Index (Visual Studio) at least 31 against a floor of 20.

What revision 3 changed in the numbers:

- **The envelope parser with #402** has four functions (`parse`, `eventOf`, `valuesOf`,
  `instantOf`) and two closures (the arrows `valuesOf` passes to `every` and `map`), 6 of 15
  together. `valuesOf` measures 4 LLOC and cyclomatic 7. `eventOf` keeps 6 LLOC, cyclomatic 7 and
  three exits, and its Halstead volume is 702, now the highest of any function in the seven
  files; the file's volume is 2 332 and its Maintainability Index 36. None of this is changed by
  the value entry: the same file measured with today's string entry gives the same counts, and
  `parse` alone gets smaller (volume 114 to 89).
- **Without #402** the row reads 3, 0, 6, 7, 3, and `eventOf` has volume 600. Revision 2 printed
  597, which came from a prototype that typed the destructuring with an annotation; §4.5 leaves
  `eventOf` as it is, so 600 is the number.

What revision 2 changed in the numbers:

- **The client** keeps nine functions: `constructor`, `open`, `connect`, `accept`, `deliver`,
  `remember`, `recover`, and the two arrows assigned to `onopen` and `onerror`. Its four closures
  are the stop function, the two named listeners and the timer callback. The `opened` flag added
  no function, one statement to `onopen` and one condition to `recover`, which measures 7 LLOC
  and cyclomatic 4; `connect` is at 9 LLOC with the expression-bodied `onerror` of §4.6.
- **The result parser** has five functions, one more than in revision 1: the constructor that
  takes the envelope reader. `resultOf` has three exits, which is the cap, not over it.
- **The signal** has one function and one closure (the arrow passed to `filter`, §6).

> Assumption: the prototypes prove the shape fits; they are not the implementation. The
> implementer measures again with `make lint-metrics`. If the client then exceeds a count, the
> pre-agreed lever is to move the 500-id window into a `BroadcastDuplicateGuard`
> (`utils/broadcast-duplicate-guard.ts`, one method `admits(id): boolean`, passed through the
> options), which takes one function out of the client. If `resultOf` exceeds the exit cap, its
> first two returns merge into one conditional expression. No threshold is touched.

### 4.9 Rejected designs

- **Everything in the client.** `connect` is at 10 of 10 LLOC today; a `complete` listener, the
  `errors` branch and the variables JSON do not fit one file's function and LLOC caps.
- **A `BroadcastDuplicateGuard` now.** The caps are met without it, FR-14 calls the memory "the
  client's", and a fifth collaborator would be a pattern without a need. It stays the lever above.
- **A factory in `utils/` that assembles the collaborators.** A `utils/` class may not
  value-import its siblings (`di-collaborator-policy.js:43`). The hook is the sanctioned seam.
- **Container registration.** The slot is container-free by design (README "Hooks"); pulling
  tsyringe into the shell chunk for four small objects would cost bytes on every protected page,
  and the heavy-edge test of §2.2 forbids it.
- **Carrying the raw envelope to the client** (revision 1: `BroadcastResult.envelope?: unknown`,
  and the client asking the envelope reader). TB-1 (d) bans an `unknown` member in a type-only
  file unless it is named `error` or `cause`
  (`config/typed-boundary-policy.js:172`), so `make lint-eslint` would have failed. The result
  parser now owns the envelope reader and returns a typed `BroadcastEvent | null`.
- **A callback alias `(envelope: unknown) => void`** handed to the result parser. It passes TB-1
  (an `unknown` callback parameter is allowed) but would make the parser push its output through
  a side channel while it also returns a value.
- **A `BroadcastSubscriptionVariables` interface** with `types: readonly string[]` (revision 1).
  TB-1 (c) allows an array only as a member of a named collection interface whose element is a
  named interface or class (`config/typed-boundary-policy.js:152`); an array of primitives never
  crosses a boundary. The variables are now built and serialized inside one private method.
- **Re-serializing the envelope** so the old `parse(text)` entry survives (research C10): a
  `JSON.stringify` and a second `JSON.parse` per event for no gain.
- **Reusing `ExponentialBackoffStrategy`** (`src/services/resilience/`): it is `@injectable()`,
  and its constants are 250 ms and 2 s, not the protocol's 1 s and 30 s (SP:270).
- **An `EventListener` object with `handleEvent`** to save closures: it would add a public method
  and a switch on the event type.
- **Silence instead of reporting** (allowed by brief D9): rejected in §6.

## 5. Types (type-only files, AD-17)

`types/broadcast-event.ts` keeps `BroadcastEvent`, `BroadcastEventReceiver` and
`BroadcastEventStop` as they are, **loses** `BroadcastEventClientOptions`, and changes or gains
the two interfaces below. With #402, `NotificationRecordDraft`, the type of `BroadcastEvent.draft`,
has the optional member `messageValues`; that member is #402's, declared in
`types/notification-record.ts`, and no type of this plan names it.

```ts
export interface BroadcastEventReader {
  parse(envelope: unknown): BroadcastEvent | null;
}

export interface BroadcastRecorder {
  readonly received: number;
  readonly receive: BroadcastEventReceiver;
}
```

`types/broadcast-subscription.ts`, new. It imports `BroadcastEvent` and `BroadcastEventReceiver`
from `./broadcast-event` with `import type`:

```ts
export interface BroadcastSubscriptionUrlOptions {
  readonly base: string;
  readonly type: string;
}

export interface BroadcastSubscriptionAddress {
  resolve(cursor: string): string;
}

export interface BroadcastRefusal {
  readonly code: string;
  readonly propertyPath: string | undefined;
  readonly violation: string | undefined;
}

export interface BroadcastResult {
  readonly refusal?: BroadcastRefusal;
  readonly event: BroadcastEvent | null;
}

export interface BroadcastResultReader {
  parse(text: string): BroadcastResult;
}

export type BroadcastRefusalReceiver = (refusal: BroadcastRefusal) => void;

export interface BroadcastEventClientOptions {
  readonly address: BroadcastSubscriptionAddress;
  readonly results: BroadcastResultReader;
  readonly receive: BroadcastEventReceiver;
  readonly refuse: BroadcastRefusalReceiver;
}
```

**The two files import in one direction only.** `broadcast-subscription.ts` imports from
`broadcast-event.ts`, which imports only `./notification-record`, as today. That is why the
client's options moved: left in `broadcast-event.ts` they would need the address, result-reader
and refusal types from the new file, while the new file needs `BroadcastEvent` back, and
`no-circular` counts a type-only cycle (§2.2).

**TB-1, shape by shape** (entries (a) to (e) of `config/typed-boundary-policy.js`):

- `BroadcastEventReader.parse`: an `unknown` parameter; a named type or `null` back. Passes; see
  the note below.
- `BroadcastRecorder`: a number and a named callback alias. Passes.
- `BroadcastSubscriptionUrlOptions`: two strings. Passes.
- `BroadcastSubscriptionAddress.resolve`: a string in, a string out. Passes.
- `BroadcastRefusal`: a string and two `string | undefined`. Passes.
- `BroadcastResult`: a named interface, and a named type or `null`. Passes.
- `BroadcastResultReader.parse`: a string in, a named interface out. Passes.
- `BroadcastRefusalReceiver`: a callback alias over a named interface. Passes.
- `BroadcastEventClientOptions`: two named interfaces and two callback aliases. Passes.
- Revision 1's `BroadcastResult.envelope`: an `unknown` member. **Fails (d).**
- Revision 1's `BroadcastSubscriptionVariables`: a `readonly string[]` member. **Fails (c).**

The note on the first item: (d) gates `unknown` in a type-only file as a member, a method or
call-signature **return** and an alias body, and lets a parameter through, so
`parse(envelope: unknown)` passes the lint. It is still the review item of §2.2, and §4.5 gives
the reason it stays.

The same entries, read against the code files:

- every public method takes and returns a scalar or a named type (`resolve`, the two `parse`
  methods, `open`);
- every constructor parameter property has a named interface type
  (`options: BroadcastSubscriptionUrlOptions`, `events: BroadcastEventReader`,
  `options: BroadcastEventClientOptions`, `refusal: BroadcastRefusal`);
- the only non-private properties are `BroadcastEventParser.type` and
  `BroadcastRefusalSignal.refusal`; neither is `unknown`;
- `Record<string, unknown>` and the variables object appear only as annotations of locals inside
  private methods, which the gate does not read;
- both hooks take `ShellChunkFailureHandler` and return `number` or the named `BroadcastRecorder`.

No ESLint run was allowed in planning; the table is a reading of the selectors, and
`make lint-eslint` is the proof.

The optional member obeys `exactOptionalPropertyTypes`: `refusal` is either set to a value or left
out, never set to `undefined`; `BroadcastRefusal` declares `| undefined` on the two members that
`token()` may leave empty.

`src/routes/types/shell-slot.ts` gains one member of `ShellChunkSource`:
`'app-shell:notifications-subscription'`. The file is type-only and not an ADR-significant path
(`config/docs-policy.json:57-64`).

## 6. Reporting a refused subscription (AD-10, FR-10)

**Decision: report, once, with bounded values; never log.** The PRD's literal is confirmed:
`report('app-shell:notifications-subscription', signal)`.

- `BroadcastRefusalSignal` (`utils/broadcast-refusal-signal.ts`) extends `Error`. Its shape
  follows `SecurityEventSignal`:
  - the constructor is `constructor(public readonly refusal: BroadcastRefusal)`;
  - it calls `super(message)` and then assigns `this.name = 'BroadcastRefusalSignal'`. An
    assignment in the constructor is not a redeclaration, so `noImplicitOverride` asks for
    nothing. Whoever prefers a field must write `public override readonly name = …`: `override`
    for `noImplicitOverride` (TS4114 otherwise) and `public` for
    `@typescript-eslint/explicit-member-accessibility` (`eslint.config.mjs:777`);
  - the file holds **no module-level literal**: the prefix string is written inside the
    constructor, so no static mutant exists and the test needs no isolated load.
- **The message** is built from the parts that are defined, joined by one space:

  ```ts
  ['Notification subscription refused:', refusal.code, refusal.propertyPath, refusal.violation]
    .filter((part) => part !== undefined)
    .join(' ');
  ```

  - a validation refusal reads
    `Notification subscription refused: VALIDATION_FAILED lastEventId format`;
  - a document error reads `Notification subscription refused: document_error`;
  - a refusal with a code and a violation but no property path reads
    `Notification subscription refused: VALIDATION_FAILED format`, with single spaces.

  Revision 1 specified `join(' ').trimEnd()`. `join` renders `undefined` as an empty string, so a
  missing **middle** part left two spaces inside the message, and `trimEnd` added a
  `trimEnd`-to-`trimStart` mutant. Filtering first is the simpler program and removes both.

- The message carries the three values because the reporter passes the signal to
  `observabilityCore.captureError(error, { source })` (`route-mapper.tsx:42-44`), and an exception
  capture transmits the name and message, not arbitrary fields. An operator can therefore tell a
  validation refusal from a schema mismatch (PRD §3.2), and the message set is small enough to
  group on.
- "Once per closed stream" holds by construction: the client closes the source before it calls
  `refuse`, and a closed source delivers nothing more, the `complete` that follows included.
- A 503, a cut, a take-over and a dropped block call nothing (FR-10, negative).
- With `REACT_APP_SENTRY_DSN` empty the capture is observability's existing no-op.

**Rejected: silence.** An error result on a constant request means a wrong deployment (a service
without the subscription, or a schema change). The user sees nothing by design (brief D4), so
without a report nobody would learn why the bell is quiet.

**Rejected: the name `BroadcastSubscriptionError`.** The `Error` suffix passes the naming gate but
states a role, "thrown error class", that is false of this class (§4.2).

## 7. Test design (AD-12, AD-16, FR-19)

### 7.1 `FakeEventSource` (`tests/unit/utils/fake-event-source.ts`)

The fake becomes a faithful, small model of the browser object:

- **Statics:** `CONNECTING = 0`, `OPEN = 1`, `CLOSED = 2`, `opened`, `last()`.
- **Per instance:** `url`, `init`, a `withCredentials` getter (`init?.withCredentials ?? false`),
  `readyState` (starts `CONNECTING`), `closes` (how often `close()` ran), the handler properties
  `onopen`, `onerror`, `onmessage`, and `addEventListener(type, listener)`, which keeps every
  listener of a name.
- **Drivers a test calls:**
  - `open()` sets `OPEN` and runs `onopen` and the `open` listeners;
  - `next(data, id?)` dispatches the event name `next`;
  - `complete()` dispatches `complete` with data `''` (SP:443);
  - `emit(name, data, id?)` dispatches any name; `message` also reaches `onmessage`. It exists for
    the negative test that sends `crm.broadcast` and for `complete` with other data;
  - `fail(state)`, where `state` is `CONNECTING` or `CLOSED`, runs these steps in this order:
    1. if `readyState` is `CLOSED`, return;
    2. set `readyState` to `state`;
    3. run `onerror` and the `error` listeners, once.
- **Rules it models:**
  1. **The last-event-ID buffer.** An `id` argument replaces the instance's buffer, an empty string
     included; a block without one keeps the previous value; a new instance starts with `''`. Every
     dispatched frame carries the buffer as `lastEventId`.
  2. **Nothing after close.** Once `readyState` is `CLOSED`, by `close()` or by `fail(CLOSED)`,
     every driver returns without running a handler. This check comes first in every driver.
     Today's fake keeps dispatching; that changes.
  3. **`close()`** adds 1 to `closes` and sets `CLOSED`, also when the source is already closed.
  4. **Blocks only while open.** `next()`, `complete()` and `emit()` throw an `Error` when
     `readyState` is `CONNECTING`. A browser announces the connection (`OPEN`) before it
     dispatches any message, so a block before `open()`, or between `fail(CONNECTING)` and the
     next `open()`, is a mistake in the test, and a throw makes it loud. Without this rule a test
     could deliver a `next` with no `open` and silently skip the attempt reset and the `opened`
     flag.
  5. **The handler sees the new state.** Step order of `fail` is part of the contract: the client
     reads `source.readyState` inside `onerror` (§4.6), so the state is set before the handler
     runs, and the "already closed" check comes before the state is set, or `fail(CLOSED)` would
     never run a handler.

**Sequences the tests use**, each one a browser can produce:

| Fault                                   | Driver calls                                     |
| --------------------------------------- | ------------------------------------------------ |
| a cut of an open stream                 | `open()`, `fail(CONNECTING)`                     |
| a cut, and the browser reconnect opens  | `open()`, `fail(CONNECTING)`, `open()`           |
| a cut, and the reconnect gets a 503     | `open()`, `fail(CONNECTING)`, `fail(CLOSED)`     |
| a cut, and the reconnect cannot connect | `open()`, `fail(CONNECTING)`, `fail(CONNECTING)` |
| the first request gets a 503            | `fail(CLOSED)`                                   |
| the first request cannot connect        | `fail(CONNECTING)`                               |
| an engine fails an open stream outright | `open()`, `fail(CLOSED)`                         |

> Assumption (finding declined in part): the validation asked that `fail(CLOSED)` throw unless
> the source is `CONNECTING`, because the standard never moves an open stream straight to
> `CLOSED`. The last row is kept instead. Firefox fails an open connection outright on failure
> statuses outside its short re-establish list (§3.4), and the client has a branch for exactly
> that row. With the row forbidden in the fake, the `CLOSED` half of the take-over condition
> could be replaced by `true` and no test would notice: an equivalent mutant under `break` = 100.
> One client case uses the row and names it (U-CLI-32); every other test of a 503 after a cut
> uses the third row, the standard's sequence.

The fake registers handlers set either way (property or listener), so the tests do not pin how the
client wires them. A self-test, `tests/unit/utils/fake-event-source.test.ts`, pins rules 1 to 5,
because FR-10 to FR-13 lean on them.

### 7.2 Builders (`tests/builders/broadcast-event.ts`, exported by `tests/builders/index.ts`)

`buildBroadcastEvent` stays, and so does its `data` override, which is typed `unknown`: with #402
a test passes `data: { code, values }` through it and the builder needs no new member. Added, each
with an `overrides` object and Faker values:

- `buildBroadcastPosition()` — a decimal position string, bounded so that no seed changes what
  the cursor rule does with it:
  `faker.number.int({ min: 0, max: Number.MAX_SAFE_INTEGER - 1_000 }).toString()`. It is always
  admissible (at most 16 digits) and always leaves room above it.
- `buildBroadcastResult({ position, type, envelope })` — the subscription result
  `{ data: { events: { id, type, data } } }`; the envelope defaults to `buildBroadcastEvent()`.
- `buildBroadcastReplay(cursor, envelope)` — a subscription result at a position strictly above
  `cursor` (SP:187). It accepts only a cursor that is a safe integer and returns the position
  `String(Number(cursor) + faker.number.int({ min: 1, max: 1_000 }))`; with a cursor from
  `buildBroadcastPosition()` the sum stays a safe integer. It throws on any other cursor, so a
  test cannot ask for a position above the maximum.
- `buildBroadcastValidationError({ propertyPath, code, message })` — the error result of SP:497:
  `data: null` and one error with a Faker `message`, `locations`, `path` and
  `extensions: { code: 'VALIDATION_FAILED', violations: [{ propertyPath, message, code }] }`.
- `buildBroadcastDocumentError({ message })` — an error result without `extensions`.
- `buildBroadcastStreamBody(blocks)` — the SSE text of a stream for the e2e stub: the comment
  `:\n\n`, then each block as `event:`, an optional `id:`, and `data:`; a `complete` block is
  `event: complete\ndata:\n\n`.

> Assumption (deviation from FR-19, fourth criterion; readiness IR-8): no builder is added for a
> `complete` block. The block carries no data (`event: complete` with an empty `data:` line,
> SP:443), so a builder would have nothing to vary and no `overrides` to take. Unit and
> integration tests dispatch it with the fake's `complete()` driver, and `emit('complete', …)`
> covers the one case with other data (U-CLI-27); `buildBroadcastStreamBody` writes it for the
> e2e stub. PRD revision 4 narrows FR-19 the same way.

The cursor edges stay **literal** contract values, as CLAUDE.md pattern 8 allows for a value that
is the test case: 20 digits, the maximum `18446744073709551615`, one above it, `'0'` (U-URL-7,
U-URL-8, I-5). No test computes a position with `BigInt`, which the design avoids (NFR-16), or
with `Number` above `Number.MAX_SAFE_INTEGER`. Under any `FAKER_SEED` the suite therefore takes
the same branches.

### 7.3 Unit cases

Ids are stable so the epics can cite them. "Isolated" means the module is imported through
`loadIsolated` (`tests/unit/utils/isolated-module.ts`) inside the test, as the parser test already
does (`broadcast-event-parser.test.ts:10-17`), so its module-level literals are scored.

**U-URL — `tests/unit/n/utils/broadcast-subscription-url.test.ts` (new, all isolated)**

| Id      | Case                                                                 | FR         |
| ------- | -------------------------------------------------------------------- | ---------- |
| U-URL-1 | origin and path `/api/graphql`; parameter names exactly two          | FR-1       |
| U-URL-2 | `query` equals the golden document; one root field, unaliased        | FR-1       |
| U-URL-3 | `resolve('')`: `variables` is `{ types: [type] }`, keys only `types` | FR-2       |
| U-URL-4 | a Faker type name is the one list entry                              | FR-2       |
| U-URL-5 | a path prefix is dropped; a port is kept                             | FR-1       |
| U-URL-6 | `resolve('41')`: `lastEventId` is `'41'`                             | FR-3       |
| U-URL-7 | each inadmissible cursor (list below) leaves `lastEventId` out       | FR-3       |
| U-URL-8 | `'0'`, `'7'`, the maximum and a 20-digit value below it are kept     | FR-3       |
| U-URL-9 | no `userId`, `projectId`, `types` or `lastEventId` query parameter   | FR-1, FR-4 |

U-URL-7 list: `''`, `abc`, `x41`, `41x`, `-1`, `4 1`, `1.5`, 21 digits, and
`18446744073709551616`.

**U-RES — `tests/unit/n/utils/broadcast-result-parser.test.ts` (new, all isolated)**

The parser is built with the real `BroadcastEventParser`, except in U-RES-6, which uses a
`jest.fn` reader to see exactly what value is handed over.

| Id       | Case                                                                     | FR    |
| -------- | ------------------------------------------------------------------------ | ----- |
| U-RES-1  | a subscription result gives its event (id and draft) and no refusal      | FR-5  |
| U-RES-2  | `errors: []` beside `events` gives the event                             | FR-9  |
| U-RES-3  | text that is not JSON gives `{ event: null }` and no refusal             | FR-7  |
| U-RES-4  | `null`, `42`, `"text"`, `[]` give a `null` event and no refusal          | FR-7  |
| U-RES-5  | each missing member (list below) gives a `null` event and no refusal     | FR-7  |
| U-RES-6  | the reader receives `data.events.data` as it is: object, string, array   | FR-7  |
| U-RES-7  | non-array `errors` (list below) beside a valid `events`: `null` event    | FR-9  |
| U-RES-8  | a validation error gives the code, property path and violation code      | FR-10 |
| U-RES-9  | a document error gives `document_error` and two `undefined` members      | FR-10 |
| U-RES-10 | a partial result (errors beside a valid `events`): the event, no refusal | FR-9  |
| U-RES-11 | values outside the token bound (list below) are left out                 | FR-10 |
| U-RES-12 | of two errors the first decides; no violation list gives `undefined`     | FR-10 |
| U-RES-13 | no member of the refusal contains the Faker error message                | FR-10 |
| U-RES-14 | non-empty `errors` with `events: null`, and with `data: {}`: a refusal   | FR-9  |

U-RES-5 list: no `data`; `data: null`; `data: 7`; `events` missing; `events: null`; `events.data`
missing; `events.data: null`; none of them has an `errors` member. U-RES-7 list: `'x'`, `''`,
`null`, `42`, `{}`. U-RES-11 list: a numeric code; a code with a space; one starting with `!`;
one ending with `!`; 65 characters (a 64-character value is kept); and a refusal whose property
path is out of bound while its code and violation are valid, which is the input of U-ERR-3.

**U-ERR — `tests/unit/n/utils/broadcast-refusal-signal.test.ts` (new; ids kept from revision 1)**

| Id      | Case                                                                    | FR    |
| ------- | ----------------------------------------------------------------------- | ----- |
| U-ERR-1 | validation refusal: `Error`, `name`, `refusal`, exact message           | FR-10 |
| U-ERR-2 | document error: the message ends at `document_error`, no trailing space | FR-10 |
| U-ERR-3 | code and violation, no property path: exact message, single spaces      | FR-10 |

**U-EVT — `tests/unit/n/utils/broadcast-event-parser.test.ts` (modify)**

Every case that exists on the head is kept and passes the envelope as a value instead of a
string. U-EVT-8 to 11 are the four cases that #402 adds on `data.values` (`@402:93-139`). They
exist "with #402" (§2.4), and only the way the envelope is handed in changes.

| Id       | Case                                                              | FR         |
| -------- | ----------------------------------------------------------------- | ---------- |
| U-EVT-1  | the two codes map to the two keys (existing, value entry)         | FR-5       |
| U-EVT-2  | the existing drop cases, as values                                | FR-6       |
| U-EVT-3  | `+00:00` and `.123Z` instants are kept                            | FR-6       |
| U-EVT-4  | members of `data` other than `code` and `values` are ignored      | FR-5, FR-6 |
| U-EVT-5  | a JSON **string** of a valid envelope gives `null`                | FR-7       |
| U-EVT-6  | an `occurredAt` that is no date gives `null` and does not throw   | FR-6       |
| U-EVT-7  | `type` reads `crm.broadcast`                                      | FR-2       |
| U-EVT-8  | string `values` become `messageValues`, in the object's own order | FR-5       |
| U-EVT-9  | an empty `values` object gives an empty item list                 | FR-5       |
| U-EVT-10 | no `values` member: the draft has no `messageValues` property     | FR-6       |
| U-EVT-11 | `values` of a wrong shape (list below): event kept, no values     | FR-6       |

U-EVT-4 is today's "never carries text from the event" (`:63-67`, same lines `@402`): the
envelope's `data` holds a `text` and a foreign `messageKey` beside the code, and neither
string appears anywhere in the returned event. Before #402 it reads as revision 2 had it, "extra
members of `data` are ignored and never returned"; with #402 `values` is the one member besides
`code` that is read, and U-EVT-8 to 11 own it. U-EVT-11 list: `null`, a string, a number, a list
of strings, an object with a number member, an object with an object member, and an object with
a `null` member.

**U-CLI — `tests/unit/n/utils/broadcast-event-client.test.ts` (rewrite)**

The helper builds the client from the three real collaborators (the result parser holding the
envelope parser), a `jest.fn` `receive` and a `jest.fn` `refuse`, on Jest fake timers with
`Math.random` at 0. U-CLI-1 alone uses `jest.fn` collaborators. Every case that dispatches a
block calls `open()` first (fake rule 4), and every fault is one of the sequences of §7.1.

| Id       | Case                                                                   | FR           |
| -------- | ---------------------------------------------------------------------- | ------------ |
| U-CLI-1  | first open: `resolve('')` once; one source on that URL, no init        | FR-2, FR-4   |
| U-CLI-2  | first and reopened sources: path `/api/graphql`, credentials false     | FR-1, FR-4   |
| U-CLI-3  | a valid result hands over one draft                                    | FR-5         |
| U-CLI-4  | dropped blocks hand over nothing, throw nothing, leave the source open | FR-6, FR-7   |
| U-CLI-5  | a valid result under `crm.broadcast` or `message` is ignored           | FR-7         |
| U-CLI-6  | one envelope id at positions 7 and 8 is handed over once               | FR-8         |
| U-CLI-7  | one position with two envelope ids is handed over twice                | FR-8         |
| U-CLI-8  | the window holds exactly 500 ids (two steps, below)                    | FR-8         |
| U-CLI-9  | a dropped envelope does not block a valid one with the same id         | FR-8         |
| U-CLI-10 | error result: `refuse` once, `closes` 1, no new source, no timer       | FR-9, FR-10  |
| U-CLI-11 | partial result: the draft is handed over, no `refuse`, source open     | FR-9         |
| U-CLI-12 | `errors: 'x'` beside a valid `events`: nothing, open, no `refuse`      | FR-9         |
| U-CLI-13 | error result then `complete`: `refuse` once, `closes` stays 1          | FR-10        |
| U-CLI-14 | `complete`: `closes` 1, no new source, no timer, nothing handed over   | FR-11        |
| U-CLI-15 | after `complete`: stop does not throw and nothing reopens              | FR-11        |
| U-CLI-16 | a cut of an open stream: `closes` 0, no new source, no timer in 60 s   | FR-12        |
| U-CLI-17 | seven first-request 503s: the delay table; then the reset (below)      | FR-13, FR-12 |
| U-CLI-18 | `Math.random` 0.5 gives 750 ms; 0.998 gives 999 ms                     | FR-13        |
| U-CLI-19 | a `CLOSED` error leaves one timer and opens exactly one source         | FR-13        |
| U-CLI-20 | reopen after ids 41 and a dropped block at 42 sends `'42'`, twice      | FR-3         |
| U-CLI-21 | reopen after an empty or non-decimal id sends no `lastEventId`         | FR-3         |
| U-CLI-22 | after a reopen, a replayed envelope id is dropped and a new one kept   | FR-14        |
| U-CLI-23 | a second client hands over an id the first one saw                     | FR-14        |
| U-CLI-24 | a 503, a cut and a take-over never call `refuse`                       | FR-10        |
| U-CLI-25 | stop during a backoff clears the timer                                 | FR-16        |
| U-CLI-26 | stop while open closes the source                                      | FR-16        |
| U-CLI-27 | `emit('complete', '{"data":')`: `closes` 1, nothing recorded, no throw | FR-11        |
| U-CLI-28 | after a browser reconnect of one source, a replayed id is dropped      | FR-12, FR-8  |
| U-CLI-29 | after a reopen, stop closes `FakeEventSource.last()`, not the first    | FR-16        |
| U-CLI-30 | a cut, then the reconnect cannot connect: the page takes over (below)  | FR-12        |
| U-CLI-31 | a first request that cannot connect: the page takes over at once       | FR-12, FR-13 |
| U-CLI-32 | an open stream failed outright (`open()`, `fail(CLOSED)`): reopened    | FR-13        |
| U-CLI-33 | after a take-over, an open and a cut are the browser's again           | FR-12        |

Details the table has no room for:

- **U-CLI-8, step 1:** send ids 1 to 500, then id 1 again; it is **not** handed over (`receive`
  called 500 times). **Step 2:** send id 501, then id 1 again; it **is** handed over; then id 501
  again; it is not (`receive` called 502 times). Step 1 is the only assertion that tells a window
  of 500 from a window of 499 (§7.5); today's test has it
  (`broadcast-event-client.test.ts:102-114`) and the rewrite must not lose it.
- **U-CLI-17:** seven sources in a row get `fail(CLOSED)` with no `open()`; the reopens come after
  500, 1 000, 2 000, 4 000, 8 000, 15 000 and 15 000 ms. The eighth source gets `open()`,
  `fail(CONNECTING)`, `fail(CLOSED)` (a cut, then a 503 on the browser's reconnect); the reopen
  comes after 500 ms again.
- **U-CLI-20:** `open()`, a result at `id: 41`, a dropped block at `id: 42`, `fail(CONNECTING)`,
  `fail(CLOSED)`; the reopened URL carries `lastEventId` `'42'`. That source gets `fail(CLOSED)`
  at once; the next URL carries `'42'` again.
- **U-CLI-28:** `open()`, envelope B at one position, `fail(CONNECTING)`, `open()`, B's envelope id
  again at a higher position: not handed over; a new envelope id: handed over.
- **U-CLI-30:** `open()`, a result at a position `p`, `fail(CONNECTING)`: nothing. A second
  `fail(CONNECTING)` with no `open()`: `closes` is 1, `readyState` is `CLOSED`, one timer is
  pending; no new source at 499 ms, exactly one at 500 ms, and its `variables` hold
  `lastEventId` `p`.
- **U-CLI-31:** a new source gets `fail(CONNECTING)` with no `open()`: `closes` 1, a reopen after
  500 ms whose `variables` have no `lastEventId`; the same on the reopened source: 1 000 ms.
- **U-CLI-33:** continue U-CLI-30: the reopened source gets `open()`, `fail(CONNECTING)`: `closes`
  0 on it, no timer, no new source after 60 s.

Each delay is asserted as the PRD requires: no new source at `delay − 1` ms, exactly one at
`delay`. `1000 * (0.5 + 0.998 / 2)` evaluates to exactly `999` in IEEE 754 doubles (checked with
Node), so U-CLI-18 has no rounding risk. "No timer" is `jest.getTimerCount() === 0`.

**U-REC — `tests/unit/n/hooks/use-broadcast-recorder.test.tsx` (new)**

| Id      | Case                                                                      | FR    |
| ------- | ------------------------------------------------------------------------- | ----- |
| U-REC-1 | `receive` records one unread row and the count becomes 1 when it settles  | FR-5  |
| U-REC-2 | a rejected write is reported as `app-shell:notifications-record`; count 0 | FR-5  |
| U-REC-3 | `receive` keeps its identity across renders with the same reporter        | FR-16 |
| U-REC-4 | a new reporter gives a new `receive` that reports to it                   | FR-16 |

**U-HOOK — `tests/unit/n/hooks/use-broadcast-events.test.tsx` (modify)**

| Id       | Case                                                                     | FR         |
| -------- | ------------------------------------------------------------------------ | ---------- |
| U-HOOK-1 | no setting, and a value that is not an http(s) URL: no source            | FR-15      |
| U-HOOK-2 | the source is on `<origin>/api/graphql` with `types` `['crm.broadcast']` | FR-1, FR-2 |
| U-HOOK-3 | each result is recorded unread and counted once settled                  | FR-5       |
| U-HOOK-4 | a rejected write is reported; the same envelope id is not written again  | FR-8       |
| U-HOOK-5 | each kind of error result: one report with the literal and the signal    | FR-10      |
| U-HOOK-6 | a 503 (`fail(CLOSED)`) reports nothing                                   | FR-10      |
| U-HOOK-7 | a new reporter closes the old source and opens one new one               | FR-16      |
| U-HOOK-8 | unmount closes the source                                                | FR-16      |
| U-HOOK-9 | a rerender with the same reporter keeps `FakeEventSource.opened` at 1    | FR-16      |

U-HOOK-5 asserts `report` was called exactly once with `'app-shell:notifications-subscription'` and
a value that is a `BroadcastRefusalSignal` with the exact message of §6, and that the Faker error
message is not part of it. U-HOOK-7 asserts `closes` of the two sources as `[1, 0]`, which holds
whatever state the new source is in; today's `[2, 1]` on `readyState`
(`use-broadcast-events.test.tsx:98`) goes. U-HOOK-9 carries today's "keeps one stream across
renders" (`:101-109`) over: without it a lost `useCallback` in the recorder would reopen the
stream on every render and no test would notice. No test spies on the console; the console gate
proves silence.

**U-SLOT — `tests/unit/n/components/notifications-shell-slot.test.tsx` (modify `:142-184`)**

The two existing cases keep their assertions (badge 1 to 2; an outcome plus a broadcast gives 3),
call `open()` and send a `next` block built by `buildBroadcastResult` (FR-5, FR-15).

**U-FAKE — `tests/unit/utils/fake-event-source.test.ts` (new)**

| Id       | Case                                                                       |
| -------- | -------------------------------------------------------------------------- |
| U-FAKE-1 | the id buffer keeps, replaces and empties; a new instance starts empty     |
| U-FAKE-2 | nothing runs after `close()`: no block, no `open`, no `error`              |
| U-FAKE-3 | nothing runs after `fail(CLOSED)`, a second `fail` included                |
| U-FAKE-4 | `complete()` carries `''`                                                  |
| U-FAKE-5 | `next()`, `complete()` and `emit()` throw before `open()`                  |
| U-FAKE-6 | they throw between `fail(CONNECTING)` and the next `open()`                |
| U-FAKE-7 | after `fail(CONNECTING)` and `open()`, `next()` dispatches again           |
| U-FAKE-8 | `fail(CLOSED)` runs `onerror` exactly once, and the handler reads `CLOSED` |
| U-FAKE-9 | `fail(CONNECTING)` runs `onerror` once, and the handler reads `CONNECTING` |

All nine serve FR-19.

**T-GQL — `tests/unit/tooling/notification-graphql-only.test.ts` (new, AD-16)**

It lists the files, reads them as text, and makes three assertions. Each has its own file set,
and the sets differ on purpose:

1. **No `/api/events` anywhere.** File set: every file under `src`, Markdown included.
2. **Exactly one string literal that starts with `/api/`, and it is `/api/graphql`.** File set:
   the files under `src/modules/user/features/notifications`, filtered to `*.ts` and `*.tsx`.
3. **No `WebSocket`.** File set: the same `*.ts` and `*.tsx` files as assertion 2.

Assertions 2 and 3 leave Markdown out, as FR-17's greps do with `':!*.md'`. That matters: §9.1
adds a README sentence that says the CRM never calls the service's "WebSocket route", and
assertion 3 over the README would fail on the sentence this change adds. Assertion 1 does read
the README, which is how FR-20's "no `/api/events` text" is enforced.

**How the files are listed** (readiness IR-5). The rule is the one the docs gate already follows
(`scripts/docs/repository-markdown.ts:9-40`), with the same two cases:

1. **With a `.git` entry at the repository root:** tracked files only, as FR-17's greps list
   them, through the call below, with `root` resolved from the test file's own directory. The
   `-c safe.directory` option is not optional: `make test-unit-all` runs Jest as root inside the
   dev container over a checkout that the host user owns, and git refuses such a tree as "dubious
   ownership" without it (`scripts/docs/repository-markdown.ts:23-24`,
   `scripts/docs/lint-docs.ts:33-34`). A git call that fails throws and fails the test; nothing
   catches it.

   ```ts
   execFileSync('git', ['-c', `safe.directory=${root}`, 'ls-files', '-z', '--', path], {
     cwd: root,
     encoding: 'utf8',
   });
   ```

2. **Without one:** the files found by walking the same path on disk. `make run-unit-tests-dind`
   runs this suite in a container whose source was copied with `--exclude="./.git"`
   (`Makefile:1094-1112`), where every git call fails. The docs gate takes the same fallback
   (`repository-markdown.ts:10-21`). A `.git` entry that exists and is broken is case 1 and
   fails, as there.

**It refuses an empty set.** A "no file contains …" assertion passes on no files at all, which is
the vacuous pass this repository's gates reject. So before any content assertion the test asserts,
for each of the two file sets, that it is not empty and that it contains
`src/modules/user/features/notifications/utils/broadcast-event-client.ts`; for the set of
assertion 1 it also asserts that the set contains the feature's `README.md`. A wrong path, a
renamed folder or a listing that silently returned nothing then fails by name.

> Assumption: FR-17 names greps "run on the PR head". A grep nobody runs protects nothing, so the
> same three checks become a tooling test in the `unit testing` check. #408 task 3 then cannot add
> a REST inbox path without editing a reviewed test.

One criterion of FR-19 is applied more narrowly than the PRD wrote it.

> Assumption (deviation from FR-19, last criterion): the PRD asked that every module holding
> constants, "delays, window size" included, be loaded in isolation by some test. The client's
> three module constants are numbers, and Stryker 10.1.1 has no numeric-literal mutator (§2.2),
> so they produce no static mutant and an isolated load of the client would prove nothing. The
> criterion is applied to the three files whose module-level literals are a string, a regex, an
> array or an object: the URL class, the result parser and the envelope parser. PRD revision 3
> narrows FR-19 the same way.

### 7.4 Integration cases

`tests/integration/n/broadcast-events.integration.test.tsx` (modify). The integration root
enforces 100 % on every `src` file it imports, functions included, and it imports all seven logic
files through the hook, so these cases are sized to reach every branch and every function a second
time. **Every case goes through `useBroadcastEvents`**, never through
`new BroadcastEventClient(…)` as one of today's cases does (`:55-58`): only the hook runs its own
`refuse` arrow and builds `BroadcastRefusalSignal`, and both need integration coverage.

| Id   | Case                                                                       | FR           |
| ---- | -------------------------------------------------------------------------- | ------------ |
| I-1  | no setting: no source                                                      | FR-15        |
| I-2  | a result is added to the real repository as unread; a failed write reports | FR-5         |
| I-3  | mixed blocks: only valid, new envelopes are recorded (list below)          | FR-6 to FR-8 |
| I-4  | cut, reconnect, cut, failed reconnect, then a 503 (sequence below)         | FR-12, FR-13 |
| I-5  | reopen after each of: no id, 20 digits at the maximum, one above it        | FR-3         |
| I-6  | resumed stream: a replayed envelope id is dropped, a new one recorded      | FR-14        |
| I-7  | validation error: closed, reported with the message of §6, no reopen       | FR-9, FR-10  |
| I-8  | document error, and one with unbounded members: `document_error`           | FR-10        |
| I-9  | `complete`: closed, nothing recorded, nothing reopened                     | FR-11        |
| I-10 | with #402: string `values` are recorded; a wrong shape drops them only     | FR-5, FR-6   |

I-3 list: a repeated envelope id; text that is not JSON; a foreign type; an empty id; `data: null`;
a day that does not exist; an `occurredAt` that is no date; `errors: 'x'`; `errors: []` beside a
valid result; a partial result (non-empty `errors` beside a valid `events`), which is recorded;
and the window boundary of U-CLI-8, both steps.

I-10 exists "with #402" (§2.4). It is #402's own integration case (`@402:53-76`) moved onto
`open()` and `next` blocks: one result whose envelope carries one string value, then four whose
`values` are a list, `null`, a string and an object with a number member. All five are recorded
(the count reaches 5); the first draft holds that value as its one `messageValues` item, and the
other four have no `messageValues` property. Once #402 is on the head the case is not optional:
the integration root enforces 100 % on the parser file, and no other integration case reaches
both outcomes of each condition in `valuesOf`.

I-4 sequence, each step with its assertion:

1. `open()`, one result at position `p`: recorded. This runs the `onopen` arrow, which today's
   test reaches with an explicit `source.onopen?.()` (`:60`); the new fake starts `CONNECTING`, so
   nothing calls it unless the case does.
2. `fail(CONNECTING)`: no new source, no timer.
3. `open()` (the browser's reconnect opened), `fail(CONNECTING)`: again nothing.
4. `fail(CONNECTING)` with no `open()`: the source is closed and one new source appears after
   500 ms, with `lastEventId` `p`.
5. the new source gets `fail(CLOSED)`: the next one appears after 1 000 ms, again with `p`.

I-5 exists because `resumes()` has three branch outcomes (pattern fails; shorter than 20 digits;
20 digits compared with the maximum). I-4 covers both outcomes of both conditions in `recover`,
and I-3's partial result with I-7 and I-8 covers both sides of the error-result test in
`resultOf`.

### 7.5 How each class of mutant is killed

The table lists mutants that exist under §2.2. Where a mutant does not compile, the TypeScript
checker reports it `CompileError`, outside the score; those are marked "CE".

| Mutant                                                  | Killed by                        |
| ------------------------------------------------------- | -------------------------------- |
| path, document halves and their `+`                     | U-URL-1, U-URL-2 (isolated)      |
| `'query'`, `'variables'`                                | U-URL-1, U-URL-3                 |
| the `[type]` list emptied                               | U-URL-3, U-URL-4                 |
| cursor pattern: `^` or `$` removed                      | `x41`, `41x` in U-URL-7          |
| cursor pattern: `\d` negated, quantifier removed        | `abc` in U-URL-7; U-URL-6        |
| `<`, `<=`, the or, the and in `resumes`                 | U-URL-6, U-URL-7, U-URL-8        |
| the maximum-cursor literal                              | U-URL-8 (isolated)               |
| the ternary in `variables`, each object to `{}`         | U-URL-3, U-URL-6                 |
| `errors = []` to `['Stryker was here']`                 | U-RES-5 (no `errors`, no `data`) |
| `!Array.isArray(errors)`: negation removed, true, false | U-RES-1, U-RES-7                 |
| `errors.length > 0` to `>= 0` or true                   | U-RES-5                          |
| `errors.length > 0` to `<= 0`; the test to false        | U-RES-8                          |
| the and of the error-result test to an or               | U-RES-5                          |
| "`events` absent or `null`" to true                     | U-RES-10                         |
| "`events` absent or `null`" negated; its `??`           | U-RES-8                          |
| any result object literal to `{}`                       | CE (`event` is required)         |
| `try` or `catch` block of `parse` emptied               | CE expected; else U-RES-1, 3     |
| the `??` before `document_error`; that literal          | U-RES-8, U-RES-9 (isolated)      |
| `typeof`, the and, the ternary, `'string'` in `token`   | U-RES-8, U-RES-11                |
| token pattern: anchors, negations, quantifier           | U-RES-11, U-RES-8                |
| signal: prefix literal, `' '`, the array to `[]`        | U-ERR-1                          |
| signal: `filter` removed; its test to true              | U-ERR-2, U-ERR-3                 |
| signal: the `filter` arrow, `!==` to `===`, test false  | U-ERR-1                          |
| signal: the `name` literal                              | U-ERR-1                          |
| the initial cursor `''`                                 | U-CLI-1                          |
| `opened = false` (field) to `true`                      | U-CLI-31                         |
| `opened = true` (in `onopen`) to `false`                | U-CLI-16                         |
| `opened = false` (in `recover`) to `true`               | U-CLI-30                         |
| the `onopen` block emptied                              | U-CLI-16, U-CLI-17               |
| `'next'`, `'complete'`, each handler arrow              | U-CLI-3, U-CLI-14, U-CLI-17      |
| `refusal === undefined`: negated, true, false           | U-CLI-3, U-CLI-10                |
| statement `this.deliver(…)` removed                     | U-CLI-3                          |
| statements `source.close()`, `refuse(…)` in `accept`    | U-CLI-10                         |
| `deliver`: the test to true                             | U-CLI-3                          |
| `deliver`: the test to false, the or, `=== null`        | CE (`event` may be `null`)       |
| statements `remember(…)`, `seen.add(…)` removed         | U-CLI-6                          |
| statement `receive(…)` removed                          | U-CLI-3                          |
| `remember`: `>` to `>=`                                 | **U-CLI-8 step 1 only**          |
| `remember`: `>` to `<=`, the and to an or, test true    | U-CLI-6                          |
| `remember`: `!==` negated, test false, `delete` removed | U-CLI-8 step 2                   |
| `recover`: the and to an or                             | U-CLI-31                         |
| `recover`: `!== CLOSED` to `=== CLOSED`; test false     | U-CLI-16                         |
| `recover`: `!== CLOSED` to true                         | **U-CLI-32 only**                |
| `recover`: the whole condition to true                  | U-CLI-17                         |
| `recover`: statement `source.close()` removed           | U-CLI-30 (`closes` is 1)         |
| `min` to `max`, the product, `+=`, the jitter sum       | U-CLI-17, U-CLI-18               |
| the timer arrow                                         | U-CLI-17                         |
| stop: `clearTimeout(…)` removed; the block emptied      | U-CLI-25, U-CLI-26               |
| the `refuse` arrow in the hook                          | U-HOOK-5                         |
| effect and callback dependency arrays                   | U-HOOK-7, U-REC-3, U-REC-4       |
| the `undefined` check on the setting                    | U-HOOK-1, U-HOOK-2               |
| the `catch` of the envelope parser emptied              | CE expected; else U-EVT-6        |
| `valuesOf` (#402): each guard, each or, `'object'`      | U-EVT-8, U-EVT-11                |
| `valuesOf` (#402): `every` to `some`, its arrow         | U-EVT-8, U-EVT-9, U-EVT-11       |
| `valuesOf` (#402): the returned `messageValues`         | U-EVT-8                          |

Notes for the implementer:

- **Mutants that do not exist.** The `CallExpression` mutator never writes `void 0` in this
  repository, and it removes a call statement only when nothing else in that statement is mutated
  (§2.2). So there is no mutant for `JSON.stringify(…)`, for any `Object(…)` call, for
  `this.token(…)`, `this.refusalOf(…)`, `this.events.parse(…)` or `address.resolve(…)`, for
  either `url.searchParams.set(…)` statement (each holds a string-literal mutant), for either
  `addEventListener(…)` statement (each holds a string literal and an arrow), or for
  `this.source?.close()` in the stop function (it holds the optional-chain mutant). Revision 1
  listed kills for some of them; a report will not show them.
- **Two boundaries have one killer each.** `>` to `>=` in `remember` survives "ids 1 to 501, then
  id 1 again": with a window of 499 id 1 is evicted earlier and is still handed over again, and
  id 501 is still remembered. Only step 1 of U-CLI-8 fails it. `!== CLOSED` to `true` in
  `recover` survives every sequence the standard produces; only U-CLI-32 fails it.
- **`refusalOf` carries one scored mutant**, the `??` before `document_error`. Its `Object(…)`
  calls and `[0]` have no mutator, and its returned object emptied does not compile. This holds
  only for the form pinned in §4.4; a `[]` fallback would add an equivalent mutant.
- Module-level **string, regex, array and object** literals are static mutants. They exist in
  three files: the URL class, the result parser and the envelope parser. Their tests go through an
  isolated load, or the mutant comes back `Survived` with no test run (CLAUDE.md "Static values
  need loading inside the test"). The client's three module constants are numbers and produce no
  mutant; their boundaries are killed through the operators that use them. The signal file has no
  module-level literal.
- An optional-chain mutant on `this.source?.close()` and a string mutant on the
  `ShellChunkSource` literal do not compile.
- **"CE expected"** marks a mutant that no planning run could compile. An emptied `try` or
  `catch` leaves a path that returns nothing from a function whose return type has no
  `undefined` (TS2366). If the checker scores such a mutant after all, the named test kills it.
  The maximum-cursor literal is read only for a 20-digit cursor, so U-URL-8 kills its mutant, not
  U-URL-6 as revision 1 said.
- **The three `valuesOf` rows are #402's mutants and #402's kills** (§2.4); they were read from
  its code and its tests, not run. They are listed because this change moves those tests to the
  value entry, and a kill lost in the move would be this change's survivor. One of them leans on
  the `catch` of `parse`: with `values === null` mutated to `false`, a `null` reaches
  `Object.entries`, which throws, and the event is dropped; the `null` row of U-EVT-11 expects the
  event kept and fails it. So U-EVT-11 asserts the returned event, not only the absent property.
- No `Stryker disable` directive is planned. If one equivalent mutant appears, the simpler program
  is adopted first (CLAUDE.md "Honest mutant classification").

## 8. The mocked Playwright spec (AD-13, FR-17, FR-18)

**Decision: keep it, narrow, as PRD §9 designs it, with one correction.**

- **Spec:** `tests/e2e/modules/user/features/notifications/broadcast-subscription.spec.ts`. It
  runs in `chromium`, `firefox` and `webkit` with `retries: 0`; it is outside `tests/e2e/mobile/`,
  so the mobile projects skip it. It adds no route-coverage row.
- **Helper:** `tests/e2e/utils/broadcast-subscription-stub.ts`, exporting
  `stubBroadcastSubscription(page, body)`. It routes requests whose path is `/api/graphql` on the
  page's origin and fulfills each one with `200`, `content-type: text/event-stream`,
  `cache-control: no-cache` and the body. It returns a log of `{ method, url, headers }` per
  request. The handler has **no branch**: revision 2 answered `405` to a request whose `Accept`
  lacks `text/event-stream`, as the service does (SP:353), but an `EventSource` always sends that
  header, so no test could reach the branch and its criterion could not fail (readiness IR-7).
  Test 1 asserts the `Accept` header the page sent, which is the page-side fact; the service's
  own `405` is the service's to test. PRD revision 4 drops the branch from FR-18.
- **Setup of each test:** `watchNotificationFootprint(page)`; the spec's own `page.on('request')`
  and `page.on('websocket')` logs; `overrideRuntimeConfig` with `notificationEventsUrl` set to
  the page's own origin and `flags: {}`; the stub; then the signed-in protected page, reached as
  `bell-history.spec.ts` reaches it. The page origin is in `connect-src` as `'self'`, so the real
  CSP is exercised and no CORS rule applies.
- **Body:** built by `buildBroadcastStreamBody`: the comment, one subscription result (`id: 1`,
  code `new_version`, with a Faker `text` in the envelope's `data` and no `values` member, so the
  spec is the same before and after #402), then a validation error result and `complete`. The
  page closes at the error result (FR-9), before the body ends, so each engine sends one request
  and no "connection interrupted" line can reach the console gate. Mixing the two results in one
  body is a test stub, not a protocol claim (PRD §9).

**Test 1 — "subscribes through GraphQL only" (FR-17, FR-18).** After the badge reads `2`:

- the stub log holds exactly one request: `GET`, path `/api/graphql`, `Accept` containing
  `text/event-stream`, no `last-event-id` header;
- its parameter names are exactly `query` and `variables`; `query` equals the golden document;
  `JSON.parse(variables)` deep-equals `{ types: ['crm.broadcast'] }`;
- every data request to the page origin whose path starts with `/api/` has the path
  `/api/graphql`;
- no request URL and no WebSocket URL contains `/api/events/`, and
  `footprint.notificationRequests()` is `[]`. That helper's pattern matches `/api/events/` and
  does not match the GraphQL request, so with the setting on this is real AC2 evidence.

**Test 2 — "a broadcast raises the bell and persists nothing" (FR-5, FR-18, NFR-11).**

- the badge reads `2` and the bell's description is `unreadDescription(2)`;
- the opened history shows the localized "new version" text in its first row;
- the Faker `text` of the envelope is nowhere on the page (`text` is neither `code` nor `values`,
  so this holds with #402 too);
- `footprint.notificationStorageWrites()` is `[]`.

> Assumption (correction of the PRD, **applied in PRD revision 4**; readiness IR-1): PRD
> revision 3 said the badge "reads 1" in FR-18, in its §9 and, as "from nothing to 1", in journey
> J1. The in-memory repository seeds one unread row
> (`in-memory-notification-repository.ts:9-16`), and a fresh page already shows `1`
> (`bell-history.spec.ts:123`). One broadcast therefore makes it `2`, which is also what the
> shell-slot unit test asserts (`notifications-shell-slot.test.tsx:158-164`). The spec asserts
> `2`, and FR-18, PRD §9 and J1 now say `2` as well. #402 adds no seed row (§2.4), so the number
> holds on the rebased head.

**What the spec does not prove** stays as PRD §9 lists: never-resend (a timed negative), the
browser reconnect with `Last-Event-ID`, and the 503 backoff. Unit and integration tests own them.

**Unverified, with the exit the PRD fixed.** No Playwright run was allowed in planning, so three
things are untested: that Firefox and WebKit hand a fulfilled `text/event-stream` body to an
`EventSource`; what `resourceType()` they report (the spec keys on method and path); and that no
engine logs a console error for the closed stream. If one engine fails, the implementer records the
evidence and returns the question through `correct-course`; a conditional, a skip or a broad
`allowedConsoleErrors` entry is not an acceptable fix. Dropping the spec would leave AC2's e2e
clause unmet and listed in the PR body.

> Assumption: the local `ENV=dev` lane runs the spec under React `StrictMode`
> (`src/index.tsx:74`), which runs the effect, its cleanup and the effect again. Engines start an
> `EventSource` request asynchronously, so the first, immediately closed source is expected to send
> nothing; this is unverified. If the dev lane shows two identical requests, test 1 asserts instead
> that every logged request equals the one expected request and that there is at least one. The
> production projects, which gate CI, do not double effects.

## 9. Documentation changes, line by line (FR-20 to FR-24)

Line numbers are at `59a3a299`. Where #402 moves a passage, the number at its head `6d5fc5ab`
follows as "`@402`" (§2.4); read each one again on the rebased head, searching for the quoted
text. Every changed file must pass markdownlint (lines ≤ 100) and Prettier.

### 9.1 `src/modules/user/features/notifications/README.md`

- **`:5-6` (intro).** "live broadcast events can be added from notification-service" gains
  "through its GraphQL subscription".
- **`:130-132`, `:141-143@402` (Hooks, `useBroadcastEvents`).** Rewrite: it opens the GraphQL
  subscription `events` while the setting names a service, records each event as unread through
  `useBroadcastRecorder`, reports a refused subscription as `app-shell:notifications-subscription`
  (a `BroadcastRefusalSignal`), and returns how many events have settled.
- **after `:132`, `:143@402` (Hooks).** New bullet: `useBroadcastRecorder(report)` records one
  broadcast draft, counts the settled ones and reports a rejected write as
  `app-shell:notifications-record`.
- **`:136-140`, `:147-151@402` (Broadcast events, opening paragraph).** Add one sentence: the CRM
  reads the service through GraphQL only (owner decision 2026-12-01, ADR-004) and never calls its
  REST stream, its WebSocket route or a REST inbox route.
- **`:142-148`, `:153-163@402` (the "Contract" bullet).** Not edited. It describes the envelope,
  which this change does not alter, and #402 rewrites it to add `data.values`; leaving it alone
  keeps the two changes off the same lines.
- **`:149-154`, `:164-169@402` (the "Delivery" bullet).** Replace with these bullets:
  - **Request:** `BroadcastSubscriptionUrl` builds a GET to `/api/graphql` of the configured
    origin with two parameters, the constant document (quoted in a `text` block) and
    `variables`; a first open sends `{"types":["crm.broadcast"]}` only.
  - **Reading:** the stream writes the events `next` and `complete`. `BroadcastResultParser` takes
    the envelope from `data.events.data` and hands it to `BroadcastEventParser`, which validates
    it. With #402 on the head, add that the envelope's own `data` is one level further in, so the
    `data.values` of the Contract bullet arrive at `data.events.data.data.values`.
  - **Dedupe:** by the envelope id, never by `data.events.id`, which is the stream position. State
    the service's sizing rule (reach back over the producers' retry horizon and the distance
    between the resume cursor and the last processed event, SP:188) and why the newest 500 ids
    suffice here (one low-volume type; the page resumes from the last id it received); point to
    #408 task 3 for personal types.
  - **Resume:** two carriers. The browser sends `Last-Event-ID` on its own reconnect; a stream the
    page reopens passes the last `id:` as the `lastEventId` variable, and only when it is a decimal
    unsigned 64-bit integer.
  - **Retry:** after a stream that was open is cut, the browser reconnects once by itself, at its
    own fixed delay, which has no random part, and sends `Last-Event-ID`. The page retries
    everything else: a failed browser reconnect, a first request that cannot connect, and a
    request the browser closed (a 503, any other answer than 200, or a response that is not an
    event stream; the browser hides which). The page closes the source and reopens it after a
    delay that doubles from 1 s up to 30 s and is spread over its upper half, so during an outage
    the tabs do not return together.
  - **Refusal:** an error result (`data` without `events`, and a non-empty `errors`) closes the
    stream and the request is never sent again; so does `complete`. An error result is reported
    once as `app-shell:notifications-subscription` with its code, property path and violation
    code, never its message. A result that carries an event beside `errors` is read as an event.
  - **Credentials:** the existing sentence, unchanged in meaning (no token, `withCredentials` off,
    same-origin cookies still travel).
- **Wording rule for these bullets.** "Refusal" and "refused" name only an error result, which
  is never sent again. A 503 or another answer the browser closed is retried and is never called
  a refusal; revision 1's Retry bullet said "a 503, another refusal" and contradicted the bullet
  below it.
- **`:182-186`, `:197-201@402` (Components, `NotificationsShellSlot`).** No change: it still calls
  `useBroadcastEvents(onChunkFailure)`.
- **`:199`, `:214@402` (Chunks table).** The `notifications-shell` row reads "slot, recorder, broadcast
  subscription, bell".
- **"The port this feature listens to".** Not edited (PRD FR-20 assumption).

### 9.2 `src/config/runtime/README.md`

- **`:91` (settings table).** Unchanged: "none (no stream)".
- **`:100-107` (the `notificationEventsUrl` paragraph).** Rewrite so that it says:
  - while the setting names notification-service, each protected page keeps one server-sent-events
    stream open: the GraphQL subscription `events` on `/api/graphql` of that origin, for broadcast
    events only;
  - the named service must serve that subscription (notification-service ADR 0021);
  - a service on another origin must list the CRM's origin in `CORS_ALLOWED_ORIGINS`; unset, it
    sends no CORS header and the browser cannot read the stream;
  - when the request fails (no CORS header, an answer other than 200 such as a 503, a response
    that is not an event stream, or a network fault) the bell stays quiet, the browser does not
    reveal which one failed, and the page retries with its jittered backoff: each wait is a random
    point between half of and the full ceiling, and the ceiling doubles from 1 s up to 30 s and
    resets once a stream opens. After a cut of an open stream the browser first reconnects once by
    itself, at a delay the user agent chooses;
  - when the service answers the subscription with a GraphQL error result (a non-empty `errors`
    and no `data.events`), that is a refusal (§6), not a failure: the page closes the stream,
    never retries it, and reports it once as `app-shell:notifications-subscription` (a
    `BroadcastRefusalSignal`);
  - each open tab holds one stream, so the origin should be served over HTTP/2 (at most six
    HTTP/1.1 connections per origin are shared by all tabs);
  - the unchanged sentences stay: no token, no user id, no cross-origin credentials; nothing
    persisted; the entrypoint adds the origin to `connect-src`; no build-time default; it names an
    origin, so a path prefix is dropped.
- This edit is under `src/config/**` and trips the ADR drift gate; ADR-004 answers it (§10).

### 9.3 `SECURITY.md`

- **`:270-277`, `:272-279@402` ("How `connect-src` is derived").** Keep the recorded exception
  and "authorizes no subscriber", and add:
  - the connection is the GraphQL subscription `events` on `/api/graphql`, and the CRM calls no
    REST or WebSocket route of the service (ADR-004);
  - neither the first GET nor a browser reconnect that carries `Last-Event-ID` is preflighted:
    the Fetch standard preflights a request with a non-safelisted header only when its
    unsafe-request flag is set, and an `EventSource` request does not set it (the browser adds
    the header, not page script). Should an engine preflight all the same, the service's
    preflight answer allows `last-event-id` for a listed origin;
  - the service sends no `Access-Control-Allow-Credentials`, which is why `withCredentials` stays
    off: with it on, the cross-origin read would fail.
- `:285`, `:287@402` ("a configured notification event stream") stays: the subscription is an
  event stream.
- No stated policy changes; `connect-src` stays origin-only.

> Assumption (with #402 only): the same paragraph says the CRM "shows no text an event carries"
> (`:276`, `:278@402`). #402 makes the history interpolate an event's string `values` and leaves
> that sentence as it is. If the rebased head still carries it, this edit, which rewrites the
> sentences around it, ends the clause with "except the string values a catalog key
> interpolates, which must not carry personal data (feature README, 'Broadcast events')". That
> states what #402 already ships and what NFR-11 of PRD revision 4 says; it changes no policy of
> this change. If #402 corrects the sentence itself before it merges, nothing is added.

### 9.4 `.claude/skills/architecture/SKILL.md`

- **`:276-278`.** "The one exception is the notification broadcast stream" becomes "the
  notification broadcast subscription: the GraphQL subscription `events` over SSE on
  `/api/graphql` of the origin `notificationEventsUrl` names"; the rest of the sentence stays.
- **`:287-288`.** "**notification-service** (Golang) — SSE notifications, emails, alerting."
  becomes "**notification-service** (Rust) — real-time event delivery; the CRM reads it through
  the GraphQL subscription `events` over SSE." The unverified "emails, alerting" is dropped
  (research §6.3). The `webhook-service` and `analytics-service` lines are not touched.

### 9.5 New and index

- **`docs/adr/004-notification-service-graphql-only.md`** — new (§10).
- **`docs/adr/README.md`** — one index row for ADR-004.

### 9.6 Re-checked, not changed (FR-24)

`CLAUDE.md:2819-2820,3302,3335`, `AGENTS.md:1837`, `.env.example:32-34,68-70`,
`docs/feature-flags.md:137`, `scripts/render-security-headers.js`, `src/modules/user/README.md:642`
and `.github/copilot-instructions.md`. Each names an origin, a setting or "broadcast events", never
a route or a protocol, and stays true. The two greps of FR-24 run on the PR head. With #402 on
the head these numbers differ (`CLAUDE.md` by one line; `src/modules/user/README.md` by more,
because #402 edits it); the greps find the lines, not the numbers.

## 10. ADR (AD-14)

**An ADR is written.**

- **File:** `docs/adr/004-notification-service-graphql-only.md`. `docs/adr/` holds 001 to 003 at
  `59a3a299` and at #402's head. If `main` has gained an ADR by the time of the rebase, the record
  takes the next free number, and the README, runtime README and `SECURITY.md` sentences of §9
  cite that number.
- **Title:** `ADR-004: Read notification-service through GraphQL only`.
- **Metadata:** Status `Approved`; Deciders `[@kravalg](https://github.com/kravalg)`; Date
  `2026-12-01`.
- **Sections** (all seven that `config/docs-policy.json:11-19` requires, plus the template's
  "Pros and Cons of the Options"):
  - _Context and Problem Statement_: two ways into one service (REST stream and GraphQL), the
    owner's ruling, the inbox and catch-up that follow in tasks 2 and 3.
  - _Decision Drivers_: one contract per service; no new runtime dependency; the browser's own
    resume; the gates of §2.2, named: the ADR drift gate, the licence gate, the production
    dependency scan, the bundle budgets, and the `notifications-shell` heavy-edge test
    (`performance-serving.test.ts`), which fails on any `graphql*` or `@apollo/*` module
    reachable from the shell slot.
  - _Considered Options_: A to D of §3.
  - _Decision Outcome_: GraphQL only; live events by the subscription `events` over SSE with a
    native `EventSource` in the GET form; inbox and catch-up by GraphQL queries and mutations when
    they land; names `BroadcastSubscriptionUrl`, `BroadcastEventClient`, `BroadcastRefusalSignal`
    and the tooling test T-GQL as the artifacts that implement and guard it; states the retry
    rule of §3.4 in one sentence.
  - _Pros and Cons of the Options_: for B and C, the five gates above as the cons, the
    heavy-edge test among them.
  - _Positive Consequences_ and _Negative Consequences_: among the negatives, the one unjittered
    browser reconnect after each cut (the page takes over when it fails, §3.4), the invisible
    status of a closed request (a 4xx reads as a 503), one stream per tab, and the `unknown`
    parameter of the envelope parser with the reason of §4.5.
  - _Links_: #408, notification-service ADR 0021 and `docs/streaming-protocol.md`, this bundle.

Why an ADR and not `[no-adr]`:

1. The drift gate fires in any case, because `src/config/runtime/README.md` changes
   (`config/docs-policy.json:62`). The escape hatch is documented for a "genuinely doc-irrelevant
   change" (CLAUDE.md "ADR drift gate"); a protocol boundary between the SPA and a backend service
   is the opposite.
2. The ruling outlives this pull request: tasks 2 and 3 must not reopen "REST inbox or GraphQL",
   nor "graphql-sse or `EventSource`", without superseding a record.
3. The rejected transports and their evidence then live in the repository's decision log, not
   only in a planning bundle.

> Assumption: the status is `Approved`, as in ADR-003, because both halves of the decision are in
> the owner's own issue text: "through GraphQL only" and "in the GET form for a browser
> `EventSource` (no new dependency)". If the owner disagrees with the transport at review, the
> status becomes `Proposed` in the same pull request.

## 11. Security and privacy (AD-15)

- **CSP.** `connect-src` is origin-only. `APP_CONFIG_NOTIFICATION_EVENTS_URL` is already a runtime
  source (`config/security-headers.json:51-58`), and the entrypoint keeps only its origin, so
  `/api/graphql` on that origin is admitted by the existing entry. `config/security-headers.json`,
  the generated `serve.json` and `scripts/security-headers.js` do not change (NFR-12).
- **CORS.** An `EventSource` GET is a simple request: no preflight on the first open (SP:541). The
  service must list the CRM's origin in `CORS_ALLOWED_ORIGINS`, or the browser cannot read the
  stream; this is documented for operators (§9.2). On a browser reconnect the `Last-Event-ID`
  header is added by the browser, not by page script; the Fetch standard preflights a request only
  when its unsafe-request flag is set, which an `EventSource` request does not set, so no
  preflight is expected. No engine run verified this, and the service allows the header for a
  listed origin either way (`crates/service/src/http/origin.rs:36`).
- **No credentials.** The source is constructed without an init, so `withCredentials` is false and
  a cross-origin request carries no cookie. The service offers no
  `Access-Control-Allow-Credentials` (SP:541). On a same-origin deployment the browser sends that
  origin's cookies as for any same-origin request; this stays documented, not prevented.
- **No token, no identity.** The URL holds the constant document, the type `crm.broadcast` and a
  decimal cursor. It holds no token, user id or project id, so a proxy access log of the query
  string records nothing personal. An `EventSource` cannot set headers, so the stream carries
  neither `X-Request-Id` nor `X-Correlation-Id`; that is today's state and is not changed.
- **Privacy of broadcasts.** The service authorizes no subscriber (SP:541), so the topic may carry
  only what every client may read. The CRM maps a known code to its own catalog key
  (`MESSAGE_KEYS` is keyed by `unknown`, so a prototype key misses), and the key and its text are
  always the catalog's. It renders no text from an event, with one exception that #402 brings and
  this change leaves as it finds it: the string members of the envelope's `data.values`, which
  `valuesOf` admits only from a plain object of strings and which i18next receives as
  interpolation variables and nothing else (§2.4). A value is shown only where a catalog key
  names it, and neither broadcast key does today. Before #402 the exception is empty. Nothing from
  the stream is persisted; the cursor and the 500 ids live in memory.
- **What a refusal report may contain.** Only three tokens of at most 64 characters from
  `[A-Za-z0-9_.-]`. The error `message`, which may quote the request (SP:516), is never read, and
  the report passes through `piiScrubber` like every capture.
- **Robustness against a hostile or broken stream.** Text that is not JSON, wrong shapes and
  throwing envelopes are dropped without leaving the listener; memory is bounded at 500 ids; a
  refused request is never resent.
- **Load on a failing service.** Every reopen the **page** makes comes at least 0.5 s after the
  failure and at most 30 s, with a random part, and the delay doubles while no stream opens. The
  **browser** makes at most one reconnect of its own per stream that opened, at its fixed delay
  (5 s in Firefox). A node that cannot be reached is therefore retried by the page's growing
  backoff, not by the browser at a fixed cadence (§3.4). A node that accepts a stream and cuts it
  at once is paced by the browser's delay, because each open hands the next retry back to it.
- **Request building.** The URL is built with `URL` and `URLSearchParams`; nothing is concatenated
  into the document, and the only variable part is a cursor that passed `resumes()` (NFR-14).

## 12. Fit with the gates

| Gate                      | How the design meets it                                    |
| ------------------------- | ---------------------------------------------------------- |
| Coverage 100 % (NFR-1)    | a direct unit test per new file; integration cases I-1..10 |
| Mutation 100 (NFR-2)      | §7.5, against the real mutator set of §2.2; isolated loads |
| Metrics (NFR-3)           | §4.8, measured                                             |
| jscpd (NFR-4)             | no transport code copied; the builders live under `tests/` |
| ESLint, tsc, deps (NFR-5) | classes only; types in `types/`; no value import in utils  |
| TB-1 (issue #332)         | §5, shape by shape; `interface` only; no type-file cycle   |
| Class naming (role true)  | §4.2; the reported object is a `Signal`, not an `Error`    |
| Shell heavy-edge test     | no `graphql*`, `@apollo/*`, zod or tsyringe import added   |
| No comments (NFR-6)       | rationale is here, in the README and in ADR-004            |
| i18n (NFR-7)              | no key and no catalog-owner file changes                   |
| Visual, a11y (NFR-8, 10)  | no component changes                                       |
| Budgets (NFR-9)           | no dependency; a few hundred bytes of code in one chunk    |
| CSP, paint path (NFR-12)  | §11; nothing moves onto the auth path or the entrypoint    |
| Dependencies (NFR-13)     | `package.json` and `bun.lock` unchanged                    |
| Browser support (NFR-16)  | `EventSource`, `URL`, `URLSearchParams` only; no `BigInt`  |
| Operator continuity (17)  | schema, source, renderer and compose file unchanged        |
| Docs and ADR drift (18)   | §9, §10                                                    |

The `notifications-shell` chunk loads on the Lighthouse-audited `/` page. The added code is three
small classes, one string and a hook; no build was run in planning, so the growth is unmeasured and
is read from the `bundle-size` report on the pull request.

TB-1 has one review item that the lint does not decide: the `unknown` parameter of
`BroadcastEventParser.parse` and of the `BroadcastEventReader` interface. §4.5 and ADR-004 give
the reason before a reviewer has to ask.

## 13. Traceability: FR to component to test

Components: **CLI** `BroadcastEventClient`, **URL** `BroadcastSubscriptionUrl`, **RES**
`BroadcastResultParser`, **EVT** `BroadcastEventParser`, **SIG** `BroadcastRefusalSignal`,
**HE** `useBroadcastEvents`, **HR** `useBroadcastRecorder`.

| FR    | Component     | Tests                                                           |
| ----- | ------------- | --------------------------------------------------------------- |
| FR-1  | URL, CLI, HE  | U-URL-1, 2, 5, 9; U-CLI-2; U-HOOK-2; e2e test 1                 |
| FR-2  | URL, EVT, HE  | U-URL-3, 4; U-CLI-1; U-EVT-7; U-HOOK-2; e2e test 1              |
| FR-3  | URL, CLI      | U-URL-6, 7, 8; U-CLI-20, 21, 30, 31; I-4, I-5                   |
| FR-4  | CLI, URL      | U-CLI-1, 2; U-URL-9                                             |
| FR-5  | EVT, HR, HE   | U-EVT-1, 4, 8, 9; U-CLI-3; U-REC-1; U-HOOK-3; U-SLOT; I-2, I-10 |
| FR-6  | EVT           | U-EVT-2, 3, 4, 6, 10, 11; U-CLI-4; I-3, I-10                    |
| FR-7  | RES, EVT, CLI | U-RES-3 to 6; U-EVT-5; U-CLI-4, 5; I-3                          |
| FR-8  | CLI, HR       | U-CLI-6 to 9, 28; U-HOOK-4; I-3                                 |
| FR-9  | RES, CLI      | U-RES-2, 7, 10, 14; U-CLI-10, 11, 12; I-3, I-7                  |
| FR-10 | RES, SIG, HE  | U-RES-8 to 13; U-ERR-1 to 3; U-CLI-13, 24; U-HOOK-5, 6          |
| FR-11 | CLI           | U-CLI-14, 15, 27; U-FAKE-2 to 4; I-9                            |
| FR-12 | CLI           | U-CLI-16, 17, 28, 30, 31, 33; I-4                               |
| FR-13 | CLI           | U-CLI-17, 18, 19, 31, 32; I-4                                   |
| FR-14 | CLI           | U-CLI-22, 23; I-6                                               |
| FR-15 | HE            | U-HOOK-1; U-SLOT; I-1                                           |
| FR-16 | CLI, HE, HR   | U-CLI-25, 26, 29; U-HOOK-7, 8, 9; U-REC-3, 4                    |
| FR-17 | all of `src/` | T-GQL; e2e test 1; the URL asserted in every test file          |
| FR-18 | e2e stub      | e2e tests 1 and 2                                               |
| FR-19 | test assets   | U-FAKE-1 to 9; §7.2 builders; every test above                  |
| FR-20 | feature docs  | §9.1; `make lint-md`, `make lint-docs`; T-GQL                   |
| FR-21 | runtime docs  | §9.2; `make lint-md`, `make lint-docs`                          |
| FR-22 | `SECURITY.md` | §9.3; `make lint-md`, `make lint-docs`                          |
| FR-23 | skill doc     | §9.4; the second grep of FR-24                                  |
| FR-24 | other docs    | §9.6; the two greps of FR-24                                    |

U-EVT-8 to 11 and I-10 exist with #402 on the head (§2.4).

Issue #408 criteria: AC2 rests on FR-1, FR-17 and FR-18; AC3 rests on FR-9 to FR-14, with the
PRD's evidence note for the browser-side resume (PRD §8.1).

## 14. Implementation sequence

Every commit leaves `make test-unit-all` green, so the test-first loop runs commit by commit. Two
facts fix the order. `FakeEventSource` has four consumers today (the client, hook and shell-slot
unit tests and the integration test); they call `send()` and one asserts `readyState` `[2, 1]`,
so the fake cannot change under them. And the entry of `BroadcastEventReader` changes from a
string to a value, which breaks the old client's behaviour the moment it lands.

0. **Before any code (AD-18):** wait for #402 to merge, rebase the branch onto that `main`, and
   on the rebased head read again the anchors of §9, the parser file and its two test files, and
   run `make lint-metrics` once to confirm the parser row of §4.8. If the owner has held #402,
   skip this step and leave out the items marked "with #402".
1. **Additive, nothing existing changes:** the builders (§7.2); `types/broadcast-subscription.ts`
   with the URL, address and refusal types; `BroadcastSubscriptionUrl` and
   `BroadcastRefusalSignal`, each with its test (U-URL, U-ERR). None of them uses the fake.
2. **The switch, one commit:** the `FakeEventSource` rewrite with its self-test (U-FAKE: `send`
   goes, the start state becomes `CONNECTING`, rules 2, 4 and 5 arrive); `BroadcastEventParser`'s
   value entry (U-EVT); `types/broadcast-event.ts` and the rest of
   `types/broadcast-subscription.ts`; `BroadcastResultParser` (U-RES); `BroadcastEventClient`
   (U-CLI); the two hooks and the `ShellChunkSource` member; the hook, recorder, shell-slot and
   integration tests (U-HOOK, U-REC, U-SLOT, I-1 to I-9). With #402, #402's five cases on
   `data.values` move in the same commit: four to the value entry (U-EVT-8 to 11) and one to
   `open()` and `next` blocks (I-10).
3. The e2e stub and spec.
4. The four documents, ADR-004 and its index row.
5. T-GQL, last: its first assertion reads the feature README, which names `/api/events` until
   step 4.

The numbering of steps 1 to 5 is unchanged from revision 2, so the epics' references to them
stand.

Step 2 is large because it cannot be split: the fake, the reader's entry, the client and their
four test files change meaning together, and any subset fails either the type-check or the
suite. Revision 1 put the fake first, on its own, which would have broken the four consumers
until two steps later.

Out of scope, unchanged from the PRD: #408 tasks 2 to 5, AC1, AC4, AC5, AC6; `withCredentials`;
the gateway path prefix; a larger dedupe window; `docker-compose.test.yml`.

## 15. Assumptions and deviations of this stage

1. The transport is decided again at #408 task 2; `id` stays in the selection for that (§3.3).
2. The cursor rule of PRD §6.4 decision 5 is implemented in the URL class, not as a clearing step
   in the client; the request is identical (§4.3).
3. The selection `{ id type data }`, an anonymous operation, a hand-written constant (§4.3).
4. The prototypes are evidence of fit, not the implementation; `BroadcastDuplicateGuard` is the
   agreed lever if a function count is exceeded, and one merged return if `resultOf` exceeds the
   exit cap (§4.8).
5. FR-17's greps become the tooling test T-GQL, with the file set of each assertion fixed (§7.3).
6. **PRD correction, applied:** the e2e badge reads `2`, not `1` (§8). PRD revision 4 made the
   edit in FR-18, its §9 and J1 (readiness IR-1); revision 3 had left it open.
7. The `ENV=dev` lane may double the effect; the fallback assertion is pre-agreed (§8).
8. ADR-004 has status `Approved` (§10).
9. **New against the PRD:** the hook `useBroadcastRecorder`, the file
   `types/broadcast-subscription.ts`, the class `BroadcastRefusalSignal` and the self-test of the
   fake. PRD §2 "touched layers" already covers `utils`, `types` and `hooks`.
10. FR-10's literal `'app-shell:notifications-subscription'` is confirmed, and the reported value
    is a `BroadcastRefusalSignal` whose message holds the three bounded values (§6).
11. **Changed in revision 2:** the optional `CONNECTING` bound of PRD §12 is **adopted with
    N = 1**. The browser makes the one reconnect after a cut; the page closes a source whose
    reconnect failed, or that never opened, and runs the jittered backoff (§3.4). PRD revision 3
    amends §6.4 decision 7, FR-12, FR-13, FR-20 and NFR-15 to match.
12. The issue's "a 503 or a stream that ends without `complete` is retried with the current
    backoff" is now met more closely: the page's backoff takes every retry except the first
    reconnect after a cut, which stays the browser's. The PR body says so.
13. **Changed in revision 2:** an error result is the protocol's shape, a non-empty `errors` with
    no `data.events`; a partial result is read as an event and is not reported (§4.4). PRD
    revision 3 amends §6.4 decision 2 and FR-9.
14. A source that had opened and reports `CLOSED` is the page's to retry, and the fake lets one
    test reach that row; the validation's stricter fake rule is declined for it (§3.4, §7.1).
15. The envelope parser's entry takes `unknown`; the reason is recorded for review (§4.5).
16. The reported object is named `BroadcastRefusalSignal`, by the `Signal` role of the naming
    policy; `name` is assigned in the constructor, as `SecurityEventSignal` does (§4.2, §6).
17. FR-19's isolation criterion is applied to the three files with string, regex, array or object
    module literals, not to the client, whose constants are numbers (§7.3). PRD revision 3
    narrows FR-19.
18. `SECURITY.md` states that an `EventSource` reconnect is not preflighted, with the service's
    preflight answer as the fallback (§9.3). PRD revision 3 amends FR-22, which said "may be
    preflighted".
19. The Firefox and standard citations of §3.4 were read on 2026-12-01; Chromium's 3 s
    reconnection time is from memory and not re-read. Nothing in the design depends on either
    number.
20. **New in revision 3 (AD-18):** the change is implemented after PR #402 merges, on the rebased
    head. The value entry wraps #402's `eventOf` and `valuesOf` unchanged; every statement about
    event text excepts the validated `data.values` strings; U-EVT-8 to 11 and I-10 carry #402's
    five cases over. If #402 is held, it rebases onto the value entry instead (§2.4).
21. With #402 on the head, the `SECURITY.md` clause "shows no text an event carries" gets the
    `data.values` exception in the paragraph this change already rewrites, unless #402 has
    corrected it first (§9.3).
22. ADR-004 takes the next free number if `main` gains an ADR before the rebase (§10).
23. **Deviation from FR-19, fourth criterion:** no Faker builder for a `complete` block; the
    fake's `complete()` and `buildBroadcastStreamBody` cover it (§7.2). PRD revision 4 narrows
    FR-19 to match.
24. The e2e stub has no `405` branch; test 1's `Accept` assertion is the page-side fact (§8). PRD
    revision 4 drops the branch from FR-18.
25. T-GQL lists files as the docs gate does: `git -c safe.directory=<root> ls-files` where the
    root has a `.git` entry, a walk of the same path where it has none, and in both cases a
    non-empty set that contains the named files (§7.3). The no-`.git` case goes beyond readiness
    IR-5, which named only the `safe.directory` option.
26. The parser's Halstead and count figures for the #402 shape were measured on #402's file at
    `6d5fc5ab` with one method changed; #402 may still move, so step 0 of §14 measures again.

## 16. Validation

**Coherence.** The transport (§3), the classes (§4), the types (§5) and the fake (§7.1) describe
one state machine: four handlers, two closing events, one timer, one flag. Each rule has one
owner: the request and the cursor bound in the URL class, the result shape in the result parser,
the envelope in the envelope parser, the lifecycle and the retry rule in the client, composition
and reporting in the hook.

**Requirements coverage.** Every FR-1 to FR-24 has a component and a named test or gate (§13).
NFR-1 to NFR-18 are mapped in §12. Nothing in scope is left without an owner. The requirement
texts are those of PRD revision 4: FR-5, FR-6 and NFR-11 with the `data.values` exception, FR-18
with the badge at `2` and no `405` branch, FR-19 without a `complete` builder.

**Gate coverage.** Revision 1 claimed every gate was met and had not read three of them: TB-1
(two of its type shapes would have failed `make lint-eslint`), the type-file cycle rule, and the
shell heavy-edge test. §2.2 and §12 now list them, and §5 checks each exported shape. The lint
rules were read, not run; `make lint-eslint` and `make lint-deps` on the implementation are the
proof.

**Readiness for implementation.** File paths, class names, method behaviour, type signatures, test
ids and the order of work are fixed. The metric budget is measured, not estimated: six files on
their revision 2 shapes and the envelope parser on the shape #402 gives it.

**Gaps handed on.**

- Browser behaviour that no planning run could check: `route.fulfill` of an event stream in
  Firefox and WebKit, `resourceType()`, the console on a closed stream, and whether any engine
  preflights a reconnect although the standard does not ask for it (§8, §11).
- Whether every "CE expected" mutant of §7.5 is in fact a compile error; each has a named test
  that kills it otherwise.
- The size delta of the `notifications-shell` chunk (§12).
- One function of headroom in the client file (9 of 10) and none in the exits of `resultOf`
  (3 of 3), each with a named lever (§4.8).
- #402 itself: it was read at `6d5fc5ab` and is not merged. A later commit there can move the
  anchors of §9 and the parser figures of §4.8 again; step 0 of §14 is where they are re-read.
  The badge edit that revision 2 handed on is done (§15 item 6).

**Next step.** `implementation-readiness`, round 2, once the epics carry the changes this
revision asks of them: the sequencing decision in the Overview, U-EVT-8 to 11 and I-10 in Story
1.5, the reworded U-EVT-4, the three T-GQL criteria in Story 2.1, the stub without a `405` branch
in Story 2.2, and the `@402` anchors and the `SECURITY.md` clause in Epic 3.

## 17. Revision log

### Revision 3 (2026-12-01): implementation-readiness round 1

Each finding was checked first: against the code at `59a3a299`, against PR #402 at `6d5fc5ab`
(`git diff 59a3a299...6d5fc5ab`), and for the measurement with the gate's binary. All five that
name this document are applied; none is declined. Two go further than the finding asked.

- **IR-1 (major), the e2e badge.** Confirmed: one unread seed row
  (`in-memory-notification-repository.ts:9-16`), `1` on a fresh page (`bell-history.spec.ts:123`).
  This document already asserted `2`; §8's assumption, §15 item 6 and §16 now record that PRD
  revision 4 made the edit.
- **IR-2 (major), open PR #402.** Confirmed, and wider than the finding listed: besides the parser,
  `types/notification-record.ts`, the README contract bullet and the two test files, #402 also
  moves the `SECURITY.md` paragraph of §9.3 by two lines and leaves in it a sentence its own change
  makes untrue. Applied as AD-18 and the new §2.4: the change is built after #402 merges. §4.5
  wraps `eventOf` and `valuesOf` unchanged; §4.8 measures the parser again (4 functions, 2
  closures, `eventOf` at volume 702 of 1 000); §5 notes the draft's new member; U-EVT-4 is
  reworded and U-EVT-8 to 11 and I-10 are added (§7.3, §7.4); §7.5 lists the `valuesOf` mutants;
  §8 says why the spec is the same in both orders; §9 gives the `@402` anchors, keeps off the
  Contract bullet and adds the `SECURITY.md` clause; §10 covers a taken ADR number; §11 restates
  the "no event text" rule with its one exception; §13 and §14 follow.
- **IR-5 (minor), T-GQL and git.** Confirmed (`scripts/docs/repository-markdown.ts:23-24`,
  `scripts/docs/lint-docs.ts:33-34`). Applied in §7.3: the `safe.directory` option, and non-empty
  file sets that contain the client file and, for assertion 1, the feature README. **Extended:**
  `make run-unit-tests-dind` runs the unit suite on a source copy made with
  `--exclude="./.git"` (`Makefile:1094-1112`), where no git call can work, so T-GQL also takes
  the docs gate's fallback and walks the path when the root has no `.git` entry.
- **IR-7 (minor), the stub's `405` branch.** Confirmed: an `EventSource` always sends
  `Accept: text/event-stream`, so the branch could not run. Dropped from the helper (§8).
- **IR-8 (minor), the `complete` builder.** Confirmed as an unrecorded deviation. Recorded in §7.2
  and §15 item 23; the design does not change.

**Corrected in passing.** Revision 2 gave `eventOf` a Halstead volume of 597; that prototype had
typed the destructuring with an annotation, while §4.5 says the method is not edited. Unedited it
measures 600 at `59a3a299` and 702 at #402's head (§4.8).

**What the epics need from this revision** (not this document's to edit): the sequencing decision
and step 0 of §14 in the Overview; in Story 1.5, the reworded U-EVT-4, U-EVT-8 to 11 and I-10 as
"with #402" items, and the re-check of the parser file and its two tests on the rebased head; in
Story 2.1, the three listing rules of §7.3 (the `safe.directory` option, the walk when the root
has no `.git` entry, the non-empty sets with their named files); in Story 2.2, the stub without a
`405` branch; in Epic 3, the `@402` anchors of §9.1 and §9.3, "the Contract bullet is not
edited", the Reading bullet's sentence on `data.events.data.data.values`, and the `SECURITY.md`
clause of §9.3; in the traceability table, FR-5 and FR-6 with the new ids. **The PRD needs
nothing more:** its revision 4 already carries IR-1, IR-2, IR-7 and IR-8 as this document reads
them.

### Revision 2 (2026-12-01): architecture validation

Revision 2 applied the architecture validation findings. Each was checked against
the code at `59a3a299`, the installed Stryker 10.1.1 and the service protocol at `d436ffba`.

**Blockers, both applied.**

- `BroadcastResult.envelope?: unknown` fails TB-1 (d): the result parser now holds the envelope
  reader and returns `event: BroadcastEvent | null`; the client's `events` option is gone;
  `BroadcastEventClientOptions` moved so the two type files import one way (§4.2, §4.4, §5).
- `BroadcastSubscriptionVariables.types: readonly string[]` fails TB-1 (c): the interface is
  deleted and the private `variables()` returns the serialized string (§4.3, §5).

**Majors, all applied.**

- The `CONNECTING` bound: adopted with N = 1 (§3.4, §4.6, §9.1, §10, §11); FR-12 amended.
- The gate inventory: TB-1, the type-file cycle rule, the role-true naming rule and the shell
  heavy-edge test added to §2.2 and §12; the `unknown` parameter justified (§4.5).
- The dedupe window: U-CLI-8 has two steps, and step 1 is named as the only killer of `>=`
  (§7.3, §7.5).

**Minors applied.**

- An error result is `errors` without `data.events`; a partial result is an event (§4.4).
- `SECURITY.md` wording on preflight matches §11 (§9.3).
- The README Retry bullet no longer calls a 503 a refusal (§9.1).
- The fake dispatches blocks only while open and fixes the step order of `fail` (§7.1, U-FAKE).
- The reason for admitting the cursor `0` is corrected (§4.3).
- `BroadcastSubscriptionError` is renamed `BroadcastRefusalSignal` (§4.2, §6).
- The `name` declaration is stated; the message filters undefined parts; U-ERR-3 added (§6).
- T-GQL's file sets are fixed per assertion (§7.3).
- The heavy-edge test is cited against options B and C (§3.2, §3.3, §10).
- `refusalOf`'s destructuring form is pinned, with no `[]` fallback (§4.4, §7.5).
- I-4 runs `open()`, and every integration case goes through the hook (§7.4).
- U-CLI-27 to 29 and U-HOOK-9 cover the PRD criteria that had no named test (§7.3, §13).
- The implementation sequence keeps every commit green (§14).
- The `CallExpression` mutator is described as it behaves here, and §7.5 lists only mutants
  that exist (§2.2, §7.5).
- FR-19's isolation criterion is narrowed, as a recorded deviation (§7.3, §15 item 17).
- The position builders are bounded so no Faker seed changes a branch (§7.2).

**Declined or changed, with the reason.**

- _"`fail(CLOSED)` throws unless the source is `CONNECTING`"_: declined. Firefox fails an open
  connection outright on some failure statuses, the client has a branch for it, and without a
  test that reaches it the branch holds an equivalent mutant (§3.4, §7.1). The rest of that
  finding is applied.
- _"A call is replaced with `void 0` only when it is the only mutant in its subtree"_: the
  finding was right that revision 1 overstated the mutator, and it understated the correction.
  The instrumenter sets the expression context to `false` for every source file
  (`instrumenter.js:38`), so no call is ever replaced with `void 0` here; only lone call
  statements are removed (§2.2).
- _"The maximum-cursor literal is killed by U-URL-6"_ (revision 1's own row, not a finding): it
  is read only for a 20-digit cursor, so U-URL-8 kills it (§7.5).
- _The optional report of a partial result_: not taken (§4.4).
- _`public override readonly name = …`_: allowed, not chosen; the constructor assignment of the
  `SecurityEventSignal` precedent needs neither modifier (§6).

**Changes to the PRD (revision 3):** §3.1, §6.4 decisions 2 and 7, the definitions before §7.1,
FR-9, FR-12, FR-13, FR-19, FR-20, FR-22, §8.2, §8.5, NFR-15, §11, §12 and its own revision log.
No requirement id was added, removed or renumbered.
