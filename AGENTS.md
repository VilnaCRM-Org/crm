# AGENTS.md

AI Agent Guide for VilnaCRM React Template

This document provides workflows, patterns, and troubleshooting tips specifically for
AI assistants working with this codebase. For project overview and tech stack details,
see `CLAUDE.md`.

## Agent Skill Locations

- `_bmad/`, `.claude/commands/` and `.agents/skills`: BMAD assets, planning workflows, and
  the slash commands that drive them. They are **local installs, not repository directories**:
  `bmalph init` (the `bmalph` npm CLI) generates them for the configured platform — Claude Code
  gets its commands under `.claude/commands/`, other agent platforms under `.agents/skills` —
  `bmalph upgrade` refreshes them, `bmalph doctor` checks them, and all three are gitignored.
  A fresh clone has none of them until `bmalph init` runs.
- `.claude/skills`: non-BMAD frontend project skills.
- `~/.claude/skills` (global, personal): UI/design/motion/a11y skills (from
  [ui-skills.com](https://www.ui-skills.com/skills/)) plus testing, performance, React/TS,
  and browser/audit skills, invoked by name via the Skill tool. See "Global Skills" below.
- `.github/copilot-instructions.md`: mirrors these conventions for GitHub Copilot, which reads
  that file rather than `CLAUDE.md`.

Do not mirror BMAD skills into `.claude/skills`.

### Mandatory Skill Check (Every Task)

**Before any code, doc, or workflow change**, every AI agent (Claude Code,
Codex, GitHub Copilot, Cursor, OpenAI agents, and any other assistant) MUST:

1. Read [`.claude/skills/AI-AGENT-GUIDE.md`](.claude/skills/AI-AGENT-GUIDE.md).
2. Read
   [`.claude/skills/SKILL-DECISION-GUIDE.md`](.claude/skills/SKILL-DECISION-GUIDE.md).
3. Identify every `.claude/skills/*` skill **and** every relevant global skill (see
   "Global Skills" below) for the current task, and invoke each match before executing.
4. Apply all relevant skills. Only skip one after recording
   "Not applicable" with a concrete reason.
5. **For any UI / visual change** (component, layout, color, fill, spacing,
   typography, sizing, or an interaction state such as default / hover /
   focus-visible / active / disabled / loading): run
   [`figma-design-check`](.claude/skills/figma-design-check/SKILL.md) to verify the
   planned change against the Figma design (via the Figma MCP) **before** writing or
   editing the UI code, and run the `accessibility-lead` agent. Ask for the Figma
   reference if none is known; do not guess the design intent. The server is
   registered in [`.mcp.json`](.mcp.json) (`figma` → `https://mcp.figma.com/mcp`) and
   authenticated by OAuth in the agent client — never by a committed token. An
   unreachable server **blocks** the gate rather than skipping it; the skill documents
   the known design file and nodes and the only sanctioned offline fallback.

This check is non-negotiable. Do not implement, format, lint, test, commit,
or push until the relevant skills have been consulted.

### Global Skills (`~/.claude/skills`, personal)

These personal skills are available in every project (not committed in this repo). When a
task hits a skill's triggers, invoke it **by name** with the Skill tool — alongside the
project skills above and, for any UI change, the mandatory `accessibility-lead` agent. Use
the project `.claude/skills/*` workflow skills for process and gates first; reach for these
for deeper, technique-level guidance. The UI/design/motion/a11y groups come from
[ui-skills.com](https://www.ui-skills.com/skills/); the rest were installed earlier.

**Stack note:** several UI skills assume Tailwind CSS or shadcn/ui. This project uses
Material UI v9 + Emotion, so translate their utility-class / token guidance to MUI's `sx`,
`styled()`, and theme — keep the design principles, adapt the implementation.

- **Build & style UI** (creating or beautifying components, pages, dashboards):
  - `frontend-design` — distinctive, production-grade UI that avoids generic AI aesthetics.
  - `interface-design` — dashboards, admin panels, SaaS app UI (this CRM's primary surface).
  - `bencium-innovative-ux-designer` — distinctive, polished interfaces from a brief.
  - `emil-design-eng` — UI polish, component design, and the invisible details.
  - `make-interfaces-feel-better` — micro-interactions, hover/shadow/border, optical detail.
  - `design-taste-frontend` — anti-slop direction; infers the right design language.
  - `ui-ux-pro-max` — broad UI/UX reference: styles, palettes, font pairings, UX rules.
  - `design-lab` — explore several design variants before committing to one.
- **Redesign & review existing UI:**
  - `redesign-existing-projects` — upgrade existing UI to premium quality, audit-first.
  - `web-design-guidelines` — review UI code against Web Interface Guidelines.
  - `rams` — real-time accessibility and visual design review.
- **Design systems & color:**
  - `swiss-design` — Swiss/modernist grid and typography system (Tailwind-oriented).
  - `minimalist-ui` — clean editorial layout, monochrome, restrained visuals.
  - `oklch-skill` — OKLCH color systems: conversion, palettes, contrast, dark mode.
  - `baseline-ui` — validate animation durations, type scale, and layout anti-patterns.
- **Motion, animation & interaction:**
  - `interaction-design` — microinteractions, transitions, loading and feedback states.
  - `transitions-dev` — drop-in CSS transitions for modals, dropdowns, badges, page changes.
  - `12-principles-of-animation` — audit motion against Disney's 12 principles.
  - `to-spring-or-not-to-spring` — choose spring vs easing for a given motion.
  - `morphing-icons` — SVG line-based icon-to-icon morph transitions.
  - `pseudo-elements` — CSS pseudo-elements and the View Transitions API.
  - `fixing-motion-performance` — fix jank: layout thrashing, compositor props, blur.
- **Accessibility (design, audit & testing):**
  - `fixing-accessibility` — fix ARIA, keyboard nav, focus, contrast, and form errors.
  - `wcag-audit-patterns` — WCAG 2.2 audit and remediation patterns.
  - `accessibility-testing` — WCAG 2.2 via axe-core + manual strategies and legal mapping.
  - `a11y-playwright-testing` — axe-core + Playwright a11y checks (keyboard, ARIA, contrast).
  - `a11y-debugging` — a11y auditing via Chrome DevTools MCP (semantics, focus, contrast).
- **Metadata, SEO & React health:**
  - `fixing-metadata` — titles, meta descriptions, canonical, Open Graph, JSON-LD, robots.
  - `react-doctor` — scan React for lint, a11y, bundle, and architecture regressions.
  - `canvas-design` — static visual art (posters, `.png`/`.pdf`); niche, non-UI output.
- **Testing & QA:**
  - Playwright suites: `playwright-best-practices`, `playwright-automation`,
    `playwright-e2e-testing`, `playwright-regression-testing`, `playwright-skill`,
    `playwright-generate-test`.
  - `visual-testing` — screenshot / visual regression (Playwright, Chromatic, Percy, Argos).
  - `test-reliability` — diagnose and heal one flaky test at runtime.
  - `unit-testing`, `javascript-typescript-jest` — Jest units, mocking, coverage, doubles.
  - `react18-enzyme-to-rtl` — migrate Enzyme tests to React Testing Library.
  - `semantic-test-selectors` — role/label/text queries; avoid `data-testid` (matches #90).
  - `api-testing` — REST/GraphQL endpoint, schema, and contract testing.
  - `qa-test-planner` — test plans, manual cases, regression suites, bug reports.
- **Performance:**
  - `performance-optimization`, `performance-testing` — profiling, k6, Web Vitals budgets.
  - `debug-optimize-lcp` — diagnose and improve LCP via Chrome DevTools.
  - `memory-leak-debugging` — heapsnapshots / memlab for leaks and OOM.
- **React, TypeScript & code quality:**
  - `frontend-ui-engineering` — production-quality components, layout, and state.
  - `vercel-react-best-practices` — React render and bundle performance patterns.
  - `react18-dep-compatibility` — React 18.3 / 19 dependency compatibility matrix.
  - `typescript-clean-code` — Clean Code for TS; load its `rules.md`/`examples.md` refs.
  - `eliminating-duplication` — DRY vs over-abstraction; jscpd/qlty gate (matches #91).
  - `storybook-story-writing` — CSF3 stories that showcase variants and build.
- **Browser, audit & CI:**
  - `chrome-devtools`, `browser-testing-with-devtools`, `webapp-testing` — drive a real
    browser to inspect DOM, console, network, and performance.
  - `web-quality-audit` — Lighthouse-style performance/a11y/SEO/best-practices audit.
  - `web-design-reviewer` — visual inspection to find and fix design/layout issues.
  - `pix` — autonomous pixel-perfect UI loop using Figma MCP + Chrome.
  - `hardening-github-actions-permissions` — least-privilege GITHUB_TOKEN in workflows.

Accessibility is non-negotiable here: pair the a11y skills above with the mandatory
`accessibility-lead` agent review for any UI change.

To add or refresh the ui-skills.com skills, browse
[ui-skills.com](https://www.ui-skills.com/skills/) and install **globally** with, e.g.:

```bash
curl -fsSL https://ui-skills.com/install | sh -s -- "frontend-design interface-design"
```

The official installer also writes into any detected project `.claude/` and command dirs;
this repo's set was installed into `~/.claude/skills/` only, to keep the project tree and
command palette clean.

## Quick Start for Agents

### First-Time Setup Checklist

Run every setup and test step through the repository Makefile so contributors and CI use the
same Docker-backed environment and avoid host-specific drift.

1. Verify Node version in the repo environment: `make check-node-version`
2. Install dependencies in the dev container: `make install`
3. Set up git hooks from the repo workflow: `make husky`
4. Start development in Docker: `make start`
5. Run initial tests through Docker: `make test-unit-all`

### Common Agent Tasks

#### Adding a New Module or Feature

**Run the generator. Do not hand-roll the folder structure.**

```bash
make new-module name=orders feature=order-list        # new module + its first feature
make new-feature module=orders feature=order-detail   # feature inside an existing module
```

The generated skeleton already satisfies dependency-cruiser, TypeScript, ESLint, jscpd,
markdownlint, Prettier and the metrics gate, and it ships both `i18n/en.json` and
`i18n/uk.json` plus mirrored unit and E2E test skeletons covering positive, negative, and
edge cases per the Mandatory Test-Scenario Coverage Policy.

That skeleton includes the module `README.md`: every module under `src/modules/` must ship
one describing its purpose and public surface, or `make lint-doc-coverage` fails
(issue #122).

The generator prints the two lines you must add by hand — the module registrar entry in
`src/config/dependency-injection-config.ts` (issue #109) and the route contract entry in
`src/routes/registry.ts` (issue #105). Then run `make format` before `make lint`
(`make format` includes Prettier and `qlty fmt`).

The allowed folder names, the emitted files, and the self-verification gate are documented
in [`docs/scaffolding.md`](docs/scaffolding.md), which reads its folder law from
`config/module-shape.json` — the same file `.dependency-cruiser.js` reads.

Keep `en.json` and `uk.json` on identical key sets as you fill them in, then run
`make i18n-generate` and commit the refreshed `src/i18n/localization.json`; `make lint-i18n`
fails the pull request on a locale gap or a stale merged catalog.

#### Module & Feature Public API Contract (issue #107)

Every module and feature exposes exactly **one** public entry point — its
`index` barrel — and crossing that boundary is allowed **only** through the
barrel. Deep imports across the boundary fail the build.

- **Module barrel** `src/modules/<m>/index.ts` (e.g. `@/modules/user`) — the
  route entry components, public service/repository **interfaces**, DI tokens,
  and public types. No `*-impl`, mapper, or internal error class.
- **Feature barrel** `src/modules/<m>/features/<f>/index.ts` (e.g. `@auth`) —
  the feature's public surface. Export a service's **type** and DI-wire its
  class when only the type crosses the boundary; keep the barrel lean and
  one-way so `no-circular` stays green.
- **Enforcement** — `no-module-internal-imports` and
  `no-feature-internal-imports` in `.dependency-cruiser.js` (authoritative),
  plus scoped `no-restricted-imports` in `eslint.config.mjs` (fast signal) that
  blocks deep `@/modules/*/*` and `@auth/*/*` imports from outside the boundary.
- **Sanctioned exceptions** (documented, narrow, enforced): the DI composition
  roots — the aggregator (`src/config/dependency-injection-config.ts`) and each
  module root (`src/modules/<m>/config/di.ts`) — may deep-import impls for
  wiring; the app-shell router (`src/routes/`) mounts the feature's code-split
  route entries directly to preserve lazy-loading; the `ProtectedRoute` guard
  is a shell component (`src/components/layouts/protected-route.tsx`).
- Every non-exempt boundary crossing goes through the barrel; only the router's
  code-split route/guard entries are the sanctioned exception. Fix violations by
  routing through the barrel, never with a suppression. See the module README
  (`src/modules/user/README.md`) for the worked example and the "add a compliant
  module/feature" steps.

#### API Contracts & the REST-vs-GraphQL Boundary (issue #111)

Backend request/response types are **generated from the upstream user-service specs**, never
hand-written: GraphQL operations (`@graphql-codegen`) and the OpenAPI REST spec
(`openapi-typescript`) produce `src/api/generated/**` via `make codegen`. Both boundaries are
runtime-validated with zod (REST bodies in `HttpResponseProcessor`, the GraphQL result in
`RegistrationAPI`) — data is parsed, never cast.

- **Which transport?** GraphQL (Apollo) for user/account **domain-graph** reads and mutations;
  REST (`HttpsClient`) for non-graph endpoints (health, files). Sign-in and the two-factor
  operations are GraphQL mutations; no REST login exists. When both expose the same resource,
  GraphQL wins.
- **Generated files are build output** — never hand-edit `src/api/generated/**`; change the
  spec/operation and rerun `make codegen`. They are excluded from every source gate via the gate
  configs, never with suppressions. CI (`static testing`) runs `make codegen-check` and fails on
  a stale diff.

The authoritative rule, validation policy, and version-reconciliation steps live in
[`src/api/contracts/README.md`](src/api/contracts/README.md). Apply it for every new
backend-touching feature.

#### Localization & the Locale-Parity Gate (issue #151)

Every user-facing string is a translated key, and every key exists in **both** locales. The
per-feature catalogs `src/**/i18n/{en,uk}.json` are the source of truth; the committed
`src/i18n/localization.json` is the merge of every **eager** catalog, produced by
`scripts/localization-generator.js` and refreshed with `make i18n-generate`. The build never
regenerates it. The ten catalogs listed under `lazyCatalogs` in `config/i18n-catalog-policy.json`
(password recovery, password policy, settings, the notification content `ui_notification.*` in
`notifications/components/ui-notification-content`, the app shell `app_shell.*`, coming soon
`coming_soon.*`, the user menu `user_menu.*`, the two-factor challenge `two_factor.*` in
`auth/routes/two-factor-catalog` and the low-codes notice `recovery_codes_notice.*` in
`auth/components/recovery-codes-notice`, and the notification centre `notification_center.*` in
`modules/notifications/features/notifications`) are left out of it and registered by their owning
chunk; a key in one of them resolves only in the files its `owners` list names.

- **Add a string** — add the key to the owning feature's `i18n/en.json` **and** `i18n/uk.json`, run
  `make i18n-generate`, and commit the regenerated merged catalog together with the catalog edit (a
  lazy catalog leaves the merged file unchanged; a new lazy catalog or owner is a reviewed edit to
  `config/i18n-catalog-policy.json`). Never hand-edit `src/i18n/localization.json`.
- **Gate** — `make lint-i18n` (in `make lint` and in the CI lint phase, so it gates every pull
  request) fails on a missing or stray locale file in a `src/**/i18n/` catalog, an `en`/`uk`
  key-set mismatch inside a catalog, a stale `src/i18n/localization.json`, or a `t()` key —
  including a namespaced key-shaped constant that feeds one — undefined in either locale.
- **Fix a failure** by adding the missing translation or correcting the key, then rerunning
  `make i18n-generate`. Never narrow the scan scope, drop a locale from the required set, or add
  an ignore entry; the same root-cause-not-suppression policy as ESLint, TypeScript, metrics,
  and jscpd applies here.

The full gate description lives under "Localization Parity (issue #151)" in `CLAUDE.md`.

#### Modifying Existing Code

1. **Search before changing**:

   ```bash
   # Find component usage
   rg "ComponentName" src/

   # Find API endpoints
   rg "mutation.*Operation" src/
   ```

2. **Check test coverage**:

   ```bash
   CI=1 make test-unit-all
   # Coverage report in terminal
   ```

3. **Update related tests** - Tests live in `tests/` mirroring `src/` structure
4. **Verify E2E tests pass** - `make test-e2e` (may take 5-10 minutes)

#### Fixing Bugs

1. **Reproduce locally** - Use `make start` or `make start-prod`
2. **Check console errors** - Look in browser DevTools and terminal
3. **Run affected tests**:

   ```bash
   # Single test file
   docker compose exec -T dev env TEST_ENV=client \
     node ./node_modules/jest/bin/jest.js tests/unit/path/to/test.test.tsx

   # Test pattern
   docker compose exec -T dev env TEST_ENV=client \
     node ./node_modules/jest/bin/jest.js --testNamePattern="test name"
   ```

4. **Fix and add a regression test** - Add a test that fails before the fix and passes
   after it (Mandatory Test-Scenario Coverage Policy, Step 4), then confirm no
   regressions with `make test-unit-all`
5. **Update snapshots if needed** - Run
   `docker compose exec -T dev env TEST_ENV=client node ./node_modules/jest/bin/jest.js -u`
   (use cautiously)

## Test Data — Faker builders (issue #101)

Tests generate domain data with [`@faker-js/faker`](https://fakerjs.dev/) through shared
builders instead of hardcoding magic literals. Generated, intention-revealing data exposes
hidden assumptions and stops tests from coupling to a specific string.

### Builders

Import factories from the `@tests/builders` alias (resolves in Jest and Playwright). Every
builder returns domain-VALID data by construction (passing the app's email, password, and
name validators) and accepts an `overrides` object to pin specific fields:

- `buildUser(overrides?)` → `{ fullName, email, password }` (`SignUpDto` from `@/modules/user`).
- `buildCredentials(overrides?)` → `{ email, password }` (`SignInDto` from `@/modules/user`).
- `buildEmail()` / `buildFullName()` / `buildPassword()` → a single valid field.
- `buildToken()` / `buildUserId()` / `buildClientMutationId()` → opaque token / uuid.
- `buildResetToken()` → a 32-character alphanumeric password-reset token.
- `buildRegistrationResponse(overrides?)` → `{ fullName, email }`.
- `buildCreateUserInput(overrides?)` → `{ email, initials, clientMutationId }`.
- `buildGraphqlUser(overrides?)` → `{ id, confirmed, email, initials }`.

```ts
import { buildUser, buildEmail } from '@tests/builders';

const user = buildUser(); // fully generated, all fields valid
const pinned = buildUser({ email: buildEmail() }); // pin a field, generate the rest
```

Bind a generated value to a `const` once and reuse it across the input and the assertion —
never call a builder twice expecting the two values to be equal:

```ts
const email = buildEmail();
const result = await repo.create({ email });
expect(result.email).toBe(email);
```

### Deterministic seeding

`@tests/builders/seed` seeds Faker so runs are reproducible. `seedFaker()` is wired into
every runner's setup — `jest.setup.ts` (client), `tests/integration/setup.ts`,
`tests/apollo-server/setup.ts`, and the Playwright e2e/visual shared constants. The seed
defaults to `DEFAULT_FAKER_SEED` and is reported once per worker
(`[faker] deterministic seed=...`). Reproduce a specific failing run by exporting the seed:

```bash
FAKER_SEED=12345 make test-unit-client
```

Determinism keeps visual snapshots stable. The shared integration mock server
(`tests/integration/mocks/server.ts`) exposes its generated defaults
(`defaultGraphqlUser`, `defaultClientMutationId`) so tests assert
against those exports rather than literals.

### When NOT to use a builder

Keep a hardcoded literal when the value IS the test case or a fixed contract: intentional
invalid / edge-case inputs (malformed emails like `test@`, boundary passwords), golden text,
config values, URLs, error codes / messages, i18n keys / strings, mocked return sentinels,
and placeholders that must equal a rendered string. A generated value must stay in the same
validity / equivalence class so branch coverage is unchanged.

### Review guideline

New tests SHOULD generate arbitrary user / auth domain data (emails, names, passwords, ids,
tokens) with `@tests/builders` rather than introducing fresh hardcoded fixtures. This is a
review-gate convention: "hardcoded fixture vs intentional literal" is a semantic distinction
that a static rule cannot reliably tell apart (the same reasoning the repo applies to the
issue #89 class-only gate), so reviewers enforce it rather than ESLint.

## Code Review Workflow and PR Refactoring

### Automated Code Review Comment Retrieval

**CRITICAL**: Always use `make pr-comments` to retrieve and address all code review comments systematically.

The repository provides a comprehensive code review workflow that enables automatic
retrieval and systematic addressing of all unresolved comments on a Pull Request.

#### Using the PR Comments Command

Basic usage:

```bash
make pr-comments                    # Auto-detect PR from current branch
make pr-comments PR=215             # Specify PR number explicitly
make pr-comments FORMAT=json        # Get comments in JSON format
make pr-comments FORMAT=markdown    # Get comments in Markdown format
```

Command features:

- **Auto-detection**: Automatically detects PR number from current git branch
- **Multiple formats**: Text (default), JSON, and Markdown output options
- **GitHub Enterprise support**: Configurable via GITHUB_HOST environment variable
- **Comprehensive output**: Shows file paths, line numbers, authors, timestamps, and GitHub URLs
- **Unresolved focus**: Only retrieves unresolved comments that require action

### Code Review Refactoring Workflow

**MANDATORY**: Follow this systematic approach for addressing code review feedback:

#### 1. Retrieve All Code Review Comments

```bash
make pr-comments
```

This command will output all unresolved comments in a readable format, showing:

- File path and line number where comment was made
- Author and timestamp of the comment
- Full comment content including suggestions and prompts
- Direct GitHub URL for context

#### 2. Analyze Comment Types and Prioritize

Categorize each comment by type:

##### A. Committable Suggestions (Highest Priority)

- Comments containing code suggestions that can be directly applied
- Usually prefixed with "suggestion" or contain code blocks
- **Action**: Apply the suggested changes exactly as provided
- **Priority**: Address these first as they provide explicit solutions

##### B. LLM Prompts and Instructions (High Priority)

- Comments providing specific instructions on how to refactor
- May include architectural guidance or implementation approaches
- **Action**: Use these as detailed prompts for code generation/refactoring
- **Priority**: Address after committable suggestions

##### C. Questions and Clarifications (Medium Priority)

- Comments asking for explanation or clarification of implementation
- **Action**: Reply with explanations and make code more self-documenting if needed
- **Priority**: Can be addressed alongside code changes

##### D. General Feedback and Observations (Low Priority)

- Comments providing general observations or praise
- **Action**: Consider for future improvements, no immediate action needed
- **Priority**: Address if time permits

#### 3. Systematic Implementation Strategy

##### For Committable Suggestions

```typescript
// Apply suggestion directly to the code
// Example: If comment suggests changing component name
// Before: <UserInfo />
// After: <UserData />  (as suggested)

// Commit the change immediately
git add .
git commit -m "Apply code review suggestion: improve component naming"
```

##### For LLM Prompts

```typescript
// Use the comment as a detailed prompt for refactoring
// Example: "Refactor this component to use custom hooks"
// 1. Analyze current implementation
// 2. Design custom hook approach
// 3. Implement changes following React best practices
// 4. Update tests accordingly
// 5. Verify with make lint and make test-unit-all
```

##### For Complex Refactoring Requests

```typescript
// Break down large refactoring into smaller commits
// 1. Create interfaces/types first
// 2. Implement new components/hooks
// 3. Update existing code to use new structure
// 4. Remove deprecated code
// 5. Update tests and documentation
```

#### 4. Quality Assurance After Each Change

**MANDATORY**: Run quality checks after addressing each comment or group of related comments:

```bash
# For code changes
make format                   # Prettier and qlty fmt
make lint-eslint              # ESLint
make lint-tsc                 # Static type checking
make test-unit-all            # Run all unit tests
make lint                     # Full linting suite (for significant changes)

# For component changes
make test-unit-client         # Verify client tests pass
make test-e2e                 # Check E2E tests (for user-facing changes)

# For visual changes
make test-visual              # Visual regression tests
```

#### 5. Documentation and Verification

Update documentation when comments suggest:

- Component API documentation changes
- README updates
- Inline code comments for clarity
- Architecture decision records
- Storybook stories for new components

Verify changes meet requirements:

- All tests pass with expected coverage
- No regressions introduced
- Code quality metrics maintained (ESLint, TypeScript)
- Architectural boundaries respected (module structure)

#### 6. Comment Response Strategy

Reply to comments systematically:

- **Questions**: Provide clear, concise answers
- **Implemented suggestions**: Reply with commit hash that addresses the comment
- **Complex refactoring**: Explain approach taken and reference relevant commits
- **Cannot implement**: Explain technical constraints and propose alternatives

### Advanced Code Review Patterns

#### Handling Conflicting Comments

- Prioritize architectural concerns over stylistic preferences
- Discuss conflicting suggestions with reviewers before implementing
- Document decisions in commit messages or PR comments

#### Large-Scale Refactoring

- Create separate commits for each logical change
- Maintain backward compatibility when possible
- Update tests incrementally with code changes
- Use feature flags for risky changes

#### Performance and Security Comments

- Address security concerns immediately with highest priority
- Benchmark performance changes when suggested (use Lighthouse, K6)
- Document performance trade-offs in code comments

### Integration with Development Workflow

#### Before Starting Code Review Refactoring

```bash
git status                  # Ensure clean working directory
git pull origin main        # Get latest changes
make pr-comments           # Get current comment status
```

#### During Refactoring

```bash
# Work on one comment or related group at a time
# Commit frequently with descriptive messages
# Reference comment URLs in commit messages for traceability

# Example commit message:
git commit -m "refactor(auth): extract validation to custom hook

Addresses review comment: https://github.com/org/repo/pull/123#discussion_r456789
- Created useFormValidation hook
- Updated LoginForm to use new hook
- Added unit tests for hook logic"
```

#### After Completing All Comments

```bash
make format                # Prettier and qlty fmt
make lint                  # Full quality check
make test-unit-all         # Verify all tests pass
make pr-comments           # Verify no new unresolved comments
git push                   # Push all changes
```

### Example Workflow: Addressing Multiple Comment Types

```bash
# Step 1: Get all comments
make pr-comments > review-comments.txt

# Step 2: Address committable suggestions first
# Comment: "Suggestion: Extract this validation logic to a separate function"
# Implementation:
#   - Create new validation function
#   - Update component to use it
#   - Commit: "refactor: extract email validation to helper function"

git add src/modules/user/features/auth/utils/validators.ts
git add src/modules/user/features/auth/components/form-section/auth-forms/login-form.tsx
git commit -m "refactor: extract email validation to helper function

Per review suggestion in PR #123"

# Step 3: Run quality checks
make lint-eslint
make test-unit-client

# Step 4: Address LLM prompts
# Comment: "Consider using React Hook Form for better form state management"
# Implementation:
#   - Research React Hook Form integration
#   - Refactor form to use hook
#   - Update validation logic
#   - Add tests

# Step 5: Push changes
git push origin feature/user-authentication

# Step 6: Reply to comments on GitHub
# - Mark resolved comments
# - Provide commit SHAs for reference
# - Ask follow-up questions if needed
```

### Code Review Quality Metrics

Track these metrics to ensure thorough review responses:

- **Resolution Rate**: Percentage of comments addressed
- **Time to Resolution**: Average time from comment to fix
- **Test Coverage**: Maintained or improved after refactoring
- **Regression Rate**: Number of new issues introduced by changes

### Common Review Comment Patterns in This Project

#### Pattern 1: TypeScript Type Safety

**Common Comment**: "Add proper TypeScript types instead of using `any`"

**Solution**:

```typescript
// Before
const handleSubmit = (data: any) => { ... }

// After
interface LoginFormData {
  email: string;
  password: string;
}

const handleSubmit = (data: LoginFormData) => { ... }
```

#### Pattern 2: Component Decomposition

**Common Comment**: "This component is too large, consider splitting it"

**Solution**:

```typescript
// Extract subcomponents
// Create: UILoginFormHeader, UILoginFormFields, UILoginFormActions
// Update tests for each new component
```

#### Pattern 3: Hook Extraction

**Common Comment**: "Extract this logic into a custom hook"

**Solution**:

```typescript
// Create: src/modules/user/features/auth/hooks/use-login-form.ts
// Update component to use hook
// Add tests: tests/unit/modules/user/features/auth/hooks/use-login-form.test.ts
```

#### Pattern 4: Error Handling

**Common Comment**: "Add proper error handling for this API call"

**Solution**:

```typescript
try {
  const result = await loginAPI.login(credentials);
  return result;
} catch (error) {
  if (isApiError(error)) {
    // Handle specific API errors
    if (error instanceof ValidationError) {
      setFieldErrors(error.errors);
    }
  }
  throw error;
}
```

#### Pattern 5: Internationalization

**Common Comment**: "Hardcoded strings should be internationalized"

**Solution**:

```typescript
// Add to src/modules/user/features/auth/i18n/en.json
{
  "login.title": "Sign In",
  "login.submit": "Log In"
}

// Update component
import { useTranslation } from 'react-i18next';

const { t } = useTranslation();
<h1>{t('login.title')}</h1>
```

Mirror every new key into `uk.json`, then run `make i18n-generate` and commit the refreshed
`src/i18n/localization.json`. `make lint-i18n` fails the pull request on a key present in one
locale only, on a stale merged catalog, and on a `t()` key that no locale defines.

Dates, numbers, currency, percentages, and relative time inside translations use the
registered i18next formatters (`{{value, datetime}}`, `{{value, currency}}`,
`{{value, percent}}`, `{{value, relativetime}}`) instead of pre-formatted strings — see
"Locale-aware Intl formatting (issue #155)" under Architecture Patterns.

## Architecture Patterns

### No static methods or free functions (issues #100, #89, #180)

Non-React application code (services, repositories, mappers, factories, stores, utilities
under `src/**/*.ts`) must **not** use `static` class members, standalone (free)
functions, or **function-valued properties of a top-level object literal**
(`export default { map(r) { … } }`). Convert them to **instance methods on an injectable
class** so collaborators can be swapped for mocks/spies through the tsyringe DI container
instead of via module mocking.

- **Behavioral collaborators** → `@injectable()` class + token in the owning area's
  `tokens.ts` + registration in that area's `di.ts` composition root (issue #109), resolved
  with `@inject`/`container.resolve`.
- **Render-path state helpers** that must stay container-free for the auth-page
  Lighthouse budget (`auth-store-selectors`) → instance class exported as a **module
  singleton** (`export default new X()`); call sites remain `X.method(...)` and no tsyringe
  enters the paint path. The stores themselves are Zustand hooks in `use-*-store.ts` files
  (`use-auth-store.ts`, `use-connectivity-store.ts`), exempt like any hook.
- **Pure helpers / validators / type guards / style helpers / lazy loaders** → instance
  methods on a singleton class, never free functions.
- **Exempt:** React components (`*.tsx`, incl. class error boundaries using
  `static getDerivedStateFromError`) and hooks (`use-*.ts` / `use-*.tsx`).

Enforced by an ESLint `no-restricted-syntax` gate in `eslint.config.mjs` (scoped to
`src/**/*.ts`, ignoring `use-*`), run by `make lint-eslint` and the `static testing`
workflow. Fix violations by refactoring — never with `eslint-disable`. In tests, inject a
mock collaborator (or pass a stub to the constructor / resolve from a child container)
rather than mocking the module.

Call a singleton's methods **on the singleton** and pass the object itself to collaborators
— never a destructured or otherwise detached method reference. A prototype method loses its
receiver and throws at runtime, and TypeScript cannot see it because these action
interfaces type their members as plain function properties. Pin the receiver in tests with
`expect(spy.mock.contexts).toEqual([theSingleton])`.

This gate is the canonical enforcement of the **only classes outside React components**
convention (issue #89, closed as covered here): banning free functions in non-React `.ts`
makes all such logic class-encapsulated, so #89 needs no separate ESLint or
dependency-cruiser rule. The dependency-cruiser placement rule #89 originally proposed is
superseded — dep-cruiser reasons about the import graph, not whether a module's exports are
classes, and the blanket ESLint ban is stricter than the helper-zone carve-out #89 sketched.
Issue #180 closed the common statically-detectable half of #89's residual (top-level
object-literal methods, including `as const` / `satisfies` wrappers). What stays a
**review-gate** concern — deliberately unmatched, so idiomatic nested MUI `sx` callbacks
and zustand-style slices are not flagged — is nested (depth > 1) object literals,
`Object.freeze()`-wrapped literals, and dynamically assigned methods (`obj.method = fn`).

### Class naming convention: role → pattern suffix (issue #129)

Every class in non-React `src/**/*.ts` is named `<DomainNoun…><RecognizedPatternSuffix>` —
PascalCase, singular, the suffix naming the **role** and the nouns the **domain**, and the pair
must be true (a `*Mapper` maps, a `*Factory` constructs). The approved suffixes and their
pattern lineage are the single source of truth in `config/class-naming-policy.js`, mirrored by
the table in `CLAUDE.md` ("Class naming convention"); an ESLint `no-restricted-syntax` gate at
`error` bans the vague names and requires an approved suffix, and
`tests/unit/tooling/class-naming-gate.test.ts` fails the build if the table and the policy
disagree.

```ts
// BAD — role hidden, invites a grab-bag of unrelated methods
class AuthManager {}
class ErrorHelper {}
class HttpUtils {}
class ResponseData {}
class Service {}

// GOOD — domain noun + recognized pattern suffix; the role is self-evident
class ApiErrorFactory {}
class EmailValidator {}
class ApiErrorGuard {}
class RegistrationResponseMapper {}
class FetchHttpsClient {}
```

Before creating or renaming a class: state its single role in one sentence, pick the matching
suffix from the table — or add the closest GoF / DDD / enterprise suffix to the policy file and
the table **in the same change**, with its rationale — keep the DI token and the kebab-case file
name in sync with the class name, and fix a lint finding by renaming, never with a suppression.
`Manager`, `Helper`, `Util(s)`, `Data`, `Info`, `Common`, `Misc`, `Stuff`, `Wrapper`, `Object`
and a domain-less bare `Service` are banned outright; an abstract `Base*` superclass is the one
allowlist carve-out. The gate is syntactic — it cannot tell whether a `*Mapper` really maps — so
role ↔ name truthfulness stays a review concern, as does the naming of classes inside `use-*.ts`
hook files, which the `src/**/*.ts` gate ignores.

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

### Runtime Configuration and Feature Flags (issue #145)

`@vilnacrm/platform-module/env` is build-time (`REACT_APP_*` inlined by RSBuild — changing one needs
a rebuild). `@vilnacrm/platform-module/runtime-config` is runtime: an inline JSON block in
`public/index.html` that the production container entrypoint rewrites from `APP_CONFIG_*` variables
at start-up, so the same tested artifact is promoted across environments. Runtime values win over
build-time defaults.

It is split in two layers for the same reason `@vilnacrm/platform-module/env` is — `zod` must not reach
the auth paint path (measured: `zod` adds 62 kB raw to the eager entrypoint, `zod/mini` 45 kB,
against a 470 kB budget and a mobile Lighthouse floor of 0.84):

```typescript
// Paint path / any zod-free code — dependency-free, synchronous, memoized
import appConfigSource from '@vilnacrm/platform-module/runtime-config';

// Container-resolved code — zod-validated, frozen, fails fast
@injectable()
export default class GraphQLUrl {
  constructor(@inject(RUNTIME_TOKENS.AppConfig) private readonly appConfig: AppConfigReader) {}
}
```

Both `RUNTIME_TOKENS.AppConfig` and `RUNTIME_TOKENS.FeatureFlagService` are registered with
`useValue` over module singletons rather than decorated `@injectable()` — the observability
render-path pattern (issue #115).

Components read a flag through `useFeatureFlag(name)` (`@/hooks/use-feature-flag`), the
container-free bridge; `name` is a `FeatureFlag` union member, so a typo is a compile error. No
flag is declared today: `forgotPassword`, the last one, was removed in #309, and an environment
that still sets `APP_CONFIG_FLAG_FORGOT_PASSWORD` to a non-empty value fails container start.
Container start fails on two flag shapes (`scripts/render-app-config.js`): an `APP_CONFIG_FLAG_*`
name that matches no declared flag, and a declared flag whose value is not exactly `true` or
`false`. The user settings page (issue #330), its three coming-soon sub-pages and their app-shell
entry points (issue #362), and the page's two-factor section (issue #331) ship without a flag.

Adding a flag means declaring it in four places — the `FeatureFlag` union
(`src/platform/types/runtime-config/feature-flag.ts`), `FEATURE_FLAG_DEFAULTS`
(`feature-flag-service.ts`), `app-config-schema.ts`, and the committed block in
`public/index.html` — plus `APP_CONFIG_FLAG_<UPPER_SNAKE_NAME>` in the tracked `.env.example`
(and your local `.env`) and the `prod` service in `docker-compose.test.yml`.
`tests/unit/tooling/runtime-config-contract.test.ts` fails the build when those drift.
Flags default **off**, and the full lifecycle (introduce → roll out → remove) is in
[`docs/feature-flags.md`](docs/feature-flags.md).

### Locale-aware Intl formatting (issue #155)

The template is bilingual (uk primary, en fallback), so every user-facing date, number,
currency amount, percentage, and relative time renders through one locale-aware boundary —
`src/platform/lib/locale-formatter/` — never through raw `toLocaleString()` /
`toLocaleDateString()` / `toLocaleTimeString()` calls or ad-hoc `new Intl.*Format(...)`
construction at call sites. Scattered call-site construction drifts locales (en-US defaults
under a uk primary locale), defeats formatter caching, and makes output impossible to pin in
tests.

How to format, by context:

- **Translation strings** → use the i18next formatters registered in `src/i18n.js`
  (`date`, `datetime`, `number`, `currency`, `percent`, `relativetime`):
  `"updated_at": "Last updated {{value, datetime}}"`, `"price": "Price: {{value, currency}}"`
  (see `src/features/example/i18n/`). Components pass the raw value:
  `t('formatting.updated_at', { value: new Date(timestamp) })`.
- **Non-translation logic (services, repositories, stores)** → inject the
  `@injectable()` `LocaleFormatterService` adapter via
  `LOCALE_FORMATTER_TOKENS.LocaleFormatterService` (its own `di.ts` composition root,
  issue #109) and call `date` / `dateTime` / `number` / `currency` / `percent` /
  `relativeTime`.
- **Paint-path / container-free code** → import the `localeFormatterCore` module
  singleton from `@vilnacrm/platform-module/locale` (the same two-layer
  split as observability: the core is tsyringe-free, so `src/i18n.js` stays light).

The core caches `Intl.DateTimeFormat`, `Intl.NumberFormat` (decimal, currency, percent),
and `Intl.RelativeTimeFormat` instances keyed by locale + options, and resolves the locale
as: explicit argument → active i18next language → `rawEnv.mainLanguage()` (default `uk`).
Presets: medium date style, short time style, `UAH` with a narrow symbol (`currency` takes
an optional ISO 4217 code), `numeric: 'auto'` relative time. Extend the service with a new
preset instead of passing one-off options at call sites.

Enforced by an ESLint `no-restricted-syntax` gate in `eslint.config.mjs`
(`noRawIntlSelectors`, re-included in every overlapping block that carries the shared
selector spreads — the type-only-file override forbids all runtime syntax, so it needs no
Intl selectors — and lifted only inside `src/platform/lib/locale-formatter/`), run by
`make lint-eslint` and the `static testing`
workflow. Tests are exempt — they construct `Intl` formatters freely and pin **exact**
uk/en outputs as fixed contracts (hardcoded literals per the Faker convention, e.g.
`1234.5` → `1 234,50 ₴` (uk, U+00A0 separators) vs `₴1,234.50` (en)). Fix violations by
routing through the formatter — never with `eslint-disable`.

### Collaborators arrive through DI, never through a value import (issue #130)

Inside a class in a logic directory, the only behavioral collaborators a method may invoke are
those received through DI. The logic directories are `LOGIC_SOURCE_GLOBS` (with the matching
`LOGIC_SOURCE_PATHS` regexes) in `config/di-collaborator-paths.js`: the platform areas
`src/platform/lib/{api-errors,https-client,resilience,error-handling,error-reporting}/**`,
`src/platform/lib/{security-events,locale-formatter,observability}/**`,
`src/platform/utils/error-parsing/**` and `src/platform/features/*/{stores,transformers,utils}/**`;
the user module's Apollo link factory, text scrubbers and user-service transport
(`src/modules/*/lib/{apollo,scrubbing,user-service}/**`); `src/modules/*/store/**`,
`src/modules/*/transformers/**` and
`src/modules/*/features/*/{data-providers,repositories,stores,transformers,utils}/**`.
`src/services/**` and `src/utils/**` are still listed as retained globs for new code, but neither
folder holds a file today. The ESLint selector reads `LOGIC_SOURCE_GLOBS` and dependency-cruiser
reads `LOGIC_SOURCE_PATHS`, so a new `src/platform/lib/<area>/` is fully gated only once both lists
name it; new `src/platform/features/*/{stores,transformers,utils}` are covered already. Never
`import SomeService from '…'` and call it — add a token to the owning area's `tokens.ts`,
register it in that area's `di.ts` (issue #109), and `@inject(TOKENS.X)` it. If the import is
only an annotation, make it `import type` (issue #88).

Allowed value imports: `import type` (always), the base class you `extend`, `tsyringe` /
`reflect-metadata`, token modules, config data (`@vilnacrm/platform-module/env`,
`@/routes/route-paths`), domain/transport error classes, constant maps (`response-messages`,
`error-codes`), runtime data contracts (`response-schemas`, `*-mutation` / `*-query`), the
module/feature public barrels (`@/modules/<m>`, `@auth`), and pure leaf libraries (`uuid`).

Third-party policy is **(A) adapter + token**, enforced as an allowlist: only `tsyringe`,
`reflect-metadata`, and `uuid` may be value-imported inside a logic class. Everything else goes
behind an adapter: Apollo through `ApolloLinkFactory` (the link chain) and `SessionLinkFactory`
(the Bearer token and the 401 sign-out link), behind `AUTH_TOKENS.ApolloClient` — the two files
`RESTRICTED_LIBRARY_ADAPTERS` lists; Sentry and `web-vitals` through the observability boundary;
zod schemas declared in a `response-schemas` contract module and passed to collaborators as data.

Never push the DI container into the auth paint path: do not eager-import
`dependency-injection-config.ts`, and do not convert a container-free render-path singleton into a
container-resolved class. Those inside a gated directory (`auth-store-selectors`,
`response-schemas`, `map-registration-error`, `load-registration-notification`,
`registration-handlers-factory`, `auth-error-reporter`,
the social sign-in `social-sign-in-flow-source`, `social-sign-in-navigator` and
`social-callback-view-mapper`,
`boundary-error-reporter` (the reporter the paint-path error boundaries receive by prop,
issue #116), `locale-formatter-core`, the `security-event-core` and its
`auth-failure-monitor` leaf, the observability
core/correlation-id/sentry-client/sentry-config/pii-scrubber/pii-text-scrubber/web-vitals leaves,
the session
the sign-in submit and the e-mail link redeem end (`auth-session-provider`), the chip's
current-user read (`current-user-client`, `current-user-source`, issue #362), the session renewer
the auth route contract provides (`session-renewal-adapter`) and the e-mail link redeem (`email-token-redeem-handler`,
PR #416)) are exempt by
explicit path in `EXEMPT_RENDER_PATH_FILES`. Hooks such as `use-auth-state` and
`use-failure-capture` sit inside gated directories and are carved out by the
structural `react-hooks` entry in `EXEMPT_PATTERNS` (`src/**/use-*.ts`) — that entry is
load-bearing, so do not delete it. The validator singletons live in
`src/modules/user/lib/validations/`, which no `LOGIC_SOURCE_GLOBS` entry matches, so they need no
policy entry.

Enforced by two layers reading that one policy file: an ESLint `no-restricted-syntax` selector and
the dependency-cruiser rule `injectable-classes-no-value-imports`, both under `make lint`, plus
the rule-rot guard `tests/unit/tooling/di-collaborator-gate.test.ts`. Component-side (`.tsx`)
consumption is the disjoint companion gate #128 (`components-no-direct-injectable-import`) — do
not duplicate it here. Never satisfy the gate with `eslint-disable`, `depcruise-ignore`, or
`@ts-ignore`.

Residual review-gate concerns the gate cannot see: a fat base class smuggling behavior past
`extends` (prefer composition), collaborators laundered through a barrel re-export or an object
literal's method, and wiring that registers the wrong implementation behind the right token.

### Dependency Injection Pattern

Per-module / per-infra composition roots (issue #109): tokens and registrations are
owned by each area, not centralized. `src/config/dependency-injection-config.ts` is a
thin aggregator that only collects the registrars; `ShellRegistrarSource` hands them to the
platform holder `containerProvider` (`@vilnacrm/platform-module/di/container`), which applies them on
`load('shell')` (issue #419). The notifications module owns its own root,
`src/modules/notifications/config/{di,tokens}.ts` (`NOTIFICATION_TOKENS`, issues #391, #419),
which `DI_COMPOSITION_ROOTS` matches like every other module root.

```typescript
// 1. Declare the token in the owning area's token module, e.g. src/platform/lib/my-area/tokens.ts
const MY_AREA_TOKENS = Object.freeze({
  MyService: Symbol('MyService'),
} as const);
export default MY_AREA_TOKENS;

// 2. Create the injectable service
import { injectable } from 'tsyringe';

@injectable()
export class MyService {
  doSomething() {
    // Implementation
  }
}

// 3. Register it in that area's composition root, src/platform/lib/my-area/di.ts
import type { DependencyContainer } from 'tsyringe';
import type { ModuleRegistrar } from '@vilnacrm/platform-module/di/types';
import MyService from './my-service';
import MY_AREA_TOKENS from './tokens';

class MyAreaRegistrar implements ModuleRegistrar {
  public register(container: DependencyContainer): void {
    container.registerSingleton(MY_AREA_TOKENS.MyService, MyService);
  }
}
export default new MyAreaRegistrar();
// then add "./my-area/di" and "./my-area/tokens" to the "exports" map of src/platform/package.json
// (code outside the platform may reach only declared entries) and add `myAreaRegistrar`, imported
// from '@vilnacrm/platform-module/my-area/di', to src/config/dependency-injection-config.ts

// 4. Resolve once at the composition root and inject the dependency
//    (React components, stores, and store actions never call container.resolve themselves)
const myStoreFactory = new MyStoreFactory();
export const useMyStore = myStoreFactory.create(container.resolve(MyStoreActions));
```

#### Components: `useService(token)` is the only bridge (issue #128)

A `.tsx` component obtains a behavioral collaborator through `useService` from
`@vilnacrm/platform-module/di` — never `new MyService()`, never a value-import of an injectable class
(`import type` is fine for annotations):

```typescript
import { useService } from '@vilnacrm/platform-module/di';
import MY_AREA_TOKENS from '@vilnacrm/platform-module/my-area/tokens';

export default function MyWidget(): JSX.Element {
  const service = useService<MyService>(MY_AREA_TOKENS.MyService);
  // …
}
```

`useService` is a hook — call it at the top level of a component or of another hook, never at
module scope. Add the token, register the class in the owning area's `di.ts`, and (for a new
area) add that registrar to the array in `src/config/dependency-injection-config.ts` **before**
resolving it — an unregistered token throws, and the route that renders the component awaits
`containerProvider.load('shell')` in its loader so the holder is loaded first. Do not invent an
ad-hoc module singleton of a behavioral class for a component. In component
tests, swap the collaborator by registering a mock against the token
(`container.register(TOKENS.X, { useValue: mock })`) or by jest-mocking
`@vilnacrm/platform-module/di`.

Two `make lint` gates enforce this on `src/**/*.tsx`: an ESLint `no-restricted-syntax`
selector (built-in constructors allowlisted) and dependency-cruiser
`components-no-direct-injectable-import`. Carve-outs — the auth render path, the route shell,
and the app entrypoint — are container-free by design; leave their module singletons alone and
never eager-import the container into the auth paint path (`no-paint-path-import-di-bridge`
enforces that). The root error boundary is no longer a carve-out (issue #116): `UIErrorBoundary`
takes its `reporter` by prop from `src/index.tsx` and value-imports only
`src/platform/lib/reliability/**`, so it passes both gates as written. Hooks (`use-*.ts`) are
outside the static gate; that is not license to `new` a collaborator there — expect review to
flag it. Never satisfy either gate with `eslint-disable`, a dependency-cruiser ignore, or
`@ts-ignore`.

### Client-state store pattern (Zustand, ADR-002)

State is one of three categories — server (a repository over Apollo / `HttpsClient`),
client/UI (a Zustand store), session (the platform `sessionStore`) — and the category decides the
primitive; the decision rule and a worked example per category are in
[`docs/state-architecture.md`](docs/state-architecture.md). A client/UI store is created with
`create<State>()(…)` and no middleware in a `use-*-store.ts` hook file, with named patch types
at every writer; React reads it through a selector. `zustand` is imported from its root
specifier only (no `persist`, no `devtools`), and a hand-rolled `useSyncExternalStore` fails
`make lint-eslint`. A test that writes a store calls `resetClientStores()`
(`tests/utils/reset-client-stores.ts`) in `beforeEach`. See
`src/modules/user/features/auth/stores/` for the reference store.

```typescript
// Store: src/modules/[Module]/features/[Feature]/stores/use-feature-filter-store.ts
export const CLEARED_FILTER: FeatureFilter = { query: '' };

const useFeatureFilterStore = create<FeatureFilter>()(() => ({ ...CLEARED_FILTER }));
export default useFeatureFilterStore;

// Hook: src/modules/[Module]/features/[Feature]/stores/use-feature-query.ts
export default function useFeatureQuery(): string {
  return useFeatureFilterStore((filter: FeatureFilter): string => filter.query);
}

// Writer: pass a named patch
useFeatureFilterStore.setState({ query } satisfies FeatureFilterPatch);
```

Server-backed actions stay off the store: the composition root
(`stores/index.ts` in the auth feature) resolves the DI graph behind a dynamic `import()`
on the first action and hands the injected actions class the store instance — never call
`container.resolve` inside a store or its React hooks.

### API Error Handling Pattern

The error classes live in the platform staging package (`src/platform/lib/api-errors/`, issue #419).
Shell and module code alike import them through the `@vilnacrm/platform-module/api-errors` key and
narrow with `instanceof`:

```typescript
import { ApiError } from '@vilnacrm/platform-module/api-errors';

if (error instanceof ApiError) {
  console.error(error.code, error.status, error.message);
}
```

The concrete subclasses come from the same key. Check them before the `ApiError` base class:

```typescript
import { ApiError, ValidationError } from '@vilnacrm/platform-module/api-errors';

if (error instanceof ValidationError) {
  console.error('validation failed', error.status);
} else if (error instanceof ApiError) {
  console.error(error.code, error.message);
}
```

The structural guard `apiErrorGuard` (`src/platform/lib/api-errors/is-api-error.ts`) is internal to
the platform package: it has no `exports` entry, so shell and module code cannot import it.

### Component Creation Pattern

```typescript
// UI component: src/components/UIComponentName.tsx
import React from 'react';
import { styled } from '@mui/material/styles';

const StyledComponent = styled('div')(({ theme }) => ({
  // Emotion styles
  padding: theme.spacing(2),
}));

interface UIComponentNameProps {
  // Props definition
}

export const UIComponentName: React.FC<UIComponentNameProps> = (props) => {
  return <StyledComponent>{/* Implementation */}</StyledComponent>;
};

// Always prefix reusable UI components with "UI"
```

## Mandatory Test-Scenario Coverage Policy

This policy is a hard requirement, not advice. It applies to **every AI agent** (Claude
Code, Codex, GitHub Copilot, Cursor, and any other assistant) whenever you **write or
update tests** — when adding a feature, changing behavior, or fixing a bug. Adding only a
happy-path test is **not** adequate coverage and does **not** make the work done.

Follow the five steps below in order. Skipping a scenario class or step is allowed **only**
with a recorded, concrete justification (see Step 3) — never by silent omission.

**Every test you write must be alive and asserting (issue #167).** `make lint-eslint` fails
on a skipped (`.skip` / `.fixme` / `xit`), focused, or assertion-free test, and on `expect`
nested inside a conditional. To narrow a discriminated union, use the throwing helpers in
`tests/utils/assert-result.ts` (`assertOk`, `assertError`, `assertInstanceOf`) instead of
an `if`; for throwing calls use `expect(...).toThrow(...)` /
`await expect(...).rejects.toThrow(...)`, or capture the error unconditionally with
`.catch((caught: unknown) => caught)` and assert on it. A shared assertion helper is
declared through `assertFunctionNames` / `assertFunctionPatterns` (`expect*` for Jest and
Playwright, `take*Snapshot` for visual specs) — never through a suppression.

### Step 1 — Pick the Right Test Layer

Choose the layer(s) that actually exercise the change; a single change often needs more
than one. Match the change to the suite and run its verification command:

| Test layer          | Use it for                                | Command                 |
| ------------------- | ----------------------------------------- | ----------------------- |
| Client unit (jsdom) | Components, hooks, stores, client utils   | `make test-unit-client` |
| Server unit (node)  | Apollo resolvers, GraphQL mock behavior   | `make test-unit-server` |
| Integration         | Cross-module flows, DI wiring (100% gate) | `make test-integration` |
| E2E (Playwright)    | User-facing flows end to end (Mockoon)    | `make test-e2e`         |
| Visual regression   | Any change to rendered UI or styling      | `make test-visual`      |

`make test-e2e` and `make test-visual` each run five Playwright projects: the desktop
`chromium` / `firefox` / `webkit` matrix plus `mobile-chrome` (Pixel 7) and `mobile-safari`
(iPhone 14), the latter scoped to `tests/e2e/mobile` and `tests/visual/mobile`. No separate
command or workflow gates the mobile lane.

Add a specialized suite when the change touches its concern: `make test-mutation` (test
strength), `make test-memory-leak` (leaks / OOM), `make test-load` (traffic, K6), and
`make lighthouse-desktop` / `make lighthouse-mobile` (performance, a11y, best practices).

`make test-memory-leak` is binding: memlab's `findLeaks()` verdict decides the exit code, a
scenario file that exports nothing fails, and zero executed scenarios fails instead of passing
vacuously. Waive a third-party false positive only through a reviewed `trace` + `reason` entry in
`tests/memory-leak/leak-allowlist.json`.

`make test-mutation` runs the full, gated Stryker suite locally. In CI it is sharded across a 96-way
matrix (`make test-mutation-shard`) and a final job merges the per-shard reports and re-enforces the
same `break` threshold (`make merge-mutation-reports`) — same gate, much faster. Lighthouse runs
as a desktop/mobile matrix, and every workflow cancels superseded runs via `concurrency`. See
CONTRIBUTING.md ("CI speed and the mutation-testing gate") for the full flow.

### Step 2 — Cover Every Applicable Scenario Class

For each layer you touch, cover all three scenario classes that apply to the change.
Positive coverage on its own is never enough:

1. **Positive / happy path** — valid input and expected success behavior.
2. **Negative / invalid / failure path** — invalid input, validation failures, and error,
   loading, timeout, and retry handling.
3. **Boundary / edge cases** — empty, null, undefined, and partial-data states, plus
   boundary values and off-by-one behavior.

Walk this checklist and add coverage for every item the change can reach:

- [ ] Valid input / expected success behavior
- [ ] Invalid input / validation failures
- [ ] Empty, null, undefined, and partial-data states
- [ ] Loading, timeout, retry, and error handling
- [ ] Permission / auth / role-sensitive flows
- [ ] Boundary values and off-by-one behavior
- [ ] Locale / i18n-sensitive behavior (uk primary, en fallback)
- [ ] Touch / mobile-device behavior for UI changes — `tap()` interaction, tap-target size,
      and a keyboard-shrunk viewport (`tests/e2e/mobile/`, issue #154)
- [ ] Visual regressions for UI changes (`make test-visual`)
- [ ] Previously fixed bug regression coverage (see Step 4)

### Step 3 — Document Any Skipped Scenario Class

If a scenario class or checklist item genuinely does not apply, record it explicitly with a
concrete reason — in the test file (as a comment), the PR description, or your task summary.
Use the same `Not applicable: <reason>` convention as the Mandatory Skill Check. A bare
"not applicable" with no reason, or silent omission, does not satisfy this policy.

Example: `Boundary/edge — Not applicable: presentational component with no inputs, state, or branches.`

### Step 4 — Regression Coverage Is Mandatory for Bug Fixes

When you fix a bug, add a regression test that fails before your fix and passes after it.
This is mandatory unless there is a concrete, recorded reason a test cannot reasonably be
added (for example, the defect lives in third-party infrastructure you do not control).
Document that reason as in Step 3, and cover the previously broken scenario in the layer
that best reproduces it (usually client or server unit, sometimes E2E or visual).

### Step 5 — Verify Before Calling Test Work Done

Test work is not "done" until the relevant verification commands have actually been run and
pass. Run the layer commands you touched, then the project gate:

```bash
make format           # Prettier + qlty fmt (run before lint)
make test-unit-all    # Client + server unit suites
make test-integration # Integration suite (global 100% coverage gate)
make test-e2e         # User-facing flows (for UI / behavior changes)
make test-visual      # Visual regression (for UI / styling changes)
make lint             # Full gate: ESLint, TS, markdown, deps, metrics
```

Run only the suites the change affects, but never skip a suite that does apply. For CI
parity, prefix unit runs with `CI=1` (for example, `CI=1 make test-unit-all`).

## Testing Strategies

> These strategies operate under the Mandatory Test-Scenario Coverage Policy above: for every
> suite below, cover positive, negative, and edge cases (or record a concrete "Not applicable"
> reason) and run the verification commands before calling test work done.

### Unexpected console output fails Jest (issue #192)

Every Jest setup file installs `jest-fail-on-console` via `installConsoleGate()`, so an
unexpected `console.error` or `console.warn` emitted while a test runs **fails that test**. The
apollo-server node suite gates `error` only; `log` / `info` / `debug` are never gated. This
closes the channel ESLint's `no-console` cannot see: React `act()` warnings, missing list
`key`s, invalid DOM nesting, and i18next `missingKey` output.

When a test legitimately drives a path the application logs on, spy on it **and assert it**,
scoped to that single test — never a file-wide `beforeEach`. An `act()` warning is a real bug in
the test: await the update rather than spying it away. `tests/console-gate/allowlist.ts` is the
only escape hatch and is reviewed as a defect suppression.

Full rules: "Unexpected console output fails the suite (issue #192)" in [CLAUDE.md](CLAUDE.md)
and [tests/console-gate/README.md](tests/console-gate/README.md).

### Unit Testing Best Practices

1. **Test file location**: Mirror `src/` structure in `tests/unit/`
   - Component test: `tests/unit/platform/components/ui-button/ui-button.test.tsx`
   - Service test: `tests/unit/platform/lib/https-client/fetch-https-client.test.ts`

2. **Client vs Server tests**:

   ```bash
   # Client (jsdom environment)
   docker compose exec -T dev env CI=1 TEST_ENV=client node ./node_modules/jest/bin/jest.js tests/unit/components/

   # Server (node environment)
   docker compose exec -T dev env CI=1 TEST_ENV=server node ./node_modules/jest/bin/jest.js tests/apollo-server/
   ```

3. **Mock external dependencies**:

   ```typescript
   jest.mock('@/platform/lib/https-client/fetch-https-client');
   const mockHttpsClient = FetchHttpsClient as jest.MockedClass<typeof FetchHttpsClient>;
   ```

4. **Test coverage requirements**: >80% line coverage on new code is a floor, not the
   bar. It never substitutes for the scenario-class coverage (positive, negative, edge)
   required by the Mandatory Test-Scenario Coverage Policy above.

### E2E Testing with Playwright

1. **Test structure**: `tests/e2e/[feature].spec.ts`; touch-interaction specs go in
   `tests/e2e/mobile/` (issue #154), which the `mobile-chrome` (Pixel 7) and `mobile-safari`
   (iPhone 14) projects run exclusively — the desktop projects carry
   `testIgnore: '**/mobile/**'`, so a spec placed there gets `isMobile`, `hasTouch`, the
   mobile UA and real DPR, and must be driven with `tap()` rather than `click()`.
2. **Use Mockoon**: API responses are mocked via `docker-compose.test.yml`
3. **Page Object pattern**:

   ```typescript
   // tests/e2e/pages/LoginPage.ts
   export class LoginPage {
     constructor(private page: Page) {}

     async login(email: string, password: string) {
       // Query by user-facing semantics — source ships no data-testid (issue #90).
       await this.page.getByLabel('Email').fill(email);
       await this.page.getByLabel('Password').fill(password);
       await this.page.getByRole('button', { name: 'Sign in' }).click();
     }
   }
   ```

4. **Run specific test**:

   ```bash
   docker compose -f docker-compose.test.yml exec playwright \
     bunx playwright test tests/e2e/login.spec.ts
   ```

5. **Every route needs a spec**: adding a key to `src/routes/route-paths.ts` or
   `src/modules/user/lib/route-paths.ts` without a row in `tests/e2e/route-coverage.tsv` fails
   `make check-e2e-route-coverage`, the first step of the `e2e testing` job (issue #169). Name the
   covering spec, or allowlist the route with a reason.

6. **Flakes are not free**: pull-request runs use `retries: 0`, so an intermittent test is a hard
   red. The scheduled `nightly flake audit` re-runs both suites with retries on and a zero flake
   budget, so a retried pass is caught there too (issue #186). Never satisfy either by raising
   `FLAKE_BUDGET`, re-running, or re-baselining — fix the nondeterminism.

### Visual Regression Testing

1. **Update snapshots**: `make test-visual-update`
2. **Review changes**: Check `tests/visual/.playwright/` for diffs
3. **Only update when intentional**: Don't blindly accept visual changes
4. **Scope new baselines**: a full-matrix visual spec generates 13 screen sizes × 3 browsers = 39
   binaries. For a static page, follow the `notFound` / submit-loader precedent and use a small
   local screens array instead; regenerate with a spec-scoped `--update-snapshots`, never the
   repo-wide `make test-visual-update`, then re-run **without** the flag and require green.
5. **Mobile baselines**: `tests/visual/mobile/` holds the device-emulated baselines for `/sign-in`,
   `/sign-up`, `/password-recovery` and `/password-reset` (`auth.spec.ts`), the three error pages
   (`error-pages.spec.ts`), `/settings` (`settings.spec.ts`) and the eight coming-soon sections
   inside the app shell — `/boards`, `/products`, `/orders`, `/contacts`, `/analytics`,
   `/settings/integrations`, `/settings/webhooks`, `/settings/billing` (`coming-soon.spec.ts`, issue
   #362) and the app shell states — home with the closed header, the drawer open on `/settings` and
   the user menu open (`app-shell.spec.ts`, issue #362) — recorded per mobile project with
   `scale: 'device'` so the real 2.625×/3× DPR raster is gated. Never reuse
   `take-visual-snapshot.ts` there — its `setViewportSize` call would discard the device viewport.

## Troubleshooting Guide

### Common Issues and Solutions

#### Issue: "Cannot find module '@/...'"

**Cause**: Path alias not resolved

**Solution**: Check these configs match:

- `tsconfig.paths.json` - TypeScript
- `rsbuild.config.ts` - RSBuild
- `jest.config.ts` - Jest tests

#### Issue: Tests fail with "reflect-metadata" error

**Cause**: DI container not initialized

**Solution**: Import `reflect-metadata` at test entry:

```typescript
import 'reflect-metadata';
import { container } from 'tsyringe';
```

#### Issue: Apollo Server not starting

**Cause**: GraphQL schema not downloaded

**Solution**:

```bash
make down
make start  # Re-downloads schema
```

Check `docker/apollo-server/schema.graphql` exists

#### Issue: E2E tests fail with network errors

**Cause**: Mockoon server not running

**Solution**:

```bash
docker compose -f docker-compose.test.yml up -d mockoon
docker compose -f docker-compose.test.yml logs mockoon
```

Verify Mockoon is on port 8080

#### Issue: Build fails with "out of memory"

**Cause**: Insufficient Node memory

**Solution**: Increase heap size:

```bash
export NODE_OPTIONS=--max-old-space-size=4096
make build
```

#### Issue: bun install fails

**Cause**: Wrong Node/Bun version

**Solution**:

```bash
node --version  # Should be >=24.11.0
bun --version   # Should be >=1.4.4
nvm use         # If using nvm
```

#### Issue: Tests pass locally but fail in CI

**Cause**: Environment differences

**Solution**:

- Set `CI=1` when running locally: `CI=1 make test-unit-all`
- Check `.github/workflows/` for CI-specific configurations
- Verify Docker containers match CI setup

### Debugging Workflows

#### Debug React Components

1. Add debug output:

   ```typescript
   console.log('Component props:', props);
   ```

2. Use React DevTools in browser

3. Check the auth state:

   ```typescript
   import { useAuthStore } from '@auth/stores';

   const authState = useAuthStore.getState();
   console.log('Auth state:', authState);
   ```

#### Debug Apollo Server

1. Check health endpoint: `curl http://localhost:4000/health`
2. Open GraphQL Playground: `http://localhost:4000/graphql`
3. View logs: `make logs`

#### Debug E2E Tests

1. Use UI mode: `make test-e2e-ui`
2. Add debug steps:

   ```typescript
   await page.pause(); // Pauses execution
   await page.screenshot({ path: 'debug.png' });
   ```

3. Check test artifacts: `tests/e2e/.playwright/results/`

## Performance Optimization

### Bundle Analysis

```bash
make build-analyze
# Prod build with the analyzer; writes dist/bundle-report.html (treemap) and
# dist/bundle-stats.json. Open the HTML file to inspect the bundle (no browser
# is launched — analyzerMode is 'static').
```

**Look for**:

- Large dependencies (>500KB)
- Duplicate packages
- Unused code

### Performance Budgets (issue #117)

Byte budgets are versioned in `config/performance-budget.json` (single source of truth,
mirrored in the `CLAUDE.md` table). Rspack `performance` hints (`hints: 'error'`) fail the
build when the raw entrypoint/asset budgets are exceeded; `scripts/bundle-size-report.mjs`
enforces the gzip budgets and the `bundle size` workflow posts a per-PR sticky size-delta
comment; both Lighthouse configs add `error`-level `resource-summary` budgets on top of the
unchanged category scores.

The sticky comment is posted for **same-repository PRs only** — the comment job is skipped
for fork PRs, whose `GITHUB_TOKEN` is read-only. The budget gate itself still runs and still
fails on a fork PR; the report is retrievable from the `bundle-size-report` build artifact.

```bash
make perf-budget    # Prod build + enforce the gzip byte budgets (fails on breach)
```

Every page-level route is code-split by the module-owned route registry (issue #105): each
route contract declares a dynamic `import()` loader named via `webpackChunkName`, the composer
wraps it in `React.lazy` and attaches a per-route `errorElement` (`<RouteError />`,
issue #116), and the route-level `Suspense` boundary in `root-layout.tsx` ships a non-null
deferred `RouteFallback`. `RouteError` dispatches on status first (issue #309):
`errorPageStatusDetector` reads a status from a router error response, a render-thrown
`Response` or a `data()` value — so a guard may throw `data(null, { status: 403 })` or navigate
to `/forbidden` — and renders the lazy designed `ErrorPage` for 403, 404 and 500 to 599, so a
5xx route response shows the 5xx page with only a homepage link and no in-place Try again —
unless the lazy `ErrorPage` chunk still fails after its retry, when `RouteErrorPage` falls back to
`RouteErrorFallback` and its retry or reload button for the original route error; every other
error renders `RouteErrorFallback` → `ErrorFallback` exactly as before. The
`performance serving` golden test (`tests/unit/tooling/performance-serving.test.ts`) fails CI if a
page loader loses its named dynamic `import()` or that boundary reverts to `fallback={null}`; the
issue-#116 ESLint selectors (`make lint-eslint`) fail a `fallback={null|undefined|false|true|""}`
or a `<Suspense>` without a `fallback` anywhere in `src/**`, and a router built outside
`src/routes/routes.tsx`. Satisfy a budget by reducing/splitting the bundle, never by raising a
limit without rationale or disabling the gate.

### Load Testing with K6

```bash
# Edit scenario in tests/load/config.json.dist
make test-load
make test-load-error-pages
```

**Scenarios**:

- `smoke`: 1-2 VUs, 1 min (sanity check)
- `average`: 10 VUs, 5 min (normal load)
- `stress`: 50+ VUs, 10 min (breaking point)
- `spike`: Rapid VU increase (traffic burst)

### Memory Leak Detection

```bash
make test-memory-leak
# Uses Memlab to detect leaks in scenarios
```

**Check**: `tests/memory-leak/reports/` for heap analysis

## Git Workflow

### Commit Message Convention

Follow conventional commits:

```bash
feat(module): add user registration
fix(auth): resolve token expiration issue
test(e2e): add login flow tests
chore(deps): update dependencies
docs(readme): update installation steps
```

### Commit Safety

- Do not commit or push markdown (`.md`) files unless the user explicitly requests it.

### Pre-commit Hooks

Husky runs automatically:

1. ESLint on staged files
2. TypeScript type checking
3. Prettier formatting

**Bypass (not recommended)**: `git commit --no-verify`

### Branch Strategy

- `main` - Production-ready code
- `develop` - Integration branch
- `feature/*` - New features
- `fix/*` - Bug fixes
- `tests/*` - Test improvements

## Module Development Checklist

When creating a new module:

- [ ] Generate it: `make new-module name=<kebab> feature=<kebab>` — never create the folders
      by hand. See [`docs/scaffolding.md`](docs/scaffolding.md).
- [ ] Add the printed registrar line to `src/config/dependency-injection-config.ts` (#109)
- [ ] Add the printed route-contract line to `src/routes/registry.ts` (#105)
- [ ] Register that route before running the E2E suite — the generated spec ships live, not
      skipped, so it fails until the page is reachable
- [ ] Fill in the generated repository, hook, component, and both i18n locales, keeping
      `en.json` and `uk.json` on identical key sets, then run `make i18n-generate` and
      verify with `make lint-i18n`
- [ ] Extend the generated unit and E2E suites so positive, negative, and edge cases stay
      covered per the Mandatory Test-Scenario Coverage Policy
- [ ] Add visual tests if user-facing
- [ ] Document the module's public API in its generated README
- [ ] Run full test suite: `make test-unit-all && make test-e2e && make test-visual`

## Environment-Specific Notes

### Local Development (without Docker)

Non-Docker workflows are not supported. All development and testing must use Docker
via the Makefile targets (see the Docker Development section below).

### Docker Development (recommended)

All commands via Makefile:

```bash
make start      # Starts in container
make sh         # Shell access
make logs       # View logs
```

### CI/CD Environment

GitHub Actions runs:

1. Lint checks (ESLint, TSC, Markdown)
2. Unit tests (client + server)
3. Build verification
4. E2E tests (Playwright)
5. Visual regression tests
6. Lighthouse audits
7. Supply-chain scanning (`supply-chain security`): gitleaks over the full git history, Trivy
   over the production dependency closure of `bun.lock`, and Trivy over the built `production`
   image — fixable HIGH/CRITICAL blocks the PR; the full-tree audit runs weekly to a tracking
   issue (issue #140)
8. SBOM generation (`sbom`): CycloneDX documents for the image and the lockfile, uploaded on
   every PR and attached to a release after it is published; a failed attachment files an
   `sbom-missing` tracking issue with the retry command

See `.github/workflows/` for configuration

#### Gates an agent must not "fix" by editing a threshold

Three checks exist specifically to catch the shortcuts an agent is most likely to take when a
build goes red. Know them before you touch a config file:

- **`gate ratchet`** (`.github/workflows/gate-ratchet.yml`) — compares every binding budget named
  in `config/gate-thresholds.manifest.json` (Lighthouse, Stryker, Jest coverage + its exclusion
  list, metrics policy, jscpd, bundle budgets, `tsconfig` strictness flags, the k6 load budgets,
  and the manifest itself) at the PR head against the merge base, and fails on any move in the
  weakening direction. **Never** lower a threshold, grow a coverage-exclusion list, disable a
  strictness flag, or delete a manifest entry to go green. Strengthen the value instead; if a
  relaxation is genuinely right, apply the `gate-relaxation` label so it is reviewed — see
  "Relaxing a gate threshold" in `CONTRIBUTING.md` for the local reproduction commands.
- **`tsconfig` strictness (issues #166, #136)** — `noUncheckedIndexedAccess` makes every index
  read `T | undefined`. Narrow it for real (`??`, a guard, `in`, `Map.get` + guard, optional
  chaining). `@typescript-eslint/no-non-null-assertion` is an error in `src/**` precisely because
  `!` silences that result instead of handling it; a cast is the same evasion.
  `noImplicitReturns` fails a function whose branches do not all return; give the missing branch
  a real value rather than an explicit `return undefined`. `exactOptionalPropertyTypes` rejects
  `prop: undefined` for a `prop?: T`: widen the declaration to `T | undefined` where `undefined`
  really flows through, otherwise omit the key, and reserve a conditional spread for third-party
  prop types — never a cast, a `!` or `@ts-expect-error`.
- **Image hardening (issue #139)** — every registry `FROM` is digest-pinned, every image
  declares a `HEALTHCHECK` (or `HEALTHCHECK NONE` for a one-shot runner), and Bun is installed by
  `scripts/docker/install-bun.sh` against a pinned SHA256, never by piping the upstream install
  script into a shell. A Bun bump moves `packageManager`, each `ARG BUN_VERSION` and the six
  digests together; `tests/unit/tooling/image-hardening.test.ts` holds them to one version.
- **apt snapshot archives (issue #300)** — every apt stage (`Playwright.Dockerfile`, the `rca`
  stage of `Dockerfile`) rewrites its sources to a fixed-timestamp `snapshot.ubuntu.com` /
  `snapshot.debian.org` archive from one `UBUNTU_SNAPSHOT` / `DEBIAN_SNAPSHOT` ARG before
  `apt-get update`, so an exact package pin cannot vanish when a security update supersedes it.
  Bump the ARG and re-pin together; never unpin a package or point a stage back at the live
  archive. Alpine has no snapshot archive, so its `apk` pins are re-pinned when they break.
- **dependency-cruiser rule fixtures (issue #181)** — every rule in `.dependency-cruiser.js` must
  land with a fixture in `scripts/ci/depcruise-rule-fixtures.mjs`; the completeness assertion is
  bidirectional and has no exemption list, so a new rule cannot ship untested. A fixture may also
  carry `variants`, one extra must-fail tree per path alternative a rule adds; each variant must
  fire its rule and nothing else, so dropping that alternative from the regex fails the guard.

## Security Considerations

### Environment Variables

- `.env` is gitignored and never committed (issue #142); any `make` call bootstraps it from the
  tracked `.env.example` when it is missing and never overwrites an existing one
- New keys and reproducible build inputs (the `REACT_APP_*` URLs `serve.json` is generated from,
  the user-service contract pins) go to `.env.example`; local values and credentials go to `.env`
- `make check-env-sync` (in `make lint`) fails when the local `.env` stops declaring the
  template's keys or carries a different contract pin
- Sensitive values should be injected in CI/CD, never written into the template

### API Authentication

- Access and refresh tokens are stored only in the in-memory platform session store
  (`sessionStore` from `@vilnacrm/platform-module/session`, read through `useSessionToken` from
  `@vilnacrm/platform-module/session/use-session-token`);
  neither is persisted to `localStorage`, cookies, or disk (ADR-002). The session is refreshed
  with `refreshTokenUser` shortly before the 900 s access token expires — one flight per held
  refresh token, rotating both tokens; a transient failure is
  retried every 15 s until the refresh rotates or is refused, a refused refresh is never retried
  and ends the session (see
  "Session refresh" in `src/modules/user/README.md`)
- The platform sign-out (`SessionSignOutHandler`, through the renewer the user module provides)
  signs the session out on the server first (`POST /api/signout` with the
  Bearer token and `credentials: 'include'`, so user-service revokes it and clears its
  `refresh_token` cookie), then clears the local session even when that call fails
- **Testing/LHCI only**: a token may be preloaded at runtime via
  `window.__PRELOADED_AUTH_TOKEN__` or inlined at build time from the
  `REACT_APP_LHCI_PRELOADED_AUTH_TOKEN` env var, so the Lighthouse, Playwright and visual
  suites reach the protected home route without a real login. `Makefile` sets
  `LHCI_PRELOADED_AUTH_TOKEN ?= lighthouse-preloaded-auth-token` and bare-`export`s it, so
  the harness image always carries a token even if the user set nothing
- The seam is **gated out of production builds** (issue #158). Both reads live in one method
  in `src/config/env/preloaded-auth-token.ts`, behind
  `NODE_ENV === 'production' && ENABLE_PRELOADED_AUTH_TOKEN_SEED !== 'true'`. The bundler
  folds that guard away, so a deployable bundle carries neither the window key nor the token
  literal: a stray `.env` value cannot seed a session, and an XSS-set `window` global has
  nothing left to read
- Only the ephemeral harness image opts in. The Dockerfile's `test-harness` target — what
  `docker-compose.test.yml` builds — sets `ENABLE_PRELOADED_AUTH_TOKEN_SEED=true`, while the
  deployable `production` target is assembled from a `build` stage that takes no seed ARG
- `make check-auth-seed-gate` (run by the `security testing` workflow) scans the **emitted
  bundle** rather than config source text: it fails when a deployable build carries the seam,
  and equally when an opted-in build has lost it, so the gate cannot pass vacuously
- The pull-request sandboxes are retired (their AWS infrastructure was deleted), and issue #432
  tracks removing the code that still recognises their hosts. Until then, their demo login
  (`demo@vilnacrm.com` / `Demo1234`, issue #309) is
  **runtime**-gated, not compiled out: it ships in the production bundle and activates only
  outside a production build or on a `sandbox-crm-*` S3 website host. Off those hosts it signs
  nobody in and restores nothing, which unit tests pin against the production domain, localhost
  and look-alike hosts. On a sandbox the demo session is remembered in `localStorage` (the demo
  email only) until sign-out; real tokens stay memory-only
- The frontend never reads user-service's HTTP-only cookies; the refresh token lives only in
  memory, so a reload signs the user out

### Browser Security Headers (issue #113)

- Every production response carries the baseline declared once in
  `config/security-headers.json`: a strict `Content-Security-Policy` (`script-src 'self'`, no
  `'unsafe-inline'` or `'unsafe-eval'` on scripts; `'unsafe-inline'` on `style-src` only, the
  Emotion/MUI accommodation), `Strict-Transport-Security`, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and
  `Cross-Origin-Resource-Policy` (no COOP: browsers ignore it on plain-http, non-localhost
  origins with a console error). The directive table and rationale live in `SECURITY.md`
- The CSP, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` are document headers
  and ride the HTML shell only (every SPA route resolves to it); HSTS, `nosniff` and
  `Cross-Origin-Resource-Policy` ride every response. A document header on a hashed asset only
  adds bytes to the mobile critical path
- `serve.json` is generated — never edit its `headers` block by hand. Change the policy, run
  `make security-headers-generate`, commit the result; `make lint-security-headers` (in
  `make lint`) fails on drift, and the RSBuild dev server reads the same policy
- `connect-src` is derived from the API variables: the build-time
  `REACT_APP_MOCKOON_URL` / `REACT_APP_GRAPHQL_URL` / `REACT_APP_SENTRY_DSN` origins at
  generation time, and the runtime `APP_CONFIG_API_BASE_URL` / `APP_CONFIG_GRAPHQL_URL` /
  `APP_CONFIG_NOTIFICATION_EVENTS_URL` origins
  appended by the container entrypoint. The REST pair is read by server sign-out, the social
  sign-in start and callback, the social link start and the profile-photo upload. A new foreign
  origin is a new environment variable in `connectSrcFromEnv`,
  never a hard-coded host
- `img-src` is `'self' data:` plus the photo origins (`imgSrcFromEnv`): the build-time
  `REACT_APP_MOCKOON_URL` and the runtime `APP_CONFIG_API_BASE_URL` / `APP_CONFIG_AVATAR_ORIGIN`
  origins. `APP_CONFIG_AVATAR_ORIGIN` names a CDN or object-store origin serving profile photos;
  only the entrypoint reads it
- `make check-security-headers` (the `security headers` job of the `security testing` workflow)
  builds `--target production`, boots it, and asserts every header on the emitted responses,
  then boots it again with the `APP_CONFIG_*` URL overrides, the notification events origin
  included, that must reach `connect-src`
  (`scripts/ci/check-security-headers.sh`). The policy
  loader refuses a weakened baseline, so a relaxation is a reviewed change to the floors and
  their tests, never a lone edit that makes a run pass

### Dependency Audits

Auditing is a CI gate, not a calendar reminder (issue #140). The Makefile owns the scanner
pins and flags — digest-pinned Trivy and gitleaks images, `HIGH,CRITICAL`, `--ignore-unfixed` —
and the `supply-chain security` and `sbom` workflows only call these targets, so a local run
reproduces CI exactly. All five need Docker and none is part of `make lint`:

```bash
make scan-secrets            # PR-blocking: gitleaks over the full history + positive control
make scan-dependencies       # PR-blocking: production closure of bun.lock
make scan-image              # PR-blocking: the built production image
make sbom                    # CycloneDX SBOMs into ./sbom (uploaded per PR, attached to releases)
make report-dependency-audit # weekly: full tree incl. dev tooling, upserts one tracking issue
```

- `make scan-dependencies` fails on a fixable HIGH/CRITICAL advisory in the **production**
  dependency closure — Trivy suppresses `devDependencies` unless `--include-dev-deps`, and the
  blocking lane does not pass it. That is what ships to a browser; a ReDoS in a test runner must
  not red every pull request.
- `make report-dependency-audit` scans the **full** lockfile with `--include-dev-deps` and routes
  the findings to one issue labelled `dependency-audit`, commenting only when the advisory set
  changes. It runs weekly and on `workflow_dispatch`, never on a pull request, and a scanner
  failure exits 1 rather than reporting a clean audit. Dev-tooling advisories are paid down from
  that issue.
- `make scan-image` builds the `production` target and applies the same policy to the runtime
  image; `make sbom` builds it again and writes `sbom/crm-image.cdx.json` and
  `sbom/crm-dependencies.cdx.json`.

**Remediation:** update the dependency (a direct bump, or a transitive re-pin in `bun.lock` as
`js-yaml` `4.3.0` → `4.3.2` was), replace it, or move a package that only a script, mock or
build step imports out of `dependencies` so the blocking scan scores what the bundle loads.
Never add a `.trivyignore`, lower the severity floor, drop `--exit-code 1`, or scan a narrower
target — the same root-cause-not-suppression rule every other gate follows.

## Agent Best Practices

### Before Making Changes

1. **Understand the impact**: Search for usage across codebase
2. **Check existing tests**: Don't break what works
3. **Read module documentation**: Check module `package.json` and READMEs
4. **Verify conventions**: Follow existing patterns

### While Making Changes

1. **Use path aliases**: Always `@/` imports, never relative `../../`
2. **Type everything**: No `any` types without justification
3. **Add tests immediately**: Don't defer testing
4. **Localize strings**: No hardcoded English text

### After Making Changes

1. **Run formatters**: `make format` (Prettier and `qlty fmt`)
2. **Run linters**: `make lint`
3. **Run tests**: `make test-unit-all` (plus `make test-e2e` / `make test-visual` for UI
   changes), covering positive, negative, and edge cases per the Mandatory Test-Scenario
   Coverage Policy
4. **Manual verification**: `make start` and test in browser
5. **Check bundle size**: `make build-analyze` if adding dependencies
6. **Update docs**: If changing public APIs

### Code Review Self-Check

- [ ] All tests pass
- [ ] No linter errors
- [ ] TypeScript compiles without errors
- [ ] No console warnings in browser
- [ ] Added tests for new functionality (positive, negative, and edge cases per policy)
- [ ] Updated relevant documentation
- [ ] Follows project conventions
- [ ] No hardcoded values (use config)
- [ ] Proper error handling
- [ ] Translations provided (en + uk, identical key sets) and `make lint-i18n` passes

## Useful Commands Reference

### Development

```bash
make start              # Start dev server
make start-prod         # Start production build
make sh                 # Open shell in container
make logs               # View dev logs
make new-logs           # Stream new logs only
```

### Testing

```bash
make test-unit-all      # All unit tests
make test-unit-client   # Client unit tests
make test-unit-server   # Server unit tests
make test-e2e           # E2E tests
make test-e2e-ui        # E2E with UI
make test-visual        # Visual regression
make test-a11y          # WCAG 2.1 AA axe gate: components (jest-axe) + routes/keyboard (Playwright)
make test-memory-leak   # Memory leak detection
make test-load          # Load testing
make test-mutation      # Mutation testing
```

### Code Quality

```bash
make lint               # All linters
make lint-eslint        # ESLint only
make lint-tsc           # TypeScript only
make lint-md            # Markdown only
make lint-dup           # Duplication (jscpd) only
make lint-ui-toolkit    # Installed ui-toolkit bytes vs committed sha256 digests (offline)
make update-ui-toolkit  # Rewrite the ui-toolkit digest manifest on a reviewed pin bump (networked)
make lint-commit-message     # Commit message or squash header from stdin
make lint-commit-bot-message # Same, task-number rule relaxed for bot authors
make lint-commit-range       # Commit headers in COMMIT_RANGE_FROM..COMMIT_RANGE_TO
make lint-i18n          # Locale parity (en/uk) and t() key resolution only
make i18n-generate      # Regenerate src/i18n/localization.json
make fmt-prettier       # Prettier format
make fmt-qlty           # Qlty format
make format             # Prettier and Qlty format
```

### Building

```bash
make build              # Build in Docker
make build-out          # Extract build to ./build
make build-analyze      # Bundle analyzer (writes dist/bundle-report.html + dist/bundle-stats.json)
make perf-budget        # Build + enforce gzip byte budgets (config/performance-budget.json)
make check-auth-seed-gate  # Scan the built bundles so the test-only preloaded-auth seed cannot ship
make check-security-headers  # Build the production image and assert the security-header baseline
make security-headers-generate  # Regenerate the serve.json headers block from config/security-headers.json
```

### Utilities

```bash
make ps                 # Show running containers
make down               # Stop all containers
make clean              # Clean everything
make husky              # Setup git hooks
make check-node-version # Verify Node version
```

## Additional Resources

- **CLAUDE.md**: Project overview and tech stack
- **cursor_project_guide.md**: Comprehensive guide for AI-powered development with code review workflows
- **README.md**: User-facing documentation
- **package.json**: Scripts and dependencies
- **.github/workflows/**: CI/CD pipelines
- **docker/**: Docker configurations
- **tests/**: All test files and configurations

## Feedback and Improvements

This document is maintained alongside the codebase. When patterns emerge or common
issues are resolved, update this guide to help future agents work more effectively.

**Last updated**: 2026-06-10
