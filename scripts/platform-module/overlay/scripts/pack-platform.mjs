import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import ts from 'typescript';

import { ImportSpecifierClassifier } from './ci/import-specifier-classifier.mjs';

const SOURCE_EXPORTS = 'config/source-exports.json';
const CODE_TARGET = /^\.\/src\/(.+)\.tsx?$/;
const DATA_TARGET = /^\.\/src\/(.+\.json)$/;
const CODE_EXTENSIONS = new Set(['', '.js']);
const MANIFEST_FIELDS = ['name', 'version', 'description', 'license', 'repository'];

export class PlatformPackager {
  constructor(root, tarball) {
    this.root = root;
    this.tarball = resolve(root, tarball);
    this.classifier = new ImportSpecifierClassifier();
    this.sourceExports = JSON.parse(readFileSync(join(root, SOURCE_EXPORTS), 'utf8'));
  }

  pack() {
    const escaping = this.escapingTargets();
    if (escaping.length > 0) {
      return escaping;
    }
    const missing = this.emitted().flatMap((file) => this.copyAssetsOf(file));
    if (missing.length > 0) {
      return missing;
    }
    const unmatched = Object.values(this.sourceExports).flatMap((target) => this.copyData(target));
    return unmatched.length > 0 ? unmatched : this.writeTarball();
  }

  escapingTargets() {
    return Object.values(this.sourceExports)
      .filter((target) => CODE_TARGET.test(target) || DATA_TARGET.test(target))
      .filter((target) => {
        const normalized = posix.normalize(target);
        return !normalized.startsWith('src/') || `./${normalized}` !== target;
      })
      .map(
        (target) =>
          `${target} escapes ./src/ or is not normalized: it normalizes to ` +
          `./${posix.normalize(target)}`
      );
  }

  emitted() {
    return readdirSync(join(this.root, 'dist'), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
      .map((entry) => relative(this.root, join(entry.parentPath, entry.name)))
      .sort();
  }

  copyAssetsOf(file) {
    const text = readFileSync(join(this.root, file), 'utf8');
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const assets = [];
    const visit = (node) => {
      const specifier = this.classifier.classify(node)?.specifier ?? '';
      if (specifier.startsWith('.') && !CODE_EXTENSIONS.has(posix.extname(specifier))) {
        assets.push(specifier);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return assets.flatMap((specifier) => this.copyAsset(file, specifier));
  }

  copyAsset(file, specifier) {
    const packed = posix.normalize(posix.join(posix.dirname(file), specifier));
    if (!packed.startsWith('dist/')) {
      return [`${file} imports ${specifier}, which resolves outside dist/`];
    }
    const origin = `src/${packed.slice('dist/'.length)}`;
    if (!existsSync(join(this.root, origin))) {
      return [`${file} imports ${specifier}, but ${origin} does not exist`];
    }
    cpSync(join(this.root, origin), join(this.root, packed));
    return [];
  }

  copyData(target) {
    const match = DATA_TARGET.exec(target);
    if (match === null) {
      return [];
    }
    const [head, tail = ''] = match[1].split('*');
    const folder = head.slice(0, Math.max(head.lastIndexOf('/'), 0));
    if (!existsSync(join(this.root, 'src', folder))) {
      return [`${target} names the folder src/${folder}, which does not exist`];
    }
    const files = readdirSync(join(this.root, 'src', folder))
      .map((name) => posix.join(folder, name))
      .filter((file) => file.startsWith(head) && file.endsWith(tail));
    files.forEach((file) => cpSync(join(this.root, 'src', file), join(this.root, 'dist', file)));
    return files.length > 0 ? [] : [`${target} matches no file under src/${folder}`];
  }

  exportsMap() {
    return Object.fromEntries(
      Object.entries(this.sourceExports).map(([key, target]) => {
        const code = CODE_TARGET.exec(target);
        return code === null
          ? [key, target.replace('./src/', './dist/')]
          : [key, { types: `./dist/${code[1]}.d.ts`, default: `./dist/${code[1]}.js` }];
      })
    );
  }

  manifest() {
    const own = JSON.parse(readFileSync(join(this.root, 'package.json'), 'utf8'));
    const fields = MANIFEST_FIELDS.filter((field) => field in own).map((field) => [
      field,
      own[field],
    ]);
    return {
      ...Object.fromEntries(fields),
      exports: this.exportsMap(),
      peerDependencies: own.peerDependencies ?? {},
    };
  }

  writeTarball() {
    const stage = mkdtempSync(join(tmpdir(), 'platform-module-pack-'));
    try {
      const packageDir = join(stage, 'package');
      mkdirSync(packageDir);
      writeFileSync(
        join(packageDir, 'package.json'),
        `${JSON.stringify(this.manifest(), null, 2)}\n`
      );
      cpSync(join(this.root, 'README.md'), join(packageDir, 'README.md'));
      cpSync(join(this.root, 'dist'), join(packageDir, 'dist'), { recursive: true });
      const run = spawnSync('tar', ['-czf', this.tarball, '-C', stage, 'package'], {
        encoding: 'utf8',
      });
      if (run.error !== undefined) {
        return [`tar failed: ${run.error.message}`];
      }
      return run.status === 0 ? [] : [`tar failed: ${run.stderr.trim()}`];
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const tarball = process.argv[2];
  const findings = tarball
    ? new PlatformPackager(process.cwd(), tarball).pack()
    : ['usage: pack-platform.mjs <tarball>'];
  findings.forEach((finding) => process.stderr.write(`pack-platform: ${finding}\n`));
  if (findings.length === 0) {
    process.stdout.write(`pack-platform: wrote ${tarball}\n`);
  }
  process.exitCode = findings.length === 0 ? 0 : 1;
}
