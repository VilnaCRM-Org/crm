const MODULE_SHAPE = require('./config/module-shape.json');
const SOURCE_EXPORTS = require('./config/source-exports.json');
const { ModuleShapeRuleBuilder, escapeRegExp } = require('./config/module-shape-rules.js');
const { PlatformBoundaryRuleBuilder } = require('./config/platform-boundary-rules.js');
const { PaintPathBridgeRuleBuilder } = require('./config/paint-path-bridge-rule.js');
const DI_COLLABORATOR_POLICY = require('./config/di-collaborator-policy.js').withPaths(
  require('./config/di-collaborator-paths.js')
);

const SOURCE_ROOT = 'src/';
const PLATFORM_SHAPE_ROOT = escapeRegExp(MODULE_SHAPE.platform.root);
const TESTS_MODULE_ROOT = `(${MODULE_SHAPE.platform.testsRoots.map(escapeRegExp).join('|')})`;
const ENTRY_TARGETS = Object.fromEntries(
  Object.entries(SOURCE_EXPORTS).map(([key, target]) => [key, target.replace(/^\.\/src\//, './')])
);

const MODULE_SHAPE_RULES = new ModuleShapeRuleBuilder({
  shape: MODULE_SHAPE,
  moduleRoot: `(${PLATFORM_SHAPE_ROOT})`,
  testsModuleRoot: TESTS_MODULE_ROOT,
  moduleCompositionRoot: '^src/config/[^/]+/di[.]ts$',
});
const PLATFORM_BOUNDARY = new PlatformBoundaryRuleBuilder(
  SOURCE_ROOT,
  ENTRY_TARGETS,
  '^[.]storybook/'
);
const PLATFORM_SERVICES =
  '^src/(?:(?:lib|types)/(?:https-client|resilience|error-handling|error-reporting|' +
  'security-events|locale-formatter|observability)|(?:utils|types)/error-parsing)/';
const TYPE_FILES = ['^src/.+/types[.]ts$', '^src/.+/types/', '^src/.+[.]types[.]ts$'];

const GRAPH_RULES = [
  {
    name: 'no-circular',
    severity: 'error',
    from: {},
    to: { circular: true },
  },
  {
    name: 'no-orphans',
    severity: 'error',
    from: {
      orphan: true,
      pathNot: [
        '(^|/)[.][^/]+[.](?:js|cjs|mjs|ts|cts|mts|json)$',
        '[.]d[.]ts$',
        '(^|/)tsconfig[.]json$',
        '(^|/)__mocks__/.*[.](?:js|cjs|mjs|ts|cts|mts|jsx|tsx)$',
      ],
    },
    to: {},
  },
  {
    name: 'no-shared-ui-to-http-client',
    severity: 'error',
    from: {
      path:
        '^src/(lib/(?:reliability|locale-catalog|routing|theme|di)|utils/live-region|' +
        'hooks|components|features)/',
    },
    to: {
      path: '^src/lib/https-client/',
      pathNot: '^src/lib/https-client/http-error\\.ts$',
      dependencyTypesNot: ['type-only'],
    },
  },
  {
    name: 'components-no-direct-injectable-import',
    severity: 'error',
    from: { path: '^src/.+[.]tsx$', pathNot: '[.](?:stories|test|spec)[.]tsx$' },
    to: {
      path: [PLATFORM_SERVICES, '(?:-factory|-mapper)[.]tsx?$', 'error-handler'],
      dependencyTypesNot: ['type-only'],
    },
  },
  {
    name: 'type-files-imported-as-type-only',
    severity: 'error',
    from: { path: '^src/', pathNot: ['[.]d[.]ts$'] },
    to: {
      path: TYPE_FILES,
      pathNot: ['[.]d[.]ts$'],
      dependencyTypes: ['import', 'export'],
      dependencyTypesNot: ['type-only'],
    },
  },
  {
    name: 'type-files-no-runtime-imports',
    severity: 'error',
    from: { path: TYPE_FILES, pathNot: ['[.]d[.]ts$'] },
    to: { path: '^src/', pathNot: ['[.]d[.]ts$'], dependencyTypesNot: ['type-only'] },
  },
];

const PAINT_PATH_BRIDGE = new PaintPathBridgeRuleBuilder({
  paintRoots: [
    'src/components/',
    'src/config/runtime-config/app-config-source.ts',
    'src/lib/error-reporting/boundary-error-reporter.ts',
    'src/lib/observability/observability-core.ts',
  ],
  bridgeFile: 'src/hooks/use-service.ts',
});

module.exports = {
  forbidden: [
    ...GRAPH_RULES,
    PLATFORM_BOUNDARY.platformIsLeaf(),
    PLATFORM_BOUNDARY.declaredEntriesOnly(),
    PAINT_PATH_BRIDGE.rule(),
    DI_COLLABORATOR_POLICY.dependencyCruiserRule(`^${SOURCE_ROOT}`),
    ...MODULE_SHAPE_RULES.rules(),
  ],
  options: {
    doNotFollow: { path: ['node_modules'] },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.d.ts', '.js'],
      mainFields: ['main', 'types', 'typings'],
    },
    skipAnalysisNotInRules: true,
  },
};
