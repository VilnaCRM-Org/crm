const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const listFolders = (folders) => folders.join(', ');
const disallowedFolderSegment = (folders) =>
  `(?!(?:${folders.map(escapeRegExp).join('|')})/)[^/]+/`;

class ModuleShapeRuleBuilder {
  constructor({ shape, moduleRoot, testsModuleRoot, moduleCompositionRoot }) {
    this.shape = shape;
    this.moduleRoot = moduleRoot;
    this.testsModuleRoot = testsModuleRoot;
    this.moduleCompositionRoot = moduleCompositionRoot;
  }

  rules() {
    return [...this.featureRules(), ...this.layerRules(), ...this.folderRules()];
  }

  sharedLayers() {
    return this.shape.module.allowedFolders.filter((folder) => folder !== 'features');
  }

  featureRules() {
    const MODULE_ROOT = this.moduleRoot;
    const DI_MODULE_COMPOSITION_ROOT = this.moduleCompositionRoot;
    const SHARED_LAYERS = this.sharedLayers();
    return [
      {
        name: 'feature-hooks-file-convention',
        comment:
          'Feature hooks folder should only expose index files and use-* hooks ' +
          '(bulletproof-react convention).',
        severity: 'error',
        from: {
          path:
            `^${MODULE_ROOT}/features/[^/]+/hooks/` +
            '(?!index[.](?:js|mjs|cjs|jsx|ts|mts|cts|tsx)$|' +
            'use-[a-z0-9-]+[.](?:js|mjs|cjs|jsx|ts|mts|cts|tsx)$).+',
        },
        to: {},
      },
      {
        name: 'no-cross-feature-imports',
        comment:
          'Features within a module must not import from sibling features. Use ' +
          'the module-level shared layers (hooks, lib, store, types, utils) instead.',
        severity: 'error',
        from: {
          path: `^${MODULE_ROOT}/features/([^/]+)/`,
        },
        to: {
          path: '^$1/features/(?!$2/)',
        },
      },
      {
        name: 'no-feature-internal-imports',
        comment:
          `Module-level shared layers (${listFolders(SHARED_LAYERS)}) must import a feature ` +
          'through its public API (feature index barrel), not deep ' +
          'feature-internal files. (lib is additionally blocked from every feature ' +
          'import by no-lib-to-features.) Sibling-feature imports are handled by ' +
          'no-cross-feature-imports; outside-module imports by no-module-internal-imports. ' +
          'Exempt: the module DI composition root (config/di.ts), which wires the feature ' +
          'internals into the container (issue #109); it stays module-scoped via ' +
          'no-composition-root-cross-module-imports.',
        severity: 'error',
        from: {
          path: `^${MODULE_ROOT}/(?:${SHARED_LAYERS.map(escapeRegExp).join('|')})/`,
          pathNot: [DI_MODULE_COMPOSITION_ROOT],
        },
        to: {
          path: '^$1/features/[^/]+/' + '(?!index[.](?:js|mjs|cjs|jsx|ts|mts|cts|tsx)$).+',
        },
      },
      {
        name: 'no-components-to-repositories',
        comment:
          'Components must not import repositories directly. Use hooks as the ' +
          'mediator between UI and data-access layers.',
        severity: 'error',
        from: {
          path: `^${MODULE_ROOT}/features/[^/]+/components/`,
        },
        to: {
          path: '^$1/features/[^/]+/repositories/',
        },
      },
    ];
  }

  layerRules() {
    const MODULE_ROOT = this.moduleRoot;
    const PLATFORM_SHAPE_ROOT = escapeRegExp(this.shape.platform.root);
    const PLATFORM_SHARED_LAYERS = this.sharedLayers();
    const SHARED_LAYER_PATTERN = PLATFORM_SHARED_LAYERS.map(escapeRegExp).join('|');
    return [
      {
        name: 'no-components-to-store',
        comment:
          'Feature components must not import from the module store directly. Use ' +
          'hooks (use-* files) to access store state and dispatch.',
        severity: 'error',
        from: {
          path: `^${MODULE_ROOT}/features/[^/]+/components/`,
          pathNot: '/use-[a-z0-9-]+[.]ts$',
        },
        to: {
          path: '^$1/store/',
        },
      },
      {
        name: 'no-store-to-feature-ui',
        comment: 'Module store must not depend on feature components, hooks, or routes.',
        severity: 'error',
        from: {
          path: `^${MODULE_ROOT}/store/`,
        },
        to: {
          path: '^$1/features/[^/]+/(components|hooks|routes)/',
        },
      },
      {
        name: 'no-lib-to-features',
        comment:
          'Module lib is a shared utility layer and must not depend on feature-specific code.',
        severity: 'error',
        from: {
          path: `^${MODULE_ROOT}/lib/`,
        },
        to: {
          path: '^$1/features/',
        },
      },
      {
        name: 'platform-shared-layers-no-feature-import',
        comment:
          `The platform shared layers (${listFolders(PLATFORM_SHARED_LAYERS)}) must not import ` +
          'a platform feature: a feature is reached only through its exports key (issue #419, ' +
          'Story 2.23).',
        severity: 'error',
        from: {
          path: `^${PLATFORM_SHAPE_ROOT}/(?:${SHARED_LAYER_PATTERN})/`,
        },
        to: {
          path: `^${PLATFORM_SHAPE_ROOT}/features/`,
        },
      },
    ];
  }

  folderRules() {
    const MODULE_ROOT = this.moduleRoot;
    const TESTS_MODULE_ROOT = this.testsModuleRoot;
    const MODULE_SHAPE = this.shape;
    return [
      {
        name: 'module-allowed-folders',
        comment: `Module root may only contain allowed folders: ${listFolders(
          MODULE_SHAPE.module.allowedFolders
        )}. Scaffold one with \`make new-module\` (config/module-shape.json).`,
        severity: 'error',
        from: {
          path: `^${MODULE_ROOT}/${disallowedFolderSegment(MODULE_SHAPE.module.allowedFolders)}`,
        },
        to: {},
      },
      {
        name: 'feature-allowed-folders',
        comment: `Feature root may only contain allowed folders: ${listFolders(
          MODULE_SHAPE.feature.allowedFolders
        )}. Scaffold one with \`make new-feature\` (config/module-shape.json).`,
        severity: 'error',
        from: {
          path:
            `^${MODULE_ROOT}/features/[^/]+/` +
            disallowedFolderSegment(MODULE_SHAPE.feature.allowedFolders),
        },
        to: {},
      },
      {
        name: 'tests-module-allowed-folders',
        comment: `Test module root may only contain allowed folders: ${listFolders(
          MODULE_SHAPE.tests.moduleAllowedFolders
        )}.`,
        severity: 'error',
        from: {
          path:
            `^${TESTS_MODULE_ROOT}/` +
            disallowedFolderSegment(MODULE_SHAPE.tests.moduleAllowedFolders),
        },
        to: {},
      },
      {
        name: 'tests-feature-allowed-folders',
        comment: `Test feature root may only contain allowed folders: ${listFolders(
          MODULE_SHAPE.tests.featureAllowedFolders
        )}.`,
        severity: 'error',
        from: {
          path:
            `^${TESTS_MODULE_ROOT}/features/[a-z0-9-]+/` +
            disallowedFolderSegment(MODULE_SHAPE.tests.featureAllowedFolders),
        },
        to: {},
      },
    ];
  }
}

module.exports = { ModuleShapeRuleBuilder, escapeRegExp, listFolders, disallowedFolderSegment };
