import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, posix, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import ts from 'typescript';

import { ImportSpecifierClassifier } from './import-specifier-classifier.mjs';

const SCRIPT_REPOSITORY = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PLATFORM_FOLDER = 'src/platform/';
const SHIPPED_FOLDER = 'src/';
const TREE_ROOTS = ['src/platform', 'tests/unit/platform', 'tests/integration/platform'];
const STAGING_MANIFEST = 'src/platform/package.json';
const OVERLAY = 'scripts/platform-module/overlay';
const BOOTSTRAP = join(SCRIPT_REPOSITORY, 'scripts/platform-module/bootstrap.sh');
const KEEP_LIST = 'scripts/platform-module/keep.list';
const SELF = '@vilnacrm/platform-module';
const SOURCE_FILE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const CRM_ONLY_ALIAS = /^@(?:$|\/|auth(?:\/|$)|stories\/|scripts\/|notifications(?:\/|$))/;
const SUFFIXES = [
  '',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '/index.ts',
  '/index.tsx',
  '/index.js',
];
const REASONS = {
  local: 'resolves to no file in the tree, keep.list or the overlay',
  key: 'names no key of config/source-exports.json',
  alias: 'is a crm-only alias',
  package: 'names no devDependency or peerDependency of the overlay package.json',
  unresolved: 'builds a path from a segment the walk cannot resolve statically',
};
const UNRESOLVED = Symbol('unresolved');

export class PlatformModuleClosureValidator {
  constructor(root) {
    this.root = root;
    this.parser = new ImportSpecifierClassifier();
  }

  validate() {
    const overlay = this.materializedOverlay();
    try {
      const tree = this.virtualTree(overlay);
      const context = { tree, packages: this.packages(), exports: this.sourceExports() };
      const walked = [...tree.keys()].filter((file) => SOURCE_FILE.test(file)).sort();
      const findings = walked.flatMap((file) => this.findingsIn(file, context));
      return { walked: walked.length, vacuous: walked.length === 0, findings };
    } finally {
      rmSync(overlay, { recursive: true, force: true });
    }
  }

  materializedOverlay() {
    const out = mkdtempSync(join(tmpdir(), 'platform-module-overlay-'));
    if (existsSync(join(this.root, OVERLAY))) {
      const run = spawnSync('sh', [BOOTSTRAP, '--materialize-overlay', this.root, out], {
        encoding: 'utf8',
      });
      if (run.status !== 0) {
        rmSync(out, { recursive: true, force: true });
        throw new Error(`The overlay does not materialize: ${run.stderr.trim()}`);
      }
    }
    return out;
  }

  virtualTree(overlay) {
    const tree = new Map();
    const add = (file) => {
      if (file !== STAGING_MANIFEST) {
        tree.set(this.extractedPath(file), join(this.root, file));
      }
    };
    TREE_ROOTS.forEach((folder) => this.filesUnder(folder).forEach(add));
    this.keepList().forEach((entry) => this.entryFiles(entry).forEach(add));
    this.filesIn(overlay).forEach((file) => tree.set(file, join(overlay, file)));
    return tree;
  }

  extractedPath(file) {
    return file.startsWith(PLATFORM_FOLDER) ? `src/${file.slice(PLATFORM_FOLDER.length)}` : file;
  }

  keepList() {
    const file = join(this.root, KEEP_LIST);
    return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : [];
  }

  entryFiles(entry) {
    if (entry.endsWith('/')) {
      return this.filesUnder(entry.slice(0, -1));
    }
    return existsSync(join(this.root, entry)) ? [entry] : [];
  }

  filesUnder(folder) {
    const absolute = join(this.root, folder);
    return existsSync(absolute) ? this.filesIn(absolute).map((file) => join(folder, file)) : [];
  }

  filesIn(base) {
    return readdirSync(base, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(base, join(entry.parentPath, entry.name)))
      .sort();
  }

  packages() {
    const manifest = this.readOverlayJson('package.json');
    return new Set([
      ...Object.keys(manifest.devDependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {}),
    ]);
  }

  sourceExports() {
    return this.readOverlayJson('config/source-exports.json');
  }

  readOverlayJson(file) {
    const absolute = join(this.root, OVERLAY, file);
    return existsSync(absolute) ? JSON.parse(readFileSync(absolute, 'utf8')) : {};
  }

  findingsIn(file, context) {
    const text = readFileSync(context.tree.get(file), 'utf8');
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const findings = [];
    const visit = (node) => {
      const { specifier, resolved, unresolved } = this.specifierAt(node, source);
      const lookup = { ...context, folders: resolved };
      const reason = unresolved
        ? 'unresolved'
        : specifier !== undefined && this.reasonFor(file, specifier, lookup);
      if (reason) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        findings.push({ importer: file, line: line + 1, specifier, reason: REASONS[reason] });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return findings;
  }

  specifierAt(node, source) {
    const imported = this.parser.classify(node);
    if (imported?.unresolved) {
      return this.computedAt(node, source);
    }
    if (imported) {
      return { specifier: imported.specifier, resolved: false, unresolved: false };
    }
    const resolved = this.resolveCall(node);
    return resolved === UNRESOLVED
      ? { specifier: node.getText(source), resolved: true, unresolved: true }
      : { specifier: resolved, resolved: resolved !== undefined, unresolved: false };
  }

  computedAt(node, source) {
    return source.fileName.startsWith(SHIPPED_FOLDER)
      ? { specifier: node.getText(source), resolved: false, unresolved: true }
      : { specifier: undefined, resolved: false, unresolved: false };
  }

  resolveCall(node) {
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) {
      return undefined;
    }
    const { expression: callee, name } = node.expression;
    if (name.text !== 'resolve') {
      return undefined;
    }
    if (ts.isIdentifier(callee) && callee.text === 'path') {
      return this.dirnameTarget(node.arguments);
    }
    return this.isRequire(callee) ? this.requireTarget(node.arguments) : undefined;
  }

  isRequire(callee) {
    if (ts.isCallExpression(callee)) {
      return ts.isIdentifier(callee.expression) && callee.expression.text === 'createRequire';
    }
    return ts.isIdentifier(callee) && /require/i.test(callee.text);
  }

  requireTarget([target, ...options]) {
    if (target === undefined) {
      return undefined;
    }
    if (!ts.isStringLiteralLike(target)) {
      return UNRESOLVED;
    }
    return options.length === 0 ? target.text : undefined;
  }

  dirnameTarget(args) {
    const [first, ...segments] = args;
    if (first?.getText() !== 'import.meta.dirname' || segments.length === 0) {
      return undefined;
    }
    if (!segments.every((arg) => ts.isStringLiteralLike(arg))) {
      return UNRESOLVED;
    }
    const target = segments.reduce(
      (path, { text }) => (text.startsWith('/') ? text : posix.join(path, text)),
      '.'
    );
    return target.startsWith('/') ? target : `./${target}`;
  }

  reasonFor(file, specifier, context) {
    if (specifier.startsWith('/')) {
      return 'local';
    }
    if (specifier.startsWith('.')) {
      const target = posix.join(posix.dirname(file), specifier);
      return this.exists(target, context.tree, context.folders) ? null : 'local';
    }
    if (specifier === SELF || specifier.startsWith(`${SELF}/`)) {
      return this.keyReason(specifier, context);
    }
    if (specifier.startsWith('@tests/') || specifier.startsWith('@/platform/')) {
      const mapped = specifier.startsWith('@tests/')
        ? `tests/${specifier.slice('@tests/'.length)}`
        : `src/${specifier.slice('@/platform/'.length)}`;
      return this.exists(mapped, context.tree) ? null : 'local';
    }
    return CRM_ONLY_ALIAS.test(specifier) ? 'alias' : this.packageReason(specifier, context);
  }

  keyReason(specifier, context) {
    const key = `.${specifier.slice(SELF.length)}`;
    const entry = Object.entries(context.exports).find(([pattern]) =>
      this.keyMatches(pattern, key)
    );
    if (entry === undefined) {
      return 'key';
    }
    const [pattern, target] = entry;
    const [prefix = '', suffix = ''] = pattern.split('*');
    const resolved = pattern.includes('*')
      ? target.replaceAll('*', key.slice(prefix.length, key.length - suffix.length))
      : target;
    return this.exists(posix.normalize(resolved), context.tree) ? null : 'local';
  }

  keyMatches(pattern, key) {
    if (!pattern.includes('*')) {
      return pattern === key;
    }
    const [prefix = '', suffix = ''] = pattern.split('*');
    return key.startsWith(prefix) && key.endsWith(suffix) && key.length > prefix.length;
  }

  packageReason(specifier, context) {
    const name = specifier
      .split('/')
      .slice(0, specifier.startsWith('@') ? 2 : 1)
      .join('/');
    const builtin = name.startsWith('node:') || builtinModules.includes(name);
    return builtin || context.packages.has(name) ? null : 'package';
  }

  exists(path, tree, folders = false) {
    const normalized = posix.normalize(path).replace(/\/$/, '');
    if (SUFFIXES.some((suffix) => tree.has(`${normalized}${suffix}`))) {
      return true;
    }
    const folder = normalized === '.' ? '' : `${normalized}/`;
    return folders && [...tree.keys()].some((file) => file.startsWith(folder));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.argv[2] ?? process.cwd();
  const result = new PlatformModuleClosureValidator(root).validate();
  if (result.vacuous) {
    process.stderr.write(
      'The platform-module closure walk found no file: it would pass vacuously.\n'
    );
  }
  result.findings.forEach(({ importer, line, specifier, reason }) => {
    process.stderr.write(`${importer}:${line}: '${specifier}' ${reason}.\n`);
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exitCode = result.vacuous || result.findings.length > 0 ? 1 : 0;
}
