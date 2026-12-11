# platform-module

`@vilnacrm/platform-module` is the shared platform layer of the VilnaCRM shell and its federated
remotes: the error classes, runtime and build-time configuration, the HTTPS client, resilience,
observability, reliability, the session store, the DI container holder, the notification outlet
and the shell-shared UI seams.

It was extracted from `VilnaCRM-Org/crm` with its history (ADR-008, option 4). Every entry point is
an `exports` key of `package.json`; `config/source-exports.json` maps each key to its source file
under `src/`.

## Install

The package ships as a GitHub release tarball, installed by URL:

```bash
bun add https://github.com/VilnaCRM-Org/platform-module/releases/download/v0.1.0/vilnacrm-platform-module-0.1.0.tgz
```

Every third-party package the platform imports is a `peerDependency`, so the shell and each remote
share one copy of React, MUI, tsyringe and the rest.

## Lockfile

`bun.lock` does not travel from crm: crm's lockfile resolves crm's manifest, not this one, so
neither the extracted history nor the overlay carries it. The first pull request of this repository
runs `bun install` over `package.json` and commits the `bun.lock` it writes together with the
tree. The install steps do not catch a missing lockfile: with no `bun.lock`,
`bun install --frozen-lockfile` resolves `package.json` afresh, installs, exits 0 and writes no
lockfile (measured with Bun 1.3.5), so a job that only installs stays green on an unpinned tree.
Three gates fail closed instead: `make lint-lockfile` (the `lockfile` workflow) exits 2 with
`FATAL: bun.lock missing`, and `make scan-dependencies` (the `trivy` workflow) and
`make platform-sbom` (the release) fail because Trivy cannot walk a `bun.lock` that does not
exist. After that, a dependency change commits its `bun.lock` update in the same pull request.

## API reports

Every code key of `exports` has a committed API report, `api/<key>.api.md`. After changing a
public API, run `make platform-api-reports`: it rebuilds `dist/` and rewrites each report from the
current API, so the diff can be reviewed and committed with the change. `make platform-package`
and `make lint-platform-api` only check the reports: they fail when a key's API differs from its
committed report or has none, and never rewrite one. A `config/source-exports.json` target must be
a `./src` `.ts`/`.tsx` code target or a `./src` `.json` data target, written in normalized form and
staying under `./src` (`./src/../outside.json` fails), and a type an entry point uses without
exporting it (`ae-forgotten-export`) fails `make lint-platform-api`. A bare `make` prints every
target with what it does.

## Versioning

The first release is `0.1.0`, and the package stays on `0.x` until the owner declares its public API
stable. While the major is `0`, `make check-platform-version` requires:

- a breaking change (a removed or renamed `exports` key, a narrowed API report, a `type!:` or
  `BREAKING CHANGE:` commit) to be at least a minor release;
- a compatible change (an added `exports` key, a widened API report, a `feat` commit) and a `fix`
  commit to be at least a patch release.

Moving from `0.x` to `1.0.0` or above passes only when a commit in the checked range carries the
trailer line `Release-As: <version>` naming that exact version, for example `Release-As: 1.0.0`.
From `1.0.0` on, a breaking change is a major release, a compatible change a minor release and a
fix a patch release.

The shell and every remote share one copy of this package through Module Federation with
`singleton` and `strictVersion`, and `requiredVersion` is `^<installed version>`. On `0.x`, `^0.1.0`
admits only `0.1.x`, so every minor release is a coordinated release in which the shell and every
remote move together. A patch release stays host-first: the shell takes it before any remote built
on it.
