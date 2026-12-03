---
status: complete
workflowType: implementation-readiness
stepsCompleted:
  - step-01-document-discovery
  - step-02-prd-analysis
  - step-03-epic-coverage-validation
  - step-04-ux-alignment
  - step-05-epic-quality-review
  - step-06-final-assessment
project_name: crm
date: 2026-12-01
feature: graphql-notification-subscription
issue: 408
issueUrl: https://github.com/VilnaCRM-Org/crm/issues/408
author: 'pm + sm, autonomous run'
round: 2
inputDocuments:
  - specs/408-graphql-notification-subscription/planning-artifacts/research-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/brief-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/prd-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/architecture-408-graphql-notification-subscription-2026-12-01.md
  - specs/408-graphql-notification-subscription/planning-artifacts/epics-408-graphql-notification-subscription-2026-12-01.md
  - https://github.com/VilnaCRM-Org/crm/issues/408
  - https://github.com/VilnaCRM-Org/crm/pull/402
  - notification-service@d436ffba:docs/streaming-protocol.md
verdict: PASS
---

# Implementation readiness: the broadcast bell over the notification-service GraphQL subscription

**Assessor:** pm + sm, autonomous run (BMAD `implementation-readiness`, round 2) **Date:**
2026-12-01 **Issue:** [#408](https://github.com/VilnaCRM-Org/crm/issues/408), task 1 plus AC2 and
AC3; the pull request says "Refs #408".

Inputs: the [research][research], the [brief][brief], the [PRD][prd] (revision 4), the
[architecture][arch] (revision 3) and the [epics][epics] (revision 2: three epics, twelve
stories). Decisions this stage took on the owner's behalf are marked `> Assumption:`.

[research]: ./research-408-graphql-notification-subscription-2026-12-01.md
[brief]: ./brief-408-graphql-notification-subscription-2026-12-01.md
[prd]: ./prd-408-graphql-notification-subscription-2026-12-01.md
[arch]: ./architecture-408-graphql-notification-subscription-2026-12-01.md
[epics]: ./epics-408-graphql-notification-subscription-2026-12-01.md

**Evidence base.** Worktree `/home/dima/Desktop/crm-worktrees/408-graphql-subscription` at
`59a3a299` (origin/main, unchanged since round 1), read with `git grep`, `git show`, `sed` and
`cat`. Pull request #402 was re-read with `gh pr view` (still open, `MERGEABLE`, review required,
head `6d5fc5ab`, last updated 2026-12-01 11:07 UTC) and `git diff 59a3a299 6d5fc5ab`.
notification-service `origin/main` is still `d436ffb`; `docs/streaming-protocol.md` was re-read
there with `git show` ("The GET form", "Error results inside a GraphQL stream", "The cursor of a
GraphQL subscription", "Reconnecting a GraphQL subscription"). `markdownlint` (with
`--ignore-path /dev/null`, because `.markdownlintignore` skips `**/planning-artifacts/`) and
`prettier --check` pass on all five input artifacts. No Jest, tsc, build, Playwright or Docker
run was made (machine limits).

## Previous rounds

**Round 1 (verdict FAIL)** found 9 issues: 2 majors, 7 minors. Every one is now applied, each
checked in the artifact it names:

| Id   | Sev.  | Round 1 finding                    | Fixed in (verified)               |
| ---- | ----- | ---------------------------------- | --------------------------------- |
| IR-1 | major | PRD badge `1`; it is `2`           | PRD FR-18, §9, J1; arch §8, §15   |
| IR-2 | major | open PR #402 edits the same files  | PRD §13; arch AD-18, §2.4; epics  |
| IR-3 | minor | "ADR-003" cited for browser matrix | PRD §5, NFR-16                    |
| IR-4 | minor | wording slips: UX note, 1.3, 1.5   | epics UX note, Stories 1.3, 1.5   |
| IR-5 | minor | T-GQL: `safe.directory`, empty set | arch §7.3 (plus walk); Story 2.1  |
| IR-6 | minor | brief KPI-8, BR-6 not marked       | brief KPI note and BR-6 row       |
| IR-7 | minor | FR-18 `405` branch could never run | PRD FR-18, §9; arch §8; Story 2.2 |
| IR-8 | minor | FR-19 `complete` builder dropped   | PRD FR-19; arch §7.2, §15         |
| IR-9 | minor | Story 1.5 large, no inner order    | Story 1.5 "Suggested order"       |

Two fixes went further than asked and were checked as sound: T-GQL's fallback walk when the root
has no `.git` entry (`make run-unit-tests-dind` copies the source with `--exclude="./.git"`,
`Makefile:1094-1105`), and Story 1.4's migration of #402's integration case, which calls `send()`
on the fake that Story 1.4 rewrites.

## 1. Document discovery

| Type          | File                                                               | Status        |
| ------------- | ------------------------------------------------------------------ | ------------- |
| Research      | `research-408-graphql-notification-subscription-2026-12-01.md`     | whole         |
| Brief         | `brief-408-graphql-notification-subscription-2026-12-01.md`        | whole         |
| PRD           | `prd-408-graphql-notification-subscription-2026-12-01.md`          | whole, rev. 4 |
| Architecture  | `architecture-408-graphql-notification-subscription-2026-12-01.md` | whole, rev. 3 |
| Epics/stories | `epics-408-graphql-notification-subscription-2026-12-01.md`        | whole, rev. 2 |
| UX            | none                                                               | n/a           |

No sharded copies and no duplicates exist. The missing UX document is deliberate (PRD §6.3) and
is assessed in §4.

> Assumption: the BMAD step file names its output `implementation-readiness-report-<date>.md`; the
> run's convention (`specs/<slug>/planning-artifacts/<type>-<slug>-<date>.md`) wins, so this report
> overwrites `readiness-408-graphql-notification-subscription-2026-12-01.md`.

## 2. PRD analysis

The PRD still carries 24 functional requirements (FR-1 to FR-24) and 18 non-functional
requirements (NFR-1 to NFR-18); revision 4 renumbered nothing. Each FR has Given/When/Then
criteria or a named grep or gate. Revision 4 changed exactly what round 1 asked: FR-5 bullet 4,
FR-6 bullet 6 and NFR-11 carry the `data.values` exception of #402 and hold in either merge order;
FR-18 reads badge `2` and has no `405` branch; FR-19 bullet 4 drops the `complete` builder; §5 and
NFR-16 cite the real browser-matrix sources; §13 records the sequencing decision; §11 items 17 to
19 index the new assumptions.

Re-checked against the code and the protocol for this round:

- `git grep -n '/api/events' -- src` and FR-17's allowlist grep print one line each, the client's
  `STREAM_PATH` (`broadcast-event-client.ts:3`), at `59a3a299` **and** at #402's head `6d5fc5ab`;
  the `WebSocket` grep prints nothing at both. T-GQL is therefore green once Story 1.5 lands, in
  either order.
- The FR-24 greps print only `SKILL.md:287` ("(Golang)") at both commits; Story 3.4 fixes it.
- #402 does not touch the in-memory seed: its one change to
  `in-memory-notification-repository.ts` is a spread of `messageValues` inside `record()` (line
  53), so the e2e badge reads `2` in both orders, as FR-18 says.
- The `@402` anchors the stories quote were read at `6d5fc5ab`: README Hooks `:141-143`,
  Broadcast events `:147-151`, Contract `:153-163`, Delivery `:164-169`, Chunks `:214`;
  `SECURITY.md` `:272-279` with "shows no text an event carries" at `:278`. All match.
- The protocol text at `d436ffb` still says what FR-1, FR-9 to FR-13 and FR-22 rely on: the GET
  form for `EventSource`, the bare `data:` of `complete`, the error result
  `{"data":null,"errors":[...]}` without an `id:` line followed by `complete`, the header winning
  over the `lastEventId` variable, dedupe by `Event.data.id`, and "a 503 and a subscription stream
  that ended without `complete` are retried".

**Completeness:** complete. Classification, success criteria with KPI map, journeys J1 to J7, scope
with an out-of-scope table, decisions, traceability to #408 task 1 and AC2/AC3, the brief's goals
and risks, and a "Verified by" list are all present and mutually consistent.

## 3. Epic coverage validation

| FR    | Stories            | Covered by (test ids or gates)                         | Status    |
| ----- | ------------------ | ------------------------------------------------------ | --------- |
| FR-1  | 1.1, 1.5, 2.2      | U-URL-1, 2, 5, 9; U-CLI-2; U-HOOK-2; e2e test 1        | covered   |
| FR-2  | 1.1, 1.5, 2.2      | U-URL-3, 4; U-CLI-1; U-EVT-7; U-HOOK-2; e2e test 1     | covered   |
| FR-3  | 1.1, 1.5, 1.6      | U-URL-6 to 8; U-CLI-20, 21, 30, 31; I-4, I-5           | covered   |
| FR-4  | 1.1, 1.5           | U-URL-9; U-CLI-1, 2                                    | covered   |
| FR-5  | 1.3, 1.5, 2.2      | U-REC-1; U-EVT-1, 4, 8, 9; U-CLI-3; U-SLOT; I-2, I-10  | covered   |
| FR-6  | 1.5                | U-EVT-2, 3, 4, 6, 10, 11; U-CLI-4; I-3, I-10           | covered   |
| FR-7  | 1.5                | U-RES-3 to 6; U-EVT-5; U-CLI-4, 5; I-3                 | covered   |
| FR-8  | 1.5                | U-CLI-6 to 9, 28; U-HOOK-4; I-3                        | covered   |
| FR-9  | 1.5                | U-RES-2, 7, 10, 14; U-CLI-10 to 12; I-3, I-7           | covered   |
| FR-10 | 1.2, 1.5, 1.6      | U-ERR-1 to 3; U-RES-8 to 13; U-CLI-13, 24; U-HOOK-5, 6 | see IR2-3 |
| FR-11 | 1.4, 1.5           | U-FAKE-2 to 4; U-CLI-14, 15, 27; I-9                   | covered   |
| FR-12 | 1.5, 1.6           | U-CLI-16, 17, 28, 30, 31, 33; I-4                      | see IR2-3 |
| FR-13 | 1.5, 1.6           | U-CLI-17 to 19, 31, 32; I-4                            | covered   |
| FR-14 | 1.5                | U-CLI-22, 23; I-6                                      | covered   |
| FR-15 | 1.5                | U-HOOK-1; U-SLOT; I-1                                  | covered   |
| FR-16 | 1.3, 1.5           | U-REC-3, 4; U-CLI-25, 26, 29; U-HOOK-7 to 9            | covered   |
| FR-17 | 1.5, 2.1, 2.2      | `/api/events` grep; T-GQL; e2e test 1                  | covered   |
| FR-18 | 2.2                | e2e tests 1 and 2 in three desktop engines             | covered   |
| FR-19 | 1.1, 1.4, 1.5, 2.2 | U-FAKE-1 to 9; isolated loads; §7.2 builders           | see IR2-2 |
| FR-20 | 2.1, 3.2           | T-GQL assertion 1; `make lint-md`, `make lint-docs`    | covered   |
| FR-21 | 3.3                | runtime README paragraph; docs gates                   | covered   |
| FR-22 | 3.3                | `SECURITY.md` section; docs gates                      | covered   |
| FR-23 | 3.4                | the skill text; the second FR-24 grep                  | covered   |
| FR-24 | 3.4                | the two FR-24 greps                                    | covered   |

FR-5 is also observed in a browser by e2e test 2 (Story 2.2). NFR-1 to NFR-18 are carried by the
Definition of done and named per story (epics "NFR map"). AC2 rests on FR-1, FR-17 and FR-18; AC3
on FR-9 to FR-14, with the PRD §8.1 evidence note for the browser-side resume. AC1, AC4, AC5 and
AC6 map to no story (PRD §8.4).

**Statistics:** 24 of 24 FRs traced to stories with testable criteria (100 %); 18 of 18 NFRs
carried. No FR is missing. The three "see" rows are traceability or checkability nits, not gaps.

## 4. UX alignment

No UX document exists and none is needed: no component, copy, state, focus order or announcement
changes (PRD §6.3; epics "UX Design Requirements"), and `git diff --stat` on
`notifications/components` is an acceptance criterion of Story 1.5 (KPI-12). #402 edits
`notification-history-panel.tsx`, but on the rebased head that edit is already on `origin/main`,
so the KPI-12 diff stays empty in both orders (see IR2-5). Visual (NFR-8) and accessibility
(NFR-10) gates stay on the stories that touch rendering tests. **Result:** aligned; no warning.

## 5. Epic quality review

### 5.1 User value and independence

Unchanged from round 1 and still valid. Epic 1 delivers the user-facing behaviour alone; Epic 2
delivers the evidence #408 AC2 asks for (a CI guard and a browser spec); Epic 3 delivers the
operator and contributor documentation FR-20 to FR-24 require. Only backward dependencies exist.

### 5.2 Story order and dependencies

| Story  | Depends on      | Forward dependency? | Leaves the tree green?                      |
| ------ | --------------- | ------------------- | ------------------------------------------- |
| step 0 | #402 merged     | no (precondition)   | yes (rebase and re-measure only)            |
| 1.1    | none            | no                  | yes (new files, own test)                   |
| 1.2    | 1.1 (type file) | no                  | yes                                         |
| 1.3    | none            | no                  | yes (behaviour-preserving split)            |
| 1.4    | 1.3 (same test) | no                  | yes (four consumers migrated)               |
| 1.5    | 1.1 to 1.4      | no                  | yes (atomic switch, today's retry rule)     |
| 1.6    | 1.5             | no                  | yes (adds cases only)                       |
| 2.1    | 1.5             | no                  | yes (README free of the path at both heads) |
| 2.2    | 1.5             | no                  | yes                                         |
| 3.1    | 1.6, 2.1        | no                  | yes                                         |
| 3.2    | 1.6, 3.1        | no                  | yes                                         |
| 3.3    | 3.1             | no                  | yes (ADR answers the drift gate)            |
| 3.4    | 1.5             | no                  | yes                                         |

Step 0 is a precondition, not a story; its "if the owner holds #402" branch is fully specified
(the "with #402" items drop out and #402 rebases onto `parse(envelope: unknown)`), so it is not a
forward dependency on an unmerged change.

Checks made for this round:

- **Story 1.4's migration is mechanical as claimed.** `FakeEventSource` has exactly four consumers
  (`git grep -ln FakeEventSource -- tests`). Every consumer assertion on the cursor uses an
  explicit id (`lastEventId=900`, `lastEventId=42`), so the new buffer semantics (a block without
  an `id` keeps the buffer, where today's `send` defaulted to `'1'`) change no assertion.
- **The 1.5/1.6 split is mutation-safe.** In 1.6's `recover` every scored mutant has a named
  killer that 1.5 or 1.6 adds: `&&` to `||` and the field initialiser by U-CLI-31,
  `opened = false` in `recover` by U-CLI-30, `opened = true` in `onopen` and `!== CLOSED` to
  `=== CLOSED` by U-CLI-16, `!== CLOSED` to `true` by U-CLI-32 only, the `close()` statement by
  U-CLI-30. Each sequence was traced against the fake's rules 1 to 5. 1.5's own `recover` calls no
  `close()`, which avoids an equivalent mutant on a `CLOSED` source (epics assumption 3).
- **T-GQL sits outside the mutation run.** `jest.mutation.config.ts:21` excludes
  `/tests/unit/tooling/`, as Story 2.1 says.
- **e2e building blocks exist.** `@tests/builders` is already imported by e2e specs
  (`tests/e2e/a11y/*.spec.ts`), `overrideRuntimeConfig(page, { …, flags: {} })` has a precedent
  in `runtime-config.spec.ts:60`, and `unreadDescription` is at `settings-page.ts:228`.

### 5.3 Story sizing

Story 1.5 remains the largest. Its atomicity is argued (architecture §14), everything separable
was moved out, and it now carries a six-step test-first order with one commit at the end.
Accepted.

### 5.4 Acceptance criteria

Code stories use Given/When/Then criteria tied to test ids with exact observables (URLs, delays at
`delay − 1` and `delay`, `closes` counts, `jest.getTimerCount()`). The previously untestable
criteria (badge value, `405` branch) are gone. One criterion of FR-19 still has no mechanical
check (IR2-2), and two gates named in the stories cannot fire (IR2-1).

### 5.5 Fit with the repository gates

| Gate                         | How the plan meets it                                    | Result |
| ---------------------------- | -------------------------------------------------------- | ------ |
| Coverage 100 %               | a direct test per new file; I-1 to I-10 via the hook     | fits   |
| Stryker `break` = 100        | §7.5 kill table incl. #402's `valuesOf`; isolated loads  | fits   |
| rust-code-analysis           | measured prototypes (§4.8), parser re-measured with #402 | fits   |
| jscpd                        | no copied transport code in `src`                        | IR2-1  |
| No static, no free functions | classes with instance methods; hooks exempt              | fits   |
| Type-only files, TB-1        | §5 checks each shape; no `unknown` member, no type cycle | fits   |
| Class naming                 | `Client`, `Url`, `Parser`, `Signal` are in the policy    | fits   |
| DI collaborator policy       | no `utils/` value import; the hook composes              | fits   |
| Shell heavy-edge test        | no `graphql*`, `@apollo/*`, `zod` or `tsyringe` import   | fits   |
| No added comments            | Story 1.5 invariant criterion                            | fits   |
| i18n parity                  | no key; the parser file is not renamed                   | fits   |
| CSP, schema, compose, deps   | unchanged; ADR-004 answers the drift gate                | fits   |
| Console, liveness, Faker     | builders in `tests/builders`; no spy to prove silence    | fits   |
| Markdown gates               | named on every doc story; the bundle passes both linters | fits   |

### 5.6 Out-of-scope fencing and protocol fit

Issue #408 tasks 2 to 5 and AC1, AC4, AC5, AC6 stay fenced in PRD §6.2 and §8.4, architecture §14 and
the epics' pull-request obligations, with the owner or blocker named for each; the e2e spec leaves
`docker-compose.test.yml` alone (task 4), `withCredentials` and the gateway prefix stay with task
2, and the 500-id window with task 3. The design follows the protocol's GraphQL rules one by one;
its three recorded deviations (the browser's one unjittered reconnect, the take-over at the second
`CONNECTING` error, and a hidden 4xx being retried) are each argued with evidence. The epics'
pull-request obligations, which dictate the PR body, omit the hidden-4xx deviation (IR2-4).

## 6. Findings (round 2)

| Id    | Severity | Artifacts  | Finding (short)                                        |
| ----- | -------- | ---------- | ------------------------------------------------------ |
| IR2-1 | minor    | epics      | `make lint-dup` named on tests; jscpd never scans them |
| IR2-2 | minor    | epics, prd | FR-19's "no `crm.broadcast` dispatch" has no check     |
| IR2-3 | minor    | epics      | Story 1.5 omits FR-12; FR-10 map row omits U-HOOK-6    |
| IR2-4 | minor    | epics, prd | PR obligations omit the hidden-4xx deviation (rule 4)  |
| IR2-5 | minor    | epics      | the #402 table omits three files #402 edits            |

### IR2-1 (minor) — a duplication gate that cannot fire is named on test-only work

**Problem.** Story 1.4's Gates line asks for "`make lint-dup` over `tests/` (no copied driver
logic between the fake and its self-test)", and Story 2.1 lists `make lint-dup` for T-GQL.
`.jscpd.json` scans `"path": ["src"]` and ignores `**/*.test.*`, so neither the fake, its
self-test nor T-GQL is ever seen by jscpd. The gate passes vacuously and promises a check nobody
runs.

**Fix.** In Story 1.4 replace the `make lint-dup` clause with "duplication between the fake and
its self-test is a review item (jscpd scans `src` only)"; drop `make lint-dup` from Story 2.1's
Gates. Keep it on Story 1.5, where `src` changes.

### IR2-2 (minor) — FR-19's dispatch rule has no mechanical check after the switch

**Problem.** PRD FR-19 bullet 5 says no stream test dispatches the SSE name `crm.broadcast`
except FR-7's negative test. Story 1.4 turns every `send(text, id)` into
`emit('crm.broadcast', text, id)` in the four consumers, and Story 1.5 must replace all of them
with `next` blocks, but only Story 1.5's U-CLI-5 note restates the rule; nothing checks that a
leftover `emit('crm.broadcast', …)` did not survive in the hook, shell-slot or integration test.

**Fix.** Add to Story 1.5's invariants: `git grep -nE "emit\('crm\.broadcast'" -- tests` prints
lines of `broadcast-event-client.test.ts` only, all inside U-CLI-5 (mirroring Story 1.4's
`git grep -n "\.send("` criterion).

### IR2-3 (minor) — two traceability slips in the epics

**Problem.** (a) Story 1.5's **Requirements** line lists FR-1 to FR-11 and FR-13 to FR-16 but not
FR-12, although its criteria are headed "FR-12 first half" (U-CLI-16, U-CLI-28) and the
story-level map lists 1.5 under FR-12. (b) The story-level map's FR-10 row omits U-HOOK-6, which
Story 1.5's criteria and architecture §13 both cite for FR-10.

**Fix.** (a) Add "FR-12 (first half: a cut of an open stream is the browser's)" to Story 1.5's
Requirements. (b) Add U-HOOK-6 to the FR-10 row.

### IR2-4 (minor) — the epics' pull-request obligations omit the hidden-4xx deviation

**Problem.** Protocol rule 4 (SP:545) says a request that got a 400, 413, 414, 415 or 422 problem
is not sent again unchanged. An `EventSource` hides the status, so the page retries such an
answer with its backoff like a 503. Architecture §3.3 (option D) and ADR-004's negative
consequences ("a 4xx reads as a 503") record this, and NFR-14 argues the page cannot draw one
from a service that serves ADR 0021, but the epics' "Pull-request obligations" state only the
browser-reconnect and browser-side-resume deviations.

**Fix.** Add a third bullet to the pull-request obligations: "a closed request's status is hidden
from the page, so a 4xx problem is retried with the backoff, against rule 4; NFR-14 keeps the page
from causing one (ADR-004)". Optionally note it beside PRD §6.4 decision 7.

### IR2-5 (minor) — the epics' #402 table is incomplete

**Problem.** The table under "Sequencing with pull request #402" lists six files. #402 also edits
three files in the same feature: `components/notification-history-panel.tsx`,
`hooks/use-notification-recorder.ts` and `repositories/in-memory-notification-repository.ts` (a
`messageValues` spread inside `record()`; the seed is untouched). Architecture §2.4 covers them
("panel, recorder, repository"); the epics do not, and Story 1.5's KPI-12 check
(`git diff --stat origin/main -- …/components` prints nothing) is only empty because the branch
is rebased onto a `main` that already carries #402's panel edit.

**Fix.** Add one row, "panel, recorder hook, repository `record()` — carry and interpolate
`messageValues` — none", and add to Story 1.5's invariant that the KPI-12 diff is taken against
the rebased `origin/main` (step 0).

## 7. Summary and recommendations

### Overall readiness status

**READY.** All nine round 1 findings are applied and verified in the artifacts they name. The
plan is specific to file, method, type and test id; the transport and retry rules fit the
notification-service protocol at `d436ffb`; every FR is covered by a story with testable
criteria; every story leaves the tree green; the sequencing against the still-open PR #402 is
decided, with both orders specified; the repository gates are met one by one with measured metric
budgets; and the out-of-scope tasks are fenced. No blocker or major finding remains.

### Issues to address during implementation

The five round 2 findings are minor planning-text edits; none changes the transport, the class
split, the test strategy or the story order. They can be applied in the epics before Story 1.1
starts or by the implementer as they reach Stories 1.4, 1.5 and 2.1 and the PR body.

### Recommended next steps

1. Apply IR2-1, IR2-2, IR2-3 and IR2-5 to the epics (revision 3) and IR2-4 to the pull-request
   obligations; no re-run of readiness is needed for them.
2. Run step 0 when #402 merges (or record the owner's hold), then start Story 1.1.
3. Keep the e2e exit condition and the `make lint-metrics` levers of architecture §4.8 as the
   only sanctioned responses to an unexpected red gate.

### Final note

This assessment found 5 issues in 4 categories (gate naming, checkability, traceability, PR
obligations): 0 blockers, 0 majors, 5 minors.

Verdict: PASS
