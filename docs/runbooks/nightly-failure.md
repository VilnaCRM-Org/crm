# Runbook: `nightly-failure`

## Signal

`nightly suites` ran mutation testing, bats, the memory-leak scenarios or the full load tests on
`main` and one of them was not green. These suites do not run on a pull request, so the cause is
usually a merge since the last green night. A time limit, a flaky test or an old mutation result
that a cold run corrects can also turn the night red. The issue names the failed suites and links
the run. `needed` in that list means that the run could not read its own history; start it again.

## Reproduce

| Suite         | Command                                                                              |
| ------------- | ------------------------------------------------------------------------------------ |
| `mutation`    | the shard command in [CONTRIBUTING.md](../../CONTRIBUTING.md), one shard only        |
| `bats`        | `make test-bats`                                                                     |
| `memory-leak` | `make test-memory-leak`                                                              |
| `load`        | `make test-load`, or the same with `-signup`, `-error-pages` or `-password-recovery` |

A cancelled suite usually passed its time limit. Look at the job that ended last.

## Fix

Fix the cause in a normal pull request and run the same command before you push. Do not raise a time
limit, a threshold or an exclusion to get a green night.

## Closes when

The next night, or a run started by hand on `main`, is green. After a red run mutation testing
starts from scratch, so results of the old baseline cannot hide the failure. A night without a green
suite leaves the issue open.
