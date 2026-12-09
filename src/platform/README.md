# `@vilnacrm/crm-platform` staging folder

This folder is a **staging area only** (#419, ADR-008, phase A of RP-6). It collects the shared
infrastructure that the shell and the user module both use, under the package name
`@vilnacrm/crm-platform`, so that every import already reads the way it will once crm installs the
real package. crm never packs, versions for release or publishes this folder: Story 8.1 extracts it
with its history into `VilnaCRM-Org/crm-platform`, and Story 8.5 deletes it and switches crm to the
installed package. crm-platform releases start at `1.0.0` (Story 8.2); the `0.0.0` version in
`package.json` here is never released.

## How code reaches it

Code outside this folder imports it only as `@vilnacrm/crm-platform/<key>`, where `<key>` is an
entry of the `exports` map in [`package.json`](package.json). The bare `@vilnacrm/crm-platform`
specifier is never an entry. A key does not have to follow the file path, so every tool gets one
exact alias per key rather than a `@vilnacrm/crm-platform/*` path pattern:

- `tsconfig.paths.json` holds one static entry per key;
- `rsbuild.config.ts`, `jest.config.ts` and `.storybook/main.ts` generate theirs from the
  `exports` map at config load through `scripts/platform-staging-aliases.ts`, with the `$`
  exact-match suffix for rspack and webpack and a `^…$` pattern for Jest.

`tests/unit/tooling/platform-specifier.test.ts` holds all four alias sets equal to the `exports`
map, and fails when a key is missing, points at another target, is replaced by a wildcard, or
loses its `$` suffix. It also fails when the Makefile or a release workflow packs, tars or uploads
this folder.

Four keys are data, not code (Story 2.22 of #419): `./runtime-config/remote-path-cases`, the
remote-path fixture table, and the three platform catalogs `./ui/error-boundary/i18n/*.json`,
`./ui/route-fallback/i18n/*.json` and `./ui/ui-footer/i18n/*.json`. A catalog key holds exactly one
`*`, the only form Node, TypeScript and the Jest resolver read as a pattern: `tsconfig.paths.json`
and Jest keep the one `*`, and rspack and Storybook get one exact alias per `en` and `uk` file. The
same test fails a key with two `*` and a catalog whose `en` and `uk` key sets differ. The code key
`./reliability/remote-load-error` serves `RemoteLoadError`, which `containerProvider.load` throws
when a named source other than `shell` fails, so a remote that does not load is recovered with a
reload (`error_boundary.chunk_load`).

## Session

`./session` serves the shell-owned `sessionStore` (Story 2.14 of #419): the access token, the
refresh token and the e-mail in one Zustand store, with `token`, `refreshToken`, `subscribe`,
`establish`, `end` and `seed`. `./session/use-session-token` is the React hook over it and
`./session/types` the type-only barrel. `src/index.tsx` seeds it once before the first render with
`sessionStore.seed(sessionSeedSource.read())`; the seed source and the preloaded-token seam stay in
the shell (`src/config/env/`), so nothing in this folder can read the seed.
