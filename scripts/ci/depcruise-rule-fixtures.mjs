const reexport = (from) => `import subject from '${from}';\n\nexport default subject;\n`;
const leaf = (value) => `export default '${value}';\n`;
const useNpm = (name) => `import subject from '${name}';\n\nexport default subject;\n`;
const npmPackage = (name, extra = {}) =>
  `${JSON.stringify({ name, version: '1.0.0', main: 'index.js', ...extra }, null, 2)}\n`;
const manifest = (extra) =>
  `${JSON.stringify({ name: 'fixture', version: '1.0.0', ...extra }, null, 2)}\n`;
const npmBody = "module.exports = 'subject';\n";
const typeReexport = (from) =>
  `import type { Subject } from '${from}';\n\nexport type { Subject };\n`;
const typeLeaf = "export type Subject = 'subject';\n";

const edgeCase = (from, specifier, to, body = reexport) => ({
  [from]: body(specifier),
  [to]:
    body === typeReexport
      ? typeLeaf
      : leaf(
          to
            .split('/')
            .pop()
            .replace(/\.tsx?$/, '')
        ),
});

export const FIXTURES = {
  'no-circular': {
    files: {
      'src/services/alpha/index.ts': reexport('../beta'),
      'src/services/beta/index.ts': reexport('../alpha'),
    },
  },
  'no-orphans': {
    files: { 'src/utils/lonely/index.ts': leaf('lonely') },
  },
  'no-deprecated-core': {
    files: { 'src/utils/thing/index.ts': reexport('punycode') },
  },
  'not-to-deprecated': {
    files: {
      'package.json': manifest({ dependencies: { 'fx-old-pkg': '1.0.0' } }),
      'node_modules/fx-old-pkg/package.json': npmPackage('fx-old-pkg', {
        deprecated: 'use something else',
      }),
      'node_modules/fx-old-pkg/index.js': npmBody,
      'src/utils/thing/index.ts': useNpm('fx-old-pkg'),
    },
  },
  'no-non-package-json': {
    files: {
      'package.json': manifest({ dependencies: {} }),
      'node_modules/fx-ghost-pkg/package.json': npmPackage('fx-ghost-pkg'),
      'node_modules/fx-ghost-pkg/index.js': npmBody,
      'src/utils/thing/index.ts': useNpm('fx-ghost-pkg'),
    },
  },
  'not-to-unresolvable': {
    files: { 'src/utils/thing/index.ts': reexport('./nope') },
  },
  'no-duplicate-dep-types': {
    files: {
      'package.json': manifest({
        dependencies: { 'fx-dual-pkg': '1.0.0' },
        devDependencies: { 'fx-dual-pkg': '1.0.0' },
      }),
      'node_modules/fx-dual-pkg/package.json': npmPackage('fx-dual-pkg'),
      'node_modules/fx-dual-pkg/index.js': npmBody,
      'scripts/probe/index.ts': useNpm('fx-dual-pkg'),
    },
  },
  'not-to-test': {
    files: edgeCase(
      'src/utils/thing/index.ts',
      '../../../tests/utils/helper',
      'tests/utils/helper.ts'
    ),
  },
  'not-to-spec': {
    files: edgeCase('src/utils/thing/index.ts', './helper.test', 'src/utils/thing/helper.test.ts'),
  },
  'not-to-dev-dep': {
    files: {
      'package.json': manifest({ devDependencies: { 'fx-dev-pkg': '1.0.0' } }),
      'node_modules/fx-dev-pkg/package.json': npmPackage('fx-dev-pkg'),
      'node_modules/fx-dev-pkg/index.js': npmBody,
      'src/utils/thing/index.ts': useNpm('fx-dev-pkg'),
    },
  },
  'optional-deps-used': {
    files: {
      'package.json': manifest({ optionalDependencies: { 'fx-opt-pkg': '1.0.0' } }),
      'node_modules/fx-opt-pkg/package.json': npmPackage('fx-opt-pkg'),
      'node_modules/fx-opt-pkg/index.js': npmBody,
      'src/utils/thing/index.ts': useNpm('fx-opt-pkg'),
    },
  },
  'peer-deps-used': {
    files: {
      'package.json': manifest({ peerDependencies: { 'fx-peer-pkg': '1.0.0' } }),
      'node_modules/fx-peer-pkg/package.json': npmPackage('fx-peer-pkg'),
      'node_modules/fx-peer-pkg/index.js': npmBody,
      'src/utils/thing/index.ts': useNpm('fx-peer-pkg'),
    },
  },
  'no-cross-module-imports': {
    files: edgeCase(
      'src/modules/orders/store/user-slice.ts',
      '../../billing',
      'src/modules/billing/index.ts'
    ),
  },
  'no-module-internal-imports': {
    files: edgeCase(
      'src/utils/thing/index.ts',
      '../../modules/user/store/user-slice',
      'src/modules/user/store/user-slice.ts'
    ),
  },
  'no-components-import-modules': {
    files: edgeCase(
      'src/components/ui-button/index.ts',
      '../../modules/user',
      'src/modules/user/index.ts'
    ),
    variants: {
      'platform-ui': edgeCase(
        'src/platform/components/ui-button/index.ts',
        '../../../modules/user',
        'src/modules/user/index.ts'
      ),
    },
    variantAlsoFires: {
      'platform-ui': ['platform-is-leaf'],
    },
  },
  'no-repository-internal-imports': {
    files: edgeCase(
      'src/modules/user/features/auth/hooks/use-thing.ts',
      '../repositories/auth-repository',
      'src/modules/user/features/auth/repositories/auth-repository.ts'
    ),
  },
  'no-repositories-to-ui-hooks': {
    alsoFires: ['injectable-classes-no-value-imports'],
    files: edgeCase(
      'src/modules/user/features/auth/repositories/auth-repository.ts',
      '../components/login-form',
      'src/modules/user/features/auth/components/login-form.ts'
    ),
  },
  'feature-hooks-file-convention': {
    files: edgeCase(
      'src/modules/user/features/auth/hooks/helper.ts',
      './use-thing',
      'src/modules/user/features/auth/hooks/use-thing.ts'
    ),
  },
  'no-feature-direct-http-client': {
    alsoFires: ['injectable-classes-no-value-imports', 'platform-declared-entries-only'],
    files: edgeCase(
      'src/modules/user/features/auth/stores/auth-store.ts',
      '../../../../../platform/lib/https-client',
      'src/platform/lib/https-client/index.ts'
    ),
  },
  'no-store-direct-http-client': {
    alsoFires: ['injectable-classes-no-value-imports', 'platform-declared-entries-only'],
    files: edgeCase(
      'src/modules/user/store/user-slice.ts',
      '../../../platform/lib/https-client',
      'src/platform/lib/https-client/index.ts'
    ),
  },
  'no-feature-ui-to-services': {
    files: edgeCase(
      'src/modules/orders/features/auth/components/login-form.ts',
      '../../../../../services/error',
      'src/services/error/index.ts'
    ),
    variants: {
      'platform-services': edgeCase(
        'src/modules/orders/features/auth/components/login-form.ts',
        '../../../../../platform/lib/error-handling',
        'src/platform/lib/error-handling/index.ts'
      ),
      'module-scrubbers': edgeCase(
        'src/modules/orders/features/auth/hooks/use-login.ts',
        '../../../lib/scrubbing/two-factor-text-scrubber',
        'src/modules/orders/lib/scrubbing/two-factor-text-scrubber.ts'
      ),
      'platform-types': edgeCase(
        'src/modules/orders/features/auth/hooks/use-login.ts',
        '../../../../../platform/types/https-client',
        'src/platform/types/https-client/index.ts',
        typeReexport
      ),
    },
  },
  'no-apollo-client-outside-data-layer': {
    files: {
      'package.json': manifest({ dependencies: { '@apollo/client': '1.0.0' } }),
      'node_modules/@apollo/client/package.json': npmPackage('@apollo/client'),
      'node_modules/@apollo/client/index.js': npmBody,
      'src/components/user-list/index.tsx': useNpm('@apollo/client'),
    },
  },
  'no-shared-ui-to-http-client': {
    alsoFires: ['platform-declared-entries-only'],
    files: edgeCase(
      'src/hooks/use-users.ts',
      '../platform/lib/https-client/fetch-https-client',
      'src/platform/lib/https-client/fetch-https-client.ts'
    ),
    variants: {
      'platform-ui': edgeCase(
        'src/platform/components/ui-button/index.ts',
        '../../lib/https-client/fetch-https-client',
        'src/platform/lib/https-client/fetch-https-client.ts'
      ),
      'platform-theme': edgeCase(
        'src/platform/lib/theme/theme.ts',
        '../https-client/fetch-https-client',
        'src/platform/lib/https-client/fetch-https-client.ts'
      ),
      'platform-feature': edgeCase(
        'src/platform/features/session/hooks/use-session-token.ts',
        '../../../lib/https-client/fetch-https-client',
        'src/platform/lib/https-client/fetch-https-client.ts'
      ),
      'module-hook': edgeCase(
        'src/modules/user/hooks/use-abortable-submit.ts',
        '../../../platform/lib/https-client/http-error-guard',
        'src/platform/lib/https-client/http-error-guard.ts'
      ),
      'module-component': edgeCase(
        'src/modules/user/components/ui-code-field/code-cells.ts',
        '../../../../platform/lib/https-client/http-error-guard',
        'src/platform/lib/https-client/http-error-guard.ts'
      ),
    },
  },
  'no-di-config-import-outside-composition-root': {
    files: edgeCase(
      'src/utils/thing/index.ts',
      '../../config/dependency-injection-config',
      'src/config/dependency-injection-config.ts'
    ),
    variants: {
      'platform-registrar': edgeCase(
        'src/utils/thing/index.ts',
        '../../platform/utils/error-parsing/di',
        'src/platform/utils/error-parsing/di.ts'
      ),
      'platform-bridge': edgeCase(
        'src/platform/hooks/use-service.ts',
        '../../config/dependency-injection-config',
        'src/config/dependency-injection-config.ts'
      ),
      'shared-component': edgeCase(
        'src/components/x.ts',
        '../config/dependency-injection-config',
        'src/config/dependency-injection-config.ts'
      ),
    },
    silent: {
      'shell-registrar-source': edgeCase(
        'src/config/shell-registrar-source.ts',
        './dependency-injection-config',
        'src/config/dependency-injection-config.ts'
      ),
    },
    variantAlsoFires: {
      'platform-bridge': ['platform-is-leaf'],
    },
  },
  'no-module-registrar-import-outside-module-root': {
    files: edgeCase(
      'src/modules/m/features/f/hooks/use-x.ts',
      '../../../lib/apollo/di',
      'src/modules/m/lib/apollo/di.ts'
    ),
    variants: {
      'feature-registrar': edgeCase(
        'src/modules/m/features/f/hooks/use-y.ts',
        '../di',
        'src/modules/m/features/f/di.ts'
      ),
    },
    silent: {
      'module-composition-root': edgeCase(
        'src/modules/m/config/di.ts',
        '../lib/apollo/di',
        'src/modules/m/lib/apollo/di.ts'
      ),
    },
  },
  'components-no-direct-injectable-import': {
    files: edgeCase(
      'src/components/ui-button/index.tsx',
      '../../services/error',
      'src/services/error/index.ts'
    ),
    variants: {
      'platform-services': edgeCase(
        'src/components/ui-button/index.tsx',
        '../../platform/lib/error-handling',
        'src/platform/lib/error-handling/index.ts'
      ),
      'feature-data-providers': edgeCase(
        'src/modules/user/features/settings/components/profile-form/index.tsx',
        '../../data-providers/profile-provider',
        'src/modules/user/features/settings/data-providers/profile-provider.ts'
      ),
      'feature-transformers': edgeCase(
        'src/modules/user/features/settings/components/profile-form/index.tsx',
        '../../transformers/graphql-profile-transformer',
        'src/modules/user/features/settings/transformers/graphql-profile-transformer.ts'
      ),
      'module-transformers': edgeCase(
        'src/modules/user/features/settings/components/profile-form/index.tsx',
        '../../../../transformers/user-service-error-transformer',
        'src/modules/user/transformers/user-service-error-transformer.ts'
      ),
      'module-scrubbers': edgeCase(
        'src/modules/user/components/ui-code-field/index.tsx',
        '../../lib/scrubbing/two-factor-text-scrubber',
        'src/modules/user/lib/scrubbing/two-factor-text-scrubber.ts'
      ),
    },
  },
  'no-paint-path-import-di-bridge': {
    files: {
      'src/modules/user/features/auth/components/login-form.ts': reexport(
        '../../../../../platform/components/ui-button'
      ),
      'src/platform/components/ui-button/index.tsx': reexport('../../hooks/use-service'),
      'src/platform/hooks/use-service.ts': leaf('use-service'),
    },
    silent: {
      'container-holder': {
        'src/modules/user/features/auth/components/login-form.ts': reexport(
          '../../../../../platform/components/ui-button'
        ),
        'src/platform/components/ui-button/index.tsx': reexport('../../lib/di/container-provider'),
        'src/platform/lib/di/container-provider.ts': leaf('container-provider'),
      },
    },
  },
  'no-eager-shell-import-di-bridge': {
    files: edgeCase(
      'src/routes/x.ts',
      '../platform/hooks/use-service',
      'src/platform/hooks/use-service.ts'
    ),
    silent: {
      'container-holder': edgeCase(
        'src/routes/x.ts',
        '../platform/lib/di/container-provider',
        'src/platform/lib/di/container-provider.ts'
      ),
    },
  },
  'injectable-classes-no-value-imports': {
    files: edgeCase(
      'src/services/error/error-handler.ts',
      '../https-client/fetch-https-client',
      'src/services/https-client/fetch-https-client.ts'
    ),
  },
  'no-composition-root-cross-module-imports': {
    alsoFires: ['no-cross-module-imports'],
    files: edgeCase(
      'src/modules/orders/config/tokens.ts',
      '../../billing',
      'src/modules/billing/index.ts'
    ),
  },
  'no-providers-import-feature-internals': {
    alsoFires: ['no-module-internal-imports'],
    files: edgeCase(
      'src/providers/app-providers.ts',
      '../modules/user/features/auth/components/login-form',
      'src/modules/user/features/auth/components/login-form.ts'
    ),
    variants: {
      'platform-ui': edgeCase(
        'src/platform/lib/theme/mui-theme-shell.ts',
        '../../../modules/user/features/auth/components/login-form',
        'src/modules/user/features/auth/components/login-form.ts'
      ),
    },
    variantAlsoFires: {
      'platform-ui': ['no-module-internal-imports', 'platform-is-leaf'],
    },
  },
  'no-components-import-feature-internals': {
    alsoFires: ['no-components-import-modules', 'no-module-internal-imports'],
    files: edgeCase(
      'src/components/ui-button/index.ts',
      '../../modules/user/features/auth/components/login-form',
      'src/modules/user/features/auth/components/login-form.ts'
    ),
    variants: {
      'platform-ui': edgeCase(
        'src/platform/components/ui-button/index.ts',
        '../../../modules/user/features/auth/components/login-form',
        'src/modules/user/features/auth/components/login-form.ts'
      ),
    },
    variantAlsoFires: {
      'platform-ui': [
        'no-components-import-modules',
        'no-module-internal-imports',
        'platform-is-leaf',
      ],
    },
  },
  'no-routes-import-feature-internals': {
    files: edgeCase(
      'src/routes/routes.ts',
      '../modules/user/features/auth/components/login-form',
      'src/modules/user/features/auth/components/login-form.ts'
    ),
    variants: {
      'protected-route-guard': edgeCase(
        'src/routes/protected-layout.ts',
        '../modules/user/features/auth/components/protected-route/index',
        'src/modules/user/features/auth/components/protected-route/index.tsx'
      ),
    },
  },
  'no-routes-import-module-internals': {
    files: edgeCase(
      'src/routes/routes.ts',
      '../modules/user/store/user-slice',
      'src/modules/user/store/user-slice.ts'
    ),
  },
  'no-cross-feature-imports': {
    files: edgeCase(
      'src/modules/user/features/auth/components/login-form.ts',
      '../../billing',
      'src/modules/user/features/billing/index.ts'
    ),
  },
  'no-feature-internal-imports': {
    alsoFires: ['injectable-classes-no-value-imports'],
    files: edgeCase(
      'src/modules/user/store/user-slice.ts',
      '../features/auth/auth-internals',
      'src/modules/user/features/auth/auth-internals.ts'
    ),
    variants: {
      'module-components': edgeCase(
        'src/modules/user/components/x.tsx',
        '../features/f/components/y',
        'src/modules/user/features/f/components/y.tsx'
      ),
      'module-transformers': edgeCase(
        'src/modules/user/transformers/x.ts',
        '../features/f/transformers/y',
        'src/modules/user/features/f/transformers/y.ts',
        typeReexport
      ),
    },
  },
  'no-components-to-repositories': {
    files: edgeCase(
      'src/modules/user/features/auth/components/login-form.ts',
      '../repositories',
      'src/modules/user/features/auth/repositories/index.ts'
    ),
  },
  'no-components-to-store': {
    files: edgeCase(
      'src/modules/user/features/auth/components/login-form.ts',
      '../../../store/user-slice',
      'src/modules/user/store/user-slice.ts'
    ),
  },
  'no-store-to-feature-ui': {
    alsoFires: ['injectable-classes-no-value-imports', 'no-feature-internal-imports'],
    files: edgeCase(
      'src/modules/user/store/user-slice.ts',
      '../features/auth/components/login-form',
      'src/modules/user/features/auth/components/login-form.ts'
    ),
  },
  'no-lib-to-features': {
    files: edgeCase(
      'src/modules/user/lib/format.ts',
      '../features/auth',
      'src/modules/user/features/auth/index.ts'
    ),
  },
  'platform-shared-layers-no-feature-import': {
    alsoFires: ['no-feature-internal-imports', 'no-lib-to-features'],
    files: edgeCase(
      'src/platform/lib/routing/route-reader.ts',
      '../../features/session/utils/token',
      'src/platform/features/session/utils/token.ts'
    ),
    silent: {
      'feature-to-shared-layer': edgeCase(
        'src/platform/features/session/hooks/use-token.ts',
        '../../../lib/routing/paths',
        'src/platform/lib/routing/paths.ts'
      ),
    },
  },
  'module-allowed-folders': {
    files: edgeCase(
      'src/modules/user/bogus/thing.ts',
      './helper',
      'src/modules/user/bogus/helper.ts'
    ),
    variants: {
      widgets: edgeCase(
        'src/modules/user/widgets/x.ts',
        './helper',
        'src/modules/user/widgets/helper.ts'
      ),
    },
    silent: {
      components: edgeCase(
        'src/modules/user/components/x.tsx',
        './helper',
        'src/modules/user/components/helper.ts'
      ),
    },
  },
  'feature-allowed-folders': {
    files: edgeCase(
      'src/modules/user/features/auth/services/thing.ts',
      './helper',
      'src/modules/user/features/auth/services/helper.ts'
    ),
  },
  'tests-top-level-allowed-folders': {
    files: edgeCase('tests/bogus/thing.ts', './helper', 'tests/bogus/helper.ts'),
  },
  'no-uppercase-paths': {
    files: edgeCase('src/utils/Thing/index.ts', './helper', 'src/utils/Thing/helper.ts'),
  },
  'tests-module-name-lowercase': {
    files: edgeCase(
      'tests/unit/modules/user_profile/store/thing.ts',
      './helper',
      'tests/unit/modules/user_profile/store/helper.ts'
    ),
  },
  'tests-module-allowed-folders': {
    files: edgeCase(
      'tests/unit/modules/user/bogus/thing.ts',
      './helper',
      'tests/unit/modules/user/bogus/helper.ts'
    ),
  },
  'tests-feature-name-lowercase': {
    files: edgeCase(
      'tests/unit/modules/user/features/auth_form/components/thing.ts',
      './helper',
      'tests/unit/modules/user/features/auth_form/components/helper.ts'
    ),
  },
  'tests-feature-allowed-folders': {
    files: edgeCase(
      'tests/unit/modules/user/features/auth/services/thing.ts',
      './helper',
      'tests/unit/modules/user/features/auth/services/helper.ts'
    ),
  },
  'src-module-name-kebab-case': {
    alsoFires: ['injectable-classes-no-value-imports'],
    files: edgeCase(
      'src/modules/user_profile/store/thing.ts',
      './helper',
      'src/modules/user_profile/store/helper.ts'
    ),
  },
  'src-feature-name-kebab-case': {
    files: edgeCase(
      'src/modules/user/features/auth_form/components/thing.ts',
      './helper',
      'src/modules/user/features/auth_form/components/helper.ts'
    ),
  },
  'type-files-imported-as-type-only': {
    files: edgeCase(
      'src/services/thing/index.ts',
      './types/config',
      'src/services/thing/types/config.ts'
    ),
  },
  'type-files-no-runtime-imports': {
    files: edgeCase(
      'src/services/thing/types/config.ts',
      '../helper',
      'src/services/thing/helper.ts'
    ),
  },
  'platform-is-leaf': {
    files: edgeCase('src/platform/lib/thing/index.ts', '../../../routes/x', 'src/routes/x.ts'),
    variants: {
      'apollo-type-import': {
        'package.json': manifest({ dependencies: { '@apollo/client': '1.0.0' } }),
        'node_modules/@apollo/client/package.json': npmPackage('@apollo/client'),
        'node_modules/@apollo/client/index.js': npmBody,
        'src/platform/lib/thing/index.ts':
          "import type { ApolloError } from '@apollo/client';\n\nexport type Failure = ApolloError;\n",
      },
      'nested-apollo-copy': {
        'package.json': manifest({ dependencies: { 'fx-wrapper': '1.0.0' } }),
        'node_modules/fx-wrapper/package.json': npmPackage('fx-wrapper'),
        'node_modules/fx-wrapper/index.js': npmBody,
        'node_modules/fx-wrapper/node_modules/@apollo/client/package.json':
          npmPackage('@apollo/client'),
        'node_modules/fx-wrapper/node_modules/@apollo/client/index.js': npmBody,
        'src/platform/lib/thing/index.ts': useNpm('fx-wrapper/node_modules/@apollo/client'),
      },
    },
    silent: {
      'nested-third-party': {
        'package.json': manifest({ dependencies: { 'fx-wrapper': '1.0.0' } }),
        'node_modules/fx-wrapper/package.json': npmPackage('fx-wrapper'),
        'node_modules/fx-wrapper/index.js': npmBody,
        'node_modules/fx-wrapper/node_modules/fx-inner/package.json': npmPackage('fx-inner'),
        'node_modules/fx-wrapper/node_modules/fx-inner/index.js': npmBody,
        'src/platform/lib/thing/index.ts': useNpm('fx-wrapper/node_modules/fx-inner'),
      },
      'inside-the-platform': edgeCase(
        'src/platform/lib/thing/index.ts',
        '../other/index',
        'src/platform/lib/other/index.ts'
      ),
    },
  },
  'user-module-platform-toolkit-only': {
    files: edgeCase('src/modules/user/x.ts', '../../components/x', 'src/components/x.ts'),
    variants: {
      'repository-config': edgeCase(
        'src/modules/user/x.ts',
        '../../../config/policy',
        'config/policy.ts'
      ),
    },
    silent: {
      'storybook-decorators': edgeCase(
        'src/modules/user/x.stories.tsx',
        '../../../.storybook/decorators',
        '.storybook/decorators.ts'
      ),
      'toolkit-and-third-party': {
        'package.json': manifest({
          dependencies: { '@vilnacrm/ui-toolkit': '1.0.0', 'react-hook-form': '1.0.0' },
        }),
        'node_modules/@vilnacrm/ui-toolkit/package.json': npmPackage('@vilnacrm/ui-toolkit'),
        'node_modules/@vilnacrm/ui-toolkit/ui-button.js': npmBody,
        'node_modules/react-hook-form/package.json': npmPackage('react-hook-form'),
        'node_modules/react-hook-form/index.js': npmBody,
        'src/modules/user/x.ts':
          "import button from '@vilnacrm/ui-toolkit/ui-button';\n" +
          "import form from 'react-hook-form';\n\nexport default [button, form];\n",
      },
      'generated-contract': {
        'src/modules/user/x.ts':
          "import type { Graph } from '../../api/generated/graphql';\n" +
          "import local from './y';\n\nexport type Node = Graph;\nexport default local;\n",
        'src/modules/user/y.ts': leaf('local'),
        'src/api/generated/graphql.ts': 'export interface Graph {\n  readonly id: string;\n}\n',
      },
    },
  },
  'user-module-storybook-from-stories-only': {
    files: edgeCase(
      'src/modules/user/x.ts',
      '../../../.storybook/decorators',
      '.storybook/decorators.ts'
    ),
  },
  'platform-declared-entries-only': {
    files: {
      'src/modules/user/x.ts':
        "import type { Source } from '../../platform/types/di/registrar-source';\n\n" +
        'export type Alias = Source;\n',
      'src/platform/types/di/registrar-source.ts':
        'export interface Source {\n  readonly id: string;\n}\n',
    },
    silent: {
      'di-entry-files': {
        'src/modules/user/x.ts':
          "import service from '../../platform/hooks/use-service';\n" +
          "import holder from '../../platform/lib/di/container-provider';\n\n" +
          'export default [service, holder];\n',
        'src/platform/hooks/use-service.ts': leaf('use-service'),
        'src/platform/lib/di/container-provider.ts': leaf('container-provider'),
      },
      'di-types-barrel': {
        'src/config/dependency-injection-config.ts':
          "import type { Registrar } from '../platform/types/di/index';\n\n" +
          'export type Aggregated = Registrar;\n',
        'src/modules/user/config/di.ts':
          "import type { Registrar } from '../../../platform/types/di/index';\n\n" +
          'export type ModuleRoot = Registrar;\n',
        'src/platform/types/di/index.ts':
          'export interface Registrar {\n  readonly id: string;\n}\n',
      },
    },
  },
};

export const moduleRootCases = ({ src, tests }) => ({
  'module-allowed-folders': {
    mustFail: edgeCase(`${src}widgets/x.ts`, './helper', `${src}widgets/helper.ts`),
    corrected: edgeCase(`${src}utils/x.ts`, './helper', `${src}utils/helper.ts`),
  },
  'feature-allowed-folders': {
    mustFail: edgeCase(
      `${src}features/f/services/x.ts`,
      './helper',
      `${src}features/f/services/helper.ts`
    ),
    corrected: edgeCase(
      `${src}features/f/hooks/use-x.ts`,
      './use-y',
      `${src}features/f/hooks/use-y.ts`
    ),
  },
  'no-lib-to-features': {
    mustFail: edgeCase(`${src}lib/format.ts`, '../features/f', `${src}features/f/index.ts`),
    corrected: edgeCase(
      `${src}features/f/hooks/use-x.ts`,
      '../../../lib/format',
      `${src}lib/format.ts`
    ),
  },
  'no-cross-feature-imports': {
    mustFail: edgeCase(
      `${src}features/a/hooks/use-x.ts`,
      '../../b/hooks/use-y',
      `${src}features/b/hooks/use-y.ts`
    ),
    corrected: edgeCase(
      `${src}features/a/hooks/use-x.ts`,
      './use-y',
      `${src}features/a/hooks/use-y.ts`
    ),
  },
  'no-feature-internal-imports': {
    mustFail: edgeCase(
      `${src}hooks/use-x.ts`,
      '../features/f/hooks/use-y',
      `${src}features/f/hooks/use-y.ts`
    ),
    corrected: edgeCase(`${src}hooks/use-x.ts`, '../utils/y', `${src}utils/y.ts`),
  },
  'feature-hooks-file-convention': {
    mustFail: edgeCase(
      `${src}features/f/hooks/helper.ts`,
      './use-thing',
      `${src}features/f/hooks/use-thing.ts`
    ),
    corrected: edgeCase(
      `${src}features/f/hooks/use-helper.ts`,
      './use-thing',
      `${src}features/f/hooks/use-thing.ts`
    ),
  },
  'no-components-to-repositories': {
    mustFail: edgeCase(
      `${src}features/f/components/form.ts`,
      '../repositories',
      `${src}features/f/repositories/index.ts`
    ),
    corrected: edgeCase(
      `${src}features/f/components/form.ts`,
      '../hooks/use-repo',
      `${src}features/f/hooks/use-repo.ts`
    ),
  },
  'no-components-to-store': {
    mustFail: edgeCase(
      `${src}features/f/components/form.ts`,
      '../../../store/slice',
      `${src}store/slice.ts`
    ),
    corrected: edgeCase(
      `${src}features/f/components/form.ts`,
      '../hooks/use-slice',
      `${src}features/f/hooks/use-slice.ts`
    ),
  },
  'no-store-to-feature-ui': {
    mustFail: edgeCase(
      `${src}store/slice.ts`,
      '../features/f/components/form',
      `${src}features/f/components/form.ts`
    ),
    corrected: edgeCase(
      `${src}store/slice.ts`,
      '../types/slice-state',
      `${src}types/slice-state.ts`,
      typeReexport
    ),
  },
  'tests-module-allowed-folders': {
    mustFail: edgeCase(`${tests}bogus/x.ts`, './helper', `${tests}bogus/helper.ts`),
    corrected: edgeCase(`${tests}helpers/x.ts`, './helper', `${tests}helpers/helper.ts`),
  },
  'tests-feature-allowed-folders': {
    mustFail: edgeCase(
      `${tests}features/f/services/x.ts`,
      './helper',
      `${tests}features/f/services/helper.ts`
    ),
    corrected: edgeCase(
      `${tests}features/f/hooks/x.ts`,
      './helper',
      `${tests}features/f/hooks/helper.ts`
    ),
  },
});
