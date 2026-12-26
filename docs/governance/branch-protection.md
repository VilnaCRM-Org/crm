# Branch protection and repository rulesets

This document records the `main` protection settings that live in GitHub repository settings
rather than in this repository. Settings outside the repo cannot be diffed in a pull request,
so every rule that gates merges is written down here and reviewed like code.

Keep this file in sync whenever a ruleset changes. If a setting below does not match the
repository, the mismatch is a defect: either restore the setting or amend this document with
the reason in the same pull request.

## Required status checks on `main`

A classic branch protection rule and the ruleset `main: checks` (30418955) require these checks. The
rules match the job name only. Read them back with the two commands in "Ruleset: require merge queue".

| Required check                        | Workflow file               | Rule    | Drafts       |
| ------------------------------------- | --------------------------- | ------- | ------------ |
| `quick checks`                        | `quick-checks.yml`          | classic | run          |
| `static`                              | `static-testing.yml`        | classic | run          |
| `conventional commit contract`        | `commitlint.yml`            | classic | run          |
| `integration`                         | `integration-testing.yml`   | classic | fail at once |
| `Analyze (typescript)`                | `security-testing.yml`      | classic | run          |
| `unit`                                | `unit-testing.yml`          | classic | run          |
| `supply-chain scan`                   | `supply-chain-security.yml` | classic | run          |
| `auth seed gate and security headers` | `security-testing.yml`      | classic | run          |
| `crm chart`                           | `chart-testing.yml`         | ruleset | run          |
| `release / Release shape`             | `service-ci.yml`            | ruleset | run          |

bootstrap-infrastructure#949 joined the short checks and moved the long ones to the night. The list
above holds once the owner has run this command, right before that pull request is merged. It
removes `bats` (now nightly, except the six suites of the security gates, which are a step of
`quick checks`), `OpenAPI breaking-change gate`, `eslint-suppressions`,
`no binding threshold weakened`, `zizmor` and `yamlfmt` (now steps of `quick checks`), and
`dependency-cruiser` and `rust-code-analysis` (both already part of `make lint`, so `static` is
required instead). It adds `unit`, `supply-chain scan` and `auth seed gate and security headers`,
which reported before but did not block. 15368 is GitHub Actions:

```bash
gh api -X PATCH repos/VilnaCRM-Org/crm/branches/main/protection/required_status_checks --input - <<'JSON'
{"strict": true, "checks": [
  {"context": "quick checks", "app_id": 15368},
  {"context": "static", "app_id": 15368},
  {"context": "conventional commit contract", "app_id": 15368},
  {"context": "integration", "app_id": 15368},
  {"context": "Analyze (typescript)", "app_id": 15368},
  {"context": "unit", "app_id": 15368},
  {"context": "supply-chain scan", "app_id": 15368},
  {"context": "auth seed gate and security headers", "app_id": 15368}
]}
JSON
```

A pull request that was opened before needs `main` merged into it, because its old workflows never
report the new names.

### Move the required checks to the ruleset

**No release has landed on `main` after `v0.3.0` because of the classic rule** (issue #280, first
seen on 2026-09-20). The release job commits the changelog and the version and pushes them to `main`
as `vilnacrm-app`. A direct push has no check runs, so GitHub refuses it with "11 of 11 required
status checks are expected": `GH006` until 2026-12-24, and `GH013` since the rulesets exist. The
classic rule can let an App skip the review, but not the checks. A ruleset can, and
`main: checks` already names `vilnacrm-app` and `@Kravalg` as exceptions. The website has its
required checks only in the ruleset.

**Owner step, not done yet.** An administrator does it in this order, so that no check is ever
missing:

1. Run the command above first, if the classic rule still names `bats`. Then open Settings, Rules,
   Rulesets, `main: checks`: add the eight checks of the classic rule, each with
   the source GitHub Actions. Leave the bypass list as it is, and never add `vilna-release` to it.
2. Compare the two lists. The command prints the checks of the classic rule that the ruleset lacks,
   with the App that must report them. Go on only when it prints exactly `active` and `compared`; a
   failed request prints no `compared`:

   ```bash
   repo=repos/VilnaCRM-Org/crm
   gh api "$repo/rulesets/30418955" --jq .enforcement &&
     classic="$(gh api "$repo/branches/main/protection/required_status_checks" \
       --jq '.checks[] | "\(.context) \(.app_id)"')" &&
     ruleset="$(gh api "$repo/rulesets/30418955" --jq '.rules[]
       | select(.type == "required_status_checks") | .parameters.required_status_checks[]
       | "\(.context) \(.integration_id)"')" &&
     LC_ALL=C comm -23 <(LC_ALL=C sort <<< "$classic") <(LC_ALL=C sort <<< "$ruleset") &&
     echo compared
   ```

   The App is 15368, GitHub Actions. A check with any other source could be reported by another App.

3. Settings, Branches, `main`: remove the eight checks from the classic rule. Leave the reviews,
   the linear history and the conversations as they are.
4. Re-run the failed jobs of the newest `main verification` run. It must push `v0.4.0`.

What changes: `@Kravalg` and `vilnacrm-app` can then pass the eight checks, as they can pass the
two others today. The other administrators no longer can: the classic rule does not bind
administrators ("Do not allow bypassing the above settings" is off), and the ruleset does. A branch
need not be up to date any more. To keep that, switch on "Require branches to be up to date" in the
ruleset; an automatic merge of a release then fails when `main` has moved.

Way back: add the eight checks to the classic rule, then remove them from the ruleset.

### Supply-chain gates — issues #140 and #141

The supply-chain checks of issue #140 report on every pull request, drafts included, as one job.
Its name is `supply-chain scan`. A red run means a committed secret,
a scanner that detects none, a fixable HIGH/CRITICAL CVE in the production tree or in the deployable
image, or a release that could ship no SBOM.

These jobs must **not** be required, because a check that never reports on a pull request either
leaves every pull request pending forever or gates nothing. `contract drift`, `nightly flake audit`,
`nightly suites`, `sbom` and `scorecard / analysis` have no `pull_request` trigger, so a pull
request would wait on a status that never arrives.
`supply-chain security / full-tree dependency audit` does trigger on the workflow's pull-request run
but skips itself by its own `if:` — a skipped check counts as satisfied, so requiring it would imply
a gate that does not exist. The audit job is skipped on purpose: the dev-tooling advisories it
reports go to a `dependency-audit` tracking issue rather than a red check.

### Cluster release checks — issue #417

Both must be required before `CRM_PUBLISH_ENABLED` is set
([runbook](../runbooks/k8s-release-and-rollback.md)). The rule names the job only:

| Required check            | What a red run means                                               |
| ------------------------- | ------------------------------------------------------------------ |
| `crm chart`               | The chart fails its tests or a platform rule (`chart-testing.yml`) |
| `release / Release shape` | Someone else than the org App changes `release.yaml`               |

`release / Release shape` comes from `service-ci.yml`, whose event `pull_request_target` takes the
workflow from `main`. So it cannot report on the pull request that adds it. Require it only after
that merge, or no pull request can be merged.

That event is the one exception in the scan of the workflows. `zizmor` reports it as
`dangerous-triggers`, and the owner approved an inline `zizmor: ignore[dangerous-triggers]` on
2026-12-24 for this rule in this file only. It is safe because the file only calls the org workflow
with read rights: it has no checkout, no run step and no secret, and
`tests/unit/tooling/service-ci-workflow.test.ts` fails when that changes. Every other rule of the
scan stays as it is, for this file too.

`deployed site` must **not** be required, because it has no `pull_request` trigger.

## Merge queue — issue #185 (phase 2)

Pull-request checks run against the pull-request head, not against the tree that a merge
produces. Two individually green pull requests can still compose into a red `main` — a rename in
one, a consumer of the old name in the other — and until the merge queue exists the only thing
that notices is `main verification`, after the fact. A merge queue closes that hole at the merge
boundary: GitHub builds the speculative merge result on a `gh-readonly-queue/main/...` ref,
dispatches a `merge_group` event for it, and merges only once the required checks report green
on that ref.

The in-repo half is applied. Three workflows declare `merge_group:` beside their `pull_request`
trigger — `static testing`, `unit testing` and `quick checks` — and their concurrency group keys on
`github.event.merge_group.head_ref` with `cancel-in-progress` true **only** for a pull-request
run, so a push to a pull request cannot cancel a queue entry that is already being verified.
`static testing` skips its three ADR-drift steps on a queue run: that gate diffs against
`github.base_ref` and reads the pull-request body and labels, none of which a `merge_group`
event carries, and its verdict was already decided on the pull request the entry was built from.
`quick checks` skips the contract gates and the gate ratchet for the same reason.
`tests/unit/tooling/merge-queue-gates.test.ts` pins the set both ways, so a fourth workflow
cannot join the queue silently and none of the three can leave it.

Every other workflow stays pull-request-only, each for a stated reason:

- **`nightly suites`** holds a 96-way sharded matrix; queuing it would add its wall-clock and
  96 runners to every merge.
- **`e2e testing`, `visual tests`, `performance testing` and `integration testing`** are minutes of
  browser or measurement wall-clock each; the queue is for the fast, deterministic gates.
- **`conventional commit contract`** reads the pull-request payload — the title and the base — which
  a `merge_group` event does not carry.
- **`bundle size`, `dockerfile performance`, `storybook testing` and `image optimization`** are
  path-filtered; a filtered workflow can skip itself, and a skipped required check counts as
  satisfied.

### Ruleset: require merge queue

Enable this on `main` under **Settings → Rules → Rulesets** (admin), together with the review
and merge policy below. The classic branch-protection rule that declines direct pushes today
must be migrated into the same ruleset, because required checks and the merge queue are
evaluated by one rule set and a check required by the classic rule but absent from the queue
context leaves every queue entry waiting until its status-check timeout expires and fails.

| Setting                                  | Value                                   |
| ---------------------------------------- | --------------------------------------- |
| Ruleset name                             | `main merge queue`                      |
| Target                                   | Branch — default branch (`main`)        |
| Rule                                     | Require merge queue                     |
| Merge method                             | Squash and merge                        |
| Build concurrency                        | 1                                       |
| Minimum / maximum group size             | 1 / 5                                   |
| Wait time to meet minimum group size     | 5 minutes                               |
| Require all queue entries to pass checks | Enabled                                 |
| Status check timeout                     | 60 minutes                              |
| Required status checks                   | Exactly the three contexts listed below |

A workflow is not a status-check context. A rule matches the
job name only, without the workflow name, and only these three contexts report on `merge_group`:

| Required status-check context | Workflow file        | On `merge_group` |
| ----------------------------- | -------------------- | ---------------- |
| `static`                      | `static-testing.yml` | Yes              |
| `unit`                        | `unit-testing.yml`   | Yes              |
| `quick checks`                | `quick-checks.yml`   | Yes              |

The required-check list is what makes or breaks the queue. GitHub applies one list to both the
pull-request and the queue context, and a required context that never reports on `merge_group`
leaves every queue entry pending until the status-check timeout expires and fails it. The
required checks are listed at the top of this file. **Enabling the queue starts with an admin
reading that list back**:

```bash
gh api repos/VilnaCRM-Org/crm/branches/main/protection/required_status_checks --jq '.contexts[]'
gh api repos/VilnaCRM-Org/crm/rulesets/30418955 --jq '.rules[]
  | select(.type == "required_status_checks") | .parameters.required_status_checks[].context'
```

and reconciling every context against the table above. A context that is one of the three stays
required. A context that is not — the Lighthouse jobs, the browser suites,
`conventional commit contract`, or any other job listed as pull-request-only earlier in this section
— has exactly two honest futures, and the admin picks one per context before the queue goes on:

- **Keep it required and give its workflow a real `merge_group` run.** That is a decision to
  spend its wall-clock on every merge, which this document deliberately does not make for the
  mutation matrix or the browser suites; it is available for a fast job whose event payload
  allows it.
- **Drop it from the required list.** The check still runs and still reports red on the pull
  request, but it no longer blocks the merge button; enforcement becomes review discipline on
  the pull request. `main verification` after the merge detects a breakage it would have caught
  and attributes it — it does not prevent it.

Until every one of them has been placed in one of those two rows, the queue must stay off:
turning it on with an unreconciled list does not weaken a gate quietly, it stalls every merge.
Never satisfy a waiting queue by adding a `merge_group:` trigger to a workflow whose job then
skips itself — a skipped required check counts as a pass, which is a gate that does not exist.

Record the ruleset ID here once it is created:

- Ruleset ID: _not yet created_

> **Outstanding prerequisite.** The `merge_group:` triggers are inert until the ruleset exists:
> GitHub dispatches that event only for a branch with a merge queue, so nothing changes on a pull
> request today. Enabling the queue is an admin action with a cascade: the moment it is on, the
> merge button becomes "Merge when ready" and any required context that does not report on
> `merge_group` stalls the queue, which is why the reconciliation above has to
> land in the same ruleset edit, and why its outcome — which contexts were kept, which were
> dropped — is recorded here. Verify it by queuing one pull request and confirming the three
> contexts reported once more on the `gh-readonly-queue/main/...` ref before it merged.

## Code scanning results (CodeQL) — issue #172

`.github/workflows/security-testing.yml` runs CodeQL with the `security-extended` query suite.
That suite adds the lower-precision security queries the default suite omits — DOM XSS,
client-side unvalidated URL redirection, prototype pollution, client-side request forgery —
which are exactly the classes that matter for a React SPA.

The workflow triggers are, in order of purpose:

| Trigger                  | Purpose                                                        |
| ------------------------ | -------------------------------------------------------------- |
| `pull_request` → `main`  | Analyze the merge result; produces the PR alert diff           |
| `push` → `main`          | Maintain the `main` baseline so PR alert diffing is meaningful |
| `schedule` (`0 6 * * 1`) | Re-scan weekly so new query-pack releases surface on old code  |

The `push` baseline is a prerequisite, not an optimization: without a `main` analysis, GitHub
has nothing to diff a pull request against, so every pre-existing alert reports as new and the
merge rule below cannot evaluate correctly.

Analysis errors fail the `Analyze` job. Findings do **not** fail that job — findings are
enforced by the ruleset below.

### Ruleset: require code scanning results

Enable this on `main` under **Settings → Rules → Rulesets** (requires admin; the repository
role needed to create it is higher than the `write` access a contributor has).

| Setting                   | Value                            |
| ------------------------- | -------------------------------- |
| Ruleset name              | `main code scanning`             |
| Target                    | Branch — default branch (`main`) |
| Rule                      | Require code scanning results    |
| Tool                      | CodeQL                           |
| Security alerts threshold | High or higher                   |
| Alerts threshold          | Errors                           |

Record the ruleset ID here once it is created, so drift can be checked against
`gh api repos/VilnaCRM-Org/crm/rulesets`:

- Ruleset ID: _not yet created_

> **Outstanding prerequisite.** Until this ruleset exists and is set to **Active**, CodeQL
> findings annotate a pull request but do not block merging into `main`. Creating it needs
> repository **admin**, which the contributor who landed the `security-extended` upgrade does not
> have, so it is tracked here as a post-merge action rather than silently assumed. The in-repo
> half — the extended query suite, the `main` baseline, and the weekly re-scan — is already in
> effect and is pinned by `tests/unit/tooling/codeql-security-suite.test.ts`.

The two thresholds are pinned deliberately. `security-extended` includes medium-precision
queries; pinning security alerts at **High or higher** and other alerts at **Errors** is what
keeps those queries from blocking merges on low-confidence findings while still binding the
classes this suite exists to catch. Lowering either threshold is a separate decision that
belongs in its own pull request, together with the triage of what it newly blocks.

### Handling a finding

Fix the code. A CodeQL finding is never resolved by widening `paths-ignore`, by dismissing the
alert as "won't fix", or by dropping back to the default query suite — the same
root-cause-not-suppression policy the repository applies to ESLint, TypeScript, metrics, and
duplication.

## Secret scanning and push protection

Secret detection has two halves, and only one of them lives in this repository. The in-repo half
is `make scan-secrets` — the `supply-chain security / supply-chain scan` job — which runs gitleaks
over the full git history on every pull request and weekly, then proves the scanner still detects a
seeded synthetic key so a misconfigured run cannot pass vacuously. It is a detective control: by
the time it reports, the secret has already been pushed and is already compromised.

The preventive half is a repository setting. **Secret scanning** runs GitHub's own pattern set
over the history and every new push and opens alerts in the Security tab; **push protection**
rejects a push that contains a recognised secret before it reaches the repository, which is the
only point at which a credential can still be kept out of history. Both are available at no cost
on a public repository and are enabled per repository under
**Settings → Code security and analysis**.

| Setting         | Value   |
| --------------- | ------- |
| Secret scanning | Enabled |
| Push protection | Enabled |

- Enabled on: _not yet verified_

> **Outstanding prerequisite.** Neither setting is diffable, and neither can be read back with a
> contributor-scope token: the repository API returns `security_and_analysis: null` and the
> secret-scanning alerts endpoint answers `404` unless the caller has admin or security-manager
> access. Enabling and verifying them is therefore recorded here as a maintainer action, and the
> in-repo scan stays the only half that is known to run.

## GitHub Pages — issue #310

`storybook deploy` publishes Storybook to <https://vilnacrm-org.github.io/crm/> on every push
to `main`. Its `deploy` job targets the `github-pages` environment, which exists only once a
repository admin has made two settings changes:

1. Settings → Pages → Build and deployment → Source: **GitHub Actions**. This creates the
   `github-pages` environment.
2. Settings → Environments → `github-pages` → Deployment branches and tags: **Selected branches
   and tags**, with `main` as the only rule.

Until step 1 is done the `deploy` job fails on `main` and the `build` job still proves the
catalogue builds. The second step is the server-side half of "nothing deploys from a pull
request or a fork": the workflow already has no `pull_request` trigger and skips `deploy` for
any ref other than `refs/heads/main`. Do not add `storybook deploy` to the required checks — it
never runs on a pull request; `storybook testing` is the pull-request half.

## Review and merge policy

The merge method is already settled at the repository level and was read back through the API:
squash merge is the only method enabled (`allow_squash_merge` true, `allow_merge_commit` and
`allow_rebase_merge` false), the squash title is `COMMIT_OR_PR_TITLE`, and the head branch is
deleted on merge. Everything else in this table is a branch protection or ruleset setting whose
state an administrator read back on 2026-12-26.

| Setting                                         | Value                | Already applied |
| ----------------------------------------------- | -------------------- | --------------- |
| Allowed merge methods                           | Squash only          | Yes             |
| Squash commit title                             | `COMMIT_OR_PR_TITLE` | Yes             |
| Delete head branch on merge                     | Enabled              | Yes             |
| Require a pull request before merging           | Enabled              | Yes             |
| Required approving reviews                      | 3                    | Yes             |
| Require review from Code Owners                 | Enabled              | Yes             |
| Dismiss stale approvals when new commits arrive | Enabled              | Yes             |
| Require conversation resolution before merging  | Enabled              | Yes             |
| Require linear history                          | Enabled              | Yes             |

Squash-only merging is what makes the rest coherent. Linear history is satisfied structurally —
every merge produces exactly one commit on `main` — so the rule costs nothing and stops a merge
commit arriving through any other path. Code-owner review is what turns the path-scoped
[`.github/CODEOWNERS`](../../.github/CODEOWNERS) from a reviewer-suggestion into a gate: without
it, the file only auto-requests a reviewer and any approver still merges. Dismissing stale
approvals closes the gap where a change pushed after the approval merges on that approval, and
conversation resolution closes the one where a review comment is left unanswered.

One writer needs a bypass. `autorelease.yml` pushes the changelog and version-bump commit and the
release tag straight to `main` with the GitHub App token, and that push is rejected by a
pull-request requirement it cannot satisfy — and equally by the required status checks already
applied to `main`: a direct push carries no check runs, so the classic rule declines it with
`GH006` or `GH013` ("N of N required status checks are expected") whatever the actor's token can do.
The release workflow names this case in its failure annotation and stops before any tag is pushed
(issue #138). Grant the bypass to that App alone, as a ruleset bypass actor with `bypass_mode:
always`, and to no human role — including administrators — so the exemption is exactly as wide as
the automation that needs it.

The settings are wider than that today. `main: checks` also names `@Kravalg`. The classic rule lets
`@Kravalg` and `vilnacrm-app` skip the pull request and its reviews, and it does not bind
administrators at all, so each of them can pass the reviews and the required checks. It has no list
of exceptions for the checks, and an App is no administrator, which is why the release is refused
([the fix](#move-the-required-checks-to-the-ruleset)).

### Automatic merges of a release

The owner allowed it for this repository on 2026-12-24. The settings, the reasons, the checks and
the way back are in [Automatic releases][auto]. The switch `RELEASE_AUTO_MERGE` counts for the
website and the CRM, and it is on. So the merge waits only for these **owner steps**, in this order:

1. Create the team `crm-owners` with `@Kravalg` as its only member, and give it write access to this
   repository.
2. Create the ruleset `main: code needs a person` with the command of that page and `SERVICE=crm`.
   It asks the team for a review of every file but `deploy/chart/release.yaml`.
3. Check the five kinds of pull requests that the page lists. If one is wrong, delete the ruleset
   and stop.
4. Only then add `vilna-release` to "Allow specified actors to bypass required pull requests" of the
   classic rule. Keep 3 approvals; the command of the page has 1, the value of the website.
5. Move the checks of the classic rule to the ruleset, as described above. Otherwise the classic
   rule refuses every release pull request that is behind `main`.

Never add `vilna-release` to the bypass list of a ruleset of `main`. Way back: first step 4, then
the ruleset of step 2.

The robot waits 15 minutes for the checks, which took 7, 10 and 16 minutes on the three release pull
requests of 2026-12-25. When they are slower, its run is red, and a person merges. A longer wait is
a change of `MERGE_WAIT` in bootstrap-infrastructure.

[auto]: https://github.com/VilnaCRM-Org/bootstrap-infrastructure/blob/main/docs/automatic-releases.md

## Commit and tag signing

| Setting                          | Value                                            |
| -------------------------------- | ------------------------------------------------ |
| Require signed commits on `main` | Enabled                                          |
| Tag ruleset for `v*`             | Creation restricted; update and deletion blocked |
| Bypass actors for both           | The release GitHub App only                      |

Requiring signed commits on `main` is satisfiable because of the squash-only policy: the commit
that lands is created by GitHub itself under the `web-flow` committer identity and signed with
GitHub's key, so a contributor's own commits do not need to be signed and the rule still
guarantees that every commit on `main` was
either written by GitHub through the merge UI or by an actor on the bypass list. That is the same
provenance the `commitlint` workflow already relies on to tell a bot commit from a human one. The
release App's commit is unsigned — the changelog action commits through plain `git`, not the
API — so the App must be on the bypass list for this rule as well, as it is for the pull-request
requirement above.

Release tags are created by the GitHub App in `autorelease.yml`: the changelog action pushes the
tag, and `gh release create` publishes the release the `sbom` workflow then attaches its SBOMs
to. A tag ruleset targeting `v*` that restricts creation to the App and blocks update and
deletion keeps a published tag from being moved onto other code after the fact.

Build provenance is in place for the two release artifacts (issue #136): the release job attests
the tarball and the GHCR image, by manifest digest, with SLSA provenance signed through Sigstore,
so `gh attestation verify` ties each one to this repository's workflow and commit. The same job
then signs both with keyless cosign, and the `sbom` workflow signs each SBOM it attaches, so
`cosign verify` / `cosign verify-blob --bundle` tie every release artifact to the workflow
identity that produced it (`CONTRIBUTING.md`, "Releases and the changelog"). None of it runs
until the release App can bypass this rule and the pull-request requirement above: the tag push
precedes every signature, so a declined branch push signs nothing.

Read back on 2026-12-26: the ruleset `Protect release tags` (23182960) refuses an update, a deletion
and a rewrite of `v*` tags, and has no exception. It does not restrict who creates one.

> **Outstanding prerequisite.** `main` does not require signed commits yet, and anybody with write
> access can create a `v*` tag. Both are maintainer actions.

## Code ownership

[`.github/CODEOWNERS`](../../.github/CODEOWNERS) is path-scoped: a `*` fallback first, then an
explicit entry for every security-relevant surface — the workflows, `CODEOWNERS` itself,
`dependabot.yml`, the Dockerfiles and compose files, `docker/`, `scripts/`, `config/` (every gate
threshold and policy), the `Makefile`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `docs/governance/`,
`.gitleaks.toml`, and `src/modules/`. Later entries win, so the explicit rows override the
fallback for their paths and a scaffolded module's own row overrides `src/modules/`.

Every entry names the single maintainer login, `@Kravalg`, because the organisation has no team
to reference; the day one exists, the login is replaced by `@VilnaCRM-Org/<team>` in one pass.
The value of the file today is the path list, not the reviewer it resolves to: the ownership map
is what the issue-#188 gate ratchet and the issue-#158 auth-seed gate name as their complement,
since an author editing a gate, its manifest, and its workflow in one pull request defeats both
unless a second person has to approve exactly those paths.

The `*` line is load-bearing beyond review: `make new-module` defaults its `owner` to the second
field of that line (`SCAFFOLD_OWNER_DEFAULT` in the `Makefile`, `defaultOwner` in `plopfile.ts`),
and the scaffolder appends `/src/modules/<name>/ <owner>` at the end of the file. Keep the
fallback first, and never delete it.

Ownership binds, because the classic rule requires a review from Code Owners (see "Review and merge
policy").
