# Specs

BMAD planning and Ralph implementation artifacts, grouped per spec.

## Layout

Each spec owns one folder with two artifact subfolders:

```text
specs/
└── <spec-name>/
    ├── planning-artifacts/        # PRD, architecture, epics (BMAD phases 1-3)
    └── implementation-artifacts/  # Story files produced during implementation
```

## Current Specs

| Spec                          | Status      |
| ----------------------------- | ----------- |
| `rust-code-analysis`          | Implemented |
| `start-ci-chromium`           | Implemented |
| `eslint-suppressions`         | In progress |
| `makefile-playwright-targets` | Planned     |
| `sign-up-sign-in-pages`       | In progress |
| `enterprise-app-shell`        | Implemented |
| `309-error-pages`             | In progress |
| `social-sign-in`              | In progress |
| `417-k8s-static-web-server`   | Planned     |
| `user-module-microfrontend`   | In progress |

## Conventions

- Planning artifacts are named `<type>-<spec-name>-<date>.md`
  (`type` is `brief`, `research`, `prd`, `ux`, `architecture`, `epics`, `readiness`, or
  `run-summary`).
- Implementation artifacts are story files named `<epic>-<story>-<slug>.md`.
- The active spec is selected in `_bmad/config.yaml` via the
  `planning_artifacts` and `implementation_artifacts` paths. `_bmad/` is not a
  repository directory: it is a local install that `bmalph init` generates and
  `.gitignore` excludes, so a fresh clone has to run `bmalph init` before any
  BMAD workflow can find a spec. `bmalph upgrade` refreshes the install and
  `bmalph doctor` checks it.
- Do not scan this folder in lint or suppression checks; documents quote
  directive examples that are not real code.
