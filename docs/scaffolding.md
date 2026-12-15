# Module and feature scaffolding

Modules and features are **generated**, not hand-rolled. One command emits a skeleton that
already satisfies dependency-cruiser, TypeScript, ESLint, jscpd, markdownlint, Prettier and
the rust-code-analysis metrics gate — so structure mistakes never reach red CI.

This page is the single place that documents how to create one. Everything else links here.

## Commands

```bash
make new-module name=orders                          # module + a first feature named `orders`
make new-module name=orders feature=order-list       # module + a named first feature
make new-module name=orders feature=order-list owner=@handle
make new-feature module=orders feature=order-detail  # add a feature to an existing module
make new-platform-area area=feature-flags            # a platform area in lib/ (layer=utils|config)
make new-platform-area area=feature-flags di=yes     # the same, with a ModuleRegistrar di.ts
make new-platform-feature feature=presence           # a platform feature
make verify-scaffold                                 # gate the templates themselves
```

`owner` defaults to the owner of the `*` line in `.github/CODEOWNERS` and must be an
`@user` or `@org/team` handle. Names must be lowercase kebab-case; the generator refuses
anything else.

The generator runs inside the dev container. `node_modules` there is a named Docker volume
that is only seeded the first time it is created, so a container built before `plop` was
added still will not have it and `bun x plop` fails. Recreate the volume once:

```bash
make clean && make start
```

## What `make new-module` writes

```text
src/modules/<module>/
├── package.json                  # module name + owners
├── README.md                     # public API contract stub
├── index.ts                      # module barrel (@/modules/<module>)
├── config/{tokens.ts,di.ts}      # DI symbols + ModuleRegistrar composition root
├── features/<feature>/
│   ├── index.tsx                 # the feature entry component (the routed page)
│   ├── components/<feature>-panel/index.tsx
│   ├── hooks/{index.ts,use-<feature>.ts}
│   ├── i18n/{en.json,uk.json}
│   ├── repositories/{index.ts,<feature>-repository-impl.ts}
│   ├── routes/index.ts           # module-owned route contract
│   ├── stores/index.ts           # the one sanctioned DI seam for the feature
│   ├── types/…                   # type-only files (issue #88)
│   └── assets/, data-providers/, transformers/, utils/   # kept by an empty .gitignore
└── hooks/, lib/, store/, transformers/, types/, utils/   # kept by an empty .gitignore
tests/unit/modules/<module>/features/<feature>/…   # hook + repository suites
tests/e2e/modules/<module>/features/<feature>/…    # Playwright skeleton
.github/CODEOWNERS                                 # one appended ownership line
```

`make new-feature` writes the `features/<feature>/` subtree plus its tests, and appends the
feature's DI token to `config/tokens.ts` and its registration to `config/di.ts`.

Generated files are run through `eslint --fix` and Prettier before the generator returns, and
the generator fails if any emitted line would breach the 100-character `max-len` gate — use a
shorter module or feature name if that happens.

## What it deliberately does not write

Two files are hand-maintained and order-sensitive, so the generator prints the exact lines
instead of rewriting them:

- `src/config/dependency-injection-config.ts` — import the module registrar and append it to
  the `registrars` array. Until you do, nothing in `config/di.ts` is registered.
- `src/routes/registry.ts` — import the route contract and append it to `routeModules`. Until
  you do, the page is unreachable.

The generated Playwright spec is not skipped: `.skip` and `.fixme` are banned outright, so the
spec ships live and fails until the route contract above is registered. Register it first, then
run the E2E suite.

## The folder law is single-sourced

[`config/module-shape.json`](../config/module-shape.json) is the only place the allowed
folder names live. Both the generator and `.dependency-cruiser.js` read it, so the skeleton
and the gate that judges it cannot disagree.

- **Module root** — `components`, `config`, `features`, `hooks`, `lib`, `store`, `transformers`,
  `types`, `utils`. `components` holds the UI seams more than one feature of the module shares
  (the user module's forms, password field and skeletons, issue #419), because a feature may not
  import a sibling feature.
- **Feature root** — `assets`, `components`, `data-providers`, `hooks`, `i18n`,
  `repositories`, `routes`, `stores`, `transformers`, `types`, `utils`. `data-providers` and
  `transformers` hold the Miro board's `[Data provider]` and `[Transformer]` classes; the
  generator keeps them, like `assets` and `utils`, as empty folders holding only a `.gitignore`,
  because it scaffolds every allowed feature folder it does not fill with code.
- **`tests/` root** — `apollo-server`, `builders`, `console-gate`, `e2e`, `fixtures`, `i18n`,
  `integration`, `load`, `memory-leak`, `mutation`, `unit`, `utils`, `visual`.
- **Test module root** — `components`, `features`, `helpers`, `lib`, `repositories`, `store`,
  `transformers`.
- **Test feature root** — same list as the feature root.

There is no `api/`, and no `helpers/` under `src/`: data access is `repositories/` and shared
module code is `lib/` or `utils/`. (`helpers/` _is_ allowed under a **test** module root — it
is a test-only fixture folder there, not a source layer.) Feature-level state lives in
`stores/` (plural); the module-wide store is `store/` (singular) at the module root.

`tests/unit/tooling/module-shape.test.ts` fails if `.dependency-cruiser.js` ever grows a
second copy of these lists, or if the generator emits a folder the policy does not allow.

## What the platform generators write

`src/platform` has the module shape (#419, Story 2.23), so it is scaffolded the same way.
`make new-platform-area area=<a> [layer=lib|utils|config] [di=yes]` writes:

```text
src/platform/<layer>/<a>/index.ts          # a provider class and its default instance
src/platform/<layer>/<a>/{tokens.ts,di.ts} # with di=yes: the area tokens and its ModuleRegistrar
src/platform/types/<a>/index.ts            # the area's type-only barrel
tests/unit/platform/<layer>/<a>/           # index.test.ts, and di.test.ts with di=yes
```

`make new-platform-feature feature=<f>` writes only feature-allowed folders:
`features/<f>/types/index.ts`, a Zustand store in `stores/use-<f>-store.ts`, the hook over it in
`hooks/use-<f>.ts` and `tests/unit/platform/features/<f>/hooks/use-<f>.test.ts`.

Neither generator rewrites a shared file. Each prints the lines to add by hand: the `exports` keys
for `src/platform/package.json` (`./<a>`, `./<a>/types`, plus `./<a>/di` and `./<a>/tokens` with a
registrar; `./<f>`, `./<f>/store` and `./<f>/types` for a feature), the matching
`tsconfig.paths.json` entries, the rows of the key table in `src/platform/README.md`, and, for a
registrar, the import and the array entry in `src/config/dependency-injection-config.ts`. Both
generators refuse to run when a destination or a printed key already exists.

## The self-verification gate

`make verify-scaffold` (CI check **`scaffold`**) generates a throwaway module, a platform area with
a registrar and a platform feature, applies the lines the platform generators print to
`src/platform/package.json`, `tsconfig.paths.json` and the `src/platform/README.md` key table
(`scripts/ci/apply-platform-scaffold.ts`), runs `lint-deps`, `lint-tsc`, `lint-eslint`, `lint-dup`,
`lint-md`, `lint-docs`, `lint-prettier` and `lint-metrics` against the generated tree and
`tests/unit/tooling/platform-specifier.test.ts` against the applied keys, then deletes every
generated path and restores `.github/CODEOWNERS` and the three platform files, failing unless each
is byte-identical to its backup. It fails if the templates drift from any of those configs. The
shell aggregator line is printed but not applied, so the shell's registrar set never changes.

Because the dev container runs as root, the generated files are root-owned on the host; the
cleanup therefore runs inside the same container. Override the gate list with
`make verify-scaffold SCAFFOLD_VERIFY_TARGETS="lint-deps lint-tsc"` for a faster local loop.
The Makefile owns the only definition of that list, so the script refuses to run when the
variable is unset rather than falling back to a second copy, and it refuses to run at all if
the list names a target the Makefile does not define — otherwise a typo would silently drop a
gate, since the Makefile marks every command-line goal phony.

The generated route path is `/<module>/<feature>` (or just `/<module>` when the feature name matches
the module). Feature names are only unique within a module and `RouteValidator` does not check for
duplicate paths, so an unqualified `/<feature>` would let one module's page shadow another's. The
app shell already owns five top-level paths, `/boards`, `/products`, `/orders`, `/contacts` and
`/analytics`, as coming-soon placeholders in `src/routes/app-routes.ts` (issue #362), so
`make new-module name=orders` generates a second `/orders` route that nothing rejects. A module that
implements one of those sections deletes the placeholder entry in the same change and points its
contract at the existing `ROUTE_PATHS` key, as [`src/routes/README.md`](../src/routes/README.md)
describes under "Coming-soon routes".

## Changing the templates

Templates live in [`scripts/templates/`](../scripts/templates) and the generator definitions
in [`plopfile.ts`](../plopfile.ts). After any change:

```bash
make format
make verify-scaffold
make test-unit-all
```

Never satisfy a gate by weakening it. If a generated file trips dependency-cruiser, ESLint,
TypeScript, jscpd or the metrics policy, fix the template.

Two generated features must not duplicate each other either — the jscpd gate has zero
tolerance. That is why the shared loading state machine lives in `src/hooks/use-async-list.ts`
and the shared section chrome in `src/components/ui-async-section/`, instead of being copied
into every scaffold.
