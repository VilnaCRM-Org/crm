import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { compareSnapshots } from './gate-ratchet/compare.mjs';
import { addNumeric, emptySnapshot } from './gate-ratchet/snapshot.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXTRACT_CLI = path.join(HERE, 'gate-ratchet', 'extract-cli.mjs');
const SEVERITY_RANK = { off: 0, warn: 1, error: 2 };
export const PACK_MANIFEST = 'pack-manifest.json';
export const ESLINT_ENTRY = 'eslint.config.mjs';
export const MODULE_SHAPE_FORM = 'module-shape';

export class CanonicalDigest {
  sorted(value) {
    if (Array.isArray(value)) return value.map((item) => this.sorted(item));
    if (value === null || typeof value !== 'object') return value;
    const keys = Object.keys(value).sort((left, right) =>
      left < right ? -1 : left > right ? 1 : 0
    );
    return Object.fromEntries(keys.map((key) => [key, this.sorted(value[key])]));
  }

  withoutPlatform(shape) {
    const { platform: _platform, ...rest } = shape;
    return rest;
  }

  bytes(absolutePath, form) {
    const raw = readFileSync(absolutePath);
    if (form !== MODULE_SHAPE_FORM) return raw;
    return Buffer.from(JSON.stringify(this.sorted(this.withoutPlatform(JSON.parse(raw)))));
  }

  of(absolutePath, form) {
    return createHash('sha256').update(this.bytes(absolutePath, form)).digest('hex');
  }
}

export class GateSnapshotReader {
  constructor(root) {
    this.root = root;
  }

  extract({ path: relativePath, extract, env }) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'gate-copies-'));
    const outFile = path.join(dir, 'snapshot.json');
    try {
      execFileSync(
        process.execPath,
        [
          '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
          EXTRACT_CLI,
          this.root,
          relativePath,
          extract,
          outFile,
        ],
        { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] }
      );
      return JSON.parse(readFileSync(outFile, 'utf8'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

export class EslintSeverityReader {
  rank(setting) {
    const level = Array.isArray(setting) ? setting[0] : setting;
    if (typeof level === 'number') return level;
    return SEVERITY_RANK[level] ?? 0;
  }

  snapshotOf(configs) {
    const snapshot = emptySnapshot();
    for (const [sample, config] of Object.entries(configs)) {
      for (const [rule, setting] of Object.entries(config?.rules ?? {})) {
        addNumeric(snapshot, `${sample}::${rule}`, this.rank(setting), 'min');
      }
    }
    return snapshot;
  }

  async configsIn(root, samples) {
    const require = createRequire(path.join(root, 'package.json'));
    const { ESLint } = await import(pathToFileURL(require.resolve('eslint')).href);
    const eslint = new ESLint({ cwd: root });
    const entries = await Promise.all(
      samples.map(async ({ id, file }) => [id, await eslint.calculateConfigForFile(file)])
    );
    return Object.fromEntries(entries);
  }
}

export class ScopeFilter {
  constructor(skippedScopes) {
    this.skipped = new Set(skippedScopes);
  }

  keeps(scope) {
    return !this.skipped.has(scope ?? 'shared');
  }

  apply(snapshot, scopes = {}) {
    const numeric = Object.entries(snapshot.numeric ?? {}).filter(([key]) =>
      this.keeps(scopes.numeric?.[key])
    );
    const sets = Object.entries(snapshot.sets ?? {}).map(([key, guard]) => [
      key,
      { ...guard, items: guard.items.filter((item) => this.keeps(scopes.items?.[key]?.[item])) },
    ]);
    return { numeric: Object.fromEntries(numeric), sets: Object.fromEntries(sets) };
  }
}

export class GateCopyChecker {
  constructor({ packDir, root, consumer, eslintConfigs = null }) {
    this.pack = JSON.parse(readFileSync(path.join(packDir, PACK_MANIFEST), 'utf8'));
    this.root = root;
    this.consumerName = consumer;
    this.consumer = this.pack.consumers?.[consumer];
    if (!this.consumer) {
      const known = Object.keys(this.pack.consumers ?? {}).join(', ');
      throw new Error(`unknown consumer "${consumer}"; the pack names: ${known}`);
    }
    this.filter = new ScopeFilter(this.consumer.skipScopes ?? []);
    this.eslintConfigs = eslintConfigs;
    this.digest = new CanonicalDigest();
  }

  async findings() {
    return [
      ...this.copyFindings(),
      ...this.platformBlockFindings(),
      ...this.snapshotFindings(),
      ...(await this.eslintFindings()),
    ];
  }

  copyFindings() {
    return this.pack.copies.flatMap(({ path: file, sha256, form }) => {
      const absolute = path.join(this.root, file);
      if (!existsSync(absolute)) return [{ file, key: '(whole file)', reason: 'copy missing' }];
      return this.digest.of(absolute, form) === sha256
        ? []
        : [{ file, key: '(whole file)', reason: 'copy drifted from the pack' }];
    });
  }

  platformBlockFindings() {
    const file = this.pack.copies.find(({ form }) => form === MODULE_SHAPE_FORM)?.path;
    const absolute = file ? path.join(this.root, file) : null;
    if (!absolute || !existsSync(absolute)) return [];
    const holds = Object.hasOwn(JSON.parse(readFileSync(absolute, 'utf8')), 'platform');
    const rule = this.consumer.platformBlock;
    if (rule === 'required' && !holds) return [{ file, key: 'platform', reason: 'block missing' }];
    if (rule === 'forbidden' && holds)
      return [{ file, key: 'platform', reason: 'block not allowed' }];
    return [];
  }

  snapshotFindings() {
    const reader = new GateSnapshotReader(this.root);
    return this.pack.snapshots
      .filter((entry) => this.filter.keeps(entry.scope))
      .flatMap((entry) => {
        if (!existsSync(path.join(this.root, entry.path))) {
          return [{ file: entry.path, key: '(whole file)', reason: 'guarded file missing' }];
        }
        return this.compare(entry.path, entry, reader.extract(entry));
      });
  }

  async eslintFindings() {
    const { eslint } = this.pack;
    const reader = new EslintSeverityReader();
    const samples = eslint.samples
      .filter(({ scope }) => this.filter.keeps(scope))
      .map(({ id, paths }) => ({ id, file: paths?.[this.consumerName] ?? id }));
    const configs = this.eslintConfigs ?? (await reader.configsIn(this.root, samples));
    return this.compare(ESLINT_ENTRY, eslint, reader.snapshotOf(configs));
  }

  compare(file, entry, local) {
    const packed = this.filter.apply(entry.snapshot, entry.scopes);
    return compareSnapshots(file, packed, this.filter.apply(local, entry.scopes)).map(
      ({ key, subject, reason }) => ({ file, key: subject ? `${key} ${subject}` : key, reason })
    );
  }
}

export class GateCopyCli {
  options(argv) {
    const options = {};
    for (let index = 0; index < argv.length; index += 2) {
      options[argv[index].replace(/^--/, '')] = argv[index + 1];
    }
    return options;
  }

  async run(argv) {
    const options = this.options(argv);
    const eslintConfigs = options['eslint-snapshot']
      ? JSON.parse(readFileSync(options['eslint-snapshot'], 'utf8'))
      : null;
    const checker = new GateCopyChecker({
      packDir: options.pack ?? '.',
      root: path.resolve(options.root ?? process.cwd()),
      consumer: options.consumer,
      eslintConfigs,
    });
    return checker.findings();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const findings = await new GateCopyCli().run(process.argv.slice(2));
    findings.forEach(({ file, key, reason }) =>
      process.stderr.write(`check-gate-copies: ${file} ${key}: ${reason}\n`)
    );
    process.stdout.write(`${JSON.stringify({ findings })}\n`);
    process.exitCode = findings.length > 0 ? 1 : 0;
  } catch (error) {
    process.stderr.write(`check-gate-copies: ${error.message}\n`);
    process.stdout.write(`${JSON.stringify({ error: error.message })}\n`);
    process.exitCode = 1;
  }
}
