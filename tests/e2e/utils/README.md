# E2E test utilities

## `fixtures.ts` — runtime-error gate (issue #168)

`fixtures.ts` exports a Playwright `test`/`expect` extended with an **auto**
`consoleGuard` fixture. Every E2E spec must import `test`/`expect` from this module
(not from `@playwright/test`) so the gate runs on every test:

```ts
import { test, expect } from '@tests/e2e/utils/fixtures';
```

Type-only imports (`type Page`, `type Route`, …) still come from `@playwright/test`.

### What it enforces

After each test, the fixture asserts that nothing leaked a runtime error:

- **`pageerror`** — uncaught exceptions, unhandled promise rejections, and
  `ChunkLoadError`s are collected with **zero tolerance and no allowlist**. An
  uncaught exception in the production bundle is never acceptable.
- **`console` messages of type `error`** — collected too, with one built-in
  exclusion: Chromium's synthetic, anchored `Failed to load resource:` network line.
  The suite intentionally fulfills 4xx/5xx responses in its negative-path tests
  (registration `400 EMAIL_ALREADY_EXISTS`, login `401`) and the auth page emits an
  expected `400` to `/api/users` during test-mode bootstrap. Network status is
  asserted separately via `page.on('response', …)` listeners, not via the console.
  A genuinely broken chunk still surfaces as a `pageerror`.

`console.warn` (message type `warning`) is not collected.

### Per-test opt-in allowlist

When a specific test legitimately produces a `console.error`, allow it explicitly so
the exemption is visible in the diff — there is no global allowlist file:

```ts
test.describe('flow that logs an expected error', () => {
  test.use({ allowedConsoleErrors: [/expected: widget failed to init/] });

  test('still passes', async ({ page }) => {
    // ...
  });
});
```

Patterns are matched flag-safely: any `g`/`y` flag is ignored so a reused pattern
cannot skip a later match within the same test.

### Where it runs

The gate runs through the existing `e2e-testing.yml` workflow (`make test-e2e`) on
every pull request — no separate workflow, Makefile, or dependency changes.

## `current-user-backend.ts` — `CurrentUser` and `SocialIdentities` replies (issues #362, #150)

The e2e stack (`prod`, `mockoon`, `playwright`) serves no GraphQL endpoint, so the shell's
`CurrentUser` read on a protected page would fail at the network layer: Chromium logs it as the
exempted `Failed to load resource:` line, Firefox and WebKit as a CORS console error the gate
rejects. A second auto fixture in `fixtures.ts`, `currentUserBackend`, therefore answers
`CurrentUser` on the **browser context** with the default `replyWithProfile()` profile, answers
`SocialIdentities` with no linked accounts, and hands every other operation on.

A spec that tests the read itself calls `stubProfile(page, …)` as before: a page route always
takes precedence over a context route, so its replies and its call counts are unaffected. A route
helper that passes a request through must call `route.fallback()`, never `route.continue()`,
which would skip the context route; `overrideRuntimeConfig` does so.

`stubProfile` answers `SocialIdentities` the same way, so the social networks card of
`/settings` renders with no linked accounts. A spec that tests linking registers
`stubSocialLinks(page, …)` after `stubProfile`, so its replies win.

## `api-gateway/` — the site behind a mock of the public API gateway (issue #417)

`gateway-test.ts` exports a `test` whose page is served from its own origin with a mock of the API
gateway as its API, both on free ports of the machine the browser runs on. The mock routes only what
`gateway-routes.ts` lists, answers preflights and refuses like the gateway (401, 403, 429, 503);
`user-service-stub.ts` is the service behind it. Nothing is intercepted with `page.route`, because
Playwright answers a preflight itself while a route handler is present, and the web security that
the `chromium` project disables is on again, so the browser applies CORS and withholds what the
gateway does not allow. Keep `gateway-routes.ts` equal to the reviewed routes of the gateway.

The spec needs a production build (`make test-e2e`): in the `ENV=dev` lane the page cannot load,
because the dev server compiles pages over a live connection that this server does not pass on.
