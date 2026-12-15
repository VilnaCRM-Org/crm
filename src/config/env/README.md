# Seed and sandbox session files (`src/config/env/`)

The build-time environment layer is the platform package's
[`@vilnacrm/platform-module/env`](../../platform/config/env/README.md). This folder holds what
stays in crm when that package leaves (#419): the preloaded-auth-token seed seam
(`preloaded-auth-token.ts`, `types/preloaded-auth-token.ts`) and `session-seed-source.ts`, the
reader `src/index.tsx` hands to the platform `sessionStore.seed`. The seed is shell source by
design. The sandbox demo session is described here too, because `session-seed-source.ts` restores
it after a reload and its credential half lives in the user module.

## The preloaded-auth-token seed (issue #158)

`preloaded-auth-token.ts` reads the session seed from `window.__PRELOADED_AUTH_TOKEN__` or
`REACT_APP_LHCI_PRELOADED_AUTH_TOKEN`, so the Playwright, visual, and Lighthouse suites reach the
protected `/` route without a real login. Its only reader is
`src/config/env/session-seed-source.ts`, whose `read()` `src/index.tsx` hands to the platform
`sessionStore.seed` before the first render. A non-null session token is a signed-in session, so an
ungated seed is an auth bypass, and the whole seam sits behind

```ts
if (
  process.env.NODE_ENV === 'production' &&
  process.env.ENABLE_PRELOADED_AUTH_TOKEN_SEED !== 'true'
) {
  return null;
}
```

Three invariants keep that guard real, and breaking any of them is a security regression:

1. **The guard and both reads stay in one method.** Rspack folds the condition to a constant and
   drops the rest of the body, but only within a single scope: a private helper method or a
   cross-module call survives minification and ships the window key and the token literal.
   `rsbuild.config.ts` must keep the `process.env.ENABLE_PRELOADED_AUTH_TOKEN_SEED` define — without
   it the expression is left as a runtime `process` read that throws in the browser.
2. **No other `src/` file names either identifier.** `raw-env.ts` used to expose the token; because
   `raw-env` is reachable from every chunk, that inlined the value into all production bundles no
   matter what the auth store did.
3. **Only the ephemeral image opts in.** The Dockerfile's `test-harness` target sets
   `ENABLE_PRELOADED_AUTH_TOKEN_SEED=true`; the deployable `production` target is built from a
   `build` stage that takes no seed ARG.

`tests/unit/tooling/preloaded-auth-seed-gate.test.ts` pins invariants 1–3 as source contracts, and
`make check-auth-seed-gate` (in the `security testing` workflow) proves them against the emitted
bundle: one build must not contain the seam, and the opted-in build must, so the scan cannot pass
against the wrong artifact.

## The sandbox demo session (issue #309)

The demo login is split in two halves (Story 2.15 of #419): the restore half is
`src/platform/features/session/utils/sandbox-demo-restore-source.ts`
(`SandboxDemoRestoreSource`, served as
`@vilnacrm/platform-module/session/sandbox-demo-restore-source`) and the credential half is
`src/modules/user/lib/sandbox/sandbox-demo-session-provider.ts` (`SandboxDemoSessionProvider`).
Together they gave a pull-request sandbox — a static S3 website with no backend — a working login.
The sandboxes are retired, because their AWS infrastructure was deleted; the demo login still serves
development, and issue #432 tracks removing the sandbox-host check below.
They are **runtime**-gated, unlike the seed above: the production bundle carries them, and they are
active only when

```ts
process.env.NODE_ENV !== 'production' || isSandboxHost(location.hostname);
```

where a sandbox host starts with `sandbox-crm-`, ends with `.amazonaws.com`, and has an
`s3-website` or `s3-website-<region>` label. The check is plain `startsWith` / `endsWith` /
`split`, so it has no regular expression to backtrack. While active:

- the credential half's `signIn({ email, password })` returns the demo session for exactly
  `demo@vilnacrm.com` / `Demo1234` and has the restore half remember the demo **email** (never the
  password or a token) in `localStorage` under `vilnacrm.sandbox-demo-session`;
- its `match({ email, password })` answers the same demo session without remembering anything, so
  the sign-in can end an earlier session before `signIn` records the demo;
- the restore half's `restore()` turns that marker back into the demo token, which
  `SessionSeedSource` hands to `sessionStore.seed` after a reload or a deep link;
- its `forget()` removes the marker; `sessionStore.end` calls it on every sign-out.

Inactive, `match`, `signIn` and `restore` return `null` and nothing is written. Every storage call is
wrapped, so a browser that refuses storage simply gets no persistence. The location and the
storage are constructor parameters of the restore half defaulting to `globalThis`, so tests drive
the host without touching globals. The sign-in submit path asks the credential half before
resolving the sign-in provider: `SignInSubmitProcessor.signInDemo` in
`src/modules/user/features/auth/utils/sign-in-submit-processor.ts` short-circuits to the demo
session unless the sign-in's signal is already aborted. The reviewer instructions are in
[CONTRIBUTING.md](../../../CONTRIBUTING.md#the-demo-login).
