---
status: complete
workflowType: epics-and-stories
stepsCompleted:
  - step-01-validate-prerequisites
  - step-02-design-epics
  - step-03-create-stories
  - step-04-final-validation
project_name: crm
date: 2026-12-01
feature: graphql-notification-subscription
issue: 408
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/408
author: 'pm + sm, autonomous run'
revision: 3
revised: '2026-12-01'
inputDocuments:
  - specs/408-graphql-notification-subscription/planning-artifacts/prd-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/architecture-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/research-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/brief-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/readiness-408-graphql-notification-subscription-2026-12-01.md
  - https://github.com/VilnaCRM-Org/crm/pull/402
  - specs/notification-visibility-variants/planning-artifacts/epics-notification-visibility-variants-2026-11-11.md
  - src/modules/user/features/notifications/README.md
  - src/modules/user/features/notifications/utils/broadcast-event-client.ts
  - src/modules/user/features/notifications/utils/broadcast-event-parser.ts
  - src/modules/user/features/notifications/hooks/use-broadcast-events.ts
  - src/modules/user/features/notifications/types/broadcast-event.ts
  - src/config/runtime/README.md
  - SECURITY.md
  - .claude/skills/architecture/SKILL.md
  - docs/adr/README.md
  - .dependency-cruiser.js
  - tests/unit/utils/fake-event-source.ts
  - tests/builders/broadcast-event.ts
  - tests/integration/modules/user/features/notifications/broadcast-events.integration.test.tsx
  - tests/e2e/utils/notification-footprint.ts
  - tests/e2e/modules/user/features/notifications/bell-history.spec.ts
---

# Epics and stories: the broadcast bell over the notification-service GraphQL subscription

**Author:** pm + sm, autonomous run **Date:** 2026-12-01 **Issue:**
[#408](https://github.com/VilnaCRM-Org/crm/issues/408), task 1 plus acceptance criteria AC2 and
AC3. The pull request says **"Refs #408"**, never "Closes #408".

Predecessors: the [research][research] (gaps `G1`-`G14`, risks `R1`-`R15`), the [brief][brief]
(decisions `D1`-`D10`), the [PRD][prd] (revision 4: FR-1 to FR-24, NFR-1 to NFR-18) and the
[architecture][arch] (revision 3: AD-1 to AD-18, test ids `U-URL`, `U-RES`, `U-ERR`, `U-EVT`,
`U-CLI`, `U-REC`, `U-HOOK`, `U-SLOT`, `U-FAKE`, `T-GQL`, `I-1` to `I-10`). Requirement ids are
the PRD's, `§n` is a section of the architecture, and test ids are the architecture's (§7.3,
§7.4). The format follows the committed [notification-visibility-variants epics][nvv-epics].
Decisions this stage took on the owner's behalf are marked `> Assumption:` and indexed at the end.
Revision 2 applies the [implementation-readiness][readiness] round 1 findings that name this
document (IR-1, IR-2, IR-4, IR-5, IR-7, IR-9); the revision log closes the document.

[research]: ./research-408-graphql-notification-subscription-2026-12-01.md
[brief]: ./brief-408-graphql-notification-subscription-2026-12-01.md
[prd]: ./prd-408-graphql-notification-subscription-2026-12-01.md
[arch]: ./architecture-408-graphql-notification-subscription-2026-12-01.md
[readiness]: ./readiness-408-graphql-notification-subscription-2026-12-01.md
[nvv-epics]: ../../notification-visibility-variants/planning-artifacts/epics-notification-visibility-variants-2026-11-11.md

**Evidence base.** CRM worktree `/home/dima/Desktop/crm-worktrees/408-graphql-subscription`,
branch `feat/408-graphql-notification-subscription` at `59a3a299` (origin/main), read on
2026-12-01. Two facts were re-checked at that commit for this stage because they change the order
of work: `git grep -n '/api/events' -- src` prints exactly one line, `broadcast-event-client.ts:3`
(the feature README does not name the route), and `.dependency-cruiser.js:46-77` (`no-orphans`)
cruises `tests/` as well as `src/`, so a new source file imported only by its own test is not an
orphan. Open pull request #402 was read at its head `6d5fc5ab` with
`gh pr diff 402 -R VilnaCRM-Org/crm` for revision 2 (see "Sequencing with pull request #402"
below). No Jest, tsc, build, Playwright or Docker run was made (machine limits).

Short paths used throughout:

- `n/` means `src/modules/user/features/notifications/`;
- `tests/unit/n/`, `tests/integration/n/` and `tests/e2e/n/` mean the same feature folder under
  `tests/unit/modules/user/features/notifications/`, and so on.

## Overview

This document decomposes the PRD (the authoritative _what_) and the architecture (the
authoritative _how_) into **three epics and twelve stories**:

1. **Epic 1** moves the bell onto the GraphQL subscription. Its first four stories are additive or
   behaviour-preserving (the request URL, the refusal signal, the recorder hook, a faithful fake),
   so the one story that switches the transport (1.5) carries only what cannot be split. Story 1.6
   then adds the bounded take-over of a failed browser reconnect (AD-3).
2. **Epic 2** proves and guards the GraphQL-only boundary: a tooling test that makes FR-17's greps
   binding in CI (T-GQL) and the narrow mocked Playwright spec (FR-18).
3. **Epic 3** brings every document in line: ADR-004 first (it answers the ADR drift gate), then
   the feature README, the runtime README with `SECURITY.md`, and the architecture skill with the
   re-check of the remaining docs.

**Every story leaves the tree green.** Code and its tests change in the same story; no story
leaves a failing or skipped test for a later one, and no story adds a threshold, ratchet,
allowlist entry or suppression.

> Assumption (story order differs from architecture §14 in two places, both keeping its
> constraint that "every commit leaves `make test-unit-all` green"). (1) The `FakeEventSource`
> rewrite becomes its own story (1.4) that also migrates the four consumer tests to the new driver
> API while the client still speaks REST, instead of riding inside the switch. §14 rejected "the
> fake first, on its own" only because it broke the four consumers; migrating them in the same
> story removes that objection and takes a third of the risk out of the switch. The consumers are
> edited twice (once here, once in 1.5); the first edit is mechanical (`send` to `emit`, an
> `open()` before each block, `closes` instead of `readyState`). (2) T-GQL moves from "last" to
> Epic 2, right after the switch: §14 put it last because "its first assertion reads the feature
> README, which names `/api/events` until step 4", but at `59a3a299` the README does not name it
> (the one hit is the client's `STREAM_PATH`), so T-GQL is green as soon as Story 1.5 lands.

The second assumption concerns the size of the switch.

> Assumption (the switch is split into 1.5 and 1.6). Story 1.5 moves the stream onto GraphQL with
> today's retry rule ("retry only when the source is `CLOSED`", wrapped in a private `recover`), and
> Story 1.6 adds the `opened` flag and the take-over of AD-3. Every test that 1.5 adds stays true
> after 1.6; 1.6 only adds cases (U-CLI-30, 31, 33) and extends I-4 and U-CLI-24. The intermediate
> tree still lets the browser retry a source that never opened, which is today's behaviour on
> `main`, so 1.5 regresses nothing. crm merges by squash only, so no intermediate story state
> reaches `main`.

### Sequencing with pull request #402

Open pull request #402 (`feat/settings-social-linking`, "link and unlink social accounts in
settings", head `6d5fc5ab`, open and mergeable on 2026-12-01; it waited on #409, merged as
`59a3a299`) edits files these stories also edit. Read with `gh pr diff 402`:

| File #402 edits                     | What changes                                  | Stories  |
| ----------------------------------- | --------------------------------------------- | -------- |
| `n/utils/broadcast-event-parser.ts` | private `valuesOf`; `eventOf` spreads values  | 1.5      |
| `n/types/notification-record.ts`    | optional `messageValues` on record and draft  | none     |
| `n/README.md`                       | "Contract" bullet rewritten; later lines move | 3.2      |
| `SECURITY.md`                       | our paragraph moves down two lines            | 3.3      |
| the envelope parser unit test       | four `data.values` cases, string entry        | 1.5      |
| the broadcast integration test      | one `data.values` case, driven with `send`    | 1.4, 1.5 |
| panel, recorder, repo `record()`    | carry and interpolate `messageValues`         | none     |

It leaves alone the in-memory seed (the e2e badge still reads `2`), the builders, the fake, the
client, the broadcast hook and its tests, `types/broadcast-event.ts`, `docs/adr/`, the runtime
README and the architecture skill.

> Assumption (IR-2; PRD revision 4 §13, architecture AD-18 and §2.4): **these stories are
> implemented after #402 merges, on a branch rebased onto that `main`.** #402 is older, further
> through review and touches more of the feature; rebasing a plan costs less than rebasing
> finished code. So Epic 1 starts with step 0 of architecture §14: wait for #402 to merge, rebase,
> read again on the rebased head the parser file, its two test files, and the anchors of §9.1 and
> §9.3 (each story quotes the text to search for, so a moved line number does not matter), and run
> `make lint-metrics` once to confirm the parser row of §4.8 (4 functions, 2 closures). Items
> marked **"with #402"** below (U-EVT-8 to 11, I-10, the migration of #402's integration case in
> Story 1.4, the `valuesOf` mutants, the Reading sentence of Story 3.2 and the `SECURITY.md` clause
> of Story 3.3) exist only once #402 is on the head. If the owner holds #402 instead, these stories
> land first without those items, and #402 rebases its `valuesOf` and its five cases onto
> `parse(envelope: unknown)` and onto the `next` blocks of the new fake; nothing else here changes.

## Requirements Inventory

### Functional Requirements

Full text and criteria: PRD §7. One line each:

- **FR-1** The page subscribes to `events` on `/api/graphql` of the configured origin, GET form,
  exactly two parameters `query` (the constant document) and `variables`; a path prefix is
  dropped, a port kept.
- **FR-2** The first open sends `variables` exactly `{"types":["crm.broadcast"]}`, no
  `lastEventId` key; the type name has one source.
- **FR-3** A page reopen sends the cursor as the `lastEventId` variable when it is a decimal
  unsigned 64-bit integer; otherwise the key is left out.
- **FR-4** The request carries no credentials (`withCredentials` false) and no token, user id or
  project id.
- **FR-5** A valid subscription result becomes one unread notice (envelope at
  `data.events.data`); the badge counts it; no envelope text reaches the DOM except the validated
  `data.values` strings #402 interpolates into the catalog key.
- **FR-6** Today's envelope validation is kept (type, id, code map, `occurredAt` forms, members
  of `data` other than `code` and `values` ignored); dropped cases write nothing to the console
  and leave the source open.
- **FR-7** Malformed blocks (not JSON, not an object, missing members, a string envelope, the
  wrong SSE event name) are dropped without failing the stream.
- **FR-8** Dedupe by the envelope id, never by the stream position; a window of 500 ids; only
  validated ids are remembered; an id handed to `receive` stays remembered.
- **FR-9** An error result (non-empty `errors`, no `data.events`) records nothing and closes the
  stream; a partial result and `errors: []` are read as events; a non-array `errors` is malformed.
- **FR-10** A refused subscription is reported once as
  `report('app-shell:notifications-subscription', signal)` with bounded values only; transient
  faults are not reported.
- **FR-11** `complete` closes the stream and the request is never sent again; its data is never
  parsed.
- **FR-12** A cut of an open stream gets one browser reconnect (`Last-Event-ID`); an `error` on a
  source that has not opened since its previous `error` makes the page close it and reopen.
- **FR-13** A closed stream reopens after `min(30 000, 1 000 · 2^attempt) · (0.5 + random / 2)`
  ms; the attempt counter resets when a source opens; one timer, one new source.
- **FR-14** Resume after a reopen records no duplicate; dedupe memory and cursor belong to the
  client and start empty in a new client.
- **FR-15** With the setting absent (or not an absolute http(s) URL) the page opens nothing.
- **FR-16** Stop closes the source and clears a pending timer; a new `report` handler re-opens
  exactly one source.
- **FR-17** The CRM sends no request to `/api/events/stream`, `/api/events/ws` or a REST inbox:
  three source checks, every test URL on `/api/graphql`, and the e2e request log.
- **FR-18** A Playwright spec proves the request shape and the happy path in three desktop
  engines against the production build with a mocked GraphQL-over-SSE answer; the badge reads `2`
  (the seeded unread row plus one); the stub has no `405` branch.
- **FR-19** Test doubles, builders and behaviour tests speak GraphQL blocks; the fake models the
  id buffer, "nothing after close", `complete` with `''`; module literals load in isolation.
- **FR-20** The feature README describes the subscription, dedupe sizing, the two cursor
  carriers, cursor validation, close on `complete` or an error result, the retry split, no
  credentials.
- **FR-21** The runtime README names the route and the operator preconditions (the service serves
  the subscription; `CORS_ALLOWED_ORIGINS`; HTTP/2 advice).
- **FR-22** `SECURITY.md` keeps the recorded exception, names the subscription, and states the
  preflight and credentials facts.
- **FR-23** The architecture skill calls notification-service Rust and names the subscription.
- **FR-24** The remaining docs are re-checked by two greps, not rewritten.

### NonFunctional Requirements

Full text: PRD §10. Each is a raise-only floor or a zero ceiling at its value on `59a3a299`.

- **NFR-1** Coverage 100 % on every dimension in the unit and the integration roots.
- **NFR-2** Stryker `break` = 100 over the whole mutate scope; equivalent mutants removed by the
  simpler program first; module literals killed by isolated loads.
- **NFR-3** `make lint-metrics` clean (function LLOC ≤ 10, cyclomatic ≤ 10, cognitive ≤ 15,
  exits ≤ 3, arguments ≤ 3; per file ≤ 10 functions and ≤ 6 closures).
- **NFR-4** `make lint-dup` finds no clone.
- **NFR-5** Zero ESLint, tsc and dependency-cruiser findings; no static members or free
  functions; approved class suffixes; type-only files; DI collaborator policy; feature
  self-contained; no suppression, cast or `!`.
- **NFR-6** No added explanatory code comments under `src/`.
- **NFR-7** i18n parity unchanged; no key added, renamed or removed.
- **NFR-8** Visual diffs zero.
- **NFR-9** Lighthouse scores and resource budgets unchanged.
- **NFR-10** Accessibility unchanged and clean; no file under `n/components/` changes.
- **NFR-11** No credentials or identity; no event text except the validated `data.values`
  strings #402 interpolates; nothing from the stream persisted.
- **NFR-12** CSP and the paint path unchanged.
- **NFR-13** No new runtime dependency.
- **NFR-14** The request is built from constants and a validated cursor with URL APIs.
- **NFR-15** Bounded load: one live source per slot; zero requests after `complete` or an error
  result; page reopens no faster than the backoff; at most one browser reconnect per opened
  stream; 500 ids.
- **NFR-16** Browser support unchanged; no API off Baseline 2023, no `BigInt`.
- **NFR-17** Operator continuity: schema, source, renderer, `.env.example` keys and compose file
  unchanged.
- **NFR-18** Docs gates and the ADR drift gate pass; console gate, test liveness and Faker
  builders respected.

### Additional Requirements

From the architecture. No starter template applies: this is a brownfield change inside one
feature folder.

- **AD-1** Native `EventSource`, GET form; options B (graphql-sse), C (Apollo link) and D (fetch
  reader) are rejected; `package.json` and `bun.lock` do not change.
- **AD-2, AD-3** Retry rule (§3.4): the browser keeps a retry only when the source has opened
  since its previous `error` and is not `CLOSED`; otherwise the page closes it and schedules the
  jittered reopen. One `opened` flag, set by `onopen`, read and cleared by `recover`.
- **AD-4** One constant, anonymous document selecting `{ id type data }`; no codegen, no
  `graphql-tag`; written as two concatenated literals to fit `max-len` 100.
- **AD-5** Two collaborators (`address`, `results`) and two callbacks (`receive`, `refuse`) reach
  the client through `BroadcastEventClientOptions`, built in the hook.
- **AD-6** `BroadcastSubscriptionUrl` (`n/utils/broadcast-subscription-url.ts`) builds the URL and
  admits only a cursor matching `^\d{1,20}$` and not above `18446744073709551615`.
- **AD-7** `BroadcastResultParser` (`n/utils/broadcast-result-parser.ts`) turns one `next` block
  into `{ event }` or `{ refusal, event: null }`, holding the envelope reader; `refusalOf` keeps
  the pinned destructuring form with no `[]` fallback; token pattern `^[\w.-]{1,64}$`.
- **AD-8** `BroadcastEventParser` keeps its file, class and `type`; its entry takes the envelope
  value (`parse(envelope: unknown)`); `JSON.parse` leaves it.
- **AD-9** Dedupe, cursor and backoff stay in `BroadcastEventClient`; `STREAM_PATH` leaves;
  `BroadcastDuplicateGuard` is the pre-agreed lever only if a function count is exceeded.
- **AD-10** `BroadcastRefusalSignal` (`n/utils/broadcast-refusal-signal.ts`) extends `Error`,
  carries `refusal`, assigns `name` in the constructor, and builds its message by filtering
  `undefined` parts; no module-level literal.
- **AD-11** `useBroadcastRecorder(report)` (`n/hooks/use-broadcast-recorder.ts`) is split out of
  `useBroadcastEvents` to keep the hook inside the LLOC cap.
- **AD-12** `FakeEventSource` models event names, the per-instance id buffer, "blocks only while
  open", "nothing after close" and the step order of `fail`; a self-test pins it.
- **AD-13** The mocked spec stays, narrow; the badge reads `2` (the seeded unread row plus one).
- **AD-14** ADR-004 "Read notification-service through GraphQL only", status Approved, Deciders
  @kravalg, plus its index row.
- **AD-15** CSP, runtime schema, settings, compose file and `package.json` do not change.
- **AD-16** T-GQL (`tests/unit/tooling/notification-graphql-only.test.ts`) makes FR-17's three
  greps binding in the `unit testing` check.
- **AD-17** Every exported shape obeys TB-1 (issue #332): no `unknown` member, no primitive array;
  `BroadcastEventClientOptions` moves to the new `n/types/broadcast-subscription.ts` so the two
  type files import in one direction (`no-circular` counts type-only cycles).
- **AD-18** Built on `main` after PR #402 merges; the envelope parser keeps #402's `eventOf` and
  `valuesOf` line for line behind the value entry (§2.4, step 0 of §14).
- **Eager graph.** Nothing reachable from `notifications-shell-slot.tsx` may match
  `^(tsyringe|reflect-metadata|zod|@apollo\/|graphql)` (`performance-serving.test.ts:818,890-898`).
- **Reporting seam.** `src/routes/types/shell-slot.ts` gains one `ShellChunkSource` member,
  `'app-shell:notifications-subscription'`; it is type-only and not ADR-significant.

### UX Design Requirements

None. No UX specification exists for this change (PRD §6.3): no component, layout, copy, state,
focus order or announcement changes, and there is no Figma frame to compare.

> Assumption: with no UX document there are no `UX-DR` items to cover. NFR-8 (visual) and NFR-10
> (accessibility) are carried as gates on every story that could touch rendering (1.3, 1.4, 1.5),
> and the `git diff --stat origin/main -- src/modules/user/features/notifications/components`
> check (PRD KPI-12) is an acceptance criterion of Story 1.5. Stories 1.4 and 1.5 edit a component
> test (`notifications-shell-slot.test.tsx`); only 1.5 changes what it asserts, and 1.4 only
> moves it onto the new fake drivers.

### FR Coverage Map

Epic-level; the story-level map closes this document.

| FR    | Epic   | Brief description                                     |
| ----- | ------ | ----------------------------------------------------- |
| FR-1  | Epic 1 | subscription request on `/api/graphql`                |
| FR-2  | Epic 1 | first open sends `types` only                         |
| FR-3  | Epic 1 | reopen sends an admitted cursor as `lastEventId`      |
| FR-4  | Epic 1 | no credentials, no identity                           |
| FR-5  | Epic 1 | a result becomes one unread notice (and Epic 2 e2e)   |
| FR-6  | Epic 1 | envelope validation kept                              |
| FR-7  | Epic 1 | malformed blocks dropped                              |
| FR-8  | Epic 1 | dedupe by envelope id                                 |
| FR-9  | Epic 1 | error result closes, records nothing                  |
| FR-10 | Epic 1 | refusal reported once, bounded                        |
| FR-11 | Epic 1 | `complete` closes, never resent                       |
| FR-12 | Epic 1 | one browser reconnect, then the page takes over       |
| FR-13 | Epic 1 | jittered backoff for a closed stream                  |
| FR-14 | Epic 1 | resume without duplicates                             |
| FR-15 | Epic 1 | no setting, no stream                                 |
| FR-16 | Epic 1 | stop closes everything                                |
| FR-17 | Epic 2 | GraphQL-only boundary guarded (unit part in Epic 1)   |
| FR-18 | Epic 2 | mocked browser evidence                               |
| FR-19 | Epic 1 | fake, builders, rewritten tests (stream body: Epic 2) |
| FR-20 | Epic 3 | feature README                                        |
| FR-21 | Epic 3 | runtime README                                        |
| FR-22 | Epic 3 | `SECURITY.md`                                         |
| FR-23 | Epic 3 | architecture skill                                    |
| FR-24 | Epic 3 | re-check of the remaining docs                        |

## Epic List

1. **Epic 1: The bell receives broadcasts through the GraphQL subscription.** A signed-in user
   keeps seeing each "maintenance planned" and "new version" broadcast once (within the 500-id
   dedupe window, FR-8), with the same
   text, badge and history row as today, while the browser reads it from the notification-service
   subscription `events` on `/api/graphql` instead of the REST stream. A refused subscription is
   closed for good and reported to operators; a failing service is retried with a bounded,
   jittered backoff. **FRs covered:** FR-1 to FR-16, FR-17 (unit part), FR-19.
2. **Epic 2: The GraphQL-only boundary is proven in a browser and guarded in CI.** Reviewers and
   the owner get binding evidence that the CRM talks to notification-service through GraphQL
   only: a CI test fails on any `/api/events` text, any second `/api/` literal or any `WebSocket`
   in the feature, and a Playwright spec shows a real browser sending one GraphQL GET and raising
   the bell from a mocked answer. **FRs covered:** FR-17, FR-18 (with FR-5 observed in a browser).
3. **Epic 3: Operators and contributors read one accurate record of the boundary.** Operators
   learn which route the CRM opens and what the named service must provide; contributors find the
   decision, its rejected options and the retry rule in ADR-004, the feature README and the
   architecture skill, which stops calling notification-service a Go service. **FRs covered:**
   FR-20 to FR-24.

## Definition of done (every story)

Each story's **Gates** line names the gates it can affect; every story also keeps these green:

- `make format`, then `make lint` (ESLint, tsc with every strictness flag, dependency-cruiser,
  jscpd, Prettier, markdownlint, `lint-docs`, `lint-i18n`, `lint-metrics`) with no
  `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, cast, `!` or new allowlist entry;
- `make test-unit-all` and the integration suite at 100 % coverage on every dimension;
- Stryker `break` = 100 (CI-only on this machine; locally the story's new tests must kill each
  mutant the architecture's §7.5 assigns to them);
- the console gate (no unexpected `console.error` or `console.warn`), test liveness (no skip, no
  focus, no conditional `expect`) and Faker builders for arbitrary data;
- no explanatory comment added under `src/` (owner rule; rationale lives in docs and the PR body);
- classes with instance methods only outside React, every type in a type-only file, an approved
  class suffix whose role is true of the class.

Local runs follow the machine limits in the user's `CLAUDE.md`: Jest with `--maxWorkers=2`,
Playwright with `--workers=1`, one heavy tool at a time, at least 4 GiB free; Stryker, production
builds, Lighthouse and visual baselines run in CI only.

## Epic 1: The bell receives broadcasts through the GraphQL subscription

A signed-in user keeps seeing each broadcast once, within the 500-id dedupe window (FR-8), while
the browser reads it from the
GraphQL subscription `events` on `/api/graphql`. Stories 1.1 to 1.4 add or reshape pieces without
changing what the page does; Story 1.5 switches the transport; Story 1.6 bounds the browser's
retries. FR-1 to FR-16 and FR-19 are delivered here, together with the unit-level half of FR-17.

**Precondition (step 0, AD-18).** Before Story 1.1 the branch is rebased onto a `main` that
carries #402, the parser file and its two test files are read again, and `make lint-metrics` is
run once to confirm the parser row of architecture §4.8 (see "Sequencing with pull request #402").
If the owner holds #402, this step is skipped and the "with #402" items are left out.

### Story 1.1: Build the subscription request from constants and an admitted cursor

As a signed-in user whose bell listens to notification-service,
I want the page to build one well-formed GraphQL subscription request from constants and a
validated cursor,
So that the service never refuses it as malformed and the bell is never closed by my own request.

**Dependency:** Independent.

**Requirements:** FR-1, FR-2, FR-3 (cursor admission), FR-4 (URL part), FR-19 (isolated load),
NFR-14, NFR-16; AD-4, AD-6, AD-17; architecture §4.3, §5.

**Files:**

- `n/types/broadcast-subscription.ts` (NEW, type-only): `BroadcastSubscriptionUrlOptions`
  (`base`, `type`), `BroadcastSubscriptionAddress` (`resolve(cursor: string): string`);
- `n/utils/broadcast-subscription-url.ts` (NEW): class `BroadcastSubscriptionUrl`, implementing
  `BroadcastSubscriptionAddress`, constructed with `{ base, type }`; module constants: the path
  `/api/graphql`, the document as two concatenated literals, the cursor pattern `^\d{1,20}$`
  with the `u` flag, the largest cursor `18446744073709551615`; public `resolve(cursor)`;
  private `variables(cursor)` returning the serialized JSON and `resumes(cursor)`;
- `tests/unit/n/utils/broadcast-subscription-url.test.ts` (NEW, every case through
  `loadIsolated`).

**Tests:** U-URL-1 to U-URL-9 (architecture §7.3). The golden document is asserted character for
character; the cursor edges are literal contract values (CLAUDE.md pattern 8): 20 digits, the
maximum, one above it, `'0'`.

**Gates:** coverage 100 % (unit root; the integration root does not import the file yet),
mutation (the static mutants of the path, both document halves, the pattern and the maximum die
only through the isolated load), `make lint-metrics` (architecture §4.8: 4 functions, max LLOC 4),
`make lint-eslint` (TB-1: no array of primitives in a signature, the variables object lives in a
private method), `make lint-deps` (the file value-imports nothing but `import type` from
`n/types/`; not an orphan because its test imports it), NFR-13 (no dependency).

**Acceptance Criteria:**

**Given** `new BroadcastSubscriptionUrl({ base: 'https://notify.example', type })`
**When** `resolve('')` is called
**Then** the URL has origin `https://notify.example`, path `/api/graphql`, and parameter names
exactly `query` and `variables` (U-URL-1)
**And** `URLSearchParams.get('query')` equals the constant document of PRD FR-1 on one line,
character for character, with one unaliased root field `events` (U-URL-2)
**And** `JSON.parse(variables)` deep-equals `{ types: [type] }` with `types` as its only key, so it
is never `''`, `"0"` or `null` (U-URL-3, FR-2).

**Given** a Faker type name
**When** the URL is resolved
**Then** the type list holds exactly that one entry (U-URL-4, FR-2 "one source for the type
name").

**Given** a base `https://notify.example/gateway/` and separately `https://notify.example:8443`
**When** the URL is resolved
**Then** the path is `/api/graphql` (the prefix is dropped) and the port `8443` is kept (U-URL-5,
FR-1, R12).

**Given** the cursor `'41'`
**When** the URL is resolved
**Then** `variables` deep-equals `{ types: [type], lastEventId: '41' }` (U-URL-6, FR-3).

**Given** each inadmissible cursor `''`, `abc`, `x41`, `41x`, `-1`, `4 1`, `1.5`, 21 digits and
`18446744073709551616`
**When** the URL is resolved
**Then** `variables` has no `lastEventId` key (U-URL-7, FR-3; kills the anchor, class-negation and
quantifier mutants of the pattern).

**Given** the cursors `'0'`, `'7'`, `'18446744073709551615'` and a 20-digit value below it
**When** the URL is resolved
**Then** each is sent unchanged as `lastEventId` (U-URL-8; the only killer of the maximum-cursor
literal and the `<=` boundary of `resumes`).

**Given** any resolved URL
**When** its parameters are listed
**Then** none is named `userId`, `projectId`, `types` or `lastEventId`, and its path is not
`/api/events/stream` (U-URL-9, FR-1, FR-4).

**Given** the new files
**When** `make lint` and the unit suite run
**Then** they pass with no `BigInt`, no `Number` conversion of the cursor and no string
concatenation into the document (NFR-14, NFR-16), and no existing file changed.

### Story 1.2: Carry a refused subscription to operators as a bounded signal

As an operator watching the observability boundary,
I want a refused notification subscription to arrive as one error whose message holds only its
code, property path and violation code,
So that I can tell a validation refusal from a schema mismatch without the report ever carrying a
request, a message or event data.

**Dependency:** Dependent on Story 1.1 (it adds `BroadcastRefusal` to the type file Story 1.1
creates).

**Requirements:** FR-10 (the reported value and its bounded message), NFR-11; AD-10, AD-17;
architecture §6, §5.

**Files:**

- `n/types/broadcast-subscription.ts` (MODIFY): add `BroadcastRefusal` (`code: string`,
  `propertyPath: string | undefined`, `violation: string | undefined`);
- `n/utils/broadcast-refusal-signal.ts` (NEW): class `BroadcastRefusalSignal extends Error`,
  `constructor(public readonly refusal: BroadcastRefusal)`, `super(message)` then
  `this.name = 'BroadcastRefusalSignal'`; the message is
  `['Notification subscription refused:', code, propertyPath, violation]` filtered on
  `!== undefined` and joined by one space; no module-level literal;
- `tests/unit/n/utils/broadcast-refusal-signal.test.ts` (NEW).

**Tests:** U-ERR-1 to U-ERR-3.

**Gates:** coverage 100 % (unit root), mutation (prefix literal, `' '`, the array, `filter`, its
arrow and `!==`, the `name` literal, architecture §7.5 rows "signal"), `make lint-metrics` (1
function, 1 closure), class naming (`*Signal`: "error subclass carrying one typed event", the
`SecurityEventSignal` precedent; not `*Error`, whose role "thrown" is false here),
`noImplicitOverride` and `explicit-member-accessibility` (the `name` is assigned, not redeclared).

**Acceptance Criteria:**

**Given** a refusal with `code` `VALIDATION_FAILED`, `propertyPath` `lastEventId` and `violation`
`format`
**When** a `BroadcastRefusalSignal` is constructed from it
**Then** it is an `Error`, its `name` is `BroadcastRefusalSignal`, its `refusal` is the same
object, and its message is exactly
`Notification subscription refused: VALIDATION_FAILED lastEventId format` (U-ERR-1).

**Given** a refusal `{ code: 'document_error', propertyPath: undefined, violation: undefined }`
**When** the signal is constructed
**Then** the message is exactly `Notification subscription refused: document_error`, with no
trailing space (U-ERR-2).

**Given** a refusal with a code and a violation but no property path
**When** the signal is constructed
**Then** the message is exactly `Notification subscription refused: VALIDATION_FAILED format`, with
single spaces (U-ERR-3).

**Given** the new class
**When** `make lint` runs
**Then** the class name passes the suffix allowlist, the file holds no module-level literal (so the
test needs no isolated load), and nothing in `src/` uses the class yet, which `lint-deps` accepts
because its test imports it.

### Story 1.3: Record broadcasts through a dedicated recorder hook

As a signed-in user,
I want every broadcast I receive to be written to my notification history and counted exactly as
today,
So that the coming transport change cannot alter what the bell records, and the stream hook keeps
room for the subscription wiring.

**Dependency:** Independent.

**Requirements:** FR-5 (recording and counting), FR-16 (one stream per mounted slot, a new
`report` re-opens one), NFR-3, NFR-5, NFR-8, NFR-10; AD-11; architecture §4.7.

**Files:**

- `n/hooks/use-broadcast-recorder.ts` (NEW): `useBroadcastRecorder(report): BroadcastRecorder`,
  holding the `received` counter and a `receive` callback memoised on `[repository, report]` that
  records `{ items: [draft] }`, adds 1 when the write settles, and calls
  `report('app-shell:notifications-record', error)` when it rejects;
- `n/types/broadcast-event.ts` (MODIFY): add `BroadcastRecorder` (`received: number`,
  `receive: BroadcastEventReceiver`);
- `n/hooks/use-broadcast-events.ts` (MODIFY): take `{ received, receive }` from the recorder; the
  effect's dependencies become `[receive, report]`; the client, parser and REST route are
  unchanged in this story;
- `tests/unit/n/hooks/use-broadcast-recorder.test.tsx` (NEW);
- `tests/unit/n/hooks/use-broadcast-events.test.tsx` (MODIFY only where a case moves to the
  recorder test).

**Tests:** U-REC-1 to U-REC-4; today's hook test green with only the cases moved to the recorder
test removed; the shell-slot and integration tests unchanged and green (the integration case
"reports a write that fails" now covers the recorder in the integration root).

**Gates:** coverage 100 % in both roots (the integration root imports the new hook through
`useBroadcastEvents`), mutation (the `useCallback` dependency array is killed by U-REC-3 and
U-REC-4; no `Stryker disable` is planned), `make lint-metrics` (architecture §4.8: recorder
1 function, 4 closures), `react-hooks/exhaustive-deps` at `error`, `make lint-deps`
(`notifications-feature-self-contained`), NFR-8 and NFR-10 (no component changes).

**Acceptance Criteria:**

**Given** the recorder hook with the in-memory repository
**When** `receive(draft)` is called with a Faker-built draft
**Then** the repository records exactly one unread row for it and `received` becomes 1 once the
write settles (U-REC-1).

**Given** a repository whose `record` rejects with an error
**When** `receive` is called
**Then** `report` is called once with `'app-shell:notifications-record'` and that error, and
`received` stays 0 (U-REC-2).

**Given** a rendered recorder
**When** it re-renders with the same `report`
**Then** `receive` keeps its identity (U-REC-3)
**And** when it re-renders with a new `report`, a new `receive` reports to the new handler
(U-REC-4).

**Given** today's `use-broadcast-events.test.tsx`, `notifications-shell-slot.test.tsx` and
`broadcast-events.integration.test.tsx`
**When** they run against the refactored hook
**Then** they pass, with only the cases moved to the recorder test removed from the hook test and
no other line of the three files changed, including "keeps one stream across renders" (the effect
re-runs in exactly the cases it re-ran before).

**Given** the two hooks
**When** `make lint-metrics` runs
**Then** `useBroadcastEvents` is at most 10 LLOC with room for Story 1.5's wiring, and no file
under `n/components/` changed.

### Story 1.4: Model the browser's EventSource faithfully in the test double

As a developer who must prove the bell's protocol rules,
I want `FakeEventSource` to behave like a browser's `EventSource` (named events, a per-instance
id buffer, no dispatch before `open` or after `close`, `complete` with empty data),
So that the switch to the subscription is tested against the states a browser can really reach.

**Dependency:** Dependent on Story 1.3 (both edit `use-broadcast-events.test.tsx`; serialising
them avoids a merge conflict).

**Requirements:** FR-19 (fake criteria), FR-11 (edge: nothing runs after close, asserted on the
fake), NFR-18 (console gate, liveness); AD-12; architecture §7.1.

**Files:**

- `tests/unit/utils/fake-event-source.ts` (REWRITE): statics `CONNECTING = 0`, `OPEN = 1`,
  `CLOSED = 2`, `opened`, `last()`; per instance `url`, `init`, a `withCredentials` getter,
  `readyState` starting `CONNECTING`, `closes`, `onopen`, `onerror`, `onmessage`, and
  `addEventListener` keeping every listener of a name; drivers `open()`, `next(data, id?)`,
  `complete()`, `emit(name, data, id?)`, `fail(state)`; `send()` is removed;
- `tests/unit/utils/fake-event-source.test.ts` (NEW): the self-test;
- the four consumers migrated to the new drivers with the REST client unchanged:
  `tests/unit/n/utils/broadcast-event-client.test.ts`,
  `tests/unit/n/hooks/use-broadcast-events.test.tsx`,
  `tests/unit/n/components/notifications-shell-slot.test.tsx`,
  `tests/integration/n/broadcast-events.integration.test.tsx`.

**Tests:** U-FAKE-1 to U-FAKE-9. Migration: every `send(text, id)` becomes
`emit('crm.broadcast', text, id)` after an `open()`; `source.onopen?.()` becomes `open()`;
`fail(0)` becomes `fail(FakeEventSource.CONNECTING)`; the hook test's `readyState` `[2, 1]`
becomes `closes` `[1, 0]`. With #402, its integration case on `data.values` ("records the string
values a broadcast sends", five `send(frame(…))` calls) is migrated the same way; it still goes
through the REST client here and becomes I-10 in Story 1.5.

**Gates:** the unit and integration suites green with unchanged coverage and mutation results
(no `src/` file changes, so no mutant moves), console gate, `jest/expect-expect`,
`jest/no-conditional-expect` and `make lint-eslint` over `tests/`; duplication between the fake
and its self-test is a review item (jscpd scans `src` only).

**Acceptance Criteria:**

**Given** a fake instance
**When** blocks are dispatched with and without an `id`, and with `id: ''`
**Then** an `id` replaces the buffer (the empty string included), a block without one keeps the
previous value, every frame carries the buffer as `lastEventId`, and a new instance starts with
`''` (U-FAKE-1).

**Given** a source closed by `close()`
**When** a test drives `next()`, `complete()`, `emit()`, `open()` or `fail()`
**Then** no handler or listener runs, and `closes` counts every `close()` call, also on a closed
source (U-FAKE-2, rule 3).

**Given** a source after `fail(CLOSED)`
**When** any driver runs, a second `fail` included
**Then** nothing runs (U-FAKE-3).

**Given** an open source
**When** `complete()` is called
**Then** the `complete` listeners receive data `''` (U-FAKE-4).

**Given** a source that is `CONNECTING`, before its first `open()` or between `fail(CONNECTING)`
and the next `open()`
**When** `next()`, `complete()` or `emit()` is called
**Then** it throws an `Error` (U-FAKE-5, U-FAKE-6)
**And** after `fail(CONNECTING)` and `open()` a `next()` dispatches again (U-FAKE-7).

**Given** `fail(CLOSED)` and separately `fail(CONNECTING)` on an open source
**When** the handlers run
**Then** `onerror` runs exactly once and reads the new state (`CLOSED`, `CONNECTING`) inside the
handler (U-FAKE-8, U-FAKE-9; the step order of `fail` is part of the contract).

**Given** the four migrated consumer tests and the unchanged REST client
**When** the unit and integration suites run
**Then** every existing behaviour assertion still passes, coverage stays 100 % in both roots, and
`git grep -n "\.send(" -- tests/unit/n tests/integration/n` prints nothing.

### Story 1.5: Switch the bell to the GraphQL subscription and read its results

As a signed-in user,
I want the bell to receive broadcasts from the notification-service subscription `events` on
`/api/graphql`, read each `next` block, ignore malformed ones, drop duplicates by envelope id, and
stop for good on `complete` or a refused subscription,
So that I see each broadcast once, exactly as today, while the CRM speaks GraphQL only.

**Dependency:** Dependent on Story 1.1, Story 1.2, Story 1.3, Story 1.4 (and step 0: the parser
file and its two test files are the rebased head's, with #402).

**Requirements:** FR-1 to FR-11, FR-12 (first half: a cut of an open stream is the browser's),
FR-13 (backoff of a `CLOSED` source with today's rule), FR-14,
FR-15, FR-16, FR-17 (unit part: no `/api/events` in `src`, every test URL on `/api/graphql`),
FR-19 (builders, rewritten tests, isolated loads of both parsers), NFR-1 to NFR-17; AD-1, AD-4,
AD-5, AD-7, AD-8, AD-9, AD-10 (wiring), AD-15, AD-17, AD-18; architecture §2.4, §3.1, §4.2, §4.4
to §4.7, §5, §6, §7.2 to §7.5.

**Files:**

- `n/types/broadcast-event.ts` (MODIFY): `BroadcastEventReader` becomes
  `{ parse(envelope: unknown): BroadcastEvent | null }` (its `type` member leaves);
  `BroadcastEventClientOptions` is removed from this file;
- `n/types/broadcast-subscription.ts` (MODIFY): add `BroadcastResult`
  (`refusal?: BroadcastRefusal`, `event: BroadcastEvent | null`, `event` required),
  `BroadcastResultReader`, `BroadcastRefusalReceiver`, `BroadcastEventClientOptions`
  (`address`, `results`, `receive`, `refuse`);
- `n/utils/broadcast-event-parser.ts` (MODIFY): `parse(envelope: unknown)` returns
  `eventOf(envelope)` or `null` when it throws; `JSON.parse` leaves; `eventOf`, `instantOf`,
  with #402 `valuesOf`, `MESSAGE_KEYS`, `TIME_OF_DAY` and `type = 'crm.broadcast'` unchanged line
  for line (only `parse` is edited, architecture §4.5); the file is not renamed, so
  `config/i18n-catalog-policy.json` and `CLAUDE.md` stay true;
- `n/utils/broadcast-result-parser.ts` (NEW): `BroadcastResultParser`, implementing
  `BroadcastResultReader`, `constructor(private readonly events: BroadcastEventReader)`; module
  constants `document_error` and `^[\w.-]{1,64}$` (`u` flag); `parse(text)`, private `resultOf`,
  `refusalOf` (in the exact destructuring form of architecture §4.4), `token`;
- `n/utils/broadcast-event-client.ts` (MODIFY): `STREAM_PATH` and `address()` leave; state adds
  the cursor as `''`; `connect()` builds `new window.EventSource(address.resolve(cursor))` with no
  init and wires `onopen` (attempt to 0), an expression-bodied `onerror` calling
  `recover(source)`, a `complete` listener that only calls `source.close()`, and a `next`
  listener calling `accept(source, frame)`; private `accept`, `deliver`, `remember` (unchanged),
  and `recover`, which in this story keeps today's rule (return unless `readyState` is `CLOSED`,
  then schedule the jittered reopen) and calls no `close()`;
- `n/hooks/use-broadcast-events.ts` (MODIFY): builds `BroadcastEventParser`,
  `BroadcastSubscriptionUrl({ base, type: events.type })`, `BroadcastResultParser(events)`, the
  `refuse` arrow, which calls `report('app-shell:notifications-subscription', signal)` with
  `signal = new BroadcastRefusalSignal(refusal)`, and opens the client;
- `src/routes/types/shell-slot.ts` (MODIFY): one `ShellChunkSource` member,
  `'app-shell:notifications-subscription'`;
- `tests/builders/broadcast-event.ts` (MODIFY): `buildBroadcastPosition`, `buildBroadcastResult`,
  `buildBroadcastReplay`, `buildBroadcastValidationError`, `buildBroadcastDocumentError`, each
  with an `overrides` object (architecture §7.2); `buildBroadcastEvent` stays;
- tests: `tests/unit/n/utils/broadcast-event-parser.test.ts` (MODIFY: every case on the head is
  kept and hands the envelope in as a value; with #402 its four `data.values` cases become
  U-EVT-8 to 11),
  `tests/unit/n/utils/broadcast-result-parser.test.ts` (NEW),
  `tests/unit/n/utils/broadcast-event-client.test.ts` (REWRITE),
  `tests/unit/n/hooks/use-broadcast-events.test.tsx` (MODIFY),
  `tests/unit/n/components/notifications-shell-slot.test.tsx` (MODIFY `:142-184`),
  `tests/integration/n/broadcast-events.integration.test.tsx` (MODIFY: every case through the
  hook, none through `new BroadcastEventClient(…)`; with #402 its `data.values` case becomes
  I-10 on `open()` and `next` blocks).

**Tests:** U-EVT-1 to U-EVT-7, and with #402 U-EVT-8 to U-EVT-11; U-RES-1 to U-RES-14; U-CLI-1 to
U-CLI-29 and U-CLI-32 (U-CLI-24 for the 503 and the cut; U-CLI-30, 31 and 33 belong to Story 1.6);
U-HOOK-1 to U-HOOK-9; U-SLOT; I-1, I-2, I-3, I-5 to I-9, with #402 I-10, and I-4 in this story's
shorter form (below). Client cases run on Jest fake timers with `Math.random` at 0, build the
client from the three real collaborators, call `open()` before any block, and use only the fault
sequences of architecture §7.1.

**Gates:** coverage 100 % in both roots (the integration root now imports all seven logic files
and must reach every branch and function of each; with #402 only I-10 reaches both outcomes of
each condition in `valuesOf` there), mutation `break` = 100 against the kill table of
architecture §7.5 (U-CLI-8 step 1 is the only killer of `>` to `>=` in `remember`; in this
story's form of `recover`, U-CLI-16 and U-CLI-17 kill the two outcomes of its `!== CLOSED` guard;
the isolated loads of U-RES and U-EVT score their module literals; with #402 the `valuesOf` rows
are killed by U-EVT-8, 9 and 11), `make lint-metrics` (architecture §4.8: client 9 functions and
4 closures, `connect` at most 10 LLOC with the expression-bodied `onerror`; result parser 5
functions, `resultOf` at most 3 exits; envelope parser with #402 4 functions and 2 closures,
`eventOf` at Halstead volume 702 of 1 000, as measured again in step 0; if a count is exceeded,
the pre-agreed levers of §4.8 apply, never a threshold),
`make lint-eslint` (TB-1 shape by shape, §5; `interface` only; no cast in new code, destructured
members typed by annotation), `make lint-deps` (no `utils/` file value-imports a sibling;
`no-circular` with `tsPreCompilationDeps` holds because `broadcast-subscription.ts` imports from
`broadcast-event.ts` only), the `notifications-shell` heavy-edge test of
`performance-serving.test.ts`, `make lint-dup`, NFR-7 (no i18n key), NFR-12 (no CSP file), NFR-13
(no dependency), NFR-8 and NFR-10 (no component).

**Suggested order inside the story.** The story stays one commit (architecture §14: the reader's
entry, the client and their four test files change meaning together), but the work inside it runs
test-first in this order, each step run with Jest at `--maxWorkers=2` on its own files:

1. the types (`broadcast-event.ts`, `broadcast-subscription.ts`) and `BroadcastEventParser`'s value
   entry, with U-EVT-1 to 7 and, with #402, U-EVT-8 to 11;
2. `BroadcastResultParser`, with U-RES-1 to 14 and the new builders of architecture §7.2;
3. the client, with U-CLI-1 to 29 and U-CLI-32;
4. the hook, the `ShellChunkSource` member, U-HOOK-1 to 9 and U-SLOT;
5. the integration cases I-1 to I-9 (I-4 in its shorter form) and, with #402, I-10;
6. commit only when all of them, `make lint` and both coverage roots are green.

**Acceptance Criteria:**

_Request (FR-1 to FR-4, FR-15, FR-17)._

**Given** the setting `https://notify.example` and the slot mounted
**When** the hook opens the stream
**Then** exactly one `EventSource` is constructed on `https://notify.example/api/graphql` with
`types` `['crm.broadcast']` and no `lastEventId` (U-HOOK-2, U-CLI-1), with no init so
`withCredentials` is `false`, on the first source and on every reopened one (U-CLI-2).

**Given** no `notificationEventsUrl`, or a value that is not an absolute http(s) URL
**When** the slot mounts
**Then** no `EventSource` is constructed (U-HOOK-1, I-1) and the badge and history behave as today
(U-SLOT).

**Given** the source tree after this story
**When** `git grep -n '/api/events' -- src` runs
**Then** it prints nothing, and no test constructs or asserts a URL whose path is not
`/api/graphql`.

_Reading (FR-5 to FR-8)._

**Given** an open source and a subscription result built by `buildBroadcastResult` with code
`new_version`
**When** it is dispatched as `next`
**Then** `receive` gets exactly one draft of kind `success`, key
`notification_center.broadcast.new_version`, created at the envelope's `occurredAt` (U-CLI-3,
U-RES-1, U-EVT-1), the shell slot's badge goes from 1 to 2 and, with a saved outcome, to 3
(U-SLOT), and members of the envelope's `data` other than `code` and `values` (a `text`, a
foreign `messageKey`) appear nowhere in the returned event (U-EVT-4), so no envelope text reaches
the DOM except the validated `data.values` strings #402 interpolates into the catalog key.

**Given** with #402 an envelope whose `data.values` is a plain object of strings, an empty
object, absent, and each wrong shape of architecture §7.3 (`null`, a string, a number, a list of
strings, an object with a number, an object or a `null` member)
**When** it is parsed through the value entry
**Then** the strings become `messageValues` items in the object's own order, an empty object gives
an empty item list, an absent member leaves no `messageValues` property, and each wrong shape
keeps the event with no `messageValues` property (U-EVT-8 to U-EVT-11)
**And** through the hook and the real repository, one result with one string value and four with
a wrong shape are all recorded, only the first with that value as its one `messageValues` item
(I-10).

**Given** each drop case of FR-6 and FR-7 (unknown code, prototype key, foreign envelope type with
`data.events.type` `crm.broadcast`, bad id, each bad `occurredAt`, text that is not JSON, JSON
that is not an object, each missing member of U-RES-5, an envelope sent as a JSON string)
**When** it is dispatched
**Then** nothing is handed over, nothing is thrown out of the listener, the source stays open and
no console line is written (U-CLI-4, U-RES-3 to U-RES-6, U-EVT-2, U-EVT-5, U-EVT-6)
**And** `+00:00` and `.123Z` instants and extra `data` members are accepted (U-EVT-3, U-EVT-4).

**Given** a valid result dispatched under the SSE name `crm.broadcast` or as an unnamed `message`
**When** it arrives
**Then** nothing is handed over (U-CLI-5; this is the single test allowed to dispatch
`crm.broadcast`, FR-19).

**Given** two results at positions `7` and `8` with one envelope id, and two results at one
position with two envelope ids
**When** they arrive
**Then** the first pair is handed over once and the second pair twice (U-CLI-6, U-CLI-7: the key
is the envelope id, never `data.events.id`).

**Given** envelope ids 1 to 500, then id 1 again
**When** they arrive
**Then** `receive` is called 500 times; then id 501 and id 1 again make it 502, and id 501 again
does not (U-CLI-8, both steps)
**And** a dropped envelope does not block a valid one with the same id (U-CLI-9), and a rejected
write does not let the same id in again (U-HOOK-4).

_Error results and `complete` (FR-9 to FR-11)._

**Given** an open source
**When** `buildBroadcastValidationError()` arrives as `next`
**Then** nothing is handed over, `closes` is 1, no new source is constructed, no timer is pending
(`jest.getTimerCount() === 0`), and `refuse` is called once (U-CLI-10)
**And** through the hook, `report` is called exactly once with
`'app-shell:notifications-subscription'` and a `BroadcastRefusalSignal` whose message is the exact
text of architecture §6, containing neither the Faker error message nor any event data (U-HOOK-5,
U-RES-8, U-RES-13, I-7).

**Given** a document error, and an error whose code, property path or violation falls outside the
token bound
**When** it arrives
**Then** the refusal reads `document_error` with two `undefined` members, or leaves the unbounded
value out (U-RES-9, U-RES-11, U-RES-12, I-8).

**Given** an error result followed by `complete` in one body
**When** both are dispatched
**Then** `refuse` is called once and `closes` stays 1, because the fake runs nothing after close
(U-CLI-13).

**Given** a partial result (a non-empty `errors` beside a valid `data.events`), and `errors: []`
beside a valid result
**When** each arrives
**Then** the draft is handed over, the source stays open and `refuse` is not called (U-CLI-11,
U-RES-2, U-RES-10)
**And** a non-empty `errors` with `events: null` or with `data: {}` is a refusal (U-RES-14), while
`errors: 'x'` (and each value of U-RES-7) beside a valid `events` hands over nothing, keeps the
source open and calls no `refuse` (U-CLI-12).

**Given** an open source
**When** `complete()` arrives, and separately `emit('complete', '{"data":')`
**Then** `closes` is 1, nothing is handed over or thrown, no new source and no timer exist
(U-CLI-14, U-CLI-27), and calling stop afterwards throws nothing and reopens nothing (U-CLI-15).

_Retry with today's rule, cursor and resume (FR-3, FR-12 first half, FR-13, FR-14)._

**Given** an open source
**When** it is cut (`fail(CONNECTING)`)
**Then** `closes` is 0, no new source and no timer appear within 60 s (U-CLI-16).

**Given** seven sources in a row that get `fail(CLOSED)` with no `open()`
**When** each backoff elapses
**Then** the reopens come after exactly 500, 1 000, 2 000, 4 000, 8 000, 15 000 and 15 000 ms, with
no new source at `delay − 1` ms
**And** an eighth source that gets `open()`, `fail(CONNECTING)`, `fail(CLOSED)` reopens after
500 ms again (U-CLI-17); `Math.random` at 0.5 gives 750 ms and at 0.998 gives 999 ms (U-CLI-18);
one `CLOSED` error leaves exactly one timer and one new source (U-CLI-19); an open stream failed
outright with `open()`, `fail(CLOSED)` is reopened (U-CLI-32).

**Given** `open()`, a result at `id: 41`, a dropped block at `id: 42`, `fail(CONNECTING)`,
`fail(CLOSED)`
**When** the backoff elapses
**Then** the reopened URL's `variables` carry `lastEventId` `'42'`, and after another
`fail(CLOSED)` the next one carries `'42'` again (U-CLI-20)
**And** after an empty or non-decimal `id:` line no `lastEventId` is sent (U-CLI-21), and through
the hook a reopen after no id, after `18446744073709551615` and after one above it sends no key,
the maximum and no key respectively (I-5).

**Given** envelope B recorded and a reopen, or a browser reconnect of the same source
(`fail(CONNECTING)`, `open()`)
**When** B's envelope id is replayed at a position above the cursor (`buildBroadcastReplay`) and a
new envelope follows
**Then** only the new envelope is handed over (U-CLI-22, U-CLI-28, I-6), and a second client
hands over an id the first one saw (U-CLI-23).

**Given** a 503 and a cut
**When** each is handled
**Then** `refuse` and `report` are not called (U-CLI-24, U-HOOK-6).

**Given** the hook through the integration root (I-4, shorter form)
**When** a source gets `open()` and a result at position `p` (recorded), then `fail(CONNECTING)`
(nothing), then `fail(CLOSED)`
**Then** one new source appears after 500 ms with `lastEventId` `p`; this reaches both outcomes of
`recover` in the integration root.

_Stop and lifecycle (FR-16)._

**Given** a pending backoff timer, and separately an open source, and separately a reopened source
**When** stop runs
**Then** the timer is cleared and nothing is constructed afterwards (U-CLI-25), the open source is
closed (U-CLI-26), and the closed source is `FakeEventSource.last()`, not the first (U-CLI-29).

**Given** a mounted hook
**When** it receives a new `report`, unmounts, or re-renders with the same `report`
**Then** the two sources' `closes` read `[1, 0]` (U-HOOK-7), the source is closed (U-HOOK-8), and
`FakeEventSource.opened` stays at 1 (U-HOOK-9).

_Mixed stream through the real repository (FR-5 to FR-9)._

**Given** the hook, the setting and the real in-memory repository
**When** the I-3 list arrives (a repeated envelope id; text that is not JSON; a foreign type; an
empty id; `data: null`; a day that does not exist; an `occurredAt` that is no date;
`errors: 'x'`; `errors: []` beside a valid result; a partial result; the window boundary of
U-CLI-8, both steps)
**Then** only the valid, new envelopes are recorded as unread (I-3), a result is added and a failed
write is reported (I-2), and `complete` closes with nothing recorded or reopened (I-9).

_Invariants._

**Given** the pull-request head after this story, every diff below taken against the `origin/main`
the branch was rebased onto in step 0
**When** `git diff --stat origin/main -- src/modules/user/features/notifications/components`,
`git diff origin/main -- package.json bun.lock config/security-headers.json` and
`git diff origin/main -- src/config/runtime/app-config-schema.ts` run
**Then** each prints nothing (KPI-12, NFR-12, NFR-13, NFR-17)
**And** the diff adds no `//` or `/*` line under `src/` (NFR-6) and no i18n key (NFR-7)
**And** `git grep -nE "emit\('crm\.broadcast'" -- tests` prints only lines of
`broadcast-event-client.test.ts` inside U-CLI-5 (FR-19).

### Story 1.6: Take over a failed browser reconnect with the jittered backoff

As a user with several tabs open while notification-service cannot be reached,
I want my page to let the browser make only the one reconnect that follows a cut, and to retry
everything else itself with a growing, jittered delay,
So that my tabs do not hammer an unreachable node at a fixed cadence and the bell resumes from the
last position it saw.

**Dependency:** Dependent on Story 1.5.

**Requirements:** FR-12, FR-13 (take-over reopens), FR-3 (the take-over passes the cursor),
NFR-15; AD-2, AD-3; architecture §3.4, §4.6.

**Files:**

- `n/utils/broadcast-event-client.ts` (MODIFY): an `opened` field starting `false`; `onopen` also
  sets it to `true`; `recover(source)` reads "the browser keeps this retry" as `opened` and
  `readyState !== CLOSED`, clears `opened`, returns when the browser keeps it, and otherwise calls
  `source.close()` before scheduling the jittered reopen; `connect()` does not reset the flag;
- `tests/unit/n/utils/broadcast-event-client.test.ts` (MODIFY): add U-CLI-30, U-CLI-31, U-CLI-33;
  extend U-CLI-24 with a take-over;
- `tests/integration/n/broadcast-events.integration.test.tsx` (MODIFY): I-4 in its full form.

**Tests:** U-CLI-30, U-CLI-31, U-CLI-33, U-CLI-24 (extended), I-4. Every test Story 1.5 added
stays unchanged and green, except U-CLI-29, whose assertion this story rewrites (see below).

**Code facts (2026-12-01+):** `recover` now calls `source.close()` on a source that is already
`CLOSED` after a 503, and the fake counts every `close()`. U-CLI-29 therefore asserts that stop
leaves the first source's `closes` as it was and closes the last source once, not the literal
`[0, 1]` that Story 1.5 first wrote.

**Gates:** coverage 100 % in both roots (I-4 reaches both outcomes of both conditions in
`recover`), mutation (architecture §7.5: `opened = false` field to `true` by U-CLI-31;
`opened = true` in `onopen` to `false` by U-CLI-16; `opened = false` in `recover` to `true` by
U-CLI-30; the `&&` to `||` by U-CLI-31; the statement `source.close()` by U-CLI-30; `!== CLOSED`
to `true` by U-CLI-32 only), `make lint-metrics` (architecture §4.8: client still 9 functions and
4 closures, `recover` 7 LLOC, cyclomatic 4, `connect` at most 10 LLOC), NFR-16 (no
`AbortSignal.any`/`timeout`).

**Acceptance Criteria:**

**Given** `open()`, a result at position `p` and `fail(CONNECTING)`
**When** a second `fail(CONNECTING)` arrives with no `open()` in between
**Then** `closes` is 1, `readyState` is `CLOSED`, one timer is pending, no new source exists at
499 ms and exactly one exists at 500 ms, and its `variables` hold `lastEventId` `p` (U-CLI-30).

**Given** a new source that has never opened
**When** it gets `fail(CONNECTING)`
**Then** it is closed and reopened after 500 ms with no `lastEventId`, and the same on the reopened
source after 1 000 ms (U-CLI-31: an unreachable service from the start follows FR-13's delays).

**Given** the reopened source of U-CLI-30
**When** it gets `open()` and then `fail(CONNECTING)`
**Then** `closes` is 0 on it, no timer is pending and no new source appears within 60 s (U-CLI-33:
after a take-over, a cut is the browser's again)
**And** the attempt counter was reset by that `open()`, so a later `CLOSED` waits 500 ms.

**Given** a take-over (a cut and a failed browser reconnect)
**When** it is handled
**Then** `refuse` is not called (U-CLI-24, extended).

**Given** the hook through the integration root (I-4, full form)
**When** a source gets `open()` and a result at `p` (recorded), `fail(CONNECTING)` (nothing),
`open()` and `fail(CONNECTING)` (again nothing), `fail(CONNECTING)` with no `open()` (closed; one
new source after 500 ms with `lastEventId` `p`), and the new source gets `fail(CLOSED)`
**Then** the next source appears after 1 000 ms, again with `p`.

**Given** every U-CLI case of Story 1.5
**When** the suite runs after this story
**Then** each passes unchanged (U-CLI-16: a cut of an open stream is still the browser's; U-CLI-17:
the 503 delay table and the reset are unchanged).

## Epic 2: The GraphQL-only boundary is proven in a browser and guarded in CI

Reviewers and the owner get binding evidence for AC2: a tooling test turns FR-17's greps into a
red CI check, and a mocked Playwright spec shows one GraphQL GET in each desktop engine. Both
build on Epic 1's switch and need nothing from Epic 3.

### Story 2.1: Guard the GraphQL-only boundary with a tooling test

As the owner who ruled "GraphQL only",
I want CI to fail whenever the CRM source names the REST event stream, adds a second `/api/`
route to the notifications feature, or uses a `WebSocket` there,
So that #408 task 3 or any later change cannot quietly add a REST inbox or a WebSocket path
without editing a reviewed test.

**Dependency:** Dependent on Story 1.5.

**Requirements:** FR-17 (source checks), FR-20 (the README carries no `/api/events`, enforced by
assertion 1), NFR-5, NFR-18; AD-16; architecture §7.3 (T-GQL).

**Files:** `tests/unit/tooling/notification-graphql-only.test.ts` (NEW).

**Tests:** T-GQL, three assertions, each with its own file set:

1. every tracked file under `src`, Markdown included: no file contains `/api/events`;
2. the tracked files under `src/modules/user/features/notifications`, `*.ts` and `*.tsx` only:
   exactly one string literal starts with `/api/`, and it is `/api/graphql`;
3. the same `*.ts` and `*.tsx` files: none contains `WebSocket`.

The files are listed by the rule the docs gate already follows (architecture §7.3, readiness
IR-5):

- with a `.git` entry at the repository root, through
  `git -c safe.directory=<root> ls-files -z -- <path>` run with `execFileSync` and `cwd: root`,
  with `root` resolved from the test file's own
  directory (the call is quoted in architecture §7.3). The `safe.directory` option is required:
  `make test-unit-all` runs Jest as root inside the dev container over a host-owned checkout, which
  git otherwise refuses as "dubious ownership" (`scripts/docs/repository-markdown.ts:23-24`,
  `scripts/docs/lint-docs.ts:33-34`). A failing git call throws and fails the test;
- without a `.git` entry (`make run-unit-tests-dind` copies the source with
  `--exclude="./.git"`, `Makefile:1094-1112`), by walking the same path on disk, as
  `scripts/docs/repository-markdown.ts:10-21` does.

**Gates:** the `unit testing` check (the test runs in the unit root and reads files as text, so it
is one of the `tests/unit/tooling` meta-tests that `jest.mutation.config.ts` excludes), console
gate, `jest/expect-expect`, `jest/no-conditional-expect` (no `if` around an assertion; the file
set is filtered before asserting), `make lint-eslint` over the test.

**Acceptance Criteria:**

**Given** the two file sets T-GQL lists
**When** it runs, before any content assertion
**Then** it asserts that each set is non-empty and contains
`src/modules/user/features/notifications/utils/broadcast-event-client.ts`, and that the set of
assertion 1 also contains `src/modules/user/features/notifications/README.md`, so a wrong path, a
renamed folder or a listing that returned nothing fails by name instead of passing vacuously
**And** every git call passes `-c safe.directory=<root>`, a failing git call is not caught, and a
root without a `.git` entry is listed by walking the path.

**Given** the tree after Story 1.5
**When** T-GQL runs
**Then** all three assertions pass, and the three greps of PRD FR-17 print, respectively, nothing,
exactly one line whose literal is `/api/graphql`, and nothing.

**Given** a throw-away edit that adds `'/api/events/stream'` to any file under `src/` (Markdown
included), or a second `'/api/notifications'` literal to a `.ts` file of the feature, or the word
`WebSocket` to one
**When** T-GQL runs locally
**Then** the matching assertion fails and names the file (each failure is shown once during
implementation and the edit is reverted; no fixture is committed).

**Given** a README sentence under `n/` that says the CRM never calls the service's "WebSocket
route" (Story 3.2 adds one)
**When** T-GQL runs
**Then** assertion 3 is not affected, because assertions 2 and 3 leave Markdown out as FR-17's
greps do with `':!*.md'`.

### Story 2.2: Prove the subscription request and the bell in three browsers

As a reviewer of AC2,
I want a Playwright spec, run against the production build in Chromium, Firefox and WebKit, that
mocks one GraphQL-over-SSE answer and records every request the page makes,
So that the page is seen sending exactly one GraphQL GET of the right shape, raising the bell, and
never touching the REST stream, the WebSocket route or storage.

**Dependency:** Dependent on Story 1.5.

**Requirements:** FR-18, FR-17 (e2e request log), FR-5 (the badge and the history row in a
browser), NFR-11, NFR-12 (the real CSP, same origin); AD-13; architecture §8; PRD §9.

**Files:**

- `tests/e2e/n/broadcast-subscription.spec.ts` (NEW), outside `tests/e2e/mobile/`;
- `tests/e2e/utils/broadcast-subscription-stub.ts` (NEW): `stubBroadcastSubscription(page, body)`
  routes requests whose path is `/api/graphql` on the page origin, fulfills each with `200`,
  `content-type: text/event-stream`, `cache-control: no-cache` and the body, and returns a log of
  `{ method, url, headers }`; the handler has no branch (no `405`: an `EventSource` always sends
  `Accept: text/event-stream`, so such a branch could never run, readiness IR-7);
- `tests/builders/broadcast-event.ts` (MODIFY): `buildBroadcastStreamBody(blocks)` (the comment
  `:\n\n`, each block as `event:`, an optional `id:` and `data:`; `complete` as
  `event: complete\ndata:\n\n`).

**Tests:** e2e test 1 "subscribes through GraphQL only" and test 2 "a broadcast raises the bell and
persists nothing" (architecture §8). Setup per test: `watchNotificationFootprint(page)`, the
spec's own `page.on('request')` and `page.on('websocket')` logs, `overrideRuntimeConfig` with
`notificationEventsUrl` set to the page's own origin and `flags: {}`, the stub, then the signed-in
protected page reached as `bell-history.spec.ts` reaches it. Body: the comment, one subscription
result (`id: 1`, code `new_version`, a Faker `text` in the envelope's `data` and no `values`
member, so the spec is the same before and after #402), a validation error result, then
`complete`.

**Gates:** the `e2e testing` check in `chromium`, `firefox` and `webkit` with `retries: 0`;
`playwright/no-skipped-test` (with `disallowFixme`), `playwright/no-conditional-in-test`,
`playwright/no-wait-for-timeout`, `playwright/expect-expect`; the e2e console gate
(`tests/e2e/utils/fixtures.ts`) with no new `allowedConsoleErrors` entry;
`make check-e2e-route-coverage` (no row added: an existing route is exercised); NFR-8 and NFR-9
(no baseline, no budget touched). Local runs only with `--workers=1`, never in parallel with
another heavy tool.

**Acceptance Criteria:**

**Given** the stubbed signed-in protected page with the setting on the page's own origin
**When** the bell's badge reads `2`
**Then** the stub log holds exactly one request: method `GET`, path `/api/graphql`, an `Accept`
header containing `text/event-stream`, no `last-event-id` header (test 1)
**And** its parameter names are exactly `query` and `variables`, `query` equals the golden
document, and `JSON.parse(variables)` deep-equals `{ types: ['crm.broadcast'] }`.

**Given** the whole of test 1
**When** it ends
**Then** every data request to the page origin whose path starts with `/api/` has the path
`/api/graphql`, no request URL and no WebSocket URL contains `/api/events/`, and
`footprint.notificationRequests()` returns `[]`.

**Given** the same setup (test 2)
**When** the broadcast is delivered
**Then** the badge reads `2` and the bell's accessible description is `unreadDescription(2)`
(the helper in `tests/e2e/modules/user/features/settings/utils/settings-page.ts:228`), the
opened history shows the localized "new version" text in its first row, the envelope's Faker
`text` is nowhere on the page, and `footprint.notificationStorageWrites()` returns `[]`.

**Given** the stub helper
**When** it is read
**Then** its route handler has no conditional: every routed request gets the same `200` event
stream, and the page-side fact (the `Accept` header) is asserted in test 1; the service's own
`405` is the service's to test (PRD revision 4, FR-18).

**Given** the spec in all three desktop engines
**When** it runs in CI
**Then** it passes with no `waitForTimeout`, no conditional, no skip, no per-engine branch and no
console error reaching the gate; `resourceType()` is asserted only if the implementer saw the
same value in all three engines.

> Assumption (badge `2`, architecture §8 and §15 item 6; applied in PRD revision 4, readiness
> IR-1): the in-memory repository seeds one unread row
> (`in-memory-notification-repository.ts:9-16`), a fresh page already shows `1`
> (`bell-history.spec.ts:123`, `unreadDescription(1)` at `:124`), and the shell-slot unit test
> asserts 1 to 2. PRD revision 4 now reads `2` in FR-18, §9 and J1. Pull request #402 does not
> change the seed, so the count holds in both orders. No FR id changed.

The exit condition stays as the PRD fixed it.

> Assumption (exit condition, unchanged from PRD §9). If the implementer finds the spec flaky in
> an engine, or an engine logs a console error the gate cannot attribute, the spec is not deleted,
> skipped or wrapped in a conditional: the evidence is recorded and the question returns to the
> architecture stage through `correct-course`. Dropping the spec leaves AC2's e2e clause unmet,
> and the PR body then lists "AC2 (e2e part)" as remaining. If the local `ENV=dev` lane shows two
> identical requests (React `StrictMode`), test 1 uses the fallback pre-agreed in architecture §8;
> the production projects gate CI.

## Epic 3: Operators and contributors read one accurate record of the boundary

Operators and contributors find the GraphQL-only decision, its preconditions and the retry rule
in every document that describes the stream. ADR-004 comes first so that the runtime README edit
under `src/config/**` never sits in a tree without the ADR the drift gate asks for.

### Story 3.1: Record ADR-004, "Read notification-service through GraphQL only"

As a contributor planning #408 tasks 2 and 3,
I want the owner's ruling, the rejected transports and their evidence in the repository's
decision log,
So that nobody reopens "REST inbox or GraphQL" or "graphql-sse or `EventSource`" without
superseding a record.

**Dependency:** Dependent on Story 1.6, Story 2.1 (the ADR names the implemented retry rule and
links the guarding test).

**Requirements:** NFR-18 (ADR drift gate), FR-20 to FR-22 (the docs link to it); AD-14;
architecture §10; PRD §12 C9.

**Files:** `docs/adr/004-notification-service-graphql-only.md` (NEW), `docs/adr/README.md`
(MODIFY: one index row).

**Tests:** `make lint-adr`, `make lint-doc-links`, `make lint-doc-references`, markdownlint and
Prettier on both files.

**Gates:** `make lint-docs`, `make lint-md`, `make lint-prettier`; the ADR drift gate is satisfied
for the whole pull request by this file under `docs/adr/**`.

**Acceptance Criteria:**

**Given** the new ADR
**When** it is read
**Then** its title is `ADR-004: Read notification-service through GraphQL only`, its metadata
reads Status `Approved`, Deciders `[@kravalg](https://github.com/kravalg)` and Date `2026-12-01`,
and it carries every section `config/docs-policy.json` requires plus the template's "Pros and Cons
of the Options".

**Given** its sections
**When** they are read
**Then** _Context_ names the two ways into one service and the owner's ruling of 2026-12-01;
_Decision Drivers_ names one contract per service, no new runtime dependency, the browser's own
resume, and the five gates option B would trip (the ADR drift gate, the licence gate, the
production dependency scan, the bundle budgets, the `notifications-shell` heavy-edge test of
`performance-serving.test.ts`); _Considered Options_ lists A to D of architecture §3;
_Decision Outcome_ states GraphQL only, the subscription `events` over SSE with a native
`EventSource` in the GET form, inbox and catch-up by GraphQL when they land, the retry rule of
§3.4 in one sentence, and names `BroadcastSubscriptionUrl`, `BroadcastEventClient`,
`BroadcastRefusalSignal` and `tests/unit/tooling/notification-graphql-only.test.ts`.

**Given** _Negative Consequences_
**When** it is read
**Then** it lists the one unjittered browser reconnect after each cut, the invisible status of a
closed request (a 4xx reads as a 503), one stream per tab, and the `unknown` parameter of the
envelope parser with the reason of architecture §4.5.

**Given** `docs/adr/README.md`
**When** `make lint-adr` runs
**Then** the index lists ADR-004 and agrees with the directory, and every relative link of the ADR
(to #408, notification-service ADR 0021 and `docs/streaming-protocol.md`, this bundle) resolves
or is an absolute URL.

### Story 3.2: Describe the subscription in the notifications feature README

As a contributor working in the notifications feature,
I want its README to describe the GraphQL subscription, the dedupe rule, the two cursor carriers,
the retry split and the refusal path,
So that I can change the bell without reverse-engineering the protocol from the code.

**Dependency:** Dependent on Story 1.6, Story 3.1 (it describes the recorder and the take-over and
links ADR-004).

**Requirements:** FR-20; FR-17 (no `/api/events` text, already enforced by T-GQL); architecture
§9.1.

**Files:** `src/modules/user/features/notifications/README.md` (MODIFY: intro `:5-6`, Hooks
`:130-132` (`:141-143@402`) plus a new `useBroadcastRecorder` bullet after it, Broadcast events
`:136-140` (`:147-151@402`) and the "Delivery" bullet `:149-154` (`:164-169@402`), Chunks table
`:199` (`:214@402`); numbers at `59a3a299` and, after "`@402`", at #402's head `6d5fc5ab`; on the
rebased head each passage is found again by the text architecture §9.1 quotes). The "Contract"
bullet (`:142-148`, `:153-163@402`) is **not** edited: #402 rewrites it to add `data.values`, and
leaving it alone keeps the two changes off the same lines.

**Tests:** T-GQL assertion 1 (no `/api/events`), `make lint-md`, `make lint-docs`.

**Gates:** markdownlint (lines ≤ 100, fenced blocks with a language: the document is quoted in a
`text` block), Prettier, `make lint-doc-links`, `make lint-doc-references`, T-GQL.

**Acceptance Criteria:**

**Given** the README
**When** it is read
**Then** the intro says live broadcast events arrive "through its GraphQL subscription"; the
`useBroadcastEvents(report)` bullet says it opens the subscription `events` while the setting names
a service, records through `useBroadcastRecorder`, reports a refused subscription as
`app-shell:notifications-subscription` (a `BroadcastRefusalSignal`) and returns the settled count;
a new bullet describes `useBroadcastRecorder(report)`; and the Broadcast events section says the
CRM reads the service through GraphQL only (ADR-004, linked) and never calls its REST stream, its
WebSocket route or a REST inbox route.

**Given** the old "Delivery" bullet
**When** the section is read
**Then** it is replaced by the bullets Request, Reading, Dedupe, Resume, Retry, Refusal and
Credentials of architecture §9.1, among them: the constant document in a `text` block; dedupe by
the envelope id, never `data.events.id`; the service's sizing rule (SP:188) and why 500 ids
suffice, pointing to #408 task 3 for personal types; the browser's `Last-Event-ID` and the page's
`lastEventId` variable, the latter only for a decimal unsigned 64-bit integer; one browser
reconnect after a cut at its own unjittered delay and the page's backoff (1 s doubling to 30 s,
spread over its upper half) for everything else; an error result or `complete` closes and is never
resent; no credentials
**And** with #402 on the head, the Reading bullet adds that the envelope's own `data` is one level
further in, so the `data.values` of the Contract bullet arrive at `data.events.data.data.values`
**And** the Contract bullet reads exactly as on the rebased head.

**Given** the wording rule of architecture §9.1
**When** the bullets are read
**Then** "refusal" and "refused" name only an error result, and a 503 or another answer the
browser closed is called a retried failure, never a refusal.

**Given** the Chunks table and "The port this feature listens to"
**When** they are read
**Then** the `notifications-shell` row reads "slot, recorder, broadcast subscription, bell", and
the port section is unchanged.

**Given** the edited README
**When** `make lint-md`, `make lint-docs` and T-GQL run
**Then** all pass and the README contains no `/api/events` text.

### Story 3.3: Tell operators the route, the preconditions and the security facts

As an operator who sets `APP_CONFIG_NOTIFICATION_EVENTS_URL`,
I want the runtime README and `SECURITY.md` to say which route the CRM opens, what the named
service must provide, and why the stream carries no credentials,
So that I can upgrade without changing a value and diagnose a quiet bell.

**Dependency:** Dependent on Story 3.1 (both files link ADR-004, and the runtime README edit trips
the ADR drift gate, which ADR-004 answers).

**Requirements:** FR-21, FR-22, NFR-12, NFR-17, NFR-18; architecture §9.2, §9.3, §11.

**Files:** `src/config/runtime/README.md` (MODIFY: the `notificationEventsUrl` paragraph
`:100-107`; the settings table `:91` unchanged; #402 does not touch this file), `SECURITY.md`
(MODIFY: "How `connect-src` is derived" `:270-277`, `:272-279@402`; `:285`, `:287@402`
unchanged; on the rebased head the paragraph is found again by its heading).

**Tests:** `make lint-md`, `make lint-docs`, review against the sentences below; the
`security-headers-contract` tooling test stays green (it pins `SECURITY.md` documentation).

**Gates:** markdownlint, Prettier, `make lint-docs`, the ADR drift gate (CI, PR diff),
`make lint-security-headers` (no policy file touched), `make test-unit-all`
(`security-headers-contract.test.ts:235-247` reads `SECURITY.md` and requires every header key,
`'unsafe-inline'`, the three `make` targets and `config/security-headers.json` to stay named).

**Acceptance Criteria:**

**Given** the `notificationEventsUrl` paragraph
**When** it is read
**Then** it says each protected page keeps one server-sent-events stream open, the GraphQL
subscription `events` on `/api/graphql` of that origin, for broadcast events only; that the named
service must serve it (notification-service ADR 0021); that a service on another origin must list
the CRM's origin in `CORS_ALLOWED_ORIGINS`, and unset it sends no CORS header so the browser
cannot read the stream; that when either precondition fails the bell stays quiet, the page backs
off and the browser does not reveal which failed; and that the origin should be served over HTTP/2
because each tab holds one stream (at most six HTTP/1.1 connections per origin)
**And** the unchanged facts stay: no token, no user id, no cross-origin credentials; nothing
persisted; the entrypoint adds the origin to `connect-src`; no build-time default; a path prefix
is dropped; and the settings table still reads "none (no stream)".

**Given** `SECURITY.md`, "How `connect-src` is derived"
**When** it is read
**Then** it keeps the direct connection as a recorded exception until #408 task 2 and keeps
"authorizes no subscriber", and adds that the connection is the GraphQL subscription `events` on
`/api/graphql` and the CRM calls no REST or WebSocket route of the service (ADR-004); that neither
the first GET nor a browser reconnect carrying `Last-Event-ID` is preflighted, because an
`EventSource` request does not set the Fetch unsafe-request flag, and the service's preflight
answer allows the header for a listed origin all the same; and that the service sends no
`Access-Control-Allow-Credentials`, which is why `withCredentials` stays off.

**Given** with #402 on the head, the same paragraph's sentence that the CRM "shows no text an
event carries" (`:276`, `:278@402`)
**When** this edit rewrites the sentences around it
**Then** the clause ends with "except the string values a catalog key interpolates, which must not
carry personal data (feature README, 'Broadcast events')", stating what #402 already ships and
what NFR-11 says, with no policy change (architecture §9.3); if #402 corrected the sentence before
it merged, nothing is added.

**Given** both files
**When** `make lint-md`, `make lint-docs` and `make lint-security-headers` run
**Then** all pass, no stated policy changes, and `config/security-headers.json`, `serve.json` and
`scripts/security-headers.js` are untouched.

### Story 3.4: Correct the architecture skill and re-check the remaining docs

As an AI agent or contributor that reads the architecture skill before placing code,
I want it to call notification-service a Rust service that the CRM reads through the GraphQL
subscription, and every other document checked for a stale route,
So that no agent re-introduces the REST stream or a Go assumption from stale guidance.

**Dependency:** Dependent on Story 1.5 (the skill must describe the transport that exists).

**Requirements:** FR-23, FR-24; architecture §9.4, §9.6.

**Files:** `.claude/skills/architecture/SKILL.md` (MODIFY `:276-278` and `:287-288`; the
`webhook-service` and `analytics-service` lines are not touched). Re-checked, not changed:
`CLAUDE.md`, `AGENTS.md`, `.env.example`, `docs/feature-flags.md`,
`scripts/render-security-headers.js`, `src/modules/user/README.md`,
`.github/copilot-instructions.md`.

**Tests:** the two greps of PRD FR-24; markdownlint and Prettier on the skill.

**Gates:** markdownlint, Prettier, `make lint-docs` (`.claude` is one of the `docs.roots` of
`config/docs-policy.json`, so the skill's links and documented commands are gated).

**Acceptance Criteria:**

**Given** the skill's "Backend Microservices" list
**When** it is read
**Then** it reads "**notification-service** (Rust) — real-time event delivery; the CRM reads it
through the GraphQL subscription `events` over SSE.", without "Golang" and without the unverified
"emails, alerting"
**And** the exception paragraph names "the notification broadcast subscription: the GraphQL
subscription `events` over SSE on `/api/graphql` of the origin `notificationEventsUrl` names".

**Given** the pull-request head
**When** these greps run

```bash
git grep -nE "/api/events|events/stream|events/ws" -- CLAUDE.md AGENTS.md .env.example \
  docs/feature-flags.md scripts/render-security-headers.js .claude/skills \
  .github/copilot-instructions.md
git grep -n "notification-service.*Golang" -- .claude/skills
```

**Then** each prints nothing; any line found is fixed in this story (PRD §6.4, decision 6).

**Given** `scripts/render-security-headers.js:6-9` and the `CLAUDE.md`, `AGENTS.md`,
`.env.example` and `docs/feature-flags.md` lines PRD §6.4 decision 6 lists
**When** they are re-read
**Then** each still names an origin, a setting or "broadcast events", never a route or a protocol,
and stays unchanged.

## Pull-request obligations

Not a story (no code), but the finish stage checks them on the head that carries Stories 1.1 to
3.4:

- the body says **"Refs #408"**, never "Closes #408", and lists AC1, AC4, AC5 and AC6 and #408
  tasks 2 to 5 as remaining (PRD §6.2, §8.4);
- it states the three deviations from the issue text: the browser keeps the one reconnect after a
  cut (PRD §6.4 decision 7); the browser-side resume rests on the `EventSource` contract and the
  service's own test, to be observed by tasks 4 and 5 (PRD §8.1); and a closed request's status is
  hidden from the page, so a 4xx problem is retried with the backoff, against protocol rule 4,
  while NFR-14 keeps the page from causing one (architecture §3.3 option D, ADR-004);
- if Story 2.2 was dropped through `correct-course`, it lists "AC2 (e2e part)" as remaining;
- it gives the bundle-size report of the `notifications-shell` chunk (architecture §12; the growth
  was not measured in planning) and keeps every threshold, ratchet and allowlist unchanged.

## Final validation

**FR coverage.** Every FR-1 to FR-24 appears in at least one story's **Requirements** line and is
exercised by its acceptance criteria; the map below shows where.

**Architecture compliance.** No starter template applies. Every class, file and type the
architecture names (§4.1, §5) is created by the first story that needs it: the URL class and its
types in 1.1, the signal and `BroadcastRefusal` in 1.2, the recorder and `BroadcastRecorder` in
1.3, the result parser, the remaining types and the `ShellChunkSource` member in 1.5. No file is
created "for later".

**Story quality.** Each story names its FRs, files, tests (by the architecture's ids), gates and
dependency, and carries Given/When/Then criteria including its tests. Story 1.5 is the largest; it
cannot shrink further because the envelope parser's entry, the client and their four test files
change meaning together (architecture §14), but the URL, the signal, the recorder and the fake
were moved out of it, and its "Suggested order inside the story" runs its work test-first in five
steps before the one commit.

**Sequencing with pull request #402.** Every story is written for a head that carries #402
(AD-18); the items marked "with #402" are the only ones that change if the owner holds it, and the
Overview says how.

**Dependencies.** No story depends on a later one. Within Epic 1, each story builds only on
earlier ones; Epic 2 needs Epic 1 only; Epic 3 needs Epics 1 and 2 only (ADR-004 links T-GQL).
Every story leaves the unit, integration and lint gates green.

**Epic independence.** Epic 1 delivers the complete user-facing behaviour alone. Epic 2 adds
evidence without changing behaviour. Epic 3 changes documents only.

## FR coverage map (story level)

| FR    | Stories                       | Main evidence                                            |
| ----- | ----------------------------- | -------------------------------------------------------- |
| FR-1  | 1.1, 1.5, 2.2                 | U-URL-1, 2, 5, 9; U-CLI-2; U-HOOK-2; e2e test 1          |
| FR-2  | 1.1, 1.5, 2.2                 | U-URL-3, 4; U-CLI-1; U-EVT-7; U-HOOK-2; e2e test 1       |
| FR-3  | 1.1, 1.5, 1.6                 | U-URL-6, 7, 8; U-CLI-20, 21, 30, 31; I-4, I-5            |
| FR-4  | 1.1, 1.5                      | U-URL-9; U-CLI-1, 2                                      |
| FR-5  | 1.3, 1.5, 2.2                 | U-REC-1; U-EVT-1, 4, 8, 9; U-CLI-3; U-SLOT; I-2, 10; e2e |
| FR-6  | 1.5                           | U-EVT-2, 3, 4, 6, 10, 11; U-CLI-4; I-3, I-10             |
| FR-7  | 1.5                           | U-RES-3 to 6; U-EVT-5; U-CLI-4, 5; I-3                   |
| FR-8  | 1.5                           | U-CLI-6 to 9, 28; U-HOOK-4; I-3                          |
| FR-9  | 1.5                           | U-RES-2, 7, 10, 14; U-CLI-10, 11, 12; I-3, I-7           |
| FR-10 | 1.2, 1.5, 1.6                 | U-ERR-1 to 3; U-RES-8 to 13; U-CLI-13, 24; U-HOOK-5, 6   |
| FR-11 | 1.4, 1.5                      | U-FAKE-2 to 4; U-CLI-14, 15, 27; I-9                     |
| FR-12 | 1.5, 1.6                      | U-CLI-16, 17, 28, 30, 31, 33; I-4                        |
| FR-13 | 1.5, 1.6                      | U-CLI-17, 18, 19, 31, 32; I-4                            |
| FR-14 | 1.5                           | U-CLI-22, 23; I-6                                        |
| FR-15 | 1.5                           | U-HOOK-1; U-SLOT; I-1                                    |
| FR-16 | 1.3, 1.5                      | U-REC-3, 4; U-CLI-25, 26, 29; U-HOOK-7, 8, 9             |
| FR-17 | 1.5, 2.1, 2.2                 | the `/api/events` grep; T-GQL; e2e test 1                |
| FR-18 | 2.2                           | e2e tests 1 and 2 in three engines                       |
| FR-19 | 1.1, 1.4, 1.5, 2.2            | U-FAKE-1 to 9; isolated loads; §7.2 builders             |
| FR-20 | 2.1, 3.2                      | T-GQL assertion 1; `make lint-md`, `make lint-docs`      |
| FR-21 | 3.3                           | the runtime README paragraph; docs gates                 |
| FR-22 | 3.3                           | `SECURITY.md` section; docs gates                        |
| FR-23 | 3.4                           | the skill text; the second FR-24 grep                    |
| FR-24 | 3.4                           | the two FR-24 greps                                      |
| ADR   | 3.1                           | `make lint-adr`; the ADR drift gate (NFR-18)             |
| NFRs  | every story (Gates, DoD list) | see the NFR map below                                    |

**NFR map.** NFR-1, NFR-2, NFR-5, NFR-6: every code story (1.1 to 1.6) and the DoD. NFR-3: 1.1,
1.2, 1.3, 1.5, 1.6 (each with the measured budget of architecture §4.8). NFR-4: 1.5. NFR-7: 1.5.
NFR-8, NFR-9: 1.3, 1.4, 1.5, 2.2. NFR-10: 1.3, 1.5 (KPI-12 diff). NFR-11: 1.2, 2.2.
NFR-12: 1.5, 2.2, 3.3. NFR-13: 1.1, 1.5. NFR-14: 1.1. NFR-15: 1.5, 1.6. NFR-16: 1.1, 1.6.
NFR-17: 1.5, 3.3. NFR-18: 1.4, 3.1 to 3.4 and the DoD.

## Assumptions of this stage

1. Story order differs from architecture §14 in two places: the fake rewrite is its own story with
   its consumers migrated (1.4), and T-GQL lands right after the switch (2.1), because at
   `59a3a299` the README does not name `/api/events` (Overview).
2. The switch is split into 1.5 (GraphQL with today's retry rule, wrapped in `recover`) and 1.6
   (the `opened` flag and the take-over); the intermediate tree regresses nothing against `main`,
   and squash merge keeps it off `main` (Overview).
3. In Story 1.5, `recover` calls no `close()`: on a `CLOSED` source the call would do nothing, and
   a statement whose removal no browser-faithful test can observe would be an equivalent mutant.
   Story 1.6 adds the call together with the `CONNECTING` take-over that makes it observable.
4. No UX design requirements exist; visual and accessibility invariants are carried as gates
   (UX Design Requirements).
5. The e2e badge reads `2`, not `1`, applying architecture §8 and §15 item 6 (Story 2.2).
   **Applied:** PRD revision 4 made the edit in FR-18, §9 and J1 (readiness IR-1).
6. The e2e exit condition and the `ENV=dev` fallback are the PRD's and the architecture's, unchanged
   (Story 2.2).
7. ADR-004 opens Epic 3 so no story leaves the runtime README edit without its ADR (Epic 3).
8. Pull-request body obligations are recorded as a checklist, not a story (Pull-request
   obligations).
9. **New in revision 2 (IR-2, AD-18):** the stories are implemented after PR #402 merges, on a
   rebased head, starting with step 0; the "with #402" items drop out if the owner holds #402,
   and #402 then rebases onto the value entry (Overview).
10. **New in revision 2:** Story 1.4 also migrates #402's integration case onto the new fake
    drivers, because that case calls `send()`, which the rewrite removes (Story 1.4).
11. **New in revision 2 (IR-7):** the e2e stub has no `405` branch (Story 2.2).
12. **New in revision 2 (IR-5):** T-GQL lists files with `safe.directory`, falls back to a walk
    without `.git`, and refuses an empty or unexpected file set (Story 2.1).

**Next step.** Run step 0 when PR #402 merges, then implement the stories in order.

## Revision log

### Revision 3 (2026-12-01): implementation-readiness round 2

Round 2 passed with five minor findings; all five are applied here and none is declined.

- **IR2-1, `make lint-dup` over tests.** `.jscpd.json` scans `src` only and ignores test files, so
  Story 1.4 now names fake/self-test duplication as a review item and Story 2.1 drops
  `make lint-dup`; Story 1.5, which changes `src`, keeps it.
- **IR2-2, leftover `emit('crm.broadcast', …)`.** Story 1.5's invariants now require the grep to
  print only U-CLI-5 lines of the client test, mirroring Story 1.4's `send(` criterion.
- **IR2-3, traceability.** Story 1.5's Requirements line names the first half of FR-12, and the
  FR-10 row of the story-level map adds U-HOOK-6.
- **IR2-4, the 4xx deviation.** The pull-request obligations list it as the third deviation from
  the issue text, citing architecture §3.3 option D and ADR-004.
- **IR2-5, #402's other files.** The #402 table gains the panel, recorder hook and repository
  `record()` row, and Story 1.5's invariants say the KPI-12 diff is taken against the `origin/main`
  of step 0.

### Revision 2 (2026-12-01): implementation-readiness round 1

Each finding was checked against the code at `59a3a299` and against PR #402 at `6d5fc5ab` before
it was applied. All six that name this document are applied; none is declined.

- **IR-1 (major), the e2e badge.** Confirmed (`in-memory-notification-repository.ts:9-16` seeds an
  unread row; `bell-history.spec.ts:123` reads `1` on a fresh page). This document already
  asserted `2`; Story 2.2's assumption and assumption 5 now record that PRD revision 4 made the
  edit, the FR-18 line of the inventory says `2`, and the next step no longer hands the edit on.
- **IR-2 (major), open PR #402.** Confirmed with `gh pr diff 402`: it rewrites the parser
  (`valuesOf`), `types/notification-record.ts`, the README Contract bullet, the parser unit test
  and the broadcast integration test, and moves the `SECURITY.md` paragraph by two lines. Applied:
  the sequencing decision and step 0 in the Overview and Epic 1; FR-5, FR-6 and NFR-11 restated
  and AD-18 added in the inventory; in Story 1.4 the migration of #402's integration case; in
  Story 1.5 the parser kept line for line, U-EVT-4 reworded, U-EVT-8 to 11 and I-10, the
  `valuesOf` kills and the parser's measured budget; the `@402` anchors, the untouched Contract
  bullet and the Reading sentence in Story 3.2; the `@402` anchors and the `SECURITY.md` clause in
  Story 3.3; FR-5 and FR-6 in the story-level map. **Wider than the finding:** #402's integration
  case drives the fake with `send()`, which Story 1.4 removes, so 1.4 migrates it too.
- **IR-4 (minor), three wording slips.** (a) The UX assumption now says Stories 1.4 and 1.5 edit a
  component test and only 1.5 changes what it asserts. (b) Story 1.3's test line and criterion say
  the hook test passes with only the moved cases removed. (c) Story 1.5's gates name U-CLI-16 and
  U-CLI-17 as the killers of its own `recover` guard; the U-CLI-32 note stays in Story 1.6 only.
- **IR-5 (minor), T-GQL listing.** Confirmed (`scripts/docs/repository-markdown.ts:23-24`,
  `scripts/docs/lint-docs.ts:33-34`). Story 2.1 now requires `-c safe.directory=<root>`, non-empty
  file sets that contain the client file and, for assertion 1, the feature README, and, following
  architecture revision 3, the walk fallback when the root has no `.git` entry.
- **IR-7 (minor), the stub's `405` branch.** Confirmed: an `EventSource` always sends the header.
  The branch and its criterion are gone from Story 2.2; the criterion now pins a branch-free
  handler.
- **IR-9 (minor), Story 1.5 order.** Applied as "Suggested order inside the story"; no new split.
