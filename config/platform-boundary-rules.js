const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

class PlatformBoundaryRuleBuilder {
  constructor(root, exportsMap, consumerPattern) {
    this.root = root;
    this.exportsMap = exportsMap;
    this.consumerPattern = consumerPattern;
  }

  rules() {
    return [
      this.platformIsLeaf(),
      this.userModuleOnly(),
      this.storybookFromStoriesOnly(),
      this.declaredEntriesOnly(),
    ];
  }

  rootPattern() {
    return `^${escapeRegExp(this.root)}`;
  }

  entryPatterns() {
    return Object.values(this.exportsMap).map(
      (target) =>
        `^${escapeRegExp(`${this.root}${target.replace(/^\.\//, '')}`).replace(/\\\*/g, '[^/]+')}$`
    );
  }

  platformIsLeaf() {
    return {
      name: 'platform-is-leaf',
      comment:
        'The platform package imports nothing else from the repository and no Apollo Client, ' +
        'type-only imports included (#419 Story 2.21, G1): it must build and ship on its own.',
      severity: 'error',
      from: { path: this.rootPattern() },
      to: {
        path: '.',
        pathNot: [
          this.rootPattern(),
          '^(?!(?:.*/|)node_modules/@apollo/client/)(?:.*/|)node_modules/',
        ],
        dependencyTypesNot: ['core'],
        couldNotResolve: false,
      },
    };
  }

  userModuleOnly() {
    return {
      name: 'user-module-platform-toolkit-only',
      comment:
        'The user module reaches only itself, the platform and the generated user-service ' +
        'contract in this repository, src/ or not (#419 Story 2.21, FR-6); the toolkit, ' +
        'third-party packages, Node core modules and the Storybook decorators stay allowed, so ' +
        'it can leave the repository as a remote; only its stories may reach those decorators.',
      severity: 'error',
      from: { path: '^src/modules/user/' },
      to: {
        path: '.',
        pathNot: [
          '^src/modules/user/',
          this.rootPattern(),
          '^src/api/generated/',
          '^[.]storybook/',
          '(?:^|/)node_modules/',
        ],
        dependencyTypesNot: ['core'],
        couldNotResolve: false,
      },
    };
  }

  storybookFromStoriesOnly() {
    return {
      name: 'user-module-storybook-from-stories-only',
      comment:
        'Only the stories of the user module may import the .storybook/ decorators (#419 ' +
        'Story 2.21, FR-6); its other source may not, so the module still builds as a remote ' +
        'without the Storybook folder of this repository.',
      severity: 'error',
      from: { path: '^src/modules/user/', pathNot: '[.]stories[.]tsx$' },
      to: { path: '^[.]storybook/' },
    };
  }

  declaredEntriesOnly() {
    return {
      name: 'platform-declared-entries-only',
      comment:
        'Code outside the platform reaches it only through a file its package.json exports ' +
        'names (#419 Story 2.21, NFR-17), so no second copy of an undeclared platform file can ' +
        'be bundled into a remote.',
      severity: 'error',
      from: { path: this.consumerPattern, pathNot: [this.rootPattern()] },
      to: { path: this.rootPattern(), pathNot: this.entryPatterns() },
    };
  }
}

const PLATFORM_ROOT = 'src/platform/';
const PLATFORM_CONSUMERS = '^(?:src|[.]storybook)/';

module.exports = { PlatformBoundaryRuleBuilder, escapeRegExp, PLATFORM_ROOT, PLATFORM_CONSUMERS };
