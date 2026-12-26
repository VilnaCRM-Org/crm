---
name: mutation-testing
description: Use when configuring, running, sharding, or setting the threshold for Stryker mutation testing over a logic layer exercised by both the unit and integration Jest suites.
---

# Mutation Testing

Stryker config lives in `stryker.config.mjs` (base), `stryker.shard.config.mjs` (per-shard),
`jest.mutation.config.ts` (the Jest config Stryker runs), and `scripts/ci/mutation-scope.mjs` (the
mutated file list). CI: `.github/workflows/mutation-testing.yml`, called every night by
`nightly-suites.yml` (incremental, and cold on the night to Monday). See CONTRIBUTING.md → "CI speed
and the mutation-testing gate" and CLAUDE.md → "Mutation testing scope and baseline".

## Run it

```bash
make test-mutation  # full local run (heavy — prefer CI)
make test-mutation-shard MUTATION_SHARD_INDEX=0 MUTATION_SHARD_TOTAL=8  # one shard
# add MUTATION_INCREMENTAL=1 for incremental mode
make merge-mutation-reports MUTATION_SHARD_TOTAL=8  # merge shards + enforce gate
```

## Run unit AND integration in one pass

Stryker's `@stryker-mutator/jest-runner` (v9) does **not** support Jest `projects` with
`coverageAnalysis: 'perTest'` — it wraps a single top-level `testEnvironment` and reads a single
top-level `roots` (see the runner's `jest-plugins/with-coverage-analysis.js`). So union the suites
into one flat config (`jest.mutation.config.ts`), do not use `projects`:

- `roots: ['./tests/unit', './tests/integration']`, `testMatch` unioning both patterns, one
  `testEnvironment: 'jsdom'`.
- `collectCoverage: false` and drop `coverageThreshold` — a 100% coverage gate would abort the
  mutation dry run.

When the two suites have conflicting global setup (e.g. a unit `fetch` stub vs. integration MSW
`server.listen({ onUnhandledRequest: 'error' })`), keep them in one flat config and branch **per
file** on the test path — `expect.getState().testPath` is populated at `setupFilesAfterEnv`
module-eval time in jest-circus. The integration branch just `require()`s the existing integration
setup so nothing is duplicated (`tests/mutation/setup.ts`).

## Classification must be earned, not accidental

Three settings in `stryker.config.mjs` decide whether a status means what it says. Never relax them
to buy wall-clock — that trades the gate's honesty for speed:

- `checkers: ['typescript']` + `plugins: [... '@stryker-mutator/typescript-checker']` (pinned to the
  same major as `@stryker-mutator/core`). Type-invalid mutants become `CompileError` and leave the
  denominator instead of executing and being miscounted.
- `disableTypeChecks: false`. Stryker's default injects `// @ts-nocheck` into every sandbox file,
  which makes the checker a silent no-op. The test runner is unaffected — `jest.mutation.config.ts`
  uses ts-jest `isolatedModules` and never type-checks.
- `jest.enableFindRelatedTests: true`. With it off, every mutant run reloads the entire test suite
  and only then filters by `testNamePattern`; runs blow past the timeout window and land as
  `Timeout` — counted as detected, but earned by hanging. Turning it on is also the single biggest
  runtime lever (the full sharded run went from ~110 min to a few minutes per shard). Selection is
  not transitive: the config roots only `tests/unit` and `tests/integration`, and the runner adds
  the mutated file's own folder, so a test is selected only when it imports the file directly,
  through a module in that folder, or through a helper under those test trees. A test that reaches
  it through a parent component is covered by the dry run but never runs against the mutant, which
  then survives with `testsCompleted` below `coveredBy`. Keep a unit's behavioural assertions in
  its own direct test file. Adding `./src` to `roots` makes selection transitive but was measured
  at 7.6× more test-file loads per mutant (9× for the median file); re-measure shard wall-clock
  and raise the shard count before taking it.

Two more settings keep the checker affordable, and they must be measured together rather than
credited individually: `typescriptChecker.prioritizePerformanceOverAccuracy: true` batches
independent mutants into one type-check pass — a deliberate accuracy-for-speed trade, since it
groups only mutants whose files do not reference one another and re-checks individually any mutant
whose error cannot be tied to it, but a grouped mutant can still be credited with a neighbour's
error; turn it off when a baseline has to be exact per mutant — and
`tsconfigFile: 'tsconfig.stryker.json'` narrows
the checker's program to the mutated `src/**/*` tree instead of also compiling `scripts/`,
`docker/`, `lighthouse/`, `tests/`, and `.storybook/` in every checker worker. Adding the checker
with neither took 12m54s on a two-file probe; with both it took 1m03s. The narrower tsconfig on its
own is the smaller half of that (~1.7x) — the per-mutant recompile is what dominates.

A wall of `Timeout` with empty `killedBy` and no `statusReason` is the signature of this bug, not of
async logic being detected. Check a shard report before trusting a score.

The mirror failure is `Survived` with `testsCompleted: 0`. A mutant in a top-level object literal,
const map or `styled()` call is evaluated at import. `ignoreStatic: true` handles the clean case:
a mutant covered _only_ statically is reported `Ignored` and leaves the denominator entirely. The
trap is the one that also picked up per-test coverage — credited to whichever unrelated test
happened to load the module first. It is not static any more, so it counts, but the run that
should kill it never happens: `findRelatedTests` narrows the run to files importing the mutated
module, and the coverage-derived test filter narrows it again to that mis-credited test name,
which those files do not contain. Nothing executes and no assertion can reach it. Load such
modules inside the test (`jest.resetModules()` plus `import()` in the body, or
`jest.isolateModulesAsync`) so the literal is evaluated during a test that asserts on it; see
`tests/unit/utils/isolated-module.ts`. Grep a shard report for `testsCompleted: 0` before
concluding a survivor is a test-strength gap.

`tests/unit/tooling/mutation-checker-config.test.ts` pins all of the above.

## Never measure the baseline locally

A widened mutation run over ts-jest is far too heavy for a dev machine: Stryker's default concurrency
is `cores - 1` and will overload/lock up the laptop; even `--concurrency 4` in the background does.
Per-mutant cost is dominated by ts-jest (sandbox copy + transform), so a single file can exceed nine
minutes. **Measure the baseline in CI (sharded runners), never locally.**

Set the enforced `break` from that CI measurement with a two-push flow:

1. Push with a bootstrap `break` low enough to pass (clearly above any old no-op value).
2. Read the real score from the merge gate — `make merge-mutation-reports` prints `mutationScore`
   even when it fails the gate.
3. Ratchet `break` to just below the measured score; fill the per-area table in CLAUDE.md.

Ratchet policy: raise `break` over time, never lower it to make CI pass, never narrow the mutated
scope to dodge a survived mutant, and never add an `istanbul ignore` — fix survived mutants with
real assertions.

The single exception is a **provably equivalent** mutant, one no test can kill because the mutated
program behaves identically. Leaving it `Survived` misreports the suite. Prefer deleting the source
the mutant proved irrelevant (`?? ''` after a guard that already narrows to a string, a `.catch`
fallback only read for falsiness, a duplicated `typeof` check). Only when no such refactor exists,
annotate the line with `// Stryker disable next-line <Mutator>: <reason>`, where the reason states
why the two programs cannot be told apart — never that the test was hard to write. The directive is
read from a node's `leadingComments` and `next-line` keys off that node's line, so it must lead a
node starting on the mutant's line; a comment dangling at the end of a block (above `}, []);`)
attaches to nothing and is silently ignored.

## Keep scope and shards in lockstep

`scripts/ci/mutation-scope.mjs` is the single source of truth for the mutated file list (its
exclusions mirror `jest.config.ts` `collectCoverageFrom`). The base config sets `mutate` to that
list; the shard config takes its slice from `shardMutateFiles(total, index)` in the same module, so
the scope equals the shards plus the `unsharded` files (those with no runnable mutant), never the
shards alone. Never hand-maintain a second file list. The rule itself lives in
[`CLAUDE.md`](../../../CLAUDE.md#mutation-testing-scope-and-baseline); this skill does not copy it.

`shardMutateFiles` bin-packs by scored-mutant count (longest-processing-time: heaviest file to the
lightest shard) rather than slicing round-robin, because a sharded run costs whatever its
**slowest** shard costs. Round-robin left the worst shard carrying 1.54x the mean mutant load —
measured 7m47s against a 3m14s best — while mutant-count packing brings the spread to about
1.15x. It stays deterministic (weight desc, path as tiebreak), so re-running one shard mutates
exactly the same files.

## Sharded incremental CI

Reconcile sharding (feasible cold runs) with Stryker `--incremental` (fast warm PRs): keep **one**
shared incremental baseline, not one cache per matrix index. The merge job unions the shard reports
into it (`make merge-mutation-baseline`, renumbering test ids that every shard starts from zero) and
saves it under a rolling `actions/cache` key (unique run-id key + prefix `restore-keys`); each shard
restores it and writes its own `incrementalFile` (`reports/stryker-incremental-<index>.json`) with
`make slice-mutation-baseline`. Per-index caches sent every file a repack moved cold (issue #409),
and an unsliced baseline makes Stryker carry the whole scope into each shard report. Hash only what
classifies a mutant into the key, never the shard count or packing. The nightly
run restores the base and saves it; it runs cold on the night to Monday, after every run that was
not green, and by default when it is started by hand. The merge gate always scores the full set, so
incremental never weakens it.

## Accessibility scope

Mutation-testing config/CI work touches no UI/HTML/JSX/CSS, so the accessibility-lead review is Not
Applicable — record the skip reason rather than running it.
