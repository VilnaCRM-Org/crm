BIN = ./node_modules/.bin
JEST_WORKERS ?= 2
JEST = $(BIN)/jest --maxWorkers=$(JEST_WORKERS) --forceExit
ESLINT_ONE_RULE = node --input-type=module -e 'import { ESLint } from "eslint"; \
	const [rule, ...patterns] = process.argv.slice(1); \
	const only = ({ ruleId }) => ruleId === rule; \
	const eslint = new ESLint({ warnIgnored: false, ruleFilter: only }); \
	const results = await eslint.lintFiles(patterns); \
	const stylish = await eslint.loadFormatter("stylish"); \
	process.stdout.write(await stylish.format(results)); \
	const errors = results.reduce((sum, result) => sum + result.errorCount, 0); \
	if (results.length === 0) console.error(rule + ": no file was linted"); \
	process.exitCode = errors > 0 || results.length === 0 ? 1 : 0;'
MUTATION_SHARD_INDEX ?= 0
MUTATION_SHARD_TOTAL ?= 1
STRYKER_CONFIG ?= stryker.shard.config.mjs
STRYKER_ARGS ?=
METRICS_POLICY_PATH = config/metrics-policy.json
RCA_VERSION = 0.0.25
RCA_SHA256 = 9ec2a217b8ff191e02dab5d5f2eee6158b63fd975c532b2c5d67c2e6c7249894
RCA_RELEASES = https://github.com/mozilla/rust-code-analysis/releases/download
RCA_URL = $(RCA_RELEASES)/v$(RCA_VERSION)/rust-code-analysis-linux-cli-x86_64.tar.gz
RCA_DIR = node_modules/.cache/rust-code-analysis-$(RCA_VERSION)
RCA_BIN ?= $(RCA_DIR)/rust-code-analysis-cli
RCA_SCOPE = src/
RCA_EXCLUDES = **/node_modules/** **/dist/** **/coverage/** **/.storybook/** **/tests/**
ALLOWED_LICENSES = MIT;Apache-2.0;ISC;BSD-2-Clause;BSD-3-Clause;0BSD;CC-BY-4.0;CC0-1.0
SHELLCHECK_IMAGE = koalaman/shellcheck:v0.10.0@sha256:2097951f02e735b613f4a34de20c40f937a6c8f18ecb170612c88c34517221fb
SHELL_LINT_PATHS = $(wildcard scripts/*.sh scripts/ci/*.sh)
ACTIONLINT_IMAGE = rhysd/actionlint:1.7.7@sha256:887a259a5a534f3c4f36cb02dca341673c6089431057242cdc931e9f133147e9
ZIZMOR_IMAGE = ghcr.io/zizmorcore/zizmor:1.28.0@sha256:8e6b3e4fb74d1aa5d23e83ea369f386c66eced0d1fb944d32cd8b2aac100b00d
ZIZMOR_ARGS = --no-online-audits --min-severity medium --persona pedantic --format plain
GITLEAKS_IMAGE = ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f
GITLEAKS_ARGS = git --redact --no-banner --exit-code 1 --config .gitleaks.toml
TRIVY_SEVERITY = HIGH,CRITICAL
TRIVY_ARGS = --scanners vuln --severity $(TRIVY_SEVERITY) --ignore-unfixed --no-progress
TRIVY_CACHE_DIR ?= $(CURDIR)/.cache/trivy
TRIVY_RUN = docker run --rm --user "$$(id -u):$$(id -g)" -e TRIVY_CACHE_DIR=/cache -v "$(TRIVY_CACHE_DIR):/cache" -v "$(CURDIR):/repo:ro" -w /repo
CODEQL ?= codeql
CODEQL_DB ?= .codeql/db
CODEQL_SARIF ?= .codeql/results.sarif
CODEQL_SUITE = codeql/javascript-queries:codeql-suites/javascript-security-extended.qls
COMMIT_RANGE_FROM ?= origin/main
COMMIT_RANGE_TO ?= HEAD
GATE_POLICY_PACK ?= node_modules/.cache/gate-policies
A11Y_TESTS ?= tests/unit/platform/components tests/unit/platform/features/notification-outlet/components
GATE_FIXTURE_FAMILIES ?= $(GATE_FAMILIES)

GATE_TARGETS = \
	coverage=test-coverage \
	mutation=test-mutation \
	eslint=lint-eslint \
	class-naming=lint-class-naming \
	di-rules=lint-di-rules \
	compat=lint-compat \
	tsc=lint-tsc \
	depcruise=lint-deps \
	jscpd=lint-dup \
	metrics=lint-metrics \
	i18n=lint-i18n \
	a11y=test-a11y \
	storybook=storybook-build \
	markdown=lint-md \
	docs=lint-docs \
	licences=lint-licenses \
	lockfile=lint-lockfile \
	shell=lint-shell \
	actionlint=lint-actionlint \
	zizmor=lint-zizmor \
	codeql=scan-codeql \
	gitleaks=scan-secrets \
	trivy=scan-dependencies \
	commitlint=lint-commits \
	gate-ratchet=lint-gate-ratchet \
	gate-copies=lint-gate-copies \
	platform-api=check-platform-api

GATE_FAMILIES = $(foreach pair,$(GATE_TARGETS),$(firstword $(subst =, ,$(pair))))

lint: lint-eslint lint-class-naming lint-di-rules lint-compat lint-tsc lint-deps lint-dup lint-metrics lint-i18n lint-md lint-docs lint-licenses lint-lockfile lint-shell lint-actionlint lint-gate-copies check-platform-api ## Run every static gate family at crm's thresholds

check-platform-api: ## Build dist, then fail when an API report drifts or the version bump is smaller than the change requires
	rm -rf dist
	./node_modules/.bin/tsc -p tsconfig.build.json
	node scripts/lint-platform-api.mjs
	sh scripts/check-platform-version.sh $(PLATFORM_VERSION_BASE)

test: test-coverage ## Run the unit and integration suites at 100 % coverage with the console gate

test-coverage: ## Run Jest unit then integration, each failing under 100 % coverage
	TEST_ENV=unit $(JEST) --coverage
	TEST_ENV=integration $(JEST) --coverage

test-mutation: ## Run Stryker mutation shard MUTATION_SHARD_INDEX of MUTATION_SHARD_TOTAL (the merge re-enforces break 100)
	MUTATION_SHARD_INDEX=$(MUTATION_SHARD_INDEX) MUTATION_SHARD_TOTAL=$(MUTATION_SHARD_TOTAL) $(BIN)/stryker run $(STRYKER_CONFIG) $(STRYKER_ARGS)

mutation: ## Merge the shard reports and fail below the Stryker break of 100
	MUTATION_SHARD_TOTAL=$(MUTATION_SHARD_TOTAL) bun scripts/ci/merge-mutation-reports.ts

test-a11y: ## Run jest-axe over every ui entry through expectNoA11yViolations
	TEST_ENV=unit $(JEST) --coverage=false $(A11Y_TESTS)

lint-eslint: ## Run ESLint over the tree with the src/** blocks of the packed configuration
	$(BIN)/eslint .

lint-class-naming: ## Run the class-naming selectors of config/class-naming-policy.js over src/**/*.ts
	$(BIN)/eslint --no-warn-ignored 'src/**/*.ts'

lint-di-rules: ## Run the DI collaborator rules in both layers, ESLint and dependency-cruiser
	$(BIN)/eslint --no-warn-ignored 'src/**/*.ts'
	$(BIN)/depcruise --config .dependency-cruiser.js src

lint-compat: ## Run compat/compat alone over src against config/browser-support.json
	$(ESLINT_ONE_RULE) compat/compat 'src/**/*.{ts,tsx}'

lint-tsc: ## Type-check under crm's strictness flags
	$(BIN)/tsc --noEmit -p tsconfig.json

lint-deps: ## Run dependency-cruiser: crm's graph rules, platform-is-leaf, the paint-path bridge and module-shape rules
	$(BIN)/depcruise --config .dependency-cruiser.js src tests .storybook
	node scripts/check-depcruise-rules.mjs

lint-dup: ## Run the jscpd duplication gate at the packed .jscpd.json values
	$(BIN)/jscpd

$(RCA_DIR)/rust-code-analysis-cli:
	test "$$(uname -sm)" = 'Linux x86_64' || \
		{ echo 'set RCA_BIN to a rust-code-analysis-cli $(RCA_VERSION)' >&2; exit 1; }
	mkdir -p "$(RCA_DIR)"
	curl --retry 5 --retry-delay 2 -fsSL "$(RCA_URL)" -o "$(RCA_DIR)/rca.tar.gz"
	printf '%s  %s\n' "$(RCA_SHA256)" "$(RCA_DIR)/rca.tar.gz" | sha256sum -c -
	tar -xzf "$(RCA_DIR)/rca.tar.gz" -C "$(RCA_DIR)"
	rm -f "$(RCA_DIR)/rca.tar.gz"
	chmod +x "$@"
	"$@" --version

lint-metrics: $(RCA_BIN) ## Run the checksum-pinned rust-code-analysis with metrics-policy.json
	RCA_BIN="$(RCA_BIN)" RCA_VERSION="$(RCA_VERSION)" RCA_SCOPE="$(RCA_SCOPE)" \
		RCA_EXCLUDES="$(RCA_EXCLUDES)" METRICS_POLICY="$(METRICS_POLICY_PATH)" \
		sh scripts/lint-metrics.sh

lint-i18n: ## Fail when a components/*/i18n catalog loses en/uk parity or a t() key resolves in neither
	node scripts/check-catalog-parity.mjs

storybook-build: ## Build the Storybook of the ui entries
	$(BIN)/storybook build --quiet -o storybook-static

lint-md: ## Run markdownlint with the packed .markdownlint.yaml, then Prettier --check
	$(BIN)/markdownlint -i CHANGELOG.md -i node_modules '**/*.md'
	$(BIN)/prettier --check --ignore-path .prettierignore .

lint-docs: lint-adr lint-doc-coverage lint-doc-references lint-doc-links ## Run the documentation gates: ADR policy, module docs, command references, relative links

lint-adr: ## Validate ADR filenames, metadata, statuses, sections, index sync and the template
	bun scripts/docs/lint-docs.ts adr

lint-doc-coverage: ## Fail when a src/config area ships no README
	bun scripts/docs/lint-docs.ts coverage

lint-doc-references: ## Fail when documentation references a make target or package script that does not exist
	bun scripts/docs/lint-docs.ts references

lint-doc-links: ## Fail when a relative documentation link or heading anchor does not resolve
	bun scripts/docs/lint-docs.ts links

check-adr-drift: ## Fail a pull request that changes an architecturally significant surface without docs/adr
	bun scripts/docs/lint-docs.ts drift

lint-licenses: ## Fail on a production dependency whose licence is outside the SPDX allowlist
	ALLOWED_LICENSES='$(ALLOWED_LICENSES)' node scripts/ci/check-licenses.mjs

lint-lockfile: ## Fail when bun.lock resolves a package outside the npm registry and the one ui-toolkit pair
	sh scripts/ci/check-lockfile-registries.sh

lint-shell: ## ShellCheck the overlay scripts at --severity=warning (Docker)
	docker run --rm -v "$(CURDIR):/mnt" -w /mnt $(SHELLCHECK_IMAGE) --severity=warning --external-sources $(SHELL_LINT_PATHS)

lint-actionlint: ## Lint the workflows with actionlint (Docker)
	docker run --rm -v "$(CURDIR):/repo" -w /repo $(ACTIONLINT_IMAGE) -shellcheck=

lint-zizmor: ## Audit the workflows with zizmor, pedantic persona, medium severity (Docker)
	docker run --rm -v "$(CURDIR):/repo" -w /repo $(ZIZMOR_IMAGE) $(ZIZMOR_ARGS) .github/workflows/

scan-codeql: ## Run CodeQL security-extended over the tree and fail on any result
	$(CODEQL) database create $(CODEQL_DB) --language=javascript-typescript --source-root=. --overwrite
	$(CODEQL) database analyze $(CODEQL_DB) $(CODEQL_SUITE) --format=sarif-latest --output=$(CODEQL_SARIF)
	jq -r '.runs[].results[] | "\(.ruleId): \(.message.text)"' $(CODEQL_SARIF)
	test "$$(jq '[.runs[].results[]] | length' $(CODEQL_SARIF))" -eq 0

scan-secrets: ## Scan the full history with gitleaks, then prove the scanner still detects a seeded key (Docker)
	docker run --rm -v "$(CURDIR):/repo:ro" -w /repo $(GITLEAKS_IMAGE) $(GITLEAKS_ARGS) .
	GITLEAKS_IMAGE=$(GITLEAKS_IMAGE) sh scripts/ci/assert-secret-scan-detects.sh

scan-dependencies: ## Fail on a fixable HIGH or CRITICAL advisory in the production closure of bun.lock (Docker)
	mkdir -p "$(TRIVY_CACHE_DIR)"
	$(TRIVY_RUN) $(TRIVY_IMAGE) fs $(TRIVY_ARGS) --exit-code 1 bun.lock

lint-commits: ## Lint every commit in COMMIT_RANGE_FROM..COMMIT_RANGE_TO with commitlint
	$(BIN)/commitlint --config commitlint.config.js --from $(COMMIT_RANGE_FROM) --to $(COMMIT_RANGE_TO)

lint-commit-message: ## Lint one commit message or squash header read from stdin
	$(BIN)/commitlint --config commitlint.config.js

lint-gate-ratchet: ## Fail when a guarded threshold weakens against the merge base and the base tip
	node scripts/ci/check-gate-ratchet.mjs

lint-gate-copies: ## Compare the gate copies with the pinned crm gate-policy pack offline (no relaxation, no downgrade)
	sh scripts/gate-policies.sh verify $(GATE_POLICY_PACK)
	node scripts/ci/check-gate-copies.mjs --consumer platform-module --pack $(GATE_POLICY_PACK) --root .

update-gate-copies: ## Re-pin the gate-policy pack from GATE_POLICY_SOURCE (crm-sha:<sha> or release:<version>; networked, reviewed)
	sh scripts/gate-policies.sh update $(GATE_POLICY_SOURCE)

gate-fixtures: ## Run each gate family on its must-fail fixture and fail unless every gate fails
	sh scripts/run-gate-fixtures.sh $(foreach family,$(GATE_FIXTURE_FAMILIES),$(filter $(family)=%,$(GATE_TARGETS)))

.PHONY: lint test mutation lint-adr lint-doc-coverage lint-doc-references lint-doc-links check-adr-drift lint-commit-message update-gate-copies gate-fixtures $(foreach pair,$(GATE_TARGETS),$(word 2,$(subst =, ,$(pair))))
