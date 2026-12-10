import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  CanonicalDigest,
  EslintSeverityReader,
  GateSnapshotReader,
  MODULE_SHAPE_FORM,
  PACK_MANIFEST,
} from './check-gate-copies.mjs';

const GATE_MANIFEST = 'config/gate-thresholds.manifest.json';
const ESLINT_PRINTER = 'scripts/ci/print-eslint-policy-config.mjs';

export const CRM_PACK_DEFINITION = {
  name: 'crm-gate-policies',
  copies: [
    { path: 'config/module-shape.json', form: MODULE_SHAPE_FORM },
    { path: 'config/class-naming-policy.js' },
    { path: 'config/metrics-policy.json' },
    { path: 'config/performance-budget.json' },
    { path: 'config/browser-support.json' },
    { path: '.markdownlint.yaml' },
    { path: 'config/gate-thresholds.manifest.json' },
    { path: 'config/di-collaborator-policy.js' },
    { path: 'config/paint-path-bridge-rule.js' },
    { path: 'scripts/ci/gate-ratchet/extractors.mjs' },
    { path: 'scripts/ci/gate-ratchet/load-extractors.mjs' },
    { path: 'scripts/ci/gate-ratchet/snapshot.mjs' },
    { path: 'scripts/ci/gate-ratchet/compare.mjs' },
    { path: 'scripts/ci/gate-ratchet/extract-cli.mjs' },
    { path: 'scripts/ci/check-gate-copies.mjs' },
  ],
  entryScopes: {
    'lighthouse/lighthouserc.mobile.js': 'app',
    'lighthouse/lighthouserc.desktop.js': 'app',
    'tests/load/config.json.dist': 'app',
    'tests/load/utils/thresholds-builder.js': 'app',
  },
  itemScopes: [
    {
      path: 'tests/load/config.json.dist',
      scope: 'crm',
      prefixes: ['endpoints.homepage.', 'endpoints.errorPages.'],
    },
    {
      path: 'jest.config.ts',
      scope: 'crm',
      prefixes: ['<rootDir>/scripts/localization-generator.js', '<rootDir>/scripts/ci/ui-toolkit/'],
    },
  ],
  platformBound: {
    list: 'tests/unit/tooling/platform-bound-paths.json',
    testFolder: 'tests/unit/tooling',
    root: 'src/platform/',
    counterpartRoot: 'src/',
    counterpartFiles: { 'src/platform/package.json': 'package.json' },
  },
  eslintSampleScopes: [
    { prefix: 'src/routes/', scope: 'crm' },
    { prefix: 'src/modules/', scope: 'app' },
    { prefix: 'tests/e2e/', scope: 'app' },
  ],
  consumers: {
    'platform-module': {
      skipScopes: ['crm', 'app'],
      platformBlock: 'required',
      sampleRoots: { 'src/platform/': 'src/' },
    },
    'user-module': { skipScopes: ['crm'], platformBlock: 'forbidden' },
  },
};

export class PackedShapeGuard {
  verify(outDir) {
    const { copies } = JSON.parse(readFileSync(path.join(outDir, PACK_MANIFEST), 'utf8'));
    copies
      .filter(({ form }) => form === MODULE_SHAPE_FORM)
      .forEach(({ path: file }) => {
        const packed = JSON.parse(readFileSync(path.join(outDir, file), 'utf8'));
        if (Object.hasOwn(packed, 'platform')) {
          throw new Error(`the packed ${file} still holds a platform block`);
        }
      });
  }
}

export class GatePolicyPacker {
  constructor({ root, definition = CRM_PACK_DEFINITION, eslintConfigs = null }) {
    this.root = root;
    this.definition = definition;
    this.eslintConfigs = eslintConfigs ?? this.printedEslintConfigs();
    this.digest = new CanonicalDigest();
  }

  printedEslintConfigs() {
    const printed = execFileSync(process.execPath, [path.join(this.root, ESLINT_PRINTER)], {
      cwd: this.root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    return JSON.parse(printed);
  }

  manifest() {
    const { name, consumers } = this.definition;
    return {
      name,
      version: this.version(),
      consumers,
      copies: this.definition.copies.map((copy) => ({
        ...copy,
        sha256: this.digest.of(path.join(this.root, copy.path), copy.form),
      })),
      snapshots: this.snapshots(),
      eslint: this.eslintSection(),
      platformBoundTests: this.platformBoundTests(),
    };
  }

  eslintSection() {
    const snapshot = new EslintSeverityReader().snapshotOf(this.eslintConfigs);
    const samples = Object.keys(this.eslintConfigs).map((id) => this.eslintSample(id));
    const scopeOf = Object.fromEntries(samples.map(({ id, scope }) => [id, scope]));
    const numeric = Object.keys(snapshot.numeric).map((key) => [
      key,
      scopeOf[key.slice(0, key.indexOf('::'))],
    ]);
    return { samples, snapshot, scopes: { numeric: Object.fromEntries(numeric), items: {} } };
  }

  eslintSample(id) {
    const rule = (this.definition.eslintSampleScopes ?? []).find(({ prefix }) =>
      id.startsWith(prefix)
    );
    const paths = Object.entries(this.definition.consumers).map(([name, consumer]) => {
      const root = Object.keys(consumer.sampleRoots ?? {}).find((prefix) => id.startsWith(prefix));
      return [name, root ? `${consumer.sampleRoots[root]}${id.slice(root.length)}` : id];
    });
    return { id, scope: rule?.scope ?? 'shared', paths: Object.fromEntries(paths) };
  }

  platformBoundTests() {
    const bound = this.definition.platformBound;
    if (!bound) return [];
    const lists = JSON.parse(readFileSync(path.join(this.root, bound.list), 'utf8'));
    const counterpart = (file) => {
      if (bound.counterpartFiles?.[file]) return bound.counterpartFiles[file];
      return file.startsWith(bound.root)
        ? `${bound.counterpartRoot}${file.slice(bound.root.length)}`
        : file;
    };
    return Object.entries(lists).map(([name, paths]) => {
      const test = `${bound.testFolder}/${name}.test.ts`;
      return { test, paths, platformModule: { test, paths: paths.map(counterpart) } };
    });
  }

  version() {
    const file = path.join(this.root, 'package.json');
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).version : '0.0.0';
  }

  snapshots() {
    const guarded = JSON.parse(readFileSync(path.join(this.root, GATE_MANIFEST), 'utf8')).files;
    const reader = new GateSnapshotReader(this.root);
    return guarded.flatMap((entry) =>
      (entry.envs ?? [{}]).map((env) => {
        const snapshot = reader.extract({ ...entry, env });
        return {
          path: entry.path,
          extract: entry.extract,
          env,
          scope: this.definition.entryScopes[entry.path] ?? 'shared',
          scopes: this.itemScopes(entry.path, snapshot),
          snapshot,
        };
      })
    );
  }

  itemScopes(file, snapshot) {
    const rules = this.definition.itemScopes.filter((rule) => rule.path === file);
    const scopeOf = (value) =>
      rules.find((rule) => rule.prefixes.some((prefix) => value.startsWith(prefix)))?.scope;
    const numeric = Object.keys(snapshot.numeric).filter(scopeOf);
    const items = Object.entries(snapshot.sets).map(([key, guard]) => [
      key,
      Object.fromEntries(guard.items.filter(scopeOf).map((item) => [item, scopeOf(item)])),
    ]);
    return {
      numeric: Object.fromEntries(numeric.map((key) => [key, scopeOf(key)])),
      items: Object.fromEntries(items),
    };
  }

  write(outDir) {
    const manifest = this.manifest();
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, PACK_MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
    manifest.copies.forEach(({ path: file, form }) => this.copy(file, form, outDir));
    new PackedShapeGuard().verify(outDir);
    return manifest;
  }

  copy(file, form, outDir) {
    const target = path.join(outDir, file);
    mkdirSync(path.dirname(target), { recursive: true });
    if (form !== MODULE_SHAPE_FORM) {
      copyFileSync(path.join(this.root, file), target);
      return;
    }
    const shape = JSON.parse(readFileSync(path.join(this.root, file), 'utf8'));
    writeFileSync(target, `${JSON.stringify(this.digest.withoutPlatform(shape), null, 2)}\n`);
  }
}

export class GatePolicyPackCli {
  options(argv) {
    const options = {};
    for (let index = 0; index < argv.length; index += 2) {
      options[argv[index].replace(/^--/, '')] = argv[index + 1];
    }
    return options;
  }

  json(file) {
    return file ? JSON.parse(readFileSync(file, 'utf8')) : null;
  }

  run(argv) {
    const options = this.options(argv);
    if (options.verify) {
      new PackedShapeGuard().verify(options.verify);
      return `pack-gate-policies: ${options.verify} holds no platform block`;
    }
    const packer = new GatePolicyPacker({
      root: path.resolve(options.root ?? process.cwd()),
      definition: this.json(options.definition) ?? CRM_PACK_DEFINITION,
      eslintConfigs: this.json(options['eslint-snapshot']),
    });
    const outDir = options.out ?? 'dist/gate-policies';
    const manifest = packer.write(outDir);
    return `pack-gate-policies: ${manifest.name} ${manifest.version} -> ${outDir}`;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    process.stdout.write(`${new GatePolicyPackCli().run(process.argv.slice(2))}\n`);
  } catch (error) {
    process.stderr.write(`pack-gate-policies: ${error.message}\n`);
    process.exitCode = 1;
  }
}
