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
    files: {
      'src/utils/thing/index.ts': reexport('../../../tests/utils/helper'),
      'tests/utils/helper.ts': leaf('helper'),
    },
  },
  'not-to-spec': {
    files: {
      'src/utils/thing/index.ts': reexport('./helper.test'),
      'src/utils/thing/helper.test.ts': leaf('helper'),
    },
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
    files: {
      'src/modules/orders/store/user-slice.ts': reexport('../../billing'),
      'src/modules/billing/index.ts': leaf('billing'),
    },
  },
  'no-module-internal-imports': {
    files: {
      'src/utils/thing/index.ts': reexport('../../modules/user/store/user-slice'),
      'src/modules/user/store/user-slice.ts': leaf('user-slice'),
    },
  },
  'no-components-import-modules': {
    files: {
      'src/components/ui-button/index.ts': reexport('../../modules/user'),
      'src/modules/user/index.ts': leaf('user'),
    },
    variants: {
      'platform-ui': {
        'src/platform/components/ui-button/index.ts': reexport('../../../modules/user'),
        'src/modules/user/index.ts': leaf('user'),
      },
    },
    variantAlsoFires: {
      'platform-ui': ['platform-is-leaf'],
    },
  },
  'no-repository-internal-imports': {
    files: {
      'src/modules/user/features/auth/hooks/use-thing.ts': reexport(
        '../repositories/auth-repository'
      ),
      'src/modules/user/features/auth/repositories/auth-repository.ts': leaf('auth-repository'),
    },
  },
  'no-repositories-to-ui-hooks': {
    alsoFires: ['injectable-classes-no-value-imports'],
    files: {
      'src/modules/user/features/auth/repositories/auth-repository.ts': reexport(
        '../components/login-form'
      ),
      'src/modules/user/features/auth/components/login-form.ts': leaf('login-form'),
    },
  },
  'feature-hooks-file-convention': {
    files: {
      'src/modules/user/features/auth/hooks/helper.ts': reexport('./use-thing'),
      'src/modules/user/features/auth/hooks/use-thing.ts': leaf('use-thing'),
    },
  },
  'no-feature-direct-http-client': {
    alsoFires: ['injectable-classes-no-value-imports', 'platform-declared-entries-only'],
    files: {
      'src/modules/user/features/auth/stores/auth-store.ts': reexport(
        '../../../../../platform/lib/https-client'
      ),
      'src/platform/lib/https-client/index.ts': leaf('https-client'),
    },
  },
  'no-store-direct-http-client': {
    alsoFires: ['injectable-classes-no-value-imports', 'platform-declared-entries-only'],
    files: {
      'src/modules/user/store/user-slice.ts': reexport('../../../platform/lib/https-client'),
      'src/platform/lib/https-client/index.ts': leaf('https-client'),
    },
  },
  'no-feature-ui-to-services': {
    files: {
      'src/modules/orders/features/auth/components/login-form.ts': reexport(
        '../../../../../services/error'
      ),
      'src/services/error/index.ts': leaf('error'),
    },
    variants: {
      'platform-services': {
        'src/modules/orders/features/auth/components/login-form.ts': reexport(
          '../../../../../platform/lib/error-handling'
        ),
        'src/platform/lib/error-handling/index.ts': leaf('error'),
      },
      'module-scrubbers': {
        'src/modules/orders/features/auth/hooks/use-login.ts': reexport(
          '../../../lib/scrubbing/two-factor-text-scrubber'
        ),
        'src/modules/orders/lib/scrubbing/two-factor-text-scrubber.ts': leaf(
          'two-factor-text-scrubber'
        ),
      },
      'platform-types': {
        'src/modules/orders/features/auth/hooks/use-login.ts': typeReexport(
          '../../../../../platform/types/https-client'
        ),
        'src/platform/types/https-client/index.ts': typeLeaf,
      },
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
    files: {
      'src/hooks/use-users.ts': reexport('../platform/lib/https-client/fetch-https-client'),
      'src/platform/lib/https-client/fetch-https-client.ts': leaf('fetch-https-client'),
    },
    variants: {
      'platform-ui': {
        'src/platform/components/ui-button/index.ts': reexport(
          '../../lib/https-client/fetch-https-client'
        ),
        'src/platform/lib/https-client/fetch-https-client.ts': leaf('fetch-https-client'),
      },
      'platform-theme': {
        'src/platform/lib/theme/theme.ts': reexport('../https-client/fetch-https-client'),
        'src/platform/lib/https-client/fetch-https-client.ts': leaf('fetch-https-client'),
      },
      'platform-feature': {
        'src/platform/features/session/hooks/use-session-token.ts': reexport(
          '../../../lib/https-client/fetch-https-client'
        ),
        'src/platform/lib/https-client/fetch-https-client.ts': leaf('fetch-https-client'),
      },
      'module-hook': {
        'src/modules/user/hooks/use-abortable-submit.ts': reexport(
          '../../../platform/lib/https-client/http-error-guard'
        ),
        'src/platform/lib/https-client/http-error-guard.ts': leaf('http-error-guard'),
      },
      'module-component': {
        'src/modules/user/components/ui-code-field/code-cells.ts': reexport(
          '../../../../platform/lib/https-client/http-error-guard'
        ),
        'src/platform/lib/https-client/http-error-guard.ts': leaf('http-error-guard'),
      },
    },
  },
  'no-di-config-import-outside-composition-root': {
    files: {
      'src/utils/thing/index.ts': reexport('../../config/dependency-injection-config'),
      'src/config/dependency-injection-config.ts': leaf('container'),
    },
    variants: {
      'platform-registrar': {
        'src/utils/thing/index.ts': reexport('../../platform/utils/error-parsing/di'),
        'src/platform/utils/error-parsing/di.ts': leaf('errors-registrar'),
      },
      'platform-bridge': {
        'src/platform/hooks/use-service.ts': reexport('../../config/dependency-injection-config'),
        'src/config/dependency-injection-config.ts': leaf('registrars'),
      },
      'shared-component': {
        'src/components/x.ts': reexport('../config/dependency-injection-config'),
        'src/config/dependency-injection-config.ts': leaf('registrars'),
      },
    },
    silent: {
      'shell-registrar-source': {
        'src/config/shell-registrar-source.ts': reexport('./dependency-injection-config'),
        'src/config/dependency-injection-config.ts': leaf('registrars'),
      },
    },
    variantAlsoFires: {
      'platform-bridge': ['platform-is-leaf'],
    },
  },
  'components-no-direct-injectable-import': {
    files: {
      'src/components/ui-button/index.tsx': reexport('../../services/error'),
      'src/services/error/index.ts': leaf('error'),
    },
    variants: {
      'platform-services': {
        'src/components/ui-button/index.tsx': reexport('../../platform/lib/error-handling'),
        'src/platform/lib/error-handling/index.ts': leaf('error'),
      },
      'feature-data-providers': {
        'src/modules/user/features/settings/components/profile-form/index.tsx': reexport(
          '../../data-providers/profile-provider'
        ),
        'src/modules/user/features/settings/data-providers/profile-provider.ts':
          leaf('profile-provider'),
      },
      'feature-transformers': {
        'src/modules/user/features/settings/components/profile-form/index.tsx': reexport(
          '../../transformers/graphql-profile-transformer'
        ),
        'src/modules/user/features/settings/transformers/graphql-profile-transformer.ts': leaf(
          'graphql-profile-transformer'
        ),
      },
      'module-transformers': {
        'src/modules/user/features/settings/components/profile-form/index.tsx': reexport(
          '../../../../transformers/user-service-error-transformer'
        ),
        'src/modules/user/transformers/user-service-error-transformer.ts': leaf(
          'user-service-error-transformer'
        ),
      },
      'module-scrubbers': {
        'src/modules/user/components/ui-code-field/index.tsx': reexport(
          '../../lib/scrubbing/two-factor-text-scrubber'
        ),
        'src/modules/user/lib/scrubbing/two-factor-text-scrubber.ts': leaf(
          'two-factor-text-scrubber'
        ),
      },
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
    files: {
      'src/routes/x.ts': reexport('../platform/hooks/use-service'),
      'src/platform/hooks/use-service.ts': leaf('use-service'),
    },
    silent: {
      'container-holder': {
        'src/routes/x.ts': reexport('../platform/lib/di/container-provider'),
        'src/platform/lib/di/container-provider.ts': leaf('container-provider'),
      },
    },
  },
  'injectable-classes-no-value-imports': {
    files: {
      'src/services/error/error-handler.ts': reexport('../https-client/fetch-https-client'),
      'src/services/https-client/fetch-https-client.ts': leaf('fetch-https-client'),
    },
  },
  'no-composition-root-cross-module-imports': {
    alsoFires: ['no-cross-module-imports'],
    files: {
      'src/modules/orders/config/tokens.ts': reexport('../../billing'),
      'src/modules/billing/index.ts': leaf('billing'),
    },
  },
  'no-providers-import-feature-internals': {
    alsoFires: ['no-module-internal-imports'],
    files: {
      'src/providers/app-providers.ts': reexport(
        '../modules/user/features/auth/components/login-form'
      ),
      'src/modules/user/features/auth/components/login-form.ts': leaf('login-form'),
    },
    variants: {
      'platform-ui': {
        'src/platform/lib/theme/mui-theme-shell.ts': reexport(
          '../../../modules/user/features/auth/components/login-form'
        ),
        'src/modules/user/features/auth/components/login-form.ts': leaf('login-form'),
      },
    },
    variantAlsoFires: {
      'platform-ui': ['no-module-internal-imports', 'platform-is-leaf'],
    },
  },
  'no-components-import-feature-internals': {
    alsoFires: ['no-components-import-modules', 'no-module-internal-imports'],
    files: {
      'src/components/ui-button/index.ts': reexport(
        '../../modules/user/features/auth/components/login-form'
      ),
      'src/modules/user/features/auth/components/login-form.ts': leaf('login-form'),
    },
    variants: {
      'platform-ui': {
        'src/platform/components/ui-button/index.ts': reexport(
          '../../../modules/user/features/auth/components/login-form'
        ),
        'src/modules/user/features/auth/components/login-form.ts': leaf('login-form'),
      },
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
    files: {
      'src/routes/routes.ts': reexport('../modules/user/features/auth/components/login-form'),
      'src/modules/user/features/auth/components/login-form.ts': leaf('login-form'),
    },
    variants: {
      'protected-route-guard': {
        'src/routes/protected-layout.ts': reexport(
          '../modules/user/features/auth/components/protected-route/index'
        ),
        'src/modules/user/features/auth/components/protected-route/index.tsx':
          leaf('protected-route'),
      },
    },
  },
  'no-routes-import-module-internals': {
    files: {
      'src/routes/routes.ts': reexport('../modules/user/store/user-slice'),
      'src/modules/user/store/user-slice.ts': leaf('user-slice'),
    },
  },
  'no-cross-feature-imports': {
    files: {
      'src/modules/user/features/auth/components/login-form.ts': reexport('../../billing'),
      'src/modules/user/features/billing/index.ts': leaf('billing-feature'),
    },
  },
  'no-feature-internal-imports': {
    alsoFires: ['injectable-classes-no-value-imports'],
    files: {
      'src/modules/user/store/user-slice.ts': reexport('../features/auth/auth-internals'),
      'src/modules/user/features/auth/auth-internals.ts': leaf('auth-internals'),
    },
    variants: {
      'module-components': {
        'src/modules/user/components/x.tsx': reexport('../features/f/components/y'),
        'src/modules/user/features/f/components/y.tsx': leaf('y'),
      },
    },
  },
  'no-components-to-repositories': {
    files: {
      'src/modules/user/features/auth/components/login-form.ts': reexport('../repositories'),
      'src/modules/user/features/auth/repositories/index.ts': leaf('repositories'),
    },
  },
  'no-components-to-store': {
    files: {
      'src/modules/user/features/auth/components/login-form.ts': reexport(
        '../../../store/user-slice'
      ),
      'src/modules/user/store/user-slice.ts': leaf('user-slice'),
    },
  },
  'no-store-to-feature-ui': {
    alsoFires: ['injectable-classes-no-value-imports', 'no-feature-internal-imports'],
    files: {
      'src/modules/user/store/user-slice.ts': reexport('../features/auth/components/login-form'),
      'src/modules/user/features/auth/components/login-form.ts': leaf('login-form'),
    },
  },
  'no-lib-to-features': {
    files: {
      'src/modules/user/lib/format.ts': reexport('../features/auth'),
      'src/modules/user/features/auth/index.ts': leaf('auth'),
    },
  },
  'platform-shared-layers-no-feature-import': {
    alsoFires: ['no-feature-internal-imports', 'no-lib-to-features'],
    files: {
      'src/platform/lib/routing/route-reader.ts': reexport('../../features/session/utils/token'),
      'src/platform/features/session/utils/token.ts': leaf('token'),
    },
    silent: {
      'feature-to-shared-layer': {
        'src/platform/features/session/hooks/use-token.ts': reexport('../../../lib/routing/paths'),
        'src/platform/lib/routing/paths.ts': leaf('paths'),
      },
    },
  },
  'module-allowed-folders': {
    files: {
      'src/modules/user/bogus/thing.ts': reexport('./helper'),
      'src/modules/user/bogus/helper.ts': leaf('helper'),
    },
    variants: {
      widgets: {
        'src/modules/user/widgets/x.ts': reexport('./helper'),
        'src/modules/user/widgets/helper.ts': leaf('helper'),
      },
    },
    silent: {
      components: {
        'src/modules/user/components/x.tsx': reexport('./helper'),
        'src/modules/user/components/helper.ts': leaf('helper'),
      },
    },
  },
  'feature-allowed-folders': {
    files: {
      'src/modules/user/features/auth/services/thing.ts': reexport('./helper'),
      'src/modules/user/features/auth/services/helper.ts': leaf('helper'),
    },
  },
  'tests-top-level-allowed-folders': {
    files: {
      'tests/bogus/thing.ts': reexport('./helper'),
      'tests/bogus/helper.ts': leaf('helper'),
    },
  },
  'no-uppercase-paths': {
    files: {
      'src/utils/Thing/index.ts': reexport('./helper'),
      'src/utils/Thing/helper.ts': leaf('helper'),
    },
  },
  'tests-module-name-lowercase': {
    files: {
      'tests/unit/modules/user_profile/store/thing.ts': reexport('./helper'),
      'tests/unit/modules/user_profile/store/helper.ts': leaf('helper'),
    },
  },
  'tests-module-allowed-folders': {
    files: {
      'tests/unit/modules/user/bogus/thing.ts': reexport('./helper'),
      'tests/unit/modules/user/bogus/helper.ts': leaf('helper'),
    },
  },
  'tests-feature-name-lowercase': {
    files: {
      'tests/unit/modules/user/features/auth_form/components/thing.ts': reexport('./helper'),
      'tests/unit/modules/user/features/auth_form/components/helper.ts': leaf('helper'),
    },
  },
  'tests-feature-allowed-folders': {
    files: {
      'tests/unit/modules/user/features/auth/services/thing.ts': reexport('./helper'),
      'tests/unit/modules/user/features/auth/services/helper.ts': leaf('helper'),
    },
  },
  'src-module-name-kebab-case': {
    alsoFires: ['injectable-classes-no-value-imports'],
    files: {
      'src/modules/user_profile/store/thing.ts': reexport('./helper'),
      'src/modules/user_profile/store/helper.ts': leaf('helper'),
    },
  },
  'src-feature-name-kebab-case': {
    files: {
      'src/modules/user/features/auth_form/components/thing.ts': reexport('./helper'),
      'src/modules/user/features/auth_form/components/helper.ts': leaf('helper'),
    },
  },
  'type-files-imported-as-type-only': {
    files: {
      'src/services/thing/index.ts': reexport('./types/config'),
      'src/services/thing/types/config.ts': leaf('config'),
    },
  },
  'type-files-no-runtime-imports': {
    files: {
      'src/services/thing/types/config.ts': reexport('../helper'),
      'src/services/thing/helper.ts': leaf('helper'),
    },
  },
  'platform-is-leaf': {
    files: {
      'src/platform/lib/thing/index.ts': reexport('../../../routes/x'),
      'src/routes/x.ts': leaf('route'),
    },
    variants: {
      'apollo-type-import': {
        'package.json': manifest({ dependencies: { '@apollo/client': '1.0.0' } }),
        'node_modules/@apollo/client/package.json': npmPackage('@apollo/client'),
        'node_modules/@apollo/client/index.js': npmBody,
        'src/platform/lib/thing/index.ts':
          "import type { ApolloError } from '@apollo/client';\n\nexport type Failure = ApolloError;\n",
      },
    },
    silent: {
      'inside-the-platform': {
        'src/platform/lib/thing/index.ts': reexport('../other/index'),
        'src/platform/lib/other/index.ts': leaf('other'),
      },
    },
  },
  'user-module-platform-toolkit-only': {
    files: {
      'src/modules/user/x.ts': reexport('../../components/x'),
      'src/components/x.ts': leaf('shell-component'),
    },
    silent: {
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
