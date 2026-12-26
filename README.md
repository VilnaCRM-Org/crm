[![SWUbanner](./public/supportUkraine.svg)](https://supportukrainenow.org/)

# Template for modern SPA applications

[![CodeScene Code Health](https://codescene.io/projects/43862/status-badges/code-health)](https://codescene.io/projects/43862)
[![CodeScene System Mastery](https://codescene.io/projects/43862/status-badges/system-mastery)](https://codescene.io/projects/43862)
[![codecov](https://codecov.io/gh/VilnaCRM-Org/crm/graph/badge.svg)](https://codecov.io/gh/VilnaCRM-Org/crm)

## Possibilities

- Modern JavaScript stack for services: [React](https://react.dev/)
- Extensive CI checks (static analysis, tests, performance budgets, supply-chain scanning) — the
  full list is in [CI checks](#ci-checks)
- Configured testing tools: [Playwright](https://playwright.dev/), [Jest](https://jestjs.io/)
- This template is based on [bulletproof-react](https://github.com/alan2207/bulletproof-react/tree/master)
- Much more!

## Why you might need it

Many front-end developers need to create new projects from scratch and spend a lot of time.

We decided to simplify this exhausting process and create a public template for modern
front-end applications. This template is used for all our microservices in VilnaCRM.

## License

This software is distributed under the
[Creative Commons Zero v1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/deed) license.
Please read [LICENSE](https://github.com/VilnaCRM-Org/crm/blob/main/LICENSE) for information
on the software availability and distribution.

### 🚀 Minimal Installation Guide

#### 1. Clone the Repository

Clone locally or use GitHub’s `Use this template` feature.

#### 2. Install Prerequisites

Before running the application, make sure the following tools are installed on your machine:

- **[Node.js](https://nodejs.org/en/)** (version 24.11.0 or higher, pinned in `.nvmrc`).
  You can download and install Node.js from the official website, or use a version manager like
  nvm [Node Version Manager](https://github.com/nvm-sh/nvm) to easily manage versions.

- **[Docker](https://docs.docker.com/engine/install/)** required for containerization and managing
  isolated environments. Install Docker according to the instructions
  for your operating system. Follow the guide to ensure Docker is properly
  configured and running on your machine.

- **[Docker Compose](https://docs.docker.com/compose/install/)** is needed to manage multi-container
  Docker applications. Docker Compose is essential for starting up the
  development environment and running the services defined in docker-compose.yml.

- **GNU Make 4.0+** is required for the repository Make targets. Linux environments usually already
  provide a compatible version. On macOS, install a newer Make with Homebrew:

  ```bash
  brew install make
  ```

  If Homebrew installs GNU Make as `gmake`, use `gmake` anywhere this documentation says `make`.

- **[Bun](https://bun.sh/)** used as the package manager (Node.js remains the runtime). Bun uses the
  `bun.lock` file to keep dependency resolutions consistent while delivering fast installs.

#### 3. Run the Application

After installing all prerequisites, you can start the application inside a Docker container:

```bash
   make start
```

**What Happens When You Run `make start`**:

The command will:

- Bootstrap your local environment: `.env` is **not** tracked (issue #142). Any `make` call
  copies it from the tracked template `.env.example` when it is missing and never overwrites an
  existing one, so a fresh clone needs no manual file creation. Put local values and real
  credentials in `.env`; add new keys to `.env.example` (`make check-env-sync` keeps the two
  aligned, see [CONTRIBUTING.md](CONTRIBUTING.md#local-environment-and-the-env-template)).
- Build and start the shared local development stack inside Docker containers named `dev` and
  `mockoon`.
- Use the dependencies already baked into the dev image (mounted via a named `node_modules`
  volume) instead of reinstalling on every start.
- Wait for both readiness checks before returning: the frontend dev server and the Mockoon API
  mock.
- Expose the frontend at port `3000` and the mock API at port `8080`.

> First-time setup: run `make create-network` to create the external `crm-network` before
> using `docker compose` directly. `make start` runs this automatically.

After startup completes:

- Frontend: <http://localhost:3000>
- Mockoon API mock: <http://localhost:8080>

### Migration Note for Existing Contributors

If you previously used `make start` expecting only the frontend dev container, update that mental
model now: `make start` is the full local development entrypoint and starts both the frontend and
Mockoon together.

If you have local shell aliases, editor tasks, or scripts that used to compose older CI commands
manually, replace them with `make ci`. That target is now the supported contract for pre-push and
GitHub Actions validation.

## Project Commands

To view all available commands, run `make help`:

```bash
  make help
```

The following commands are available when the project is installed locally.

General

```bash
  make start: starts the application
  make env-bootstrap: copies .env.example to an untracked .env when it is missing
  make check-env-sync: asserts the local .env mirrors .env.example (keys and contract pins)
  make create-network: creates the external crm-network (idempotent helper)
  make build: builds the application
  make format: formats the codebase to ensure consistent style across all files
  make update: updates node modules according to the current package.json file
  make install: installs node modules according to the current bun.lock file using Bun
  make check-node-version: checks if the correct Node.js version is installed
```

Linting & Formatting

```bash
  make lint-eslint: lints the codebase using eslint rules
  make lint-tsc: type-checks the repository with bun check (ADR-003)
  make lint-commit-message: lints one commit message or squash header read from stdin
  make lint-commit-bot-message: same, with the task-number rule relaxed for bot authors
  make lint-commit-range: lints the commit headers in COMMIT_RANGE_FROM..COMMIT_RANGE_TO
  make lint-md: lints all markdown files (excluding CHANGELOG.md) using markdownlint
  make lint-dup: detects copy/paste duplication with jscpd (thresholds in .jscpd.json)
  make lint-i18n: checks en/uk locale parity, merged-catalog freshness, and t() key resolution
  make i18n-generate: regenerates src/i18n/localization.json from the src/**/i18n catalogs
  make check-auth-seed-gate: scans the built bundles so the test-only preloaded-auth seed cannot ship
  make build-image: builds the cluster image, the last stage of the Dockerfile
  make test-image: runs that image as the cluster does and probes it
  make test-chart: lints, unit-tests and renders deploy/chart (needs helm and helm-unittest)
  make test-chart-scripts: runs the Bats suites of the chart and the deployed-site checks on the host
  make check-deployed-site: checks once that the app on test or prod is whole (SITE_ENV, SITE_COMMIT)
  make check-deployed-content and the test-deployed-* targets: run one suite on the site
    SITE_URL; prod accepts only the targets that end in -prod-safe (docs/serving.md)
  make check-released-site: waits for the released commit on test, then runs that check
  make lint-security-headers: fails when a serve config drifts from config/security-headers.json
  make security-headers-generate: regenerates the headers of both serve configs from the policy
  make check-security-headers: boots the production image and asserts the security-header baseline
```

### Dependency rules

We use dependency-cruiser to enforce module boundaries and prevent circular
dependencies.

- Run locally: `make lint-deps`
- Config: `.dependency-cruiser.js`
- Key rules:
  modules cannot import from other modules directly; shared UI components must not
  depend on feature modules

### Localization

Translations live in per-feature catalogs. Eager catalogs are merged into one committed file; the
lazy catalogs listed in `config/i18n-catalog-policy.json` (password recovery, password policy,
settings, notification content, notifications, app shell, coming soon, the user menu, the two-factor
challenge and the low recovery codes notice) stay out of it and are registered by the route or
component chunk that owns them.

- Run locally: `make lint-i18n` to verify, `make i18n-generate` to regenerate
- Source of truth: `src/**/i18n/en.json` and `src/**/i18n/uk.json` — both locales are mandatory and
  their key sets must match
- Merged catalog: `src/i18n/localization.json` (eager catalogs only) is committed, not built;
  regenerate it with `make i18n-generate` whenever an eager catalog key is added, renamed, or
  removed; a lazy catalog change needs no regeneration, and `make lint-i18n` checks it against the
  owners in `config/i18n-catalog-policy.json`
- Gate: `make lint-i18n` runs inside `make lint` and the CI lint phase, and fails on a missing
  locale file, a stray extra locale, an en/uk key mismatch, a stale merged catalog, or a `t()`
  key that is undefined in either locale
- Fix a failure by adding the translation or correcting the key — never by dropping a locale
  from the required set, narrowing the scan, or adding an ignore entry

Testing

```bash
  make ci: runs the full local CI flow (setup, lint, tests, and prod-side checks)
  make test-bats: runs shell-level regression coverage for Makefile targets and CI helper scripts
  make test-unit-all: runs unit tests for both client and server environments
  make test-unit-client: runs unit tests for the client using Jest
  make test-unit-server: runs unit tests for the server using Jest
  make test-memory-leak: runs memory leak tests using Memlab
  make test-load: executes load tests using the K6 library
```

### Run Local CI Before Pushing

Use `make ci` as the canonical pre-push validation command:

```bash
  make ci
```

Running `make ci` locally exercises the same checks CI runs across its workflows, so passing it
before pushing means your changes should pass CI.

### Bats Shell Coverage

Use the Bats suite when you need fast regression coverage for Makefile shell flows and the
`scripts/ci` wrappers without running the full prod-side stack:

```bash
make test-bats
```

When you add or change a public Make target, update `tests/bats/make-target-coverage.tsv` in the
same change. Either add or adjust direct Bats coverage for the target, or point the manifest at
the pull-request workflow that already executes the target end to end.

Migration guidance for existing contributors:

- replace older local CI command chains or custom wrappers with `make ci`
- expect `make ci` to cover both dev-side and prod-side checks instead of only lint or unit phases
- keep any local automation pointed at `make ci`

At a user-facing level, `make ci` runs these phases in order:

- environment setup for the shared dev stack
- lint checks
- dev-side automated tests
- production-like setup for Chromium and the prod stack
- production-side automated tests, including end-to-end, visual, load, memory-leak, and Lighthouse checks

Runs tests inside the Playwright container, targeting the production container:

```bash
  make test-e2e: full end-to-end tests
  make test-e2e-ui: runs UI-specific end-to-end tests
  make test-visual: runs general visual regression tests
  make test-visual-ui: runs UI-focused visual regression tests
```

`make test-e2e` and `make test-visual` run five Playwright projects: the desktop `chromium` /
`firefox` / `webkit` matrix plus `mobile-chrome` (Pixel 7) and `mobile-safari` (iPhone 14) device
emulation. The mobile projects are scoped to `tests/e2e/mobile` and `tests/visual/mobile`; the
desktop projects skip those directories. `ENV=dev` is a reduced matrix — see "Mobile device &
touch lane" in `CLAUDE.md`.

### Fast dev-mode Playwright targets

The `-dev` Playwright targets run e2e and visual specs from the running `dev` container for a
fast inner loop. They never start the production stack, and the production-parity `make test-e2e` and
`make test-visual` targets are unchanged — those remain the authoritative, CI-gating path.

One-time setup installs Chromium into the dev container — the system apk build that Playwright drives
in dev mode (the Alpine-compatible binary already used for Lighthouse, not Playwright's glibc
download). It is opt-in; the default image ships without it:

```bash
make ensure-playwright-browsers
```

Run e2e specs against the dev server with `ENV=dev` (omit `FILE=` to run the whole suite):

```bash
make test-e2e ENV=dev
make test-e2e ENV=dev FILE=tests/e2e/modules/back-to-main.spec.ts
make test-e2e ENV=dev FILE='tests/e2e/components/**/*.spec.ts'
```

Run dev-build visual smoke specs, or debug a single e2e spec with the Playwright Inspector
(`DEBUG=1` requires `FILE=`):

```bash
make test-visual ENV=dev
make test-visual ENV=dev FILE=tests/visual/visual-comparison.spec.ts
make test-e2e ENV=dev DEBUG=1 FILE=tests/e2e/modules/back-to-main.spec.ts
```

A quoted `FILE=` glob is forwarded verbatim and resolved by Playwright, not the host shell.

Dev-mode visual snapshots are **smoke-level and not CI-gating**. They are written to
`tests/visual/__snapshots__-dev/` under a `chromium-dev` project tag, separate from the production
baselines; the authoritative snapshots remain the production ones from `make test-visual`. The first
`make test-visual ENV=dev` run records any missing dev baseline; to regenerate dev baselines later
(without touching the production snapshots), append `--update-snapshots` through the dev container:

```bash
docker compose exec -T dev env PLAYWRIGHT_DEV_MODE=1 \
  bun x playwright test tests/visual --update-snapshots
```

The trace viewer is reachable at `http://localhost:9323` by default; override the port with
`PLAYWRIGHT_TRACE_PORT`. The default never collides with `DEV_PORT` (3000), `PROD_PORT` (3001), or
`GRAPHQL_PORT` (4000).

These targets are local-only and are never wired into CI. When one fails fast, the message names the
unmet precondition: missing browsers (`make ensure-playwright-browsers`), an unhealthy dev server
(re-run `make start` and check `make logs`), an unreachable Mockoon mock, or a `FILE=` pattern that
matches zero specs (Playwright's native non-zero exit is preserved).

### Important Note About Swagger E2E Tests

For Swagger E2E tests, the application uses Mockoon to handle API requests.
Mockoon serves as a mock API server for both local development and E2E-style workflows.
It uses the OpenAPI specification from the user-service repository and runs on port 8080
within the Docker test network. The mock server provides consistent API responses
during automated testing without requiring a real backend connection.

For local development, `make start` brings up Mockoon alongside the frontend stack. Test-oriented
targets such as `make test-e2e` and `make start-prod` also bring up the mock server through their
own shared startup paths. For container-level configuration details, see `docker-compose.yml` and
`docker-compose.test.yml`.

Lighthouse

```bash
  make lighthouse-desktop: runs Lighthouse audits in desktop mode
  make lighthouse-mobile: runs Lighthouse audits in mobile mode
```

Git

```bash
  make husky: sets up Husky (Git hooks manager) — run after cloning the repo and after any Husky upgrade
```

Storybook

```bash
  make storybook-start: starts Storybook UI targeting the dev container
  make storybook-build: builds Storybook targeting the dev container
  make check-storybook-static: fails if the Storybook build would 404 under the GitHub Pages sub-path
```

Once a repository admin sets Settings → Pages → Source to **GitHub Actions**, every push to
`main` publishes the Storybook catalogue to <https://vilnacrm-org.github.io/crm/>.

Docker

```bash
  make down: stops the Docker containers and removes orphaned containers
  make stop: stops dev container
  make start-prod: builds and starts the prod-parity container (test-harness image, see issue #158)
  make ps: displays currently running Docker containers with their details
  make sh: starts a terminal inside the dev Docker container for manual commands
  make logs: shows all logs of dev container
  make logs-prod: shows all logs of prd container
  make new-logs: shows live logs of the dev container
  make wait-for-dev: waits for the dev service to be ready on port 3000
  make wait-for-prod: waits for the prod service to be ready on port 3001
```

### Runtime configuration

The production image is configured at **container start**, not at build time, so one tested
artifact can be promoted across environments. Set `APP_CONFIG_*` variables and restart — no
rebuild:

```bash
  APP_CONFIG_GRAPHQL_URL=https://api.example.com/graphql \
  docker compose -f docker-compose.yml -f docker-compose.test.yml up -d --force-recreate prod
```

The entrypoint validates every value and exits non-zero on an invalid URL, a flag value that is
not exactly `true`/`false`, or a variable naming a flag that does not exist, so a misconfigured
deployment never starts serving. No feature flag is declared today, so any non-empty
`APP_CONFIG_FLAG_*` variable fails the start — an environment that still sets
`APP_CONFIG_FLAG_FORGOT_PASSWORD` from the removed `forgotPassword` flag must unset it.
Build-time `REACT_APP_*` values remain as defaults.
See [runtime configuration](src/config/runtime/README.md) and
[feature flags](docs/feature-flags.md).

### Load Testing with K6

This project includes a dedicated load testing service using K6, configured via a Docker Compose profile.

#### What are Docker Compose Profiles?

Docker Compose profiles let you selectively start groups of services. The load testing service is tagged
with the `load` profile in `docker-compose.test.yml`, so it only runs when you explicitly include
that profile.

#### Running Load Tests

Using the `make` command (recommended):

```bash
  make test-load
```

The load testing service waits for the production service to become healthy before starting.
Test results will be streamed to the K6 web dashboard and saved under ./test/load/results/.

Available Load Test Scenarios:

- smoke: a quick health check with a small number of virtual users.
- average: simulates a typical daily traffic load.
- stress: pushes the system to its limits to identify breaking points.
- spike: sudden ramp-up of virtual users to test burst handling.

Adjust scenarios and thresholds in ./test/load/config.json.dist as needed.

## Supported browsers

The production build targets the **Baseline 2023 Widely available** interoperability line and
ships **no polyfills** (`output.polyfill: "off"`). Every browser below runs the built artifact
without shims; anything older is out of support.

| Browser               | Minimum version |
| --------------------- | --------------- |
| Chrome                | 111             |
| Edge                  | 111             |
| Firefox               | 111             |
| Safari (macOS)        | 16.4            |
| Safari (iOS / iPadOS) | 16.4            |
| Samsung Internet      | 22              |
| Opera                 | 97              |
| Chrome for Android    | latest          |
| Firefox for Android   | latest          |

This matrix is not a comment — it is enforced. [`config/browser-support.json`](config/browser-support.json)
is the single source of truth for the floors, the `browserslist.production` query, and the
polyfill mode; `make check-browser-support` fails when the query, the resolved floors, or this
table drift apart, and the `compat/compat` ESLint rule fails the build when `src/` reaches for a
Web API that any listed browser lacks. The floor is Baseline 2023 Widely available and
`polyfill` stays `off`: a CRM runs on managed, evergreen browsers, so shims for older ones would
spend initial-bundle budget on browsers no user runs. `compat/compat` keeps `off` safe for the
Web/DOM APIs `src/` uses; it does not check ES built-in methods, and SWC down-levels syntax
only, so an ES built-in newer than the floor stays a review concern. Raising or lowering the
floor is a reviewed change to the policy file, `package.json`'s `browserslist.production`
query (the gate requires it to equal the policy's `queries`, order included) and this table
together; the policy file is an ADR-drift surface, so the change also adds an ADR or carries
the documented waiver.

## Documentation

Start reading at the [GitHub wiki](https://github.com/VilnaCRM-Org/crm/wiki).
If you're having trouble, head for
[the troubleshooting guide](https://github.com/VilnaCRM-Org/crm/wiki/Troubleshooting)
as it's frequently updated.

In-repository documentation:

- [Architecture Decision Records (ADRs)](docs/adr/README.md)
- [Agent and contributor guide](AGENTS.md)
- [Repository conventions and commands](CLAUDE.md)
- [Contributing guide](CONTRIBUTING.md)
- [Feature flags — lifecycle and rollout](docs/feature-flags.md)
- [Where does my state go? — server, client and session state](docs/state-architecture.md)
- [Runtime configuration (`@/config/runtime`)](src/config/runtime/README.md)
- [Serving — the cluster image, its runtime configuration and publishing](docs/serving.md)
- [Operational runbooks — what each automated tracking issue means and how it closes](docs/runbooks/README.md)
- [Branch protection and repository rulesets](docs/governance/branch-protection.md)

If the documentation doesn't cover what you need, search the
[many questions on Stack Overflow](http://stackoverflow.com/questions/tagged/vilnacrm),
and before you ask a question,
[read the troubleshooting guide](https://github.com/VilnaCRM-Org/crm/wiki/Troubleshooting).

## Tests

[Tests](https://github.com/VilnaCRM-Org/crm/actions)

If this isn't passing, is there something you can do to help?

## CI checks

Every workflow under `.github/workflows/` is listed here by its `name:`, so this table and the
pipeline cannot disagree — `tests/unit/tooling/supply-chain-gates.test.ts` fails the build when
a row names a workflow that does not exist.

### Pull-request checks

| Workflow                 | What it enforces                                       |
| ------------------------ | ------------------------------------------------------ |
| `static testing`         | `make lint`, ADR drift, and fresh generated contracts  |
| `unit testing`           | Jest unit suites at 100% coverage thresholds           |
| `integration testing`    | Jest integration suite over the DI graph               |
| `e2e testing`            | Playwright E2E, mobile touch lane, route coverage      |
| `visual tests`           | Playwright visual regression against baselines         |
| `accessibility testing`  | WCAG 2.1 AA axe gate on components and routes          |
| `mutation testing`       | Sharded Stryker run gated at 100% (also on push)       |
| `performance testing`    | Lighthouse desktop and mobile budgets                  |
| `bundle size`            | Gzip budgets per entrypoint and chunk                  |
| `memory leak testing`    | memlab scenarios, fail-closed on a leak                |
| `load testing`           | k6 latency, error-rate and check-pass thresholds       |
| `contract testing`       | Semantic OpenAPI and GraphQL breaking-change gates     |
| `dependency cruiser`     | Architecture boundary rules                            |
| `rust-code-analysis`     | Complexity, size, Halstead and maintainability metrics |
| `eslint-suppressions`    | No inline lint suppressions in the tree                |
| `gate ratchet`           | No silent relaxation of a guarded threshold            |
| `security testing`       | CodeQL `security-extended` and the auth-seed gate      |
| `supply-chain security`  | gitleaks history scan, Trivy on dependencies and image |
| `sbom`                   | CycloneDX SBOMs for the image and dependencies         |
| `workflow security`      | zizmor audit of the workflows themselves               |
| `commitlint`             | Conventional-commit contract incl. the squash header   |
| `format yaml files`      | Container-free Prettier check over YAML                |
| `bats testing`           | Bats contracts for the Makefile and CI scripts         |
| `scaffold testing`       | A generated module clears every static gate            |
| `storybook testing`      | Storybook builds                                       |
| `dockerfile performance` | Image size budget, hadolint and dive efficiency        |
| `codecov`                | Coverage upload                                        |
| `image optimization`     | Lossless compression of committed images               |
| `image testing`          | The cluster image runs as the cluster runs it          |
| `chart testing`          | The Helm chart passes its tests and the platform rules |
| `service-ci`             | Only the release App changes `release.yaml`            |

### Scheduled, push and release monitors

| Workflow                                | What it enforces                                 |
| --------------------------------------- | ------------------------------------------------ |
| `mutation testing (scheduled full)`     | Weekly cold, 96-shard Stryker baseline           |
| `security testing`                      | Weekly CodeQL re-scan and the `main` baseline    |
| `supply-chain security`                 | Weekly full-tree dependency audit to an issue    |
| `sbom`                                  | SBOMs attached after release, tracked on failure |
| `scorecard`                             | Weekly OpenSSF Scorecard posture                 |
| `contract drift`                        | Weekly pin-vs-upstream check to a tracking issue |
| `docs link audit`                       | Weekly remote-link audit of the documentation    |
| `nightly flake audit`                   | Nightly Playwright retries under a zero budget   |
| `main verification`                     | Lint, codegen check and unit tests after a merge |
| `generate changelog and create release` | Changelog, version bump, tag, release assets     |
| `publish`                               | Cluster image, behind `CRM_PUBLISH_ENABLED`      |
| `deployed site`                         | The test site serves a merged release whole      |
| `uptime check`                          | Scheduled check of prod to a tracking issue      |
| `release health`                        | Daily release-train check to a tracking issue    |
| `sentry release and source maps`        | Sentry release with uploaded source maps         |
| `storybook deploy`                      | Storybook published to GitHub Pages from `main`  |

Required branch-protection checks and the repository settings that back them are recorded in
[`docs/governance/branch-protection.md`](docs/governance/branch-protection.md).

## Security

Please disclose any vulnerabilities found responsibly – report security issues to the maintainers privately.

See
[SECURITY](https://github.com/VilnaCRM-Org/crm/blob/main/SECURITY.md)
and
[Security advisories on GitHub](https://github.com/VilnaCRM-Org/crm/security).

## Contributing

Please submit bug reports, suggestions, and pull requests to the
[GitHub issue tracker](https://github.com/VilnaCRM-Org/crm/issues).
[GitHub issue tracker](https://github.com/VilnaCRM-Org/crm/issues).

We're particularly interested in fixing edge cases, expanding test coverage,
and updating translations.

If you found a mistake in the docs, or want to add something, go ahead and
amend the wiki – anyone can edit it.

## Sponsorship

Development time and resources for this repository are provided by
[VilnaCRM](https://vilnacrm.com/),
the free and opensource CRM system.

Donations are very welcome, whether in beer 🍺, T-shirts 👕, or cold, hard cash 💰.
Sponsorship through GitHub is a simple and convenient way to say "thank you" to
maintainers and contributors – just click the "Sponsor" button
[on the project page](https://github.com/VilnaCRM-Org/crm).
[on the project page](https://github.com/VilnaCRM-Org/crm).
If your company uses this template, consider taking part in the VilnaCRM's enterprise support program.

## Changelog

See [changelog](https://github.com/VilnaCRM-Org/crm/blob/main/CHANGELOG.md).
