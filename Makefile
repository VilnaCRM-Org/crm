# .env is untracked (issue #142): the `.env` file rule below copies it from the tracked
# .env.example when it is missing. GNU make remakes a missing `-include`d file before reading the
# rest of the Makefile, so a fresh clone bootstraps its local environment on the first `make`
# call (even under `-n`) and every target below sees the variables. The rule has no
# prerequisite on purpose: an existing .env is never overwritten, `make check-env-sync` reports
# the drift instead.
-include .env
-include .env.local
-include .env.production
-include .env.production.local
-include .env.development
-include .env.development.local
-include .env.ci

export

DOCKER_COMPOSE              = docker compose

BIN_DIR                     = ./node_modules/.bin
JEST_BIN                    = ./node_modules/jest/bin/jest.js
JEST_CMD                    = node $(JEST_BIN)
PLAYWRIGHT_BIN              = $(BIN_DIR)/playwright

RSBUILD_BUILD               = bun x rsbuild build
SERVING_IMAGE               ?= crm-serving:local
SERVING_IMAGE_TEST_SCRIPT   = scripts/ci/test-image.sh
SERVING_IMAGE_E2E_SCRIPT    = scripts/ci/test-image-e2e.sh
# The chart of the cluster and the checks of the deployed site (issue #417). `test-chart` needs helm
# with the helm-unittest plugin, python3 with PyYAML and node on the host; chart-testing.yml has them.
CHART_TEST_SCRIPT           = scripts/ci/test-chart.sh
CHART_BATS                  ?= bats
CHART_BATS_SUITES           = $(addprefix tests/bats/,helm_chart.bats check_chart_config.bats check_deployed_site.bats check_public_api.bats check_released_site.bats check_prod_site.bats deployed_suites.bats runbook_references.bats)
DEPLOYED_SITE_SCRIPT        = scripts/ci/check-deployed-site.mjs
RELEASED_SITE_SCRIPT        = scripts/ci/check-released-site.sh
PUBLIC_API_SCRIPT           = scripts/ci/check-public-api.mjs
# These suites take no default address: SITE_URL must come from the caller, so an empty one is refused.
DEPLOYED_SUITE              = $(if $(filter file,$(origin SITE_URL)),SITE_URL= )bash scripts/ci/deployed-suite.sh
SITE_ENV                    ?= test
SITE_URL                    ?= $(if $(filter prod,$(SITE_ENV)),https://app.vilnacrm.com,https://app.vilnacrmtest.com)
SITE_COMMIT                 ?=
# A site that still serves the previous release: its files must answer on SITE_URL too.
PREVIOUS_SITE_URL           ?=
SITE_SAMPLES                ?= 20
AUTH_SEED_GATE_SCRIPT       = scripts/ci/check-auth-seed-gate.mjs
AUTH_SEED_PROBE_TOKEN       = auth-seed-gate-probe-token
AUTH_SEED_PROBE_IMAGE       = crm-auth-seed-probe
AUTH_SEED_PROBE_DIR         = ./dist-auth-seed-probe
STORYBOOK_PORT				?= 6006
STORYBOOK_CMD         		= $(BUNX) storybook dev -p $(STORYBOOK_PORT)

TEST_DIR_BASE               = ./tests
TEST_DIR_APOLLO             = $(TEST_DIR_BASE)/apollo-server
TEST_DIR_E2E                = $(TEST_DIR_BASE)/e2e
TEST_DIR_A11Y_E2E           = $(TEST_DIR_E2E)/a11y
TEST_DIR_A11Y_UNIT          = $(TEST_DIR_BASE)/unit/a11y
TEST_DIR_VISUAL             = $(TEST_DIR_BASE)/visual

LHCI                        = $(BUNX) lhci autorun
LHCI_CONFIG_DESKTOP         = --config=./lighthouse/lighthouserc.desktop.js
LHCI_CONFIG_MOBILE          = --config=./lighthouse/lighthouserc.mobile.js
CHROMIUM_BIN_PATH           = /usr/bin/chromium-browser
# Alpine 3.21 package pins (verified 2026-01-05); update when base image bumps
CHROMIUM_APK_PACKAGES       = chromium=136.0.7103.113-r0 font-freefont=20120503-r4 freetype=2.13.3-r0 harfbuzz=9.0.0-r1 nss=3.109-r0
# The prod image runs on serve-base (Alpine 3.24), not the dev image's Node Alpine 3.21 base, so the
# Lighthouse DIND install into it needs that branch's versions.
PROD_CHROMIUM_APK_PACKAGES  = chromium=156.0.8078.79-r0 font-freefont=20120503-r4 freetype=2.14.3-r0 harfbuzz=13.2.1-r0 nss=3.133-r0 npm=11.12.1-r0
# Evaluate once: recursive shell variables interact with the global export above.
LHCI_DIND_CLI_VERSION       := $(shell sed -n 's/^[[:space:]]*"@lhci\/cli": \["@lhci\/cli@\([^"]*\)".*/\1/p' bun.lock | head -n 1)
DOTENV_EXPAND_DIND_VERSION  := $(shell sed -n 's/^[[:space:]]*"dotenv-expand": \["dotenv-expand@\([^"]*\)".*/\1/p' bun.lock | head -n 1)
DOTENV_DIND_VERSION         := $(shell sed -n 's/^[[:space:]]*"dotenv": \["dotenv@\([^"]*\)".*/\1/p' bun.lock | head -n 1)
LHCI_CHROME_FLAGS           ?= --no-sandbox --disable-dev-shm-usage --disable-gpu --headless=new
LHCI_PRELOADED_AUTH_TOKEN   ?= lighthouse-preloaded-auth-token
LHCI_CHROME_PATH_ARG        = --collect.chromePath=$(CHROMIUM_BIN_PATH)
LHCI_CHROME_FLAGS_ARG       = --collect.settings.chromeFlags="$(LHCI_CHROME_FLAGS)"
LHCI_DESKTOP           		= $(LHCI) $(LHCI_CONFIG_DESKTOP) $(LHCI_CHROME_PATH_ARG) $(LHCI_CHROME_FLAGS_ARG)
LHCI_MOBILE            		= $(LHCI) $(LHCI_CONFIG_MOBILE) $(LHCI_CHROME_PATH_ARG) $(LHCI_CHROME_FLAGS_ARG)

DOCKER_COMPOSE_TEST_FILE    = -f docker-compose.test.yml
DOCKER_COMPOSE_DEV_FILE     = -f docker-compose.yml
COMMON_HEALTHCHECKS_FILE    = -f common-healthchecks.yml
EXEC_DEV_TTYLESS            = $(DOCKER_COMPOSE) exec -T dev
EXEC_DEV_TTY                = $(DOCKER_COMPOSE) exec dev

PLAYWRIGHT_DOCKER_CMD       = $(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) exec playwright
PLAYWRIGHT_TEST             = $(PLAYWRIGHT_DOCKER_CMD) sh -c

# Scheduled flake audit (#186). PLAYWRIGHT_DOCKER_CMD runs the suites through
# `docker compose exec`, so the host environment never crosses the container boundary --
# these have to be injected explicitly, the same reason PLAYWRIGHT_DEV_MODE is passed through
# `env` on the ENV=dev branch. Only the *-flake-audit targets reference them, so the required
# PR lanes keep their zero-retry, html-reporter-only behaviour.
PLAYWRIGHT_JSON_REPORT      ?= reports/playwright/report.json
PLAYWRIGHT_HTML_REPORT      ?= reports/playwright/html
PLAYWRIGHT_OUTPUT_DIR       ?= reports/playwright/output
PLAYWRIGHT_FLAKE_RETRIES    ?= 2
PLAYWRIGHT_FAIL_ON_FLAKY    ?= 1
FLAKE_BUDGET                ?= 0
PLAYWRIGHT_FLAKE_ENV        = -e PLAYWRIGHT_JSON_REPORT=$(PLAYWRIGHT_JSON_REPORT) \
                              -e PLAYWRIGHT_HTML_REPORT=$(PLAYWRIGHT_HTML_REPORT) \
                              -e PLAYWRIGHT_OUTPUT_DIR=$(PLAYWRIGHT_OUTPUT_DIR) \
                              -e PLAYWRIGHT_FLAKE_RETRIES=$(PLAYWRIGHT_FLAKE_RETRIES) \
                              -e PLAYWRIGHT_FAIL_ON_FLAKY=$(PLAYWRIGHT_FAIL_ON_FLAKY)
PLAYWRIGHT_AUDIT_CMD        = $(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) exec $(PLAYWRIGHT_FLAKE_ENV) playwright sh -c

MEMLEAK_SERVICE             = memory-leak
DOCKER_COMPOSE_MEMLEAK_FILE = -f docker-compose.memory-leak.yml
DOCKER_COMPOSE_LOCAL_STACK_FILE = -f docker-compose.local-stack.yml
MEMLEAK_BASE_PATH           = ./tests/memory-leak
MEMLEAK_RESULTS_DIR         = $(MEMLEAK_BASE_PATH)/results
MEMLEAK_TEST_SCRIPT         = $(MEMLEAK_BASE_PATH)/run-memlab-tests.js
MEMLEAK_REPORTS_DIR         ?= memory-leak-logs
MEMLEAK_COMPOSE             = $(DOCKER_COMPOSE) -p memleak $(DOCKER_COMPOSE_MEMLEAK_FILE)

MEMLEAK_REMOVE_RESULTS		= rm -rf $(MEMLEAK_RESULTS_DIR)
MEMLEAK_SETUP 				= \
								echo "🧪 Starting memory leak test environment..."; \
								$(MEMLEAK_COMPOSE) up -d --build
MEMLEAK_RUN_TESTS			= \
								echo "🚀 Running memory leak tests..."; \
								bash -o pipefail -c '$(MEMLEAK_COMPOSE) exec -T $(MEMLEAK_SERVICE) \
								node $(MEMLEAK_TEST_SCRIPT) 2>&1 | \
								tee "$(MEMLEAK_REPORTS_DIR)/test-execution.log"; exit $${PIPESTATUS[0]}'
MEMLEAK_RUN_CLEANUP			= \
								echo "🧹 Cleaning up memory leak test containers..."; \
								$(MEMLEAK_COMPOSE) down --remove-orphans
# Diagnostics are best-effort; never replace the original test/setup failure.
# Copy while the container exists, then tear down on both success and failure.
MEMLEAK_FINALIZE            = \
	status=$$?; trap - EXIT; set +e; \
	$(MEMLEAK_COMPOSE) cp "$(MEMLEAK_SERVICE):/app/$(MEMLEAK_RESULTS_DIR)/." \
		"$(MEMLEAK_REPORTS_DIR)/"; \
	$(MEMLEAK_COMPOSE) logs --no-color $(MEMLEAK_SERVICE) \
		> "$(MEMLEAK_REPORTS_DIR)/container.log" 2>&1; \
	$(MEMLEAK_RUN_CLEANUP); cleanup_status=$$?; \
	if [ "$$status" -eq 0 ]; then status=$$cleanup_status; fi; \
	exit "$$status"
MEMLEAK_RUN_DOCKER			= \
								set -e; \
								trap '$(MEMLEAK_FINALIZE)' EXIT; \
								trap 'exit 130' INT; trap 'exit 143' TERM; \
								mkdir -p "$(MEMLEAK_REPORTS_DIR)"; \
								$(MEMLEAK_REMOVE_RESULTS); \
								$(MEMLEAK_SETUP); \
								$(MEMLEAK_RUN_TESTS)

K6_TEST_SCRIPT              ?= /loadTests/homepage.js
K6_RESULTS_FILE             ?= /loadTests/results/homepage.html
K6_SIGNUP_SCRIPT            ?= /loadTests/signup.js
K6_SIGNUP_RESULTS_FILE		?= /loadTests/results/signup.html
K6_ERROR_PAGES_SCRIPT       ?= /loadTests/error-pages.js
K6_ERROR_PAGES_RESULTS_FILE ?= /loadTests/results/error-pages.html
K6_PASSWORD_RECOVERY_SCRIPT ?= /loadTests/password-recovery.js
K6_PASSWORD_RECOVERY_RESULTS_FILE ?= /loadTests/results/password-recovery.html
K6                          = $(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) --profile load run --rm k6
K6_RUN_COMMAND              = $(K6) run --summary-trend-stats="avg,min,med,max,p(95),p(99)"
LOAD_TESTS_RUN              = $(K6_RUN_COMMAND) --out "web-dashboard=period=1s&export=$(K6_RESULTS_FILE)" $(K6_TEST_SCRIPT)
LOAD_TESTS_RUN_SIGNUP       = \
	@echo "🧪 Running comprehensive signup load tests (positive, negative, rate limit)..." && \
	$(K6_RUN_COMMAND) --out "web-dashboard=period=1s&export=$(K6_SIGNUP_RESULTS_FILE)" $(K6_SIGNUP_SCRIPT) && \
	echo "✅ All signup tests completed successfully!"
LOAD_TESTS_RUN_ERROR_PAGES  = $(K6_RUN_COMMAND) --out "web-dashboard=period=1s&export=$(K6_ERROR_PAGES_RESULTS_FILE)" $(K6_ERROR_PAGES_SCRIPT)
LOAD_TESTS_RUN_PASSWORD_RECOVERY = $(K6_RUN_COMMAND) --out "web-dashboard=period=1s&export=$(K6_PASSWORD_RECOVERY_RESULTS_FILE)" $(K6_PASSWORD_RECOVERY_SCRIPT)

UI_FLAGS                    = --ui-port=$(PLAYWRIGHT_TEST_PORT) --ui-host=$(UI_HOST)
UI_MODE_URL                 = http://$(WEBSITE_DOMAIN):$(PLAYWRIGHT_TEST_PORT)

WEBSITE_DOMAIN              ?= localhost
DEV_PORT                    ?= 3000
PROD_PORT                   ?= 3001
MOCKOON_PORT                ?= 8080
PLAYWRIGHT_TEST_PORT        ?= 9324
PLAYWRIGHT_TRACE_PORT       ?= 9323
UI_HOST                     ?= 0.0.0.0
INSTALL_CHROMIUM            ?= false
INSTALL_PLAYWRIGHT_BROWSERS ?= false
FILE                        ?=
ENV                         ?= prod
DEBUG                       ?=

MD_LINT_ARGS                = -i CHANGELOG.md -i "test-results/**/*.md" -i "playwright-report/data/**/*.md" "**/*.md"
PRETTIER_FILE_GLOB          = "**/*.{js,jsx,ts,tsx,mts,mjs,json,css,scss,md,yml,yaml}"
PRETTIER_CMD                = $(BUNX) prettier $(PRETTIER_FILE_GLOB) --write --ignore-path .prettierignore
PRETTIER_CHECK_CMD          = $(BUNX) prettier $(PRETTIER_FILE_GLOB) --check --ignore-path .prettierignore
QLTY_FMT                    = qlty fmt --all --trigger agent --no-progress
# Conventional-commit gate (issue #184). The strict config is the contract for every human
# header; the bot config drops only the task-number rule, and applies only where the GitHub
# author identity is a bot.
COMMITLINT_CONFIG           = commitlint.config.js
COMMITLINT_BOT_CONFIG       = commitlint.bot.config.js
COMMITLINT_CMD              = $(BUNX) commitlint --verbose
COMMIT_RANGE_FROM           ?=
COMMIT_RANGE_TO             ?= HEAD
# ShellCheck gate over the CI gate shell scripts (issue #163). Digest-pinned like the
# other CI images; lints the standalone scripts, git hooks, and the Bats shared helper.
SHELLCHECK_IMAGE            = koalaman/shellcheck:v0.10.0@sha256:2097951f02e735b613f4a34de20c40f937a6c8f18ecb170612c88c34517221fb
SHELL_LINT_PATHS            = scripts/*.sh scripts/ci/*.sh scripts/docker/*.sh .husky/pre-commit .husky/commit-msg tests/bats/*.bash
# actionlint gate for the GitHub Actions workflows (issue #162). Digest-pinned like the
# other CI images; shellcheck is disabled (-shellcheck=) so the gate stays zero-noise
# pure-correctness (expressions, contexts, needs graphs, event names). run: scripts are
# covered by the separate ShellCheck gate over standalone scripts (lint-shell).
ACTIONLINT_IMAGE            = rhysd/actionlint:1.7.7@sha256:887a259a5a534f3c4f36cb02dca341673c6089431057242cdc931e9f133147e9
# zizmor workflow-security gate (issue #174). Digest-pinned like the other CI images.
# actionlint answers "is this workflow correct?"; zizmor answers "is it safe?" — mutable
# action refs, widened permissions, pwn-requests, template injection, credential
# persistence. Offline audits only: no token, deterministic, and still severity-medium
# accurate (the archived-action detections below were found with --no-online-audits).
# Pinned exactly: a new zizmor minor adds audits and would redden unrelated PRs.
#
# --persona pedantic is load-bearing, not decoration: at the default persona
# excessive-permissions does not fire on a workflow-level `permissions: write-all` in a
# single-job workflow, so #174's own seeded-defect example would merge green. Measured on
# an isolated fixture: default persona exits 0, pedantic reports it as high and exits 14.
# Pedantic keeps this repository green (its extra audits are informational/low, filtered by
# --min-severity medium). The stricter `auditor` persona is not adopted: it adds four
# pre-existing medium secrets-outside-env findings whose fix (moving release, Codecov, and
# Sentry jobs behind GitHub Environments) is a separate decision.
ZIZMOR_IMAGE                = ghcr.io/zizmorcore/zizmor:1.28.0@sha256:8e6b3e4fb74d1aa5d23e83ea369f386c66eced0d1fb944d32cd8b2aac100b00d
ZIZMOR_ARGS                 = --no-online-audits --min-severity medium --persona pedantic --format plain
TRIVY_IMAGE                 = aquasec/trivy:0.74.0@sha256:62b1e65e8869bc4b4c6aa4fa2b21595256c7c2f6018a9d9ad61caf87187c1969
TRIVY_CACHE_DIR             ?= $(CURDIR)/.trivy-cache
TRIVY_SEVERITY              = HIGH,CRITICAL
TRIVY_ARGS                  = --scanners vuln --severity $(TRIVY_SEVERITY) --ignore-unfixed --no-progress
TRIVY_RUN                   = docker run --rm --user "$$(id -u):$$(id -g)" -e TRIVY_CACHE_DIR=/cache -v "$(TRIVY_CACHE_DIR):/cache" -v "$(CURDIR):/repo:ro" -w /repo
SCAN_IMAGE_TAG              = crm-scan-probe
SCAN_IMAGE_TAR              = .scan-image.tar
SBOM_DIR                    = ./sbom
GITLEAKS_IMAGE              = ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f
GITLEAKS_ARGS               = git --redact --no-banner --exit-code 1 --config .gitleaks.toml
DEPENDENCY_AUDIT_SCRIPT     = scripts/ci/report-dependency-audit.sh
SECRET_SCAN_CONTROL_SCRIPT  = scripts/ci/assert-secret-scan-detects.sh
# Release train (issue #138). The tarball and image both read the version the changelog action
# just wrote to package.json, so the release, the asset and the image tag cannot disagree.
RELEASE_VERSION_SCRIPT      = scripts/ci/check-release-version.sh
RELEASE_HEALTH_SCRIPT       = scripts/ci/check-release-health.sh
RELEASE_PUSH_SCRIPT         = scripts/ci/push-release-image.sh
RELEASE_VERSION             = $(shell node -pe 'require("./package.json").version')
RELEASE_IMAGE               = ghcr.io/vilnacrm-org/crm
RELEASE_DIR                 = ./release
RELEASE_TARBALL             = $(RELEASE_DIR)/crm-dist-$(RELEASE_VERSION).tar.gz
RELEASE_DIGEST_FILE         = $(RELEASE_DIR)/image-digest
RELEASE_GIT_SHA             = $(shell git rev-parse --short=12 HEAD)
# Locale-parity gate (issue #151). Pure Node over the working tree, so it runs on the host
# like lint-lockfile and check-env-sync instead of inside the dev container.
I18N_PARITY_SCRIPT          = scripts/ci/check-i18n-parity.mjs
# Browser security-header baseline (issue #113). config/security-headers.json is the single
# source of truth: the generator renders serve.json from it (in the dev container, where the
# dotenv parser that expands the build-time API origins lives), lint-security-headers fails
# when serve.json drifts, and check-security-headers boots the deployable image twice — the
# committed baseline, then with APP_CONFIG_* overrides that must surface in connect-src.
SERVE_CONFIG_GENERATOR      = scripts/generate-serve-config.js
SECURITY_HEADERS_GATE_SCRIPT = scripts/ci/check-security-headers.mjs
SECURITY_HEADERS_GATE_RUNNER = scripts/ci/check-security-headers.sh
SECURITY_HEADERS_PROBE_IMAGE = crm-security-headers-probe
SECURITY_HEADERS_PROBE_PORT ?= 3011

JEST_FLAGS                  = --maxWorkers=2 --logHeapUsage
BATS_FORMATTER              ?= pretty

# Module / feature scaffolding (issue #108). The allowed folder sets the generator emits
# are single-sourced with .dependency-cruiser.js in config/module-shape.json; verify-scaffold
# proves a freshly generated module still clears every static gate.
PLOP                        = $(BUNX) plop
SCAFFOLD_OWNER_DEFAULT      = $(shell awk '$$1 == "*" { print $$2; exit }' .github/CODEOWNERS 2>/dev/null)
SCAFFOLD_VERIFY_TARGETS     ?= lint-deps lint-tsc lint-eslint lint-dup lint-md lint-docs lint-prettier lint-metrics

NETWORK_NAME                = crm-network

BUN                         = $(EXEC_DEV_TTYLESS) bun
BUNX                        = $(BUN) x
BUN_DIND                    = bun
BUNX_DIND                   = $(BUN_DIND) x
EXEC_CMD                    = $(EXEC_DEV_TTYLESS)
DEV_CMD                     = $(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) up -d --build dev mockoon apollo mailpit && make wait-for-dev && make wait-for-mockoon && make wait-for-apollo
BUILD_CMD                   = $(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm dev $(RSBUILD_BUILD)
CI_SETUP_SERVICES           = dev mockoon
CI_SETUP_UP_FLAGS           = -d --no-recreate
ifneq ($(filter 1 true TRUE,$(CI)),)
CI_SETUP_UP_FLAGS           = -d --build
endif
CI_SETUP_CMD                = $(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) up $(CI_SETUP_UP_FLAGS) $(CI_SETUP_SERVICES) && make wait-for-dev && make wait-for-mockoon
CI_LINT_TARGETS             = check-env-sync check-browser-support lint-eslint lint-tsc lint-md lint-docs lint-deps lint-dup lint-metrics lint-prettier lint-shell lint-actionlint lint-compose lint-lockfile lint-licenses lint-ui-toolkit lint-i18n lint-security-headers
CI_LINT_RUNNER              = ./scripts/ci/run-parallel-lint.sh
CI_TEST_TARGETS             = ci-test-unit-client ci-test-unit-server ci-test-integration
CI_TEST_PROD_TARGETS        = ci-test-e2e ci-test-visual ci-test-memory-leak ci-test-load ci-test-lighthouse-desktop ci-test-lighthouse-mobile
CI_TEST_RUNNER              = ./scripts/ci/run-parallel-tests.sh
CI_TESTS                    = $(EXEC_DEV_TTYLESS) env
PROD_START_SERVICES         = prod mockoon playwright

STRYKER_CMD                 = make start && $(BUNX) stryker run
STRYKER_CMD_DIND            = $(BUNX_DIND) stryker run
UNIT_TESTS                  = $(MAKE) ensure-dev && $(EXEC_DEV_TTYLESS) env

MUTATION_SHARD_TOTAL        ?= 1
MUTATION_SHARD_INDEX        ?= 0
MUTATION_REPORTS_DIR         = reports/mutation
MUTATION_INCREMENTAL        ?=
STRYKER_INCREMENTAL_FLAG     = $(if $(filter 1 true,$(MUTATION_INCREMENTAL)),--incremental,)

STORYBOOK_BUILD             = $(BUNX) storybook build
STORYBOOK_STATIC_DIR        = storybook-static
STORYBOOK_PAGES_BASE        = /crm/
STORYBOOK_STATIC_CHECK      = $(EXEC_DEV_TTYLESS) node scripts/ci/check-storybook-static.mjs $(STORYBOOK_STATIC_DIR) $(STORYBOOK_PAGES_BASE)
STORYBOOK_START             = $(STORYBOOK_CMD) --host 0.0.0.0 --no-open

MARKDOWNLINT_BIN            = $(BUNX) markdownlint
MARKDOWNLINT_BIN_DIND       = $(BUNX_DIND) markdownlint

RCA_VERSION                 = 0.0.25
RCA_SCOPE                   = src/
RCA_EXCLUDES                = **/node_modules/** **/dist/** **/coverage/** **/.storybook/** **/tests/** **/api/generated/**
METRICS_POLICY_PATH         = config/metrics-policy.json
RCA_BIN                     = ./bin/rust-code-analysis-cli

RUN_MEMLAB                  = $(MEMLEAK_RUN_DOCKER)

.DEFAULT_GOAL               = help
# .RECIPEPREFIX not overridden; keep default TAB
.PHONY: $(filter-out node_modules,$(MAKECMDGOALS))
.PHONY: clean lint lint-dup lint-metrics lint-metrics-run check-env-sync check-browser-support env-bootstrap
.PHONY: lint-eslint lint-tsc lint-md lint-deps lint-prettier lint-shell lint-actionlint lint-zizmor lint-compose lint-lockfile lint-licenses lint-ui-toolkit update-ui-toolkit
.PHONY: lint-docs lint-adr lint-doc-coverage lint-doc-references lint-doc-links check-adr-drift
.PHONY: lint-i18n i18n-generate
.PHONY: lint-security-headers security-headers-generate check-security-headers
.PHONY: storybook check-storybook-static
.PHONY: all test
.PHONY: lint-commit-message lint-commit-bot-message lint-commit-range
.PHONY: scan-secrets scan-dependencies scan-image sbom report-dependency-audit
.PHONY: check-release-version check-release-health release-tarball publish-image
.PHONY: test-a11y test-a11y-unit test-a11y-e2e
all: help
test: test-unit-all

RUN_VISUAL                  = $(PLAYWRIGHT_TEST) "$(PLAYWRIGHT_BIN) test $(TEST_DIR_VISUAL)"
RUN_E2E                     = $(PLAYWRIGHT_TEST) "$(PLAYWRIGHT_BIN) test $(TEST_DIR_E2E)"
RUN_A11Y_E2E                = $(PLAYWRIGHT_TEST) "$(PLAYWRIGHT_BIN) test $(TEST_DIR_A11Y_E2E)"
RUN_E2E_AUDIT               = $(PLAYWRIGHT_AUDIT_CMD) "$(PLAYWRIGHT_BIN) test $(TEST_DIR_E2E)"
RUN_VISUAL_AUDIT            = $(PLAYWRIGHT_AUDIT_CMD) "$(PLAYWRIGHT_BIN) test $(TEST_DIR_VISUAL)"
PLAYWRIGHT_TEST_CMD         = $(PLAYWRIGHT_DOCKER_CMD) $(PLAYWRIGHT_BIN) test
PLAYWRIGHT_DEV_TEST         = $(EXEC_DEV_TTYLESS) env PLAYWRIGHT_DEV_MODE=1 bun x playwright test
RUN_E2E_DEV                 = $(PLAYWRIGHT_DEV_TEST) "$(TEST_DIR_E2E)"
RUN_VISUAL_DEV              = $(PLAYWRIGHT_DEV_TEST) "$(TEST_DIR_VISUAL)"

# Playwright targets default to the production build in the playwright container (ENV=prod).
# Pass ENV=dev to run the same target inside the dev container (dev server + system Chromium).
ifeq ($(ENV),dev)
PLAYWRIGHT_PREREQS          = ensure-dev wait-for-dev wait-for-mockoon require-playwright-browsers
else
PLAYWRIGHT_PREREQS          = start-prod
endif


help:
	@printf "\033[33mUsage:\033[0m make [target] [arg=\"val\"...]\n"
	@printf "\033[33mTargets:\033[0m\n"
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' Makefile | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[32m%-20s\033[0m %s\n", $$1, $$2}'

start: create-network ## Start the frontend dev server and Mockoon API mock
	$(DEV_CMD)

start-dev: create-network ## Build and start only the dev service (no mockoon/apollo, no readiness wait) for container-exec jobs like mutation sharding
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) up -d --build dev

ci-setup: create-network ## Prepare the shared dev environment for CI-oriented checks
	$(CI_SETUP_CMD)

ci-lint: ## Run the CI lint phase with grouped target output
	$(CI_LINT_RUNNER) $(CI_LINT_TARGETS)

ci-test: ## Run the CI dev-side test phase (unit, integration) against the prepared dev environment
	$(CI_TEST_RUNNER) $(CI_TEST_TARGETS)

ci-mutation: ## Run mutation testing in isolation after the parallel dev-side tests (heavy; not parallelized)
	make ci-test-mutation

ci-prod-setup: ## Prepare the prod + Chromium environment for prod-side CI tests
	make ensure-chromium
	make start-prod

ci-test-prod: ## Run the CI prod-side test phase (e2e, visual, memory-leak, load, lighthouse) sequentially
	make ci-test-e2e
	make ci-test-visual
	make ci-test-memory-leak
	make ci-test-load
	make ci-test-lighthouse-desktop
	make ci-test-lighthouse-mobile

ci: ## Run the full local CI flow: setup, lint, dev tests, mutation, prod setup, prod tests
	make ci-setup
	make ci-lint
	make check-auth-seed-gate
	make ci-test
	make ci-mutation
	make ci-prod-setup
	make ci-test-prod

# What must pass before the cluster image is published (publish.yml, issue #417). It is `make ci`
# without mutation testing and without the suites that need the prod stack: the nightly run and every
# pull request that is ready run those in workflows of their own, and a push to main would wait for hours here.
ci-publish-gate: ## Run every check that must pass before the cluster image is published (issue #417)
	make ci-setup
	make ci-lint
	make check-auth-seed-gate
	make ci-test

ensure-dev: ## Start dev only when it is not already running
	@if $(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) ps --status running --services | grep -qx dev; then \
		echo "✅ Dev service is already running."; \
	else \
		$(MAKE) start; \
	fi

WAIT_FOR_DEV_MAX_TRIES     ?= 150
WAIT_FOR_DEV_SLEEP         ?= 2

wait-for-dev: ## Wait for the dev service to be ready on port $(DEV_PORT).
	@echo "Waiting for dev service to be ready on http://$(WEBSITE_DOMAIN):$(DEV_PORT)..."
	@i=0; \
	while [ $$i -lt $(WAIT_FOR_DEV_MAX_TRIES) ]; do \
		if curl -fsS http://$(WEBSITE_DOMAIN):$(DEV_PORT) > /dev/null 2>&1; then \
			printf '\n✅ Dev service is up and running!\n'; \
			exit 0; \
		fi; \
		printf "."; \
		sleep $(WAIT_FOR_DEV_SLEEP); \
		i=$$((i+1)); \
	done; \
	printf '\n❌ Timed out waiting for dev service\n'; \
	$(DOCKER_COMPOSE) logs --tail=50 dev || true; \
	exit 1

WAIT_FOR_MOCKOON_MAX_TRIES ?= 60
WAIT_FOR_MOCKOON_SLEEP     ?= 1

wait-for-mockoon: ## Wait for the Mockoon API mock to be ready on port $(MOCKOON_PORT).
	@echo "Waiting for Mockoon API mock to be ready on http://$(WEBSITE_DOMAIN):$(MOCKOON_PORT)/api/users..."
	@i=0; \
	while [ $$i -lt $(WAIT_FOR_MOCKOON_MAX_TRIES) ]; do \
		if curl -fsS http://$(WEBSITE_DOMAIN):$(MOCKOON_PORT)/api/users > /dev/null 2>&1; then \
			printf '\n✅ Mockoon API mock is ready!\n'; \
			exit 0; \
		fi; \
		printf "."; \
		sleep $(WAIT_FOR_MOCKOON_SLEEP); \
		i=$$((i+1)); \
	done; \
	printf '\n❌ Mockoon API mock failed to become ready on http://$(WEBSITE_DOMAIN):$(MOCKOON_PORT)/api/users\n'; \
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) logs --tail=50 mockoon || true; \
	exit 1

WAIT_FOR_APOLLO_MAX_TRIES ?= 60
WAIT_FOR_APOLLO_SLEEP     ?= 1

wait-for-apollo: ## Wait for the Apollo GraphQL server to be ready on port $(GRAPHQL_PORT).
	@echo "Waiting for Apollo server to be ready on http://$(WEBSITE_DOMAIN):$(GRAPHQL_PORT)/$(GRAPHQL_API_PATH)..."
	@i=0; \
	while [ $$i -lt $(WAIT_FOR_APOLLO_MAX_TRIES) ]; do \
		if curl -fsS -H 'Content-Type: application/json' --data '{"query":"{__typename}"}' http://$(WEBSITE_DOMAIN):$(GRAPHQL_PORT)/$(GRAPHQL_API_PATH) > /dev/null 2>&1; then \
			printf '\n✅ Apollo server is ready!\n'; \
			exit 0; \
		fi; \
		printf "."; \
		sleep $(WAIT_FOR_APOLLO_SLEEP); \
		i=$$((i+1)); \
	done; \
	printf '\n❌ Apollo server failed to become ready on http://$(WEBSITE_DOMAIN):$(GRAPHQL_PORT)/$(GRAPHQL_API_PATH)\n'; \
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) logs --tail=50 apollo || true; \
	exit 1

build: ## Build the dev container
ifeq ($(DIND), 1)
	docker build -t crm-dev -f Dockerfile --target base .
else
	$(BUILD_CMD)
endif

build-dev-chromium:
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) build --build-arg INSTALL_CHROMIUM=$(INSTALL_CHROMIUM) dev

ensure-chromium: ## Ensure Chromium is installed in the dev container for Lighthouse runs
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) up -d dev
	@$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) exec -T dev sh -lc '\
		if [ -x "$(CHROMIUM_BIN_PATH)" ]; then \
			echo "Chromium already installed: $$(chromium-browser --version)"; \
			exit 0; \
		fi; \
		echo "Installing Chromium for Lighthouse..."; \
		apk add --no-cache $(CHROMIUM_APK_PACKAGES); \
	'

build-analyze: ## Build production bundle with the analyzer; writes dist/bundle-report.html + dist/bundle-stats.json (ANALYZE=true)
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm -e ANALYZE=true dev $(RSBUILD_BUILD)

perf-budget: ## Build the production bundle and enforce the gzip byte budgets in config/performance-budget.json
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm dev sh -c '$(RSBUILD_BUILD) && node scripts/bundle-size-report.mjs --dir dist'

check-auth-seed-gate: create-network ## Scan built bundles so the preloaded-auth seed cannot ship
	@echo "🔒 [1/3] the artifacts that actually ship: docker --target production and --target serving"
	docker build -t $(AUTH_SEED_PROBE_IMAGE) -f Dockerfile --target production .
	@cid=$$(docker create $(AUTH_SEED_PROBE_IMAGE)); \
		trap 'docker rm "$$cid" >/dev/null 2>&1 || true' EXIT INT TERM; \
		rm -rf $(AUTH_SEED_PROBE_DIR) && \
		docker cp "$$cid":/app/dist $(AUTH_SEED_PROBE_DIR)
	docker build -t $(AUTH_SEED_PROBE_IMAGE)-serving -f Dockerfile --target serving .
	@cid=$$(docker create $(AUTH_SEED_PROBE_IMAGE)-serving); \
		trap 'docker rm "$$cid" >/dev/null 2>&1 || true' EXIT INT TERM; \
		docker cp "$$cid":/srv/crm/site $(AUTH_SEED_PROBE_DIR)/cluster
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm dev node $(AUTH_SEED_GATE_SCRIPT) --dir $(AUTH_SEED_PROBE_DIR) --expect absent --token $(AUTH_SEED_PROBE_TOKEN)
	@echo "🔒 [2/3] a source build with the token set but no opt-in must still strip it"
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm -e REACT_APP_LHCI_PRELOADED_AUTH_TOKEN=$(AUTH_SEED_PROBE_TOKEN) dev sh -c '$(RSBUILD_BUILD) && node $(AUTH_SEED_GATE_SCRIPT) --dir dist --expect absent --token $(AUTH_SEED_PROBE_TOKEN)'
	@echo "🔒 [3/3] positive control: an opted-in build must still carry the seam"
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm -e REACT_APP_LHCI_PRELOADED_AUTH_TOKEN=$(AUTH_SEED_PROBE_TOKEN) -e ENABLE_PRELOADED_AUTH_TOKEN_SEED=true dev sh -c '$(RSBUILD_BUILD) && node $(AUTH_SEED_GATE_SCRIPT) --dir dist --expect present --token $(AUTH_SEED_PROBE_TOKEN)'

build-image: ## Build the cluster image, the last stage of the Dockerfile, as $(SERVING_IMAGE) (issue #417)
	docker build -t $(SERVING_IMAGE) -f Dockerfile --build-arg COMMIT_SHA=$(shell git rev-parse HEAD) .

test-image: ## Run $(SERVING_IMAGE) as the cluster does and probe it (issue #417)
	bash $(SERVING_IMAGE_TEST_SCRIPT) $(SERVING_IMAGE)

test-image-e2e: ## Run the @deployed E2E specs and the flag relay slice on $(SERVING_IMAGE), run as the cluster does (issue #417)
	bash $(SERVING_IMAGE_E2E_SCRIPT) $(SERVING_IMAGE)

test-chart: ## Lint, unit-test and render deploy/chart and check it against the platform rules (host-only; issue #417)
	bash $(CHART_TEST_SCRIPT)

test-chart-scripts: ## Run the Bats suites of the chart, the deployed-site checks and the runbook on the host (issue #417)
	$(CHART_BATS) --formatter "$(BATS_FORMATTER)" $(CHART_BATS_SUITES)

check-deployed-site: ## Check once that a deployed site is whole, with GET and HEAD only (SITE_ENV=test|prod, SITE_URL, SITE_COMMIT, PREVIOUS_SITE_URL; issue #417)
	node $(DEPLOYED_SITE_SCRIPT) "$(SITE_URL)" --env "$(SITE_ENV)" --samples "$(SITE_SAMPLES)" $(if $(SITE_COMMIT),--commit "$(SITE_COMMIT)") $(if $(PREVIOUS_SITE_URL),--previous "$(PREVIOUS_SITE_URL)")

check-public-api: ## Check once that the CRM reaches its public API, with one refused sign-in and no account (SITE_ENV=test|prod, SITE_URL; docs/runbooks/public-api-launch.md; issue #417)
	node $(PUBLIC_API_SCRIPT) "$(SITE_URL)" --env "$(SITE_ENV)"

check-released-site: ## Wait until the site serves the commit of deploy/chart/release.yaml, then check it (issue #417)
	bash $(RELEASED_SITE_SCRIPT)

check-deployed-content: ## Run check-deployed-site on the deployed test site SITE_URL (docs/serving.md; issue #417)
	$(DEPLOYED_SUITE) content

check-deployed-content-prod-safe: ## The same with only what reads, for production too (issue #417)
	$(DEPLOYED_SUITE) content --prod-safe

test-deployed-e2e: ## Run the @deployed Playwright specs on the deployed test site SITE_URL (docs/serving.md; issue #417)
	$(DEPLOYED_SUITE) e2e

test-deployed-e2e-prod-safe: ## The same with only what reads, for production too (issue #417)
	$(DEPLOYED_SUITE) e2e --prod-safe

test-deployed-visual: ## Run the @deployed visual specs against the committed baselines on the deployed test site SITE_URL (docs/serving.md; issue #417)
	$(DEPLOYED_SUITE) visual

test-deployed-visual-prod-safe: ## The same with only what reads, for production too (issue #417)
	$(DEPLOYED_SUITE) visual --prod-safe

test-deployed-lighthouse-desktop: ## Run Lighthouse with the desktop floors on the deployed test site SITE_URL (docs/serving.md; issue #417)
	$(DEPLOYED_SUITE) lighthouse-desktop

test-deployed-lighthouse-desktop-prod-safe: ## The same with only what reads, for production too (issue #417)
	$(DEPLOYED_SUITE) lighthouse-desktop --prod-safe

test-deployed-lighthouse-mobile: ## Run Lighthouse with the mobile floors on the deployed test site SITE_URL (docs/serving.md; issue #417)
	$(DEPLOYED_SUITE) lighthouse-mobile

test-deployed-lighthouse-mobile-prod-safe: ## The same with only what reads, for production too (issue #417)
	$(DEPLOYED_SUITE) lighthouse-mobile --prod-safe

test-deployed-memory-leak: ## Run the Memlab scenarios that need no session on the deployed test site SITE_URL (docs/serving.md; issue #417)
	$(DEPLOYED_SUITE) memory-leak

test-deployed-memory-leak-prod-safe: ## The same with only what reads, for production too (issue #417)
	$(DEPLOYED_SUITE) memory-leak --prod-safe

test-deployed-load: ## Run the k6 smoke, GET only on the deployed test site SITE_URL (docs/serving.md; issue #417)
	$(DEPLOYED_SUITE) load

test-deployed-load-prod-safe: ## The same with only what reads, for production too (issue #417)
	$(DEPLOYED_SUITE) load --prod-safe

build-out: ## Build production artifacts to ./out directory (via Docker)
	@echo "🏗️ Building production Docker image for Rsbuild bundle..."
	docker build -t rsbuild-bundle -f Dockerfile --target production .
	@container_id=$$(docker create rsbuild-bundle) && \
	rm -rf ./out && \
	docker cp $$container_id:/app/dist ./out && \
	docker rm $$container_id && \
	echo "✅ Build artifacts extracted to ./out directory"

format: fmt-prettier fmt-qlty ## Run Prettier and Qlty formatting

fmt-prettier: ## This command executes Prettier formatting
	$(PRETTIER_CMD)

fmt-qlty: ## This command executes Qlty formatting
	$(QLTY_FMT)

lint-eslint: ## This command executes ESLint
	$(BUNX) eslint .

lint-tsc: ## Type-check the repository with bun check (ADR-003)
	$(BUN) check

lint-md: ## This command executes Markdown linter
	$(MARKDOWNLINT_BIN) $(MD_LINT_ARGS)

lint-deps: ## This command executes dependency-cruiser
	$(BUNX) depcruise --exclude '^\.stryker-tmp/|^src/api/generated/' .

lint-dup: ## Run the jscpd copy/paste duplication gate (thresholds in .jscpd.json)
	$(BUNX) jscpd

lint-prettier: ## Verify formatting with Prettier (check-only, never writes; shares PRETTIER_FILE_GLOB with fmt-prettier)
	$(PRETTIER_CHECK_CMD)

lint-shell: ## ShellCheck all repo gate shell scripts at --severity=warning (requires Docker, like lint-metrics)
	docker run --rm -v "$(CURDIR):/mnt" -w /mnt $(SHELLCHECK_IMAGE) \
		--severity=warning --external-sources $(SHELL_LINT_PATHS)

lint-actionlint: ## Lint the GitHub Actions workflows with actionlint (requires Docker, like lint-metrics)
	docker run --rm -v "$(CURDIR):/repo" -w /repo $(ACTIONLINT_IMAGE) -shellcheck=

# Standalone by design, not part of `make lint`: needing no dev container is what lets the
# `quick checks` job report in seconds and still report when the compose stack cannot start.
lint-zizmor: ## Audit the workflows for security regressions with zizmor (Docker; standalone)
	docker run --rm -v "$(CURDIR):/repo" -w /repo $(ZIZMOR_IMAGE) $(ZIZMOR_ARGS) .github/workflows/

scan-secrets: ## Scan the git history for committed secrets with gitleaks, then prove the scanner still detects one (Docker; standalone)
	docker run --rm -v "$(CURDIR):/repo:ro" -w /repo $(GITLEAKS_IMAGE) $(GITLEAKS_ARGS) .
	GITLEAKS_IMAGE=$(GITLEAKS_IMAGE) sh $(SECRET_SCAN_CONTROL_SCRIPT)

scan-dependencies: ## Fail on a fixable HIGH/CRITICAL CVE in the production dependency closure of bun.lock (Docker; standalone)
	mkdir -p "$(TRIVY_CACHE_DIR)"
	$(TRIVY_RUN) $(TRIVY_IMAGE) fs $(TRIVY_ARGS) --exit-code 1 bun.lock

scan-image: ## Build the production image and the cluster image and fail on a fixable HIGH/CRITICAL CVE in either (Docker; standalone)
	mkdir -p "$(TRIVY_CACHE_DIR)"
	docker build -t $(SCAN_IMAGE_TAG) -f Dockerfile --target production .
	docker save -o $(SCAN_IMAGE_TAR) $(SCAN_IMAGE_TAG)
	$(TRIVY_RUN) $(TRIVY_IMAGE) image $(TRIVY_ARGS) --exit-code 1 --input $(SCAN_IMAGE_TAR)
	docker build -t $(SCAN_IMAGE_TAG)-serving -f Dockerfile --target serving .
	docker save -o $(SCAN_IMAGE_TAR) $(SCAN_IMAGE_TAG)-serving
	$(TRIVY_RUN) $(TRIVY_IMAGE) image $(TRIVY_ARGS) --exit-code 1 --input $(SCAN_IMAGE_TAR)

sbom: ## Generate CycloneDX SBOMs for the production image and the lockfile into ./sbom (Docker; standalone)
	mkdir -p "$(TRIVY_CACHE_DIR)" "$(SBOM_DIR)"
	docker build -t $(SCAN_IMAGE_TAG) -f Dockerfile --target production .
	docker save -o $(SCAN_IMAGE_TAR) $(SCAN_IMAGE_TAG)
	$(TRIVY_RUN) $(TRIVY_IMAGE) image --scanners vuln --no-progress --format cyclonedx --input $(SCAN_IMAGE_TAR) > $(SBOM_DIR)/crm-image.cdx.json
	$(TRIVY_RUN) $(TRIVY_IMAGE) fs --scanners vuln --no-progress --format cyclonedx bun.lock > $(SBOM_DIR)/crm-dependencies.cdx.json

report-dependency-audit: ## Report every fixable HIGH/CRITICAL CVE in the full lockfile, dev tooling included, to one tracking issue (scheduled)
	mkdir -p "$(TRIVY_CACHE_DIR)"
	TRIVY_RUN='$(TRIVY_RUN)' TRIVY_IMAGE='$(TRIVY_IMAGE)' TRIVY_ARGS='$(TRIVY_ARGS)' sh $(DEPENDENCY_AUDIT_SCRIPT)

check-release-version: ## Fail before a release when package.json's version sits below an existing v* tag (issue #138)
	bash $(RELEASE_VERSION_SCRIPT) .

release-tarball: build-out ## Pack the production bundle into $(RELEASE_DIR) for the GitHub Release (issue #138)
	mkdir -p $(RELEASE_DIR)
	tar -czf $(RELEASE_TARBALL) -C ./out .
	@echo "✅ Release tarball written to $(RELEASE_TARBALL)"

publish-image: ## Build the production image, push it to GHCR under the package.json version and the commit, and record its digest (issues #138, #136)
	docker build -t $(RELEASE_IMAGE):$(RELEASE_VERSION) -t $(RELEASE_IMAGE):sha-$(RELEASE_GIT_SHA) -f Dockerfile --target production .
	RELEASE_DIGEST_FILE=$(RELEASE_DIGEST_FILE) sh $(RELEASE_PUSH_SCRIPT) $(RELEASE_IMAGE):$(RELEASE_VERSION) $(RELEASE_IMAGE):sha-$(RELEASE_GIT_SHA)

check-release-health: ## Report a stalled release train (failed release job, tag without release, missing tarball or image) to one tracking issue (scheduled)
	sh $(RELEASE_HEALTH_SCRIPT)

# Compose-file validation (issue #161). Prettier normalizes YAML but its bundled parser sets
# uniqueKeys: false, so it silently accepts a duplicate mapping key — the last-key-wins defect
# that can drop a healthcheck or environment block. Compose's own loader rejects it
# ("mapping key X already defined at line N"), so validating each file combination the repo
# actually starts closes that class for the compose surface with no new tool. actionlint
# already covers it for the workflows (syntax-check reports duplicated keys).
lint-compose: ## Validate every compose file combination the repo starts (issue #161)
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) config -q
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) config -q
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) $(DOCKER_COMPOSE_TEST_FILE) \
		$(COMMON_HEALTHCHECKS_FILE) config -q
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_MEMLEAK_FILE) config -q
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_LOCAL_STACK_FILE) config -q

lint-lockfile: ## Fail if bun.lock resolves any package outside the npm registry allowlist (issue #176)
	sh scripts/ci/check-lockfile-registries.sh

# License gate allowlist (issue #191). These are the SPDX operand ids the production tree is
# permitted to use; `scripts/ci/check-licenses.mjs` evaluates each dependency's license
# expression against them SEMANTICALLY via spdx-satisfies (so `(MIT OR Apache-2.0)` and
# `(MIT AND BSD-3-Clause)` are derived, not listed, and `(GPL-3.0 AND MIT)` is correctly
# rejected — a literal `--onlyAllow` list cannot do this). Remediation policy (mirrors the
# repo's root-cause-not-suppression rule): 1st replace the offending dependency; 2nd add its
# specific SPDX id here as a reviewed one-line diff. Never bypass the checker.
ALLOWED_LICENSES            = MIT;Apache-2.0;ISC;BSD-2-Clause;BSD-3-Clause;0BSD;CC-BY-4.0;CC0-1.0

lint-licenses: ## Fail on any production dependency whose license is outside the SPDX allowlist (issue #191)
	$(EXEC_DEV_TTYLESS) env ALLOWED_LICENSES='$(ALLOWED_LICENSES)' node scripts/ci/check-licenses.mjs

lint-ui-toolkit: ## Verify installed ui-toolkit bytes against the committed digests (issue #250)
	$(EXEC_DEV_TTYLESS) node scripts/ci/verify-ui-toolkit.mjs

update-ui-toolkit: ## Rewrite config/ui-toolkit-checksums.json (networked, issue #250)
	$(EXEC_DEV_TTYLESS) node scripts/ci/update-ui-toolkit.mjs

lint-i18n: ## Fail if locales lose key parity or src/i18n/localization.json is stale (issue #151)
	node $(I18N_PARITY_SCRIPT)

i18n-generate: ## Regenerate src/i18n/localization.json from the module i18n catalogs (issue #151)
	node $(I18N_PARITY_SCRIPT) --write

lint-security-headers: ## Fail if serve.json or config/serve.harness.json drifts from config/security-headers.json (issue #113)
	$(EXEC_DEV_TTYLESS) node $(SERVE_CONFIG_GENERATOR) --check

security-headers-generate: ## Regenerate the headers of serve.json and config/serve.harness.json from config/security-headers.json (issue #113)
	$(EXEC_DEV_TTYLESS) node $(SERVE_CONFIG_GENERATOR)

check-security-headers: ## Build the production image and assert the security-header baseline on its responses (issue #113)
	docker build -t $(SECURITY_HEADERS_PROBE_IMAGE) -f Dockerfile --target production .
	sh $(SECURITY_HEADERS_GATE_RUNNER)

.env:
	@if [ ! -f .env ] && [ -f .env.example ]; then \
		cp .env.example .env && printf 'bootstrapped .env from .env.example (issue #142); it is untracked, put local values there\n'; \
	fi

env-bootstrap: .env ## Copy the tracked .env.example to an untracked .env when it is missing; every `make` call does this implicitly (issue #142)
	@test -f .env && printf '.env present\n'

check-env-sync: ## Assert the local .env declares the same keys as the tracked .env.example and mirrors its contract pins (issues #112, #142)
	sh scripts/check-env-sync.sh

check-browser-support: ## Reconcile browserslist, the resolved floors, and the README matrix with config/browser-support.json (issue #153)
	$(BUN) scripts/ci/check-browser-support.ts

lint-docs: lint-adr lint-doc-coverage lint-doc-references lint-doc-links ## Documentation drift gates: ADR policy, module docs, command references, relative links (issue #122)

lint-adr: ## Validate ADR filenames, metadata, statuses, sections, index sync, and the template (issue #122)
	$(BUN) scripts/docs/lint-docs.ts adr

lint-doc-coverage: ## Fail when a module under src/modules/* ships no README (issue #122)
	$(BUN) scripts/docs/lint-docs.ts coverage

lint-doc-references: ## Fail when documentation references a make target or package script that does not exist (issue #122)
	$(BUN) scripts/docs/lint-docs.ts references

lint-doc-links: ## Fail when a relative documentation link or heading anchor does not resolve (issue #122)
	$(BUN) scripts/docs/lint-docs.ts links

# Diff-driven, so it needs the base branch and the pull-request context that only CI has.
# Deliberately outside `lint`: a local run has no PR body or labels to read the waiver from.
check-adr-drift: ## Fail a pull request that changes an architecturally significant surface without touching docs/adr (issue #122)
	$(BUN) scripts/docs/lint-docs.ts drift

lint-commit-message: ## Lint one commit message or squash header read from stdin (issue #184)
	$(COMMITLINT_CMD) --config $(COMMITLINT_CONFIG)

lint-commit-bot-message: ## Lint one bot-authored commit message read from stdin (issue #184)
	$(COMMITLINT_CMD) --config $(COMMITLINT_BOT_CONFIG)

lint-commit-range: ## Lint every commit in COMMIT_RANGE_FROM..COMMIT_RANGE_TO (issue #184)
	sh scripts/ci/lint-commit-range.sh "$(COMMIT_RANGE_FROM)" "$(COMMIT_RANGE_TO)"

lint-metrics: ## Run rust-code-analysis complexity gate (auto-installs binary if absent)
	@summary_path="$$GITHUB_STEP_SUMMARY"; \
	if [ -n "$$summary_path" ]; then \
		summary_dir=$$(dirname "$$summary_path"); \
		if { [ -e "$$summary_path" ] && [ ! -d "$$summary_path" ] && [ -w "$$summary_path" ]; } || { [ ! -e "$$summary_path" ] && [ -w "$$summary_dir" ]; }; then \
			: > "$$summary_path" 2>/dev/null || touch "$$summary_path"; \
			$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm \
				-e GITHUB_STEP_SUMMARY="$$summary_path" \
				-v "$$summary_path:$$summary_path" \
				rca make lint-metrics-run RCA_BIN=/usr/local/bin/rust-code-analysis-cli; \
		else \
			printf 'WARNING: GITHUB_STEP_SUMMARY is not writable, skipping summary mount: %s\n' "$$summary_path" >&2; \
			$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm \
				rca make lint-metrics-run RCA_BIN=/usr/local/bin/rust-code-analysis-cli; \
		fi; \
	else \
		$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm \
			rca make lint-metrics-run RCA_BIN=/usr/local/bin/rust-code-analysis-cli; \
	fi

# Direct-invoke target used by the rca container (always Linux) via make lint-metrics.
# The rca Docker image has rust-code-analysis-cli pre-installed; thresholds are read
# from METRICS_POLICY_PATH (config/metrics-policy.json).
lint-metrics-run:
	@RCA_BIN="$(RCA_BIN)" \
	RCA_VERSION="$(RCA_VERSION)" \
	RCA_SCOPE="$(RCA_SCOPE)" \
	RCA_EXCLUDES="$(RCA_EXCLUDES)" \
	METRICS_POLICY="$(METRICS_POLICY_PATH)" \
	sh scripts/lint-metrics.sh

new-module: ensure-dev ## Scaffold a compliant module + its first feature: make new-module name=orders [feature=order-list] [owner=@handle]
	@[ -n "$(name)" ] || { printf '❌ name= is required, e.g. make new-module name=orders\n' >&2; exit 1; }
	$(PLOP) module "$(name)" "$(or $(feature),$(name))" "$(or $(owner),$(SCAFFOLD_OWNER_DEFAULT))"

new-feature: ensure-dev ## Scaffold a compliant feature in an existing module: make new-feature module=orders feature=order-detail
	@[ -n "$(module)" ] || { printf '❌ module= is required, e.g. make new-feature module=orders feature=order-detail\n' >&2; exit 1; }
	@[ -n "$(feature)" ] || { printf '❌ feature= is required, e.g. make new-feature module=orders feature=order-detail\n' >&2; exit 1; }
	$(PLOP) feature "$(module)" "$(feature)"

verify-scaffold: ensure-dev ## Generate a throwaway module, run the static gates against it, then remove it (issue #108)
	SCAFFOLD_VERIFY_TARGETS="$(SCAFFOLD_VERIFY_TARGETS)" sh scripts/ci/verify-scaffold.sh

codegen: ensure-dev ## Regenerate typed API contract artifacts (src/api/generated) from the pinned upstream specs
	$(EXEC_DEV_TTYLESS) sh scripts/codegen.sh

# Both halves always run so one bump reports every unapproved break; either failing fails the target.
contract-diff: ## Fail an OPENAPI_SPEC_VERSION or GRAPHQL_SCHEMA_VERSION bump that introduces breaking changes (issues #177, #178)
	status=0; \
	sh scripts/ci/contract-diff.sh || status=1; \
	sh scripts/ci/graphql-contract-diff.sh || status=1; \
	exit $$status

check-contract-drift: ## Report when the pinned upstream contract versions fall behind user-service (issue #178)
	sh scripts/ci/check-contract-drift.sh

codegen-check: ensure-dev ## Reconcile contract versions and fail if generated API types are stale (CI gate)
	sh scripts/check-contract-versions.sh
	$(EXEC_DEV_TTYLESS) sh scripts/codegen.sh
	@git diff --exit-code -- src/api/generated \
		&& [ -z "$$(git ls-files --others --exclude-standard -- src/api/generated)" ] || { \
		printf '\nERROR: generated API types are out of date or untracked. Run `make codegen` and commit src/api/generated/.\n' >&2; \
		exit 1; \
	}

lint: check-env-sync check-browser-support lint-eslint lint-tsc lint-md lint-docs lint-deps lint-dup lint-metrics lint-prettier lint-shell lint-actionlint lint-compose lint-lockfile lint-licenses lint-ui-toolkit lint-i18n lint-security-headers ## Runs all linters: env-sync, browser-support, ESLint, TypeScript, Markdown, documentation drift, dependency-cruiser, jscpd duplication, rust-code-analysis metrics, Prettier formatting, ShellCheck, actionlint, compose validation, the bun.lock provenance gate, the dependency license-policy gate, the ui-toolkit digest gate, the i18n locale-parity gate, and the serve.json security-header drift gate.

# ESLint suppression inventory policy. Standalone during MVP: intentionally not
# wired into aggregate `lint` until the suppression baseline decision
# (specs/eslint-suppressions) explicitly changes that. Run it directly via
# `make lint-eslint-suppressions`; it stays independent of `make lint`. If a
# later baseline decision wires it into aggregate `lint`, add it to the `lint:`
# prerequisites and update tests/bats/eslint_suppressions.bats so both the
# standalone target and aggregate `lint` stay validated.
ESLINT_SUPPRESSION_PATTERN = eslint-(disable-next-line|disable-line|disable|enable)([^[:alnum:]_-]|$$)
ESLINT_SUPPRESSION_SCAN_PATHS = src tests scripts eslint.config.mjs
# Portable scan: grep -r companions --exclude-dir and --binary-files are GNU-only
# and fail on the BusyBox grep in the Alpine dev container. Use find for recursion
# and directory pruning, then grep the file list with only POSIX-portable flags.
ESLINT_SUPPRESSION_PRUNE_DIRS = .git node_modules dist coverage test-results \
	playwright-report storybook-static out specs docs
ESLINT_SUPPRESSION_GREP_ARGS = -HnEI

lint-eslint-suppressions: ## Report ESLint suppression directives with file/line output (standalone; not part of `make lint`)
	@scan_paths=""; \
	for scan_path in $(ESLINT_SUPPRESSION_SCAN_PATHS); do \
		if [ -e "$$scan_path" ]; then scan_paths="$$scan_paths $$scan_path"; fi; \
	done; \
	if [ -z "$$scan_paths" ]; then \
		echo "lint-eslint-suppressions: none of the scan paths exist: $(ESLINT_SUPPRESSION_SCAN_PATHS)" >&2; \
		exit 2; \
	fi; \
	prune_expr=""; \
	for prune_dir in $(ESLINT_SUPPRESSION_PRUNE_DIRS); do \
		prune_expr="$$prune_expr -type d -name $$prune_dir -prune -o"; \
	done; \
	scan_files=$$(find $$scan_paths $$prune_expr -type f -print); \
	find_status=$$?; \
	if [ "$$find_status" -ne 0 ]; then \
		exit "$$find_status"; \
	fi; \
	if [ -z "$$scan_files" ]; then \
		echo "No ESLint suppression directives found in:$$scan_paths"; \
		exit 0; \
	fi; \
	grep $(ESLINT_SUPPRESSION_GREP_ARGS) '$(ESLINT_SUPPRESSION_PATTERN)' $$scan_files; \
	grep_status=$$?; \
	if [ "$$grep_status" -eq 0 ]; then \
		echo "ESLint suppression directives found; fix the underlying issues instead of suppressing." >&2; \
		exit 1; \
	elif [ "$$grep_status" -eq 1 ]; then \
		echo "No ESLint suppression directives found in:$$scan_paths"; \
	else \
		exit "$$grep_status"; \
	fi

husky: ## One-time Husky setup to enable Git hooks (re-run after cloning or upgrading Husky)
	$(BUNX) husky

test-bats: create-network ## Run Bats coverage for Makefile shell flows and CI helper scripts inside Docker
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) run --rm dev sh -c 'bun install --frozen-lockfile && bun x bats --formatter "$(BATS_FORMATTER)" -r tests/bats'

storybook-start: ## Start Storybook UI and open in browser
	$(STORYBOOK_START)

storybook-build: ## Build Storybook UI.
	$(STORYBOOK_BUILD)

check-storybook-static: ## Fail if the Storybook build would 404 under the GitHub Pages sub-path (issue #310)
	$(STORYBOOK_STATIC_CHECK)

test-e2e: $(PLAYWRIGHT_PREREQS)  ## Run E2E tests (Playwright); ENV=dev runs in the dev container, FILE= one spec, DEBUG=1 opens the Inspector (dev only)
ifeq ($(ENV),dev)
	@if [ "$(DEBUG)" = "1" ]; then [ -n "$(FILE)" ] || { printf "❌ FILE= is required for DEBUG=1, e.g. make test-e2e ENV=dev DEBUG=1 FILE=tests/e2e/foo.spec.ts\n" >&2; exit 1; }; $(EXEC_DEV_TTY) env PLAYWRIGHT_DEV_MODE=1 PLAYWRIGHT_TRACE_PORT=$(PLAYWRIGHT_TRACE_PORT) bun x playwright test "$(FILE)" --debug; elif [ -n "$(FILE)" ]; then $(PLAYWRIGHT_DEV_TEST) "$(FILE)"; else $(RUN_E2E_DEV); fi
else
	$(RUN_E2E)
endif

test-e2e-ui: start-prod ## Start the production environment and run E2E tests with the UI available at $(UI_MODE_URL)
	@echo "🚀 Starting Playwright UI tests..."
	@echo "Test will be run on: $(UI_MODE_URL)"
	$(PLAYWRIGHT_TEST_CMD) $(TEST_DIR_E2E) $(UI_FLAGS)

test-visual: $(PLAYWRIGHT_PREREQS)  ## Run visual tests (Playwright); ENV=dev runs the dev-build smoke in the dev container, FILE= one spec
ifeq ($(ENV),dev)
	@if [ -n "$(FILE)" ]; then $(PLAYWRIGHT_DEV_TEST) "$(FILE)"; else $(RUN_VISUAL_DEV); fi
else
	$(RUN_VISUAL)
endif

test-visual-ui: start-prod ## Start the production environment and run visual tests with the UI available at $(UI_MODE_URL)
	@echo "🚀 Starting Playwright UI tests..."
	@echo "Test will be run on: $(UI_MODE_URL)"
	$(PLAYWRIGHT_TEST_CMD) $(TEST_DIR_VISUAL) $(UI_FLAGS)

test-visual-update: start-prod ## Update Playwright visual snapshots
	$(PLAYWRIGHT_TEST_CMD) $(TEST_DIR_VISUAL) --update-snapshots

# The report directory is created on the host first: the Playwright container writes as root,
# so a directory it creates would leave `make check-flakes` unable to add its summary beside
# the report. Creating it here keeps the directory owned by the invoking user.
test-e2e-flake-audit: start-prod ## Run the E2E suite with retries + the JSON reporter so flakes are recorded (issue #186)
	@mkdir -p $(dir $(PLAYWRIGHT_JSON_REPORT)) $(PLAYWRIGHT_HTML_REPORT) $(PLAYWRIGHT_OUTPUT_DIR)
	$(RUN_E2E_AUDIT)

test-visual-flake-audit: start-prod ## Run the visual suite with retries + the JSON reporter so flakes are recorded (issue #186)
	@mkdir -p $(dir $(PLAYWRIGHT_JSON_REPORT)) $(PLAYWRIGHT_HTML_REPORT) $(PLAYWRIGHT_OUTPUT_DIR)
	$(RUN_VISUAL_AUDIT)

check-flakes: ## Enforce FLAKE_BUDGET over the Playwright JSON report (issue #186)
	node scripts/ci/check-flakes.ts

print-flake-env: ## Print the flake-audit toggles as resolved inside the Playwright container (issue #186)
	$(PLAYWRIGHT_AUDIT_CMD) 'printf "flake audit env: retries=%s fail_on_flaky=%s report=%s html=%s output=%s\n" "$$PLAYWRIGHT_FLAKE_RETRIES" "$$PLAYWRIGHT_FAIL_ON_FLAKY" "$$PLAYWRIGHT_JSON_REPORT" "$$PLAYWRIGHT_HTML_REPORT" "$$PLAYWRIGHT_OUTPUT_DIR"'

check-e2e-route-coverage: ## Fail if any route in src/routes/route-paths.ts lacks a covering e2e/visual spec (issue #169)
	node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/ci/check-e2e-route-coverage.ts

require-playwright-browsers: ensure-dev
	@$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) exec -T dev sh -lc '[ -x "$(CHROMIUM_BIN_PATH)" ] || { printf "❌ Chromium is not installed in the dev container.\n   Run: make ensure-playwright-browsers\n" >&2; exit 1; }'

ensure-playwright-browsers: ensure-chromium ## Install Chromium for dev-mode Playwright (idempotent; system apk build)
	@echo "✅ Dev-mode Playwright uses the system Chromium at $(CHROMIUM_BIN_PATH)."

create-network: ## Create the external Docker network if it doesn't exist
	@docker network ls | grep -wq $(NETWORK_NAME) || docker network create $(NETWORK_NAME)

start-prod: create-network ## Build image and start container in production mode
	# Keep production-like workflows idempotent by reusing any already-running services.
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) $(DOCKER_COMPOSE_TEST_FILE) $(COMMON_HEALTHCHECKS_FILE) up -d --no-recreate $(PROD_START_SERVICES) && make wait-for-prod-health && make wait-for-mockoon

.PHONY: start-local-stack stop-local-stack
start-local-stack: ## Run the SPA against a real user-service at http://vilnacrm.localhost (host Node 24.8+ and Docker)
	./scripts/local-stack/start.sh

stop-local-stack: ## Stop the gateway, the sign-in mock and the dev server of the local stack
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_LOCAL_STACK_FILE) down

start-prod-clean: create-network ## Force rebuild and recreate all test containers
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) $(DOCKER_COMPOSE_TEST_FILE) $(COMMON_HEALTHCHECKS_FILE) up -d --force-recreate --build $(PROD_START_SERVICES) && make wait-for-prod-health && make wait-for-mockoon

wait-for-prod:
	@echo "Waiting for prod service on port $(PROD_PORT)..."
	@for i in $$(seq 1 60); do \
		# use Bun shim for consistency with other bun x invocations
		$(BUNX) wait-on http://$(WEBSITE_DOMAIN):$(PROD_PORT) > /dev/null 2>&1 && break; \
		printf "."; sleep 2; \
		[ $$i -eq 60 ] && echo "❌ Timed out waiting for prod service" && exit 1; \
	done; \
	printf '\n✅ Prod service is up and running!\n'

test-unit-all: test-unit-client test-unit-server ## This command executes unit tests for both client and server environments.

test-unit-client: ## Run all client-side unit tests using Jest (TEST_ENV=client)
	$(UNIT_TESTS) TEST_ENV=client $(JEST_CMD) $(JEST_FLAGS)

test-unit-server: ## Run server-side unit tests for Apollo using Jest (Node.js env, TEST_ENV=server, target: $(TEST_DIR_APOLLO))
	$(UNIT_TESTS) TEST_ENV=server $(JEST_CMD) $(JEST_FLAGS) $(TEST_DIR_APOLLO)

test-a11y: test-a11y-unit test-a11y-e2e ## Run the WCAG 2.1 AA accessibility gate: jest-axe over the UI components, then the Playwright route scans and keyboard contract (issue #118)

test-a11y-unit: ## Run the jest-axe component gate and the allowlist contract in the dev container (issue #118)
	$(UNIT_TESTS) TEST_ENV=client $(JEST_CMD) $(JEST_FLAGS) --coverage=false $(TEST_DIR_A11Y_UNIT)

test-a11y-e2e: start-prod ## Run the Playwright axe route scans and the keyboard contract against the production stack (issue #118)
	$(RUN_A11Y_E2E)

ci-test-unit-client: ## Run client-side unit tests assuming ci-setup already started the dev environment
	$(CI_TESTS) TEST_ENV=client $(JEST_CMD) $(JEST_FLAGS)

ci-test-unit-server: ## Run server-side unit tests assuming ci-setup already started the dev environment
	$(CI_TESTS) TEST_ENV=server $(JEST_CMD) $(JEST_FLAGS) $(TEST_DIR_APOLLO)

ci-test-integration: ## Run integration tests assuming ci-setup already started the dev environment
	$(CI_TESTS) TEST_ENV=integration $(JEST_CMD) $(JEST_FLAGS)

ci-test-mutation: ## Run mutation tests assuming ci-setup already started the dev environment
	$(BUNX) stryker run

ci-test-e2e: ## Run E2E tests assuming ci-prod-setup already started the prod environment
	$(RUN_E2E)

ci-test-visual: ## Run visual tests assuming ci-prod-setup already started the prod environment
	$(RUN_VISUAL)

ci-test-memory-leak: ## Run memory leak tests using the dedicated memlab compose stack
	$(RUN_MEMLAB)

ci-test-load: prepare-results-dir ## Run K6 load tests assuming ci-prod-setup already started the prod environment
	$(LOAD_TESTS_RUN)
	$(LOAD_TESTS_RUN_ERROR_PAGES)
	$(LOAD_TESTS_RUN_PASSWORD_RECOVERY)

ci-test-lighthouse-desktop: ## Run Lighthouse desktop audit assuming ci-prod-setup already started the prod environment
	$(LHCI_DESKTOP)

ci-test-lighthouse-mobile: ## Run Lighthouse mobile audit assuming ci-prod-setup already started the prod environment
	$(LHCI_MOBILE)

test-integration: ## Run integration tests using Jest
	$(UNIT_TESTS) TEST_ENV=integration $(JEST_CMD) $(JEST_FLAGS)

test-integration-watch: ## Run integration tests in watch mode
	$(UNIT_TESTS) TEST_ENV=integration $(JEST_CMD) --watch

test-memory-leak: start-prod ## This command executes memory leaks tests using Memlab library.
	$(RUN_MEMLAB)

test-mutation: ## Run mutation tests using Stryker after building the app
	$(STRYKER_CMD)

test-mutation-shard: ## Run mutation shard MUTATION_SHARD_INDEX of MUTATION_SHARD_TOTAL in the running dev container
	$(DOCKER_COMPOSE) exec -T -e MUTATION_SHARD_INDEX=$(MUTATION_SHARD_INDEX) -e MUTATION_SHARD_TOTAL=$(MUTATION_SHARD_TOTAL) dev bun x stryker run stryker.shard.config.mjs $(STRYKER_INCREMENTAL_FLAG)

merge-mutation-reports: ## Merge mutation shard reports and re-enforce the Stryker break gate in the running dev container
	$(DOCKER_COMPOSE) exec -T -e MUTATION_SHARD_TOTAL=$(MUTATION_SHARD_TOTAL) dev bun scripts/ci/merge-mutation-reports.ts

merge-mutation-baseline: ## Union the mutation shard reports into one incremental baseline in the running dev container
	$(DOCKER_COMPOSE) exec -T dev bun scripts/ci/merge-mutation-baseline.ts

slice-mutation-baseline: ## Write the incremental baseline slice for shard MUTATION_SHARD_INDEX in the running dev container
	$(DOCKER_COMPOSE) exec -T -e MUTATION_SHARD_INDEX=$(MUTATION_SHARD_INDEX) -e MUTATION_SHARD_TOTAL=$(MUTATION_SHARD_TOTAL) dev bun scripts/ci/slice-mutation-baseline.ts

wait-for-prod-health: ## Wait for the prod container to reach a healthy state.
	@echo "Waiting for prod container to become healthy (timeout: 60s)..."
	@for i in $$(seq 1 30); do \
		cid=$$($(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) ps -q prod); \
		if [ -n "$$cid" ]; then \
			status=$$(docker inspect --format='{{.State.Health.Status}}' $$cid 2>/dev/null || echo "starting"); \
			if [ "$$status" = "healthy" ]; then \
				echo "✅ Prod container is healthy and ready!"; \
				exit 0; \
			fi; \
			echo "⏳ Status: $$status"; \
		else \
			echo "⏳ Waiting for container to start..."; \
		fi; \
		sleep 2; \
	done; \
	echo "❌ Timed out waiting for prod container to become healthy"; \
	exit 1


prepare-results-dir:
	mkdir -p ./tests/load/results

test-load: start-prod wait-for-prod-health prepare-results-dir ## This command executes load tests using K6 library. Note: The target host is determined by the service URL
                       ## using $(PROD_PORT), which maps to the production service in Docker Compose.
	$(LOAD_TESTS_RUN)

test-load-signup: start-prod wait-for-prod-health prepare-results-dir ## Execute comprehensive signup load tests with scenario selection via env vars.
                       ## Use run_smoke/run_average/run_stress/run_spike/run_ratelimit before invoking this target.
	$(LOAD_TESTS_RUN_SIGNUP)

test-load-error-pages: start-prod wait-for-prod-health prepare-results-dir ## Execute load tests against the 403, 5xx and catch-all 404 error pages of the prod container.
	$(LOAD_TESTS_RUN_ERROR_PAGES)

test-load-password-recovery: start-prod wait-for-prod-health prepare-results-dir ## Execute load tests against the password-recovery request and reset pages of the prod container (issue #315).
	$(LOAD_TESTS_RUN_PASSWORD_RECOVERY)

# A `run_*` variable set to `true` in the k6 container leaves that scenario OUT (tests/load/utils/utils.js).
test-load-smoke: K6 = $(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) --profile load run --rm \
	-e run_average=true -e run_stress=true -e run_spike=true k6
test-load-smoke: start-prod wait-for-prod-health prepare-results-dir ## Execute only the smoke scenario of the four load suites; every pull request that is ready runs it.
	$(LOAD_TESTS_RUN)
	$(LOAD_TESTS_RUN_SIGNUP)
	$(LOAD_TESTS_RUN_ERROR_PAGES)
	$(LOAD_TESTS_RUN_PASSWORD_RECOVERY)

lighthouse-desktop: lighthouse-setup ## Run a Lighthouse audit using desktop viewport settings to evaluate performance and best practices
	$(LHCI_DESKTOP)

lighthouse-mobile: lighthouse-setup ## Run a Lighthouse audit using mobile viewport settings to evaluate mobile UX and performance
	$(LHCI_MOBILE)

lighthouse-setup: ## Prepare shared Chromium and prod prerequisites for Lighthouse audits
	make ensure-chromium
	make start-prod

install: ## Install node modules using Bun in the dev container — uses frozen lockfile and affects node_modules via volumes
	$(BUN) install --frozen-lockfile
	make husky

update: ## Update node modules to latest allowed versions — updates lockfile; runs on host or dev container depending on environment
	$(BUN) update

apollo-restart: ## Recreate only the Apollo GraphQL mock, applying .env changes
	$(DOCKER_COMPOSE) up -d --force-recreate --no-deps apollo

down: ## Stop the docker containers
	$(DOCKER_COMPOSE) down --remove-orphans

sh: ## Open a shell in the dev container
	$(DOCKER_COMPOSE) exec dev sh

ps: ## Show Docker Compose services status
	@$(DOCKER_COMPOSE) ps

logs: ## Show all logs
	@$(DOCKER_COMPOSE) logs --follow dev

new-logs: ## Show live logs of the dev container
	@$(DOCKER_COMPOSE) logs --tail=0 --follow dev

logs-prod: ## Show all logs
	@$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) logs --follow prod

stop: ## Stop docker
	$(DOCKER_COMPOSE) stop

check-node-version: ## Check if the correct Node.js version is installed
	$(EXEC_CMD) node check-node-version.js

PR ?=
FORMAT ?=
pr-comments: ## Retrieve unresolved PR review comments (PR=<num> FORMAT=<json|markdown>)
	@if [ -n "$(PR)" ] && [ -n "$(FORMAT)" ]; then \
		./scripts/get-pr-comments.sh $(PR) $(FORMAT); \
	elif [ -n "$(PR)" ]; then \
		./scripts/get-pr-comments.sh $(PR); \
	elif [ -n "$(FORMAT)" ]; then \
		./scripts/get-pr-comments.sh $(FORMAT); \
	else \
		./scripts/get-pr-comments.sh; \
	fi

clean: down ## Clean up only this project's containers, images, and volumes
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_DEV_FILE) down --volumes --remove-orphans --rmi local
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) down --volumes --remove-orphans --rmi local

# DIND (Docker-in-Docker) targets for CI scripts
build-prod: ## Build production image for dind
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) build --no-cache prod

build-k6: ## Build K6 load testing image for dind
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) build k6

install-chromium-lhci: ## Install Chromium and LHCI tooling for Lighthouse CI in dind
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) exec -T --user root prod sh -c 'set -e; LHCI_VERSION="$(LHCI_DIND_CLI_VERSION)"; DOTENV_EXPAND_VERSION="$(DOTENV_EXPAND_DIND_VERSION)"; DOTENV_VERSION="$(DOTENV_DIND_VERSION)"; [ -n "$$LHCI_VERSION" ] || { echo "Missing @lhci/cli version in bun.lock" >&2; exit 1; }; [ -n "$$DOTENV_EXPAND_VERSION" ] || { echo "Missing dotenv-expand version in bun.lock" >&2; exit 1; }; [ -n "$$DOTENV_VERSION" ] || { echo "Missing dotenv version in bun.lock" >&2; exit 1; }; apk add --no-cache $(PROD_CHROMIUM_APK_PACKAGES); npm install -g --prefix /usr/local "@lhci/cli@$$LHCI_VERSION" "dotenv-expand@$$DOTENV_EXPAND_VERSION" "dotenv@$$DOTENV_VERSION"'

test-chromium: ## Test Chromium installation in dind
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) exec -T prod sh -c "chromium-browser --version"

memory-leak-dind: ## Run memory leak tests in dind environment
	$(RUN_MEMLAB)

lighthouse-desktop-dind: ## Run Lighthouse desktop audit in dind
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) exec -T prod sh -lc 'set -e; cd /app; \
		CONFIG_PATH=./lighthouse/lighthouserc.desktop.js; \
		[ -f "$$CONFIG_PATH" ] || { echo "Lighthouse desktop config not found"; exit 1; }; \
		NODE_PATH=/usr/local/lib/node_modules LHCI_TARGET_URL=http://localhost:3001 lhci autorun --config=$$CONFIG_PATH $(LHCI_CHROME_PATH_ARG) $(LHCI_CHROME_FLAGS_ARG)'

lighthouse-mobile-dind: ## Run Lighthouse mobile audit in dind
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) exec -T prod sh -lc 'set -e; cd /app; \
		CONFIG_PATH=./lighthouse/lighthouserc.mobile.js; \
		[ -f "$$CONFIG_PATH" ] || { echo "Lighthouse mobile config not found"; exit 1; }; \
		NODE_PATH=/usr/local/lib/node_modules LHCI_TARGET_URL=http://localhost:3001 lhci autorun --config=$$CONFIG_PATH $(LHCI_CHROME_PATH_ARG) $(LHCI_CHROME_FLAGS_ARG)'

patch-prod-mockoon-url: ## Rewrite localhost Mockoon URLs inside the prod bundle to use container host
	$(DOCKER_COMPOSE) $(DOCKER_COMPOSE_TEST_FILE) exec -T prod sh -lc '\
		set -e; \
		BUILD_DIR=/app/dist; \
		if [ ! -d "$$BUILD_DIR" ]; then \
			echo "Prod build directory not found; skipping Mockoon URL patch."; \
			exit 0; \
		fi; \
	TARGET="http://localhost:$${MOCKOON_PORT:-8080}"; \
	REPLACEMENT="http://mockoon:$${MOCKOON_PORT:-8080}"; \
	if [ "$$TARGET" = "$$REPLACEMENT" ]; then exit 0; fi; \
	find "$$BUILD_DIR" -type f \( -name "*.js" -o -name "*.html" \
		-o -name "*.json" -o -name "*.css" \) \
		-exec sed -i "s|$$TARGET|$$REPLACEMENT|g" {} +; \
	echo "Patched Mockoon URLs from $$TARGET to $$REPLACEMENT"; \
	'

create-temp-dev-container-dind: ## Create temporary dev container for dind testing
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	docker run -d --name "$(TEMP_CONTAINER_NAME)" --network $(NETWORK_NAME) \
		-w /app \
		crm-dev \
		tail -f /dev/null

copy-source-to-container-dind: ## Copy source code to temp container for dind testing
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	tar -cf - \
		--exclude="./.git" \
		--exclude="./node_modules" \
		--exclude="./.next" \
		--exclude="./out" \
		--exclude="./coverage" \
		--exclude="./playwright-report" \
		--exclude="./test-results" \
		./ | docker exec -i "$(TEMP_CONTAINER_NAME)" tar -xf - -C /app

install-deps-in-container-dind: ## Install dependencies in temp container for dind testing
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	docker exec "$(TEMP_CONTAINER_NAME)" bun install --frozen-lockfile

run-unit-tests-dind: ## Run unit tests in temp container for dind
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	docker exec "$(TEMP_CONTAINER_NAME)" env TEST_ENV=client $(JEST_CMD) $(JEST_FLAGS)
	docker exec "$(TEMP_CONTAINER_NAME)" env TEST_ENV=server $(JEST_CMD) $(JEST_FLAGS) $(TEST_DIR_APOLLO)

run-integration-tests-dind: ## Run integration tests in temp container for dind
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	docker exec "$(TEMP_CONTAINER_NAME)" env TEST_ENV=integration $(JEST_CMD) $(JEST_FLAGS)

run-mutation-tests-dind: ## Run mutation tests in temp container for dind
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	docker exec "$(TEMP_CONTAINER_NAME)" $(STRYKER_CMD_DIND)

run-eslint-tests-dind: ## Run ESLint in temp container for dind
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	docker exec "$(TEMP_CONTAINER_NAME)" npx eslint .

run-typescript-tests-dind: ## Run TypeScript check in temp container for dind
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	docker exec "$(TEMP_CONTAINER_NAME)" bun check

run-markdown-lint-tests-dind: ## Run Markdown lint in temp container for dind
	@if [ -z "$(TEMP_CONTAINER_NAME)" ]; then echo "TEMP_CONTAINER_NAME is required"; exit 1; fi
	docker exec "$(TEMP_CONTAINER_NAME)" $(MARKDOWNLINT_BIN_DIND) $(MD_LINT_ARGS)

create-k6-helper-container-dind: ## Create K6 helper container for dind load testing
	@if [ -z "$(K6_HELPER_NAME)" ]; then echo "K6_HELPER_NAME is required"; exit 1; fi
	@IMAGE_ID=$$(docker images -q crm-k6 | head -1); \
	if [ -z "$$IMAGE_ID" ]; then \
		echo "Error: k6 image not found. Run 'make build-k6' first."; \
		exit 1; \
	fi; \
	docker rm -f "$(K6_HELPER_NAME)" >/dev/null 2>&1 || :; \
	docker run -d --name "$(K6_HELPER_NAME)" --network $(NETWORK_NAME) --entrypoint /bin/sh "$$IMAGE_ID" -c "tail -f /dev/null"

run-load-tests-dind: ## Run load tests in K6 helper container for dind
	@if [ -z "$(K6_HELPER_NAME)" ]; then echo "K6_HELPER_NAME is required"; exit 1; fi
	docker exec "$(K6_HELPER_NAME)" k6 run --summary-trend-stats="avg,min,med,max,p(95),p(99)" \
		--out "web-dashboard=period=1s&export=$(K6_RESULTS_FILE)" \
		$(K6_TEST_SCRIPT)
