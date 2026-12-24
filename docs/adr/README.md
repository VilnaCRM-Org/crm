# Architecture Decision Records (ADRs)

This index lists the Architecture Decision Records for this repository.

- [ADR-001: Module Federation vs Single-SPA](./001-module-federation-vs-single-spa.md)
- [ADR-002: Zustand vs Redux for Client State Management](./002-zustand-over-redux.md)
- [ADR-003: Move the toolchain to Bun 1.4, installing with Bun](./003-rust-javascript-toolchain.md)
- [ADR-004: Read notification-service through GraphQL only](./004-notification-service-graphql-only.md)
- [ADR-005: Link social accounts over GraphQL, with a REST link start and a public relay route](./005-social-account-linking-transport.md)
- [ADR-006: Sign in with social providers over user-service's REST flow](./006-social-sign-in-over-rest.md)
- [ADR-007: Serve the cluster image with static-web-server and a mounted runtime configuration](./007-static-web-server-runtime.md)

## Writing a new ADR

Copy [`template.md`](./template.md) to `docs/adr/NNN-kebab-case-slug.md`, fill in every section,
and add a row to the list above. `make lint-adr` validates the filename, the metadata block, the
status vocabulary, the required sections, and that this index and the ADR directory agree.

Statuses are `Proposed`, `Approved`, `Rejected`, `Deprecated`, and `Superseded`; the vocabulary
and the required sections live in [`config/docs-policy.json`](../../config/docs-policy.json).
