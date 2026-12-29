# Feature flags

Feature flags let a deployed instance turn behaviour on or off **without a rebuild or a code
change** — incremental rollout for new work, and an emergency kill switch for shipped work
(issue #145).

A flag is not a permanent configuration option. Every flag is a temporary construct with a
planned removal date; a flag that outlives its rollout becomes an untested code path.

## How a flag is evaluated

Flags live in the `flags` object of the runtime configuration block in the HTML shell. The
production container renders that block from `APP_CONFIG_FLAG_*` environment variables at
start-up, so the same image behaves differently per environment. See
`src/config/runtime/README.md` for the mechanism.

A React component or hook reads a flag through `useFeatureFlag(name)` from
`@/hooks/use-feature-flag`, the container-free bridge; `name` is a member of the `FeatureFlag`
union. A container-resolved class injects the service instead:

```ts
// In a container-resolved class
import { inject, injectable } from 'tsyringe';

import RUNTIME_TOKENS from '@/config/runtime/tokens';
import type { FeatureFlagService } from '@/config/runtime/feature-flag-service';

@injectable()
export default class SomeService {
  constructor(
    @inject(RUNTIME_TOKENS.FeatureFlagService) private readonly flags: FeatureFlagService
  ) {}
}
```

Both paths resolve to the same singleton. `isEnabled(flag)` takes the first of these that is a
boolean:

1. the value of the flag relay, when it is switched on and has answered ([below](#the-flag-relay));
2. the value from the runtime configuration block;
3. the flag's declared default.

The first value read for a flag is kept (latched) for the document, even when the relay answers
later, so the UI never flips and a flag read needs no subscription and no live-region announcement.
A flag that is read during the first render therefore keeps its value from the block or its default.
Code that must act on the relay asks `waitForFlag(name, maxMs)` instead.

An unknown flag name is a **compile error** (the `FeatureFlag`
union), and an `APP_CONFIG_FLAG_*` variable naming a flag that does not exist **fails container
start** — a typo can never silently do nothing.

## The flag relay

The relay is optional and **switched off in every environment**. `APP_CONFIG_FLAGS_ENDPOINT` (chart
value `runtimeConfig.flagsEndpoint`, https only) switches it on. While it is unset or empty, no
request is sent and the OpenFeature SDK is not loaded.

When it is set, the app loads `@openfeature/web-sdk` with the generic OFREP provider in a separate
chunk and sends one `POST <endpoint>/ofrep/v1/evaluate/flags`. It starts when the DI container first
loads or at the first `waitForFlag`. On a page without a session that is usually the first submit of
a form, so a flag that such a page reads before then keeps the value of the block. Nothing waits for
the answer. The relay must allow the origin of the app through CORS, with the `Content-Type`
request header, and the origin of the endpoint is added to the CSP `connect-src`.

- **What is sent.** Only `targetingKey` and `app: crm`. The key is a random id in `sessionStorage`
  (`crm.flags.targetingKey`), so a rollout percentage counts browser sessions. No user id, e-mail
  address or token is sent.
- **When the relay fails.** An unreachable or slow relay, or an answer that makes no sense, leaves
  the block and the defaults in force. The app throws and logs nothing. The browser itself still
  lists a failed request in its console. There is no second attempt before the next page load.
- **After the relay has answered.** The flags are read again when the tab becomes visible, and
  `waitForFlag` then sees the new values. Nothing is stored in `localStorage`.

`waitForFlag(name, maxMs)` of `FeatureFlagService` ignores the latch and never rejects. It answers
at once when the relay is ready, and waits at most `maxMs` otherwise. A relay that failed or is too
slow means `false`, whatever the block says, so a gate stays closed. While the relay is switched
off, it answers the value of the block or the default.

### Why this provider

The [spike record of S28.3](../specs/417-k8s-static-web-server/planning-artifacts/spike-417-web-flag-provider-2026-12-27.md)
compares it with the provider of GO Feature Flag: routes, gzip cost, and a relay that is down or allows
another origin. `make test-image-e2e` repeats the browser part with a local relay in CI.
The relay cannot refuse an origin itself, so the edge must do it before its public host opens.

### Not built yet (S18.3)

- **T18.3.5**: the first flag, `user-service.k8s-exposure`, and the mapping from its camelCase name
  in the app to its key in the relay. Today the app asks for a flag by its own name.
- **T18.3.6**: the gate in front of the user-service transports. The relay has no public host yet,
  and a gate that is off would block sign-in. The optional `cohort` for testers belongs here too, and
  so does a Playwright test of the app without a relay. Today only Jest proves that case.
- Before the endpoint is set in a values file, `scripts/ci/check-chart-config.mjs` and
  `scripts/ci/deployed-site.mjs` must learn the `flagsEndpoint` key: they compare the script and the
  policy with a fixed list of settings.

## Lifecycle

### 1. Introduce — default off

A new flag is added with a default of `false`, so merging it changes nothing that ships. This is
what makes a flag safe to merge before the feature is finished.

1. Add the name to the `FeatureFlag` union in `src/config/runtime/types/feature-flag.ts` and to
   `FEATURE_FLAG_DEFAULTS` in `src/config/runtime/feature-flag-service.ts` with the value `false`.
2. Add the key to the `flags` object in `public/index.html` with the value `false`, and to the
   `flags` shape in `src/config/runtime/app-config-schema.ts`.
3. Declare `APP_CONFIG_FLAG_<UPPER_SNAKE_NAME>` (empty) in the tracked `.env.example` (and in
   your local `.env`), and pass it through the `prod` service in `docker-compose.test.yml`.
4. Gate the code with `useFeatureFlag(...)` / `isEnabled(...)`.
5. Test **both** branches. The off branch is what ships, so it is the one that must keep every
   existing assertion, visual baseline and e2e flow green; the on branch needs its own coverage
   because 100% branch coverage is enforced.

Add the flag and its gated code in the same change. A flag with no call site is dead
configuration, and gated code with no flag is an unreviewed feature.

### 2. Roll out — enable per environment

Set the variable on the target environment and restart the container. No rebuild, no redeploy of
a new artifact:

```sh
APP_CONFIG_FLAG_<UPPER_SNAKE_NAME>=true docker compose -f docker-compose.yml \
  -f docker-compose.test.yml up -d --force-recreate prod
```

`<UPPER_SNAKE_NAME>` is the flag's name in upper snake case; the line is a template, not a
command to paste.

Roll forward one environment at a time (staging, then production). To disable, set the variable
back to `false` (or clear it, which restores the declared default) and restart. Because the value
is read from the HTML shell and `index.html` is served `no-cache`, the change takes effect on the
next page load.

Keep the default `false` in the committed block while a flag is rolling out. Flipping the
committed default is step 3, not a shortcut for step 2.

### 3. Remove — delete the flag, keep one branch

Once the feature is enabled everywhere and stable, the flag has to go. Removal is not optional
housekeeping: while a flag exists, one of its two branches is running untested in production.

1. Delete the call sites, keeping the code of the branch that won.
2. Delete the name from the `FeatureFlag` union, `FEATURE_FLAG_DEFAULTS`,
   `app-config-schema.ts`, and the `flags` object in `public/index.html`.
3. Delete `APP_CONFIG_FLAG_<NAME>` from `.env.example` (and your local `.env`) and
   `docker-compose.test.yml`.
4. Delete the flag-specific tests and collapse the remaining ones onto the surviving behaviour.
5. Unset the variable in every environment **before** the removal deploys. Leaving it set to a
   non-empty value is not harmless: the renderer rejects it as an unknown flag, the entrypoint
   exits non-zero and the container does not start. That failure is the intended signal that the
   environment is stale, but it is an outage if nobody unsets the variable first.

## Current flags

One, and no relay is configured. The schema's `flags` object is strict, so a block or an environment
that still names a removed flag fails fast.

### `broadcastEvents`

`APP_CONFIG_FLAG_BROADCAST_EVENTS`, chart value `runtimeConfig.flags.broadcastEvents`, off in every
environment (issue #417). It gates the live broadcast stream of the bell. `notificationEventsUrl`
is a required setting and names the public API gateway, but the gateway routes `POST /api/graphql`
only and has no route for notification-service. With the setting alone, every protected page would
therefore open a stream that fails and try again every 30 seconds at most, for as long as it is
open. While the flag is off no stream is opened, and the bell shows the notifications of the page.

- **Owner:** [@kravalg](https://github.com/kravalg).
- **Turn on:** when the gateway serves the subscription of notification-service on the origin
  `notificationEventsUrl` names.
- **Remove:** once the stream runs in production.

### `forgotPassword` (removed)

`forgotPassword`, the first flag, gated the sign-in "Forgot password?" link. Issue #309 removed
it by a product decision to show the link in the form before the recovery flow existed, so it
skipped stage 2. The link points at `ROUTE_PATHS.passwordRecovery`, which #315 registers
together with `/password-reset`, so the flow ships with no flag in any environment: the test
stack and production both render it. Production depends on its user-service
serving the reset mutations; until a release carries them, the flow there answers with the
retryable transient error rather than a missing page.
`tests/unit/tooling/runtime-config-contract.test.ts` pins that the link is rendered and the
route is registered, with e2e rows in `tests/e2e/route-coverage.tsv`. Any environment that still
sets `APP_CONFIG_FLAG_FORGOT_PASSWORD` to a non-empty value fails container start with
an unknown-flag error and must unset it.

### `/settings` ships without a flag

The user settings page (issue #330) and the three coming-soon settings pages
`/settings/integrations`, `/settings/webhooks` and `/settings/billing` (issue #362) are not
flagged: all four are registered in every environment, and the app shell always renders their
entry points, the sidebar and drawer Settings group and the user menu's profile and Settings links.
The page's two-factor section (issue #331) is not flagged either: `UserProfile` always renders
it, and the sign-in challenge at `/sign-in/two-factor` is registered in every environment.

## Rules

- **Default off.** A new flag ships disabled. The only reason to declare a default of `true` is a
  kill switch retrofitted onto behaviour that already ships, and that should be rare enough to
  argue for in review.
- **Boolean only.** Flags are on/off. Anything that needs a value is a configuration setting
  (`apiBaseUrl`, `graphqlUrl`, `notificationEventsUrl`, `flagsEndpoint`), not a flag.
- **No nesting.** Do not gate a flag on another flag; the combinations are untestable.
- **No flag in a hot loop.** Read it once per component, not per iteration.
- **Give it an owner and a removal trigger** in the pull request that introduces it — "remove when
  the new flow is enabled in production", not "remove eventually".
