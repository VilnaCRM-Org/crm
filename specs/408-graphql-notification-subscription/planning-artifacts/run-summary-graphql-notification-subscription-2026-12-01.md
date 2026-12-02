---
status: complete
workflowType: autonomous-planning
project_name: crm
date: 2026-12-01
feature: graphql-notification-subscription
issue: 408
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/408
inputDocuments:
  - specs/408-graphql-notification-subscription/planning-artifacts/research-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/brief-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/prd-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/architecture-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/epics-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/readiness-graphql-notification-subscription-2026-12-01.md
---

# Run summary: the broadcast bell over the notification-service GraphQL subscription

## Task framing

Owner decision of 2026-12-01: the CRM talks to notification-service through GraphQL only. Live
events arrive through the subscription `events` on `/api/graphql` (GraphQL over Server-Sent
Events, notification-service ADR 0021 and `docs/streaming-protocol.md`). The future inbox and
catch-up (notification-service #17, #18) will also be GraphQL queries and mutations. The CRM must
never call `/api/events/stream`, `/api/events/ws` or a REST inbox route.

Today the broadcast bell (`src/modules/user/features/notifications/`: `broadcast-event-client.ts`,
`broadcast-event-parser.ts`, `use-broadcast-events.ts`, `types/broadcast-event.ts`) opens a native
`EventSource` on `/api/events/stream?types=crm.broadcast`. Issue
[#408](https://github.com/VilnaCRM-Org/crm/issues/408) was rewritten the same day to carry the
decision.

**In scope:** #408 task 1 plus acceptance criteria AC2 and AC3. The broadcast client switches to
the GraphQL subscription:

- the request shape;
- reading `next` blocks, with the envelope at `data.events.data`;
- dedupe by the envelope id, never by `data.events.id` (the stream position);
- resume: the browser's `Last-Event-ID` on its own reconnect, the `lastEventId` variable when the
  page reopens;
- close on `complete`, never resend a request that got an error result, and retry a 503 or a cut
  stream with the existing jittered backoff;
- rewritten `FakeEventSource`-based tests;
- every doc that describes the REST route, including the architecture skill's wrong "Golang"
  label for the Rust service.

**Out of scope**, each fenced in PRD §6.2 and §8.4:

| #408 item          | Why it is out                                                      |
| ------------------ | ------------------------------------------------------------------ |
| Task 2             | points the setting at the API gateway; waits on api-gateway #17    |
| Task 3             | personal notifications, inbox, catch-up; waits on n-s #17 and #18  |
| Task 4             | a real notification-service container in `docker-compose.test.yml` |
| Task 5             | Playwright against that real container                             |
| AC1, AC4, AC5, AC6 | belong to tasks 2 to 5                                             |

The pull request says **"Refs #408"**, never "Closes #408".

This bundle is planning only. It writes no production code. Nothing was committed, pushed or
edited on GitHub, and no Jest, tsc, build, Playwright, Chromium or Docker run was made (machine
limits).

## Bundle

Directory:
`/home/dima/Desktop/crm-worktrees/408-graphql-subscription/specs/408-graphql-notification-subscription/planning-artifacts`,
in worktree `/home/dima/Desktop/crm-worktrees/408-graphql-subscription` on branch
`feat/408-graphql-notification-subscription` at `origin/main` `59a3a299`. File names follow the
repository convention `<type>-graphql-notification-subscription-2026-12-01.md`.

| Artifact     | File                     | Notes                           |
| ------------ | ------------------------ | ------------------------------- |
| Research     | [research-…][research]   |                                 |
| Brief        | [brief-…][brief]         |                                 |
| PRD          | [prd-…][prd]             | revision 4; 24 FR, 18 NFR       |
| Architecture | [architecture-…][arch]   | revision 3; AD-1 to AD-18       |
| Epics        | [epics-…][epics]         | revision 3; 3 epics, 12 stories |
| Readiness    | [readiness-…][readiness] | round 2, PASS                   |
| Run summary  | this file                |                                 |

Each `…` stands for `graphql-notification-subscription-2026-12-01.md`.

[research]: ./research-graphql-notification-subscription-2026-12-01.md
[brief]: ./brief-graphql-notification-subscription-2026-12-01.md
[prd]: ./prd-graphql-notification-subscription-2026-12-01.md
[arch]: ./architecture-graphql-notification-subscription-2026-12-01.md
[epics]: ./epics-graphql-notification-subscription-2026-12-01.md
[readiness]: ./readiness-graphql-notification-subscription-2026-12-01.md

## Subagent Execution Log

Artifacts are named by type; the files are listed under "Bundle". The architecture stage and its
fix pass ran on Fable at high effort, as the owner asked; every other stage ran on Opus at high
effort. The BMAD command column names the skill each subagent ran.

| Phase        | BMAD command                                 | Artifact        | Model      | OK  |
| ------------ | -------------------------------------------- | --------------- | ---------- | --- |
| Research     | analyst (scout)                              | scout: protocol | opus/high  | yes |
| Research     | analyst (scout)                              | scout: program  | opus/high  | yes |
| Research     | analyst (scout)                              | scout: CRM code | opus/high  | yes |
| Research     | analyst                                      | research        | opus/high  | yes |
| Brief        | create-brief                                 | brief           | opus/high  | yes |
| PRD          | create-prd                                   | prd             | opus/high  | yes |
| PRD          | validate-prd (protocol)                      | prd             | opus/high  | yes |
| PRD          | validate-prd (traceability)                  | prd             | opus/high  | yes |
| PRD          | edit-prd                                     | prd             | opus/high  | yes |
| Architecture | create-architecture                          | architecture    | fable/high | yes |
| Architecture | validate-architecture (protocol-correctness) | architecture    | opus/high  | yes |
| Architecture | validate-architecture (repo-gates)           | architecture    | opus/high  | yes |
| Architecture | validate-architecture (testability-mutation) | architecture    | opus/high  | yes |
| Architecture | create-architecture (revision)               | architecture    | fable/high | yes |
| Epics        | create-epics-stories                         | epics           | opus/high  | yes |
| Readiness    | implementation-readiness (round 1)           | readiness       | opus/high  | yes |
| Readiness    | fix brief (round 1)                          | brief           | opus/high  | yes |
| Readiness    | fix PRD (round 1)                            | prd             | opus/high  | yes |
| Readiness    | fix architecture (round 1)                   | architecture    | fable/high | yes |
| Readiness    | fix epics (round 1)                          | epics           | opus/high  | yes |
| Readiness    | implementation-readiness (round 2)           | readiness       | opus/high  | yes |

All 21 subagents reported success.

## Validation rounds

| Artifact     | Round                      | Result                                        |
| ------------ | -------------------------- | --------------------------------------------- |
| PRD          | `validate-prd`, two lenses | 32 findings; applied by `edit-prd` (rev. 3)   |
| Architecture | `validate-architecture`, 3 | 23 findings; revised on Fable high (rev. 2)   |
| Readiness    | round 1                    | **FAIL**: 9 findings, 2 blocking (majors)     |
| Correction   | round 1 fix pass           | brief, PRD rev. 4, arch. rev. 3, epics rev. 2 |
| Readiness    | round 2                    | **PASS**: 5 findings, 0 blocking (minors)     |
| Correction   | round 2 minors             | IR2-1 to IR2-5 applied in epics rev. 3        |

The architecture review ran three lenses: protocol correctness, repository gates, and testability
with mutation.

Round 1's two majors were IR-1 (the e2e badge reads `2`, not `1`, because the in-memory repository
seeds one unread row) and IR-2 (the still-open PR #402 edits four of the same files). Both are
fixed and verified in round 2.

## UX stage

**Not applicable.** No component, copy, state, focus order, announcement or visual changes: the
transport behind the bell changes and the bell looks and behaves the same (brief §4, PRD §6.3,
epics "UX Design Requirements"). Story 1.5 asserts that
`git diff --stat` on `notifications/components` against the rebased `origin/main` prints nothing
(KPI-12). Readiness §4 found UX aligned with no warning. Visual (NFR-8) and accessibility (NFR-10)
gates stay on the stories that touch rendering tests.

## Key decisions

| Id    | Decision                                                                                |
| ----- | --------------------------------------------------------------------------------------- |
| AD-1  | Transport: native `EventSource`, GET form; **no new runtime dependency**                |
| AD-2  | A cut of an open stream gets one browser reconnect; the page retries everything else    |
| AD-3  | The page closes a source whose browser reconnect failed and takes over with the backoff |
| AD-4  | One constant anonymous document, `{ id type data }`, no codegen                         |
| AD-6  | `BroadcastSubscriptionUrl` builds the request and admits only a u64 cursor              |
| AD-7  | `BroadcastResultParser` turns a `next` block into a refusal or an event                 |
| AD-10 | A refusal closes the source and is reported once as a bounded `BroadcastRefusalSignal`  |
| AD-13 | A narrow mocked Playwright spec is in scope (three desktop engines, badge `1` to `2`)   |
| AD-14 | ADR-004 "Read notification-service through GraphQL only", Deciders @kravalg, Approved   |
| AD-15 | CSP, schema, settings, compose file and `package.json` do not change                    |
| AD-16 | A tooling test (T-GQL) makes the GraphQL-only greps binding in CI                       |
| AD-18 | Built after PR #402 merges, on the rebased head; #402's `valuesOf` is kept as is        |

The mocked e2e decision (PRD §9) rests on existing harness pieces: `overrideRuntimeConfig` points
one document at the app's own origin (CSP `'self'`, no CORS), `page.route` fulfils a canned
`text/event-stream` body that ends with an error result and `complete`, so each engine sends exactly
one request; `notification-footprint.ts` is left unwidened because two specs assert it as `[]`, and
`docker-compose.test.yml` is untouched (task 4).

## Open questions, warnings and blockers

Each has a recorded default; none blocks implementation.

**Blockers:** none. Readiness round 2: 0 blockers, 0 majors.

**Sequencing (precondition, not a blocker):**

> Assumption: the change is implemented after PR #402 (`feat/settings-social-linking`, head
> `6d5fc5ab`, open and mergeable on 2026-12-01) merges, on a head rebased onto it. Step 0 of the
> epics rebases, re-measures the parser against the metrics caps and re-checks every line anchor
> in the four shared files. If the owner holds #402 instead, this change lands first and #402
> rebases onto the new envelope entry, with no PRD change. ADR-004 takes the next free number if
> `main` gains an ADR first.

**Open owner questions:**

- Whether to hold #402 or merge it first (default: merge #402 first, AD-18).
- ADR-004 status `Approved` without a separate review round (default; the owner can downgrade it to
  `Proposed`).

**Warnings carried into implementation:**

- **Protocol deviations the PR body must state.** The browser's one reconnect after a cut is
  unjittered (brief BR-6); the browser-side resume is evidenced by the standard and the fake, not
  by a run against the service; and because an `EventSource` hides the status, a 4xx problem is
  retried with the backoff, against protocol rule 4 (readiness IR2-4; NFR-14 keeps the page from
  causing one).
- **Mocked e2e exit condition.** If the spec flakes in an engine or an engine logs a console error
  the gate cannot attribute, it is never skipped or wrapped in a conditional: the evidence goes back
  through `correct-course`, and the PR body lists "AC2 (e2e part)" as remaining. The local
  `ENV=dev` lane may show two requests under React `StrictMode`; the pre-agreed fallback of
  architecture §8 applies there, and the production projects gate CI.
- **Unverified browser facts.** `resourceType()` is `eventsource` in Chromium but was not checked
  in Firefox or WebKit, so it is asserted only if all three agree. Chromium's 3 s reconnection
  time is from memory; nothing in the design depends on it.
- **Metrics.** The class split rests on measured prototypes, not on a run of `make lint-metrics`
  on the implementation; `BroadcastDuplicateGuard` is the agreed lever if a function count is
  exceeded (architecture §4.8).
- **Lint rules read, not run.** TB-1, the type-file cycle rule and the shell heavy-edge test were
  read from their selectors; `make lint-eslint` and `make lint-deps` on the implementation are the
  proof.

**Readiness round 2 minors (all five applied in epics revision 3; no re-run needed):**

| Id    | Fix                                                                                    |
| ----- | -------------------------------------------------------------------------------------- |
| IR2-1 | drop `make lint-dup` from test-only Stories 1.4 and 2.1 (jscpd scans `src` only)       |
| IR2-2 | add a grep invariant to Story 1.5: no stray `emit('crm.broadcast', …)` outside U-CLI-5 |
| IR2-3 | add FR-12 (first half) to Story 1.5's requirements; add U-HOOK-6 to the FR-10 row      |
| IR2-4 | add the hidden-4xx deviation to the pull-request obligations                           |
| IR2-5 | add #402's panel, recorder and repository edits to the epics' #402 table               |

## Outcome

**Readiness: PASS** at round 2 ("READY": 5 minor findings, 0 blockers, 0 majors). Every FR-1 to
FR-24 is traced to a story with testable criteria, every NFR-1 to NFR-18 is carried, every story
leaves the tree green, and the repository gates (100 % coverage, Stryker `break` = 100,
rust-code-analysis caps, jscpd, class-only and type-only rules, class naming, DI collaborator
policy, console gate, Faker builders, markdown gates) are met one by one.

The plan has three epics and twelve stories:

- **Epic 1, the bell receives broadcasts through the GraphQL subscription:** 1.1 subscription
  request and admitted cursor, 1.2 bounded refusal signal, 1.3 recorder hook, 1.4 faithful
  `FakeEventSource`, 1.5 the atomic switch, 1.6 the take-over of a failed browser reconnect.
- **Epic 2, the boundary is proven and guarded:** 2.1 tooling test T-GQL, 2.2 mocked Playwright
  spec in three desktop engines.
- **Epic 3, one accurate record:** 3.1 ADR-004, 3.2 feature README, 3.3 runtime README and
  `SECURITY.md`, 3.4 the architecture skill (Rust, not Golang) and a re-check of `CLAUDE.md`,
  `AGENTS.md` and the remaining docs.

## Recommended next step

1. Run step 0 once PR #402 merges (or record the owner's hold): rebase, re-measure, re-check
   anchors.
2. Implement the stories in order, 1.1 to 1.6, 2.1, 2.2, 3.1 to 3.4, test first, through
   `/fe-sdlc-implement` with bmalph pointed at this bundle.
3. Run the local gates one at a time, under the worker limits: `make format`, `make lint`, the
   related Jest tests with `--maxWorkers=2`, the unit and integration suites in path chunks, then
   the new Playwright spec with one worker. Stryker, builds and visual baselines stay CI-only.
4. Review (`/fe-sdlc-review`, the a11y lane, the FR/NFR gate against this bundle), then open the
   pull request with "**Refs #408**", the three protocol deviations and the out-of-scope tasks
   listed in its body.
