# Architecture Decision Records (ADRs)

This index lists the Architecture Decision Records for `@vilnacrm/platform-module`. The decisions
that created the package, ADR-007 and ADR-008, live in the crm repository; the records here start
with the first decision taken in this repository.

## Writing a new ADR

Copy `docs/adr/template.md` to `docs/adr/NNN-kebab-case-slug.md`, fill in every section,
and add a row to this index. `make lint-docs` validates the filename, the metadata block, the
status vocabulary, the required sections, and that this index and the ADR directory agree.

Statuses are `Proposed`, `Approved`, `Rejected`, `Deprecated`, and `Superseded`; the vocabulary
and the required sections live in [`config/docs-policy.json`](../../config/docs-policy.json).
A pull request that changes `src/config/**`, `src/lib/di/**`, `src/hooks/use-service.ts`,
`config/module-shape.json`, `.dependency-cruiser.js`, `config/browser-support.json` or the
`exports`, `peerDependencies` or `dependencies` of `package.json` must also add or modify an ADR
file, `docs/adr/NNN-kebab-case-slug.md`, that still exists at the pull request's head, or carry the
`adr:not-required` label or a line holding only `[no-adr]` in its body; `make check-adr-drift`
enforces it. Editing this index or `docs/adr/template.md` does not count, and neither does
deleting an ADR.
