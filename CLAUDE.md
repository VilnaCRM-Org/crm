# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Modern SPA template based on React, featuring extensive CI checks, configured testing tools
(Playwright, Jest), and a modular architecture inspired by bulletproof-react.
This template is used for all VilnaCRM microservices.

## Tech Stack

- **Frontend**: React 19, TypeScript, Material-UI v9, Emotion (CSS-in-JS)
- **State Management**: three categories with one primitive each (ADR-002, issues #110, #334) —
  server state behind repositories over Apollo Client / `HttpsClient`, client/UI state in
  Zustand stores (`create`, no middleware) read through selectors, and the in-memory session
  token in the platform `sessionStore` (`@vilnacrm/platform-module/session`); see
  `docs/state-architecture.md`
- **Routing**: React Router v7 (the `react-router` package; `react-router-dom` was folded into it)
- **DI Container**: tsyringe with reflect-metadata decorators
- **i18n**: i18next v26 + react-i18next v17 (main language: uk, fallback: en)
- **Build**: RSBuild (Rspack-based bundler, configured via `rsbuild.config.ts`)
- **Backend Mock**: Apollo Server (GraphQL) for local development
- **Package Manager**: Bun (required, version >=1.4.4). Bun manages dependencies through
  `bun.lock` and type-checks with `bun check` (`make lint-tsc`, ADR-003); Node.js remains the
  runtime for the app tooling, Jest and `serve`.
- **Node**: >=24.11.0 (enforced via engineStrict); `@types/node` tracks the same major
- **Testing**: Jest 30 (jsdom 26), Testing Library 16, msw 2, Playwright

## Development Environment

The project uses Docker for all development and testing. Commands are managed via Makefile.

### Starting Development

```bash
make start          # Start dev server (port 3000), Mockoon, Apollo and Mailpit (inbox :8025)
make start-prod     # Start the prod-parity stack (port 3001; test-harness image, see #158)
make sh             # Open shell in dev container
```

`.devcontainer/devcontainer.json` attaches VS Code or a Codespace to the same `dev` compose
service (with `mockoon` and `apollo`), bootstrapping `.env` and the external `crm-network`
first. Inside it, run tools directly (`bun x jest`, `bun x eslint .`); the Docker-backed `make`
targets need the host's Docker socket and run from a host terminal — see CONTRIBUTING.md,
"Dev Containers and Codespaces".

### Building

```bash
make build          # Build inside Docker
make build-out      # Extract build artifacts to ./dist
make build-analyze  # Run with bundle analyzer
```

## Testing

### Unit Tests

Uses Jest with two separate environments:

```bash
make test-unit-all      # Run all unit tests
make test-unit-client   # Client tests (jsdom environment)
make test-unit-server   # Apollo server tests (node environment)
```

Test structure:

- Client tests: `tests/unit/**/*.test.{ts,tsx}`
- Server tests: `tests/apollo-server/server.test.ts`
- Test environment controlled by `TEST_ENV` variable

### Unexpected console output fails the suite (issue #192)

`jest-fail-on-console` is installed by `installConsoleGate()`
([`tests/console-gate/install.ts`](tests/console-gate/install.ts)) in **every** Jest setup file, so
an unexpected `console.error` or `console.warn` **fails the emitting test**:

| Setup file                     | Suite                      | Gated levels |
| ------------------------------ | -------------------------- | ------------ |
| `jest.setup.ts`                | unit (jsdom)               | error + warn |
| `tests/integration/setup.ts`   | integration                | error + warn |
| `tests/mutation/setup.ts`      | Stryker (unit+integration) | error + warn |
| `tests/apollo-server/setup.ts` | apollo server (node)       | error only   |

The server environment is error-only: it runs no React, and its intentional `console.error` paths
are already spied in `format-error.test.ts` / `shutdown-functions.test.ts`. `console.log` / `info` /
`debug` are **never** gated — the apollo-server shutdown path logs on purpose and level-gating them
adds noise without defect coverage.

**Why it matters.** ESLint's `no-console` gates code that _writes_ `console.*`; it cannot see output
_emitted by_ React, MUI, react-router, or i18next at render time. This gate closes that channel —
`act()` warnings from un-awaited state updates, missing list `key`s, invalid DOM nesting, and
i18next `missingKey` output now fail instead of scrolling past in a green log.

**When a test legitimately triggers logging** (it exercises an error path the application logs on),
spy on it _and assert it_, scoped to that one test — never a file-wide `beforeEach`, which would
swallow genuinely unexpected output in the file's other tests:

```ts
const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

expect(consoleError).toHaveBeenCalledWith('Registration response validation failed', {
  issueCount: 2,
});
```

**When the warning is an `act()` warning, it is a real latent bug** — the test asserts against a
tree that is still settling. Await the update (`await waitFor(...)`, `await screen.findBy…`, or
`act(() => …)`); do not spy it away.

**Allowlist.** [`tests/console-gate/allowlist.ts`](tests/console-gate/allowlist.ts) is the only
escape hatch and is deliberately hostile to growth —
[`tests/unit/tooling/console-gate.test.ts`](tests/unit/tooling/console-gate.test.ts) fails the build
unless every entry is `^`-anchored, carries a substantive `reason`, and declares an `expiresWith`
dependency major that the pinned version has **not** yet reached. An entry therefore cannot outlive
its cause: the dependency bump that fixes the message turns the allowlist red until the entry is
deleted. That has already happened once: the only entry the allowlist ever carried covered the
`ReactDOMTestUtils.act` deprecation that `@testing-library/react` 13.4 emitted on every render and
declared `expiresWith` major 16, so the upgrade to 16 turned it red and it was deleted. **The
allowlist is empty**, and a new entry has to arrive with its own must-fail fixture rather than
inherit an existing exemption.

**No suppression:** satisfy the gate by fixing the emitting path or by spying **and asserting** the
expected output — never by broadening an allowlist pattern, never by dropping the gate from a setup
file. [`tests/unit/tooling/console-gate-fixtures.test.ts`](tests/unit/tooling/console-gate-fixtures.test.ts)
runs a child Jest against seeded fixtures in `tests/fixtures/console-gate/` and pins that the gate
really fails on unexpected `error`/`warn` — including the message the expired entry used to
exempt — really passes a spied-and-asserted call, and really ignores `log`/`info`/`debug`.

### E2E & Visual Tests

Uses Playwright inside Docker containers:

```bash
make test-e2e              # Full E2E tests
make test-e2e-ui           # E2E with Playwright UI
make test-visual           # Visual regression tests
make test-visual-ui        # Visual tests with UI
make test-visual-update    # Update visual snapshots
```

**Important**: E2E tests use Mockoon to mock API responses.
The mock server automatically starts via docker-compose.test.yml and serves
the OpenAPI spec from user-service repository on port 8080.

#### Mobile device & touch lane (issue #154)

Shrinking a desktop window is not mobile coverage: the context still reports `isMobile: false`,
`hasTouch: false`, DPR 1 and a desktop user agent, so touch-only regressions ship undetected.
Two projects built from Playwright's stock device descriptors close that gap:

| Project         | Descriptor  | Engine   | Viewport  | DPR   |
| --------------- | ----------- | -------- | --------- | ----- |
| `mobile-chrome` | `Pixel 7`   | chromium | 412 × 839 | 2.625 |
| `mobile-safari` | `iPhone 14` | webkit   | 390 × 664 | 3     |

Scoping is by directory and runs **both ways**: the mobile projects match only
`**/mobile/**/*.spec.ts`, and `chromium` / `firefox` / `webkit` carry
`testIgnore: '**/mobile/**'`. Desktop projects cannot execute `tap()` (no `hasTouch`), and
unscoped mobile projects would re-record the entire 13-screen desktop visual suite under two
more project names.

- **Touch E2E** — [`tests/e2e/mobile/`](tests/e2e/mobile/): sign-in and sign-up completed with
  `tap()` only, the password recovery request and reset steps (`/password-recovery`,
  `/password-reset`) completed the same way with their own touch-target, overflow and
  keyboard-height checks, switcher navigation, empty-form validation (no request fired), the
  password-visibility toggle, a 44 CSS px floor on the primary auth controls, no horizontal
  overflow, and submit reachability at keyboard-height viewport. `app-shell-touch.spec.ts` does the
  same for the app shell: the drawer, the avatar menu, and no overflow at device width and 320 px.
  Its 44 px tap-area floor applies to every shell control except two recorded gaps: the drawer
  sub-items (42 px Figma pitch) and the disabled list (40 px Figma pitch), both listed under
  "Known gaps" in `src/components/ui-app-shell/README.md`; the enabled notifications bell meets the
  44 px floor. Playwright cannot open a native
  on-screen keyboard, so that last one shrinks the **layout** viewport as the closest proxy — it
  is named for what it measures, not for a keyboard it cannot summon.
  `two-factor-challenge-touch.spec.ts` and `two-factor-settings-touch.spec.ts` (issue #331) do it for
  the sign-in challenge in both modes and for enrolling, turning two-factor off and regenerating the
  codes: 44 px cells, fields and submits, 24 px small controls, no overflow at 320, 390 and 412 px,
  every pin cell inside its card at 320 to 767 px, and the empty submit and reduced-motion checks.
- **Mobile visual** — [`tests/visual/mobile/`](tests/visual/mobile/): `/sign-in`, `/sign-up`, the
  two password recovery pages (`/password-recovery`, `/password-reset`), the three error pages
  (404, `/forbidden`, `/server-error`), `/settings` and the eight coming-soon pages inside the app
  shell (`/boards`, `/products`, `/orders`, `/contacts`, `/analytics`, `/settings/integrations`,
  `/settings/webhooks`, `/settings/billing`, issue #362) and the app shell states (home with the
  closed header, the drawer open on `/settings` and the user menu open, issue #362) captured with
  `scale: 'device'`, so the baselines are true 2.625× / 3× rasters and catch the asset and raster
  regressions that CSS-scaled desktop snapshots average away. Baselines live in `tests/visual/mobile/auth.spec.ts-snapshots/`,
  `tests/visual/mobile/error-pages.spec.ts-snapshots/`,
  `tests/visual/mobile/settings.spec.ts-snapshots/`,
  `tests/visual/mobile/coming-soon.spec.ts-snapshots/` and
  `tests/visual/mobile/app-shell.spec.ts-snapshots/`, one per page or shell state per mobile project.

Both lanes run inside the existing `make test-e2e` / `make test-visual` targets, so the
`e2e testing` and `visual tests` PR checks gate them with no new workflow, no `--project` flag in
the Makefile, and no branch-protection change. Run one lane directly:

```bash
docker compose -f docker-compose.test.yml exec playwright \
  ./node_modules/.bin/playwright test tests/e2e/mobile --project=mobile-safari
```

`ENV=dev` is a **reduced** two-project matrix — `chromium-dev` plus `mobile-chrome-dev` (Pixel 7
descriptor on the system Chromium), the latter scoped to `tests/e2e/mobile` only. There is no
dev-mode `mobile-safari`, and mobile **visual** baselines are production-only, so
`tests/visual/mobile` never runs in dev mode. A local `ENV=dev` run therefore does not stand in
for the CI matrix.

**Measured cost** (local prod stack, same pinned Playwright image CI uses; runner wall-clock will
be higher but the ratio holds):

| Target             | Before          | After           | Delta             |
| ------------------ | --------------- | --------------- | ----------------- |
| `make test-e2e`    | 87 tests, 0:39  | 115 tests, 1:10 | +28 tests, ~+31 s |
| `make test-visual` | 240 tests, 3:59 | 244 tests, 4:16 | +4 tests, ~+17 s  |

Keep the lane bounded: pull-request runs use `retries: 0`, so every mobile spec has to be
deterministic (the nightly flake audit is the one caller that opts into retries — see "Scheduled
flake budget (issue #186)"), and these two checks are single-job (no sharding).

**Known sizing gap, deliberately not fixed here:** the auth switcher link (18 px tall), the
sign-in forgot-password link (18 px, 22 px from 768 px), the remember-me checkbox (20 px) and the
password toggle (32 px) fall under the 44 px floor, so the
sizing gate covers the primary controls only (text inputs, submit button, provider buttons).
Enlarging them changes rendered height and invalidates every recorded desktop baseline — a
design-owned follow-up, out of scope for a test-coverage change.

#### Fast dev-mode runs (`ENV=dev`, run from the dev container)

The same `test-e2e` / `test-visual` targets accept `ENV=dev` to run inside the dev
container against the dev server (instead of the default `ENV=prod`, which builds and
runs in the playwright container). `FILE=` scopes to one spec; `DEBUG=1` opens the
Playwright Inspector (dev only, requires `FILE=`).

```bash
make ensure-playwright-browsers   # one-time: install Chromium via system apk (opt-in)
make test-e2e ENV=dev             # e2e suite against the dev server
make test-e2e ENV=dev FILE=tests/e2e/modules/back-to-main.spec.ts
make test-visual ENV=dev          # dev-build visual smoke suite (not CI-gating)
make test-e2e ENV=dev DEBUG=1 FILE=tests/e2e/modules/back-to-main.spec.ts  # Playwright Inspector
```

`PLAYWRIGHT_DEV_MODE=1` is set only inside the `ENV=dev` recipe branch (injected into the
container via `env`), so it never leaks into the IDE Playwright extension, CI, `make sh` shells,
or the five production-parity targets. Dev-mode visual snapshots are smoke-level and not
CI-gating; they live in
`tests/visual/__snapshots__-dev/` under the `chromium-dev` project, separate from the authoritative
production baselines produced by `make test-visual`. The trace viewer defaults to
`http://localhost:9323` (override with `PLAYWRIGHT_TRACE_PORT`). These targets are local-only and are
never wired into CI. `prod`/`playwright` stay isolated because the dev path composes only
`docker-compose.yml` (`dev` + `mockoon`) and never starts the test stack.

### Accessibility Tests

```bash
make test-a11y        # jest-axe component gate + Playwright route scans and keyboard contract
make test-a11y-unit   # jest-axe half only (dev container)
make test-a11y-e2e    # Playwright half only (starts the production stack)
```

Binding target: WCAG 2.1 AA — see "Accessibility acceptance standard and axe gates (issue #118)"
under Code Quality and [`docs/accessibility/acceptance-standard.md`](docs/accessibility/acceptance-standard.md).

### Performance Tests

```bash
make test-memory-leak      # Memlab memory leak tests
make test-load             # K6 load testing (homepage)
make test-load-signup      # K6 load testing (signup API)
make test-load-error-pages # K6 load testing (403, 5xx and 404 error pages)
make test-load-password-recovery # K6 load testing (password recovery pages)
make lighthouse-desktop    # Lighthouse audit (desktop)
make lighthouse-mobile     # Lighthouse audit (mobile)
make test-mutation         # Stryker mutation testing
```

The error pages (`/forbidden`, `/server-error` and the catch-all 404, probed at
`/definitely-not-a-route`) ride every performance lane: `lighthouse/constants.js` audits all
three on desktop and mobile under the unchanged budgets, `make test-load-error-pages` (the
`error pages load testing` job) requests all three under the homepage's k6 budgets, and the
`tests/memory-leak/tests/error-pages.js` memlab scenario walks them from `/sign-in` and back.

The password recovery pages (`/password-recovery` and `/password-reset`, issue #315) ride the same
lanes: Lighthouse audits both, the reset page with a fixed dummy `?token=` so it renders the form
rather than the invalid-link view; `make test-load-password-recovery` (the
`password recovery load testing` job) requests both under the homepage's k6 budgets; and the
`tests/memory-leak/tests/password-recovery.js` memlab scenario types into the request form,
fills the reset form until its client validation fires, and returns to `/sign-in`.

The three e-mail link pages (`/confirm-email`, `/email-change/confirm`, `/email-change/cancel`,
PR #416) are cold entry points from user-service e-mails, so Lighthouse audits them too, each
with a fixed dummy `?token=` that renders the invalid-link result.

Load test scenarios (configurable in `./test/load/config.json.dist`):

- smoke, average, stress, spike

### CI parallelization

`make test-mutation` runs the full, gated Stryker suite locally. In CI it is **sharded** across a
96-way matrix (`make test-mutation-shard`, lean `make start-dev` container) and a final
`merge and enforce gate` job merges the per-shard JSON reports and re-enforces the same `break`
threshold read from `stryker.config.mjs` (`make merge-mutation-reports`). On pull requests the shards
run **incrementally** (`MUTATION_INCREMENTAL=1`, from one shared incremental baseline), so only
mutants the diff touches re-run while the gate still scores the whole set;
`mutation-testing-full.yml` runs the same matrix weekly, cold and from scratch, as the authoritative
baseline. Lighthouse desktop/mobile run as
a parallel matrix (`performance-testing.yml`). Every workflow declares `concurrency` with
`cancel-in-progress: true` (release workflows use `false`) so a new push cancels the previous
run. No gate is weakened. See "CI speed and the mutation-testing gate" in `CONTRIBUTING.md` for the
full flow and the branch-protection required-checks update.

### Mutation testing scope and baseline

Stryker mutates the **logic layer across all modules**, not just `src/components/`: repositories
(`src/modules/user/features/auth/repositories/**`), the whole platform infrastructure tree
(`src/platform/lib/**` — `https-client`, `observability`, `resilience`, `error-reporting`,
`security-events`, `locale-formatter` and the rest of its folders), auth stores/state, validation
policies, and the module `.tsx` surface. The mutated file list is the single source of truth in
`scripts/ci/mutation-scope.mjs`, which takes every `.ts`/`.tsx` file under `src/` minus exclusions
that mirror `jest.config.ts` `collectCoverageFrom` (types, styles, stories, generated code, DI-free
i18n). Stryker runs unit **and**
integration tests via `jest.mutation.config.ts` — a flat union of both suites, since Stryker's
jest-runner cannot use Jest `projects` with `perTest` coverage — so repository/service/store mutants
are killed by the integration tests that assert on them. The mutation config excludes the
`tests/unit/{tooling,scripts,performance,load}` meta-tests (they read source as text and break under
instrumentation), the `tests/unit/config/eslint-policy` test (it resolves `eslint.config.mjs`
through a child `node` process and reaches no `src` module, so it kills nothing and only adds
process churn) and the settings `ready-story-provider`, `bell-notifications.a11y`,
`notifications-shell-slot.a11y` and `social-tile-comparison.a11y` tests, which import
`*.stories.tsx` files that `stryker.config.mjs` `ignorePatterns` keeps out of the sandbox, so
each fails the dry run of every shard that selects it and pins only story wiring outside the
mutate scope. The same list is in
`scripts/ci/mutation-related-tests.mjs`, and
`tests/unit/tooling/mutation-related-tests.test.ts` fails when the two differ. The config also uses
ts-jest `isolatedModules`, and `stryker.config.mjs` sets `ignoreStatic: true`.
These keep the run affordable — parallelism comes from the 96-way shard count rather than
Stryker's in-process concurrency.

**Shards are packed by mutant-run cost.** `scripts/ci/mutation-scope.mjs` counts each file's
mutants with the instrumenter the pinned `@stryker-mutator/core` resolves, under the options Stryker
uses when the config sets no `mutator` or `ignorers` (the config test pins that), and leaves out the
mutants a `Stryker disable` directive already reports `Ignored`. A file with no mutant left goes
to **no shard**: the barrels, token modules and route maps hold nothing to score, yet each one
handed its shard a `findRelatedTests` set of the whole suite (one cold shard drew 57 of them, a
3,779-test dry run, and timed out). Every other file is weighed by its **runnable** mutants plus one
for the dry run, times a **fan-out factor**, because a cold shard runs every runnable mutant (the
static ones a test loads inside its own body included) and each mutant run makes Jest load every
test file related to the mutated file, its setup and its imports, even when the coverage-derived
name filter skips every test in it. That load, about 150 ms per file, dwarfs the few milliseconds
the test bodies take.
[`scripts/ci/mutation-related-tests.mjs`](scripts/ci/mutation-related-tests.mjs) counts those files
the way Jest finds them for Stryker: it extracts dependencies like Jest's default extractor (`import
type` and `jest.mock` are not dependencies) and walks only through files inside the roots Stryker
hands Jest, the two test roots plus the mutated file's directory.
`tests/unit/tooling/mutation-related-tests.test.ts` pins the rules on a fixture tree and holds the
count equal to `jest --listTests --findRelatedTests` on real files. The factor is 4 + the related
logic (`.ts`) tests + 3 x the related component (`.tsx`) tests, in logic-test loads: fitted on
2026-11-10 to 39 cold shards of one 48-shard run, which measured about 0.3 s per mutant run, 0.09 s
per related logic test and 0.29 s per related component test against a fixed 75 s per shard, with a
50 s residual. It is not rounded: a power-of-two step once weighed the scrubber 29% light, and a
repack costs the shards only a cold run. A load weight cannot see how long the covering tests
themselves take, nor the mutants that time out (each waits out Stryker's timeout window and restarts
its test runner), so the packing also aims to keep every shard within 1.05x the mean runnable
mutants: a shard that drew 257 mutants of cheap-looking files whose page tests type through a form
met the kill switch while its weight sat near the minimum. The packing puts the heaviest file first
onto the lightest shard that stays under both that mutant target and the file cap below, ties
broken by code-unit path order. When no shard has room for a file's mutants, the file goes to the
shard under the file cap that holds the fewest mutants (the lighter load, then the lower index,
breaking ties), so the 1.05x figure is a target the fallback can overshoot, never a guarantee.
Counting the whole scope takes about 4 s, so every shard job and the merge job
count at run time and derive the same packing from the same commit; no weight file is committed, so
none can go stale. At 713 files the scope holds 642 sharded files; 71 files run in no shard. The 96
shards carry 64 to 147 runnable mutants (mean 140) and 1,700 to 3,770 weight units, except
`ui-form/styles.ts` and `auth-store-actions.ts`, alone at 5,394 and 4,576. Weighing by scored
mutants alone had packed that scrubber's 103 mutants (then still inside `pii-scrubber.ts`, 149
mutants with 37 related test files) and `lazy-catalog-loader.ts` (111 related test files) into
shards that ran an estimated 22 and 29
minutes cold, while 45 of the 48 shards finished an incremental run in about a minute. A file is the
unit a shard cannot split, so a file that alone outgrows the kill switch is split by responsibility,
as the scrubber was twice: its free-text patterns moved to `PiiTextScrubber`, and when that file
alone still took 14.6 minutes cold, its two-factor patterns moved to `TwoFactorTextScrubber` (47 and
60 mutants). The cap binds the same way: at 63 shards it fell to 166, under the 177 runnable
mutants `user-service-error-transformer.ts` held alone, so its field-violation parsing moved to an
injected `FieldViolationParser`; at 76 it was 139, one over the 138 runnable mutants
`graphql-sign-in-transformer.ts` holds alone, and was 146 once #331 and #150 grew the scope; at 96
it is 147, and two files were split to fit under it (see below).
File size was a poor proxy too: under the 30-shard
size packing a cold shard 11 drew 253 mutants and met the 15-minute kill switch before it finished.
`tests/unit/tooling/mutation-checker-config.test.ts` fails when the heaviest cold shard at the
workflows' count passes 240 scored mutants, so scope growth reddens a unit test before a shard meets
the kill switch, and it fails when the two matrices and their `MUTATION_SHARD_TOTAL`s (the slice,
run and merge steps) disagree, or when the shared baseline's cache key names a shard index or
hashes a packing input.

The shard count is a wall-clock lever: the split is balanced over the whole mutate scope, but an
incremental run only re-runs the mutants a diff invalidates, and those cluster by area. A diff
touching one area can therefore land most of its re-run cost in a single shard; 96 shards keep that
hot shard inside the `timeout-minutes` kill switch. Raise the count if a shard starts approaching
it — never the kill switch. The count went from 16 to 24 when Stryker 10's `CallExpression` mutator
added 164 mutants and a cold run pushed shards 5 and 14 into the 15-minute kill switch, and from 24
to 30 when the password-recovery files repacked the split so a cold shard 6 drew 443 mutants (the
next heaviest drew 291) and hit the kill switch at 250 tested; the same size packing at 30 capped
the heaviest shard at 240. It went from 30 to 40, with the switch to mutant weighting, when that
cold shard 11 kept meeting the kill switch and the two-factor files grew the scope until most cold
shards hit it. It went from 40 to 48 when a cold shard 32 (11 files, 250 mutants) met the kill
switch at 247 tested on two runs in a row; the app shell (#362) and two-factor (#331) branches take
the same count, so the two stay in lock-step. On 2026-11-09 the owner asked for fewer shards,
each allowed up to the 15-minute kill switch. A cold run at 44, which keeps the heaviest shard at
the same 139 weight units, still met the kill switch on two shards at 222 of 226 and 236 of 237
tested, each with six timed-out mutants, while the cold 48-shard run's slowest shard took 12.6 min.
Weight does not predict timed-out mutants, so the count stayed at 48. It went from 48 to 56 on
2026-11-10, at the owner's choice, when a fully cold run (the `timeoutMS` change invalidated every
cache) met the kill switch on shards 9 and 20 at about 206 runnable mutants per shard; shard 20
stopped at 176 of 214 tested with no timed-out mutant, so the cost was the count, not a hang. It
went from 56 to 63 on 2026-11-11, when the cold run the 60 s `timeoutMS` forced met the kill switch
on shards 12 and 22 after each had scored all 187 of its mutants with no survivor: shard 22 (no
timed-out mutant) spent 3.9 min starting and 11 min mutating, shard 12 4.5 and 10 with three timed
out, while every other shard but one finished inside 12 min. Both sat at the 1.05x cap, so the
count, not a hang, was again the cost. It went from 63 to 76 on 2026-11-18, when an incremental run
clustered 167 mutants of three heavily tested files onto one shard and hit the kill switch: shard 24
(`profile-section-form.tsx`, `error-handler.ts` and the two-factor settings styles) spent 2.9 min
starting and 1.4 min on its dry run, then scored 117 of the 167 with no survivor, about 4.5 s a
mutant, before it was cancelled, while the slowest other shard took 12.9 min. 76 is the highest
count at which every shard still holds within 1.05x the mean: at 77 the cap falls to 137, under
the 138 that `graphql-sign-in-transformer.ts` holds alone. At 76 the three files land on three
shards, the heaviest holding 103 of the mutants (about 12 min projected), but a shard filled to the
139 cap at that rate would still project to about 14.7 min, so a further raise needs the files over
the next cap split by responsibility first. It went from 76 to 96 on 2026-12-03, at the owner's
choice, when the user-service wiring (#416) raised the mean to 177 runnable mutants a shard and
a cold run met the kill switch on shards 23 and 60 (141 of 186 and 172 of 173 tested, no
survivor) and lost shard 3's runner, while the slowest shards that finished took 15.0 and 14.2
min. Two files held more than the 147 cap at 96 and were split by responsibility first: the
tile styles of `social-networks/styles.ts` (157) moved to `tile-styles.ts`, and the failure
tables of `graphql-profile-transformer.ts` (152) to an injected `ProfileFailureTransformer`. The
mutant cap alone left the light shards to absorb a pile of small files, so the file-spread check (no
shard over twice the mean file count) passed or failed by chance as files changed: 63 failed it once
a later commit added files. The packing therefore also
caps every shard at twice the mean file count. That cap is a hard bound rather than a target:
`total` shards at the cap always seat every sharded file, so the mutant fallback never has to
breach it, and the spread holds by construction while the scope has at least half as many sharded
files as there are shards (642 against 96 today). Below that, twice the mean is under one file and
`fileCap` clamps the cap to `max(1, …)`, so a shard holding one file is over twice the mean.

### Honest mutant classification (issue #171)

A mutation score is only worth enforcing if every mutant is classified for the reason the status
claims. Four settings in `stryker.config.mjs` keep that true, and
`tests/unit/tooling/mutation-checker-config.test.ts` fails the build if any of them regresses:

- **`checkers: ['typescript']`** (plugin `@stryker-mutator/typescript-checker`, pinned to the same
  major as `@stryker-mutator/core`) type-checks every mutant before it runs. Type-invalid mutants
  are reported `CompileError`, which `scripts/ci/mutation-report.ts` excludes from the denominator,
  instead of executing and being miscounted — crashing ones as `Killed` (a kill no assertion
  earned), limping ones as `Survived` noise.
- **`disableTypeChecks: false`.** Stryker's default injects `// @ts-nocheck` at the top of every
  sandbox file, which would blind the checker to every error and make it a silent no-op. Leave this
  off or the checker gates nothing. The test runner is unaffected: `jest.mutation.config.ts` uses
  ts-jest `isolatedModules`, so it transpiles without type-checking either way.
- **`jest.enableFindRelatedTests: true`.** With it off, each mutant run reloaded _every_ test file
  in the suite and was filtered down by `testNamePattern` only after the fact, so a mutant run cost
  a full-suite reload and reliably exceeded the timeout window. Every mutant then landed as
  `Timeout` — counted as detected, but earned by hanging rather than by an assertion. Turning it on
  restricts each run to the test files that actually reach the mutated file; mutants now come back
  `Killed` or `Survived` on their merits, and the full sharded run dropped from ~110 min to well
  under the CI budget. That selection is **not transitive**: `jest.mutation.config.ts` roots only
  the two test trees and the runner adds just the mutated file's own folder (with its subfolders),
  so Jest records no dependency edge through any other `src/` module, and a test is selected only
  when it imports the file directly, through a module under that folder, or through a helper under
  `tests/unit` or `tests/integration`. A file high in the tree widens its own selection with it:
  `src/app.tsx` roots all of `src/`, and `src/modules/user/index.ts` the whole user module. A test
  that reaches the file through a parent component is listed in `coveredBy` by the dry run but
  never runs against the mutant, so its assertion kills nothing and the mutant comes back
  `Survived` with `testsCompleted` below its `coveredBy` count — the shape of the 48 survivors
  issue #330 killed by moving each assertion into the unit's own test file.
  A unit's behavioural assertions therefore live in its own direct test. Adding `./src` to
  `roots` would make selection transitive, and was measured against this tree with Jest's own
  haste map and resolver: the mutant-weighted number of test files a mutant run loads rises from
  25,584 to 194,773 (7.6×, 9× for the median file), which would push shards past the 15-minute
  kill switch and bring back the `Timeout` inflation above. Take it only with the shard
  wall-clock re-measured and the shard count raised first.
- **`timeoutMS: 60000`.** Stryker calls a mutant run a hang when it outlasts this allowance plus
  `timeoutFactor` times the covering tests' net time, and the net time leaves out the cost of
  loading every related test file, which a high fan-out file pays on each run. At the default
  5 s a CI runner timed out 98 of the 103 `pii-text-scrubber.ts` mutants and 36 of the 86
  `ui-form/styles.ts` ones, every one of them killed by an assertion on a laptop, so they were
  scored `Timeout` without a reason and each killed and restarted its test runner, which is what
  pushed those shards to the kill switch. 20 s covered those two files but not
  `lazy-catalog-loader.ts`, whose seven mutants each load 106 related component tests: at 20 s the
  cold 56-shard runs scored six of them `Timeout` and restarted a runner for each, and on
  2026-11-11 that cost alone held shard 5 at 102 of 103 tested when the kill switch fired. 60 s
  lets those runs finish and score on their assertions; a real hang now costs 60 s, and there are
  few of those.

`typescriptChecker.prioritizePerformanceOverAccuracy: true` lets the checker type-check
independent mutants in one pass. It is a deliberate accuracy-for-speed trade: the plugin only
groups mutants whose files do not reference one another, and when an error cannot be tied to a
mutant in the group it re-checks those mutants individually — but a mutant can still be credited
with a neighbour's error in a dependency shape the grouper treats as independent. Turn it off when
a published baseline has to be exact per mutant; the two-file probe that measured 1m03s with it on
took 12m54s with it off. The checker compiles
[`tsconfig.stryker.json`](tsconfig.stryker.json) — the root tsconfig narrowed to `src/**/*`, the
only tree that is mutated — because the checker builds a full program per worker and compiling
`scripts/`, `docker/`, `lighthouse/`, `tests/`, and `.storybook/` alongside it costs time and
memory for files that hold no mutants. Never widen `disableTypeChecks` or drop the checker to make
a run faster; that trades the gate's honesty for wall-clock.

`thresholds` in `stryker.config.mjs` is a coherent band `{ high, low, break }`, now flat at
`{ 100, 100, 100 }`: every mutant Stryker scores is detected, so any survivor is a regression.
**Ratchet policy:** never lower `break` to make CI pass, never narrow the mutated scope to dodge a
survived mutant, and never add a coverage suppression — fix survived mutants with real assertions.

**The one exception: a provably equivalent mutant.** A mutant that no test can ever kill, because
the mutated program is behaviourally identical to the original, is not a coverage gap — leaving it
`Survived` misreports the suite exactly the way the `Timeout` inflation this issue removed did.
Two remedies, in order:

1. **Adopt the simpler program.** An equivalent mutant is a proof that a piece of source does not
   matter. `(err.message ?? '')` after an `instanceof Error` guard, `.catch(() => '')` whose `''` is
   only ever read for falsiness, `value.length >= 2` after a regex that already forces three
   characters, a duplicated `typeof` guard behind another one — deleting the dead half removes the
   mutant and leaves better code. Prefer this every time it is available.
2. **Annotate it, with the proof.** Where no honest refactor exists, a
   `// Stryker disable next-line <Mutator>: <reason>` on the line above reports it `Ignored` — the
   same out-of-denominator status `ignoreStatic` already relies on. The reason must state _why_ the
   two programs cannot be told apart, not that a test was hard to write. **Placement is
   load-bearing:** Stryker reads the directive from a node's `leadingComments` and keys
   `next-line` off _that node's_ line, so the comment has to lead a node starting on the mutant's
   own line. Any node will do: `ui-password-field/index.tsx` leads the whole `const toggle = …` statement
   and its inline deps array is annotated fine. What fails is a comment with no node to lead —
   dangling at the end of a block, the natural-looking spot above `}, []);`, it attaches to nothing
   and is silently ignored. For that shape write the call expanded, with the deps array on its own
   line under the directive.

Eighteen directives are annotated today, at two mutators. Seventeen are `ArrayDeclaration` on a
React hook dependency array, and they come in two shapes. Eleven are empty: `ArrayDeclaration` rewrites
`[]` to `["Stryker was here"]`, and React compares deps element-wise with `Object.is`, so a
constant one-element array is equal on every render and the effect or memo fires exactly as it
does with `[]`. Six annotate a **non-empty** array, which `ArrayDeclaration` empties instead,
and each is equivalent for a reason worth stating separately:

- `use-login-submitter.ts` annotates `[run, loginControllersRef]`: `run` is the `SignInRun` that
  `useSignInSubmit` holds in a `useState` initializer, built once on mount and never set again,
  and `loginControllersRef` is a `useRef` box, so neither identity ever changes and an emptied
  list memoizes exactly the same callback.
- `use-login-submitter.ts` also annotates `[login]` on `handleLogin`: `login` is that same
  memoized callback, so its identity never changes either.
- `use-profile-save.ts` and `use-email-resend.ts` (issue #330) annotate `[provider]`, the deps of
  the `run` callback handed to `useAbortableSubmit`. `provider` comes from
  `useService(AUTH_TOKENS.ProfileProvider)`, which memoizes `container.resolve` on the token, and
  the token is a module constant; `src/modules/user/features/settings/di.ts` (`UserSettingsRegistrar`,
  which `src/modules/user/config/di.ts` composes) binds it with `registerSingleton`, so every resolve
  returns the same instance. The identity of `provider` is
  therefore fixed for the component's lifetime, and an emptied list memoizes the same `run`.
- `challenge-code-field.tsx` (issue #331) annotates `[setFocus]` on the effect that focuses the
  code field when the challenge mounts. `setFocus` comes from `useFormContext`, and react-hook-form
  hands out one `setFocus` per form for the form's whole lifetime, so an emptied list runs the
  effect exactly once, as `[setFocus]` does. jsdom shows no focus from that call, while the e2e
  spec pins the first cell focused on arrival, so only a test that fakes a changing `setFocus`
  could tell the two apart.
- `use-social-callback-relay.ts` (specs/social-sign-in) annotates `[loader, run]`, the deps of
  the effect that settles one social sign-in relay. `loader` is held in `useState` by
  `use-auth-provider-loader.ts`, `run` is a `useState` initializer in `use-social-callback.ts`,
  and the callback page remounts its content on every history entry (keyed by `location.key`),
  so neither identity changes while the effect is mounted and an emptied list runs it exactly as
  often.

Hoisting any of these literals to a named constant would remove the mutant, but
`react-hooks/exhaustive-deps` (an `error` here, issue #164) rejects a deps argument that is not an
array literal, so there is nothing left to change.

The eighteenth is an `ObjectLiteral` mutant in `create-new-password-form.tsx` (issue #315), on the
`{ name: 'newPassword' }` argument of the `useWatch` call in `ConfirmationRecheck`, which
re-validates the confirmation field when the new password changes once the confirmation is touched
or the form was submitted. The mutant empties it to `{}`, so `useWatch` subscribes to the whole
form and the effect also re-runs on edits to the other fields. The only other field the user edits
is `confirmPassword` itself, and the effect only triggers in that same armed window, where the form
(`onTouched` mode, react-hook-form's default `onChange` re-validation after a submit) already
re-validates the confirmation on every change; the extra `trigger('confirmPassword')` recomputes
the same result and no rendered state differs. Narrowing the watch is what the source should say,
so the annotation stays rather than the simpler-looking `{}`. Adding a nineteenth needs the same
standard of proof, and a non-empty array needs the stability argument spelled out, not assumed.

The enforced floor is **100%**: `break = 100`, so a single surviving mutant fails the gate. The
mutate scope is the 713 files counted under "Mutation testing scope and baseline" above; not all of
them produce scored mutants — the 71 unsharded ones hold no runnable mutant (re-export barrels,
token modules, route maps), and a sharded file whose only mutants are static is skipped by
`ignoreStatic`.

**The merge is ownership-authoritative.** Shard membership is packed by mutant count, so editing a
file can move it to a different shard. Each shard now slices the shared baseline to the files it
owns, so its report should hold no other file; a report that does carry one (an unsliced or stale
incremental file, which is what every shard restored by key prefix before issue #409) would keep a
moved file's old result. Merging on "first occurrence wins" then lets a
status decided against different source outrank the shard that actually re-ran the file, which is
how a run once reported three survivors that every owning shard had already scored as `Ignored`.
`merge-mutation-reports.ts` therefore rebuilds the same packing through the same
`packMutateShards` the shard config slices, keeps each file only from the shard that owns it, and
reports how many stale results it dropped. It also fails when a sharded file is missing from its
owner's report: that means the merge packed the scope differently from the shards, and keeping
only owned files would then silently score fewer files than the scope holds. The files the packing
leaves to no shard stay in its view as `unsharded`: they have no owner, so a result a stale
incremental report still carries for one is discarded, and the merge prints how many there are.
Do not "fix" a disagreement between shards by re-running until the ordering favours the answer
you want.

**One incremental baseline, sliced per shard (issue #409).** Each shard used to restore the
incremental report its own matrix index saved, so a repack sent every moved file cold even when
another index's cache held reusable results for it. Merging `main` into PR #402 repacked 77% of
the files that way, and shard 14 ran all 15 of its files cold, `observability-core.ts` (44
mutants, 35 related test files) among them, until the kill switch stopped it. Now the merge job
runs `make merge-mutation-baseline`, which unions the shard reports into one Stryker incremental
report and saves it as one cache, and every shard restores that baseline and runs
`make slice-mutation-baseline` before Stryker. The union gives each distinct test one id, keyed the
way Stryker matches tests (file, start position, name), and rewrites every `coveredBy` and
`killedBy` to it, because each shard numbers its tests from zero. The slice keeps the shard's
files and the test files their mutants point at: Stryker carries every result of a file outside
its mutate scope into its own report, so a shard handed the whole baseline would report the whole
scope. A file whose shard failed keeps its previous result only while every test file behind that
result is unchanged; a result decided against a test that has since changed would otherwise be
reused without a re-run, because the baseline would already hold the new test source. The cache
key hashes what decides how a mutant is classified (the Stryker and Jest mutation configs, the
tsconfig chain, the lockfile, the container inputs) and nothing about the split, so changing the
shard count or the packing no longer starts every shard cold. The weekly full run still mutates
cold and from scratch, and its merge job refreshes the baseline. Only the merge job saves the
baseline, so a run that a newer push cancels (`cancel-in-progress: true`) saves nothing and the next
run redoes the finished shards' work from the last completed baseline; no run is colder than that.
Refreshing and saving are bookkeeping, not the gate: both continue on error under a 2-minute step
timeout, the save waits for a successful refresh, and a run that saved nothing leaves a
`::warning::` while the gate still decides on the shard reports. Discarding a baseline a buggy
script wrote is a cache purge ("Discarding a bad baseline" in `CONTRIBUTING.md`).
Never save per shard under the baseline prefix: `restore-keys` returns the newest match, so the next
run would restore one shard's slice as the whole baseline and send every other file cold. The
logic is in `scripts/ci/mutation-baseline.ts`, unit-tested in `tests/unit/mutation-baseline.test.ts`.

**How this number was reached, and why the earlier one was not comparable.** The previously
recorded baseline (92.5%, `break` = 90) was measured before honest classification: 2405 of its 2410
"detections" were `Timeout` with an empty `killedBy` — including boolean flips in `src/app.tsx` that
cannot hang — so it scored how often a mutant outran the timeout window, not how often an assertion
caught one. The same suite, unchanged, scored **59.9%** once mutants were classified on their
merits. `break` was re-derived to 57 at that point, then ratcheted back to 90 as real assertions
were added (issue #121's work): 60.0% → 65.1% → 80.5% → 91.4% → 91.9%. Merging `main` widened the
scoring set from 159 files to 173 and dropped the merged score to 89.99%, one mutant below the
floor; killing those survivors — 113 of them static style tokens the isolated-load pattern below
reaches — took it to 96.8%. The last 58 closed the gap to 100%: 29 fell to new assertions, 18 were
equivalent mutants removed by adopting the simpler program, and 11 are the annotated hook
dependency arrays above. Every point of that came from tests or from deleting dead source, not from
narrowing scope or relaxing the gate.

**Static values need loading inside the test.** A mutant in a top-level object literal, const map or
`styled()` call is evaluated at import. `ignoreStatic: true` reports the purely static ones as
`Ignored`, out of the denominator; the trap is the one that _also_ picked up per-test coverage,
credited to whichever unrelated test happened to load the module first. It still counts, but
`findRelatedTests` restricts the run to files importing the mutated module and the coverage-derived
test filter then restricts it to that mis-credited test name, which none of them declare — so the
mutant comes back `Survived` with `testsCompleted: 0` and no assertion can ever reach it. Load such
modules with `jest.resetModules()` plus an `import()` inside the test body (or
`jest.isolateModulesAsync`) so the literal is evaluated during the test. This moved 154 mutants from
`Survived` to `Killed` in a single run. `tests/unit/utils/isolated-module.ts` wraps the pattern.

**A test helper must not value-import a small production leaf that a test-only equivalent can
replace.** A helper under `tests/unit` is inside Jest's roots, so every test that uses it becomes a
related file of each module it imports, and a call it makes inside the test covers that module's
mutants for that test. Each mutant then re-runs all of those tests. `lazy-catalog-loader.ts` holds
seven mutants, and the nine `tests/unit/utils/create-*-locale-i18n` helpers called it in every test
that needed a lazy catalog: on main's green run at `81d253b7` (2026-11-26) each mutant re-ran about
1,300 tests, 133 to 229 s apiece and 1,189 s of runner time, two of them timing out, and from
`3c10332d` on it pushed whichever shard held the file past the 15-minute kill switch. The helpers
now register through `tests/unit/utils/add-test-catalog.ts`, which makes the same
`addResourceBundle` calls, and the loader's own suite pins that the two register the same bundles.
The loader stays scored: production still registers through it at module load, and its own suite
covers all seven mutants and kills each one, as applying every mutant by hand confirmed.
`tests/unit/tooling/lazy-catalog-loader-fan-out.test.ts` asks
`scripts/ci/mutation-related-tests.mjs` for the loader's related test files, the set Stryker
re-runs, and fails unless it is those two suites alone: the platform suite and the crm
`tests/unit/utils/lazy-catalog-registration.test.ts`, which registers the crm catalogs through
the `./locale-catalog` key (Story 2.8).

### Route coverage inventory (issue #169)

The browser-level suites are hand-written, and nothing verified they tracked the route table —
which is how `notFound` reached production with zero e2e, visual, or Lighthouse coverage.
`make check-e2e-route-coverage` (first step of the `e2e testing` job, so a miss fails in seconds)
reconciles every key in `src/routes/route-paths.ts` and the user module's
`src/modules/user/lib/route-paths.ts` (a key may sit in one of the two only) against
[`tests/e2e/route-coverage.tsv`](tests/e2e/route-coverage.tsv), which names the spec that
actually exercises each route.

Validation runs in both directions: a route with no row, a row for a route that no longer
exists, a row naming a missing spec, a spec outside its suite root, and a route that is both
allowlisted and covered all fail. An `allowlisted` row also expires on its own: the gate scans
`src/` for `path: ROUTE_PATHS.<key>` bindings and fails a row whose route a contract already
registers, so a justification that is only true for now ("nothing renders it yet") cannot
outlive the flow that invalidates it. Route path _values_ are deliberately never matched against
spec text — `/` appears in every spec (so `home` could never fail) and `*` appears in none (so
`notFound` could never pass); the manifest maps route **keys**.

**Adding a page:** land the route contract (see "Route Registry"), then add its manifest rows.
A route intentionally out of browser scope takes an `allowlisted` row with a stated reason and
must not also carry a suite row.

### Scheduled flake budget (issue #186)

`playwright.config.ts` defaults to `retries: 0`, so on a pull request a flake is already a hard
red.
What was missing is the other half: Playwright can only classify a test as **flaky** (failed,
then passed on retry) when it is allowed to retry, so a binding zero-flake bar has to run
somewhere with retries on. That is `nightly-flake-audit.yml`.

| Toggle                     | PR lanes  | Nightly audit |
| -------------------------- | --------- | ------------- |
| `PLAYWRIGHT_FLAKE_RETRIES` | unset (0) | `2`           |
| `PLAYWRIGHT_JSON_REPORT`   | unset     | set           |
| `PLAYWRIGHT_FAIL_ON_FLAKY` | unset     | `1`           |

All three are inert unless set, so the required `e2e testing` and `visual tests` checks behave
exactly as before. `docker compose exec` does not carry host environment across the container
boundary, so `make test-e2e-flake-audit` / `make test-visual-flake-audit` inject them with `-e`
(the same reason `PLAYWRIGHT_DEV_MODE` is passed through `env` on the `ENV=dev` branch);
`make print-flake-env` echoes them from inside the container as proof they arrived.

`make check-flakes` then enforces `FLAKE_BUDGET` (0) over the JSON report, keeping the two
signals distinct: exit 1 = flake-budget breach, exit 2 = hard failure or an untrustworthy
report. `scripts/ci/report-flake-audit.sh` files or updates one `flaky-tests` issue naming the
offending specs, commenting only when the offending set or its flaky/hard-failure split changes.
A suite that produced no summary is routed as an offence, never as a pass.

**No suppression:** satisfy the budget by fixing the nondeterminism. Raising `FLAKE_BUDGET`,
re-running until green, and re-baselining a visual snapshot to force a pass are all out of
policy — the same root-cause rule the ESLint, TypeScript, metrics, jscpd, and performance gates
follow.

### Accessibility acceptance standard and axe gates (issue #118)

The binding conformance target is **WCAG 2.1 Level AA**, written down in
[`docs/accessibility/acceptance-standard.md`](docs/accessibility/acceptance-standard.md) together
with the definition of done and the exception process. Before it, accessibility rested on two
probabilistic signals — `jsx-a11y` lint heuristics and a Lighthouse category score on two URLs —
and the one keyboard test that existed wrapped every assertion in `if ((await count()) > 0)`,
which never fired because the page serves `uk` while the spec hardcoded English text.

Two axe-core layers now run in CI, both importing one rule set (`WCAG_AA_TAGS` in
[`tests/utils/a11y/axe-config.ts`](tests/utils/a11y/axe-config.ts): `wcag2a`, `wcag2aa`, `wcag21a`,
`wcag21aa`) and one allowlist (`A11Y_EXCEPTIONS`, same file):

- **Component** — `jest-axe` through `expectNoA11yViolations(container)` over the real `UI*`
  components and pages in `tests/unit/a11y/`. jsdom cannot evaluate `color-contrast` or
  `link-in-text-block` (no layout, no canvas; axe 4.13 reports the gap via `console.error`, which
  the console gate rejects), so those two are disabled there and WCAG 1.4.3 is owned by the
  browser lane. `toHaveNoViolations` is registered in `jest.setup.ts` and
  `tests/mutation/setup.ts`.
- **Route** — `@axe-core/playwright` through `expectNoAxeViolations(page)` on every route in
  `src/routes/route-paths.ts` and `src/modules/user/lib/route-paths.ts`
  (`tests/e2e/a11y/routes.a11y.spec.ts`), plus an explicit
  no-positive-`tabindex` assertion, in all three desktop engines.
- **Keyboard** — `expectTabOrder(page, stops)` in [`tests/utils/a11y/keyboard.ts`](tests/utils/a11y/keyboard.ts)
  asserts each stop is exactly one Tab away, is `:focus-visible`, and (where the focus style is
  static) that its computed style changed; `tests/e2e/a11y/sign-in-keyboard.a11y.spec.ts` drives
  the sign-in form with the keyboard only, including Space on the password toggle, Enter
  submission and the `aria-invalid` / `aria-describedby` error semantics.

`make test-a11y` runs both halves (`test-a11y-unit` in the dev container, `test-a11y-e2e` against
the production stack); the `accessibility testing` workflow runs them as two jobs on every pull
request, distinct from `static testing` and `performance testing`.

**Exceptions are scoped, never rule-wide.** An `A11yException` names one rule id, a CSS selector
the offending element must match (`Element.matches`, so axe's hashed emotion class strings are
not valid scopes and `*` is rejected by the filter), a reason and a tracking issue;
`applyA11yExceptions` drops only the matching nodes and keeps every other node of the same rule.
The allowlist today carries fourteen `color-contrast` entries rooted in the Figma palette tokens
(`#1EAEFF` primary, `grey[50]` `#969B9D`, the `UILink` theme dropping the palette, the
error-page primary actions and decorative status digits, the sign-in "Забули пароль?" brand
text link at 2.45:1 by the product owner's DEV-67 decision, issue #309, the password-recovery
in-card link buttons "До входу" and "Запросити нове посилання", white on `#1EAEFF` at 2.45:1,
issue #315, the recovery cards' "Назад" back link in the Figma `#969B9D` at 2.81:1 by the user's
decision on issue #315, the settings greeting "Вітаємо!" in `#969B9D` at 2.81:1 by the product
owner's call on issue #330, and the current navigation row and sub-item, Figma's active `#0399ED`
on the 10 % `#1EAEFF` tint at about 2.8:1 by the owner's OQ-14 decision, issue #362, the
two-factor challenge's "Назад" back control in the Figma `#969B9D` at 2.81:1 by the owner's
decision of 2026-11-04, issue #331, and the social sign-in callback's primary action, white on
`#1EAEFF` at 2.45:1 by the owner's decision of 2026-11-19, specs/social-sign-in, and the
e-mail link result card's settings link, white on `#1EAEFF` at 2.45:1, PR #416), tracked in
issue #276 and deleted when it closes. Each entry is a known WCAG 2.1 AA non-conformance kept by owner
decision, not a pass; the owner re-confirmed the current navigation row on 2026-11-09.
`tests/unit/a11y/a11y-gate.test.tsx` pins that a nameless button and an `alt`-less image really
fail, that a wildcard is never honoured, and that every entry carries all four fields.

**No suppression:** fix the defect at the source, or add a scoped entry with its tracking issue —
never `eslint-disable`, an `axe.configure` rule removal, `test.skip`/`test.fixme`, or a
conditional around an assertion (`playwright/no-conditional-in-test` is `error`).

### CI job hygiene: timeouts, runner Node pin, codecov.yml (issue #144)

Every job in every workflow declares `timeout-minutes`, sized at roughly twice the slowest of the
last eight successful runs, rounded up to the next five minutes, with a 15-minute floor for jobs
that build a Docker image and 5 for API-only jobs; the ceiling is two hours. Every
`actions/setup-node` step reads `node-version-file: '.nvmrc'` instead of a repository variable, so
the runner Node cannot drift from the Dockerfile base image or `engines.node`, which
[`tests/unit/tooling/ci-job-hygiene.test.ts`](tests/unit/tooling/ci-job-hygiene.test.ts) holds
to one version. The same test fails the build on an unbounded job, a literal `node-version`, a
`waitForTimeout(` anywhere under `tests/e2e` or `tests/visual`, or a `codecov.yml` whose statuses
are informational.

The visual helpers wait on conditions rather than the clock:
[`tests/visual/wait-for-stable-dom.ts`](tests/visual/wait-for-stable-dom.ts) resolves once
`document.readyState` is `complete`, `document.fonts.status` is `loaded`, and a fingerprint of the
DOM and the scroll position has held for five consecutive frames, replacing the two 3-second sleeps
in `stabilize-page.ts` and the 300 ms sleep in the auth-skeleton spec (≈6 s per snapshot across 244
visual tests). The scroll position is in the fingerprint because a full-page WebKit capture draws a
`position: fixed` element (the bell's caret card) where it sits at the current scroll offset.

**What the issue asked for and this repository cannot use as written:** an `actions/cache` step
for the Bun cache does not apply — no workflow runs `bun install` on the runner; every install
happens inside the Docker build that `make start` performs (measured at ~2:15 of a ~4:00 unit job).
Browser layers are already a digest-pinned image (`docker-compose.test.yml`), and the flaky-test
controls landed as the nightly flake audit (issue #186).

**Dev-image layer caching was measured and reverted (issue #136).** Building the dev image with
`docker/build-push-action` against a `type=gha` cache and loading it into the runner's Docker
(`load: true`) made every job slower, even on a second push that read the cache: unit 4:20 → 5:52
(7:51 on the first push), static 3:40 → 5:22 (8:27), integration 2:52 → 4:27 (5:30), bats 2:30 →
3:22 (5:28). Exporting the image from the BuildKit container into the Docker daemon took ~97 s on
a cache-reading run, more than the uncached build plus container start it replaced (83–93 s in a
mutation shard), and the extra time pushed a mutation shard past its 15-minute kill switch. A
cache that skips that export — a registry cache the default Docker driver builds from — is the
remaining option, and would have to be measured against the same job timings before it lands.

### Image hardening: digest pins, health signals, verified Bun (issue #139, item 4)

Three properties every image in the repository now carries, pinned by
[`tests/unit/tooling/image-hardening.test.ts`](tests/unit/tooling/image-hardening.test.ts):

- **Every registry `FROM` is pinned by digest** (`image:tag@sha256:…`) in `Dockerfile`,
  `Apollo.Dockerfile`, `MemoryLeak.Dockerfile`, `Mockoon.Dockerfile`, `Playwright.Dockerfile`
  and `tests/load/dockerfile`. A tag is mutable — the `python3` Alpine pin broke every
  Docker-based job when the tag moved under it — and a digest is not. The pin is a floor, not
  a freeze: the `docker` Dependabot lane (`.github/dependabot.yml`, directories `/` and
  `/tests/load`) raises it when a tag is re-pushed. The tag stays in the line so a human can
  read the version and so the Node single-version test keeps matching it. The Docker Official
  Images (`node`, `alpine`, `debian`) are pulled from `mirror.gcr.io/library/`, Google's
  pull-through cache of Docker Hub, which serves the same manifest digests. They used to come
  from `public.ecr.aws/docker/library/`, whose anonymous data allowance is shared by every
  GitHub-hosted runner and ran out near each month's end, failing random jobs with
  `429 Too Many Requests: Data limit exceeded` before any repository code ran.
- **Every image declares its health.** The long-running images carry the same probe their
  compose service runs, so an orchestrator outside compose restarts a dead container: the
  static server (`serve-base`, inherited by `production` and `test-harness`) curls port 3001,
  Apollo posts a `{__typename}` query to `GRAPHQL_PORT`, Mockoon fetches `/api/users`, the
  memory-leak harness runs `chromium-browser --version`. The two one-shot runners
  (`Playwright.Dockerfile`, the k6 image) declare `HEALTHCHECK NONE`: a container that idles
  until `docker compose exec` drives it, or exits when its scenario ends, has no health to
  report, and saying so explicitly is what keeps the test from passing vacuously.
- **Bun is installed from a checksum-verified release archive.**
  [`scripts/docker/install-bun.sh`](scripts/docker/install-bun.sh) replaces
  `curl https://bun.sh/install | bash` in all four Bun images: it picks the archive the way
  the upstream script does (architecture, musl or glibc, the AVX2 baseline fallback on x64),
  downloads it from the GitHub release, checks it against a SHA256 pinned in the script from
  the release's `SHASUMS256.txt`, and only then unzips it and proves `bun --version` runs. An
  unknown architecture or a version with no pinned digest fails the build. **Bumping Bun** is
  four edits in one change: `packageManager` in `package.json`, `ARG BUN_VERSION` in each of
  the four Dockerfiles, and the six digests in the script; the test holds them together.
  `MemoryLeak.Dockerfile` now installs with `--frozen-lockfile` like every other image.

Verified locally: the installer under glibc on the host and under musl in a two-layer probe
built `FROM` the digest-pinned Node image; `hadolint` clean on all six Dockerfiles;
`make lint-shell` covers `scripts/docker/*.sh`. The full `production` build is exercised by
the `security testing`, `supply-chain security`, `sbom` and `dockerfile performance`
workflows on the pull request. Not done here, and still open in issue #139: the CD pipeline,
CDN delivery, rollback runbook and in-repo IaC.

**No suppression:** satisfy the test by pinning, probing or verifying — never by moving an
image out of the file list or reverting to the unversioned installer.

### apt pins resolve from a snapshot archive (issue #300)

A digest pins the base image, not the package archive the image installs from. Every `apt-get
install` pins exact versions (hadolint `DL3008`), and the live Ubuntu and Debian archives drop a
version the day a security update supersedes it: a jammy curl USN removed `7.81.0-1ubuntu1.27`
and turned every job that builds `Playwright.Dockerfile` red with
`E: Version '7.81.0-1ubuntu1.27' for 'curl' was not found`. Each apt stage therefore rewrites its
sources, in the same `RUN` as `apt-get update`, to a fixed-timestamp snapshot whose contents never
change:

| Stage                   | Base             | Archive host                  | ARG               |
| ----------------------- | ---------------- | ----------------------------- | ----------------- |
| `Playwright.Dockerfile` | Playwright jammy | `https://snapshot.ubuntu.com` | `UBUNTU_SNAPSHOT` |
| `Dockerfile` `rca`      | `debian:13-slim` | `http://snapshot.debian.org`  | `DEBIAN_SNAPSHOT` |

The Ubuntu stage reads `ubuntu/<ts>` for the release, `-updates` and `-security` suites; the
Debian stage reads `archive/debian/<ts>` and `archive/debian-security/<ts>`.

The sources file is written whole rather than edited with `sed`: the Playwright base images do not
agree on a mirror (`v1.61.1` reads `archive.ubuntu.com`, `v1.63.0` `azure.archive.ubuntu.com`), and
a substitution that stops matching falls back to the live archive in silence. The Debian stage sets
`Check-Valid-Until: no` because the `-updates` and `-security` Release files in a snapshot carry a
`Valid-Until` a few days out; the `Signed-By` keyring still verifies every index. The Ubuntu
snapshot Release files carry no `Valid-Until`, so that stage needs no such option. The Debian stage
uses plain `http`, as the base image does, because `ca-certificates` is one of the packages it
installs; apt authenticates the archive by signature, not by transport.

**Bumping a snapshot** is one reviewed edit per image: set the ARG to a newer
`YYYYMMDDTHHMMSSZ`, then re-pin each package to the candidate that snapshot serves — run
`apt-get update && apt-cache policy <pkg>` in the base image with the snapshot sources, or read
the `Packages` index under `<snapshot>/dists/<suite>/main/binary-amd64/`. Re-check it whenever the
base image moves: a snapshot older than the base can pin a package below the version the base
already ships, or offer one whose dependencies the base has outgrown, and `apt-get install`
refuses both. Bump the snapshot only when that check fails, because a snapshot no other job reads
downloads slowly from CI (see the Playwright stage below). The `debian` base records its own build
snapshot as a comment in `/etc/apt/sources.list.d/debian.sources`, which is a good floor.
Dependabot does not move either ARG.

**The Playwright stage installs only what its base image lacks** (`make` and `unzip`; `bash` and
`python3` are pinned at the versions the base already ships) and no compiler: no dependency builds
a native addon, so `bun install --frozen-lockfile` needs none. That keeps it on the
`20250925T000000Z` snapshot every branch uses, so the files are warm. Moving to the Playwright 1.65
base, a newer snapshot downloaded at 120–210 kB/s from CI, spent 10–14 minutes of the build in
`apt-get` and timed out every Playwright job (#387), while the warm snapshot serves the same bytes
at several MB/s. A snapshot older than the base still cannot install a package that depends on a
library the base ships newer (`g++` on `libc6`), so add a package here only after running that
`apt-get install` check against the base image. #387 moved the base to Playwright 1.65 and kept
this snapshot under the rule above: the check passes for every package the stage still installs.

`tests/unit/tooling/image-hardening.test.ts` fails when an apt stage reaches `apt-get update`
without rewriting its sources to a snapshot host built from a `*_SNAPSHOT` ARG, when a package is
installed without an exact version, and when the suite codename stops matching the base image
(the Playwright tag's `-jammy`, or a Debian major the test has no codename for). Its fixtures
prove the check flags both a stage that never rewrites its sources and one that rewrites them to
a live mirror.

**Alpine has no snapshot archive.** An Alpine branch keeps a single version of each package and
drops the old one on update, so the exact `apk` pins in `Dockerfile`, `Apollo.Dockerfile`,
`MemoryLeak.Dockerfile` and `tests/load/dockerfile` can rot the same way. They are not covered by
this change; when one breaks, re-pin it to the version the branch now serves.

**No suppression:** fix a rotted pin by moving the snapshot and re-pinning — never by unpinning a
package, adding a hadolint ignore, or pointing a stage back at the live archive.

### Release train (issues #138, #185, #136)

`autorelease.yml` is a reusable workflow (`on: workflow_call`) with no trigger of its own: the
`release` job of `main verification` calls it with `needs: [lint, unit]`, passing the two release
App secrets by name, so a release is only ever cut from a commit whose merged tree passed
`make lint`, `make codegen-check` and `make test-unit-all`. Its `tip` job
(`scripts/ci/check-release-tip.sh`) first compares the tip of `main` with the verified commit and
skips the release with a notice when `main` has moved on — the newer push is verified and released
by its own run. The `build` job runs `make check-release-version` before the changelog action —
`package.json`'s version must be at least as high as every `v*` tag, so the computed bump can never
collide with an existing tag — runs the action with `git-push: false`, pushes the branch ref before
the tag ref (a declined branch push strands nothing), creates the GitHub Release with the
production bundle attached (`make release-tarball`), pushes the deployable image to GHCR under the
version and commit tags (`make publish-image`, which records the pushed manifest digest through
`scripts/ci/push-release-image.sh`), attests both with SLSA build provenance, and then signs
both with keyless cosign — the image by that digest, the tarball into a
`crm-dist-<version>.tar.gz.sigstore.json` bundle uploaded beside it. It then attaches the
gate-policy pack (`make pack-gate-policies`, see "Gate-policy pack"), attests it the same way and
signs it into a `crm-gate-policies-<version>.tgz.sigstore.json` bundle. The release commit keeps the
changelog action's default `[skip ci]` marker, so it starts no verification of its own; that is
what replaced the old `paths-ignore` on `package.json` / `CHANGELOG.md`.
`make check-release-health` (`release health`, daily) reads the `release / …` jobs of the newest
`main verification` push run and files or updates one `release-broken` issue when one of them
failed or the newest tag has no release, tarball or image, and closes it on recovery; a run whose
lint or unit job failed skips the release and is left to `main-is-red`. Flow, versioning rules,
provenance and signature verification and recovery — including the branch-protection bypass the
release App needs on `main` — live in `CONTRIBUTING.md`, "Releases and the changelog";
`tests/bats/release_train.bats` pins the guards, the monitor, the image push, the workflow shape
and the make targets, and `tests/unit/tooling/main-verification.test.ts` pins the sequencing,
the attestation steps and the cosign signing steps.

### Contract gates: semantic diff and upstream drift (issues #177, #178)

`make codegen-check` is syntactic — it proves the pins agree and the generated artifacts are
fresh. Two gates close what it cannot see; both are documented in full in
[`src/api/contracts/README.md`](src/api/contracts/README.md).

- **`make contract-diff`** (`contract testing`, every PR) runs digest-pinned
  `oasdiff breaking --fail-on ERR` when `OPENAPI_SPEC_VERSION` moves against the base branch,
  and digest-pinned `graphql-inspector diff` (breaking changes fail; dangerous ones are only
  reported) when `GRAPHQL_SCHEMA_VERSION` moves; each half fast-exits 0 when its pin does not,
  and a fetch or tool failure is a red run. Acknowledged upstream breaks live in
  `src/api/contracts/breaking-changes-approved.txt` (oasdiff) and
  `src/api/contracts/graphql-breaking-changes-approved.txt` (exact whole-line
  graphql-inspector messages; `#` lines and blank lines approve nothing) — a reviewed diff,
  never an env-var bypass.
- **`make check-contract-drift`** (`contract drift`, weekly) reports when the pins fall behind
  user-service. It takes the latest upstream version as the maximum of `releases/latest` and the
  highest semver tag, because `releases/latest` is the most recently _published_ release rather
  than the highest one. A bare version gap opens a tracking issue but never reds the run; an
  upstream lookup failure always does.

### CodeQL SAST depth (issue #172)

`security-testing.yml` runs CodeQL with `queries: security-extended`, not the shallow default
suite — the default omits exactly the lower-precision queries a React SPA needs (DOM XSS,
client-side unvalidated URL redirection, prototype pollution, client-side request forgery).
It analyzes `pull_request` **and** `push` to `main`: without a `main` baseline, GitHub has
nothing to diff a PR against and every pre-existing alert reports as new. A weekly `schedule`
re-scans old code against new query-pack releases.

Findings do not fail the `Analyze` job; they are enforced by a repository ruleset that lives in
GitHub settings and is therefore recorded in
[`docs/governance/branch-protection.md`](docs/governance/branch-protection.md). Fix a finding at
the source — never by widening `paths-ignore`, dismissing it as "won't fix", or reverting to the
default suite.

### Supply-chain security (issue #140)

CodeQL scans the code; nothing scanned what ships — the git history, the dependency closure,
or the runtime image. Two workflows close that, and every job in them runs a `make` target: the
Makefile owns the digest-pinned scanner images (`TRIVY_IMAGE`, `GITLEAKS_IMAGE`), the severity
floor (`TRIVY_SEVERITY`) and the argument sets (`TRIVY_ARGS`, `GITLEAKS_ARGS`), so CI and a local
run cannot diverge. None of the targets is part of `make lint` — like `lint-zizmor`, they need
Docker but not the dev container. Trivy runs as the invoking user against a read-only mount of
the checkout and, for the image lane, against a `docker save` archive, so no job ever hands the
scanner the Docker socket.

`supply-chain security` runs three PR-blocking jobs on every pull request to `main`, and again
weekly and on `workflow_dispatch`:

- **`secret scan`** — `make scan-secrets` runs gitleaks over the **full git history**, redacting
  matches from the log (the job checks out with `fetch-depth: 0`; a shallow clone scans only the
  tip). It then runs `scripts/ci/assert-secret-scan-detects.sh`, which seeds a synthetic AWS
  access key id in a throwaway directory and fails unless the scanner rejects it — a positive
  control, so a ruleset that has gone dead cannot pass vacuously. `.gitleaks.toml` extends the
  default rules and carries exactly two allowlists: `src/api/generated/openapi.ts` (upstream
  OpenAPI documentation examples that `make codegen` emits verbatim) and the
  `ARG OPENAPI_SPEC_SHA256=<64 hex>` line in `Mockoon.Dockerfile` (a content checksum, not a
  credential). An entry names a generated path or an exact line shape and carries a
  `description`; it never disables a rule.
- **`dependency scan`** — `make scan-dependencies` runs Trivy over `bun.lock` and fails on a
  fixable HIGH/CRITICAL advisory in the **production dependency closure** — Trivy suppresses
  `devDependencies` unless `--include-dev-deps` is passed, and this lane does not pass it.
- **`image scan`** — `make scan-image` builds the `production` target — never `test-harness` —
  and runs the same policy over the image's OS packages and bundled libraries.

**Why the blocking scope is the production closure plus the deployable image.** At the time of
writing the full lockfile carries 37 fixable HIGH/CRITICAL advisories, every one in dev tooling.
A ReDoS in a test runner is a real finding but never reaches a browser, and blocking every pull
request on it would train contributors to route around the gate. The blocking lane therefore
scans what ships, and the **`full-tree dependency audit`** job (`make report-dependency-audit`,
weekly and on `workflow_dispatch`, never on a pull request) keeps the rest visible: it scans the
whole lockfile with `--include-dev-deps` and `--exit-code 0`, renders the findings as a Markdown
table (`scripts/ci/dependency-audit-report.mjs`) and upserts **one** `dependency-audit` tracking
issue through `scripts/ci/upsert-audit-issue.sh` — the same helper `contract drift` and the flake
audit use — commenting only when the advisory set changes. A scanner failure exits 1 rather than
reporting a clean audit; a clean tree prints "dependency audit clean; no tracking issue needed".
Dev-tooling debt accumulates in one issue instead of silently, and is paid down there.

`--ignore-unfixed` is deliberate in both lanes. An advisory with no released fix offers a
contributor no remediation, so failing on it would either stall every pull request or push the
repository toward an ignore file. The audit runs with the same flag, so an advisory enters the
tracking issue the week its fix ships.

**The deployable image ships no package manager.** The runtime base was `node:alpine`, whose
bundled npm and its `node_modules` were the bulk of the image findings, and the `dockerfile
performance` dive gate (`.dive-ci`, `highestWastedBytes: 20MB`) forbids the obvious fix of deleting
base-layer files in a later layer. The Dockerfile now resolves `serve@14.2.8` in a throwaway
`serve-tools` stage (`node:24.11.0-alpine3.21`) and builds `serve-base`
`FROM mirror.gcr.io/library/alpine:3.24` — pinned `curl`, `libgcc`, `libstdc++`, and
`libssl3` / `libcrypto3` at the patched OpenSSL and `busybox` / `ssl_client` at the patched
BusyBox (the base image can lag either fix), a
`node` user at uid/gid 1000 — copying in only `/usr/local/bin/node` and the resolved
`/usr/local/lib/node_modules/serve` tree. `serve@14.2.8` depends on `compression@1.8.2`, which
fixes CVE-2026-87776, so the stage no longer rewrites that dependency after install.
`production` and `test-harness` both build on
`serve-base`, so the harness image is the same runtime plus the seeded bundle. Measured: 280 MB →
57 MB, zero fixable HIGH/CRITICAL findings, hadolint and dive green. A new runtime binary is
resolved in `serve-tools` and copied in; npm, corepack and yarn never return to the runtime stage.
`NO_UPDATE_CHECK=1` stops `serve` from contacting the npm registry at container start, and the
`serve` bump (`14.2.0` → `14.2.8`) negotiates Brotli where the client accepts it, so measured
transfer sizes can only shrink against the Lighthouse resource budgets.

**The `dependencies` map is what the blocking scan scores.** `@apollo/server`,
`@module-federation/enhanced`, `tsconfig-paths-webpack-plugin` and `winston` moved to
`devDependencies` — none is imported from `src/`; they are the local GraphQL mock, an unwired
build plugin and node tooling — and the transitive `js-yaml`, which Trivy places in the
production closure, was re-pinned `4.3.0` → `4.3.2` in `bun.lock` (CVE-2026-84375). A package
that only a script, a mock or a build step
imports belongs in `devDependencies`, or the blocking scan scores a closure the browser never
loads.

**SBOMs.** The `sbom` workflow runs `make sbom` on every pull request, on `workflow_dispatch` and
on `release: published`: it builds the `production` image and writes CycloneDX JSON for the image
(`sbom/crm-image.cdx.json`) and the production lockfile closure (`sbom/crm-dependencies.cdx.json`),
uploaded as a 90-day workflow artifact. Its `attach to release` job runs on the release event and
on a `workflow_dispatch` that names a `release_tag`, signs each document with keyless
`cosign sign-blob --bundle` (the job's only addition to `contents: write` is `id-token: write`),
and `gh release upload`s both documents with their `.sigstore.json` bundles. The
release event reaches the workflow because `autorelease.yml` publishes with a GitHub App token; a
release created with `GITHUB_TOKEN` triggers no workflow at all. The workflow restores no cache
on purpose — a restored cache on a job that writes release assets is the cache-poisoning shape
zizmor flags.

Attachment is **best effort after publication**, not a gate in front of it: the release exists
before this workflow starts, so a failed `generate` or `attach` leaves a published release with no
inventory. That state is loud rather than silent — the `report a release without SBOM` job files
or updates one `sbom-missing` tracking issue (`scripts/ci/report-sbom-failure.sh`, through the
shared upsert helper) naming the tag and the retry command,
`gh workflow run sbom.yml -f release_tag=<tag>`, which regenerates the documents from that tag
and attaches them. Moving generation in front of `gh release create` belongs to the release
pipeline repair tracked in issue #138.

Add `supply-chain security / secret scan`, `supply-chain security / dependency scan`,
`supply-chain security / image scan` and `sbom / generate` to the branch-protection required
checks; until then they report but do not block. Do not add `full-tree dependency audit`,
`attach to release` or `report a release without SBOM` — none of them runs on a pull request.

**Honest scope.** Every release now carries SLSA build provenance (issue #136): the release
tarball and the GHCR image — by the manifest digest `docker push` reported — are attested with
`actions/attest-build-provenance`, signed through Sigstore with the workflow's OIDC identity, and
the image attestation is also pushed to the registry. Verify with `gh attestation verify` (see
`CONTRIBUTING.md`, "Releases and the changelog"). Beside the attestations, the image, the
tarball and both SBOM documents carry a keyless cosign signature (issue #136): Fulcio certifies
the workflow's GitHub OIDC identity, Rekor logs the signature, and no key or secret exists.
`sigstore/cosign-installer` is pinned to a full commit SHA and installs an exact cosign release.
The SBOMs are **signed, not attested** — `actions/attest-sbom` would bind them to the digest of
the image `make sbom` rebuilds, which is not the published manifest — so a signature proves
which workflow produced the document, not which shipped artifact it describes. Still **not**
implemented: no artifact-metadata storage record is created, the health monitor does not check
for the signature bundles, and nothing at deploy time enforces verification.
The dependency scan
scores the manifest's production closure, an over-approximation of the browser bundle —
tree-shaking drops code the lockfile still lists — so a finding can sit in a code path the bundle
never loads and still block until the dependency is updated. Scheduled CodeQL was already in
place from issue #172 and is not new here.
[`tests/unit/tooling/supply-chain-gates.test.ts`](tests/unit/tooling/supply-chain-gates.test.ts)
pins the digest pins, the severity and `--ignore-unfixed` policy, the `production` target, the
positive control, the two-entry allowlist, the workflow triggers, the SBOM signing steps and the
runtime-stage shape;
[`tests/bats/supply_chain.bats`](tests/bats/supply_chain.bats) pins the audit script's issue
routing, its fail-closed scanner path and the positive control's exit codes.

**No suppression:** satisfy a finding by updating or replacing the dependency, rebuilding on a
patched base image, or removing the secret from history and rotating it — never with a
`.trivyignore`, a widened gitleaks allowlist, a lowered `TRIVY_SEVERITY`, a dropped
`--exit-code 1`, or a narrower scan target. The same root-cause-not-suppression policy used for
ESLint, TypeScript, metrics, jscpd, and the performance budgets applies.

## Code Quality

```bash
make lint           # Run all linters
make lint-eslint    # ESLint
make lint-tsc       # TypeScript
make lint-commit-message     # Lint one commit message or squash header from stdin (see below)
make lint-commit-bot-message # Same, for a bot-authored message (see below)
make lint-commit-range       # Lint COMMIT_RANGE_FROM..COMMIT_RANGE_TO (see below)
make lint-md        # Markdown
make lint-dup       # jscpd copy/paste duplication gate (see below)
make lint-metrics   # rust-code-analysis complexity gate (see below)
make lint-prettier  # Prettier --check gate (verify-only, shares PRETTIER_FILE_GLOB; covers YAML)
make lint-shell     # ShellCheck over scripts, git hooks, Bats helpers (Docker, like lint-metrics)
make lint-actionlint # actionlint gate over the GitHub Actions workflows (Docker, like lint-metrics)
make lint-zizmor    # zizmor workflow-security gate (Docker; not part of `make lint`, see below)
make lint-compose   # docker compose config validation (schema, interpolation, duplicate keys)
make lint-lockfile  # bun.lock provenance gate (npm registry allowlist plus one pinned tarball)
make lint-licenses  # dependency license SPDX-allowlist gate over the production tree (see below)
make lint-ui-toolkit # installed ui-toolkit bytes vs committed sha256 digests (offline)
make update-ui-toolkit # rewrite config/ui-toolkit-checksums.json on a reviewed pin bump (networked)
make lint-docs      # documentation + ADR drift gates (see below)
make check-browser-support # browser matrix / polyfill drift gate (see below)
make check-adr-drift # ADR-required gate for architecture changes (CI/PR-only, see below)
make contract-diff  # semantic OpenAPI + GraphQL breaking-change gates on pin bumps (see above)
make check-e2e-route-coverage # route-coverage inventory gate (see above)
make check-auth-seed-gate # preloaded-auth seed bundle scan (Docker; not part of `make lint`)
make lint-security-headers # serve.json drift against config/security-headers.json (in `make lint`)
make security-headers-generate # regenerate the serve.json headers block from the policy
make check-security-headers # boot the production image and assert the header baseline (Docker)
make scan-secrets   # gitleaks full-history scan + seeded-key positive control (Docker; standalone)
make scan-dependencies # Trivy: fixable HIGH/CRITICAL in the production closure of bun.lock (Docker)
make scan-image     # Trivy: build the production image and scan it, same policy (Docker)
make sbom           # CycloneDX SBOMs for the image and the lockfile into ./sbom (Docker)
make report-dependency-audit # Full-tree Trivy audit to one tracking issue (scheduled; see above)
make lint-i18n      # en/uk locale-parity + undefined-key gate (see below)
make i18n-generate  # Regenerate src/i18n/localization.json from the i18n catalogs
make fmt-prettier   # Prettier
make fmt-qlty       # qlty fmt
make format         # Prettier + qlty fmt
make verify-scaffold # generate a throwaway module and gate it (see Scaffolding below)
```

Git hooks are managed by Husky v9. Run `make husky` after cloning **and after any Husky
upgrade** — v9 moved `core.hooksPath` from `.husky` to `.husky/_`, and a clone that skips it
runs no hooks at all. The hook scripts keep their `#!/usr/bin/env sh` shebang (`make lint-shell`
fails `SC2148` without it) but no longer source `_/husky.sh`, which v9 removed.
Agents should run `make format` before `make lint`. Formatting is intentionally
separate from the `lint` verification suite.

The three `lint-commit-*` targets are **not** part of `make lint` — they need a commit header
or a commit range as input and are driven by the `commitlint` PR workflow.

### Dependency license policy (issue #191)

`make lint-licenses` fails the build on any **production** dependency (direct or transitive)
whose SPDX license is not satisfied by the allowlist. It enumerates the production tree with
[`license-checker-rseidelsohn`](https://github.com/RSeidelsohn/license-checker-rseidelsohn)
(`--production --excludePrivatePackages --json`) and evaluates each license **semantically** via
[`spdx-satisfies`](https://www.npmjs.com/package/spdx-satisfies) in `scripts/ci/check-licenses.mjs`
(both pinned in `devDependencies` + `bun.lock`). Semantic evaluation is required, not a literal
`--onlyAllow` match: `(MIT OR Apache-2.0)` passes because an allowed operand suffices, `(MIT AND
BSD-3-Clause)` passes because both operands are allowed, `(GPL-3.0 AND MIT)` is **rejected**
because the AND binds you to GPL, and any unparseable/unknown string (`UNKNOWN`, `SEE LICENSE IN
…`, a guessed `MIT*`) is rejected fail-closed. It is a member of `CI_LINT_TARGETS` and the `lint:`
aggregate, so it rides the existing `static testing` workflow via `make lint` — no dedicated
workflow. `ALLOWED_LICENSES` (authoritative source: the `Makefile`) lists the permitted SPDX
**operand** ids, trimmed to what the production tree contains today, so every new family enters via
an explicit, reviewed one-line diff. `--production` keeps the devDependencies out of scope. The
repo itself is CC0-1.0 and the SPA ships minified dependency code to browsers (a distribution event
that triggers copyleft obligations), so a GPL/AGPL/SSPL or unlicensed dependency is a real defect.
The gate's own behaviour is pinned by `tests/unit/scripts/check-licenses.test.ts` (must-fail
coverage for disallowed AND-compounds and unknown licenses).

**Remediation policy** (mirrors the repo's root-cause-not-suppression rule): 1st — replace the
offending dependency; 2nd — add its specific SPDX id to `ALLOWED_LICENSES` as a reviewed one-line
diff in the `Makefile`. Never bypass or weaken the gate.

### ESLint gate integrity (issues #164, #165, #189)

The convention gates in `eslint.config.mjs` encode policy, not style, so their **integrity** is
itself tested — a config-level rule deletion or severity downgrade carries no inline suppression
directive and would otherwise pass every existing check:

- **`react-hooks/exhaustive-deps` and `no-await-in-loop` are `error`** (issue #164), not `warn` —
  a warning never fails `eslint .`. Because `eslint-comments/no-use` bans all disable directives,
  an intentional mount-only effect must be **restructured** (refs / stored-callback pattern),
  never suppressed. `react/jsx-no-bind` deliberately stays `warn` (issue #164 scope decision).
- **`tests/unit/config/eslint-policy.test.ts`** (issue #165) pins the resolved severity + one
  distinctive selector per load-bearing gate (issues #88/#90/#100/#107), resolved through a child
  `node` process (`scripts/ci/print-eslint-policy-config.mjs`). A rule rename must update both the
  config and this test.
- **`tests/unit/tooling/eslint-gate-fixtures.test.ts`** (issue #189) runs a must-fail fixture
  through each error-severity `no-restricted-syntax` selector (via the resolved config) and a
  rot-guard asserting the fixture set exactly covers the live selector universe — so a **new**
  error-severity selector added to `eslint.config.mjs` (scoped to `src/**`) cannot ship without a
  must-fail fixture in `scripts/ci/eslint-gate-fixtures.mjs`, and a dropped/edited selector fails
  loudly. Both tests ride the existing `unit testing` workflow via `make test-unit-all`.

### Binding CI enforcement (issues #183, #184, #185)

Three gates that previously ran without deciding anything now fail closed. None of them is
part of `make lint`; each has its own workflow.

**Memory leaks are a verdict, not a log (`#183`).**
`tests/memory-leak/run-memlab-tests.js` calls `findLeaks()` for every scenario and exits `1`
when an unallowlisted leak is found, when a scenario file exports no scenario, or when zero
scenarios executed (which would otherwise pass vacuously). Scenario discovery recurses into
subfolders and accepts `.js`/`.mjs`/`.cjs`, and `tests/unit/memory-leak/scenario-inventory.test.ts`
pins the committed scenario set, so a renamed, moved, or deleted scenario is an error rather than
silently missing coverage. Leaks are reported as a compact list of the detached nodes memlab
found (heap ids and retained sizes stripped), which is also the key an allowlist entry matches;
memlab's own console output above it carries the full retainer trace. A false positive is
waived only by a reviewed entry in
`tests/memory-leak/leak-allowlist.json` (`trace` + `reason`, both required), never by
weakening the gate. `tests/bats/memlab_gate.bats` pins the exit codes: clean → 0, leak → 1,
allowlisted leak → 0, empty scenario directory → 1, scenario-less file → 1, malformed
allowlist → 1.

Scenarios must dispose every puppeteer `ElementHandle` they obtain (`await handle.dispose()`).
An undisposed handle is retained by the DevTools console object group and is reported as a
detached node — the harness leaking the very element it measures.

`MEMLAB_SKIP_WARMUP=true` stays set in `docker-compose.memory-leak.yml`. Issue #183 proposed
removing it, but enabling warmup was measured to wedge the second Chromium launch: `Network.enable`
never returns and the run dies on memlab's 5-minute `protocolTimeout`. That is tracked as a
follow-up on #183 rather than shipped as a broken gate.

**The squash-merge header is linted (`#184`).**
`.github/workflows/commitlint.yml` runs on `pull_request` (`opened`, `edited`, `synchronize`,
`reopened`) and lints `"$PR_TITLE (#$PR_NUMBER)"` — the exact header GitHub writes onto `main`
under squash merge — plus every commit in the PR, which also covers the single-commit case
where `COMMIT_OR_PR_TITLE` promotes the commit's own header instead of the title.
`commitlint.config.js` stays the strict
human contract used by the Husky `commit-msg` hook. `commitlint.bot.config.js` drops
`check-task-number-rule` — the one rule a bot structurally cannot satisfy — and ignores the
`Compressed Images` header written by `calibreapp/image-actions`, which is not conventional at
all. Both relaxations apply **only** to a commit GitHub itself vouches for:
`scripts/ci/lint-commit-range.sh` asks the commits API per revision and takes the relaxed
config only when GitHub reports the signature **verified**, the resolved **author** a `[bot]`
account, **and** the **committer** an identity only GitHub writes — `web-flow`, which signs
everything created through its API or web UI, or the app account itself. The commit object is
never consulted — an author email is contributor-controlled, so keying the exemption off it
would let anyone set `user.email` to a `[bot]` noreply address and both drop the task-number
rule and inherit the `Compressed Images` ignore. A verified signature alone does not close
that either, because the signature attests the **committer**: a contributor holding a verified
key can author a commit under a bot's noreply address and GitHub still reports it verified.
Requiring both identities does close it — neither can be borrowed while holding the other.
With no token to ask with, every commit falls back to the strict contract, so it fails closed
rather than open. A bot pull request's
title is linted against the same relaxed config at step level, so the job still reports and
the title is still checked for type, scope, subject, and length.

**`main` is verified after the merge (`#185`).**
`.github/workflows/main-verification.yml` re-runs `make lint`, `make codegen-check`, and
`make test-unit-all` against the merged tree on every `push` to `main`, serialized
(`cancel-in-progress: false`) so no merge is skipped. A failure opens or updates one
`main-is-red` tracking issue via `scripts/ci/report-main-verification-failure.sh` and the next
green run closes it, so a logical merge conflict is attributed to the merge that caused it
instead of surfacing on an unrelated PR.
The same run also cuts the release: its `release` job calls the reusable `autorelease.yml` only
once `lint` and `unit` succeed, and releases only while `main` is still at the verified commit
(see "Release train"). A red run therefore releases nothing.

**The merge queue re-runs the fast gates on the merge result (`#185`, phase 2).** Five
workflows — `static testing`, `unit testing`, `bats testing`, `eslint suppressions` and
`dependency cruiser` — declare `merge_group:` beside `pull_request`, with a concurrency group
keyed on `github.event.merge_group.head_ref` and `cancel-in-progress` true only for a
pull-request run, so a push to a pull request never cancels a queue entry. `static testing`
skips its ADR-drift steps on a queue run (the gate needs `github.base_ref`, the pull-request
body and its labels, which `merge_group` does not carry; its verdict was already decided on the
pull request). `mutation testing` stays out — a 96-way matrix queued on every merge is
wall-clock and runner cost, not a gate — as do the browser and measurement suites, the
workflows that read the pull-request payload, and every path-filtered workflow.
[`tests/unit/tooling/merge-queue-gates.test.ts`](tests/unit/tooling/merge-queue-gates.test.ts)
pins the set both ways. The triggers are inert until an admin enables the queue in a `main`
ruleset whose required status-check contexts are exactly `static testing / static`,
`unit testing / unit`, `bats testing / bats`, `eslint-suppressions / eslint-suppressions` and
`dependency cruiser / dependency-cruiser`, after reconciling the eleven contexts the classic rule
requires today — see [`docs/governance/branch-protection.md`](docs/governance/branch-protection.md),
"Merge queue".
Never satisfy a waiting queue by giving a heavy workflow a `merge_group:` trigger whose job
skips itself: a skipped required check counts as a pass.

### Dependency updates and major upgrades (issue #143)

Dependabot groups **minor and patch** updates into one weekly pull request per ecosystem and
leaves majors ungrouped, so each major arrives as its own reviewable, revertable pull request.
The step-by-step procedure for taking one — including the ordering constraints, the budget
re-measurement, and the "never satisfy a gate with a suppression" rule — is the
**Major-version upgrade playbook** in [`CONTRIBUTING.md`](CONTRIBUTING.md). Read it before
raising any major.

Two constraints in this repository are easy to trip over:

- **`@types/node` tracks the Node engine, not npm `latest`.** `engines.node` is `>=24.11.0`, so
  the types stay on the 24 line; a newer major would make type-checking describe a runtime the
  project does not run.
- **The test runner moves as a set.** `jest`, `jest-environment-jsdom`, `@types/jest`,
  `ts-jest`, `jsdom`, and `@types/jsdom` are coupled: `jest-environment-jsdom` pins the jsdom
  the tests actually execute against, so bumping the standalone `jsdom` alone installs a second,
  nested copy and changes nothing.

## Agent Skill Layout

- `_bmad/`, `.claude/commands/` and `.agents/skills`: BMAD assets, planning workflows, and
  the slash commands that drive them. They are **local installs, not repository directories**:
  `bmalph init` (the `bmalph` npm CLI) generates them for the configured platform — Claude Code
  gets its commands under `.claude/commands/`, other agent platforms under `.agents/skills` —
  `bmalph upgrade` refreshes them, `bmalph doctor` checks them, and all three are gitignored.
  A fresh clone has none of them until `bmalph init` runs.
- `scripts/agent-session-start.sh` reports Docker, dev-container, Node and BMAD-install status
  for an agent session; it only reports and always exits 0. Run it on demand
  (`sh scripts/agent-session-start.sh`) or register it as a `SessionStart` hook in your personal
  `~/.claude/settings.json`. It is deliberately **not** wired into the committed
  `.claude/settings.json`: a project-level hook runs repository-controlled shell automatically in
  every trusted checkout, so a malicious branch could execute host commands on session start.
- `.claude/skills`: frontend project skills for implementation, quality,
  testing, review, documentation, observability, and performance guidance.
- `.mcp.json`: the project-scoped MCP servers — `storybook` (the local Storybook MCP on
  port 6006) and `figma` (Figma's remote server, `https://mcp.figma.com/mcp`, issue #152).
  The Figma server is what the mandatory `figma-design-check` gate runs through; it is
  authenticated by OAuth in the agent client (Claude Code: `/mcp` → `figma`), so no token
  is committed or read from a dotenv file. When it is unreachable the gate reports
  `BLOCKED` instead of skipping; the skill lists the design file key, the verified nodes,
  and the only sanctioned offline fallback.
- `~/.claude/skills` (global, personal): UI/design/motion/a11y skills (from
  [ui-skills.com](https://www.ui-skills.com/skills/)) plus testing, performance, React/TS,
  and browser/audit skills. Catalog and triggers: see "Global Skills" in `AGENTS.md`.
- `.github/copilot-instructions.md`: mirrors these conventions for GitHub Copilot, which reads
  that file rather than `CLAUDE.md`.

Do not mirror BMAD skills into `.claude/skills`.

### Mandatory Skill Check (Every Task)

**Before any code, doc, or workflow change**, every AI agent (Claude Code,
Codex, GitHub Copilot, Cursor, OpenAI agents, and any other assistant) MUST:

1. Read [`.claude/skills/AI-AGENT-GUIDE.md`](.claude/skills/AI-AGENT-GUIDE.md).
2. Read
   [`.claude/skills/SKILL-DECISION-GUIDE.md`](.claude/skills/SKILL-DECISION-GUIDE.md).
3. Identify every `.claude/skills/*` skill **and** every relevant global
   `~/.claude/skills` skill (see "Global Skills" in `AGENTS.md`) for the task,
   then invoke each match before executing.
4. Apply all relevant skills. Only skip one after recording
   "Not applicable" with a concrete reason.
5. Naming a class is a code change and triggers this check: before creating or
   renaming any class in non-React source, apply the role → pattern-suffix table
   in "Class naming convention" below (`config/class-naming-policy.js`).

This check is non-negotiable. Do not implement, format, lint, test, commit,
or push until the relevant skills have been consulted.

### Code Metrics (rust-code-analysis)

The repository enforces a wider rust-code-analysis policy across functions,
closures, component bodies, hooks, files, classes, interfaces, comment ratios,
spacing ratios, Maintainability Index, and Halstead metrics in `src/` using
[`scripts/lint-metrics.sh`](scripts/lint-metrics.sh) backed by
[rust-code-analysis](https://github.com/mozilla/rust-code-analysis) v0.0.25.
The check runs automatically on every pull request targeting `main` and can be run
locally before pushing.

**Run locally:**

```bash
make lint-metrics
```

Requires a running Docker daemon (the gate runs inside the `rca` compose service).
The `rust-code-analysis-cli` binary is downloaded automatically into `./bin/` on first run
and is gitignored.

**Hard-fail metrics:**

- Cyclomatic Complexity: `> 10`
- Cognitive Complexity: `> 15`
- ABC Magnitude: `> 17`
- Function / closure arguments: `> 3 / 3`
- Exit points: `> 3`
- Function LLOC / PLOC / SLOC: `> 10 / 40 / 45`
- File LLOC / PLOC / SLOC: `> 120 / 300 / 350`
- Halstead volume / bugs: function `> 1000 / 0.35`, file `> 8000 / 1.58`
- Maintainability Index Visual Studio: `< 20`
- Class WMC / NPM / NPA / COA / CDA: `> 30 / 8 / 2 / 0.60 / 0.25`
- Interface NPM / NPA: `> 10 / 15`

These hard-fail thresholds are tightened toward the target quality bands. The authoritative
source is `config/metrics-policy.json`; this table mirrors it for quick reference and must be
kept in sync when the policy changes.

**Review-gate metrics:**

These thresholds are kept in policy for calibration, but `make lint-metrics` does not print
them and they do not fail CI by themselves.

- Maintainability Index original / SEI: `< 65 / 65`
- CLOC ratio: `< 0.10 or > 0.60`
- Blank ratio: `< 0.02 or > 0.30`
- Remaining function Halstead submetrics:
  `n1 > 30`, `N1 > 80`, `n2 > 40`, `N2 > 120`, `length > 180`,
  `estimated length > 160`, `vocabulary > 70`, `difficulty > 25`,
  `level < 0.03`, `effort > 30000`, `time > 1800`, or purity ratio outside
  `0.60..1.40`.
- Remaining file Halstead submetrics:
  `n1 > 60`, `N1 > 400`, `n2 > 90`, `N2 > 800`, `length > 1000`,
  `estimated length > 850`, `vocabulary > 140`, `difficulty > 40`,
  `level < 0.02`, `effort > 250000`, `time > 15000`, or purity ratio outside
  `0.60..1.40`.

**Reading a violation table:**

When `make lint-metrics` finds violations, it prints a table to stdout:

```text
GATE     FILE                         SCOPE     SUBJECT          LINE  METRIC          VALUE  LIMIT
----------------------------------------------------------------------------------------------------
FAIL     src/services/foo.ts          function  processResponse    96  cognitive          28  <=24
```

Only hard failures are printed. Each row names the file, scope, subject, line, metric,
measured value, and policy limit.

**Common remediation patterns:**

- **Complexity / ABC too high**: extract complex branches into well-named helpers;
  replace switch-case chains with lookup maps where possible.
- **Arguments too high**: group related parameters into a typed options object.
- **Exit points too high**: consolidate early returns where it improves flow.
- **Line counts too high**: split the function or file into smaller units.
- **Halstead too high**: reduce dense expressions, repeated operators, and mixed concerns.
- **MI too low**: simplify the code path and split responsibilities.
- **Comment / blank ratios out of band**: add useful intent comments or remove noisy spacing.

**Passing Job Summary (CI):**

When all hard-fail metrics pass on a pull request, the GitHub Actions job writes a
summary table to the workflow's Job Summary. Review-gate metrics are not shown.

> **IDE / editor integration** is out of scope — use `make lint-metrics` from the
> terminal as the authoritative check.

### Code Duplication (jscpd)

The repository enforces a copy/paste duplication gate using
[jscpd](https://github.com/kucherenko/jscpd) so the DRY principle is enforced
automatically instead of being caught ad-hoc in review. The gate runs on every
pull request targeting `main` (the `static testing` workflow runs `make lint`)
and locally before pushing.

**Run locally:**

```bash
make lint-dup
```

This runs `jscpd` inside the dev container against the thresholds in
[`.jscpd.json`](.jscpd.json). The gate fails the build (non-zero exit) as soon as
any clone at or above the threshold is found.

**Thresholds (authoritative source: `.jscpd.json`):**

- `minTokens: 70` — a clone must span at least 70 tokens to count (jscpd 5 tokens; see below).
- `minLines: 5` — and at least 5 lines.
- `threshold: 0` — zero tolerance above `minTokens`; any qualifying clone fails.
- `mode: "mild"` — blank lines and comments are ignored when matching.
- `format`: `typescript`, `tsx`, `javascript`, `jsx` only.
- `path`: `src` only; `ignore` excludes tests, specs, stories, `*.d.ts`, and the
  generated `i18n` JSON.

**Threshold rationale:** the bar is set at genuine copy-paste, not incidental
similarity. At 70 tokens the gate catches real duplicated blocks (the
notification style clones that motivated this gate) while staying
above incidental TypeScript noise — shared `import` headers, repeated type
shapes, and short JSX scaffolding — which would otherwise push contributors
toward unhealthy abstractions. Duplication detection is threshold-based and noisy
on styles/markup, so keep the bar at copy-paste mass if you widen coverage.

**Why 70 and not 75:** jscpd 5 is a Rust rewrite whose tokenizer counts roughly 0.6 of the
tokens jscpd 4 counted for the same code, so the unchanged 75 silently loosened the gate — against
the pre-#98 tree (`27bf30ad^`) it found five of the six notification clones jscpd 4 flagged,
missing the 121-token one it now counts as 73. At 70 it reports exactly jscpd 4's six and nothing
on today's `src`. Re-derive the bar the same way (the historical corpus plus a clean `src`) on the
next jscpd major, and only ever downwards — `minTokens` is a ratchet ceiling.

**Remediation:** satisfy the gate by **deduplicating** — extract shared style
fragments, constants, factories, or a base object plus overrides — never with
ignore/suppress directives. The same root-cause-not-suppression policy used for
ESLint, TypeScript, and metrics applies here.

### TypeScript strictness: indexed access, overrides, returns, optionals (issues #166, #136)

`tsconfig.json` sets `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`,
`noImplicitReturns: true` and `exactOptionalPropertyTypes: true` on top of `strict`, enforced by
the existing `make lint-tsc` gate in the `static testing` workflow. `tsconfig.stryker.json`
extends the root config, so the mutation type-checker compiles under the same flags. All four are
in the set the gate ratchet guards (issue #188), so a later pull request cannot drop one without
the `gate-relaxation` label.

- **`noUncheckedIndexedAccess`** types every index read (`arr[i]`, `record[key]` on a
  `Record<string, T>`) as `T | undefined`. This closes the gap this file's own metrics advice
  ("replace switch-case chains with lookup maps") steers contributors into: an unguarded
  `mapper[code].handle()` type-checks under plain `strict` and throws in production the first
  time a backend adds an unmapped key.
- **`noImplicitOverride`** requires the `override` modifier on any member that redeclares a base
  member, so a base-class rename leaves a compile error instead of an orphaned, silently-dead
  "override".
- **`noImplicitReturns`** (issue #136, section E) fails a function whose code paths do not all
  return a value, so a branch added to a lookup or a mapper that forgets its `return` is a compile
  error instead of an `undefined` that surfaces at the call site. It was measured at zero errors
  before it was enabled, so it cost no source change and binds only from here on.
- **`noPropertyAccessFromIndexSignature` is deliberately NOT enabled** — measured 367 errors (all
  `TS4111`), dominated by `process.env` dot-access in tests and configs, for no defect class.
- **`exactOptionalPropertyTypes`** (issue #136, section E) distinguishes an absent optional
  property from one explicitly set to `undefined`, so `prop?: T` no longer silently accepts
  `prop: undefined`. It was measured at 74 errors across 45 files (25 in `src/`) before it was
  enabled and every one was fixed at the source, in this order of preference:
  1. **Widen the declaration** to `prop?: T | undefined` in the owning type-only file when the
     property really does receive `undefined` — a prop passed straight through from an optional
     source, or a zod `.optional()` output. No runtime change, so no new mutant.
  2. **Stop producing `undefined`** — omit the key, rest-spread the props that were given, or use
     a real value the code path already treats identically (`null` for a React `ref`).
  3. **Conditional spread** (`...(x === undefined ? {} : { x })`) only against a third-party prop
     type that cannot be widened (MUI, react-hook-form, Sentry, Jest, Playwright), and every
     such branch needs an assertion on both sides for the 100% mutation gate.

  Never satisfy it with a cast, a `!`, `@ts-expect-error`, or by loosening a type to
  `any`/`unknown`.

`@typescript-eslint/no-non-null-assertion` is `error` for `src/**` and `warn` for `tests/**`: the
`!` operator silences a `noUncheckedIndexedAccess` result instead of narrowing it, which is the
suppression this gate exists to prevent. Narrow for real — `??` fallback, explicit guard, `in`
check, `Map.get` plus guard, or optional chaining — never with `!` and never with a cast.

### Gate-threshold ratchet (issue #188)

Every binding budget in this repo reads its threshold from a config file in the same repo, so a PR
that would go red could historically edit the threshold in the same diff and merge green. That is
not hypothetical: the mobile Lighthouse budget was quietly lowered three times
(`ae179ad` 0.90→0.85, `908566d` 0.85→0.84, `d30f418` 0.85→0.84) inside PRs about other things.

The `gate ratchet` check
([`.github/workflows/gate-ratchet.yml`](.github/workflows/gate-ratchet.yml))
compares each guarded value at the PR head against the merge base **and** the base tip, keeping only
findings present against both, so a PR is never blamed for a relaxation that already landed on
`main`. The guarded set is the authoritative
[`config/gate-thresholds.manifest.json`](config/gate-thresholds.manifest.json): both `lighthouserc`
files, `stryker.config.mjs`, `jest.config.ts` (thresholds **and** the `collectCoverageFrom`
exclusion list, which must not grow), `config/metrics-policy.json`,
`config/performance-budget.json`, `.jscpd.json`, `tsconfig.json` (the set of enabled strictness
flags, which must not shrink — this is what stops a later PR silently deleting the issue-#166
flags), the k6 load budgets (`tests/load/config.json.dist` p99 latency ceilings **and** its
per-endpoint `thresholds.errorRate` / `thresholds.checkPassRate` overrides, plus the fallback
tables in `tests/load/utils/thresholds-builder.js` that apply to every endpoint which does not
override them), and the manifest itself.

Direction is derived **per key**, never per file — `_max` keys are ceilings (raising weakens),
`_min` keys are floors (lowering weakens). A per-file direction would score a drop of
`mi_visual_studio_min` as a strengthening.

**Remediation:** strengthen the value, or take the deliberate relaxation by adding the
`gate-relaxation` label — the weakened-values table is then written to the job summary and a sticky
PR comment so the decision is reviewed, never a buried diff line. Never satisfy the ratchet by
removing a manifest entry (the manifest self-guards). **Honest scope:** this is an
anti-accidental-erosion visibility gate, not an insider-proof boundary — an author editing the
workflow or the manifest in the same PR defeats it; CODEOWNERS path rules (issue #141) are the
complement.

### Gate-policy pack (#419, Story 2.24)

`platform-module` and `user-module` run crm's gates at crm's thresholds from one pack, which each crm
release attaches: `make pack-gate-policies` writes `crm-gate-policies-<version>.tgz` and its sha256
list into `release/` through [`scripts/ci/pack-gate-policies.mjs`](scripts/ci/pack-gate-policies.mjs).
The release attests the tarball with SLSA build provenance and signs it with keyless cosign into a
`crm-gate-policies-<version>.tgz.sigstore.json` bundle beside it. A consumer's trust anchor is the
list digest its committed `gate-policies/PIN` records, changed only by a reviewed run of its
`update-gate-copies` target; checking the provenance or the bundle there is a follow-up.
Part (a) holds the path-free policy files, compared byte for byte (`config/module-shape.json`
without its `platform` block). Part (b), in `pack-manifest.json`, holds the gate-ratchet snapshot
of every file the manifest guards and the resolved ESLint severities, compared by direction, so a
copy may tighten a value but never loosen it.
[`scripts/ci/check-gate-copies.mjs`](scripts/ci/check-gate-copies.mjs)`--consumer <name>` is the
consumer's check. Snapshot entries are scoped `shared`, `app` (skipped by `platform-module`) or, item
by item, `crm` (skipped by both). The ESLint severity samples carry the same scopes (`src/routes/`
`crm`, `src/modules/` and `tests/e2e/` `app`) and the path each consumer holds them at, so
`platform-module` resolves a `src/platform/` sample at `src/`. Every tooling test that reads a
platform-bound path first checks it exists and is not empty, from the one list in
[`tests/unit/tooling/platform-bound-paths.json`](tests/unit/tooling/platform-bound-paths.json),
which the pack publishes with each test's `platform-module` counterpart.

### Architecture gate integrity (issue #181)

`.dependency-cruiser.js` encodes the barrel/public-API contract, DI composition-root isolation,
layer bans, type-file purity, and folder/naming conventions in 57 rules of hand-written path
regexes. Nothing in CI distinguished "no violations because the code is clean" from "no violations
because a regex went dead" — a typo'd anchor makes a rule match nothing and the gate passes
**vacuously** for every future PR.

[`tests/unit/tooling/depcruise-rules.test.ts`](tests/unit/tooling/depcruise-rules.test.ts) closes
that hole. It materializes one miniature project tree per rule from
[`scripts/ci/depcruise-rule-fixtures.mjs`](scripts/ci/depcruise-rule-fixtures.mjs) into a temp
directory, cruises each through the programmatic `cruise()` API, and asserts the rule fires **and
that nothing else fires** (which also catches an over-broad regex). It rides the existing
`unit testing` workflow and runs in ~3 s.

Three invariants for contributors:

1. Every rule added to `.dependency-cruiser.js` must land with a fixture — the completeness
   assertion is bidirectional and has **no exemption list**, so a new rule cannot ship untested and
   a fixture cannot outlive a deleted rule.
2. Fixture imports must be **relative** (never `@/` or `@auth` — the runner strips `tsConfig` from
   the cruise options so no `baseUrl`/`paths` alias can resolve out of the sandbox into the real
   `src/`; an aliased import therefore trips `not-to-unresolvable`), and every fixture file must
   participate in a dependency edge or it trips `no-orphans`.
3. A rule that legitimately co-fires with a strict-superset rule must declare it in **both**
   `alsoFires` in the fixture file (`scripts/ci/depcruise-rule-fixtures.mjs`) and
   `DOCUMENTED_SUBSET_OVERLAPS` in the test — two separate reviewed edits, so padding one to hide a
   regression is visible.

The programmatic API needs `validate: true`, or `cruise()` returns zero violations and the guard
itself passes vacuously. **Honest limitation:** the fixtures prove each rule still _fires_; they do
not prove each rule's _exemption_ clauses still exempt, so a mutated `pathNot` is caught only if it
leaks into another fixture.

### Lint-level SAST (issue #173)

CodeQL (`security testing`) is dataflow SAST with cloud latency. The deterministic,
seconds-fast, pre-commit-capable layer is a frozen set of ESLint rules scoped to
`src/**/*.{ts,tsx}`, delivered by the existing `make lint` → `lint-eslint` path — no new
workflow. Because `eslint-suppressions.yml` forbids inline `eslint-disable` repo-wide,
these rules cannot be bypassed at the call site.

| Rule                                          | Sink class it closes                      |
| --------------------------------------------- | ----------------------------------------- |
| `no-unsanitized/method`                       | `insertAdjacentHTML`, `document.write`, … |
| `no-unsanitized/property`                     | `innerHTML` / `outerHTML` assignment      |
| `react/no-danger`                             | `dangerouslySetInnerHTML`                 |
| `security/detect-eval-with-expression`        | `eval(expr)`                              |
| `security/detect-unsafe-regex`                | catastrophic-backtracking regex literals  |
| `no-eval` / `no-implied-eval` / `no-new-func` | code-execution sinks                      |

The set is **frozen**; widening it requires a fresh signal/noise review.
`eslint-plugin-security`'s `recommended` preset is deliberately not adopted
(`detect-object-injection` et al. is noise), and `security/detect-non-literal-regexp` is
omitted because the auth validators legitimately compose `RegExp` from constant template
literals.

`detect-unsafe-regex` is a **star-height heuristic**: `X(Y*X)?` and `X+(?:sepX+)+` trip it
even when the separator makes them unambiguous and linear. Satisfy it by rewriting the
pattern to star height 1 (alternation instead of an optional group; `split()` + a
per-segment regex instead of a nested quantifier) — never by dropping the rule or
suppressing the finding.

### Code-health bug patterns (issue #136)

`eslint-plugin-sonarjs` (pinned exact, a devDependency, so `make lint-licenses` does not score
its LGPL-3.0 licence) adds a curated set of **bug-pattern** rules to `src/**/*.{ts,tsx}` —
same scope and same `make lint` → `lint-eslint` path as the #173 block, all at `error`
(a `warn` never fails `eslint .`, the issue-#164 lesson). Each rule flags code that does
not do what it says; none of them fires on `src/` today, so the set is a regression guard,
not a backlog. The list lives in `sonarjsBugPatternRules` in `eslint.config.mjs`.

- **Conditions and branches:** `no-all-duplicated-branches`, `no-duplicated-branches`,
  `no-identical-conditions`, `no-identical-expressions`, `no-gratuitous-expressions`,
  `no-inverted-boolean-check`, `no-redundant-boolean`, `prefer-single-boolean-return`,
  `no-same-line-conditional`, `no-redundant-jump`, `comma-or-logical-or-case`,
  `bitwise-operators`.
- **Values and calls:** `no-element-overwrite`, `no-empty-collection`, `no-unused-collection`,
  `no-collection-size-mischeck`, `no-ignored-return`, `no-use-of-empty-return-value`,
  `no-misleading-array-reverse`, `array-callback-without-return`, `reduce-initial-value`,
  `no-dead-store`, `no-redundant-assignments`, `no-useless-increment`, `non-existent-operator`,
  `for-loop-increment-sign`, `no-unthrown-error`, `constructor-for-side-effects`,
  `no-try-promise`.
- **React:** `jsx-no-leaked-render`, `no-hook-setter-in-body`, `no-useless-react-setstate`.
- **Regex correctness** (not ReDoS, which #173 owns): `anchor-precedence`, `existing-groups`,
  `empty-string-repetition`, `no-empty-alternatives`.

**Why not `recommended`.** The preset enables 231 of the plugin's 295 rules. Measured over
`src/` it reported 79 findings from 10 rules, and every one was excluded for a stated reason:

- `prefer-read-only-props` (55): style — `Readonly<>` on every component's props, no defect
  class.
- `deprecation` (9): migration debt (React 19 `MutableRefObject`, MUI `InputProps`, Apollo
  error fields) that would also red an unrelated dependency bump.
- `super-linear-regex` (3): ReDoS belongs to the frozen #173 set (`detect-unsafe-regex`).
- `different-types-comparison` (3): flags runtime guards the static types deny; the "fix"
  deletes a guard the tests exercise.
- `function-return-type` (3): a component returning an element or `null` is idiomatic React.
- `todo-tag` (2): process, not a defect.
- `no-invariant-returns` (1): fired only on the echo API of the retired reactive-var primitive (#334).
- `pseudo-random` (1): backoff jitter is not a security context.
- `concise-regex`, `redundant-type-aliases` (1 each): style.

Zero-finding rules are excluded when another gate owns the concern: `cognitive-complexity`
(`make lint-metrics`, rust-code-analysis), `no-duplicate-string` and `no-identical-functions`
(`make lint-dup`; jscpd's 70-token bar is calibrated to keep incidental similarity from forcing
abstractions), `slow-regex` (#173), `no-extra-arguments` (TypeScript's TS2554 already fails it,
and it misfired on a reassigned `let` callback in `tests/`), and `no-alphabetical-sort` (it
demands `localeCompare`, a locale-dependent order the #155 formatting boundary keeps out of
logic). `tests/**` is out of scope, like #173: its quality is the test-liveness gate below, and
the adopted rules measured six findings there — four identical ternary branches in one mock
written to consume its parameters, and two in-place `.sort()` calls in tooling tests.

**Gate integrity.** The rules are silent on `src/`, so a dead rule would look identical to a
clean tree. [`tests/unit/tooling/sonarjs-gate.test.ts`](tests/unit/tooling/sonarjs-gate.test.ts)
runs [`scripts/ci/sonarjs-gate-fixtures.mjs`](scripts/ci/sonarjs-gate-fixtures.mjs), which
derives the adopted universe from the flat config, asserts every `src` scope resolves it at
`error` and tests and stories resolve none of it, keeps the excluded rules off, and lints a
must-fail and a corrected snippet per rule through the resolved plugin and parser against a
throwaway TypeScript program (the typed rules need one). The fixture set must equal the
universe and this section must name every adopted rule, so adding a rule means a fixture pair
and an entry here in the same change. `tests/unit/config/eslint-policy.test.ts` pins a slice.

**No suppression:** fix the finding at the source — merge the duplicated branch, use the
ignored return value, throw the constructed error. Never `eslint-disable` (the
`eslint-suppressions` workflow rejects it), never narrow the scope, and never drop a rule
to clear a finding; a rule that turns out noisy is removed by a reviewed change to this section,
the list and its fixtures together.

### Typed boundaries (TB-1, issue #332)

Every value that crosses a layer carries a **named type**: an exported `interface` in a type-only
file, a class, or a named alias in a type-only file whose whole body is a union of named types or
literals, a callback type, one generic or derived type over named arguments, or a mapped type
over a named key union. The boundaries
this protects are component props, hook parameters and results, the signatures of Data
provider, Transformer, Repository, State, Guard and Factory classes, DI-registered values,
published state, events and telemetry payloads. The gate is syntactic and wider than that list:
it knows neither a class's role nor whether a function is exported. In every gated `src` code
file it checks the parameter and return annotations of every **top-level** function (a
`function` declaration, or an arrow or function expression bound directly to a top-level
variable or default-exported), **exported or not**, so components, hooks and module-local
helpers alike; of every non-private method, the constructor included, of **every** class; of
every constructor parameter property, whatever its modifier, `private readonly` included; and
of every non-private arrow or function-expression class property, plus the annotation of every
non-private class property. In a type-only file it checks every member of an exported or
top-level interface or alias. The gate fails at those positions:

- **(a)** an anonymous object type, including an object member of a union — each variant is a
  named `interface`, and `type X = { … }` is an `interface`;
- **(b)** a tuple;
- **(c)** a bare array (`T[]`, `Array<T>`, `ReadonlyArray<T>`) — a collection crosses as a named
  collection interface (`interface RecoveryCodeSet { readonly items: readonly RecoveryCode[] }`),
  and an array of primitives never crosses;
- **(d)** `any`, `object`, `Record<…>`, an index signature, a mapped type over `string`, `number`
  or `symbol` keys (`{ [k in string]: T }`, or a flat key union with one of them as a direct
  member), or
  `unknown` — `unknown` stays only as the parameter of a method that narrows a caught error, and
  as an `error` / `cause` member;
- **(e)** an inline `Partial`, `Pick`, `Omit` or `Required` — name the derivation once in a
  type-only file (`export type CallerTextFieldProps = Omit<FormTextFieldProps, ControllerOwnedTextFieldProp>;`)
  and use the name.

Allowed: single scalars and named literal unions, named third-party types (`ReactNode`,
`AbortSignal`, `TFunction`), generics over named types (`Promise<RecoveryOutcome>`), callback
types that obey the rule, and `T | null` / `T | undefined`. Exceptions: generated codegen types
stay below the Data provider (review item), `declare module` blocks and `.d.ts` files,
`private` / `#private` methods and properties (a constructor parameter property is gated
whatever its modifier, so `@inject(TOKEN) private readonly x: T` still needs a named `T`), and
functions and values nested inside a function body or wrapped in a call. A module-level
function is gated whether or not it is exported.

**Enforcement.** Two `no-restricted-syntax` arrays are built by
[`config/typed-boundary-policy.js`](config/typed-boundary-policy.js), the single source for the
config and the fixtures: `typedBoundarySelectors` (five code entries) is spread into **every**
`src` block that sets the rule — flat config replaces the rule per file, and the hooks block
needs it too, since hooks are exempt from #100 but not from TB-1 — and
`typedBoundaryTypeFileSelectors` (five entries) into the type-only block, rooted at `Program`
so a `declare module` augmentation is never matched. `@typescript-eslint/consistent-type-definitions`
is `error` (`interface`) for `src/**`. Both run in `make lint-eslint`.

**Gate integrity.** [`scripts/ci/eslint-gate-fixtures.mjs`](scripts/ci/eslint-gate-fixtures.mjs)
carries one must-fail fixture per entry, one per function shape the positions cover (a top-level
function, arrow or function expression exported later, a non-private class arrow or
function-expression property), and the must-pass controls (a named collection interface, a
private method, a `#private` arrow property, `normalize(error: unknown)`, a callback alias with an
`unknown` parameter (bare and nullable), a `declare module`, a named derivation, a mapped type over
a named key union). The
universe test fails a selector edited without its fixture, asserts every `src` code probe resolves
all five code selectors, and `tests/unit/config/eslint-policy.test.ts` pins each array on every
block, the base `src` block included.
[`tests/unit/tooling/typed-boundary-alternatives.test.ts`](tests/unit/tooling/typed-boundary-alternatives.test.ts)
lints a snippet for every holder × position alternative and every type-file root the policy
generates, so a single dead alternative fails by name.

**Honest limits.** The gate is syntactic: it cannot tell an interface element from a primitive
alias. A component or function passed as an argument (`forwardRef(function UIButton(…))`,
`memo(…)`), a function-type annotation on a variable (`export const useX: (p: { … }) => R`),
an `export { x as default }` of a nested function, an inline callback inside a
parameter's own interface, test-builder return values and the generated-types exception are
review items. An `unknown` **parameter** in a code file is not
gated either: the gate cannot tell a caught-error narrowing method from any other by syntax, so
(d) gates `unknown` as a code-file return and class property, and in type-only files as a member,
a method / call-signature return or anywhere in an alias body except a callback parameter or a
type-parameter default; an `unknown` parameter outside a narrowing method is a
review item. So is any catch-all mapped type whose key constraint is neither a bare `string`,
`number` or `symbol` keyword nor a flat union holding one — (d) matches only those two shapes.
Examples: a nested or parenthesised key union (`"a" | ("b" | string)`), an intersection
(`[k in string & {}]`), `[k in PropertyKey]`, `[k in keyof any]`, a template literal
(``[k in `${string}`]``) and an alias of a keyword (`[k in K]` with `type K = string`).

**No suppression:** satisfy TB-1 by declaring the named type — never with `eslint-disable`, a
cast, an allowlist entry or a narrower glob.

### Test liveness (issue #167)

The Jest 100/100/100/100 `coverageThreshold` measures execution, not verification: a test
whose `expect` was deleted still satisfies it, and `.skip` / `.fixme` / `xit` merged
silently (`playwright.config.ts` `forbidOnly` only ever caught `.only`). Two scoped
ESLint blocks close that, again through `make lint` with no new workflow:

- `tests/{e2e,visual}/**/*.spec.ts` — `playwright/no-skipped-test`
  (**with `disallowFixme: true`** — the rule's default covers only `.skip`, and `.fixme`
  was the bypass actually in use), `playwright/no-focused-test`, and
  `playwright/expect-expect`, `playwright/no-conditional-in-test` and
  `playwright/no-wait-for-timeout`, all at `error`. The last two were promoted from `warn`
  once the count-gated assertions in `back-to-main.spec.ts` (issue #118) and the fixed sleeps
  in the visual helpers (issue #144) were burned down; `tests/unit/config/eslint-policy.test.ts`
  pins every severity in this block.
- `tests/{unit,integration,apollo-server}/**` — `jest/expect-expect`,
  `jest/no-disabled-tests`, `jest/no-focused-tests` (Jest has no `forbidOnly` equivalent,
  so a committed `it.only` would silently shrink the CI suite), and
  `jest/no-conditional-expect` at `error`. The unit globs include `.js`/`.jsx` because
  `jest.config.ts` `testMatch` runs `tests/unit/**/*.test.{ts,tsx,js,jsx}` — the gate
  follows the runner, not the file extension.

Shared assertion helpers are **declared, not suppressed**: `assertFunctionPatterns`
recognizes the `take*Snapshot` visual-spec convention and the `expect*` mobile-lane helpers
(`expectTouchTarget`, `expectNoHorizontalOverflow`), and `assertFunctionNames` recognizes
`expect*` Jest helpers.

Narrowing a discriminated union is not a reason to nest `expect` in an `if`. Use the
throwing helpers in [`tests/utils/assert-result.ts`](tests/utils/assert-result.ts)
(`assertOk`, `assertError`, `assertInstanceOf`) so the negative branch fails loudly
instead of skipping the assertions; for throwing calls prefer
`expect(...).toThrow(...)` / `await expect(...).rejects.toThrow(...)`, or capture the
error unconditionally with `.catch((caught: unknown) => caught)` and then assert.

### CI configuration gates (issues #161, #174, #175)

The CI configuration surface — every file under `.github/workflows/`, the compose files, and the
shared healthchecks —
**is** the enforcement boundary, so it is linted like source rather than trusted as convention.

| Gate                          | Where it runs                     | What it enforces         |
| ----------------------------- | --------------------------------- | ------------------------ |
| `make lint-actionlint`        | `make lint` → `static testing`    | Workflow **correctness** |
| `make lint-zizmor`            | `workflow security / zizmor` (PR) | Workflow **security**    |
| `make lint-prettier`          | `make lint` → `static testing`    | Formatting, incl. YAML   |
| `make lint-compose`           | `make lint` → `static testing`    | Compose file validity    |
| `format yaml files / yamlfmt` | PR, container-free                | YAML formatting          |
| `scorecard / analysis`        | weekly cron + push to `main`      | Repository **state**     |

- **Correctness vs. security.** actionlint answers "does this workflow do what it says?";
  zizmor answers "is it safe?" — mutable action refs, over-broad `permissions`, pwn-requests,
  `${{ github.event.* }}` interpolated into `run:`, restored credential persistence, and
  actions from archived repositories.
- **Duplicate mapping keys are _not_ a Prettier check.** Issue #161 assumed they were; they are
  not. Prettier's bundled YAML plugin passes `uniqueKeys: false`, so its parser's
  `DUPLICATE_KEY` error is suppressed and both keys survive `--write` verbatim — a duplicated
  `healthcheck:` or `permissions:` block passes `--check` with exit 0. That class is covered by
  **`make lint-compose`** (compose's own loader: `mapping key X already defined at line N`) and
  by **actionlint** (`syntax-check` reports duplicated keys) for the workflows.
- **Two Prettier YAML paths, one config.** `lint-prettier` covers YAML inside the dev container;
  the `yamlfmt` job is the container-free half, the one YAML signal that still reports when
  `make start` cannot run. Both catch format drift and unparseable YAML.
- **Scorecard is the meter, not the fix.** A scheduled run cannot block a merge; it makes
  posture drift no PR diff can show — branch protection, required checks, dependency-update
  health, pin coverage on `main` — diffable run over run. It does **not** discharge the
  blocking SCA gate tracked in #140.

Notes that matter when touching these:

- **zizmor is pinned exactly** — `ZIZMOR_IMAGE` is digest-pinned and `ZIZMOR_ARGS` runs offline
  audits at medium severity. A new zizmor minor adds audits and would redden unrelated PRs, so
  bump it deliberately. It is intentionally **not** in `make lint`: it needs no dev container,
  so the dedicated workflow reports in seconds and still reports when `make start` fails.
- **`--persona pedantic` is load-bearing.** At the default persona, `excessive-permissions` does
  not fire on a workflow-level `permissions: write-all` in a single-job workflow — measured:
  default exits 0 on that fixture, pedantic reports it high and exits 14. Do not drop the flag.
  The stricter `auditor` persona is not adopted: it adds four pre-existing medium
  `secrets-outside-env` findings whose fix (GitHub Environments for the release, Codecov, and
  Sentry jobs) is a separate decision.
- **The Makefile owns the flags, the workflow does not.** `workflow-security.yml` runs
  `make lint-zizmor`; version, severity, persona, and audit scope live only in the Makefile so
  the CI gate and the local run cannot diverge.
- **The yamlfmt job pins Prettier to the version `bun.lock` resolves.**
  [`tests/unit/tooling/ci-config-gates.test.ts`](tests/unit/tooling/ci-config-gates.test.ts) fails
  the build if that pin, the digest pin, the severity threshold, the persona, or the pin hygiene
  of any workflow drifts.

Add `workflow security / zizmor` and `format yaml files / yamlfmt` to the branch-protection
required checks; until then they are advisory and a PR that trips them stays mergeable (the
repository currently has no branch protection or ruleset configured at all). Do **not** add
`scorecard / analysis`: it has no `pull_request` trigger, so requiring it would leave every PR
waiting on a check that never reports. #175 asks for it; that part of the issue is not adoptable
as written, and the scheduled run is the monitor instead.

**No suppression:** satisfy these gates by fixing the workflow — pin to a reviewed release commit,
narrow the permission, pass values through `env` instead of `${{ }}` interpolation, reformat the
YAML. Never add a `zizmor.yml` ignore, raise `--min-severity`, weaken the persona, or narrow the
audit scope.

### Documentation and ADR drift detection (issue #122)

Docs and ADRs were the one architectural surface with no machine gate, and both shipped ADRs had
already drifted — ADR-001 justified Module Federation with a Webpack premise the repository
abandoned in the RSBuild migration, and ADR-002 still listed a completed migration as an open
follow-up. `config/docs-policy.json` is the authoritative policy for all of it; code reads it,
reviewers diff it.

```bash
make lint-docs             # all four blocking gates below (part of `make lint`)
make lint-adr              # ADR filenames, metadata, statuses, sections, index sync, template
make lint-doc-coverage     # every src/modules/* ships a README
make lint-doc-references   # every documented `make`/`bun run` command exists
make lint-doc-links        # every relative link and heading anchor resolves
make check-adr-drift       # architecture changed without an ADR (CI/PR-only)
```

Only **git-tracked** markdown under the policy roots is gated, so an untracked scratch file can
never fail a local `make lint` that CI would pass. Commands are matched only inside code spans
and fenced blocks, so prose like "make sure the build passes" is never mistaken for a target.

**Adding an ADR:** copy [`docs/adr/template.md`](docs/adr/template.md) to
`docs/adr/NNN-kebab-case-slug.md`, fill every required section, and add the row to
`docs/adr/README.md`. The `Deciders` line always names [@kravalg](https://github.com/kravalg),
whoever authored the record. Statuses are `Proposed`, `Approved`, `Rejected`, `Deprecated`,
`Superseded`. The linter also checks the template against the policy, so the skeleton and the
required-section list can never disagree.

**ADR drift gate.** A pull request that changes an architecturally significant surface —
`.dependency-cruiser.js`, `rsbuild.config.ts`, `config/browser-support.json`, `src/config/**`,
`src/platform/**`, the route registry (`src/routes/registry.ts`) and composer
(`src/routes/route-composer.tsx`), or the `dependencies` map in `package.json` — must also add or
modify an ADR record: a `docs/adr/NNN-kebab-case-slug.md` file that still exists at the pull
request's head. An edit to `docs/adr/README.md` or `docs/adr/template.md` does not count, nor does
deleting an ADR. A `package.json` edit that leaves the dependency map identical does not trigger
it. There is exactly **one** documented escape hatch for a genuinely doc-irrelevant change: the
`adr:not-required` label, or a `[no-adr]` line in the pull-request body. The gate is diff-driven
against the merge base, so it runs in CI (which has the base branch and the pull-request
context), not in local `make lint`.

**Remote links** are audited by the weekly `docs link audit` workflow (lychee, `.lychee.toml`),
not on pull requests: resolving third-party URLs depends on the public internet, and the
zero-flake policy keeps that out of a required check. The deterministic half — relative links
and anchors — is blocking on every pull request.

**No suppression:** fix the doc, the link, the ADR, or the command. Never add an ignore entry,
allowlist a failing URL, or widen `config/docs-policy.json` to clear a finding. The same
root-cause-not-suppression policy used for ESLint, TypeScript, jscpd, and metrics applies.

### Browser support matrix and polyfills (issue #153)

The production browserslist range used to be `>0.2%, not dead, not op_mini all`, which admitted
**iOS Safari 11** while `output.polyfill` sat at its `off` default — a support claim the build
never kept. [`config/browser-support.json`](config/browser-support.json) is now the single
source of truth for the polyfill mode, the exact `browserslist.production` query, and the
per-family floors; `rsbuild.config.ts` reads `polyfill` from it and refuses to build on an
unknown value. The matrix is **Baseline 2023 Widely available** (Chrome/Edge/Firefox 111,
Safari and iOS Safari 16.4, Samsung Internet 22, Opera 97, latest Chrome/Firefox for Android)
and is documented, with its rationale, in the README "Supported browsers" section.

Three checks keep the promise honest, all reading that one query:

- `make check-browser-support` — fails when the package.json query, the resolved per-family
  floors, or the README matrix drift apart from the policy. Floors are pinned, so a
  `caniuse-lite` refresh cannot widen the supported set silently.
- `compat/compat` (ESLint) — fails when `src/` uses a Web API missing from any supported
  browser. This is what makes `polyfill: "off"` safe.
- SWC down-levels syntax against the same query during the production build.

**Raising or lowering the floor** is a reviewed change to `config/browser-support.json`, the
`browserslist.production` query in `package.json` (which must equal the policy's `queries`
exactly, order included) and the README table together — never a lone query edit, and never a
suppression. The policy file is an ADR-drift surface, so the pull request also adds an ADR or
carries the documented waiver.

### Localization Parity (issue #151)

The repository enforces locale parity and key resolvability with
[`scripts/ci/check-i18n-parity.mjs`](scripts/ci/check-i18n-parity.mjs), so a half-translated
screen can no longer reach `main` and be found by a user instead of by CI. `lint-i18n` belongs
to both aggregate `make lint` — which the `static testing` workflow runs on every pull request
targeting `main` — and the parallel CI lint phase (`CI_LINT_TARGETS`) that `make ci` drives.

**Run locally:**

```bash
make lint-i18n      # verify
make i18n-generate  # remediate a stale src/i18n/localization.json
```

Both are plain Node over the working tree — no Docker and no dev container, like
`make lint-lockfile` and `make check-env-sync`. Catalogs are discovered by walking `src/`
for folders named `i18n`, so a new feature is covered the moment it ships one.

**Lazy catalogs are gated like eager ones, and scoped to their owners.** The single policy list
[`config/i18n-catalog-policy.json`](config/i18n-catalog-policy.json) names each catalog a route
chunk registers at runtime instead of the merged file (see "Localization" under Architecture),
as a `{ "catalog", "owners" }` entry; both the generator and the gate read it
(`I18N_CATALOG_POLICY` overrides the path for fixtures). A lazy catalog still goes through checks
1, 2 and the extra rejections below; check 3 expects it **absent** from
`src/i18n/localization.json`, so a lazy key that leaks into the merged file is reported stale.
Check 4 resolves a call site against the merged catalog plus **only** the lazy catalogs whose
`owners` (files or folders under `src/`) cover that file. A lazy key used anywhere else fails as
`[lazy-key-scope]`: the catalog exists at runtime only once an owning route module has registered
it, so the same `t('password_policy.rules.length')` in a sign-up component would render the raw
key on `/sign-up`. The owners are the two recovery route folders, the recovery component folders,
`use-recovery-failure-banner.ts`, and the auth route contract
`routes/index.ts`, whose `meta.titleKey` is data no eager code translates (each page sets its title
through `usePageTitle` after its module has registered the catalog). The settings catalog
(issue #330) is owned the same way: `settings/routes/user-profile/`, the module that registers it,
the seven settings `components/` folders that page renders (`change-password`, `profile-form`,
`profile-header`, `settings-grid`, `social-networks`, `two-factor-settings` and
`user-profile-settings`), the twelve `hooks/` files that own settings translations (`use-blur-hold`,
`use-codes-form-props`, `use-disable-form-props`, `use-email-resend`, `use-email-row`,
`use-profile-form-model`, `use-profile-form-rules`, `use-profile-load`, `use-profile-save`,
`use-regenerate-form-props`, `use-settled-focus` and `use-setup-form-props`),
and the settings route contract `routes/index.ts` for
its `meta.titleKey`; the user-menu folder and the shell hooks beside those files (`use-current-user`,
`use-user-menu`, `use-user-menu-keys`, `use-chip-label`, `use-chip-name-growth`) load on every
protected page, before the settings catalog is registered, so they own no settings key; the
feature's `data-providers/`, `repositories/` and `transformers/` load in the container chunk and
own no settings key. The notification content catalog
(`ui_notification.*`) is owned by `notifications/components/ui-notification-content`, the only
module that renders it, so the close label stays off `/sign-in`. The notification-centre catalog
(`notification_center.*`, issue #391) is owned by the three `notifications/components` files that
name its keys (`bell-notifications.tsx`, `bell-outcome-notice.tsx` and
`notification-history-panel.tsx`, not the `ui-*` folders beside them), by the adapter
file `notifications/repositories/in-memory-notification-repository.ts`, whose seed rows name its
keys, and by `notifications/utils/broadcast-event-parser.ts`, which names the broadcast keys. The
three catalogs of the app shell
(issue #362) are owned the same way: the shell copy (`app_shell.*`) by its five component
folders `components/ui-app-shell`, `ui-app-header`, `ui-sidebar`, `ui-navigation-list` and
`ui-navigation-drawer`; the coming-soon
copy (`coming_soon.*`) by `components/coming-soon`; and the user-menu copy (`user_menu.*`) by
`settings/components/user-menu` and `settings/hooks/use-chip-label.ts`. The two catalogs of
two-factor sign-in (issue #331) follow suit: the challenge copy (`two_factor.*`) is owned by
`auth/routes/two-factor`, `auth/components/two-factor`, the challenge hooks that name its keys
(`use-challenge-banner.ts`, `use-challenge-copy.ts`) and the auth route contract `routes/index.ts`
for its `meta.titleKey`; the low-codes notice copy (`recovery_codes_notice.*`) by
`auth/components/recovery-codes-notice` and `auth/hooks/use-recovery-notice-message.ts`. The
sign-in notices the challenge sends back (`sign_in.notices.two_factor_expired`,
`sign_in.notices.account_locked`) stay eager, because `/sign-in` renders them. Adding an owner is a
reviewed policy edit and must name a file only the registering routes import. A policy entry that
names no discovered catalog folder, or an owner path that does not exist, fails (`[lazy-catalog]`),
and an unreadable or malformed policy fails the run before any check.

**What the gate enforces:**

1. **Locale completeness** — every `src/**/i18n/` catalog holds exactly the required locales
   (`en` and `uk`), each parsing as a JSON object. A missing locale file fails, and so does a
   stray extra locale.
2. **Key parity** — within each catalog the `en` and `uk` key sets are identical, so no key can
   be translated in one locale only.
3. **Merged-catalog freshness** — the committed `src/i18n/localization.json` is semantically
   equal (key order aside) to what `scripts/localization-generator.js` produces from those
   catalogs, and its own per-locale key sets match.
4. **Key resolvability** — every `t()` call site, and every key-shaped literal bound to a
   `*Key`-named constant whose first segment is a real catalog namespace, resolves to a leaf
   string in **both** locales. An undefined key fails. Scope is `src/**/*.{ts,tsx}`, excluding
   `.d.ts`, stories, tests, and generated API code. Dynamic `t(variable)` call sites cannot be
   resolved statically and are ignored, never reported.

It additionally rejects the ways those four could be gamed or silently defeated: a translation
that is present but empty or whitespace-only; two catalogs claiming the same key (the generator
merges last-writer-wins over an **unsorted** directory walk, so the winner would depend on
filesystem order); two catalogs that disagree on whether a key is a translation or an object
(`a.b` a string in one, `a.b.c` nested under it in another — eager or lazy, in either direction —
which would abort the merge or silently drop a subtree, so the gate reports it and stops before
merging); a source translation file parked in the generated `src/i18n/` directory; a
duplicate JSON key (`JSON.parse` keeps the last one and reports nothing, so a repeated key
silently discards a translation); and a run that discovers no catalogs or no keys, which fails
rather than reporting a vacuous pass.

CLDR pluralization is supported deliberately: parity compares plural **families**, because `en`
uses `one`/`other` while `uk` uses `one`/`few`/`many`/`other`, and a base key resolves when any of
its categories exists. Requiring byte-identical key sets would make correct i18next
pluralization unsatisfiable.

The gate is seven modules:

- `check-i18n-parity.mjs` — catalog validation, merged-catalog freshness, reporting.
- [`i18n-key-claims.mjs`](scripts/ci/i18n-key-claims.mjs) — which catalog claims a key: one owner
  per key, and no key that is a translation in one catalog and an object in another.
- [`i18n-key-scan.mjs`](scripts/ci/i18n-key-scan.mjs) — source scanning and key resolution.
- [`i18n-source-tokens.mjs`](scripts/ci/i18n-source-tokens.mjs) — the lexical pass that separates
  code from prose, so a key inside a comment or a string is never read as a call site and a real
  call site inside a `${…}` interpolation is never missed.
- [`i18n-lexemes.mjs`](scripts/ci/i18n-lexemes.mjs) — where one comment, string, or regex literal
  ends, and where a line ends. All four JavaScript line terminators count, CRLF as one, so a
  reported line points at the real source line whatever the file's line endings are.
- [`i18n-lex-mode.mjs`](scripts/ci/i18n-lex-mode.mjs) — whether a `/` opens a regex literal or
  divides. Getting this wrong corrupts the scan in both directions: a regex read as division lets
  its quotes open a phantom string that hides the rest of the line, and a division read as a regex
  swallows a following string whose prose is then reported as live keys.
- [`json-duplicate-keys.mjs`](scripts/ci/json-duplicate-keys.mjs) — duplicate JSON keys.

**Remediation:** add the missing translation for checks 1, 2, and 4; run `make i18n-generate`
and commit the result for check 3. `make i18n-generate` re-verifies after writing, so it still
fails on a real parity or undefined-key problem instead of papering over it, and it **refuses to
write** when a catalog is unhealthy — an unparseable locale file merges as an absent locale, so
writing first would strip a whole language from the committed catalog. Both locales are
mandatory — `uk` is the main language and `en` the fallback, so neither may lag behind.

**No suppression:** satisfy the gate by adding the missing translation or fixing the key —
never by narrowing the scan scope, dropping a locale from the required set, or adding an ignore
entry. The same root-cause-not-suppression policy used for ESLint, TypeScript, metrics, jscpd,
and the performance budgets applies here.

### Performance Budgets, Bundle Reports, and Route Splitting (issue #117)

Bundle weight is gated deterministically alongside the existing Lighthouse category
scores. All numbers live in one versioned file, [`config/performance-budget.json`](config/performance-budget.json)
(the authoritative source); this table mirrors it and must be kept in sync.

| Budget                           | Bytes   | Enforced by                                |
| -------------------------------- | ------- | ------------------------------------------ |
| `raw.maxInitialEntrypointBytes`  | 470 000 | Rspack hints (`error`) — build fails       |
| `raw.maxAssetBytes`              | 400 000 | Rspack hints (`error`) — per JS/CSS asset  |
| `gzip.maxInitialEntrypointBytes` | 165 000 | `bundle-size-report.mjs` — bundle workflow |
| `gzip.maxAssetBytes`             | 130 000 | `bundle-size-report.mjs` — per chunk       |
| `lighthouse.scriptSizeBytes`     | 265 000 | `resource-summary:script:size` (`error`)   |
| `lighthouse.totalSizeBytes`      | 480 000 | `resource-summary:total:size` (`error`)    |
| `lighthouse.scriptCountWarn`     | 25      | `resource-summary:script:count` (`warn`)   |

Raw budgets are uncompressed (Rspack size hints operate on raw bytes); the gzip and
Lighthouse budgets are transfer size. `serve@14` applies its compression middleware unless
`--no-compression`, so responses ship gzipped (`Content-Encoding: gzip`) and Lighthouse
`resource-summary` measures **compressed** bytes. The resource-summary budgets are therefore
calibrated against measured transfer for the audited URLs (heaviest is `/sign-in` at ~196 KB
script / ~353 KB total, of which ~156 KB is static woff2) plus ~35% headroom. Every existing
Lighthouse category-score assertion is preserved unchanged.

**Commands:**

```bash
make build-analyze  # Prod build + analyzer → dist/bundle-report.html + dist/bundle-stats.json
make perf-budget    # Prod build + enforce the gzip byte budgets (fails on breach)
```

**PR size report:** `.github/workflows/bundle-size.yml` builds the PR and base bundles,
diffs per-entrypoint and per-named-chunk gzip sizes, and posts/updates a sticky comment.
Its report step fails the job when a `config/performance-budget.json` **gzip** budget is
breached; the size diff itself is informational. The job can also fail earlier, in the build
step, when an Rspack **raw** budget is exceeded (that gate fails every production build, not
just this workflow).

**Route-level splitting:** page-level routes are code-split by the module-owned route registry (see
"Route Registry (issue #105)" below). Each route contract declares a dynamic `import()` loader —
named via `webpackChunkName` so the bundle-size report can track its chunk per route — and the
composer wraps every loader in `React.lazy` and attaches a per-route `errorElement`
(`<RouteError landmark=… />`, issue #116) so a page that throws is caught by its own route, not by
the root boundary. The route-level `Suspense` boundary lives in
[`src/components/layouts/root-layout.tsx`](src/components/layouts/root-layout.tsx) and ships a
**non-null**, deferred fallback
([`<RouteFallback />`](src/platform/components/route-fallback/index.tsx)): it paints nothing for
the first 150 ms so fast chunk loads never flash a loader (and avoid the layout shift that cost
~0.03 of the mobile Lighthouse budget), then shows a spinner and announces loading via a polite
live region. `RouteFallback` takes optional `minHeight` and `message` props, so an
in-page Suspense boundary (the registration form's result chunk) reuses it instead of shipping
`fallback={null}`. The MUI theme engine is not on the eager path either: `RouteMapper`, the footer
loader, the app-shell loader and the two shell slots (`ShellSlotFactory`) wrap each lazy
surface in a `ThemedChunkLoader` that fetches the `mui-theme` chunk in parallel with it, and the
paint-path components style themselves with `@emotion/styled`, never `Box` or another
`@mui/material` import. The protected branch is off the eager path as well: `ProtectedRoute` and
`AppLayout` load together from one `protected-layout` chunk, so the public auth and error pages
never download them. To add a page, follow the registry ("Adding a page" below); never eagerly
import a page. Three checks fail CI on a regression:

- the `performance serving` golden test
  ([`tests/unit/tooling/performance-serving.test.ts`](tests/unit/tooling/performance-serving.test.ts))
  pins each page loader to a `webpackChunkName`-named dynamic `import()`, forbids static page
  imports, and asserts the RootLayout boundary keeps the non-null `RouteFallback` (never
  `fallback={null}`). It pins that one file only.
- the **Suspense-fallback ESLint gate** (`suspenseFallbackSelectors` in `eslint.config.mjs`,
  `make lint-eslint`, issue #116) fails a `fallback={null | undefined | false | true | ""}` on any
  element and a `<Suspense>` / `<React.Suspense>` with no `fallback` attribute anywhere in
  `src/**`; must-fail fixtures live in `scripts/ci/eslint-gate-fixtures.mjs`. It is syntactic:
  `fallback={<span />}` passes it, so a visually empty fallback stays a review concern.
- `RouteFallback`
  ([`tests/unit/platform/components/route-fallback/route-fallback.test.tsx`](tests/unit/platform/components/route-fallback/route-fallback.test.tsx))
  pins the deferred-paint and live-region behavior.

**Shared auth-form chunk (issue #315).** The password-recovery form sections reuse a different
subset of the sign-in/sign-up form modules each, so Rspack's `default` preset cut the chunk the
two auth pages used to share into one chunk per consumer set (17 `/sign-in` script requests
instead of 15 in the Lighthouse run that failed). `rsbuild.config.ts` holds three top-level
`splitChunks.cacheGroups` entries, all built by
[`scripts/auth-forms-chunk-group.ts`](scripts/auth-forms-chunk-group.ts). Two answer that failure,
`authFormsVendors` (chunk `auth-forms-vendors`) and `authForms` (chunk `auth-forms`), and the
third is described below. For those two, membership is decided
per module: each `test` admits a module only when both the `sign-in-form-section` and the
`sign-up-form-section` chunks contain it, so nothing recovery-only can reach `/sign-in`, and
then by resource: a module under `node_modules` goes to `auth-forms-vendors`, anything else to
`auth-forms`, so every shared module lands in exactly one of the two. Two groups rather than one
because `main` ships that shared code as two parallel chunks (the shared dependencies and the
shared app code), and a single merged chunk changed the shape of the network graph Lighthouse's
simulated throttling builds for `/sign-up`, costing about two points of mobile score on slow
runners. Both `chunks` filters also admit the two recovery form-section chunks, so a recovery
route that needs one of those shared modules depends on the same two chunks — already cached
after the usual `/sign-in` → "Forgot password" → `/password-recovery` path — instead of carrying
its own copy. They admit the `settings` page chunk too (`SETTINGS_CHUNKS`, issue #330), so
`/settings` takes the shared form fields and react-hook-form from the same two chunks. The
trade-off: a cold visit to a recovery page (the e-mailed reset link) downloads both chunks whole,
including sign-in/sign-up-only shared modules it does not run, and both recovery URLs are in the
Lighthouse audit under the same floors as `/sign-in`, so that cost is measured rather than assumed.
The chunk names live in that file and
`tests/unit/scripts/auth-forms-chunk-group.test.ts` pins the per-module rule of both groups,
including that a vendor module never reaches `auth-forms` and an app module never reaches
`auth-forms-vendors`; the `performance serving` test pins the wiring of both groups and that
each selects the chunk names the loaders' `webpackChunkName` values emit, so renaming a loader's
chunk cannot silently disable either group. Chunk
sizes are not recorded here: they come from the PR's bundle-size comment, and whether `/sign-in`
clears the mobile floor is decided by CI Lighthouse, not by a local build.

**Shared auth-page vendors (issue #362, owner decision 2026-11-06).** The third entry,
`authPageVendors` (chunk `auth-page-vendors`), takes the `node_modules` modules that both the
`sign-in` and the `sign-up` page chunks contain. The app shell's lazy chunks had split that code
into pieces that compress worse, which put `/sign-in` at 265,997 bytes against the 265,000
`lighthouse.scriptSizeBytes` budget. With the group it passes in CI, and no budget was raised. The
same two tests pin its rule and its wiring.

**No suppression:** satisfy a budget by reducing/splitting the bundle, never by raising a
limit without rationale, disabling `hints`, or excluding files from the report. The same
root-cause-not-suppression policy used for ESLint, TypeScript, metrics, and jscpd applies.

## Architecture

### Module Structure

The codebase follows a modular architecture:

```bash
src/
├── modules/          # Feature modules
│   ├── notifications/
│   └── user/
│       ├── features/        # Feature-specific code
│       │   └── auth/
│       │       ├── stores/        # useAuthStore (Zustand) + composition root
│       │       ├── repositories/  # AuthRepository, API clients, error factory
│       │       └── types/         # Auth types (AuthError, AuthStore, ...)
│       ├── store/           # Shared response/error mappers
│       └── package.json     # Module metadata
├── components/      # Reusable UI components (prefixed with UI*)
├── features/        # App-shell features (home, example)
├── hooks/           # Shared hooks (use-async-list, use-feature-flag)
├── platform/        # @vilnacrm/platform-module: HTTP client, errors, observability, DI,
│                    # reliability, session, connectivity, shared UI
├── api/             # API contracts and generated types
├── config/          # DI aggregator, auth-token seed, i18n config
├── routes/          # Route registry + composer (module-owned route contracts)
└── providers/       # React context providers
```

### Scaffolding a module or feature (issue #108)

Modules and features are **generated, never hand-rolled**:

```bash
make new-module name=orders feature=order-list        # module + first feature
make new-feature module=orders feature=order-detail   # feature in an existing module
make verify-scaffold                                  # gate the templates themselves
```

The generator (`plopfile.ts` + `scripts/templates/`) emits a skeleton that passes
`make lint-deps`, `lint-tsc`, `lint-eslint`, `lint-dup`, `lint-md`, `lint-prettier` and
`lint-metrics` with zero edits: only policy-allowed folders, kebab-case names, a
repository public index, a DI token plus its registration, a container-free feature entry,
the `en`+`uk` locale pair, a module-owned route contract, and mirrored unit + E2E test
skeletons. It appends the CODEOWNERS entry and **prints** — never rewrites — the two
order-sensitive lines you add by hand (`src/config/dependency-injection-config.ts` and
`src/routes/registry.ts`).

The allowed folder names live in **one** place, [`config/module-shape.json`](config/module-shape.json),
which both the generator and `.dependency-cruiser.js` read; `tests/unit/tooling/module-shape.test.ts`
fails if a second copy ever appears. `make verify-scaffold` (CI check `scaffold`) generates a
throwaway module, runs the static gates against it, then removes it — so the templates cannot
silently drift from the policy. Full reference: [`docs/scaffolding.md`](docs/scaffolding.md).

The platform staging folder `src/platform` has the same module shape (#419, Story 2.23): `config/`,
`lib/<area>/`, `utils/<area>/`, `hooks/`, `components/` with `components/types/<component>`,
`features/<feature>/` (`session`, `notification-outlet`, `connectivity`) and `types/<area>/`, with
its tests mirrored under `tests/unit/platform` and `tests/integration/platform`. The eleven
intra-module dependency-cruiser rules run under both roots through one `MODULE_ROOT` capture,
`platform-shared-layers-no-feature-import` keeps the shared layers off the features, and
`make new-platform-area area=<a> [layer=lib|utils|config] [di=yes]` and
`make new-platform-feature feature=<f>` scaffold it, printing the `exports`, `tsconfig.paths.json`,
README key-table and aggregator lines rather than writing them; `make verify-scaffold` gates both
generators too. Keys stay area names, not folders (`./ui/*` for `components/`, `./notifications*`
for `features/notification-outlet/`); `src/platform/README.md` holds the key → target table.

Repeated generation stays DRY under the zero-tolerance jscpd gate because the shared loading
state machine lives in `src/hooks/use-async-list.ts` and the shared section chrome (heading,
status copy, polite live region) in `src/components/ui-async-section/`, rather than being
copied into every scaffold.

### Dependency Injection

The project uses tsyringe for DI with **per-module / per-infra composition roots** (issue #109):

1. Each module/infra area owns a **composition root** (`di.ts`) that registers only its own
   bindings, plus a co-located **token module** (`tokens.ts`) that declares only its own
   symbols. Registration ownership is decentralized — there is no global token literal, and the
   one global file (`dependency-injection-config.ts`) is a registration-free aggregator (see 2):
   - Infra: `src/platform/lib/https-client/{di,tokens}.ts` (`HTTP_TOKENS`),
     `src/platform/lib/observability/{di,tokens}.ts` (`OBSERVABILITY_TOKENS`),
     `src/platform/lib/error-handling/{di,tokens}.ts` (`ERROR_TOKENS`),
     `src/platform/lib/error-reporting/{di,tokens}.ts` (`ERROR_REPORTING_TOKENS`),
     `src/platform/utils/error-parsing/{di,tokens}.ts` (`ERROR_UTILS_TOKENS`, issue #419),
     `src/platform/config/runtime-config/{di,tokens}.ts` (`RUNTIME_TOKENS`).
   - Module: `src/modules/user/config/{di,tokens}.ts` (`AUTH_TOKENS`). It aggregates the
     module's per-area registrars (`lib/apollo/di.ts`, `features/{auth,settings}/di.ts`), and
     `no-module-registrar-import-outside-module-root` lets no other file import them (#419).
   - Module: `src/modules/notifications/config/{di,tokens}.ts` (`NOTIFICATION_TOKENS`,
     `NotificationsRegistrar`, issues #391, #419), applied by the aggregator after the user module
     registrar. It is the module composition root, so `.dependency-cruiser.js`
     `DI_COMPOSITION_ROOTS` matches it and `no-di-config-import-outside-composition-root` guards it;
     `no-cross-module-imports` keeps the module and the user module apart in both directions.
2. Each root is a `ModuleRegistrar` (`src/platform/types/di/module-registrar.ts`) singleton.
   `src/config/dependency-injection-config.ts` is a **thin aggregator** holding **zero**
   `container.register*` calls — it default-exports the registrars as a `ModuleRegistrarSet`.
   `ShellRegistrarSource` (`src/config/shell-registrar-source.ts`) is its one importer: the entry
   registers it as the `shell` source of the platform container holder `containerProvider`
   (`@vilnacrm/platform-module/di/container`, issue #419), whose `load('shell')` imports the
   aggregator on first use and applies every registrar to the tsyringe container. Adding a module =
   one import + one array entry there, plus that module's own `config/{di,tokens}.ts`.
3. `reflect-metadata` is imported once, at the top of the aggregator
   `src/config/dependency-injection-config.ts` — never in `src/index.tsx`, so the polyfill
   loads with the container and stays out of the auth paint path. `containerProvider.load` settles
   the source before it imports tsyringe, so the polyfill is evaluated first.
4. Use `@injectable()` on classes; register them in the owning area's `di.ts`.
5. Resolve / inject via the area's namespaced tokens, e.g.
   `@inject(HTTP_TOKENS.HttpsClient)` or `container.resolve<Type>(AUTH_TOKENS.AuthRepository)`.
   A source file imports only its own concern's token module plus shared-infra token modules —
   never a sibling module's token module (dependency-cruiser-enforced).

The auth store stays container-free: only the composition root
(`src/modules/user/features/auth/stores/index.ts`) touches the DI container, and it
loads the container through `containerProvider.load('shell')` plus `AuthStoreActions` behind a
dynamic `import()` on the first auth action. This keeps Apollo Client, zod, tsyringe, and the
repositories out of the chunks needed to paint the authentication page (mobile Lighthouse budget):

```typescript
// src/modules/user/features/auth/stores/index.ts (composition root)
private async load(): Promise<AuthStoreActions> {
  const container = await containerProvider.load('shell');
  const { default: ActionsClass } = await import('./auth-store-actions');
  return container.resolve(ActionsClass);
}
```

Auth state pattern (`src/modules/user/features/auth/stores/`):

```typescript
// use-auth-store.ts — a Zustand store (`create`, no middleware; ADR-002) in a hook file, so the
// no-static convention (issue #100) does not apply and the paint path stays container-free (no
// tsyringe in the auth chunk). React reads it through selectors; writers hold it as an
// `AuthStateWriter`, whose `setState` takes an `AuthStatePatch`. The DI graph receives it by value
// as `AUTH_TOKENS.AuthStore`. The session itself (token, refresh token, email) lives in the
// platform `sessionStore` (`@vilnacrm/platform-module/session`, Story 2.14 of #419), which
// `src/index.tsx` seeds with `sessionStore.seed(sessionSeedSource.read())` before the first render.
export const CLEARED_AUTH_STATE: AuthState = {/* cleared fields */};
const useAuthStore = create<AuthState>()(() => CLEARED_AUTH_STATE);
export default useAuthStore;

// auth-store-selectors.ts — selectors grouped in a class, exported as a singleton (no free functions)
class AuthStoreSelectors {
  public loginLoading(s: AuthState): boolean {
    return s.loginLoading;
  }
}
export default new AuthStoreSelectors();
```

#### Components consume DI through `useService` only (issue #128)

A React component (`src/**/*.tsx`) obtains a behavioral collaborator — service, repository,
mapper, factory, error handler — **only** through the single sanctioned bridge
[`src/platform/hooks/use-service.ts`](src/platform/hooks/use-service.ts), imported as
`@vilnacrm/platform-module/di` (issue #419):

```typescript
import { useService } from '@vilnacrm/platform-module/di';
import AUTH_TOKENS from '@/modules/user/config/tokens';

export default function ProfileCard(): JSX.Element {
  const repo = useService<AuthRepository>(AUTH_TOKENS.AuthRepository);
  // …
}
```

`useService` is a hook: call it at the top level of a component or of another hook, never at
module scope.

`useService` memoizes on the token and resolves through the platform holder
(`containerProvider.current()`), which throws `container not loaded` until a source has loaded, so
every route whose page calls `useService` awaits `containerProvider.load('shell')` in its loader
(the settings route today). In component tests the collaborator is swapped by registering a mock
against the same token (`container.register(TOKENS.X, { useValue: mock })`, after
`tests/utils/shell-container.ts` filled the holder) or by jest-mocking
`@vilnacrm/platform-module/di` — never by monkey-patching module exports. That is the
substitutability #100 guarantees for non-React code, now extended to the React layer.

A component must **not** `new` a behavioral class, and must not value-import an injectable
service/repository/mapper/factory/handler. Two gates enforce it, both inside `make lint`:

- **ESLint** (`no-restricted-syntax` on `src/**/*.tsx`) fails a `new <PascalCaseClass>()`.
  Built-in constructors (`new Error/URL/Date/Map/…`) are allowlisted out of the selector.
- **dependency-cruiser** `components-no-direct-injectable-import` fails a **value**-import into a
  component of the platform service areas its `PLATFORM_SERVICES` regex names
  (`src/platform/{lib,types}/{https-client,resilience,error-handling,error-reporting}/**`,
  `src/platform/{lib,types}/{security-events,locale-formatter,observability}/**` and
  `src/platform/{utils,types}/error-parsing/**`), a module feature's
  `{data-providers,repositories,transformers}/**`, `src/modules/*/store/**`,
  `src/modules/*/transformers/**`, `src/modules/*/lib/scrubbing/**`, `*-factory`, `*-mapper`, or
  `*error-handler*`. It also still lists `src/services/**`, a retained target with no files
  today. `import type` stays allowed — annotations bind nothing.

**Carve-outs** (container-free by design, not modernization debt): the auth render path
(`src/modules/user/features/auth/**`, whose mobile Lighthouse budget forbids eager DI), the
route composer/mapper singletons (`src/routes/route-{composer,mapper}.tsx`, issue #105 — not the
whole `src/routes/` tree), and the app entrypoint. The root error boundary is **not** on the
list and needs no entry (issue #116): `UIErrorBoundary`
(`src/platform/components/error-boundary/ui-error-boundary.tsx`) receives its reporter by **prop** from
`src/index.tsx` — the carve-out that imports `boundaryErrorReporter` — and value-imports only
`src/platform/lib/reliability/**`, so the class-component-cannot-call-a-hook exemption the old
`AppErrorBoundary` needed is gone with it; its functional descendants `ErrorFallback` and
`RouteError` can call `useService` and stay gated too. Both gates read the same carve-out list,
so they never disagree about which file is exempt. The carve-outs keep their module singletons
(`formValidators`, `use-auth-store`, `auth-store-selectors`, `routeComposer`,
`boundaryErrorReporter`) — do not migrate them onto `useService`. The carve-out is itself
enforced by two rules:

- `no-paint-path-import-di-bridge` — the auth feature must never **reach** the bridge file
  `src/platform/hooks/use-service.ts`; the holder `container-provider.ts` stays reachable.
  It is a `reachable` rule, so routing the bridge through an intermediate shared component
  does not evade it, and the eager composition-root import can never land in the auth chunk.
  `config/paint-path-bridge-rule.js` builds it from the paint-path roots and the bridge file
  `.dependency-cruiser.js` passes, so the rule itself travels in the gate-policy pack.
- `no-eager-shell-import-di-bridge` — `src/index.tsx`, `src/app.tsx`, and `src/routes/**` must
  not **import** the bridge, keeping the container out of the initial bundle. This one is
  deliberately direct-edge: the route registry dynamically imports every page, so demanding
  reachability here would forbid the bridge in exactly the lazily routed components it exists
  for. The code-split boundary is where the cost stops.

**Honest limitation:** the gate is syntactic and `.tsx`-only. Hooks (`use-*.ts`) are **not**
covered — `new RegistrationHandlersFactory(…)` in `@auth/hooks/use-registration-handlers.ts`
stays a review-gate concern. ESLint cannot
know which PascalCase identifier is behavioral (the built-in allowlist must be maintained), and
dependency-cruiser keys on path conventions, so a behavioral class placed outside those paths or
re-exported through a barrel is not caught. Satisfy both gates by adding the token, registering
the class, and resolving via `useService` — never with `eslint-disable`, a dependency-cruiser
ignore, or `@ts-ignore`.
[`tests/unit/tooling/component-di-gate.test.ts`](tests/unit/tooling/component-di-gate.test.ts)
proves both gates still fire on a violating fixture and stay silent on every carve-out.

### No static methods or free functions (issues #100, #89, #180)

Non-React application code (services, repositories, mappers, factories, stores, and
utilities under `src/**/*.ts`) must **not** use `static` class members, standalone
(free) functions — neither `export function foo()` / `export default function foo()` nor
`export const foo = () => …` — **nor function-valued properties of a top-level object
literal** (`export default { map(r) { … } }`, `const helpers = { validate: (x) => … }`).
Use **instance methods on an injectable class** instead.

**Why:** mockability and testability. Static methods and free functions bind at the call
site and resist substitution, pushing tests toward module mocking and monkey-patching.
Instance methods behind a tsyringe token can be swapped for mocks/spies via the DI
container — collaborators are injected, not reached for.

**How to apply:**

- Behavioral collaborators (services, repos, mappers, factories, error handlers) are
  `@injectable()` classes registered in `dependency-injection-config.ts` against a token
  in `tokens.ts`, and resolved via `container.resolve<Type>(TOKENS.X)` or constructor
  `@inject`.
- Render-path state helpers that must stay container-free for the auth-page Lighthouse
  budget (`auth-store-selectors`) are instance classes exported as a **module singleton**
  (`export default new X()`), so call sites stay `X.method(...)` and no tsyringe is pulled into
  the paint path. The stores themselves are Zustand hooks in `use-*-store.ts` files
  (`use-auth-store.ts`, `use-connectivity-store.ts`), exempt like any hook.
- Pure helpers/validators/type-guards/style-helpers/lazy-loaders also become instance
  methods on a singleton class rather than free functions.

**Exempt:** React components (`*.tsx`, including class error boundaries that need
`static getDerivedStateFromError`) and hooks (`use-*.ts` / `use-*.tsx`) — they are
functions by definition.

**Enforcement:** an ESLint `no-restricted-syntax` gate (in `eslint.config.mjs`, scoped to
`src/**/*.ts` excluding `use-*`) fails the build on `static` members and standalone
functions — `function` declarations (including generators), default-exported functions,
and top-level arrow / function-expression `const`s — **plus function-valued properties of
top-level object literals**, including `as const` / `satisfies` wrappers (issue #180).
ESTree gives method shorthand `value.type === 'FunctionExpression'`, so `{ m() {} }` and
`{ m: () => {} }` are both matched. It runs in `make lint-eslint` and the `static testing`
workflow. Satisfy it by refactoring to instance methods — never with `eslint-disable`.

When a singleton's methods are consumed, call them **on the singleton**
(`authActions.loginUser(…)`) and pass the object, never a destructured or otherwise
detached method reference — a prototype method loses its receiver and throws at runtime,
and TypeScript cannot see it because `AuthActions` types its members as plain function
properties. `use-login-submitter` and `use-registration-handlers` pin this with
`mock.contexts` assertions.

This gate is the canonical enforcement of the **only classes outside React components**
convention (issue #89, closed as covered here): with free functions banned in non-React
`.ts`, all such logic is class-encapsulated, so #89 needs no separate ESLint or
dependency-cruiser rule. Issue #180 closed the common statically-detectable half of #89's
acknowledged residual. What remains a **review-gate** concern — deliberately not matched,
because widening to arbitrary-depth `Property` would flag idiomatic nested MUI `sx`
callbacks and zustand-style slices — is nested (depth > 1) object literals,
`Object.freeze()`-wrapped literals, and dynamically assigned methods (`obj.method = fn`).

### Class naming convention (role → pattern suffix, issue #129)

With statics and free functions banned, every unit of non-React logic is a class, and the class
**name** is the first thing a reader, a reviewer, an AI agent, and a DI token see. A name is
`<DomainNoun…><RecognizedPatternSuffix>`: PascalCase, singular, with the suffix naming the **role**
and the nouns naming the **domain** — and the pair must be true: a `*Mapper` maps, a `*Factory`
constructs, a `*Repository` is the data-access boundary. The single source of truth is
[`config/class-naming-policy.js`](config/class-naming-policy.js); `eslint.config.mjs` builds its
selectors from it and
[`tests/unit/tooling/class-naming-gate.test.ts`](tests/unit/tooling/class-naming-gate.test.ts)
fails the build when this table and that file disagree.

**Approved role → suffix table.** Every class in `src/**/*.ts` (minus the #100 ignores — hooks,
type files, stories, tests) must end in one of these:

| Suffix         | Role                                        | Pattern lineage                   |
| -------------- | ------------------------------------------- | --------------------------------- |
| `*Repository`  | persistence / API boundary of an aggregate  | DDD / PoEAA                       |
| `*Service`     | domain-qualified operation                  | DDD domain service                |
| `*Factory`     | encapsulated construction                   | GoF Factory                       |
| `*Builder`     | step-wise construction of an object         | GoF Builder                       |
| `*Mapper`      | translation between representations         | PoEAA Data Mapper                 |
| `*Transformer` | translates transport payloads into outcomes | Miro Transformer (#332)           |
| `*Adapter`     | conforms one interface to another           | GoF Adapter                       |
| `*Strategy`    | interchangeable algorithm                   | GoF Strategy                      |
| `*Handler`     | processes a request or event                | Chain of Responsibility           |
| `*Guard`       | precondition: boolean, type, or throwing    | type-guard idiom                  |
| `*Validator`   | validates input against rules               | DDD Specification                 |
| `*Validators`  | catalog of validators, one singleton        | repo idiom (form validations)     |
| `*Normalizer`  | canonicalizes a value into one shape        | enterprise Normalizer             |
| `*Parser`      | parses a serialized form                    | parser idiom                      |
| `*Processor`   | transforms a payload in a pipeline          | enterprise integration            |
| `*Detector`    | classifies or recognizes a condition        | recognizer idiom                  |
| `*Monitor`     | observes a rolling window of events         | observer idiom (#159)             |
| `*Reporter`    | emits telemetry or signals to a sink        | observer idiom (#115, #159)       |
| `*Signals`     | publishes one flow’s security signals       | repo idiom (#159)                 |
| `*Scrubber`    | redacts sensitive fields                    | repo idiom (#115)                 |
| `*Selectors`   | read-only projections over state            | Redux / Zustand selectors         |
| `*Store`       | state container                             | Flux / Zustand                    |
| `*Actions`     | state transitions of a store                | Flux                              |
| `*Cache`       | memoized instances keyed by arguments       | PoEAA Identity Map                |
| `*Loader`      | loads a resource or module on demand        | lazy-loading idiom                |
| `*Prefetcher`  | loads resources ahead of demand after load  | resource-prefetch idiom (#309)    |
| `*Client`      | outbound transport client                   | enterprise Gateway                |
| `*API`         | typed façade over one remote API            | enterprise Gateway                |
| `*Provider`    | supplies a value or capability              | provider idiom                    |
| `*Providers`   | catalog of providers, one singleton         | provider idiom (OAuth)            |
| `*Source`      | reads a value from where it is stored       | data-source idiom (#145)          |
| `*Seed`        | test-only preloaded value, compile-guarded  | repo idiom (#158)                 |
| `*Registrar`   | DI composition root of one area             | registry idiom (#109)             |
| `*Core`        | container-free half of a two-layer boundary | repo idiom (#115, #155, #159)     |
| `*Config`      | typed configuration value object            | repo idiom (env / runtime config) |
| `*Env`         | raw environment reader                      | repo idiom (#112)                 |
| `*Url`         | URL value object                            | DDD Value Object                  |
| `*Target`      | resolved destination value object           | DDD Value Object (#150)           |
| `*Correlation` | session-scoped correlation identifier       | DDD Value Object (#159)           |
| `*Deadline`    | time-bounded abort scope of one request     | gRPC / Go context deadline (#147) |
| `*Navigator`   | adapter over browser navigation             | GoF Adapter (window)              |
| `*Error`       | thrown error class                          | JavaScript Error subclass         |
| `*Errors`      | catalog of error constructors or codes      | repo idiom                        |
| `*Signal`      | error subclass carrying one typed event     | repo idiom (#159)                 |
| `*Styles`      | Emotion style object holder                 | repo idiom                        |
| `*Impl`        | concrete implementation of an interface     | repo idiom (AuthRepositoryImpl)   |

A suffix alone is not a name: `class Repository {}` or `class Factory {}` fails the allowlist
exactly as `class Thing {}` does — the domain noun in front of it is mandatory.

**Banned names** (vague / role-hiding; they license grab-bag responsibilities): `Manager`,
`Helper`, `Util` / `Utils`, `Data`, `Info`, `Common`, `Misc`, `Stuff`, `Wrapper`, `Object`, and a
domain-less bare `Service` (`Service`, `AppService`, `MyService`). An abstract `Base*` superclass
(`BaseAPI`) is the one allowlist carve-out: it exists to be extended, and the leaf name is the
subclass's.

```ts
// BAD — role hidden, invites a grab-bag of unrelated methods
class AuthManager {}
class ErrorHelper {}
class HttpUtils {}
class ResponseData {}
class Service {}

// GOOD — domain noun + recognized pattern suffix; the role is self-evident
class ApiErrorFactory {} // repositories/api-error-factory.ts
class EmailValidator {} // user/lib/validations/email.ts
class ApiErrorGuard {} // platform/lib/api-errors/is-api-error.ts
class RegistrationResponseMapper {} // store/registration-response-mapper.ts
class FetchHttpsClient {} // platform/lib/https-client/fetch-https-client.ts
```

**Before creating or renaming a class, an agent MUST:**

1. State the class's single role in one sentence ("this maps X to Y", "this builds Z").
2. Pick the matching suffix from the table. If none fits, choose the closest GoF / DDD /
   enterprise-pattern suffix and **add it to `config/class-naming-policy.js` and to this table in
   the same change**, with its rationale — never coin an undocumented suffix, never reach for
   `Manager` / `Helper` / `Util`.
3. Form `<DomainNoun…><Suffix>`, PascalCase, singular, no abbreviations in the role part
   (established domain acronyms — `Api`, `Http`, `Url`, `OAuth`, `GraphQL` — are nouns, not
   roles).
4. Keep the DI token in the owning area's `tokens.ts` and the kebab-case file name in sync with
   the class name (`ApiErrorGuard` → `api-error-guard.ts`).
5. Run `make format && make lint`; fix a finding by renaming, never with a suppression.
6. Rename nothing on the container-free auth render path in a way that pulls tsyringe or a token
   module into the paint chunk — `useAuthStore` and `useConnectivityStore` keep their names.

**Enforcement.** Four `no-restricted-syntax` selectors, all at `error`, spread into the same
`src/**/*.ts` override blocks as the #100 / #180 gates (flat config replaces rather than merges
the rule per file): an unnamed-class ban (`export default class {}`, `const x = class {}`),
the banned-suffix denylist, the bare-`Service` ban, and the approved-suffix allowlist. They match
`ClassDeclaration` and `ClassExpression` alike. The allowlist ships at
`error` rather than the issue's proposed `warn` because a warning never fails `eslint .` (the
issue-#164 lesson) — the calibration the warn tier was meant to buy was done here instead, by
inventorying every class in scope; the only name that did not fit, `HttpErrorThrower`, was dead
production code (nothing under `src/` imported it) and was deleted with its tests rather than
given a suffix. Each selector has a must-fail fixture in `scripts/ci/eslint-gate-fixtures.mjs`
(the issue-#189 rot guard demands one), and the gate test runs the exact selectors through a real
`Linter` against banned, bare, unsuffixed, abstract-`Base*`, and approved names.

**Honest limitation.** This is a **naming** gate, not a **role-correctness** gate. It catches
`AuthManager` and a bare `Service`; it cannot tell whether a class named `RegistrationResponseMapper`
also quietly does HTTP, or whether `ThingProcessor` hides a meaningless noun. Role ↔ name
truthfulness is semantic and stays an agent rule plus a review-gate concern. Classes inside
`use-*.ts` hook files (`AuthTokenStore`, `AsyncListLoader`) sit outside the `src/**/*.ts` scope
by the #100 ignore list and follow the table by review; React components and class error
boundaries in `.tsx` keep the `UI*` prefix / `*Boundary` idiom and are exempt from the suffix
table, though the banned-name list still applies to them in review.

### Collaborators arrive through DI, never through a value import (issue #130)

**Convention:** inside a class in a logic directory, the only behavioral collaborators a method
may invoke are those received through DI — a constructor `@inject(TOKENS.X)` parameter or a
`useFactory` / `instanceCachingFactory` parameter resolved from the container. A class MUST NOT
value-import another project module that provides behavior and call it directly. If a class needs
collaborator `X`, give `X` a token in the owning area's `tokens.ts`, register it in that area's
`di.ts` composition root (issue #109), and inject it.

This is the next step after #89/#100: those made every behavioral unit an instance method on a
class; this governs _how those classes obtain each other_. A hard-wired collaborator resists
substitution in tests, so the class only _looks_ injectable.

`src/modules/user/features/auth/repositories/graphql-sign-in-repository.ts` is the exemplar — the
Apollo client arrives via `@inject(AUTH_TOKENS.ApolloClient)`, and its remaining value imports are
exactly the allowed carve-outs.

**Allowed value imports inside a logic class:**

| Carve-out            | Examples                                                             |
| -------------------- | -------------------------------------------------------------------- |
| `import type`        | any annotation-only import (issue #88)                               |
| `extends` base class | `BaseAPI` — inheritance cannot be injected                           |
| DI mechanism         | `tsyringe`, `reflect-metadata`                                       |
| DI tokens            | `**/tokens.ts`                                                       |
| Config data          | `@vilnacrm/platform-module/env`, `@/routes/route-paths`              |
| Error classes        | `@vilnacrm/platform-module/api-errors`, `http-error` (thrown)        |
| Constant maps        | `response-messages`, `error-codes`                                   |
| Data contracts       | `**/response-schemas.ts` (zod), `*-mutation.ts` / `*-query.ts`       |
| Public barrels       | `@/modules/<m>`, `@auth` — the only cross-boundary path (issue #107) |
| Pure leaf libraries  | `uuid`                                                               |

**Third-party policy — position (A), adapter + token.** A behavioral library is wrapped behind an
`@injectable()` adapter and a token rather than called from a feature class: Apollo through
`ApolloLinkFactory` (the link chain) and `SessionLinkFactory` (the Bearer token and the 401
sign-out link), behind `AUTH_TOKENS.ApolloClient` — the two files `RESTRICTED_LIBRARY_ADAPTERS`
lists; Sentry and `web-vitals` through the
observability boundary (issue #115); zod schemas declared in a `response-schemas` contract module
and passed to collaborators **as data**. This is enforced as an **allowlist**, not a denylist of
known-behavioral packages: only `tsyringe`, `reflect-metadata`, and `uuid` may be value-imported
inside a logic class, so a future behavioral dependency cannot slip in unchallenged — adding one
is a reviewable policy edit. `import type` from any library stays allowed, as do all libraries in
components and hooks, which this scope excludes.

**Base-class tradeoff.** `extends X` is the one place IoC is bypassed, so a base class must stay a
thin template (as `base-api.ts` is — it only forwards an injected `apiErrorFactory`). Prefer
**composition over inheritance** for behavior; a deep behavioral base class defeats the rule's
intent and is a review-gate concern the gate cannot see.

**Enforcement — two layers, one policy.** The single source of truth for the scope, the
carve-outs, and the allowlists is one policy in two halves (#419, Story 2.24). The rules half,
[`config/di-collaborator-policy.js`](config/di-collaborator-policy.js), holds what names no
repository path: the file-kind carve-outs (root-free globs such as `**/*.tsx`), the library
allowlist, the allowed-target kinds and the selector and rule builders. The paths half,
[`config/di-collaborator-paths.js`](config/di-collaborator-paths.js), is what each repository
owns: the scope globs and regexes, the render-path carve-outs, the composition-root files, the
target locations and the alias specifiers. `withPaths(paths)` joins them, and fails on a target
kind the paths half does not locate or a location for an unknown kind; the gate test fails when the
rules half holds a `src/` or alias string literal. Both layers read the joined policy, so they
cannot drift:

| Layer              | Where                                         | Sees                     |
| ------------------ | --------------------------------------------- | ------------------------ |
| ESLint             | `no-restricted-syntax` in `eslint.config.mjs` | the exact `import` line  |
| dependency-cruiser | `injectable-classes-no-value-imports`         | resolved paths + aliases |

Both run under `make lint` (`lint-eslint` and `lint-deps`), which the `static testing` workflow
executes, and both are in `CI_LINT_TARGETS` for the parallel lint runner; `lint-deps` additionally
runs in the standalone `dependency-cruiser.yml` workflow. The **project-module** ban is enforced
by both layers; the **third-party allowlist** is ESLint-only, because the dependency-cruiser rule
scopes its `to` clause to `^src/`.
[`tests/unit/tooling/di-collaborator-gate.test.ts`](tests/unit/tooling/di-collaborator-gate.test.ts)
fails the build when a policy entry goes stale, when the two layers disagree, when a carve-out
starts hiding an `@injectable()` class, or when an allowlisted barrel starts re-exporting one.

**Scope and carve-outs.** Gated (`LOGIC_SOURCE_GLOBS` in `config/di-collaborator-paths.js`): the
moved platform areas
(`src/platform/lib/{api-errors,https-client,resilience,error-handling,error-reporting}/**`,
`src/platform/lib/{security-events,locale-formatter,observability}/**`,
`src/platform/utils/error-parsing/**` and `src/platform/features/*/{stores,transformers,utils}/**`),
the user module's Apollo link factory, text scrubbers and user-service transport
(`src/modules/*/lib/{apollo,scrubbing,user-service}/**`),
`src/modules/*/store/**`, `src/modules/*/transformers/**`, and
`src/modules/*/features/*/{data-providers,repositories,stores,transformers,utils}/**`.
`src/services/**` and `src/utils/**` are still listed as retained globs for new code, but neither
folder holds a file today.

Three different things are outside the gate, and the distinction matters when you add a file:

- **Never in scope** (no policy entry needed): anything outside those globs — a feature's
  `components/` folder, plus `src/components/**`, `src/styles/**`, `src/routes/**`,
  `src/providers/**`, `src/config/**` and every `src/modules/*/lib/**` folder other than the three
  gated above — which is why the validator singletons in `src/modules/user/lib/validations/` need
  no policy entry despite being container-free: no `LOGIC_SOURCE_GLOBS` entry matches them.
- **In scope but exempted by file kind** in `EXEMPT_PATTERNS`: React components (`.tsx`),
  tests/stories/`.d.ts`, type-only files, hooks (`use-*.ts` — `use-auth-state` sits inside the
  gated `stores/` folder), composition roots (`di.ts` — they must value-import every concrete
  class to register it), token modules, and index barrels.
- **In scope but exempted by explicit path** in `EXEMPT_RENDER_PATH_FILES`: the
  **container-free render-path singletons** — `auth-store-selectors`,
  `response-schemas`, `map-registration-error`,
  `load-registration-notification`, `registration-handlers-factory`,
  the social sign-in `social-sign-in-flow-source`, `social-sign-in-navigator` and
  `social-callback-view-mapper`,
  `auth-error-reporter`, `boundary-error-reporter` (the reporter the paint-path error
  boundaries receive by prop, issue #116), `locale-formatter-core`, the
  `security-event-core` and its `auth-failure-monitor` leaf, the observability core /
  correlation-id / sentry-client / sentry-config / pii-scrubber / pii-text-scrubber / web-vitals
  leaves, the
  session the sign-in submit and the e-mail link redeem end (`auth-session-provider`), the chip's
  current-user read (`current-user-client`, `current-user-source`, issue #362), the session
  renewer the auth route contract provides (`session-renewal-adapter`) and the e-mail link redeem
  (`email-token-redeem-handler`, PR #416).

Those stay off the container so the auth page paints without tsyringe — **never** eager-import
`dependency-injection-config.ts` into the paint path, and never convert one of them into a
container-resolved class. Adding a new container-free render-path singleton in a gated directory
means adding it to the paths half of the policy.

**Companion gate:** component-side (`.tsx`) consumption is issue #128
(`components-no-direct-injectable-import`). The two scopes are disjoint (`.ts` vs `.tsx`), so no
edge is flagged twice; keep their names, messages, and carve-outs cross-referenced.

**Honest limitations** (not statically enforceable): a fat base class can still smuggle logic past
`extends`; a barrel re-export or an object literal's method can launder a collaborator (bounded,
not closed, by the barrel-purity assertion); the gate proves a collaborator _arrives_ via DI, not
that the wiring registers the right implementation; and the render-path carve-out is allowlisted
by path, not inferred — adding a new container-free singleton means updating the policy file.

**No suppression:** satisfy the gate by injecting the collaborator or converting to `import type`.
Never `eslint-disable`, `depcruise-ignore`, or `@ts-ignore`.

### Path Aliases

This project follows the Bulletproof React import convention:

- `./X` for same-folder imports
- `@/...` for cross-folder / cross-feature imports
- Avoid deep relative chains like `../../../X` — reach for an alias instead

```ts
// Cross-feature: use the @/ alias
import UITextField from '@/components/ui-text-field';

// Same folder: use a relative import
import { CommentsList } from './comments-list';

// Within the Auth feature (any depth): use the @auth alias
import { GraphQLSignInRepository } from '@auth/repositories';
```

In addition to the project-wide `@/`, the Auth feature has its own scoped
alias `@auth/* → src/modules/user/features/auth/*` so deeply nested imports
into Auth stay readable and within the 100-character soft line limit. Use
`@auth/...` whenever the target lives under `src/modules/user/features/auth/`,
regardless of whether the importer is inside or outside the feature. The bare
`@auth` (→ the feature `index` barrel) is the feature's public API entry point.

**Module/feature public API contract (issue #107):** crossing a module or
feature boundary is allowed **only** through its `index` barrel —
`@/modules/<m>` for a module, `@auth` (bare) for the Auth feature. Deep imports
across the boundary fail `no-module-internal-imports` /
`no-feature-internal-imports` (dependency-cruiser) and scoped
`no-restricted-imports` (ESLint). The DI composition root and the app-shell
router are the only sanctioned exceptions — and the router now reaches a
feature **only** through its module-owned route contract barrel
(`features/<f>/routes/index`), enforced by the tightened
`no-routes-import-feature-internals` rule (issue #105); the `ProtectedRoute` guard is a shell
component (`src/components/layouts/protected-route.tsx`, #419 Story 2.20).
See `src/modules/user/README.md` for the full contract and `src/routes/README.md`
for the route registry.

These aliases are configured in:

- `tsconfig.paths.json` for TypeScript
- `rsbuild.config.ts` for RSBuild
- `jest.config.ts` for Jest

### Runtime configuration and feature flags (issue #145)

Everything under `@vilnacrm/platform-module/env` is **build-time** configuration: RSBuild inlines
`REACT_APP_*` into the bundle, so changing one needs a rebuild.
`@vilnacrm/platform-module/runtime-config` is the **runtime** layer — an administrator changes a value
and restarts the container, and the _same_ built artifact is promoted across environments ("build
once, deploy many"). Build-time values remain the defaults; runtime values win.

**Where it lives.** An inline JSON block in the HTML shell (`public/index.html`), carried by a
`script` element with `id="app-runtime-config"` and `type="application/json"` — a data block, not
executable code, so it needs no CSP nonce. `serve.json` already sends `Cache-Control: no-cache`
for `/index.html`, so a redeploy is never served stale.

**Why inline rather than a fetched `app-config.json`.** The mobile Lighthouse floor (0.84) has no
headroom. A config request is not preload-scanner-discoverable — it can only start after
`index.js` executes — so awaiting it before `root.render()` serializes a round trip onto FCP/LCP.
The inline block is read synchronously at zero request cost, which also keeps the module-eval
router construction in `src/routes/routes.tsx` working unchanged.

**Two layers, mirroring `@vilnacrm/platform-module/env`** (measured, not assumed: importing `zod` from
the boot path grows the eager entrypoint from 373 kB to 436 kB raw, or 418 kB with `zod/mini`,
against the 470 kB `raw.maxInitialEntrypointBytes` budget):

| File                              | Deps  | Use it from                                      |
| --------------------------------- | ----- | ------------------------------------------------ |
| `runtime/app-config-source.ts`    | none  | paint path / any zod-free code                   |
| `runtime/app-config.ts`           | `zod` | container code (`RUNTIME_TOKENS.AppConfig`)      |
| `runtime/app-config-schema.ts`    | `zod` | the zod contract                                 |
| `runtime/feature-flag-service.ts` | none  | flag reads (`RUNTIME_TOKENS.FeatureFlagService`) |

Both singletons are registered with `useValue` rather than decorated `@injectable()`, exactly like
the observability render-path leaves (issue #115): the auth page must be able to read a flag
without pulling tsyringe into the eager chunk, and registering the instance is what lets
container-resolved classes inject it instead of value-importing it (issue #130).

**Fail-fast, at the earliest point that can act:**

1. **Container start** — `scripts/docker-entrypoint.sh` runs `scripts/render-app-config.js`, which
   rejects a non-`http(s)` URL, a flag value that is not exactly `true`/`false`, and an
   `APP_CONFIG_FLAG_*` variable naming a flag that does not exist; the entrypoint exits non-zero,
   so a misconfigured deployment never serves.
2. **Browser boot** — `src/index.tsx` calls `appConfigSource.load()` before rendering the app, so
   a malformed block is reported and rendered through the shell's `ErrorFallback` instead of
   silently degrading to defaults.
3. **Container-resolved code** — `appConfig` zod-validates with `z.prettifyError`, and a unit test
   validates the **committed** block in `public/index.html` against the schema so the shipped
   default cannot drift from the contract.

**Settings:** `apiBaseUrl` (`APP_CONFIG_API_BASE_URL`, read by `UserServiceApiUrl` for the four
REST callers user-service has no GraphQL operation for — server sign-out, the social sign-in start
and callback (ADR-006), the social link start, and the profile-photo upload — falling back to
`REACT_APP_MOCKOON_URL`; its origin also widens the CSP `connect-src` and `img-src`), `graphqlUrl`
(`APP_CONFIG_GRAPHQL_URL`, injected into `GraphQLUrl`, falling back to `REACT_APP_GRAPHQL_URL`),
`notificationEventsUrl` (`APP_CONFIG_NOTIFICATION_EVENTS_URL`, the origin of notification-service,
empty by default: the bell then opens no stream; broadcast events only, issue #391),
`flags.<name>` (`APP_CONFIG_FLAG_<UPPER_SNAKE_NAME>`), and `remotes.user`, the user remote's
`/remotes/user/<version>/mf-manifest.json` path, optional and checked by one rule in every layer
against the rows of `@vilnacrm/platform-module/runtime-config/remote-path-cases` (Story 2.22 of #419;
the container renderer writes it from Story 3.2). Languages stay build-time — `src/i18n.js`
initializes i18next at module evaluation and `src/config/i18n-config.js` is `require`d by node
tooling without a TypeScript loader, so that is an i18n boot-path restructuring, not a config
change.

**Reading a flag** — components call `useFeatureFlag(name)` from `@/hooks/use-feature-flag`, the
container-free bridge; `name` is a `FeatureFlag` union member, so a typo is a compile error. No
flag is declared today: the last one, `forgotPassword`, was removed in #309 when the sign-in
"Забули пароль?" link started rendering unconditionally, so the union is `never` and the committed
block ships `{ "flags": {} }`. An environment that still sets `APP_CONFIG_FLAG_FORGOT_PASSWORD`
to a non-empty value fails container start with `Known flags: (none).` and must unset it. The
settings page (issue #330), its three coming-soon sub-pages and their app-shell entry points
(issue #362) ship without a flag: the four routes are registered in every environment, the
sidebar and the drawer always link to all four, and the user menu always links to `/settings`.
The two-factor section of `/settings` (issue #331) is not flagged either: the page always renders
it.

**Flag lifecycle** (introduce default-off → roll out per environment → remove) is documented in
[`docs/feature-flags.md`](docs/feature-flags.md); the module contract is
[`src/platform/config/runtime-config/README.md`](src/platform/config/runtime-config/README.md). A
new flag must be declared in four places — the `FeatureFlag` union, `FEATURE_FLAG_DEFAULTS`, `app-config-schema.ts`,
and the committed block in `public/index.html` — and
`tests/unit/tooling/runtime-config-contract.test.ts` fails the build when those drift apart.

**No suppression:** satisfy the gate by declaring the flag everywhere it belongs, never by
loosening the schema, and never by moving the config read onto a blocking fetch.

### Route Registry (issue #105)

Routes are **module-owned data**, not a hand-edited tree in the app shell. Each
module/feature declares its routes through a typed **public route contract** in
its own `routes/` folder; a central registry collects the contracts and a
composer builds the `createBrowserRouter` tree. `src/routes/routes.tsx` is pure
wiring — it contains no route-array literal and no feature/module page imports.

- **Contract types** — `src/platform/types/routing/{app-route,route-module,shell-slot}.ts`, served
  as `@vilnacrm/platform-module/routes` (`AppRouteObject`:
  `path`/`index`, lazy `load`, declarative `guard`, `meta`; `RouteModule`: `id` + `routes` + an
  optional `shell.userMenu`, `shell.notifications` and `shell.banner` lazy slot loader). Type-only files
  (issue #88). The composer hands the one declared loader of each slot (`routeValidator` rejects a
  second) to
  `protectedLayoutLoader.create`, which wraps it through `ShellSlotFactory`, and passes the slot
  plus a chunk-failure reporter to `AppLayout`, which lazy-loads `UIAppShell` (header, sidebar,
  mobile drawer) around the page outlet (issue #362). `ProtectedRoute`, `AppLayout` and
  `ShellSlotFactory` are not in the eager entrypoint: they arrive together in one
  `protected-layout` chunk (`src/routes/protected-layout-loader.ts`, one `ChunkRetryLoader`, no
  reload), so a public page never downloads them.
- **Module contract** — `src/modules/<m>/features/<f>/routes/index.ts` exports a `RouteModule` whose
  routes lazy-`load` the feature's pages (per-route code splitting preserved). The auth feature:
  `@auth/routes`. The app shell's own routes (home, the eight protected coming-soon sections
  `/boards`, `/products`, `/orders`, `/contacts`, `/analytics`, `/settings/integrations`,
  `/settings/webhooks` and `/settings/billing`, and 404, 403 and 5xx) live in
  `src/routes/app-routes.ts` (the eight coming-soon routes through `src/routes/coming-soon-routes.ts`),
  so the user module imports no `@/components/coming-soon` (#419); all
  eight load the shared `ComingSoonPage` from `@/components/coming-soon` in one `coming-soon`
  chunk.
- **Registry** — `src/routes/registry.ts` collects the contracts (one-line
  append per new module).
- **Composer** — `src/routes/route-composer.tsx` (+ `route-mapper.tsx`,
  `route-validator.ts`, all container-free module singletons) validates the
  contracts, resolves `guard: 'protected'` to the `ProtectedRoute` guard nested
  under `AppLayout`, keeps public routes directly under `RootLayout`, wraps
  each `load` in `React.lazy`, and attaches an `errorElement`
  (`<RouteError landmark=… />`) to the root route, both layout routes, and
  every mapped page — `landmark="region"` under `AppLayout` (its `<main>` would
  otherwise nest a second one), `"main"` elsewhere (issue #116). Its
  `routeErrorHandler()` builds the `onError` callback that `routes.tsx` exports
  as `onRouteError` and `app.tsx` hands to `<RouterProvider onError>`, so a
  route error is reported through `boundaryErrorReporter` with
  `surface: 'route'` while `RouteError` stays presentational.

**Adding a page** — add a route entry to the owning module's
`routes/index.ts` contract, then (for a new module) append it to
`src/routes/registry.ts`. Never edit `src/routes/routes.tsx` or the composer.
Deep-importing a feature page from the shell fails
`no-routes-import-feature-internals`; building a router anywhere but
`routes.tsx`, or a route object with an `element` and no `errorElement` inside
`src/routes/**`, fails the issue-#116 ESLint selectors (see pattern 14).

**Notifications (issues #330, #391)** — a page raises outcomes through one port, never through a
renderer: `useNotifications()`
(`src/platform/features/notification-outlet/hooks/use-notifications.ts`, typed by
`NotificationsPort` in `src/platform/features/notification-outlet/types/notifications-port.ts`)
returns `raise`, `dismiss`, `dismissAll`, `publishFocus` and `clear`, bound to the container-free
Zustand outlet store (`useNotificationOutletStore` in `src/platform/features/notification-outlet/`);
the read hook beside it is `useNotificationAnnouncement`, and the notifications module keeps the
readers only it uses (`useShownNotifications`, `useNotificationViews`,
`useRetiringNotificationViews`, `useNotificationFocus`, `useNotificationFocusReturn`, #419). The
page mounts `UINotificationOutlet`
(`src/platform/features/notification-outlet/components/notification-outlet/`), which publishes its
`returnFocusRef` and `fallbackFocusRef` (the settings `<h1 tabindex="-1">`), clears the store on
unmount, and holds the two always-mounted `UILiveStatus` regions, a polite one for success texts and
an assertive one (`politeness="assertive"`) for error texts, both with the alternating mark so an
identical repeat is spoken again. No outcome has a timer, and at most three are shown. The outlet
draws nothing: the shell's notifications slot (`src/modules/notifications/features/notifications/`,
chunk `notifications-shell`) records each outcome, shows the enabled bell, its unread badge and the
history panel, and draws the outcomes as `UIBellNotice` (chunk `notifications-notice`), the merged
card under the bell at desktop and the caret card below it. Its edge is the neutral `border.strong`
for every kind, at 3:1 or more on the page; only the status icon keeps its colour. Opening the bell
hides the card. Closing a row moves focus to the next close button, then the previous one, then the
published `returnFocusRef` while it is connected and enabled, then `fallbackFocusRef`, then the
bell. The card sets `--app-top-overhang`, so a focused control is never hidden under it, and scrolls
a control that already has focus into view when it measures itself over it; when the page is too
short to scroll that far, it first adds the missing height to the top of `<main>` through
`--app-top-reveal`, which it removes again on unmount. The bell won a comparison of three variants
(owner decision 2026-11-23; see the user module README's notifications decision).

### GraphQL Setup

Apollo Server runs in development for local GraphQL API:

- Schema: Downloaded from `user-service` repo (version pinned in `.env.example`)
- Location: `docker/apollo-server/`
- Port: 4000 (configured via GRAPHQL_PORT)
- Health check: `/health`

### Component Naming

- All reusable UI components are prefixed with `UI*` (e.g., `UIButton`, `UITextField`)
- Components use Material-UI with Emotion for styling
- Theme configuration in `src/platform/lib/theme/theme.ts`

### Localization

Per-feature catalogs are the source of truth; the merged catalog is a committed derived
artifact. Nothing in the build or the dev server regenerates it — it is refreshed on demand and
verified in CI.

- **Source of truth**: `src/**/i18n/{en,uk}.json`, one catalog folder per feature or component
  (for example `src/modules/user/features/auth/i18n/` and `src/components/error-page/i18n/`).
  Both locales are mandatory and their key sets must stay identical.
- **Derived artifact**: `src/i18n/localization.json`, the merge of every **eager** catalog into
  `{ [locale]: { translation: … } }` by `scripts/localization-generator.js`. It is committed,
  so a catalog edit is only half a change until the merged file is regenerated.
- **Lazy catalogs**: a catalog listed in
  [`config/i18n-catalog-policy.json`](config/i18n-catalog-policy.json) (`lazyCatalogs`, paths
  relative to `src/`) is left out of the merged file, because `src/i18n.js` imports that file into
  the eager `index.js` every page downloads. Its route chunk imports it instead and registers both
  locales synchronously when the route module evaluates — before the page's `usePageTitle` runs —
  through the one container-free `lazyCatalogLoader` singleton
  (`src/platform/lib/locale-catalog/lazy-catalog-loader.ts`), whose `register(i18n, catalog)` takes
  the owner's own statically imported JSON as a named `LocaleCatalogPair` and calls
  `addResourceBundle` for both locales (on an instance `init` has not run on yet, once it emits
  `initialized`); the owner keeps the JSON import, so the chunk split does not move, and a new lazy
  catalog adds no loader class. Ten lazy catalogs exist today: the password-recovery copy
  (`password_recovery.*`, `password_reset.*`), owned by
  `src/modules/user/features/auth/routes/recovery-catalog/` and registered by `RecoveryPageLayout`,
  which the `reset-password` and `create-new-password` route modules render; the password-policy
  copy (`password_policy.*`), owned by `src/modules/user/components/ui-password-policy-rules/` and
  registered when that component module evaluates; the settings copy (`settings.*`), owned by
  `src/modules/user/features/settings/` and registered when the `UserProfile` route module
  evaluates; the notification content copy (`ui_notification.*`), owned by
  `src/modules/notifications/features/notifications/components/ui-notification-content/` and
  registered when `UINotificationContent` evaluates; the app-shell copy (`app_shell.*`, issue #362),
  owned by `src/components/ui-app-shell/` and registered when `UIAppShell` (the lazy `ui-app-shell`
  chunk `AppLayout` loads) evaluates; the coming-soon copy (`coming_soon.*`), owned by
  `src/components/coming-soon/` and registered when `ComingSoonPage` evaluates; the user-menu copy
  (`user_menu.*`), owned by `src/modules/user/features/settings/components/user-menu/` and
  registered when the `user-menu` shell slot (`UserMenuSlot`) evaluates; the two-factor challenge
  copy (`two_factor.*`, issue #331), owned by
  `src/modules/user/features/auth/routes/two-factor-catalog/` and registered when the
  `two-factor-challenge` route module evaluates; the low-codes notice copy
  (`recovery_codes_notice.*`), owned by
  `src/modules/user/features/auth/components/recovery-codes-notice/` and registered when the lazy
  `RecoveryCodesNotice` chunk evaluates; and the notification-centre copy (`notification_center.*`,
  issue #391), owned by `src/modules/notifications/features/notifications/` and registered when
  `BellNotifications` (in the `notifications-shell` chunk every protected page loads) evaluates. The
  two #331 catalogs were 3,749 B of the minified merged catalog (about 0.9 KB gzip) on every page.
  The recovery keys were 3,742 B of the minified merged catalog; moving them took `index.js` from
  51,394 B to about 47.9 kB raw, about 3.5 KB less and still about 0.95 KB above the #333 base
  (46,946 B), so the move alone does not restore the `/sign-in` headroom (that base already scored a
  median of about 0.8375 against the 0.84 mobile floor). Keep a key eager when a page outside those
  routes renders it (`sign_in.notices.password_reset` stays in the auth catalog); the gate's owner
  list enforces it. Unit tests opt in per file: `createLocaleI18n` and `tests/i18n/test-i18n.ts`
  carry the merged catalog only, exactly like an eager page, and tests of the recovery routes and
  their components use `createRecoveryLocaleI18n` (settings tests `createSettingsLocaleI18n`,
  notification content tests `createNotificationContentLocaleI18n`, notification-centre tests
  `createNotificationCenterLocaleI18n`, which also registers the settings catalog the seed copy
  mirrors, bell tests `createBellLocaleI18n`, shell tests `createAppShellLocaleI18n`, which also
  registers the user-menu catalog, coming-soon tests `createComingSoonLocaleI18n`, two-factor
  challenge tests `createTwoFactorLocaleI18n`, which also registers the recovery catalogs its card
  back control reads, and low-codes notice tests `createCodesNoticeLocaleI18n`), so a lazy key
  leaking into an eager page renders raw in that page's tests too. Storybook's preview and the e2e
  `initialize-localization.js` (which reads the policy and registers every lazy catalog from its
  JSON files) keep the copy available for every story and spec.
- **Regenerate**: `make i18n-generate` after adding, renaming, or removing any key.
- **Verify**: `make lint-i18n`, part of `make lint` (which the `static testing` workflow runs on
  every pull request) and of the CI lint phase, so locale drift never lands.
- **Runtime**: `src/i18n.js` feeds the merged catalog to react-i18next as `resources`, with
  `REACT_APP_MAIN_LANGUAGE` (`uk`) as `lng` and `REACT_APP_FALLBACK_LANGUAGE` (`en`) as
  `fallbackLng`. A key missing from `uk` silently renders the `en` string, which is exactly the
  drift the gate catches.

See "Localization Parity (issue #151)" under Code Quality for what the gate checks and how to
fix each failure.

Dates, numbers, currency, percentages, and relative time are rendered through the
locale-aware formatting layer (issue #155): `src/i18n.js` registers the `date`, `datetime`, `number`,
`currency`, `percent`, and `relativetime` i18next formatters, so translation strings use
`{{value, datetime}}` / `{{value, currency}}`, and non-translation code uses the
`LocaleFormatter` service. See "Important Patterns" item 10 for the full convention and
its ESLint gate.

## Storybook

```bash
make storybook-start          # Start on port 6006
make storybook-build          # Build static files into storybook-static/
make check-storybook-static   # Fail if the build would 404 under a sub-path
```

Stories location: `src/**/*.stories.@(js|jsx|ts|tsx)`

**Published catalogue (issue #310):** every push to `main` publishes Storybook to GitHub Pages
at <https://vilnacrm-org.github.io/crm/> through
[`storybook-deploy.yml`](.github/workflows/storybook-deploy.yml), modelled on the UI kit's
(<https://vilnacrm-org.github.io/ui-toolkit/>). The `build` job (`contents: read`) runs
`make start-dev`, `make storybook-build` and `make check-storybook-static`, then uploads
`storybook-static/` — the dev service bind-mounts the checkout, so the build is already on the
runner and needs no copy out of the container. The `deploy` job (`pages: write`,
`id-token: write`, `environment: github-pages`) runs only for `refs/heads/main` and reports the
page URL. Nothing deploys from a pull request or a fork: the workflow has no `pull_request`
trigger, and `workflow_dispatch` needs write access. The concurrency group is
`github-pages-<ref>`, so a manual run from another branch cannot evict a pending `main` deploy.

Pages serves the catalogue under the `/crm/` sub-path, so a root-absolute asset reference 404s
there while it works on `localhost:6006`.
[`scripts/ci/check-storybook-static.mjs`](scripts/ci/check-storybook-static.mjs), given the base
path `/crm/` (`STORYBOOK_PAGES_BASE`), fails the build on an empty `index.json`, a missing
`index.html` / `iframe.html`, an HTML `src`/`href`, inline module `import`, CSS `url()`,
JavaScript dynamic `import()` of a `.js` / `.mjs` chunk, `<base href>` or webpack runtime
public path that is root-absolute outside `/crm/`, and a reference to a file the build does not
contain.
`storybook testing` runs the same gate on pull requests whose diff reaches the Storybook build
inputs in its path filter — all of `src/` (stories import the auth feature, hooks, `lib/` and
assets, not just `src/components/`), `.storybook/`, the gate script, the image and the
lockfile. The preview
imports `src/styles/fonts.css`, so stories render in Golos and Inter as the app does; the
builder emits the fonts under `static/media/` with an empty `publicPath`, which resolves them
relative to `iframe.html`.

**Every rendered component ships a story.** Stories are colocated with the component
(`<folder>/<name>.stories.tsx`), and
[`tests/unit/tooling/storybook-story-coverage.test.ts`](tests/unit/tooling/storybook-story-coverage.test.ts)
fails when a `.tsx` file under `src/` (excluding `*.stories.tsx`, `*.test.tsx` and files under
`/types/`) is neither imported by a story nor listed in its `EXEMPT`
map with a reason — which today holds only wiring that renders nothing of its own (the entry,
the app root, providers, the router builders, `ProtectedRoute`, `FormProviderBridge`,
`renderWithTheme` and the auth `AuthSkeleton` re-export). The map is checked both ways: an
entry for a missing file or for a component that has a story fails too, and story titles must
be unique. Shared router decorators live in `.storybook/router-decorators.tsx`.
`.storybook/main.ts` mirrors the RSBuild resolution the stories need — the `@auth` alias, the
mixed SVG import (default URL plus `ReactComponent`, via `.storybook/svg-url-loader.cjs` chained
into `@svgr/webpack`) and legacy decorators with metadata, because the auth forms reach the DI
graph through a lazy `import()` that webpack still compiles. Stories render against no backend,
so a valid login or registration submit cannot succeed there; the registration result views
have their own stories. Story callbacks use the shared `noop` from
`.storybook/story-callbacks.ts` rather than `storybook/test`'s `fn()`, because
dependency-cruiser's `not-to-dev-dep` forbids `src/` value-importing a devDependency. Stories
import the `.storybook/` helpers through the `@stories/*` alias.

**Admin step:** Settings → Pages → Source must be **GitHub Actions**, which creates the
`github-pages` environment; restrict its deployment branches to `main` (see
[`docs/governance/branch-protection.md`](docs/governance/branch-protection.md), "GitHub Pages").

## Docker Commands

```bash
make ps         # Show running containers
make logs       # Follow dev logs
make new-logs   # Stream new dev logs
make logs-prod  # Follow prod logs
make down       # Stop containers
make stop       # Stop dev container
make clean      # Remove containers, images, volumes
```

## Running Single Tests

For unit tests (client):

```bash
docker compose exec -T dev bun x jest tests/unit/path/to/test.test.tsx
```

For unit tests (server):

```bash
docker compose exec -T dev TEST_ENV=server bun x jest tests/apollo-server/server.test.ts
```

For specific E2E test:

```bash
make start-prod
# In another terminal:
docker compose -f docker-compose.test.yml exec playwright bunx playwright test tests/e2e/path/to/test.spec.ts
```

For a fast single-test inner loop from the `dev` container (no production stack):

```bash
make test-e2e ENV=dev FILE=tests/e2e/modules/back-to-main.spec.ts
make test-visual ENV=dev FILE=tests/visual/visual-comparison.spec.ts
make test-e2e ENV=dev DEBUG=1 FILE=tests/e2e/modules/back-to-main.spec.ts
```

## Environment Variables

`.env` is **untracked** (issue #142). The tracked file is the template `.env.example`; any `make`
invocation copies it to `.env` when the file is missing (`make env-bootstrap` does only that) and
never overwrites an existing one. Keys and reproducible build inputs — the `REACT_APP_*` URLs
`serve.json` is generated from, the user-service contract pins — are edited in `.env.example`;
local values and credentials live in `.env`. `make check-env-sync` (in `make lint`) fails when the
local file stops declaring the template's keys or carries a different contract pin. Scripts that
need a deterministic, versioned value (`generate-serve-config.js`, `codegen.sh`,
`check-contract-versions.sh`, `contract-diff.sh`, `check-contract-drift.sh`) read
`.env.example`; Make, docker compose (`env_file`) and RSBuild (`loadEnv`) read `.env`. The
Docker image never sees the local file: `.dockerignore` excludes `.env` and the `build` stages
copy `.env.example` to `.env`, so a deployable bundle always inlines the template's values (the
ones the committed `serve.json` CSP was generated from) and a deployment repoints the API
through `APP_CONFIG_*` at container start.

Key variables in `.env.example`:

- `DEV_PORT=3000` - Development server port
- `PROD_PORT=3001` - Production server port
- `GRAPHQL_PORT=4000` - Apollo Server port
- `REACT_APP_MAIN_LANGUAGE=uk` - Primary language
- `REACT_APP_FALLBACK_LANGUAGE=en` - Fallback language
- `GRAPHQL_SCHEMA_VERSION` - Version of GraphQL schema from user-service
- `REACT_APP_SENTRY_DSN` - Sentry DSN. **Empty by default**; when empty, observability
  init is a no-op and the `@sentry/react` SDK is never loaded (local dev, tests, and
  Lighthouse CI stay silent and paint-path-light). Populate only in real deployments.
- `REACT_APP_SENTRY_ENVIRONMENT` - Sentry environment tag (falls back to `NODE_ENV`)
- `REACT_APP_RELEASE` - Release version tag for Sentry release health and source-map
  symbolication (set per deploy, e.g. the commit SHA)
- `REACT_APP_LHCI_PRELOADED_AUTH_TOKEN` - Test-only auth seed for the Lighthouse/Playwright
  runs. **Inert on its own**: only a build that also set `ENABLE_PRELOADED_AUTH_TOKEN_SEED` reads
  it, which is exclusively the ephemeral `test-harness` image. See "Preloaded-auth-token seed
  gate" below.
- `REACT_APP_AUTH_FAILURE_ALERT_THRESHOLD` - Auth failures inside the rolling window that
  escalate a client security event to `auth_failure_burst` / `critical`. Default 5.
- `REACT_APP_AUTH_FAILURE_ALERT_WINDOW_MS` - Length of that rolling window in milliseconds.
  Default 60000.
- `REACT_APP_REQUEST_TIMEOUT_MS` - Deadline for every REST request and GraphQL operation, and
  the total budget a retried request may spend across all attempts (issue #147). Default 10000.

`ENABLE_PRELOADED_AUTH_TOKEN_SEED` is deliberately **not** in the list above: it is a build-
environment flag set only by the Dockerfile's `test-harness` stage, and it must never appear in
`.env`, `.env.local`, or any other dotenv file. RSBuild's `loadEnv` merges every key it finds in
those files into `process.env` — including non-`REACT_APP_` ones — so a dotenv entry really would
turn the seed back on.

### Preloaded-auth-token seed gate (issue #158)

A non-null session token is a signed-in session, so anything that presets the token presets an
authenticated session. The only reader of the seam is `src/config/env/session-seed-source.ts`,
whose `read()` `src/index.tsx` hands to the platform `sessionStore.seed` before the first render
(Story 2.14 of #419). The Playwright, visual, and Lighthouse suites need exactly that — they
run against a production build and must reach the protected `/` route without a real login —
so the seed seam cannot simply be deleted. It is instead **compiled out of every build that
did not explicitly opt in**.

The whole seam is one method in
[`src/config/env/preloaded-auth-token.ts`](src/config/env/preloaded-auth-token.ts) that returns
`null` up front unless
`NODE_ENV !== 'production' || ENABLE_PRELOADED_AUTH_TOKEN_SEED === 'true'`.
Rspack folds that to `if (true) return null` and drops the rest, so a deployable bundle
contains neither `__PRELOADED_AUTH_TOKEN__` nor the token literal: a stray
`REACT_APP_LHCI_PRELOADED_AUTH_TOKEN` cannot seed a session, and an XSS-set `window` global has
nothing left to read. `rsbuild.config.ts` reads the opt-in flag **before** calling `loadEnv`, and
`.dockerignore` excludes `.env` and `.env*.local`, so an untracked local dotenv cannot supply it
either.

Three invariants keep the guard real — breaking any of them is a security regression:

1. **The guard and both reads stay in that one method.** Constant folding is scope-local; a
   private helper or a cross-module call survives minification and ships the identifiers.
   `rsbuild.config.ts` must keep the `process.env.ENABLE_PRELOADED_AUTH_TOKEN_SEED` define, or
   the expression is left as a runtime `process` read that throws in the browser.
2. **No other `src/` file names either identifier.** `raw-env.ts` is reachable from every
   chunk, so exposing the token there inlined it into all production bundles regardless of the
   guard. It no longer does, and neither `EnvSchema` nor `Env` carries the field.
3. **Only the ephemeral image opts in.** The Dockerfile's `test-harness` target — what
   `docker-compose.test.yml` builds — sets the flag; the deployable `production` target is
   assembled from a `build` stage that takes no seed ARG.

Two checks enforce this:

- [`tests/unit/tooling/preloaded-auth-seed-gate.test.ts`](tests/unit/tooling/preloaded-auth-seed-gate.test.ts)
  pins invariants 1-3 as source contracts.
- `make check-auth-seed-gate` (the `preloaded-auth seed gate` job of the `security testing`
  workflow) proves them against the **emitted bundle**, not config source text. It scans the
  `--target production` image itself, then a deliberately opted-in build that must still contain
  the seam, so the scan cannot pass vacuously against the wrong artifact. It is also the only
  unconditional CI job that builds the deployable image: every prod-side suite builds
  `test-harness`, and `dockerfile performance` only builds `production` when the `Dockerfile`
  itself changes.

Add `security testing / preloaded-auth seed gate` to the branch-protection required checks; until
then the gate is advisory and a PR that trips it stays mergeable.

**Honest scope:** this stops the seam from reaching a deployable artifact; it is not a server-side
authorization boundary. `ProtectedRoute` is a client-only UI guard, so route protection still rests
on the API rejecting an unauthenticated token. And an author who edits the guard, the manifest of
identifiers, and the workflow in one PR defeats the gate — CODEOWNERS path rules are the complement,
as they are for the issue-#188 ratchet.

**No suppression:** satisfy the gate by keeping the seam gated, never by relaxing the scan,
narrowing its file set, or moving a read out of the guarded method.

### Sandbox demo login and deep-link fallback (issue #309)

**Retired.** The AWS infrastructure behind the pull-request sandboxes was deleted in the move to
Kubernetes, so no workflow creates or deletes one any more. The runtime pieces below are still in
the code, and the demo login still works in development; issue #432 tracks removing the sandbox-host
branch and the `404.html` copy.

A sandbox was the `production` build synced to an S3 static website with no backend, whose error
document was `404.html`. Without help every deep link returned S3's own error page and no login
could succeed, so no protected page could be reviewed there. Two runtime pieces fixed that without
a separate build:

- **A deep-link fallback.** `scripts/spa-fallback-document-plugin.ts` is registered for every
  build and copies the built `index.html` byte for byte to `404.html`, so S3 answers a deep link
  with the SPA shell and the router renders the route.
- **A host-gated demo login**, in two halves since Story 2.15 of #419. The restore half,
  [`src/platform/features/session/utils/sandbox-demo-restore-source.ts`](src/platform/features/session/utils/sandbox-demo-restore-source.ts)
  (`SandboxDemoRestoreSource`), is active only when `NODE_ENV !== 'production'` or the hostname
  is a sandbox S3 website: it starts with `sandbox-crm-`, ends with `.amazonaws.com`, and has an
  `s3-website` / `s3-website-<region>` label (plain `startsWith` / `endsWith` / `split`, no
  regex). While active, `restore` returns the demo token for the remembered demo email and
  `forget` drops the marker; inactive, `restore` returns `null`. The credential half,
  [`src/modules/user/lib/sandbox/sandbox-demo-session-provider.ts`](src/modules/user/lib/sandbox/sandbox-demo-session-provider.ts)
  (`SandboxDemoSessionProvider`), accepts exactly `demo@vilnacrm.com` / `Demo1234` while the
  restore half is active, and `signIn` remembers the demo email through it.

Wiring: the sign-in submit (`SignInSubmitProcessor.signInDemo`) asks the credential half before the
sign-in provider — unless the sign-in's `AbortSignal` is already aborted — and a match establishes
the demo session in the platform `sessionStore` with no network call. On a match the provider writes
the demo **email** (never the password or a token) to `localStorage` under
`vilnacrm.sandbox-demo-session`; `SessionSeedSource` calls `restore()` before the first render, so a
reload or a deep link stays signed in; `sessionStore.end` calls `forget()`, so every sign-out drops
it. Every storage call is wrapped, so unavailable storage just means no persistence. Neither half
takes a DI dependency, so neither tsyringe nor zod reaches the auth paint path.

**Proof for production.** The demo code now ships, so the guard is behavioural, not
dead-code elimination:
`tests/unit/platform/features/session/utils/sandbox-demo-restore-source.test.ts` and
`tests/unit/modules/user/lib/sandbox/sandbox-demo-session-provider.test.ts` pin that a
production `NODE_ENV` on the production domain, `localhost`, a host with no location, and
look-alikes (`sandbox-crm-x.evil.com`, an `amazonaws.com` host without an `s3-website` label, a
`.amazonaws.com.evil.com` suffix, another bucket's S3 website) signs nobody in and restores
nothing, and that the real sandbox endpoint does both.
`tests/unit/scripts/spa-fallback-document-plugin.test.ts` pins that the fallback plugin is
registered unconditionally. `make check-auth-seed-gate` closes the bundling half: its
`--expect absent` scan of the shipped `production` image (and of the token-set, unflagged source
build) keeps every #158 assertion and additionally fails unless the emitted bundle still contains
the provider's storage key `vilnacrm.sandbox-demo-session` and the demo email — both survive
minification — and a `404.html` byte-identical to `index.html`.

**Honest scope:** the demo login ships in every production bundle and is inert only because of
the hostname check. On a sandbox anyone who reads the published credentials signs in; that is
acceptable only because a sandbox has no backend and no data, and the demo token is a non-secret
placeholder the API would reject. The demo session is persisted in `localStorage` — only on
sandbox hosts and in development — while real tokens stay memory-only. S3 serves `404.html` with
HTTP status **404**, so a deep link renders in a browser while a crawler or a status probe sees
a 404 status. Production's CDN rewrites extension-less paths to `index.html`, so it normally
never serves `404.html`. A development build (`NODE_ENV=development`) accepts the demo
credentials on any host.

**No suppression:** keep the hostname check anchored and regex-free, keep the marker free of
secrets, and never widen the active hosts beyond the sandbox S3 website pattern.

### Browser security-header baseline (issue #113)

The production server emitted only `Cache-Control`; nothing asserted a single response header. Now
[`config/security-headers.json`](config/security-headers.json) is the single source of truth
(schema: `config/security-headers.schema.json`), and three consumers read it through
[`scripts/security-headers.js`](scripts/security-headers.js), a dependency-free CommonJS module
the runtime image ships beside the entrypoint:

- **`serve.json` is generated.** `make security-headers-generate` renders its `headers` block —
  the every-response rule on `**` (HSTS, `nosniff`, CORP), the document rule on `/index.html`
  (the CSP, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`; every SPA route resolves
  to the shell, and a document policy on a hashed asset only adds bytes to the mobile critical
  path) plus the unchanged `Cache-Control` rules — and
  `make lint-security-headers` (in `make lint`, so in `static testing`) fails when the committed
  file differs. The build-time `connect-src` origins come from the tracked `.env.example` only
  (never the untracked local `.env`, issue #142), so the output is identical on every machine.
- **The container entrypoint extends `connect-src` and `img-src`.** `scripts/docker-entrypoint.sh`
  runs `scripts/render-security-headers.js` after `render-app-config.js`, rendering the served
  `/app/serve.json` from the immutable baseline the image ships at `/app/config/serve.json`
  plus the origins of `APP_CONFIG_API_BASE_URL` / `APP_CONFIG_GRAPHQL_URL` /
  `APP_CONFIG_NOTIFICATION_EVENTS_URL` in `connect-src`, and of `APP_CONFIG_API_BASE_URL` /
  `APP_CONFIG_AVATAR_ORIGIN` in `img-src`, so a repointed API, a configured notification event
  stream or a CDN serving profile photos is reachable under the enforced policy without a rebuild,
  and an override that is changed or cleared between restarts leaves no stale origin behind.
  `APP_CONFIG_AVATAR_ORIGIN` is not an `app-config` key: nothing in the browser reads it. Invalid
  values abort the start.
- **The RSBuild dev server** sets `server.headers` from the same policy, so a CSP break surfaces
  on `make start`. HMR is a same-origin WebSocket, which `'self'` admits.

The baseline: `default-src 'self'`; `script-src 'self'` (no `'unsafe-inline'`, no
`'unsafe-eval'`); `style-src 'self' 'unsafe-inline'`; `img-src 'self' data:` + photo origins (the
build-time `REACT_APP_MOCKOON_URL` origin, where user-service answers `avatarUrl`, story S8);
`font-src 'self'`; `connect-src 'self'` + API origins; `manifest-src 'self'`;
`frame-ancestors 'none'`; `form-action 'self'`; `base-uri 'self'`; `object-src 'none'`; plus
HSTS (`max-age=31536000; includeSubDomains`), `X-Frame-Options: DENY`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin` (never the full URL, which
would carry a password-reset token into an access log),
`Permissions-Policy` (camera, microphone, geolocation, payment, usb disabled),
`Cross-Origin-Resource-Policy: same-origin`. `Cross-Origin-Opener-Policy` is deliberately absent:
browsers ignore it on a plain-http, non-localhost origin and log a console error per document,
which the e2e console gate rejects at `http://prod:3001`, and the one popup the app opens (account
linking) drops its opener itself and needs its handle, which COOP would sever.

**`style-src` is the one deliberate relaxation.** Emotion/MUI inject `<style>` elements and
inline `style` attributes at runtime, and `output.inlineStyles` inlines the global stylesheet
into the HTML shell; `serve` is a static file server with no per-response rendering, so a nonce
would be a constant and protect nothing. `script-src` stays strict — the runtime-config block is
`type="application/json"`, data rather than code — which is the property the CSP exists for.
Verified in headless Chromium against the production image: fully styled, fonts loaded, zero
console violations; `serve`'s clean URLs redirect `/index.html` to `/`, so the shell is probed
at `/`.

**Enforcement.** `make check-security-headers` (the `security headers` job of the `security testing`
workflow, pull requests only) builds `--target production`, boots it, and asserts the response
headers on `/`, `/sign-in`, `/site.webmanifest` and a hashed `/static/**` asset and the document
headers plus the CSP on the two documents; then boots it again with the `APP_CONFIG_API_BASE_URL`,
`APP_CONFIG_GRAPHQL_URL`, `APP_CONFIG_NOTIFICATION_EVENTS_URL` and `APP_CONFIG_AVATAR_ORIGIN`
overrides and asserts the API and the notification events origins reached `connect-src` and the API
and avatar origins reached `img-src` (`scripts/ci/check-security-headers.sh`), so the entrypoint
step cannot go dead unnoticed. `connect-src` and `img-src` are compared as exact sets — the
committed `serve.json` sources plus the expected overrides, nothing more — every other directive
must equal the policy, a directive the policy does not declare is a finding
(`script-src-elem 'unsafe-inline'` would otherwise slip past a strict `script-src`), and a repeated
directive is rejected outright, because browsers enforce the first occurrence and a checker that
kept the last one could be talked past. `loadPolicy()` refuses a
weakened policy — no `nosniff`, HSTS under 180 days or without `includeSubDomains`,
`X-Frame-Options` outside `DENY`/`SAMEORIGIN`, a widened
`default-src`/`frame-ancestors`/`base-uri`/`object-src`, `'unsafe-inline'` / `'unsafe-eval'` / a
wildcard on `script-src`, `*` anywhere — so a weakened baseline cannot be generated, shipped, or
pass the gate.
[`tests/unit/scripts/security-headers.test.ts`](tests/unit/scripts/security-headers.test.ts) pins
those floors with must-fail cases,
[`tests/unit/scripts/check-security-headers.test.ts`](tests/unit/scripts/check-security-headers.test.ts)
drives the gate against fixture servers that drop or weaken a header, and
[`tests/unit/tooling/security-headers-contract.test.ts`](tests/unit/tooling/security-headers-contract.test.ts)
pins the schema, the generated `serve.json`, the Dockerfile and entrypoint wiring, the dev-server
hook, the Makefile aggregate, the workflow job, and the `SECURITY.md` documentation.
`tests/bats/security_headers.bats` covers the runner script and the make targets.

Add `security testing / security headers` to the branch-protection required checks; until then
the gate is advisory and a PR that trips it stays mergeable.

**Honest scope:** the CSP is enforced by the browser on responses `serve` emits; a reverse proxy
or CDN in front of the container must forward, not strip, these headers, and HSTS only takes
effect once the app is served over TLS. Runtime overrides _extend_ `connect-src` and `img-src` —
the build-time origins stay allowed — because the entrypoint cannot know which inlined fallback the
override replaces.

**No suppression:** change a header by editing the policy and regenerating, never by editing
`serve.json` by hand, narrowing the probed paths, or relaxing a floor to make a run pass.

## Important Patterns

1. **API Error Handling**: Typed API error **classes** live in the platform
   staging package, `src/platform/lib/api-errors/` (`ApiError`, `ValidationError`,
   `AuthenticationError`, `ConflictError`, `ApiErrorCodes`),
   imported as `@vilnacrm/platform-module/api-errors` (issue #419); their **option
   types** (`ApiErrorOptions`, `ValidationErrorOptions`) stay in
   `src/platform/types/api-errors/` (type-only — see pattern 6).
   - Narrow with `instanceof`; the `apiErrorGuard` singleton
     (`src/platform/lib/api-errors/is-api-error.ts`) is internal to the platform package

2. **Form Validation**: Centralized in the user module (`src/modules/user/lib/validations/`),
   shared by every feature

3. **Routing**: Module-owned route contracts collected by a registry and assembled by a composer
   into `createBrowserRouter` (see "Route Registry" above). Add a page in the owning module's
   `routes/` folder — never in the app shell. `ProtectedRoute` preserves the intended destination in
   its redirect state (`state.from`), and the sign-in page redirects back to it after a successful
   login (issue #150). The redirect fires only on a null→token transition — never on mount — so the
   Lighthouse seeded-token audit of `/sign-in` is unaffected; the target must be an internal path
   and `AppLayout` moves focus to `<main>` when it lands. Sign-out lives in the app shell (issue
   #362): `AppLayout` reads `signOut` from the outlet context `ProtectedRoute` provides
   (`ProtectedSessionContext`, `{ signOut, session }`, issues #106 and #362) and passes it to
   `UIAppShell`, which renders it in the sidebar, the mobile navigation drawer and the user menu;
   `AppLayout` still forwards the same context to the page outlet. `session` is the platform
   `sessionStore`: the header chip's current-user read takes the token from it and hands
   it a token the API rejects (`rejected(token)` refreshes the session and ends it only when the
   refresh is refused), so no protected page loads the DI container for the chip. The sign-out
   redirect carries `state.focusMain`, so `AuthPageLayout` focuses `<main>` of `/sign-in` through
   the same `useArrivalFocus` hook, which then clears the marker from the history entry so Back
   never moves focus again. The hook clears the marker only while the router is settled on that
   entry: still on it and, under a data router, with no navigation pending. A replace fired after
   Back or a newer navigation has left the entry would overwrite the entry that took its place, and
   one fired while a loader-backed navigation is still loading would cancel that navigation. A Back
   or Forward arrival never takes focus, so an entry left uncleared is only cleared on its next
   visit.

4. **Testing Philosophy**:
   - Unit tests for components and utilities
   - E2E tests for user flows
   - Visual tests for UI regression
   - Mutation tests for code quality
   - **Selectors**: source ships **no `data-testid`** — locate elements by
     user-facing semantics (`getByRole`, `getByLabelText`, `getByText`), falling
     back to a stable `id` only when no semantic query fits. Enforced in
     `eslint.config.mjs` via `no-restricted-syntax`: `error` on `data-testid` in
     `src/**`, `warn` on `*ByTestId` in tests (mock-stub queries stay valid).
     Satisfy the gate by refactoring, never with `eslint-disable`.
   - **Liveness**: no skipped, focused, or assertion-free tests, and no `expect`
     nested in a conditional — see "Test liveness (issue #167)" above.

5. **Submit-button loader**: The auth submit button (shared `UIForm` →
   `SubmitControls`) shows its busy state with MUI v9's native `Button`
   `loading` + `loadingPosition="center"` + `loadingIndicator={<SubmitSpinner />}`.
   While submitting, the button goes natively `disabled` into the grey `#E1E7EA`
   disabled state (matching the Figma design), its text label is removed
   (`color: transparent`, kept in the DOM so the accessible name stays the localized
   `submit_button` label), and a centered **white** `SubmitSpinner` (`CircularProgress`,
   `thickness 4.5`, `size 28`, `aria-hidden`) renders. The `<form>` carries
   `aria-busy` and one polite `UILiveStatus` (`role="status"`) announces the localized
   `submitting` string. There is no detached spinner, no `role="progressbar"`, and no
   L1-L5 loader family. The disabled-grey theme override uses `&&.Mui-disabled` —
   `StyledEngineProvider injectFirst` requires the class selector, not `:disabled`.
   Out of scope / unchanged: the retry button, the page-load skeleton, and the
   login/register switcher.

6. **Docker Network**: External network `website-network` used for service communication

7. **Type-only files (issue #88)**: All TypeScript types live in dedicated
   type-only files — a `types.ts` or, preferably, the per-feature/area **`types/`
   folder** grouped one level by source area (e.g.
   `@auth/types/auth-forms/login-form-fields`, `src/modules/user/components/types/ui-form`). Types
   are **not** placed in a sibling `<name>.types.ts` next to the component. Those
   files contain **only** type-level constructs (`interface`, `type`,
   `import type`, type re-exports, `declare`) — never runtime `const` / `function` /
   `class` / expression statements. Conversely, logic files must not declare or
   export `interface` / `type`; a component's prop types move to its feature/area
   `types/` folder and are imported back via `import type`. Enforced by ESLint
   (`no-restricted-syntax` overrides on the type-file globs and on logic files in
   `eslint.config.mjs`) and dependency-cruiser (`type-files-imported-as-type-only`,
   `type-files-no-runtime-imports`): type files may only be imported with
   `import type` and must not depend on runtime modules. Runtime that once
   co-located under `types/` was relocated accordingly — zod schemas + validators
   to `auth/utils/response-schemas.ts`, the `CREATE_USER` gql document to
   `auth/repositories/`, and the API error classes to `src/platform/lib/api-errors/` (pattern 1).
   Satisfy the gate by moving code, never with disable directives.

8. **Test data — Faker builders (issue #101)**: Tests generate arbitrary user/auth domain
   data (emails, names, passwords, ids, tokens) with `@faker-js/faker` via shared builders in
   `tests/builders/` (`buildUser`, `buildCredentials`, `buildEmail`,
   `buildCreateUserInput`, `buildGraphqlUser`, …), imported through the `@tests/*` alias.
   Builders return domain-valid data by construction and take an `overrides` object. Faker is
   seeded deterministically (`seedFaker()` in each runner's setup; default `DEFAULT_FAKER_SEED`,
   override with `FAKER_SEED=<integer>`; the seed is reported once per worker) so the suite is
   reproducible and visual snapshots stay stable. Bind a generated value to a `const` once and
   reuse it across input and assertion. Keep hardcoded literals only when the value IS the test
   case or a fixed contract (invalid/edge-case inputs, golden text, config, URLs, error
   codes/messages, i18n strings, mock sentinels). See the "Test Data — Faker builders" section
   in `AGENTS.md` for the full convention and review guideline.

9. **Observability (issue #115)**: A single DI-managed boundary in
   `src/platform/lib/observability/` (`@vilnacrm/platform-module/observability`, issue #419) is the
   **only** sanctioned path for error capture,
   web-vitals reporting, and identity tagging. It has two layers so the auth paint path stays
   tsyringe- and SDK-free: (a) container-free module singletons (`observabilityCore`,
   `correlationIdProvider`, `sentryClient`, `webVitalsReporter`, `sentryConfig`, `piiScrubber`)
   used by the render path (`index.tsx` `init()`, the `boundaryErrorReporter` that
   `UIErrorBoundary`, `AuthErrorBoundary` and the router `onError` seam report through, the HTTP
   config builder's `X-Request-Id` header, and logout `clearUser`), and (b) an
   `@injectable()` `ObservabilityService` adapter (token `TOKENS.ObservabilityService`) injected
   into `ErrorHandler`, `ApolloLinkFactory`, and `AuthStoreActions`. `@sentry/react` and
   `web-vitals` are loaded only via **dynamic `import()` gated on DSN presence**, so an empty
   `REACT_APP_SENTRY_DSN` is a verified no-op. Every REST request (config builder) and Apollo
   operation (`ApolloLinkFactory`) carries a generated `X-Request-Id` that observability attaches
   to captured errors. `piiScrubber` strips passwords, tokens, cookies, auth headers, and emails
   in Sentry `beforeSend`, plus the text scrubbers a module registers through `piiScrubber.use()`
   at a `before-patterns` or `after-tokens` stage (the user module registers its two-factor and
   social-callback scrubbers when its auth route contract evaluates, and owns the Apollo link
   factory under `AUTH_TOKENS`); identity is a random opaque session id only — no PII. All capture paths
   are wrapped so telemetry failure never breaks a user flow. Do not scatter direct
   `@sentry/react` calls across feature modules; consume telemetry through this boundary.

10. **Locale-aware Intl formatting (issue #155)**: All user-facing dates, numbers,
    currency amounts, percentages, and relative times are formatted through the
    `LocaleFormatter` boundary in `src/platform/lib/locale-formatter/` — never with raw
    `toLocaleString()` variants or ad-hoc `new Intl.*Format(...)` at call sites. Like
    observability (pattern 9), it has two layers: (a) the container-free
    `localeFormatterCore` singleton (cached `Intl.DateTimeFormat`, `Intl.NumberFormat`
    for decimal/currency/percent, and `Intl.RelativeTimeFormat` instances keyed by
    locale + options, resolving the locale from the active i18next language and falling
    back to `rawEnv.mainLanguage()`), consumed on the paint path by `src/i18n.js`, which
    registers the `date`, `datetime`, `number`, `currency`, `percent`, and
    `relativetime` i18next formatters so translation strings can use
    `{{value, datetime}}` / `{{value, currency}}`; and (b) an `@injectable()`
    `LocaleFormatterService` adapter (token
    `LOCALE_FORMATTER_TOKENS.LocaleFormatterService`, registered by its own
    `di.ts` composition root per issue #109). Defaults: medium date style, short time
    style, `UAH` with a narrow symbol, `numeric: 'auto'` relative time. An ESLint
    `no-restricted-syntax` gate in `eslint.config.mjs` (the `noRawIntlSelectors`
    array, scoped to `src/**` and lifted only inside
    `src/platform/lib/locale-formatter/`) fails the build on raw `toLocale*` calls and
    `Intl.*` member access; it runs in `make lint-eslint` and the `static testing`
    workflow. Unit and integration tests pin exact uk/en outputs (e.g. `1234.5` →
    `1 234,50 ₴` vs `₴1,234.50`), so locale regressions fail CI. Satisfy the gate by
    routing through the formatter service — never with `eslint-disable`. See the
    "Locale-aware Intl formatting" section in `AGENTS.md` for the full convention.

11. **Client security events (issue #159)**: `src/platform/lib/security-events/` is the **only**
    sanctioned path for emitting a security signal from the client. It mirrors the two-layer
    observability shape: the container-free `securityEventCore` singleton serves the render
    path, and the `@injectable()` `SecurityEventReporter` adapter
    (token `SECURITY_EVENT_TOKENS.SecurityEventReporter`) serves the DI graph. Every signal
    leaves as a `SecurityEventSignal` error through `observabilityCore.report`, so it inherits
    the correlation IDs and the `piiScrubber` `beforeSend` pass, and is a verified no-op when
    `REACT_APP_SENTRY_DSN` is empty.

    Emitters and their events:

    | Call site                                   | Event                                 |
    | ------------------------------------------- | ------------------------------------- |
    | `AuthSecuritySignals` (login, challenge)    | `auth_failure` / `auth_failure_burst` |
    | `AuthSecuritySignals` (registration)        | `auth_failure` / `auth_failure_burst` |
    | `HttpErrorResponseParser` (401 / 403)       | `unauthorized_response`               |
    | `UIErrorBoundary` (`app` / `auth`)          | `error_boundary_catch`                |
    | `RouteError` (via `RouterProvider onError`) | `error_boundary_catch`                |

    The boundary rows all go through the container-free `boundaryErrorReporter`, which calls
    `securityEventCore.boundaryCatch(surface)` with the boundary surface (`app`, `auth`, or
    `route`) before capturing the error (pattern 14).

    The payload is **credential-free by construction**: a bounded `reason` code derived from the
    `AuthError` kind (or `rate_limited` for HTTP 429), a category, a severity, and the rolling
    failure counters — never a password, token, email, or user id. Aborted attempts emit nothing.
    `AuthStoreActions` never touches the reporter directly; it calls `loginSettled` /
    `registerSettled` / `loginFailed` / `registerFailed` on the injected `AuthSecuritySignals`.

12. **Correlation IDs (issues #115, #159)**: two identifiers travel with every signal. The
    per-request `X-Request-Id` (`correlationIdProvider`) is regenerated per REST request and per
    Apollo operation. The per-session `X-Correlation-Id` (`sessionCorrelation`) is generated once
    at module load and is attached to **every** outbound REST request, every Apollo operation, and
    every captured event, so a client session can be joined to backend log lines during incident
    response. Both are opaque v4 UUIDs carrying no user data.

13. **Auth-failure alert threshold (issue #159)**: `AuthFailureMonitor` keeps a rolling window of
    auth failures. Reaching `REACT_APP_AUTH_FAILURE_ALERT_THRESHOLD` failures inside
    `REACT_APP_AUTH_FAILURE_ALERT_WINDOW_MS` escalates the emitted event from `auth_failure` to
    `auth_failure_burst` with `severity: 'critical'` and stamps `thresholdCrossed: true`.
    Defaults are 5 failures / 60 000 ms; both are optional and validated by `EnvSchema`. Configure
    the matching backend alert rule as described in the "Client security events" section of
    [`SECURITY.md`](SECURITY.md).

14. **Reliability model (issue #116)**: `RecoverableError`
    (`src/platform/types/reliability/recoverable-error.ts`: `recoverable`, `strategy` of `retry` /
    `reset` / `reload` / `navigate-home` / `none`, an i18n `messageKey` — never a raw
    `error.message` — `severity`, optional `cause`) is what a boundary renders from.
    `recoveryStrategyDetector.classify(error)` tries, in order: a value `recoverableErrorGuard`
    accepts → itself; a `{ retryable: boolean }` duck type (`UiError` / `AuthError` — the only
    mapping of those two flags; no third flag) → `retry` or `none`; `chunkLoadErrorDetector` →
    `reload`; a react-router error response (`isRouteErrorResponse`) → `retry` for 5xx,
    `navigate-home` for 4xx; anything else → `reset`. `UIErrorBoundary` is the one class
    boundary: the shell mounts it with `surface="app"`, `AuthErrorBoundary` composes it with
    `surface="auth"`,
    and every route the composer emits carries `errorElement: <RouteError landmark=… />`
    (`"region"` under `AppLayout`, `"main"` elsewhere). `RouteError` dispatches on status before
    this model (issue #309): `errorPageStatusDetector` reads a status from a router
    error response, a render-thrown `Response` or a `data()` value — so a guard may throw
    `data(null, { status: 403 })` or navigate to `/forbidden` — and renders the lazy designed
    `ErrorPage` for 403, 404 and 500 to 599, so a 5xx route response shows the 5xx page with
    only a homepage link and no in-place Try again; every other error, and every status error
    once the error-page chunk has failed twice, renders `RouteErrorFallback` → `ErrorFallback`
    exactly as before. The status page is pre-warmed after load (pattern 15).
    `ErrorFallback` renders a focused `<h1>`,
    a `role="alert"` message, a strategy-gated button (`retry`/`reset` → Try again, `reload` →
    Reload the page, otherwise none) and an **unconditional** homepage anchor; it is keyed by
    `attempt` so a failed retry remounts and re-announces, and focus returns to
    `main[tabindex="-1"]` on recovery. Reporting is the container-free `boundaryErrorReporter`
    (security event + observability capture), passed by **prop** because the paint path cannot
    resolve the container, and also registered by value under
    `ERROR_REPORTING_TOKENS.BoundaryErrorReporter`; the router seam is
    `routeComposer.routeErrorHandler()` → `onRouteError` → `<RouterProvider onError>`. The gate
    is five `no-restricted-syntax` selectors in `eslint.config.mjs` (`make lint-eslint`): no
    `fallback={null|undefined|false|true|""}`, no `<Suspense>` without a `fallback`, no
    `create*Router` / `import * as` from `react-router` outside `src/routes/routes.tsx`
    (re-listed in every `src/` block — flat config replaces the rule per file), and no route
    literal in `src/routes/**` with an `element` and no own `errorElement`. Boundaries never
    write to the console: React 19 logs every caught error through `onCaughtError`, so a test
    that renders a throwing child passes `onCaughtError` to `render` / `renderWithProviders` and
    asserts it — never a file-wide spy. Chunk-load recovery with a reload policy is pattern 15
    (issue #147); never auto-reload a protected route, because the auth token is memory-only.

15. **Runtime resilience (issue #147)**: every request runs under a `RequestDeadline`
    (`src/platform/lib/reliability/request-deadline.ts`; the `*Deadline` suffix is "time-bounded abort
    scope of one request"): one `AbortController`, a timer for `REACT_APP_REQUEST_TIMEOUT_MS`
    (default 10 000 ms, via `RequestDeadlineFactory`, registered by value under
    `HTTP_TOKENS.RequestDeadlineFactory`), and the caller's abort forwarded into the same signal.
    `timedOut` is the deadline's own state — never an exception name — a caller abort stops the
    timer, and `release()` clears only the timer, so a caller abort still cancels a body read.
    `FetchHttpsClient` classifies in a fixed order: an `HttpError` the processor produced wins (a
    4xx whose body read outlived the deadline stays a 4xx), an abort raised by the expired
    deadline becomes `HttpError({ status: 0, message: 'Request timed out' })` — the retryable
    network error — a caller abort passes through, anything else is the network error; the
    processor rethrows an `AbortError` from a body read instead of swallowing it;
    `DeadlineFetchAdapter` (`HTTP_TOKENS.DeadlineFetchAdapter`) is the `fetch` `ApolloLinkFactory`
    hands `HttpLink`, bounding the headers and re-streaming the body through the same deadline
    (released on the last chunk or a consumer cancel; a read the expired deadline cuts short
    becomes the timeout). `AbortSignal.any` / `AbortSignal.timeout` are off the Baseline 2023
    floor and are not used.

    Retry lives in `src/platform/lib/resilience/` (`RESILIENCE_TOKENS`): `TransientErrorDetector`
    (status `0`, `408`, `500`, `502`, `503`, `504`; never an `AbortError`, never `429`),
    `ExponentialBackoffStrategy` (`250 · 2^(n−1)` ms, cap 2 s, equal jitter) and
    `RequestRetryService.execute(op, { budgetMs, signal })` — three attempts, recursive because
    `no-await-in-loop` is an error, each attempt handed the budget that is left, giving up when
    the next wait would leave under 250 ms, and a caller abort mid-wait rejecting at once. The
    client retries `GET`/`PUT`/`DELETE` by default; a `POST`/`PATCH` needs `RequestConfig.retry:
true` (no caller opts in today; a token issue would be the one safe case). **Never opt a create in**:
    `RegistrationAPI` gets the deadline only, because API Platform merely echoes
    `clientMutationId`, and its Retry button stays user-initiated. Retries are not reported to
    telemetry; only the final failure reaches the observability boundary.

    Offline is client state (ADR-002): `useConnectivityStore` in
    `src/platform/features/connectivity/`, seeded and driven by
    `BrowserConnectivityAdapter.attach(window)` in `src/index.tsx`, read through `useConnectivity()`
    (`src/modules/user/hooks/`). `UIForm` disables its submit while offline and mounts
    `UIOfflineNotice` — an **always-mounted** `role="status"` region inside the `<form>`, after the
    heading, whose text toggles (a region created and filled in one commit is dropped by screen
    readers). It shows `offline_notice.offline` while offline, `offline_notice.restored` for five
    seconds after a reconnection, and nothing otherwise, so online rendering and the visual
    baselines are unchanged.
    There is no Figma surface for it; it uses the palette tokens.

    Chunk recovery: `ChunkRetryLoader` (`src/platform/lib/reliability/`) memoizes one dynamic `import()`,
    forgets a failure, and re-imports once when `chunkLoadErrorDetector` recognises it; it wraps
    every page loader in `RouteMapper`, the footer loader, the app-shell loader
    (`app-shell-loader.ts`), the user-menu, notifications and banner shell slots
    (`ShellSlotFactory`), the current-user, notice and history loaders, the `mui-theme` shell
    loader, the registration-notification loader, and `DeferredAuthActions.load()`. A shell chunk
    that still fails is never rethrown to a route `errorElement`: it renders the shell placeholders,
    an empty user-menu slot or the identity-less menu, and is captured through
    `observabilityCore.captureError` with its `ShellChunkSource`
    (`src/platform/types/routing/shell-slot.ts`). `ReloadingChunkLoader` — **public routes only** —
    then asks `ReloadOnceGuard` (a per-key `sessionStorage` flag, refusing when storage throws) and
    calls `pageReloadNavigator.reload()` once, leaving React suspended on the fallback; a second
    miss in the session, and every miss on a protected route, is rethrown to the route
    `errorElement` (strategy `reload`, user-initiated). `tests/unit/routes/route-mapper.test.tsx`
    pins the guard-dependent choice, `tests/unit/tooling/performance-serving.test.ts` pins that the
    mapper still wraps `route.load` through `React.lazy`.

    Post-load warm-up (issue #309): `PostLoadPrefetcher` (`src/platform/lib/reliability/`),
    attached once from `src/index.tsx` after `root.render`, loads `errorPageLoader` and the
    error-page font faces (`FontFaceLoader` over `ERROR_PAGE_FONT_FACES`) 2 s after the first
    `pointerdown` or `keydown` after `load` while online, re-arming on the next `online` event
    otherwise. Never move it back to a timer: a post-load timer makes every page download and
    evaluate the chunk inside its own Lighthouse run. Failures are silent and do not poison
    the `ChunkRetryLoader` memo. The three error routes share the `error-page` chunk name with
    `errorPageLoader`, so one request warms them all and a later 404, 403 or 5xx renders with no
    network; `performance-serving.test.ts` pins the shared name and the entry wiring, and
    `tests/e2e/modules/error-pages-offline.spec.ts` renders all three offline. Never prefetch
    through a `ReloadingChunkLoader`: a warm-up must never be able to reload the page.

## Node Version Management

Check Node version compatibility:

```bash
make check-node-version
```

Uses `.nvmrc` for version pinning (Node 24).

## BMAD-METHOD Integration

Use `/bmalph` to navigate phases. Use `/bmad-help` to discover all commands.
Use `/bmalph-status` for a quick overview. See `_bmad/COMMANDS.md` for a full
command reference. `_bmad/` and `.claude/commands/` are local, gitignored installs written by
`bmalph init` (see "Agent Skill Layout"), so a fresh clone runs `bmalph init` first; the
slash commands below exist only once it has.

### Phases

| Phase             | Focus                   | Key Commands                                    |
| ----------------- | ----------------------- | ----------------------------------------------- |
| 1. Analysis       | Understand the problem  | `/create-brief`, `/brainstorm-project`          |
| 2. Planning       | Define the solution     | `/create-prd`, `/create-ux`                     |
| 3. Solutioning    | Design the architecture | `/create-architecture`, `/create-epics-stories` |
| 4. Implementation | Build it                | `/sprint-planning`, then `/bmalph-implement`    |

### Workflow

1. Work through Phases 1-3 using BMAD agents and workflows (interactive, command-driven)
2. Run `/bmalph-implement` to transition planning artifacts into Ralph format, then start Ralph

### Management Commands

| Command             | Description                                           |
| ------------------- | ----------------------------------------------------- |
| `/bmalph-status`    | Show current phase, Ralph progress, version info      |
| `/bmalph-implement` | Transition planning artifacts → prepare Ralph loop    |
| `/bmalph-upgrade`   | Update bundled assets to match current bmalph version |
| `/bmalph-doctor`    | Check project health and report issues                |

### Available Agents

| Command        | Agent           | Role                                  |
| -------------- | --------------- | ------------------------------------- |
| `/analyst`     | Analyst         | Research, briefs, discovery           |
| `/architect`   | Architect       | Technical design, architecture        |
| `/pm`          | Product Manager | PRDs, epics, stories                  |
| `/sm`          | Scrum Master    | Sprint planning, status, coordination |
| `/dev`         | Developer       | Implementation, coding                |
| `/ux-designer` | UX Designer     | User experience, wireframes           |
| `/qa`          | QA Engineer     | Test automation, quality assurance    |

<!-- react-frontend-sdlc:begin -->

## react-frontend-sdlc governance (managed block — do not edit between markers)

This repository's SDLC is driven by the react-frontend-sdlc plugin through the
`/fe-sdlc` orchestrator and its stage commands (`/fe-sdlc-setup`,
`/fe-sdlc-issue`, `/fe-sdlc-plan`, `/fe-sdlc-implement`, `/fe-sdlc-review`,
`/fe-sdlc-qa`, `/fe-sdlc-finish-pr`). Every command, agent, and skill reads the
project profile at `.claude/react-sdlc.yml` rather than hardcoding repo shape.

### Skill-triage gate

Before review or implementation work, every skill shipped by the
react-frontend-sdlc plugin receives a recorded verdict: EXECUTE (with
evidence) or NOT-APPLICABLE (with a reason). Verdicts are formed from
skill frontmatter and the decision guide only; full skill bodies are
loaded solely on EXECUTE.

### Protected quality thresholds

Quality gates live in `.claude/react-sdlc.yml` under `quality.*` and are
raise-only: score floors (coverage, mutation MSI, Lighthouse desktop/mobile)
may be raised above the shipped defaults, and the eslint, tsc, jscpd,
markdownlint, dependency-cruiser, and visual-diff violation ceilings stay at
zero. Never lower a floor or raise a ceiling. The rule binds on its own: a
diff that weakens a gate is out of policy whether or not any tool catches it,
and a run that cannot meet a gate is fixed at its root cause rather than by
editing the profile.

### Mandatory accessibility gate

Accessibility is non-negotiable. The `/fe-sdlc-review` and `/fe-sdlc-qa`
stages run the accessibility lane — the target mapped by `make.a11y`, or the
plugin's bundled static axe-core / semantic / ARIA checks when that mapping is
`null` — and must report a clean a11y verdict before a change can finish.
Never weaken or skip it.

### Make-map execution

Run all build, test, lint, and quality commands through the logical targets
mapped in `.claude/react-sdlc.yml` (`make.*` — `make.ci`, `make.lint`,
`make.test_unit_client`, and the rest). Never invoke the package manager,
bundler, or test runners directly on the host. A `null` mapping means the
capability is absent: skip or degrade with a note, never improvise a raw
host command.
<!-- react-frontend-sdlc:end -->
