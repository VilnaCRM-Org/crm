import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

import ts from 'typescript';

import { ImportSpecifierClassifier } from './ci/import-specifier-classifier.mjs';

const PACKAGE = 'package';
const SELF = '@vilnacrm/platform-module';
const CODE_EXTENSIONS = new Set(['', '.js']);
const DIST = /^dist\/.+\.(?:js|d\.ts)$/;

export class PackedExportsValidator {
  constructor(tarball) {
    this.tarball = tarball;
    this.classifier = new ImportSpecifierClassifier();
  }

  validate() {
    const root = mkdtempSync(join(tmpdir(), 'packed-exports-'));
    try {
      const unpacked = spawnSync('tar', ['-xzf', this.tarball, '-C', root], { encoding: 'utf8' });
      if (unpacked.status !== 0) {
        return [`${this.tarball} is not a readable tarball: ${unpacked.stderr.trim()}`];
      }
      const base = join(root, PACKAGE);
      return existsSync(join(base, 'package.json'))
        ? this.findingsIn(base)
        : [`${this.tarball} holds no ${PACKAGE}/package.json`];
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  findingsIn(base) {
    const manifest = JSON.parse(readFileSync(join(base, 'package.json'), 'utf8'));
    const files = new Set(
      readdirSync(base, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(base, join(entry.parentPath, entry.name)))
    );
    const context = { base, files, manifest, keys: Object.keys(manifest.exports ?? {}) };
    const sources = [...files].filter((file) => DIST.test(file)).sort();
    if (context.keys.length === 0 || sources.length === 0) {
      return ['the tarball holds no exports key or no dist file: the check would pass vacuously'];
    }
    return [
      ...('type' in manifest ? ['package.json declares "type"'] : []),
      ...context.keys.flatMap((key) => this.keyFindings(key, manifest.exports[key], files)),
      ...sources.flatMap((file) => this.importFindings(file, context)),
    ];
  }

  keyFindings(key, entry, files) {
    if (key.split('*').length > 2) {
      return [`exports key ${key} has more than one *`];
    }
    const targets = typeof entry === 'string' ? { default: entry } : (entry ?? {});
    return Object.entries(targets)
      .filter(([, target]) => !this.targetResolves(key, target, files))
      .map(
        ([condition, target]) => `exports key ${key} ${condition} ${target} is not in the tarball`
      );
  }

  targetResolves(key, target, files) {
    if (typeof target !== 'string' || !target.startsWith('./dist/')) {
      return false;
    }
    const path = target.slice(2);
    if (!key.includes('*')) {
      return files.has(path);
    }
    const [head = '', tail, ...rest] = path.split('*');
    if (tail === undefined || rest.length > 0) {
      return false;
    }
    return [...files].some(
      (file) =>
        file.length > head.length + tail.length && file.startsWith(head) && file.endsWith(tail)
    );
  }

  importFindings(file, context) {
    const text = readFileSync(join(context.base, file), 'utf8');
    const kind = file.endsWith('.d.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
    const findings = [];
    const visit = (node) => {
      const finding = this.findingAt(node, { ...context, file, source });
      if (finding) {
        findings.push(finding);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return findings;
  }

  findingAt(node, context) {
    const { file, source } = context;
    const hit = this.classifier.classify(node);
    if (hit?.unresolved) {
      return `${file}: '${node.getText(source)}' is computed and cannot be resolved`;
    }
    const reason = hit ? this.reasonFor(file, hit.specifier, context) : null;
    return reason ? `${file}: '${hit.specifier}' ${reason}` : null;
  }

  reasonFor(file, specifier, context) {
    if (specifier.startsWith('.')) {
      return this.candidates(file, specifier).some((path) => context.files.has(path))
        ? null
        : 'reaches no file in the tarball';
    }
    if (specifier === SELF || specifier.startsWith(`${SELF}/`)) {
      const key = `.${specifier.slice(SELF.length)}`;
      return context.keys.some((pattern) => this.keyMatches(pattern, key))
        ? null
        : 'names no exports key of the packed package.json';
    }
    const name = specifier
      .split('/')
      .slice(0, specifier.startsWith('@') ? 2 : 1)
      .join('/');
    return name in (context.manifest.peerDependencies ?? {})
      ? null
      : 'names no peerDependency of the packed package.json';
  }

  candidates(file, specifier) {
    const path = posix.normalize(posix.join(posix.dirname(file), specifier));
    if (!CODE_EXTENSIONS.has(posix.extname(path))) {
      return [path];
    }
    return file.endsWith('.d.ts')
      ? [`${path}.d.ts`, `${path}/index.d.ts`]
      : [path, `${path}.js`, `${path}/index.js`];
  }

  keyMatches(pattern, key) {
    if (!pattern.includes('*')) {
      return pattern === key;
    }
    const [head, tail] = pattern.split('*');
    return key.length > head.length + tail.length && key.startsWith(head) && key.endsWith(tail);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const tarball = process.argv[2];
  const findings = tarball
    ? new PackedExportsValidator(tarball).validate()
    : ['usage: check-packed-exports.mjs <tarball>'];
  findings.forEach((finding) => process.stderr.write(`check-packed-exports: ${finding}\n`));
  if (findings.length === 0) {
    process.stdout.write(`check-packed-exports: every key and import of ${tarball} resolves\n`);
  }
  process.exitCode = findings.length === 0 ? 0 : 1;
}
