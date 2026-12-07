# ADR-008: A versioned platform package shared by the shell and every remote

- Status: Proposed
- Deciders: [@kravalg](https://github.com/kravalg)
- Date: 2026-12-07

**Technical Story**: [ADR-007](./007-user-module-federated-remote.md) ships the user module as a
federated remote from its own repository. The code the shell and that remote both need has to
become a versioned package that both repositories install and federation shares once. Issue
[#419](https://github.com/VilnaCRM-Org/crm/issues/419) tracks the work.

## Context and Problem Statement

On `main` at `cb7b54f2a` the user module imports 73 distinct shell paths: observability, the HTTP
client and request deadline, resilience, error handling, security events, the locale formatter,
runtime and environment config, connectivity, the chunk loaders, the DI bridge, the route contract
types, hooks, `ui-*` seams and the theme. Two of those edges are cycles: `useService` statically
imports the shell DI aggregator, which imports the user registrars, and
`src/utils/error/error-parser.ts` imports `ApiError` from the module barrel. The session the
module holds today guards every protected route of every module.

Once the module builds as a remote, that code must exist exactly once at runtime, as federation
`shared` singletons, and the remote's repository must compile against the same contract the shell
provides. Issue #123's Contacts, Deals and Activities modules will need the same contract without
depending on the user module. The questions are where that code lives, how it is imported, how it
is released and versioned, and how the gate policies that both repositories enforce stay equal.

## Decision Drivers

- No gate is widened, narrowed or duplicated. Coverage, mutation scope, jscpd, `make lint-metrics`
  and the `src/**` ESLint blocks are scoped to `src`, and the gate ratchet guards their configs.
- The import a module writes must read the same before and after the split, and must be the key
  federation matches in both builds.
- A shared module keeps every export it provides, so one barrel shared whole ships everything.
- Decorators: tsyringe needs `design:paramtypes`, which esbuild cannot emit.
- Supply chain: a release asset is attested and signed like the CRM's other artifacts, and a
  consumer verifies it by digest, as it does `@vilnacrm/ui-toolkit`.
- The toolchain stays as it is: no Bun workspace, no new bundler, `bun.lock` changes only for
  federation and the build tools the pipeline needs.

## Considered Options

1. **`src/platform/` imported by package specifier** — source in `src/platform/` with its own
   `package.json` (`@vilnacrm/crm-platform`), imported everywhere only as
   `@vilnacrm/crm-platform/<entry>`.
2. **A Bun workspace package** — `packages/crm-platform/` as a workspace member.
3. **`src/platform/` imported through `@/platform`** — the same folder under the project alias.
4. **A separate repository from day one** — the platform moves to its own repository before the
   user module does.

## Decision Outcome

Proposed option: **"`src/platform/` imported by package specifier"**, because every `src`-scoped
gate already covers `src/platform/**` with no edit, the module's imports stay byte-identical when
the specifier later resolves to the installed tarball, and federation matches the raw request
`@vilnacrm/crm-platform/<entry>` before aliasing, so the shared key is the same in both builds.
The provided `version` is written out by `config/federation-shared.mjs` from
`src/platform/package.json`, because a provide by path registers the configured version and
infers none.

- **Structure.** `src/platform/package.json` carries the name, its own semver starting at `0.1.0`
  and an `exports` map. One alias resolves the specifier in the four places that already carry
  `@auth`: `tsconfig.paths.json`, `rsbuild.config.ts`, `jest.config.ts` and
  `.storybook/main.ts`. ESLint `no-restricted-imports` bans `@/platform`, `@/platform/*` and
  relative paths into `src/platform` from outside it, and the dependency-cruiser rule
  `platform-is-leaf` keeps `src/platform/` from importing anything else under `src/`; both carry
  must-fail fixtures.
- **Entry granularity.** One entry per area: `di`, `di/container`, `session`, `routes`, `errors`,
  `observability`, `https-client`, `resilience`, `error-handling`, `error-reporting`,
  `security-events`, `locale`, `runtime-config`, `env`, `connectivity`, `reliability`,
  `notifications`, `locale-catalog`, `hooks/<hook>`, `ui/<seam>` and `ui/theme`. The bare
  `@vilnacrm/crm-platform` import is banned, so no barrel is shared whole and module-scope work in
  one area never lands in a page that uses another. Each entry is an explicit federation key,
  generated from the `exports` map; on the host the key's `import` is a path request to the
  entry's source file, so the build includes the entry even when only a remote imports it
  (ADR-007). A `hooks/*` or `ui/*` entry exists only for a file that a shell file or another
  platform file imports; a file only one module imports stays in that module. The DI area is the
  one area with two entries: `di` is the `useService` bridge and `di/container` is the
  `ContainerProvider` holder. The auth paint path and the entry file import the holder only, and
  the two dependency-cruiser rules that keep the bridge off them
  (`no-paint-path-import-di-bridge`, `no-eager-shell-import-di-bridge`) target the bridge file,
  each with a fixture that fails on the bridge and stays silent on the holder. The bridge reaches
  the holder through the `di/container` specifier, so the host build, the only provider of both
  keys, holds the one instance.
- **Module shape.** `config/module-shape.json` gains `components` in `module.allowedFolders` and
  `tests.moduleAllowedFolders`. The remote-only seams that auth and settings share (the form,
  password-field and server-field-error seams and the skeleton seams) leave `src/components/` and
  need a module-level home, because settings may not import auth. This grows an allowed-folder
  list by one reviewed word; it is recorded here and named in the pull-request body, and
  `module-shape.test.ts` keeps the single-copy rule.
- **The release.** `tsc -p src/platform/tsconfig.build.json` compiles with legacy decorators and
  `emitDecoratorMetadata`; `esbuild` bundles each entry from tsc's output; `api-extractor` rolls
  up the declarations and checks the committed report `config/platform/crm-platform.api.md`.
  the `platform-package` target packs `vilnacrm-crm-platform-<version>.tgz` with a per-file sha256
  list, and the `lint-platform-api` target (in `make lint`) fails on report drift. When the platform
  version is not yet released, `autorelease.yml` attaches the tarball and its digests to the CRM
  release with SLSA build provenance and a keyless cosign signature. Consumers install it by
  release URL and verify the digests, the way `make lint-ui-toolkit` verifies
  `@vilnacrm/ui-toolkit`.
- **The version rule.** The `check-platform-version` target runs on pull requests: a change to
  `config/platform/crm-platform.api.md` needs a higher `version` in `src/platform/package.json`.
  The federation `requiredVersion` of every platform key is derived from that file, so a breaking
  change cannot load silently against an older host.
- **Gate-policy distribution (AD-15).** Each CRM release also attaches
  `crm-gate-policies-<version>.tgz` and its sha256 list (the `pack-gate-policies` target) in two
  parts. Part (a) holds the files that name no repository path, compared byte for byte:
  `module-shape.json`, `class-naming-policy.js`, `metrics-policy.json`, `performance-budget.json`,
  a repository-agnostic `federation-shared.mjs`, `.markdownlint.yaml`,
  `gate-thresholds.manifest.json`, the rules half of the DI collaborator policy, and the
  gate-ratchet scripts with the copy checker. Part (b) holds the gate-ratchet snapshot of every
  file `config/gate-thresholds.manifest.json` guards, compared by the ratchet's per-key direction,
  so a copy may equal or tighten a threshold, never loosen it; items that only this repository has
  are scoped out. The DI collaborator policy's repository paths move to a per-repository
  `di-collaborator-paths.js`, because a byte copy of crm's paths would fail the consumer's own
  stale-entry test. A consuming repository checks both parts offline with its `lint-gate-copies`
  target, rewrites them only by a reviewed run of its `update-gate-copies` target, and runs a
  weekly drift job that opens one tracking issue when this repository releases newer policies. The
  gates keep reading local files, which is why the policies are copied and pinned rather than
  imported from a package.
- **Who builds on it.** The shell, the `crm-user` remote of ADR-007 and issue #123's modules. Each
  of them depends on the platform and the toolkit, never on another module.

## Positive Consequences

- The two inversions break both cycles: a `ContainerProvider` in the `di/container` entry replaces
  `useService`'s static import of the shell aggregator, and the `ApiError` family moves into the
  `errors` entry, so `instanceof` holds across builds.
- Coverage, mutation, jscpd, metrics and ESLint cover the platform with no configuration change,
  and the `collectCoverageFrom` exclusions do not grow.
- The public API is a committed, reviewed report, and a change to it cannot ship without a
  version bump.
- Every consumer verifies the same signed bytes by digest, and the gate copies cannot loosen
  without a reviewed pin bump.
- New modules depend on a contract that does not move when the user module does.

## Negative Consequences

- The platform is released from this repository, so a platform fix a remote needs waits for a CRM
  release.
- A strict-singleton version mismatch between a host and a remote fails at runtime as a load
  error; the contract checks of ADR-007 have to catch it before promotion.
- `esbuild` becomes a direct devDependency, and the pipeline adds `tsconfig.build.json`, an API
  report and four make targets that have to stay in sync.
- One package specifier resolves to source here and to a tarball in every other repository, so a
  test here can pass against code no released tarball contains yet; the version rule and the
  release attachment are what close that gap.
- Copied gate policies are a second place a threshold lives; the digest pin and the snapshot
  comparison make a loosening visible, not impossible.

## Pros and Cons of the Options

### `src/platform/` imported by package specifier

Source under `src/platform/`, imported only as `@vilnacrm/crm-platform/<entry>`.

#### Good (specifier)

- Every `src`-scoped gate covers it unchanged.
- The import specifier and the federation share key are the same here, in the remote and after
  the split.
- No workspace, so `bun.lock` does not change for the layout.

#### Bad (specifier)

- An alias in four configs makes a folder look like an installed package, which a reader has to
  know.
- The folder is versioned independently of the repository around it.

### A Bun workspace package

`packages/crm-platform/` as a workspace member that the shell depends on.

#### Good (workspace)

- The package boundary is physical, and the package manager resolves it.

#### Bad (workspace)

- Coverage, mutation scope, `tsconfig.stryker.json`, `.jscpd.json`, `make lint-metrics` and the
  ESLint blocks are scoped to `src`, so every one of them would need widening under the gate
  ratchet.
- Adds a workspace to the toolchain and the lockfile.

### `src/platform/` imported through `@/platform`

The same folder under the existing project alias.

#### Good (`@/platform`)

- No new alias.

#### Bad (`@/platform`)

- Every import changes at the split, when the module has to use the package name.
- The federation share key would differ between the host, which writes `@/platform`, and the
  remote after the split, so the singleton would not match.

### A separate repository from day one

The platform moves to its own repository before the user module is federated.

#### Good (separate repository)

- The final ownership from the start, with its own release cadence.

#### Bad (separate repository)

- Every platform change during the carve-out and the federation phase becomes a cross-repository
  release, before the contract has settled.
- A third repository to carry the full gate set while the measurement that may select ADR-007's
  fallback C (option C) is still open.

## Links

- [Issue #419: the user module microfrontend](https://github.com/VilnaCRM-Org/crm/issues/419)
- [ADR-007: Ship the user module as a federated remote](./007-user-module-federated-remote.md)
- [ADR-001: Module Federation vs Single-SPA](./001-module-federation-vs-single-spa.md)
- [Issue #123: three real CRM modules](https://github.com/VilnaCRM-Org/crm/issues/123)
- [API Extractor](https://api-extractor.com/)
- [Module Federation: shared dependencies](https://module-federation.io/configure/shared.html)
