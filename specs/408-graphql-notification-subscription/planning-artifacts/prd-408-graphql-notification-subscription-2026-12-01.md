---
status: complete
workflowType: prd
stepsCompleted:
  - step-01-init
  - step-02-discovery
  - step-02b-vision
  - step-02c-executive-summary
  - step-03-success
  - step-04-journeys
  - step-05-domain
  - step-06-innovation
  - step-07-project-type
  - step-08-scoping
  - step-09-functional
  - step-10-nonfunctional
  - step-11-polish
  - step-12-complete
  - edit-prd-validation-findings
  - edit-prd-architecture-revision
  - edit-prd-readiness-round-1
project_name: crm
date: 2026-12-01
feature: graphql-notification-subscription
issue: 408
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/408
author: 'pm, autonomous run'
revision: 4
revised: 2026-12-01
iteration: 4
inputDocuments:
  - specs/408-graphql-notification-subscription/planning-artifacts/research-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/brief-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/readiness-408-graphql-notification-subscription-2026-12-01.md
  - https://github.com/VilnaCRM-Org/crm/issues/408
  - https://github.com/VilnaCRM-Org/crm/pull/402
  - specs/notification-visibility-variants/planning-artifacts/prd-notification-visibility-variants-2026-11-11.md
  - src/modules/user/features/notifications/README.md
  - src/modules/user/features/notifications/utils/broadcast-event-client.ts
  - src/modules/user/features/notifications/hooks/use-broadcast-events.ts
  - src/modules/user/features/notifications/types/broadcast-event.ts
  - src/routes/types/shell-slot.ts
  - src/config/runtime/README.md
  - SECURITY.md
  - .claude/skills/architecture/SKILL.md
  - CLAUDE.md
  - AGENTS.md
  - .env.example
  - scripts/render-security-headers.js
  - tests/unit/utils/fake-event-source.ts
  - tests/e2e/utils/notification-footprint.ts
  - tests/e2e/utils/fixtures.ts
  - tests/utils/override-runtime-config.ts
  - tests/e2e/modules/user/features/notifications/bell-history.spec.ts
  - src/modules/user/features/notifications/repositories/in-memory-notification-repository.ts
  - config/browser-support.json
  - README.md
  - notification-service@d436ffba:docs/streaming-protocol.md
  - notification-service@d436ffba:SECURITY.md
---

# PRD: the broadcast bell over the notification-service GraphQL subscription

**Author:** pm, autonomous run **Date:** 2026-12-01 **Issue:**
[#408](https://github.com/VilnaCRM-Org/crm/issues/408), task 1 plus acceptance criteria AC2 and
AC3. The pull request says **"Refs #408"**, never "Closes #408".

Predecessors: the [research][research], cited as "research §N" (gaps `G1`-`G14`, risks
`R1`-`R15`, open choices `C1`-`C10`), and the [brief][brief], cited as "brief §N" (goals
`G-1`-`G-7`, KPIs `KPI-1`-`KPI-13`, risks `BR-1`-`BR-14`, decisions `D1`-`D10`). The format follows
the committed [notification-visibility-variants PRD][nvv-prd], which planned the bell this change
rewires. Decisions this stage took on the owner's behalf are marked `> Assumption:`. Revision 2
applies the PRD validation findings; §15 lists what changed and what was declined. Revision 3
applies the corrections the architecture revision pass exposed (retry take-over, the shape of an
error result, preflight wording, FR-19's isolation criterion); §15 lists them too. Revision 4
applies the implementation-readiness round 1 findings that implicate this PRD (the e2e badge count,
the sequencing with open PR #402, the browser-matrix reference, the stub's `405` branch and the
`complete` builder); §15 lists them.

[research]: ./research-408-graphql-notification-subscription-2026-12-01.md
[brief]: ./brief-408-graphql-notification-subscription-2026-12-01.md
[nvv-prd]: ../../notification-visibility-variants/planning-artifacts/prd-notification-visibility-variants-2026-11-11.md

**Evidence base.** CRM worktree `/home/dima/Desktop/crm-worktrees/408-graphql-subscription`, branch
`feat/408-graphql-notification-subscription` at `59a3a299` (origin/main). notification-service
`origin/main` is `d436ffba` (merge of notification-service PR #32, 2026-12-01), tree-identical to
`e0dd2f36`, the commit the research read; this stage re-read its `SECURITY.md` with `git show`
only. Issue text from `gh issue view 408 -R VilnaCRM-Org/crm` on 2026-12-01. `notifications/` is
short for `src/modules/user/features/notifications/`, and `SP:n` is line `n` of the service's
`docs/streaming-protocol.md` at `d436ffba` (same text as at `e0dd2f36`).

## 1. Executive summary

The CRM header bell shows two broadcast notices, "maintenance planned" and "new version", pushed by
notification-service while `APP_CONFIG_NOTIFICATION_EVENTS_URL` names the service. Today the
browser receives them over the service's REST stream `/api/events/stream?types=crm.broadcast`. On
2026-12-01 the owner ruled that the CRM talks to notification-service through **GraphQL only**.

This PRD is the capability contract for moving the broadcast client onto the GraphQL subscription
`events` on `/api/graphql` (GraphQL over Server-Sent Events, notification-service ADR 0021) while
the user sees exactly what they see today. It fixes:

- the request the client sends, on a first open and on a reopen;
- how a `next` block becomes a bell notice, and what is dropped;
- the dedupe key (the envelope id, never the stream position);
- the stream's lifecycle: close on `complete` or an error result and never resend, leave a cut to
  the browser's `Last-Event-ID` reconnect, and reopen a closed stream after the existing jittered
  backoff with the `lastEventId` variable;
- the GraphQL-only boundary: no request to `/api/events/stream`, `/api/events/ws` or a REST inbox
  route, proven by unit tests, source greps and a narrow mocked Playwright spec;
- the test assets and the five documents that must describe the new route.

It changes no pixel, no text, no setting and no CSP directive.

## 2. Project classification

| Attribute        | Value                                                                  |
| ---------------- | ---------------------------------------------------------------------- |
| Project type     | web app (React 19 SPA), brownfield                                     |
| Change type      | transport migration inside one feature, no UI change                   |
| Domain           | general (CRM notifications); low domain complexity                     |
| Regulated data   | none: broadcasts carry a code, no personal data                        |
| Touched layers   | `notifications/{utils,types,hooks}`, tests, docs                       |
| Possibly touched | `src/routes/types/shell-slot.ts`: one `ShellChunkSource` value (FR-10) |
| Untouched layers | components, routes otherwise, runtime config schema, CSP, `package`    |

`src/routes/types/shell-slot.ts` is a type-only union and not an ADR-significant path in
`config/docs-policy.json`, which lists `src/routes/registry.ts` and
`src/routes/route-composer.tsx`.
No file under `notifications/components/` changes; on the PR head this prints nothing (KPI-12):

```bash
git diff --stat origin/main -- src/modules/user/features/notifications/components
```

> Assumption: step 5 (domain) and step 6 (innovation) of the BMAD PRD workflow add nothing here.
> There is no regulated domain, and following a published protocol is not an innovation. Both steps
> are recorded as run and empty rather than skipped.

## 3. Success criteria

### 3.1 User success

- A user with the setting on sees each broadcast once, with the same text, badge and history row as
  today (brief G-3).
- A user does not see a broadcast twice when a producer retries or the stream resumes within the
  500-id dedupe window (FR-8); a repeat beyond the window is the accepted limit BR-13.
- A user's page never reopens a stream the browser closed (an answer that drives the source to
  `CLOSED`) faster than the jittered backoff allows. While the service is unreachable at the
  network level, the browser makes at most one reconnect of its own and the page's jittered
  backoff paces every later attempt (FR-12, revision 3).

### 3.2 Operator success

- An operator changes nothing on upgrade: same variable, same meaning (an origin), same CSP
  (brief G-4).
- An operator can learn from the docs which route the CRM opens, that the named service must
  serve the `events` subscription (BR-11), and that a service on another origin must list the
  CRM's origin in `CORS_ALLOWED_ORIGINS` (FR-21).
- An operator can find a refused subscription through the observability boundary, and tell a
  validation refusal from a schema mismatch (FR-10).

### 3.3 Technical success

The brief's KPIs are the measures, and each maps to FRs in §8:

| KPI    | Target | Proven by                                                   |
| ------ | ------ | ----------------------------------------------------------- |
| KPI-1  | 0      | FR-17                                                       |
| KPI-2  | yes    | FR-1, FR-2                                                  |
| KPI-3  | yes    | FR-2, FR-3                                                  |
| KPI-4  | yes    | FR-11                                                       |
| KPI-5  | yes    | FR-9 (nothing recorded); "cursor unchanged" by construction |
| KPI-6  | yes    | FR-8                                                        |
| KPI-7  | yes    | FR-13, FR-3                                                 |
| KPI-8  | yes    | FR-12                                                       |
| KPI-9  | 100 %  | NFR-1                                                       |
| KPI-10 | 100 %  | NFR-2                                                       |
| KPI-11 | 0      | NFR-13                                                      |
| KPI-12 | 0      | NFR-7, NFR-8, NFR-10                                        |
| KPI-13 | 0      | FR-20 to FR-24                                              |

> Assumption: KPI-5's "cursor unchanged" is satisfied **by construction, not by a test**. Under
> brief D7 an error result closes the source and nothing ever reads the cursor again (§6.4,
> decision 4), so the error-result branch returns before it reads `lastEventId`. A test of an
> unobservable cursor cannot be written, and a guard for it would leave an equivalent mutant under
> `break` = 100; CLAUDE.md "Honest mutant classification" prefers the simpler program.

### 3.4 Measurable outcomes

- `git grep -n '/api/events' -- src` prints nothing (KPI-1), and the two allowlist greps of FR-17
  hold.
- Every behavioural FR (FR-1 to FR-19) has at least one named unit, integration or e2e test
  (§8.6) whose deletion turns a gate red (coverage or mutation). The documentation FRs (FR-20 to
  FR-24) are verified by the gate or grep named for each in §8.6.
- CI is green on every required check with no threshold, ratchet or allowlist changed.

## 4. User journeys

The actors come from brief §3: "Olena", the operator who owns the environment values, and "Taras",
a sales manager with several tabs open.

### J1 — Broadcast arrives (happy path)

Taras is on a protected page; the setting names the service. The shell slot opens one GET to
`<origin>/api/graphql?query=…&variables={"types":["crm.broadcast"]}`. A `new_version` broadcast is
published, a `next` block arrives, and the bell badge goes from 1 (the in-memory seed's one unread
row) to 2. The history row reads the localized "new version" text. FR-1, FR-2, FR-5.

### J2 — Network blip

Taras's Wi-Fi drops for a few seconds. The open stream is cut and the browser reconnects by itself,
sending `Last-Event-ID`. The service resumes after that id. If a producer wrote an envelope Taras
already has a second time, it arrives at a new, higher position and is not recorded again. FR-12,
FR-8.

### J3 — Service restart or capacity (503)

The service answers 503 while it restarts. The source closes, the page waits between 0.5 and 1 s,
then 1-2 s, then 2-4 s (never above 30 s, each with a random part), and reopens with `lastEventId`
set to the last position it saw. No notice is lost and none is duplicated. If the service cannot
be reached at all, the browser's one reconnect fails and the page follows the same delays (FR-12,
revision 3). FR-13, FR-3, FR-14.

### J4 — Subscription refused

A misdeployed service answers the subscription with an error result and `complete`. The page closes
the stream at the error result, records nothing, reports the fault once through observability, and
sends no further request. Taras sees nothing new. FR-9, FR-10, FR-11.

### J5 — Setting absent

In local dev, the e2e and Lighthouse stacks and any deployment that does not set the variable, the
page constructs no `EventSource`. FR-15.

### J6 — Leaving the page

Taras signs out or the shell slot unmounts. The stream closes, any pending reopen is cancelled, and
no request follows. FR-16.

### J7 — Operator upgrade

Olena deploys an image with this change and keeps her values. The entrypoint renders the same
`connect-src` origin, and the bell works as before, provided the service she points at serves the
`events` subscription (notification-service ADR 0021) and, when it runs on another origin, lists
the CRM's origin in `CORS_ALLOWED_ORIGINS`. FR-21, NFR-17.

## 5. Project-type requirements (web app, SPA)

- **Browsers.** Every engine on the Baseline 2023 matrix (`config/browser-support.json` and the
  README "Supported browsers" section) ships `EventSource`. The client uses no API off that floor;
  `compat/compat` must stay silent (NFR-16).
- **Paint path.** The client lives in the `notifications-shell` chunk, which loads on protected
  pages only. Nothing moves onto the auth paint path or the eager entrypoint (NFR-12).
- **Runtime configuration.** The setting stays an origin read by `appConfigSource.url()`; the route
  is resolved from it (§6.4, FR-15).
- **No SEO, offline or PWA impact.** The bell has no indexable content and no offline mode.

## 6. Scope

### 6.1 In scope (MVP for this change)

1. The GraphQL subscription request (FR-1 to FR-4).
2. Reading `next` blocks, validation, dedupe and error results (FR-5 to FR-10).
3. The stream lifecycle: `complete`, browser reconnect, page reopen, setting absent, unmount
   (FR-11 to FR-16).
4. The GraphQL-only boundary and its browser evidence (FR-17, FR-18).
5. Rewritten test doubles, builders and behaviour tests (FR-19).
6. Doc updates (FR-20 to FR-24).

### 6.2 Out of scope (recorded)

| Item                                                         | Owner / blocker         |
| ------------------------------------------------------------ | ----------------------- |
| task 2: setting names the gateway; cookie; `withCredentials` | api-gateway-service#17  |
| task 3: personal types, scope, inbox, catch-up               | notification-service#17 |
| task 4: notification-service container or mock in compose    | later change            |
| task 5: Playwright against a real container in CI            | after task 4            |
| AC1: gateway, authenticated, gateway-only CSP                | task 2                  |
| AC4: Playwright in CI against a real container               | task 5                  |
| AC5: personal notifications, inbox, catch-up                 | task 3                  |
| AC6: scenario 8 of notification-service#25                   | tasks 4 and 5           |
| UI change, connection state in the bell, new i18n key        | not planned (brief §4)  |
| new setting, schema change, CSP policy change                | not planned (brief G-4) |
| gateway path prefix in the setting                           | task 2 (R12)            |
| raising the 500-id dedupe window                             | task 3 (C6)             |
| editing `specs/notification-visibility-variants/`            | historical, left as is  |

Tasks are those of #408. Task 2 also waits on api-gateway-service#14, and task 3 on
notification-service#18.

### 6.3 UX

> Assumption: no UX specification is produced for this change (the `create-ux` stage is not
> applicable). No component, layout, copy, state, focus order or announcement changes:
> `notifications-shell-slot.tsx`, the bell, the badge and the history panel are untouched, the
> parser keeps mapping the same two codes to the same `notification_center.broadcast.*` keys, and
> a stream failure stays invisible to the user as it is today (brief §4, D4). There is no Figma
> frame to compare, so `figma-design-check` has nothing to verify. The accessibility lane still runs
> and must stay clean (NFR-10).

### 6.4 Decisions this PRD settles

The first decision fixes the request document.

> Assumption: **the subscription document is the issue's text, one constant, for every open.** It
> selects `{ id type data }` (cost 504 of 1 000, SP:342) and declares `$lastEventId: String` even
> when the variable is left out, which the protocol allows (SP:520). The architecture stage may
> narrow the selection (C3) only with a recorded reason, and FR-1 then changes with it.

The second decision defines an error result.

> Assumption: **an error result is a `next` block whose result carries a non-empty `errors`
> array and no `data.events`** (the member is absent or `null`). That is the protocol's shape:
> one single result `{"data":null,"errors":[...]}` without an `id:` line, then `complete`, then
> the end of the body (SP:441, SP:477), and only that pair is "not sent again" (SP:545). A
> **partial result**, a non-empty `errors` beside a present `data.events`, is a subscription
> result: it carries an `id:` line, no `complete` follows and the stream goes on, so it is read
> for an envelope like any other and is not reported. `"errors": []` is not an error result
> either. An `errors` member that is not an array makes the block malformed (FR-7): nothing is
> recorded, even beside a valid envelope, and the source stays open. Each branch still has one
> observable outcome, so its mutants can be killed. Revision 2 said "whatever `data` holds" and
> treated a partial result as refused; that would have closed the bell for the session on a block
> the protocol does not end the stream with (architecture §4.4).

The third decision settles completion.

> Assumption: **the page closes on an error result as well as on `complete`** (brief D7, C4). This
> honours "never send again" when a cut falls between the two blocks. With a browser (and a
> faithful fake, FR-19), nothing is dispatched after `close()`, so the `complete` that follows an
> error result never reaches the page.

The fourth decision settles what moves the cursor.

> Assumption: **the cursor is read from every `next` block that is not an error result, before
> envelope validation**, as today: a subscription result whose envelope is dropped still advances
> it, because the position was delivered and replaying a rejected block would only reject it again.
> **The error-result branch closes the source and returns before it reads `lastEventId`.** Under
> D7 the cursor is never read again after an error result (no reopen follows, and a new client
> starts empty, FR-14), so a rule about the cursor on that branch could not be observed; the
> simpler program is adopted instead of a guard whose mutant no test can kill (CLAUDE.md "Honest
> mutant classification"). This replaces the earlier "an error result never advances it" rule.

The fifth keeps an edge of today's code and adds cursor validation.

> Assumption: **an `id:` line that is not a valid cursor clears the cursor.** A valid cursor is a
> decimal unsigned 64-bit integer (SP:680): one to twenty ASCII digits and at most
> `18446744073709551615`. An empty `id:` line (as today's `|| null`), a non-decimal one or an
> overflowing one leaves the page with no cursor, so a later reopen is live only. The service never
> writes such a line; the rule exists because a browser page cannot read why a request was refused
> and must validate its cursor before it connects (SP:273). Sending such a value would draw a
> `VALIDATION_FAILED` error result on `lastEventId` (SP:493), which by decision 3 closes the bell
> until the slot remounts.

The sixth decision closes the brief's docs pass.

> Assumption: **the CLAUDE.md, AGENTS.md, `.env.example` and `docs/feature-flags.md` lines stay as
> they are** (brief §10, "Docs pass"). Each was read on 2026-12-01 and none names the REST route or
> a protocol: `CLAUDE.md:2820-2821` says "the origin of notification-service … opens no stream",
> `CLAUDE.md:3299-3303` and `AGENTS.md:1833-1837` describe `connect-src` origins only,
> `.env.example:32-34,68-70` say "notification stream" and "origin", and
> `docs/feature-flags.md:137` lists setting names. All remain true. FR-24 pins this so the
> implementation re-checks rather than edits.

The seventh decision records how the issue's retry wording is read.

> Assumption: **a stream cut without `complete` gets one reconnect from the browser
> (`Last-Event-ID`, the engine's delay, no jitter); every other retry is the page's backoff.**
> The page takes over when `error` fires on a source that has not opened since its previous
> `error` (the browser's reconnect failed, or the first request never connected) and when the
> source is `CLOSED`; it then closes the source and reopens by FR-13. This narrows #408 task 1's
> "a 503 or a stream that ends without `complete` is retried with the current backoff" (research
> G10, C7) by that one browser reconnect only. Closing the source loses nothing: the cursor the
> page passes as `lastEventId` is the `lastEventId` of the last block it read, the value the
> browser would have sent in the header. Revision 2 left every `CONNECTING` error to the browser;
> a node that cannot be reached returns no 503, so every tab would have retried at the engine's
> fixed delay for the whole outage, against SP:270 rule 3 (architecture §3.4). The PR body states
> the remaining deviation. It also states that a closed request's status is hidden from the page,
> so a 4xx problem is retried with the backoff, against SP:545 rule 4; NFR-14 keeps the page from
> causing one (architecture §3.3 option D, ADR-004).

The last decision concerns browser evidence.

> Assumption: **the mocked Playwright spec is in scope** (brief D8); the decision and its evidence
> are in §9.

## 7. Functional requirements

Requirement ids are stable. Each criterion names something a test can observe: the URL handed to
`EventSource`, the instances a fake `EventSource` records, the repository's recorded drafts, the
badge text, the timer queue under Jest fake timers, the reporter spy, the Playwright request log,
or a gate's exit code. Where a criterion speaks of "the page", the unit and integration tests
observe it through the fake; the e2e spec observes it in a browser. Criteria take the form "Given
`<state>`, when `<block, timer or action>`, then `<observable>`".

Terms used below:

- **subscription result:** an `event: next` block with an `id:` line whose data is
  `{"data":{"events":{"id":"<pos>","type":"…","data":{<envelope>}}}}`;
- **error result:** an `event: next` block whose data carries a non-empty `errors` array and no
  `data.events` (§6.4, decision 2); the protocol sends it without an `id:` line, but the
  definition does not depend on one;
- **cursor:** the last stream position the page knows, taken from the `id:` line
  (`MessageEvent.lastEventId`) and validated (§6.4, decision 5);
- **page reopen:** the page constructs a new `EventSource` after the previous one reached
  `CLOSED` or after the page closed it (FR-12); **browser reconnect:** the browser re-requests
  the same URL while the source is `CONNECTING`.

### 7.1 Subscription request

#### FR-1 — The page subscribes to `events` on `/api/graphql`

When the setting names an origin, the page opens one `EventSource` on `/api/graphql` of that
origin, in the GET form, with exactly two query parameters: `query`, holding the constant
subscription document, and `variables`, a JSON object. The request carries no other parameter.

```text
subscription ($types: [String!]!, $lastEventId: String) { events(types: $types, lastEventId: $lastEventId) { id type data } }
```

The document is this single line, character for character; `DOCUMENT` in
`broadcast-subscription-url.ts` holds it.

- Given the setting `https://notify.example`, when the slot mounts, then exactly one `EventSource`
  is constructed and its URL has origin `https://notify.example`, path `/api/graphql`, and
  parameter names exactly `query` and `variables`, in any order.
- Given that URL, when `query` is read with `URLSearchParams` (form decoding, where `+` is a space,
  SP:404), then it equals the constant document character for character (whitespace included, as
  the implementation fixes it), and the document holds one root field `events`, unaliased.
- Given that URL, when its parameters are listed, then none is named `types` or `lastEventId`, and
  its path is not `/api/events/stream` (negative).
- Given the setting `https://notify.example/gateway/` (a path prefix), when the slot mounts, then
  the path is `/api/graphql`: the prefix is dropped, as today (edge; R12, task 2 decides).
- Given the setting `https://notify.example:8443`, when the slot mounts, then the port is kept
  (edge).
- Given a module load in isolation (`loadIsolated`), when the URL is built, then the path and the
  document are read from the freshly evaluated module, so their mutants are killable (R9).

#### FR-2 — First open sends only the `types` variable

On the first open of a client, `variables` is exactly `{"types":["crm.broadcast"]}`.

- Given a fresh client, when it opens, then `JSON.parse(variables)` deep-equals
  `{ types: ['crm.broadcast'] }`.
- Given a fresh client, when it opens, then `variables` has no `lastEventId` key: not `''`, not
  `"0"`, not `null` (negative; R4, BR-4).
- Given the parser's type, when the request is built, then the type list holds exactly one entry
  and it is that value, the same one the envelope check uses (edge: one source for the type name).

#### FR-3 — A page reopen sends the cursor as the `lastEventId` variable

When the page reopens a closed stream, `variables` carries the cursor as a string in `lastEventId`
beside `types`; the document is unchanged.

- Given a subscription result with `id: 41` and then a `CLOSED` error, when the backoff elapses,
  then the new URL's `variables` deep-equals `{ types: ['crm.broadcast'], lastEventId: '41' }`.
- Given no subscription result yet and a `CLOSED` error, when the backoff elapses, then the new
  URL's `variables` has no `lastEventId` key (edge).
- Given results `id: 41` then `id: 42` and a `CLOSED` error, when the backoff elapses, then the
  reopen sends `'42'`; when that source also closes with no new result and the backoff elapses
  again, then the second reopen sends `'42'` again (edge: the cursor survives reopens).
- Given a subscription result with an empty `id:` line and a `CLOSED` error, when the page
  reopens, then `variables` has no `lastEventId` key (edge; §6.4, decision 5).
- Given a subscription result with `id: abc`, or with `id: 18446744073709551616` (one above the
  unsigned 64-bit maximum), and a `CLOSED` error, when the page reopens, then `variables` has no
  `lastEventId` key (negative; SP:273, SP:680).
- Given a subscription result with `id: 18446744073709551615` and a `CLOSED` error, when the page
  reopens, then `lastEventId` is `'18446744073709551615'` (edge: the maximum is kept).

> Assumption: the earlier criterion "an error result after cursor 41 still sends `'41'` on
> reopen" is deleted. Under FR-9 no reopen follows an error result, so it could not be tested
> (§6.4, decision 4).

#### FR-4 — The request carries no credentials and no identity

- Given any open, when the `EventSource` is constructed, then it is constructed without
  `withCredentials: true` (its `withCredentials` reads `false`), whatever the origin, the app's own
  origin included.
- Given any open, when the URL is built, then `variables` holds no `userId` and no `projectId`
  key, and the URL carries no token, cookie value or user id (negative).

The browser's own same-origin cookies, which are outside the page's control, are documented in
FR-22, not tested here.

### 7.2 Reading results

#### FR-5 — A valid subscription result becomes one unread notice

The page takes the envelope from `data.events.data`, validates it with today's rules, and records
one draft through the repository; the bell reloads.

- Given an open source, when a subscription result arrives whose envelope is `crm.broadcast` with
  code `new_version` and a valid `occurredAt`, then the repository records exactly one draft of
  kind `success`, message key `notification_center.broadcast.new_version`, created at
  `occurredAt`.
- Given the same for `maintenance_planned`, then the key is
  `notification_center.broadcast.maintenance_planned`.
- Given the shell slot with the badge at 1 after a broadcast, when a second distinct broadcast
  arrives, then the badge reads 2; given one saved outcome and one broadcast, when a second
  arrives, then it reads 3 (the existing shell-slot expectations, unchanged).
- Given a recorded broadcast, when the history renders, then no text from the envelope reaches the
  DOM except the validated `data.values` strings that PR #402 interpolates into the catalog key
  (§13); the key itself is always the catalog's.

#### FR-6 — Today's envelope validation is kept

A subscription result whose envelope fails any of today's checks is dropped: nothing is recorded.

- Given an envelope with an unknown code (for example `unknown_code`), or a prototype key such as
  `toString`, when it arrives, then nothing is recorded (negative).
- Given an envelope `type` other than `crm.broadcast`, when it arrives, then nothing is recorded,
  even when `data.events.type` reads `crm.broadcast` (edge: the envelope decides).
- Given a missing, empty or non-string envelope `id`, when it arrives, then nothing is recorded.
- Given `occurredAt` missing, without seconds, without a zone, or on a day that does not exist
  (`2026-02-30T10:00:00Z`), when it arrives, then nothing is recorded.
- Given `occurredAt` `2026-11-14T10:00:00+00:00`, and separately `2026-11-14T10:00:00.123Z`, when
  each arrives, then the notice is recorded with the matching `createdAt` (positive edges: the
  protocol passes the producer's RFC 3339 UTC time through unchanged, SP:55).
- Given an envelope `data` with extra members such as `text`, when it arrives, then the notice is
  recorded and every member other than `code` and `values` is ignored (edge; `values` is read only
  as PR #402 specifies, §13).
- Given each dropped case, when it arrives, then no `console.error` or `console.warn` is written
  and the source stays open.

#### FR-7 — Malformed blocks are dropped without failing the stream

- Given an open source, when a `next` block arrives whose data is not JSON (`{"data":`), then
  nothing is recorded, nothing is thrown out of the listener, and the source stays open
  (negative).
- Given an open source, when the data is JSON that is not an object (`null`, `42`, `"text"`,
  `[]`), then nothing is recorded.
- Given an open source, when the object has no `data` member, `data: null` and no `errors`, `data`
  that is not an object, `data.events` missing or `null`, or `data.events.data` missing, `null`, a
  string or an array, then nothing is recorded (edge: each is its own test, so each guard's mutant
  dies).
- Given an open source, when the envelope arrives as a JSON **string** inside `data.events.data`,
  then it is dropped, not re-parsed (edge: the parser reads a value, C10).
- Given an open source, when a valid subscription result is dispatched under the SSE event name
  `crm.broadcast`, or as an unnamed `message`, then nothing is recorded (negative: guards against a
  regression to the REST listener; the service writes no such name, SP:444).

#### FR-8 — Dedupe by the envelope id, never by the stream position

- Given an open source, when two subscription results at positions `7` and `8` carry the same
  envelope id, then exactly one draft is recorded (negative; R3, BR-3).
- Given an open source, when two subscription results with the same position carry different
  envelope ids, then two drafts are recorded (edge: proves the key is not `data.events.id`).
- Given envelope ids 1 to 501 received in order, when id 1 arrives again, then it is recorded
  again (the oldest left the window of 500); when id 501 arrives again, then it is not (edge).
- Given a dropped envelope (FR-6), when a valid one with the same id follows, then the valid one
  is recorded (edge: only ids of envelopes that passed validation are remembered).
- Given an envelope that passed validation whose `repository.record` rejects, when the same
  envelope id arrives again, then it is not recorded again (edge: an id handed to `receive` stays
  remembered, as today).

#### FR-9 — An error result records nothing and closes the stream

- Given an open source, when an error result
  `{"data":null,"errors":[{"message":"The request failed validation."}]}` arrives, then nothing is
  recorded, the source is closed, no new `EventSource` is constructed and no timer is pending
  (positive for the protocol rule).
- Given an open source, when a partial result arrives (a non-empty `errors` beside a valid
  `data.events` envelope), then the notice is recorded, the source stays open and the reporter is
  not called (edge: §6.4, decision 2, revision 3).
- Given an open source, when a non-empty `errors` arrives with `data.events` `null`, or with
  `data` an object without `events`, then it is an error result: nothing is recorded and the
  source closes (edge).
- Given an open source, when `"errors": []` arrives beside a valid subscription result, then the
  notice is recorded and the source stays open (edge).
- Given an open source, when a block with `"errors": "x"` arrives, even one whose `data.events`
  holds a valid envelope, then nothing is recorded and the source stays open (edge: malformed,
  FR-7).
- Given an error result, when it is handled, then no `console.error` or `console.warn` is written
  (console gate).

#### FR-10 — A refused subscription is findable by operators

An error result is reported once per closed stream through the feature's existing failure
reporting path, the `report` handler the shell slot passes in, never through the console.

- Given an error result, when it is handled, then the reporter is called exactly once as
  `report('app-shell:notifications-subscription', error)`; the test asserts that literal exactly.
  The value is added to the `ShellChunkSource` union in `src/routes/types/shell-slot.ts`. The
  architecture stage may rename it; the test then asserts the renamed literal exactly.
- Given an error result whose first error carries `extensions.code` `VALIDATION_FAILED` and a
  first violation with `propertyPath` and `code`, when it is reported, then the reported error
  carries exactly those three bounded values (SP:479-495).
- Given an error result whose first error has no `extensions.code` (a document error, for example a
  service schema without `events` or `lastEventId`, SP:508), when it is reported, then the reported
  error carries the classification `document_error` and no violation fields.
- Given any error result, when it is reported, then the reported error carries no error message,
  no envelope text and no event data (one test per kind, built from Faker builders).
- Given one body holding an error result and then `complete`, when both are dispatched, then the
  reporter is called once and the `complete` listener is never invoked (the source is closed at
  the error result; FR-19's fake drops later dispatches, as a browser does).
- Given a 503 or a cut (FR-12, FR-13), when it is handled, then the reporter is not called
  (negative: a transient fault is not a defect).

> Assumption: brief D9 binds this FR as written there. The architecture stage may decide on
> silence instead, with a reason recorded in the architecture document, as D9 allows; FR-10 then
> changes with it. The earlier wording that required a PRD revision for that choice tightened D9
> without cause and is withdrawn. The empty-DSN no-op is observability's existing, tested
> behaviour, not this feature's, so no criterion repeats it.

### 7.3 Stream lifecycle

#### FR-11 — `complete` closes the stream and the request is never sent again

- Given an open source, when an `event: complete` block arrives, then `close()` is called exactly
  once, no new `EventSource` is constructed, and no timer is pending (positive; R1, BR-1).
- Given an open source, when `complete` arrives with data `''` (SP:443), and separately with data
  that is not JSON, then the source closes and nothing is thrown or recorded (edge: the `complete`
  handler never parses its data).
- Given a source closed by `complete`, when the fake is asked to dispatch any further block or an
  `error`, then no listener or handler of that source runs (edge: asserted on the fake, FR-19, not
  guarded inside the client).
- Given a stream closed by `complete`, when the stop function runs, then nothing throws and nothing
  reopens (edge).

With D7, the protocol's normal error-then-`complete` pair never reaches the `complete` listener
(FR-10), so `complete` reaches an open source only after a non-error single result, which the
service does not send (SP:535). FR-11 still pins that case as a defensive branch.

#### FR-12 — A cut stream gets one browser reconnect; the page takes over when it fails

After a stream that was open is cut, the page leaves the first reconnect to the browser, which
sends `Last-Event-ID`; the service lets that header win over the `lastEventId` variable on the
original URL (SP:520). When `error` fires on a source that has **not opened since its previous
`error`**, the page closes that source and reopens by FR-13.

- Given an open source, when `error` fires with `readyState` `CONNECTING`, then the page constructs
  no new `EventSource`, schedules no timer and does not close the source (positive; C7).
- Given that source, when `error` fires again with `readyState` `CONNECTING` and no `open` in
  between, then the page calls `close()` on it exactly once and schedules one reopen after the
  first backoff delay, whose URL follows FR-3 (positive: the browser's reconnect could not
  connect).
- Given a new source that has never opened, when `error` fires with `readyState` `CONNECTING`,
  then the page closes it and schedules a reopen as above; consecutive failures of this kind
  follow FR-13's delays (edge: the service is unreachable from the start).
- Given envelope B recorded and a reconnect, when the resumed stream delivers B's envelope id again
  at a position greater than the cursor (a producer retry), then it is not recorded; a newer
  envelope is (edge; FR-8).
- Given a browser reconnect, when `open` fires, then the backoff attempt counter resets, so a later
  `CLOSED` waits the first delay again, and the next cut is left to the browser again (edge).

> Assumption: the one reconnect the browser makes uses the engine's default delay and has no
> jitter (R6, BR-6); the service writes no `retry:` field (SP:444). This is accepted for one
> attempt per opened stream, as in the service's own browser recipe (SP:615-616). It is **not**
> accepted for an outage. A refused connection, a DNS failure or a reset before the head is a
> network error, on which the EventSource processing model re-establishes the connection and
> leaves the source `CONNECTING`; left alone, the browser would repeat that at a fixed delay for
> as long as the service is unreachable, in every open tab at once, which is what SP:270 rule 3
> forbids. Hence the take-over at the second consecutive failure. Only an answer other than `200`
> or a wrong MIME type drives the source to `CLOSED` by the standard (SP:271-273). This is the
> option §12 handed to the architecture stage, adopted with N = 1 (architecture AD-3); revision 2
> had accepted the browser's pacing for outages too.

#### FR-13 — A closed stream reopens after the jittered backoff

When the source reaches `CLOSED` without `complete` and without an error result (a 503, or another
non-200 or non-event-stream answer), or when the page closed it under FR-12, the page reopens after
`min(30 000, 1 000 · 2^attempt) · (0.5 + random / 2)` ms, where `attempt` counts consecutive
reopens and resets when a source opens. Each delay is asserted with Jest fake timers: no new
`EventSource` at `delay − 1` ms, exactly one at `delay`.

- Given `Math.random` returning `0`, when three consecutive `CLOSED` errors occur with no open in
  between, then the reopens are scheduled after exactly 500, 1 000 and 2 000 ms (positive).
- Given `Math.random` returning `0.998`, when the first `CLOSED` error occurs, then the reopen is
  scheduled after exactly 999 ms (edge: `1 000 · (0.5 + 0.499)`; the random part scales the full
  delay).
- Given `Math.random` returning `0`, when the sixth consecutive `CLOSED` error occurs, then the
  reopen is scheduled after exactly 15 000 ms, not 16 000 ms; when the seventh occurs, then after
  exactly 15 000 ms again (edge: the 30 000 ms ceiling applies before the jitter).
- Given a reopen whose source opens, when it later closes, then the delay is 500 ms again with
  `Math.random` at `0` (edge).
- Given a `CLOSED` error, when it is handled, then exactly one timer is pending and exactly one new
  `EventSource` is constructed when it fires (negative: no storm).
- Given the reopen, when its URL is built, then it follows FR-3.

#### FR-14 — Resume after a reopen records no duplicate

- Given envelopes A and B recorded, a `CLOSED` error and a page reopen with `lastEventId` = pos(B),
  when the resumed stream delivers B's envelope id again at a position above pos(B) (a producer
  retry) and then C, then only C is recorded (positive; AC3).
- Given a reopen, when blocks arrive on the new source, then the dedupe memory is the client's, not
  the source's: it survives every reopen of one client (edge).
- Given a new client (the slot remounts), when it opens, then its dedupe memory and cursor start
  empty (edge).

#### FR-15 — With the setting absent the page opens nothing

- Given no `notificationEventsUrl` in the runtime config, when the slot mounts, then no
  `EventSource` is constructed.
- Given a value that is not an absolute `http(s)` URL, when the slot mounts, then the browser reads
  it as absent and no `EventSource` is constructed (edge: `appConfigSource.url()`).
- Given the setting absent, when the slot is used, then the badge and history behave exactly as
  today (shell-slot tests unchanged).

#### FR-16 — Stop closes everything

- Given an open source, when the slot unmounts, then the source is closed and nothing reopens.
- Given a pending backoff timer, when the slot unmounts, then the timer is cleared and no
  `EventSource` is constructed afterwards (edge).
- Given a mounted slot, when the effect re-runs with a new `report` handler, then the old source is
  closed and one new source is opened (edge: exactly one live source per mounted slot).

### 7.4 GraphQL-only boundary

#### FR-17 — The CRM sends no request to the REST stream, the WebSocket route or a REST inbox

The source-level checks run on the PR head and need no e2e spec:

```bash
git grep -n '/api/events' -- src
git grep -nE "['\"\`]/api/" -- src/modules/user/features/notifications ':!*.md'
git grep -n WebSocket -- src/modules/user/features/notifications ':!*.md'
```

- Given the source tree, when the first grep runs, then it prints nothing (KPI-1; this includes the
  feature README, FR-20).
- Given the source tree, when the second grep runs, then it prints exactly one line, whose string
  literal is `/api/graphql` (a positive allowlist: no REST inbox route such as `/api/notifications`
  and no other `/api/` path can be added without failing it).
- Given the source tree, when the third grep runs, then it prints nothing (no `WebSocket` in the
  notifications feature).
- Given every unit, hook, shell-slot and integration test of the stream, when an `EventSource` is
  constructed, then its URL has the path `/api/graphql` (negative coverage of a regression to the
  REST route).
- Given the mocked e2e spec (FR-18), when the test ends, then no data request goes to
  `/api/events/stream` or `/api/events/ws`, and every data request to the page origin with a path
  under `/api/` goes to `/api/graphql` (AC2's "e2e check of the page's requests"). A **data
  request** is one whose `resourceType()` is `fetch`, `xhr`, `eventsource` or `websocket`
  (`DATA_REQUEST_TYPES` in `tests/e2e/utils/notification-footprint.ts`).

#### FR-18 — Browser-level evidence with a mocked GraphQL-over-SSE answer

A Playwright spec under `tests/e2e/modules/user/features/notifications/` proves the request shape
and the happy path in the three desktop engines, against the production build, with the answer
mocked. Its design and the reasons are in §9.

- Given the runtime config overridden for one page so `notificationEventsUrl` is the app's own
  origin, and a route handler on `/api/graphql`, when a signed-in user opens a protected page, then
  exactly one request reaches `/api/graphql`, of method `GET` (the request log keys on method and
  path, not on `resourceType()`).
- Given that request, when its headers are read, then `Accept` contains `text/event-stream` and
  there is no `Last-Event-ID` header (SP:353, SP:358).
- Given that request, when its URL is read with `URLSearchParams`, then `query` equals the constant
  document and `JSON.parse(variables)` deep-equals `{ types: ['crm.broadcast'] }`.
- Given the route handler, when it answers the subscription request, then it fulfills status `200`,
  `content-type: text/event-stream`, `cache-control: no-cache`, and a body that starts with `:\n\n`
  (SP:424-427). It has no `405` branch: the HTML standard lets a user agent set `Accept`, and the target
  engines' `EventSource` sends `Accept: text/event-stream`, which the second bullet asserts, so
  such a branch could never run there (revision 4).
- Given the body's subscription result with code `new_version`, when it is delivered, then the bell
  badge reads `2` (the in-memory seed's one unread row plus one) and the bell's accessible
  description is `unreadDescription(2)`.
- Given the whole test, when it ends, then no request URL matches `/api/events/(stream|ws)`, and
  `notificationStorageWrites()` from the footprint helper returns `[]` (NFR-11).
- Given the spec, when it is linted and run, then it uses no `waitForTimeout`, no conditional and
  no skip, and runs in `chromium`, `firefox` and `webkit` with `retries: 0` (zero-flake policy).

> Assumption: `resourceType()` is `eventsource` in Chromium, but no planning run could check what
> Firefox and WebKit report. The spec therefore identifies the request by method and path in every
> engine. It asserts `resourceType()` only if the implementation shows the same value in all three
> engines; a per-engine conditional is not allowed (`playwright/no-conditional-in-test`).

### 7.5 Verification assets

#### FR-19 — Test doubles, builders and behaviour tests speak GraphQL blocks

- Given `tests/unit/utils/fake-event-source.ts`, when a test drives it, then it dispatches
  listeners by SSE event name (`next`, `complete`), exposes each instance's URL,
  `withCredentials` and `close()` calls, models the last-event-ID buffer per instance (a block
  without an `id:` keeps the previous value; a new instance starts with an empty buffer), and
  drives `readyState` with `open`, `CONNECTING` and `CLOSED` errors. It dispatches a block only
  while the source is open. It throws while `CONNECTING`, as a browser dispatches nothing before
  it has announced the connection, and drops the block once `CLOSED` (revision 3; architecture
  §7.1).
- Given a closed `FakeEventSource`, when a test asks it to dispatch a block or an `error`, then no
  listener or handler runs, as in a browser (today's fake keeps dispatching after `close()`; that
  is changed).
- Given the fake, when it dispatches `complete`, then the event's data is `''` (SP:443).
- Given `tests/builders/broadcast-event.ts` (exported through `tests/builders/index.ts`), when a
  test needs blocks, then it adds Faker builders for a subscription result (position plus
  envelope) and an error result of each kind (FR-10), each with an `overrides` object; the
  existing envelope builder is reused. A builder for a replayed block takes a position strictly
  above the cursor the test sent (SP:187). A `complete` block carries no data, so it gets no
  Faker builder: the fake's `complete()` dispatches it in unit and integration tests, and
  `buildBroadcastStreamBody` writes it for the e2e stub (revision 4).
- Given the client, parser, hook, shell-slot and integration tests, when they dispatch blocks, then
  none dispatches the event name `crm.broadcast` or asserts a `/api/events/` URL, except the single
  negative test of FR-7 that dispatches `crm.broadcast` to prove it is ignored.
- Given every module that holds a module-level string, regex, array or object literal (path,
  document, cursor bound and pattern, classification, token pattern, the envelope parser's map
  and pattern), when it is tested, then a test loads it in isolation so its static mutants are
  scored and killed (R9). The client's delays and window size are numbers; the installed Stryker
  has no numeric-literal mutator, so they produce no static mutant and need no isolated load
  (revision 3; architecture §7.3).

### 7.6 Documentation

#### FR-20 — The feature README describes the subscription

`src/modules/user/features/notifications/README.md`, in the intro (lines 5-6), "Hooks" (the
`useBroadcastEvents(report)` bullet), "Broadcast events" and "Chunks", describes the GraphQL
subscription `events` on `/api/graphql` over SSE: the constant document, `next` and `complete`,
dedupe by the envelope id, the two cursor carriers (the browser's `Last-Event-ID`, the page's
`lastEventId` variable), cursor validation, close on `complete` or an error result with no resend,
the retry split (one browser reconnect after a cut; the page backoff for every other retry), the
unjittered delay of that one reconnect, and no credentials.

- Given the README, when it is read, then it names `/api/graphql` and the `events` subscription and
  contains no `/api/events` text (KPI-1's grep covers it).
- Given the README, when it is read, then it states the service's dedupe sizing rule (reach back
  over the producers' retry horizon and the distance between the resume cursor and the last
  processed event, SP:188), and it describes the page's dedupe as a bounded window, not a
  guarantee. The page remembers the last 500 envelope ids. They cover the resume distance here:
  one low-volume type, and the page resumes with the last id it received. No producer retry
  horizon is bounded, so an envelope replayed after 500 newer distinct ids is recorded again
  (BR-13, accepted). The README points to #408 task 3 (C6) for raising the limit and for personal
  types.
- Given `make lint-md` and `make lint-docs`, when they run, then both pass.

> Assumption: "The port this feature listens to" is not edited; it describes the outcome port and
> never mentions the stream.

#### FR-21 — The runtime README describes the route and the preconditions

`src/config/runtime/README.md` (the settings table and the `notificationEventsUrl` paragraph) says
the stream is the `events` GraphQL subscription on `/api/graphql` of the named origin, and that the
path prefix is still dropped. It states the operator preconditions:

- the named service must serve that subscription (notification-service ADR 0021);
- when the setting names an origin other than the CRM's, the service must list the CRM's origin in
  `CORS_ALLOWED_ORIGINS` (SP:254-256, SP:541); unset, it sends no CORS header and the browser
  cannot read the stream;
- otherwise the bell stays quiet. A failed request is retried with the page's jittered backoff
  (FR-13, BR-11): a service without the `/api/graphql` route answers other than 200, and a missing
  CORS header leaves the stream unreadable. The browser does not reveal which of the two failed.
  A service that serves the route but whose schema lacks `events` answers with a GraphQL error
  result (a document error). That is a refusal, not a failure: the page closes the stream, never
  retries it, and reports it once as `app-shell:notifications-subscription` with the
  classification `document_error` (FR-9, FR-10);
- each open tab holds one stream, so the notification origin should be served over HTTP/2 (at most
  six HTTP/1.1 connections per origin are shared by all tabs, SP:668; see notification-service
  `docs/operations.md`, "The edge proxy").

Acceptance:

- Given the paragraph, when it is read, then "one server-sent-events stream" names the GraphQL
  subscription, the two preconditions, the two consequences (the page's backoff for a failed
  request, a closed and reported stream for a refusal) and the HTTP/2 advice above are present,
  and the settings table still reads "none (no stream)" for the default.

#### FR-22 — `SECURITY.md` describes the subscription and the unchanged exception

`SECURITY.md` ("How `connect-src` is derived") keeps the direct connection as a recorded exception
until task 2 and says it is the GraphQL subscription on `/api/graphql`; the CSP stays origin-only
and no token or user id is sent. It states that neither the first GET nor a browser reconnect
carrying `Last-Event-ID` is preflighted, because an `EventSource` request does not set the Fetch
unsafe-request flag, and that the service's preflight answer allows that header for a listed
origin all the same (SP:260). It states that the service sends no
`Access-Control-Allow-Credentials`, which is why `withCredentials` stays `false` (FR-4): with it
`true`, the cross-origin read would fail. On a same-origin deployment the browser's own cookies
travel as for any same-origin request.

- Given the section, when it is read, then it names the GraphQL subscription, keeps "authorizes no
  subscriber" (true per the service's `SECURITY.md` at `d436ffba`, line 31), carries the preflight
  and credentials sentences above, and changes no stated policy.

> Assumption: brief risk BR-14 (research R15) is mitigated by the service, not by the CRM: the
> service's preflight answer allows `last-event-id` for a listed origin
> (`crates/service/src/http/origin.rs:35-37`). By the Fetch standard the reconnect is not
> preflighted, and the service says the same of the GET form (SP:541); revision 2's "may be
> preflighted" stated a behaviour the standard rules out. No engine run verified it, so FR-22
> names the service's preflight answer as the fallback, and task 5 (a real container) is where it
> can be observed.

#### FR-23 — The architecture skill names the service correctly

`.claude/skills/architecture/SKILL.md` ("Backend Microservices") describes notification-service as
**Rust**, delivering real-time events, which the CRM reads through the GraphQL subscription
`events` over SSE; the exception paragraph names that subscription.

- Given the skill, when it is read, then it no longer says "Golang" or "SSE notifications, emails,
  alerting" for notification-service, and claims no duty the service README does not state
  (research §6.3).

#### FR-24 — The remaining docs are re-checked, not rewritten

On the PR head, these greps run:

```bash
git grep -nE "/api/events|events/stream|events/ws" -- CLAUDE.md AGENTS.md .env.example \
  docs/feature-flags.md scripts/render-security-headers.js .claude/skills \
  .github/copilot-instructions.md
git grep -n "notification-service.*Golang" -- .claude/skills
```

- Given the PR head, when both greps run, then each prints nothing; any line found is fixed in the
  same change (§6.4, decision 6).
- Given `scripts/render-security-headers.js:6-9` ("names a stream through
  `APP_CONFIG_NOTIFICATION_EVENTS_URL`"), when it is re-read, then it stays as is: it names an
  origin, not a route.

> Assumption: the second grep is scoped to notification-service. A plain `Golang` grep over
> `.claude/skills` would also match `webhook-service` and `analytics-service`
> (`SKILL.md:289,291`), whose languages this change neither checked nor owns.

## 8. Traceability

### 8.1 #408 acceptance criteria in scope

| #408 criterion                                                            | FRs                |
| ------------------------------------------------------------------------- | ------------------ |
| AC2: no request to `/api/events/stream`, `/api/events/ws` or a REST inbox | FR-1, FR-17, FR-18 |
| AC2: "an e2e check of the page's requests proves it"                      | FR-18 (see §9)     |
| AC3: an error result followed by `complete` closes with no reconnect      | FR-9, FR-11, FR-10 |
| AC3: a 503 resumes after the last event id with no duplicate envelope     | FR-13, FR-3, FR-14 |
| AC3: a cut without `complete` resumes after the last id with no duplicate | FR-12, FR-8 (note) |

**Evidence note for the AC3 cut row.** Resuming after the last id is the browser's `EventSource`
contract (the browser sends `Last-Event-ID` on its own reconnect), pinned on the service side by
`graphql_sse.rs:157-180`. Unit fakes cannot observe the header, and §9 keeps it out of the e2e
spec. The CRM-side evidence is that the page does not interfere with the browser's first
reconnect (FR-12), that a take-over passes the same position as `lastEventId` (FR-12, FR-3), and
that dedupe holds on a replay (FR-8). The AC2 e2e row is conditional on FR-18 staying in the
change (§9).

> Assumption: that evidence is accepted for this change. The PR body lists the browser-side resume
> as evidence that tasks 4 and 5 (a real container) will close.

### 8.2 #408 task 1 bullets

| Task 1 bullet                                                               | FRs                |
| --------------------------------------------------------------------------- | ------------------ |
| open `/api/graphql` with the fixed `query` and `variables`                  | FR-1, FR-2         |
| read `next`; envelope at `data.events.data`; dedupe by its `id`             | FR-5 to FR-8       |
| resume: browser `Last-Event-ID`; page reopen passes `lastEventId`           | FR-12, FR-3, FR-13 |
| error result + `complete` closes, never resent; 503 or cut retried          | FR-9, FR-11-FR-13  |
| rewrite the `FakeEventSource` tests (client, hook, shell slot, integration) | FR-19              |
| (framing) update every doc that describes the REST route                    | FR-20 to FR-24     |

The "cut retried" part is read as §6.4, decision 7 records: one browser reconnect after a cut, the
page backoff for every other retry.

### 8.3 Brief goals

| Brief goal                | FRs / NFRs                        |
| ------------------------- | --------------------------------- |
| G-1 GraphQL only          | FR-1, FR-17, FR-18                |
| G-2 Protocol rules        | FR-2 to FR-16                     |
| G-3 Unchanged experience  | FR-5, FR-15, NFR-8, NFR-9, NFR-10 |
| G-4 Operator continuity   | FR-21, NFR-12, NFR-17             |
| G-5 Tests pin behaviour   | FR-19, NFR-1, NFR-2               |
| G-6 Accurate docs         | FR-20 to FR-24                    |
| G-7 Every gate, no escape | NFR-1 to NFR-18                   |

### 8.4 Out-of-scope criteria

AC1, AC4, AC5 and AC6 map to no FR in this PRD (§6.2). The PR body says "Refs #408" and lists them
as remaining.

### 8.5 Brief risks

| Brief risk                                     | Mitigated by                             |
| ---------------------------------------------- | ---------------------------------------- |
| BR-1 no `close()` on `complete`                | FR-11                                    |
| BR-2 malformed query string reads as a 503     | NFR-14, FR-1                             |
| BR-3 dedupe by stream position                 | FR-8                                     |
| BR-4 first open sends `lastEventId` `''`/`0`   | FR-2                                     |
| BR-5 cursor taken from an error result         | §6.4 decision 4 (by construction)        |
| BR-6 browser reconnect has no jitter           | FR-12 (bounded to one reconnect)         |
| BR-7 split classes break DI policy or metrics  | NFR-5, NFR-3                             |
| BR-8 module constants survive `ignoreStatic`   | FR-19, NFR-2                             |
| BR-9 doc edit under `src/config/**` trips ADR  | NFR-18                                   |
| BR-10 mocked e2e flakes                        | §9 (finite body ends on purpose; exit)   |
| BR-11 deployed service lacks the subscription  | FR-21                                    |
| BR-12 gateway path prefix dropped              | FR-1 bullet 4 (task 2 decides)           |
| BR-13 500-id window shorter than retry horizon | §6.2 (C6, task 3), FR-20 sizing sentence |
| BR-14 cross-origin reconnect preflights        | FR-22 (amended) and its assumption       |

### 8.6 Verified by

Paths are under `tests/`; `n/` is `modules/user/features/notifications/`. New collaborator tests
under `unit/n/utils/` take the names the architecture stage fixes (C2).

- **FR-1 to FR-4:** `unit/n/utils/broadcast-event-client.test.ts`, new `unit/n/utils/*`
  address tests.
- **FR-5:** `unit/n/utils/broadcast-event-parser.test.ts`,
  `unit/n/components/notifications-shell-slot.test.tsx`.
- **FR-6, FR-7:** `unit/n/utils/broadcast-event-parser.test.ts`, new `unit/n/utils/*` result
  tests.
- **FR-8, FR-9:** `unit/n/utils/broadcast-event-client.test.ts`.
- **FR-10:** `unit/n/utils/broadcast-event-client.test.ts`,
  `unit/n/hooks/use-broadcast-events.test.tsx`.
- **FR-11 to FR-14:** `unit/n/utils/broadcast-event-client.test.ts`,
  `integration/n/broadcast-events.integration.test.tsx`.
- **FR-15, FR-16:** `unit/n/hooks/use-broadcast-events.test.tsx`,
  `unit/n/components/notifications-shell-slot.test.tsx`.
- **FR-17:** the three greps of FR-17; every stream test above; the new e2e spec.
- **FR-18:** new spec under `e2e/n/` (§9).
- **FR-19:** `unit/utils/fake-event-source.ts`, `builders/broadcast-event.ts`, all tests above.
- **FR-20:** `make lint-md`, `make lint-docs`, KPI-1 grep.
- **FR-21, FR-22:** `make lint-md`, `make lint-docs`, review against the listed sentences.
- **FR-23:** `make lint-md`; the second grep of FR-24.
- **FR-24:** the two greps of FR-24.

## 9. Decision: the mocked Playwright spec (FR-18)

**Decision: in scope, narrow.** One spec, one test per assertion group, three desktop engines,
one canned response per test that ends the stream on purpose.

**Evidence that it is feasible without new infrastructure:**

- `overrideRuntimeConfig(page, config)` (`tests/utils/override-runtime-config.ts:20-47`) rewrites
  the inline `#app-runtime-config` block of one document, so one spec can set
  `notificationEventsUrl` to the app's own origin while every other spec keeps the setting empty
  (`docker-compose.test.yml:21`). `runtime-config.spec.ts` is the precedent.
- The app's own origin is in `connect-src` as `'self'`, so the CSP needs no change and the spec
  exercises the real enforced policy; same-origin means no CORS precondition applies.
- `page.route('**/api/graphql?**', …)` can `fulfill` a `200` `text/event-stream` body. The stub
  needs no `405` branch for a missing `Accept` (the service's GET rule, SP:353): the target engines'
  `EventSource` sends `Accept: text/event-stream`, and test 1 asserts that header (revision 4).
  The app's user-service GraphQL is a different origin and path (`/graphql`, port 4000), and the
  existing current-user stub falls back on non-POST requests
  (`tests/e2e/utils/current-user-backend.ts:10`), so no stub swallows the subscription.
- `bell-history.spec.ts:64` already locates the badge (`getByRole('banner').getByText(/^\d+$/)`)
  and asserts it reads `1` on a fresh page (`:123`, with `unreadDescription(1)` at `:124`): the
  in-memory repository seeds one unread row (`in-memory-notification-repository.ts:9-16`), so one
  broadcast makes it `2`, which is observable.
- `watchNotificationFootprint` (`tests/e2e/utils/notification-footprint.ts`) records data requests
  (`DATA_REQUEST_TYPES`) and storage writes. Its URL pattern does not match `/api/graphql`, so the
  spec keeps its own `page.on('request')` log, keyed on method and path, rather than widening the
  shared pattern, which two other specs assert as `[]`. It reuses `notificationStorageWrites()`.

**Why it ends every stream on purpose.** `route.fulfill` delivers a finite body, so a body that
just stops reads as a cut, and the browser reconnects after its own delay (about 3 s in Chromium,
unverified in Firefox and WebKit). A spec that counted those reconnects would depend on engine
timing, and `playwright/no-wait-for-timeout` and the zero-flake policy forbid waiting it out. The
canned body is therefore a keep-alive comment (`:\n\n`), one subscription result (`id: 1`, code
`new_version`), then an error result and `complete`. By FR-9 the page closes the source at the
error result, before the body ends, so each engine sends exactly one request, the badge settles at
2, and no "connection interrupted" console line can reach the console gate
(`tests/e2e/utils/fixtures.ts:49-79`).

> Assumption: a subscription result followed by an error result in one body is a test stub, not a
> protocol claim; the service never mixes them on one stream (SP:432-445). Each block's handling is
> pinned separately by unit tests. The stub only buys a deterministic request count.

**What it deliberately does not prove** (owned by unit and integration tests):

- that an error result plus `complete` is never resent: a timed negative;
- the browser reconnect with `Last-Event-ID`, and the header's visibility on `route.request()` in
  Firefox and WebKit, which no planning run could check (§8.1 evidence note);
- the 503 backoff path (possible with `page.clock`, but it adds a second canned answer and engine
  timing for evidence the unit tests already give exactly).

**Exit condition.** The authority to drop the spec stays with the architecture stage (brief D8). If
the implementation later finds the spec flaky in any desktop engine, or that an engine writes a
console error the gate cannot attribute, it does not delete the spec on its own: it records the
evidence and returns the question to the architecture stage through a `correct-course` revision.
If FR-18 is removed, **AC2's e2e clause is not met**: §8.1 marks that row conditional, and the PR
body lists "AC2 (e2e part)" as remaining alongside AC4, with the browser evidence moving to task 5.
FR-17's greps and unit coverage still prove the rest of AC2. A conditional skip or an
`allowedConsoleErrors` entry broad enough to hide app errors is not an acceptable fix.

> Assumption: the spec lives outside `tests/e2e/mobile/`, so the mobile projects do not run it
> (their scope is touch). It adds no route-coverage row: it exercises an existing route, and
> `tests/e2e/route-coverage.tsv` maps routes, not specs per feature. The `e2e testing` check gates
> it with no workflow change.

## 10. Non-functional requirements

Every gate below is a **raise-only floor or a zero ceiling**: the change satisfies it at its
current value, never by lowering a floor, raising a ceiling, narrowing a scope, adding an allowlist
entry or a suppression. The values are those in force at `59a3a299`.

### 10.1 Quality gates

#### NFR-1 — Coverage 100 % on every dimension

Statements, branches, functions and lines stay at 100 % in the unit and the integration roots
(`jest.config.ts` `coverageThreshold`); `collectCoverageFrom` loses no entry.

#### NFR-2 — Mutation score 100 %

Stryker `break` stays 100 over the whole mutate scope. Every mutant in a new or changed file is
killed by an assertion or, if provably equivalent, removed by adopting the simpler program first
and only then annotated with its proof (CLAUDE.md "Honest mutant classification"). Module
constants are killed by isolated loads (FR-19). No guard is written for a state no browser can
reach (§6.4 decision 4, FR-11).

#### NFR-3 — Code metrics within the hard-fail policy

`make lint-metrics` reports nothing: function LLOC ≤ 10, PLOC ≤ 40, cyclomatic ≤ 10, cognitive
≤ 15, ABC ≤ 17, exits ≤ 3, arguments ≤ 3; per file at most 10 functions and 6 closures, LLOC
≤ 120; per class at most 8 public methods and 2 public attributes; Maintainability Index ≥ 20
(`config/metrics-policy.json`). The client already holds 5 closures, so new reading logic goes to a
collaborator (R8).

#### NFR-4 — Zero duplication

`make lint-dup` finds no clone at `minTokens` 70; no transport code is copied from the settings
GraphQL client or elsewhere.

#### NFR-5 — Zero ESLint, TypeScript and dependency-cruiser findings

`make lint-eslint`, `make lint-tsc` (all strictness flags, `exactOptionalPropertyTypes` included)
and `make lint-deps` report zero, with no `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, cast
or `!`. In particular:

- no `static` member and no free function in non-React `.ts` (issues #100, #180);
- each new class takes an approved suffix from `config/class-naming-policy.js`;
- every type and interface lives in a type-only file under `types/` (issue #88);
- collaborators reach the client through its options, built in the hook, and no `utils/` file
  value-imports a sibling class or a third-party library outside the DI allowlist (issue #130);
- `notifications-feature-self-contained` holds: nothing imported from the rest of
  `src/modules/user/**`.

#### NFR-6 — No added explanatory code comments

The owner forbids them; rationale lives in the README, this bundle and the PR body. Measured on
the PR head: the diff adds no `//` or `/*` line under `src/` other than a Stryker directive that
carries its equivalence proof.

#### NFR-7 — i18n parity unchanged

No key is added, renamed or removed; `make lint-i18n` passes. If
`utils/broadcast-event-parser.ts` is renamed or moved, `config/i18n-catalog-policy.json` and
`CLAUDE.md` are updated in the same change (R10).

### 10.2 User-facing invariants

#### NFR-8 — Visual diffs zero

No visual baseline is added, removed or re-recorded; `make test-visual` passes unchanged. The
setting is empty in the visual stack, so no stream opens there.

#### NFR-9 — Lighthouse scores and resource budgets unchanged

No value in either `lighthouserc` file or `config/performance-budget.json` changes; the audited
pages open no stream (setting empty), and the client stays in the lazily loaded
`notifications-shell` chunk.

#### NFR-10 — Accessibility unchanged and clean

No DOM, role, name, focus or live-region change, and no file under `notifications/components/`
changes (§2, KPI-12). `make test-a11y` (jest-axe and the Playwright route scans) passes with no new
`A11Y_EXCEPTIONS` entry, and the mandatory accessibility lane of `/fe-sdlc-review` and
`/fe-sdlc-qa` reports clean.

### 10.3 Security and privacy

#### NFR-11 — No credentials, no identity, no event text

The stream sends no token, no `Authorization` header, no user or project id and no cross-origin
credentials (`withCredentials` false, FR-4); no envelope text reaches the DOM except the validated
`data.values` strings PR #402 interpolates into a catalog key (FR-5, §13); nothing from
the stream is persisted, measured by `notificationStorageWrites()` returning `[]` in FR-18. The
cursor and dedupe memory live in memory only.

#### NFR-12 — CSP and the paint path unchanged

`config/security-headers.json`, the generated `serve.json` and `scripts/security-headers.js` are
not changed; `connect-src` stays origin-only, so `/api/graphql` on the named origin is admitted by
the existing entry. `make lint-security-headers` and the `security headers` job pass. Nothing new
loads on the auth paint path or the eager entrypoint.

#### NFR-13 — No new runtime dependency

The `dependencies` map of `package.json` and the production closure of `bun.lock` are unchanged
under the working transport (option A). If the architecture stage chooses a dependency, it records
the evidence in ADR 004 and passes `make lint-licenses`, `make scan-dependencies` and the bundle
budgets at their current values.

#### NFR-14 — The request is built from constants and server-given positions only

The document is a constant; `variables` is serialized from the parser's type and a validated cursor
(§6.4, decision 5); the URL is built with URL APIs, never by string concatenation into the
document. No request the page builds can draw a pre-stream `400`, `414` or `422` problem (R2), a
`VALIDATION_FAILED` error result or a document error from a service that serves ADR 0021. Unit
tests pin this by asserting the exact URL (FR-1 to FR-3) and the cursor bounds (FR-3).

### 10.4 Reliability and performance

#### NFR-15 — Bounded load on the service and the page

At most one live `EventSource` per mounted slot; after `complete` or an error result, zero further
requests from that client; on answers that drive the source to `CLOSED`, the page reopens no
faster than the backoff allows (first delay at least 500 ms, ceiling 30 s). After a cut the browser
makes at most one reconnect of its own; a network-level failure of that reconnect, or of a first
request, is retried by the same page backoff (FR-12). Dedupe memory holds at most 500 ids.

#### NFR-16 — Browser support unchanged

`config/browser-support.json` and the README "Supported browsers" section are unchanged;
`compat/compat` reports nothing; no
`AbortSignal.any` or `AbortSignal.timeout` (off the Baseline 2023 floor).

#### NFR-17 — Operator continuity

`app-config-schema.ts`, `app-config-source.ts`, `types/app-config.ts`,
`scripts/render-app-config.js`, `.env.example` keys and `docker-compose.test.yml` are unchanged
(task 4 owns the compose file). An existing deployment keeps working once its service serves
ADR 0021's subscription and, on another origin, lists the CRM's origin in `CORS_ALLOWED_ORIGINS`.

### 10.5 Process and documentation

#### NFR-18 — Docs gates and the ADR drift gate

Every changed Markdown file passes markdownlint (lines ≤ 100 characters, fenced blocks with a
language) and Prettier; `make lint-docs` (links, anchors, documented commands) passes. The
`src/config/runtime/README.md` edit trips the ADR drift gate (`config/docs-policy.json:62`), which
is satisfied by the route the architecture stage chooses: ADR 004 (Deciders: @kravalg), a
whole-line `[no-adr]` in the PR body, or the `adr:not-required` label (C9). Every test respects the
console gate and test liveness (no skip, no focus, no conditional `expect`), and test data comes
from Faker builders.

## 11. Assumptions added by this stage

All are marked inline; collected here for review:

1. Domain and innovation steps are empty (§2).
2. No UX specification; the change has no visual or interaction surface (§6.3).
3. One constant document `{ id type data }` for every open (§6.4).
4. A non-empty `errors` array with no `data.events` makes an error result; a partial result and
   `errors: []` do not; a non-array `errors` is malformed (§6.4, revision 3).
5. Close on an error result as well as on `complete` (§6.4, brief D7).
6. The cursor is read from every non-error `next` block before validation; the error-result
   branch closes and returns before reading it, so KPI-5's "cursor unchanged" holds by
   construction (§6.4, §3.3).
7. An empty, non-decimal or out-of-range `id:` line clears the cursor (§6.4).
8. CLAUDE.md, AGENTS.md, `.env.example`, `docs/feature-flags.md` stay as they are, re-checked by
   FR-24 (§6.4).
9. FR-10 reporting binds as brief D9 does; the architecture stage may choose silence with a
   recorded reason (§7.2).
10. The browser's unjittered reconnect delay is accepted for one reconnect per opened stream; an
    outage is retried by the page's jittered backoff (FR-12, revision 3).
11. The mocked e2e spec is in scope, narrow, with a stub body that ends the stream on purpose; the
    drop authority stays with the architecture stage, and dropping it leaves AC2's e2e clause
    unmet (§9).
12. A stream cut without `complete` gets one browser reconnect; the page backoff takes every
    other retry. This narrows the issue's "retried with the current backoff" by that one
    reconnect (§6.4 decision 7, revision 3; research G10, C7).
13. Browser-side resume after the last id rests on the `EventSource` contract and the service's
    test; CRM-side evidence is dedupe on replay (§8.1).
14. BR-14 (preflight on a cross-origin reconnect): the standard asks for none; the service's CORS
    layer covers an engine that preflights anyway; documented, not tested (FR-22).
15. `resourceType()` is asserted in the e2e spec only if verified in all three engines (FR-18).
16. The FR-24 `Golang` grep is scoped to notification-service (FR-24).
17. The e2e badge reads `2`: the in-memory seed holds one unread row (FR-18, §9, J1; revision 4).
18. This change is implemented after PR #402 merges, on the rebased head; the envelope-text
    criteria allow #402's validated `data.values` (§13; revision 4).
19. The e2e stub has no `405` branch, and a `complete` block gets no Faker builder (FR-18, FR-19;
    revision 4).

## 12. Open questions for the architecture stage

- **C1 Transport.** Option A (native `EventSource`, GET form) is the working position. FR-12,
  FR-13, FR-18 and FR-19 depend on its browser reconnect, ready-state and dispatch semantics, and
  §9 relies on its request, so choosing another transport requires revising those requirements.
- **C2 Class split and names.** Which collaborators (an address builder, a result parser, a cursor
  validator) carry FR-1 to FR-10 within NFR-3 and NFR-5, and whether `BroadcastEventParser` keeps
  its file name.
- **C5 Reporting path for FR-10.** The PRD names `'app-shell:notifications-subscription'` in
  `ShellChunkSource`; the architecture stage confirms or renames it, and fixes the shape of the
  bounded error (classification, `propertyPath`, violation `code`) inside the DI policy.
- **C9 ADR.** ADR 004 "CRM and notification-service over GraphQL only", or `[no-adr]`.
- **Fake fidelity.** How `FakeEventSource` models the per-instance last-event-ID buffer, the
  no-dispatch-after-`close()` rule and `complete` with data `''` (FR-19).
- **CONNECTING bound (optional).** Whether the page should also bound browser-paced retries, for
  example "after N consecutive `CONNECTING` errors with no open in between, close the source and
  take over with the jittered backoff and the `lastEventId` variable". If chosen, it becomes a new
  FR with fake-driven tests; the PRD's default is FR-12's assumption. **Resolved in revision 3:**
  the architecture adopted it with N = 1 (AD-3), and FR-12 carries the criteria instead of a new
  FR, so no requirement id changed.

## 13. Dependencies

- notification-service serves `events` on `/api/graphql` per ADR 0021 (on `main` at `d436ffba`,
  tree-identical to `e0dd2f36`; delivered under notification-service#8). No CRM change depends on
  an unreleased service change.
- No dependency on api-gateway-service: task 2 is out of scope.
- **Sequencing with open PR #402** (`feat/settings-social-linking`, "link and unlink social
  accounts in settings", head `6d5fc5ab`, open and mergeable on 2026-12-01; it waited on #409,
  merged as `59a3a299`). It rewrites four files this change also edits:
  `notifications/utils/broadcast-event-parser.ts` (a new `valuesOf`; `eventOf` returns
  `messageValues` built from the envelope's `data.values`, interpolated into the history text),
  `notifications/types/notification-record.ts`, the feature README's "Broadcast events" contract
  bullet, and the parser unit and `broadcast-events.integration.test.tsx` tests. It does not
  change the in-memory seed, so the e2e badge count (FR-18) holds either way.

> Assumption: **this change is implemented after #402 merges, on a head rebased onto it.** #402 is
> older, already green-path and touches more of the feature; rebasing a planned change is cheaper
> than rebasing a finished one. The implementation wraps #402's `eventOf` and `valuesOf` unchanged
> behind the parser's envelope entry, re-measures the parser against NFR-3, and re-checks every
> line anchor of the four shared files on the rebased head. FR-5 bullet 4, FR-6 bullet 6 and
> NFR-11 are worded so they hold in both orders: without #402 there are no `data.values` strings,
> and the exception is empty. If the owner holds #402 instead, this change lands first and #402
> rebases its `valuesOf` onto the new envelope entry, with no PRD change.

## 14. Next step

`create-architecture` (owner: architect, run on Fable at high effort per the owner's instruction),
which settles C1, C2, C5, C9, the fake's design and the optional `CONNECTING` bound, then
`create-epics-stories` and `implementation-readiness`.

## 15. Revision log

Revision 2 (2026-12-01, `edit-prd`) applied the PRD validation findings. No FR or NFR was
renumbered; no requirement id was added or removed.

- blocker: unreachable cursor-after-error criteria: FR-3 bullet deleted; FR-9 title; §6.4
  decision 4; KPI-5 note.
- close-then-`complete` vacuous (FR-10, FR-11, FR-19): fake drops after `close()`; FR-10 and
  FR-11 restated.
- §8.2 cut row omits FR-12: FR-12 added; §6.4 decision 7; §11 item 12.
- AC3 cut row over-claims: row narrowed; evidence note and assumption.
- §9 exit condition downgrades AC2: AC2 e2e clause unmet if dropped; authority per D8.
- FR-17 grep blind to inbox and WebSocket: allowlist grep and `WebSocket` grep.
- FR-10 source value unnamed: literal named; §2 lists `shell-slot.ts`.
- FR-13 bounds cannot kill mutants: exact delays: 500, 1 000, 2 000, 999, 15 000.
- FR-22 unconditional "no preflight": preflight and credentials sentences; BR-14 assumption.
- brief risks untraced: §8.5.
- G-4, KPI-7, KPI-12 mappings: corrected; NFR-10 adds the components check.
- §3.4 "every FR has a named test": §8.6 "Verified by"; §3.4 reworded.
- FR-24 subjective, misses the script: exact greps, PR-head trigger, script added.
- FR-20 section names: intro, Hooks, Broadcast events, Chunks.
- Given/When/Then wording; FR-8, FR-9 ambiguity: rewritten; FR-8 and FR-9 bullets made exact.
- unobservable criteria (FR-4, FR-15, FR-10, NFRs): restated or dropped; NFR-6, NFR-11 measured.
- "data request" undefined: defined in FR-17 via `DATA_REQUEST_TYPES`.
- J3 delays; FR-10 against D9: J3 ranges; FR-10 aligned with D9.
- service head stale: `d436ffba`, tree-identical to `e0dd2f36`.
- network fault does not reach `CLOSED`: removed from FR-13; FR-12 assumption; §3.1, NFR-15.
- CORS precondition missing: FR-21 and FR-22 sentences; J7; NFR-17.
- replay at an impossible position: FR-12, FR-14 restated; FR-19 builder rule.
- FR-18 Accept and `resourceType()`: Accept and 405 criteria; type secondary.
- form decoding; cursor needing escape: `URLSearchParams`; cursor validation; NFR-14.
- FR-10 diagnostic fields: bounded classification criteria.
- FR-7 against FR-19 on `crm.broadcast`: named negative test; FR-19 exemption.
- FR-6 positive `occurredAt` forms: two positive edges.
- dedupe sizing rule: FR-20 bullet.
- HTTP/2 per-origin connection limit: FR-21 sentence.

Declined in part: the finding's single `Golang` grep over `.claude/skills` was narrowed to
notification-service (FR-24 assumption), and the optional `CONNECTING` bound was handed to the
architecture stage as an open question instead of a new FR (§12).

Revision 3 (2026-12-01, architecture revision pass) corrected what the architecture validation
exposed. No FR or NFR was renumbered; no requirement id was added or removed.

- an unreachable node retried at a fixed cadence: FR-12 retitled and given the take-over
  criteria; §6.4 decision 7; the "page reopen" definition; FR-13 intro; §3.1; J3; §8.1 note;
  NFR-15; FR-20; §8.2; §8.5 BR-6; §11 items 10 and 12; §12 (the optional bound, resolved).
- a partial result treated as refused: §6.4 decision 2; the "error result" definition; FR-9
  (second bullet replaced, one added); §11 item 4.
- `SECURITY.md` "may be preflighted": FR-22 and its assumption; §11 item 14.
- FR-19 isolation asked of numeric constants: criterion narrowed to string, regex, array and
  object literals; the fake's "blocks only while open" rule added.

Revision 3 left open the architecture's §15 item 6 (the e2e badge count); revision 4 applies it.

Revision 4 (2026-12-01, implementation-readiness round 1) applied the findings that implicate this
PRD. No FR or NFR was renumbered; no requirement id was added or removed.

- IR-1, the e2e badge reads `1`: FR-18 bullet 5 reads `2` and `unreadDescription(2)`; §9 "settles
  at 2" and its badge evidence bullet (the fresh page reads `1`, `bell-history.spec.ts:123`, not
  absent); J1 "from 1 to 2"; §11 item 17. This applies architecture §15 item 6 and its §16 gap,
  and epics assumption 5.
- IR-2, open PR #402 rewrites the parser and three other shared files: §13 records the sequencing
  decision; FR-5 bullet 4, FR-6 bullet 6 and NFR-11 allow #402's validated `data.values`; §11
  item 18.
- IR-3, "ADR-003" named as the browser matrix (it is the Bun toolchain ADR): §5 and NFR-16 cite
  `config/browser-support.json` and the README "Supported browsers" section.
- IR-7, the stub's `405` branch could never run: dropped from FR-18 bullet 4 and §9; §11 item 19.
- IR-8, FR-19 asked for a `complete` builder the architecture does not provide: FR-19 bullet 4
  narrowed; §11 item 19.
