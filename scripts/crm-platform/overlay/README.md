# crm-platform

`@vilnacrm/crm-platform` is the shared platform layer of the VilnaCRM shell and its federated
remotes: the error classes, runtime and build-time configuration, the HTTPS client, resilience,
observability, reliability, the session store, the DI container holder, the notification outlet
and the shell-shared UI seams.

It was extracted from `VilnaCRM-Org/crm` with its history (ADR-008, option 4). Every entry point is
an `exports` key of `package.json`; `config/source-exports.json` maps each key to its source file
under `src/`.

## Install

The package ships as a GitHub release tarball, installed by URL:

```bash
bun add https://github.com/VilnaCRM-Org/crm-platform/releases/download/v1.0.0/vilnacrm-crm-platform-1.0.0.tgz
```

Every third-party package the platform imports is a `peerDependency`, so the shell and each remote
share one copy of React, MUI, tsyringe and the rest.

## Versioning

The first release is `1.0.0`. A breaking change to any entry point is a major release: the shell
upgrades first, and the remotes follow.
