---
status: complete
workflowType: product-brief
stepsCompleted: [1, 2, 3, 4, 5, 6]
project_name: crm
date: 2026-12-01
revision: 2
revised: 2026-12-01
iteration: 2
feature: graphql-notification-subscription
issue: 408
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/408
author: 'analyst, autonomous run'
inputDocuments:
  - specs/408-graphql-notification-subscription/planning-artifacts/research-408-graphql-notification-subscription-2026-12-01.md
  - https://github.com/VilnaCRM-Org/crm/issues/408
  - https://github.com/VilnaCRM-Org/notification-service/issues/26
  - specs/notification-visibility-variants/planning-artifacts/brief-notification-visibility-variants-2026-11-11.md
  - src/modules/user/features/notifications/README.md
  - src/config/runtime/README.md
  - SECURITY.md
  - .claude/skills/architecture/SKILL.md
  - .env.example
  - docker-compose.test.yml
---

# Product Brief: the broadcast bell over the notification-service GraphQL subscription

Predecessor: the [research][research] of this bundle, cited as "research §N". Its findings, gap
table (G1-G14), risks (R1-R15) and open choices (C1-C10) bind this brief. The format follows the
committed [notification-visibility-variants brief][nvv-brief], which planned the bell this change
rewires. Decisions this stage took on its own are marked `> Assumption:`; later stages may overturn
them with a recorded reason.

Revision 2 was written after the PRD and the architecture. It narrows KPI-8 to the first reconnect
after a cut and points to architecture AD-3 and §3.4 and to PRD FR-12, which own the take-over
rule. The rest of the brief is unchanged from revision 1.

[research]: ./research-408-graphql-notification-subscription-2026-12-01.md
[nvv-brief]: ../../notification-visibility-variants/planning-artifacts/brief-notification-visibility-variants-2026-11-11.md

> **Owner decision, 2026-12-01** (issue #408, rewritten the same day). The CRM talks to
> notification-service through **GraphQL only**:
>
> - live events come from the subscription `events` on `/api/graphql`, GraphQL over Server-Sent
>   Events (notification-service ADR 0021, `docs/streaming-protocol.md`, section "GraphQL
>   subscriptions over Server-Sent Events");
> - the future inbox and catch-up (notification-service #17 and #18) also use GraphQL queries and
>   mutations;
> - the CRM never calls `/api/events/stream`, `/api/events/ws` or a REST inbox route.

**Evidence base.** CRM worktree `/home/dima/Desktop/crm-worktrees/408-graphql-subscription`,
branch `feat/408-graphql-notification-subscription` at `59a3a299` (origin/main).
notification-service at `e0dd2f36` (2026-11-30), still the commit `origin/main` names on
2026-12-01, read with `git show` only. Issue text from `gh issue view 408 -R VilnaCRM-Org/crm`
on 2026-12-01.

## 1. Executive Summary

The CRM header bell already shows two broadcast notices, "maintenance planned" and "new version",
pushed by notification-service while the runtime setting `APP_CONFIG_NOTIFICATION_EVENTS_URL` names
the service. Today the browser receives them over the service's **REST** stream,
`/api/events/stream?types=crm.broadcast`. On 2026-12-01 the owner ruled that the CRM must use only
the service's **GraphQL** surface. The REST stream is the one place the CRM breaks that rule.

This brief plans #408 **task 1**: move the broadcast client onto the GraphQL subscription `events`
on `/api/graphql`, keep every user-visible behaviour of the bell as it is, and make the client obey
the subscription protocol's rules on errors, completion, resume and duplicates. The change is
almost entirely invisible: same bell, same two notices, same text, same setting. What changes is
the wire format, the rules for when the stream stops or retries, the tests that pin them and the
docs that describe them.

The change also satisfies two of the six #408 acceptance criteria:

- **AC2:** the CRM sends no request to `/api/events/stream`, `/api/events/ws` or a REST inbox
  route;
- **AC3:** an error result followed by `complete` closes the stream with no reconnect, and a 503
  or a cut resumes after the last event id with no duplicate envelope.

The gateway, personal notifications, the inbox and the real-container e2e (tasks 2 to 5, AC1, AC4
to AC6) are out of scope, so the pull request says **"Refs #408"**, not "Closes #408".

## 2. Core Vision

### Problem Statement

The CRM's only live connection to notification-service uses a transport the owner has ruled out.
`BroadcastEventClient` opens a native `EventSource` on `/api/events/stream` (research §1.1), listens
for the SSE event name `crm.broadcast`, and reads the bare envelope from each `data:` line.

If an operator points the setting at a notification-service and the CRM is left as it is, the bell
keeps working only as long as the service keeps its REST stream. Once the CRM moves to the GraphQL
endpoint, today's client would receive **nothing** (research §0, finding 1). The GraphQL stream
writes only the event names `next` and `complete`, and it wraps the envelope at
`data.events.data`.

Two protocol rules have no counterpart in today's client:

- **Completion.** `complete` follows only a single result, typically an error, and means "finished,
  do not send again". Without an explicit `close()`, the browser reads the end of the body as a cut
  and resends the failed request forever (research §2.5, §2.7, R1).
- **Dedupe key.** The subscription result carries two ids: `data.events.id`, the stream position,
  and `data.events.data.id`, the envelope id. Only the envelope id identifies a notice. A producer
  that writes twice produces two positions and one envelope id (research §2.6, R3).

Four docs still describe the REST stream or the service itself wrongly: the feature README, the
runtime README, `SECURITY.md` and `.claude/skills/architecture/SKILL.md`. The last one calls
notification-service "Golang — SSE notifications, emails, alerting", but the service is written in
Rust (research §6.3).

### Problem Impact

- **Policy.** The REST stream is the CRM's only use of the notification-service REST surface. The
  GraphQL-only rule cannot be called met while it stays.
- **Platform programme.** notification-service#26 lists crm#408 as a release consumer. The API
  gateway work (api-gateway-service#17, #14) proxies and routes **GraphQL over SSE** on
  `/api/graphql`. A CRM still on `/api/events/stream` would need a second gateway route that the
  programme does not plan.
- **Future work.** Personal notifications, the inbox and catch-up (task 3) arrive as GraphQL
  operations and as extra subscription arguments (`userId`, `projectId`). They build on a GraphQL
  subscription client. Building them on the REST client would mean rewriting it twice.
- **Correctness.** Without `complete` handling, a misconfigured or rejected subscription would turn
  every open protected page into a client that resends a refused request in a loop. Without
  envelope-id dedupe, a producer retry would show the same notice twice.
- **Agent and reviewer guidance.** AI agents and reviewers read the architecture skill. A wrong
  language and protocol there steer later work toward the wrong service model.

### Why Existing Solutions Fall Short

- **Today's client** is correct for the REST protocol it was built for (issue #391), but it does
  not listen for `next` or `complete` and does not unwrap a GraphQL result (research §3, G1-G13).
- **Apollo Client**, which the CRM already ships for user-service, cannot carry this subscription
  as installed. Its `HttpLink` asks for a multipart answer that the service refuses for
  subscriptions, and Apollo stays deferred off the auth paint path (research §4, option C).
- **The `graphql-sse` library** speaks the protocol, but it would be a new production dependency.
  That trips the ADR drift, license, production dependency scan and bundle budget gates, and the DI
  collaborator policy forbids its import from `utils/` (research §4, option B; §5.2).
- **The `/api/events/ws` WebSocket route** is ruled out by the same owner decision.

### Proposed Solution

Keep the bell, the repository, the parser's validation and the setting. Change only the
transport layer under `src/modules/user/features/notifications/`:

1. **Request.** Open `/api/graphql` on the configured origin, with the constant subscription
   document the issue fixes (`events(types: $types, lastEventId: $lastEventId) { id type data }`)
   and `variables` = `{"types":["crm.broadcast"]}`. Send no `lastEventId` on a first open: never
   `''` and never `0` (R4).
2. **Read.** Take each `next` block's envelope from `data.events.data` and validate it exactly as
   today: type `crm.broadcast`, a known code, a well-formed instant. Drop an error result
   (`{"data":null,"errors":[…]}`) without recording anything and without moving the cursor (R5).
3. **Dedupe** by the envelope id `data.events.data.id`, never by `data.events.id`, within today's
   window of the newest 500 ids.
4. **Resume.** Leave a cut stream to the browser's own reconnect, which sends `Last-Event-ID` (the
   header beats any older `lastEventId` variable on the URL, research §0, finding 4). When the
   page itself reopens a closed stream, pass the last `id:` as the `lastEventId` variable.
5. **Stop.** Close the stream on `complete` and never send that request again. A refusal (an
   error result) is never retried. Retry a failed request, such as a 503 or a connection that
   turns `CLOSED`, with the existing jittered backoff, `min(30 s, 1 s · 2^attempt) · [0.5, 1]`.
6. **Tests.** Rewrite the `FakeEventSource`-based unit, hook, shell-slot and integration tests for
   GraphQL blocks. Add Faker builders for subscription results and error results.
7. **Docs.** Update every doc that describes the REST route or misdescribes the service.

> Assumption: the brief carries the research's lean toward **option A**, a native `EventSource`
> with the GET form and no new runtime dependency, as the working position, because it is the form
> the issue names and the service's own browser recipe (research §4). The **architecture stage
> decides the transport** (C1) with evidence, and it may choose otherwise. Every goal and measure
> below is written so that it holds for any transport.

### Key Differentiators

- **No new runtime dependency** under the working position. The production closure, licenses and
  bundle budgets stay as they are.
- **Same DI seam.** The client keeps receiving its collaborators through its options, so the DI
  collaborator policy holds without a new exemption (research §5.2).
- **Protocol-faithful.** Each rule a browser can observe is implemented and pinned by a test. The
  one rule it cannot observe, telling a 4xx from a 503, is closed by pinning the exact request URL
  (R2).
- **Forward-compatible.** The same subscription field later takes `userId` and `projectId` for
  task 3, and the same setting can later name the gateway for task 2, without another transport
  change.

## 3. Target Users

### Primary Users

**Operators who set `APP_CONFIG_NOTIFICATION_EVENTS_URL`.** Example: "Olena", who deploys the CRM
image and owns the environment values in crm-infrastructure (crm-infrastructure#61 sets the events
URL and the CSP `connect-src`).

- **Today:** she sets the setting to a notification-service origin. The container entrypoint adds
  that origin to `connect-src`, and each protected page keeps one stream open.
- **After the change:** she changes nothing. The setting still names an **origin**, and the CSP
  stays origin-only, so `/api/graphql` on the same origin needs no policy change (research §1.4).
  The precondition is that the service she points at serves the GraphQL subscription
  (notification-service ADR 0021, delivered under notification-service#8).
- **What she needs:** an unchanged setting, docs that name the route the CRM really opens, and no
  request storm when the service refuses the subscription.

> Assumption: no new setting, no renamed variable and no config migration. Task 2 is the change
> that repoints the setting at the gateway, and #408 already says the separate setting may later
> give way to `APP_CONFIG_GRAPHQL_URL`.

**Users who see the bell.** Example: "Taras", a sales manager signed in to the CRM, with several
tabs open.

- **Today:** while the setting is on, a planned maintenance or a new version shows as one unread
  notice in the bell, with its badge and history row.
- **After the change:** the same notice, the same text in `uk` and `en`, the same badge and the
  same history row. Nothing in his experience changes, which is the goal.
- **What he needs:** each notice once, even when a producer retries (within the 500-id dedupe
  window); no gap after a dropped
  connection once the stream has delivered an event (a stream that drops before its first event
  resumes live only, the known limit in journey 5); and no slowdown while the service is down.

### Secondary Users

- **The notification-service platform programme** (notification-service#26). It lists crm#408 as a
  consumer, and the API gateway work (api-gateway-service#17, #14) carries GraphQL over SSE only.
  This change moves the CRM onto the surface the programme serves. The scope and authentication
  half of the consumer item remains with task 2 and task 3.
- **CRM maintainers and reviewers.** They need tests that pin the protocol rules rather than a REST
  URL, and docs that match the code.
- **AI agents working in the repository.** They read `.claude/skills/architecture/SKILL.md`, the
  runtime README and `SECURITY.md` before placing code. These must name notification-service
  correctly (Rust, GraphQL subscription over SSE).
- **Security reviewers.** `SECURITY.md` records the direct connection as a deliberate exception to
  "frontend reaches services through the gateway". The exception stays until task 2, and its text
  must describe the GraphQL subscription.

### User Journey

1. **Operator deploys** a CRM image with this change. `APP_CONFIG_NOTIFICATION_EVENTS_URL` is
   unchanged, and the entrypoint renders the same `connect-src` origin.
2. **User signs in** and lands on a protected page. The notifications shell slot opens one GET to
   `<origin>/api/graphql?query=…&variables={"types":["crm.broadcast"]}`, and nothing goes to
   `/api/events/*`.
3. **A broadcast is published.** A `next` block arrives, the envelope is validated, and the bell
   badge goes up by one. This is the success moment, and it is indistinguishable from today.
4. **The network blips.** The browser reconnects with `Last-Event-ID`, the service replays after
   it, and a notice that comes twice is recorded once.
5. **The service restarts or is at capacity (503).** The page waits with a growing, jittered delay,
   then reopens with the `lastEventId` variable set to the last position it received, so no notice
   is lost and none is duplicated. Resume needs a cursor the page has received: a stream that drops
   before its first event reopens without `lastEventId` and receives live events only, so a
   broadcast published in that gap is not replayed (research §2.4).
6. **The subscription is refused** (an error result, then `complete`). The page closes the stream
   and stays quiet. It does not hammer the service, and the user sees nothing new.
7. **Long term,** tasks 2 and 3 move the same subscription behind the gateway and add personal
   types, without another transport rewrite.

## 4. No UI Change, and Why

This change adds, removes and restyles nothing that a user sees:

- **Same output.** The parser keeps mapping the same two codes to the same
  `notification_center.broadcast.*` keys and still records the kind `success`. There is no new i18n
  key (research §5.6).
- **No component change.** `notifications-shell-slot.tsx`, the bell, the badge and the history
  panel are untouched (research §6.1). Only `utils/`, `types/` and `hooks/` change, plus a
  type-only change to `src/routes/types/shell-slot.ts` that adds the reporting source.
- **No baseline or score change.** In the e2e, visual and Lighthouse stacks the setting is empty
  (`docker-compose.test.yml:21`), so no stream opens and no baseline or Lighthouse score can move.
- **No design or a11y work.** No Figma frame is involved, so the `figma-design-check` gate has
  nothing to compare. The accessibility lane still runs as the repository requires, and it is
  expected to stay clean because the DOM is unchanged.

> Assumption: a stream failure stays silent to the user. Today's bell shows no connection state, the
> notices are informational, and adding an "offline" state to the bell would be a UI change with
> no design behind it.

## 5. Goals and Non-Goals

### Goals

1. **G-1 GraphQL only.** The broadcast stream uses the subscription `events` on `/api/graphql`,
   and no code path in `src/` can produce a request to `/api/events/stream`, `/api/events/ws` or a
   REST inbox route (AC2).
2. **G-2 Protocol rules.** The client follows the subscription protocol (AC3):
   - read `next` and `complete`;
   - dedupe by the envelope id;
   - never take a cursor from an error result;
   - close on `complete` and never resend that request;
   - resume a cut through the browser's `Last-Event-ID`, and a page reopen through the
     `lastEventId` variable;
   - retry a 503 or another failed request with the existing jittered backoff, never an error
     result.
3. **G-3 Unchanged experience.** The bell shows the same notices, the same text and the same badge
   as today, and nothing at all while the setting is empty.
4. **G-4 Operator continuity.** There is no new setting, no change to the setting's meaning, and no
   CSP change.
5. **G-5 Tests pin behaviour, not a route.** The `FakeEventSource` and every test built on it (the
   client, parser, hook, shell slot and integration tests) speak GraphQL blocks. New Faker builders
   cover results and error results.
6. **G-6 Accurate docs.** These describe the GraphQL subscription and name the service correctly:
   - the feature README;
   - the runtime README;
   - `SECURITY.md`;
   - the architecture skill;
   - any `CLAUDE.md` or `AGENTS.md` line that describes the route.
7. **G-7 Every repository gate green, none weakened**, with no suppression and no added code
   comment. The gates are coverage, mutation, metrics, jscpd, ESLint, TypeScript,
   dependency-cruiser, the console gate, i18n parity and the docs gates.

### Non-Goals

- **#408 task 2:** pointing the setting at the API gateway, the `__Host-auth_token` cookie,
  `withCredentials`, and narrowing the CSP to the gateway origin. It depends on
  api-gateway-service#17 and #14. `withCredentials` stays off here, and AC1 is not met.
- **#408 task 3:** personal notifications, `userId` / `projectId` scope, new parsers for `user.*`
  and `crm.customer.*`, the GraphQL inbox, the history repository, catch-up and the state digest.
  It waits on notification-service #17 and #18. AC5 is not met.
- **#408 task 4:** a notification-service container, or a compose-level mock, in
  `docker-compose.test.yml`.
- **#408 task 5:** Playwright against a real notification-service container in CI. AC4 and AC6
  (scenario 8 of notification-service#25) go with it.
- **Any UI change** (§4), and any user-visible connection state.
- **A new setting** or a change to `app-config-schema.ts`, `app-config-source.ts`,
  `render-app-config.js` or `config/security-headers.json`.
- **Supporting a gateway path prefix** in the setting. Today the path resolves from the origin, so
  a prefix is dropped. This stays a known limit, and task 2 decides it (R12).
- **Raising the 500-id dedupe window** (C6). Broadcasts are rare and come from one producer, so
  task 3 revisits the window when personal types arrive.
- **Rewriting history.** `specs/notification-visibility-variants/` stays as it is.

## 6. Success Metrics

The beneficiaries are operators and the platform, and the user should notice nothing, so success is
measured by evidence in the repository and in CI rather than by usage analytics.

### Business Objectives

- **Now:** the CRM complies with the owner's GraphQL-only rule, and the CRM half of the
  notification-service#26 consumer item can move forward. Only task 2 (gateway, authentication)
  and task 3 (scope, inbox) remain.
- **Next:** tasks 2 and 3 land as additive changes on this client, with no second transport
  rewrite.

### Key Performance Indicators

| KPI    | Measure                                                       | Target |
| ------ | ------------------------------------------------------------- | ------ |
| KPI-1  | hits for `/api/events/` in `src/`                             | 0      |
| KPI-2  | request URL pinned: path, `query`, `variables`, no extras     | yes    |
| KPI-3  | first open sends no `lastEventId`; reopen sends the last id   | yes    |
| KPI-4  | `complete`: source closed, no new source, no timer            | yes    |
| KPI-5  | error result: nothing recorded, cursor unchanged              | yes    |
| KPI-6  | one envelope id under two positions: recorded once            | yes    |
| KPI-7  | 503 / CLOSED reopens after the jittered backoff with the id   | yes    |
| KPI-8  | first CONNECTING after a cut: no page reopen, browser resumes | yes    |
| KPI-9  | coverage on every dimension, unit and integration             | 100 %  |
| KPI-10 | Stryker score on the changed files (`break` = 100)            | 100 %  |
| KPI-11 | new runtime dependencies (`package.json` `dependencies`)      | 0 \*   |
| KPI-12 | new i18n keys; changed visual baselines; changed components   | 0      |
| KPI-13 | docs that name the REST route or call the service Golang      | 0      |

\* Under the working position (option A). If the architecture stage chooses a dependency, it must
record the evidence in an ADR and pass the license, dependency scan and bundle budget gates
unchanged.

KPI-8 was narrowed by architecture AD-3 to the first reconnect after a cut: a second consecutive
`CONNECTING` error with no `open` in between is the page's to close and retry (PRD FR-12).

> Assumption: the brief keeps its round-0 position everywhere else and points to AD-3 here rather
> than restating the take-over rule, because the PRD (FR-12) and the architecture (§3.4) own it.

KPI-2 to KPI-4 and KPI-6 to KPI-8 are each proven by a named unit or integration test that kills
the matching mutants. KPI-5's cursor guarantee holds by construction, not by a test.
KPI-1 is a repository grep, and an e2e request check adds browser-level evidence (§7).

## 7. MVP Scope

### Core Features

1. The GraphQL subscription request: the constant document, the `types` variable, and the
   `lastEventId` variable on a page reopen only.
2. A `next` reader that unwraps `data.events.data`, rejects error results, and hands the envelope
   to the existing validation as a value, not as a re-serialized string (C10).
3. `complete` handling: close, and schedule nothing.
4. Envelope-id dedupe, keeping today's window.
5. Today's retry split: the browser owns the first CONNECTING reconnect after a cut, and the page
   backoff owns CLOSED and a second consecutive CONNECTING error (C7, narrowed by AD-3; PRD
   FR-12). The formula is unchanged.
6. Collaborators split so the client stays inside the metric caps (at most 6 closures, 10
   functions and 15 in all per file). New classes take approved suffixes and arrive through the
   client's options, built in the hook (C2, R7, R8).
7. Rewritten tests and new builders (§5, G-5). Every module constant is loaded in isolation so its
   mutants can be killed (R9).
8. Doc updates (§5, G-6), including the architecture skill's notification-service line.

Three assumptions settle open choices the research left to later stages. The first concerns
completion.

> Assumption: **close on an error result as well as on `complete`** (C4). This honours "never send
> again" even when a cut falls between the error result and its `complete`. It costs one branch,
> and the protocol never sends an error result on a healthy subscription.

The second assumption concerns the browser-level evidence for AC2.

> Assumption: **a narrow mocked e2e spec is in scope** (C8). AC2's own wording asks for "an e2e
> check of the page's requests", and the research found such a spec feasible with the existing
> harness (research §7). It sets the setting to the app's own origin for one page, answers
> `/api/graphql` with a canned GraphQL-over-SSE body, and asserts three things: the request is a GET
> to `/api/graphql` with the constant document and variables; a `next` block raises the badge; and
> nothing matches `/api/events/(stream|ws)`. Every mocked stream ends with an error result and
> `complete`, so the request count is deterministic. Timed negatives and browser-reconnect timing
> stay in unit and integration tests. The architecture stage may drop the spec with recorded
> evidence that it would flake in one of the three desktop engines. The zero-flake policy outranks
> this assumption.

The third assumption concerns what operators learn when the subscription is refused.

> Assumption: **report an error result to telemetry, never to the console** (C5). The query is a
> constant, so an error result means a programming or deployment fault, such as a service without
> the subscription. Operators should be able to find that out through the existing observability
> boundary. The architecture stage decides the exact path within the console gate and the DI
> policy, and may decide on silence with a reason.

### Out of Scope for MVP

Tasks 2 to 5 of #408 and the other non-goals of §5. The pull request says "Refs #408".

### MVP Success Criteria

- **AC2** is met by KPI-1 and KPI-2, plus the e2e request check if it stays in scope.
- **AC3** is met by KPI-3 to KPI-8.
- G-3 holds: the existing shell-slot tests (badge 1→2, outcome plus broadcast gives 3) pass on
  GraphQL blocks with unchanged expectations.
- Every gate in G-7 is green in CI. The ADR drift gate is satisfied by the route the architecture
  stage chooses: ADR 004, a `[no-adr]` line, or the `adr:not-required` label. The gate fires on
  the `src/config/runtime/README.md` edit either way (research §5.6, R11).
- The FR/NFR gate and the mandatory accessibility lane pass on the PR head.

### Future Vision

- **Task 2:** the setting names the gateway. Once api-gateway-service#14 serves one composed
  endpoint, the subscription moves to `APP_CONFIG_GRAPHQL_URL`, authenticated by the
  `__Host-auth_token` cookie, and the `SECURITY.md` exception for the direct connection is removed.
- **Task 3:** the same subscription takes `userId` / `projectId` and personal types. The bell
  history becomes server-backed through GraphQL inbox operations, and reconnect catch-up uses the
  per-user cursor and the state digest.
- **Tasks 4 and 5:** a real notification-service in the test stack, and an org-wide e2e
  (notification-service#25, scenario 8).

## 8. Constraints

These come from the repository (research §5) and the owner's rules, and they shape every later
stage:

- **Coverage and mutation:** 100 % Jest coverage on every dimension; Stryker `break` = 100, where
  every mutant is killed or provably equivalent and annotated with its proof.
- **Code metrics:** function LLOC ≤ 10, cyclomatic ≤ 10, cognitive ≤ 15, exits ≤ 3, arguments
  ≤ 3, and at most 10 functions, 6 closures and 15 in all per file.
- **Code shape:**
  - classes with instance methods, never free functions or `static` members, in non-React `.ts`;
  - every type in a type-only file;
  - approved class-name suffixes;
  - the DI collaborator policy for `features/*/utils/**`;
  - the `notifications-feature-self-contained` boundary.
- **Duplication:** zero jscpd clones. A fetch transport cannot be copied from the settings client.
- **No escapes:** no `eslint-disable`, no `@ts-ignore`, and no added explanatory code comments.
  Rationale goes in docs and the PR.
- **Tests:** the console gate fails on unexpected `error` or `warn`, and test data comes from Faker
  builders.
- **i18n:** parity holds. `utils/broadcast-event-parser.ts` is named as a catalog owner in
  `config/i18n-catalog-policy.json` and `CLAUDE.md`, so renaming it means updating both (R10).
- **Markdown:** markdownlint (lines ≤ 100 characters, fenced blocks with a language) and Prettier.
- **ADR:** an ADR, if one is written, is numbered 004 and its Deciders line names @kravalg.
- **Machine limits:** no Jest, tsc, rsbuild, Playwright or Docker runs during planning. Later
  stages run heavy gates one at a time under the owner's worker limits, or leave them to CI.

## 9. Risks

| ID    | Risk                                                         | Mitigation               |
| ----- | ------------------------------------------------------------ | ------------------------ |
| BR-1  | No `close()` on `complete`: a refused request resent forever | KPI-4 (R1)               |
| BR-2  | A malformed query string reads as a 503: endless backoff     | KPI-2 (R2)               |
| BR-3  | Dedupe by stream position lets a double write through        | KPI-6 (R3)               |
| BR-4  | First open sends `lastEventId` `''` or `0`                   | KPI-3 (R4)               |
| BR-5  | Cursor taken from an error result                            | KPI-5 (R5)               |
| BR-6  | Browser reconnect has no jitter: herd after a restart        | one reconnect (R6, AD-3) |
| BR-7  | Split classes break the DI policy or metric caps             | options seam (R7, R8)    |
| BR-8  | Module constants survive under `ignoreStatic`                | isolated loads (R9)      |
| BR-9  | Doc edit under `src/config/**` trips ADR drift               | ADR or `[no-adr]` (R11)  |
| BR-10 | Mocked e2e flakes on finite bodies or reconnect timing       | count-based mock (R13)   |
| BR-11 | Deployed service lacks the subscription: bell quiet          | docs precondition        |
| BR-12 | A gateway path prefix in the setting is dropped              | task 2 (R12)             |
| BR-13 | 500-id window shorter than a producer retry horizon          | task 3 (R14)             |
| BR-14 | An engine might preflight a `Last-Event-ID` reconnect        | service allows (R15)     |

BR-11 is the only risk the research did not list. An operator who upgrades the CRM while pointing
the setting at a notification-service build from before ADR 0021 would get a refused or unknown
route. Under the working position the page would back off quietly, and the bell would show no
broadcasts.

> Assumption: BR-11 is mitigated by documentation rather than code. The runtime README and the PR
> state that the setting must name a notification-service that serves the `events` subscription.
> A service without `/api/graphql` answers with an HTTP failure, not an error result, so the page
> backs off and reports nothing: this fault is findable only through the docs and the reconnect
> backoff, not through telemetry. The service's first GraphQL-capable
> release is not pinned here, because nothing in the CRM reads a service version.

## 10. Open Questions Forwarded

These were the open choices the brief did not settle. Revision 2 records how the later stages
settled each one:

- **C1 Transport** (architecture): decided, option A, a native `EventSource` with the GET form
  (ADR-004).
- **C2 Class split** (architecture): decided, `BroadcastSubscriptionUrl`, `BroadcastResultParser`,
  `BroadcastEventParser` behind `BroadcastEventReader`, and `BroadcastEventClient`.
- **C3 Selection set** (architecture): decided, `{ id type data }` as in the issue.
- **C9 ADR** (architecture): decided, ADR-004 "Read notification-service through GraphQL only".
- **C5 and C8** (architecture): confirmed. An error result is reported to telemetry as a
  `BroadcastRefusalSignal`, and a narrow mocked e2e covers AC2.
- **Docs pass** (PRD): decided by FR-24. The `CLAUDE.md` and `AGENTS.md` lines stay as they are,
  and the implementation re-checks them.

## 11. Decisions Shaping the Product

| #   | Decision                                                   | Source               |
| --- | ---------------------------------------------------------- | -------------------- |
| D1  | GraphQL only; never `/api/events/stream`, `/api/events/ws` | owner, 2026-12-01    |
| D2  | Broadcast events only, until personal types land           | owner, 2026-11-23    |
| D3  | Scope is #408 task 1 plus AC2 and AC3; PR says "Refs #408" | task framing         |
| D4  | No UI change; failures stay invisible to the user          | this brief (§4)      |
| D5  | Setting unchanged; it names an origin; CSP unchanged       | this brief (G-4)     |
| D6  | Working transport position: `EventSource`, GET form        | research §4; C1 open |
| D7  | Close on an error result as well as on `complete`          | this brief (C4)      |
| D8  | Narrow mocked e2e for AC2, unless shown to flake           | this brief (C8)      |
| D9  | Error result reported to telemetry, never the console      | this brief (C5)      |
| D10 | Keep the 500-id dedupe window                              | research C6          |

## 12. Next Step

Done. The PRD, architecture, epics and readiness stages have run, and the stories are implemented
in pull request #414. The next step is review of that pull request and the FR/NFR gate.
