# Spike 417: the web flag provider (S28.3)

- Date: 2026-12-27
- Scope: S28.3 (T28.3.1 to T28.3.5), CRM-FR-30, OQ-3, issue
  [#443](https://github.com/VilnaCRM-Org/crm/issues/443)
- Relay: GO Feature Flag 1.59.1, the image and digest of the add-on `flags` in `bootstrap-infrastructure`
- The relay of the platform stays switched off. Nothing here switches it on.

## Decision

The app uses the generic OFREP provider, `@openfeature/ofrep-web-provider` 0.4.3 with
`@openfeature/web-sdk` 1.10.0, in a lazy chunk. It is the only one of the two that works through the
route that the edge will allow, `POST /ofrep/v1/evaluate/*`. This is the package that `package.json`
already has, so the spike changes no production code.

## The two candidates

Both ran in a scratch workspace (Node.js 22) against the pinned relay, with the same two flags, and
then against an address where nothing listens.

| Question                       | OFREP web provider 0.4.3        | GO Feature Flag web provider 0.2.11                                                           |
| ------------------------------ | ------------------------------- | --------------------------------------------------------------------------------------------- |
| Routes it called               | `POST /ofrep/v1/evaluate/flags` | `POST /v1/allflags`, WebSocket `/stream/v1/ws/flag/change`, `POST /v1/data/collector`         |
| Passes the edge route of FR-22 | Yes                             | No, none of its three routes does                                                             |
| Flag on, flag off, unknown     | `true`, `false`, the default    | `true`, `false`, the default                                                                  |
| Relay down                     | The start fails, then defaults  | It reports ready, then defaults, so the app could not tell a failed relay from one that is up |
| Provider and SDK, minified     | 51.6 kB, 13.8 kB gzip           | 57.5 kB, 15.0 kB gzip                                                                         |
| Tied to one relay              | No                              | Yes                                                                                           |

The OFREP provider runs with `cacheMode: 'disabled'` and `changeDetection: 'none'`, as in
`src/config/runtime/flags/flag-relay-client.ts`: no storage, no polling, no event stream.

The scratch workspace and its logs were not kept. The numbers of the bundle repeat with two builds of
the image, the slice repeats with `make test-image-e2e`.

## Cost in the bundle

Two production builds of the same commit, with and without the import of the relay client:

| Part                           | With   | Without | Budget (`config/performance-budget.json`) |
| ------------------------------ | ------ | ------- | ----------------------------------------- |
| Initial entrypoint, gzip       | 146632 | 146597  | 165000                                    |
| Initial entrypoint, raw        | 451155 | 451107  | 470000                                    |
| Lazy chunk of SDK and provider | 13936  | -       | 130000 for one asset, gzip                |
| Lazy chunk `flag-relay`, gzip  | 438    | -       | 130000 for one asset, gzip                |

So the entrypoint pays 35 bytes gzip. The 14.4 kB gzip of the lazy chunks are loaded only where
`flagsEndpoint` is set, which is nowhere today. The limit of 5 kB gzip for an eager provider in the
architecture is exceeded, so the lazy chunk stays.

## The slice in a real browser

`make test-image-e2e` runs `tests/e2e/flag-relay` on every pull request that is no draft, in the job `cluster image`:
Chromium, the image that serves the CRM in the cluster, and the pinned relay beside it.

| Case                                                | Result                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| Relay up                                            | One `POST /ofrep/v1/evaluate/flags`, 200, `true` and `false` as defined |
| Any other request of the page to the relay          | None. Playwright answers the CORS preflight of a routed page itself     |
| The preflight, `OPTIONS` sent straight to the relay | 204, every origin, `POST` and `content-type` allowed                    |
| What is sent                                        | `targetingKey` (a random id) and `app: crm`, nothing else               |
| The answer allows another origin only               | The browser blocks it, the sign-in goes on                              |
| Relay down (the test refuses the connection)        | The sign-in goes on                                                     |

The app declares no flag, so no component reads a value in the slice. That the value of the relay
reaches `isEnabled` and `waitForFlag`, and that a failure returns the default, is proved with Jest in
`tests/integration/config/flag-relay.integration.test.ts`.

**The relay itself refuses no origin.** Version 1.59.1 answers every origin and has no setting for a
list, which the platform found too (`specs/issue-331-feature-flags/P0-flag-relay.md` in
`bootstrap-infrastructure`). The blocked case above is therefore an answer that the test writes. The
edge has to hold the list of origins before the public host `flags` opens.

## Open

- The record of the platform (S28.5) should link to this one. It is in another repository.
- The Rust slice of the org story is not part of the crm.
- Repeat the slice through the edge, with its list of origins and its Content-Security-Policy, when the
  public host exists.
