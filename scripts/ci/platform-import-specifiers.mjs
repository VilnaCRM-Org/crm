import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

import ts from 'typescript';

const PLATFORM_FOLDER = 'src/platform';
const SOURCE_EXTENSIONS = /\.(?:ts|tsx|js|mjs|cjs)$/;
const PATHS_FILE = 'tsconfig.paths.json';
const PLATFORM_KEY_PREFIX = '@vilnacrm/crm-platform/';
const OUTSIDE_SRC = 'a relative path outside src/';
const INTO_PLATFORM = 'a relative path into src/platform/';
const EXPORTS_FILE = 'src/platform/package.json';
const NOT_A_KEY = 'no key of src/platform/package.json';
const CONSUMER_FOLDERS = ['src', '.storybook', 'tests'];
const TOOLING_TESTS = 'tests/unit/tooling/';
const JEST_MODULE_CALLS = new Set(['mock', 'doMock', 'unmock', 'requireActual', 'requireMock']);
const MESSAGES = {
  leaf: 'leaves the platform through',
  outside: 'reaches the platform through',
  key: 'names',
};

export class PlatformImportSpecifierValidator {
  constructor(root) {
    this.root = root;
    this.aliases = this.readAliases();
    this.keys = this.readKeys();
  }

  readKeys() {
    try {
      const { exports } = JSON.parse(readFileSync(join(this.root, EXPORTS_FILE), 'utf8'));
      return Object.keys(exports).map((key) => {
        const [head, ...tail] = `${PLATFORM_KEY_PREFIX}${key.slice(2)}`.split('*');
        return tail.length === 1 ? { head, tail: tail[0] } : { head, tail: null };
      });
    } catch {
      return [];
    }
  }

  readAliases() {
    const { compilerOptions } = JSON.parse(readFileSync(join(this.root, PATHS_FILE), 'utf8'));
    return Object.keys(compilerOptions.paths).filter(
      (alias) => !alias.startsWith(PLATFORM_KEY_PREFIX)
    );
  }

  leafOf(file, specifier) {
    if (specifier.startsWith('.')) {
      const target = posix.join(posix.dirname(file), specifier);
      return target.startsWith('src/') ? null : OUTSIDE_SRC;
    }
    return (
      this.aliases.find((alias) =>
        alias.endsWith('/*') ? specifier.startsWith(alias.slice(0, -1)) : specifier === alias
      ) ?? null
    );
  }

  outsideOf(file, specifier) {
    if (specifier.startsWith('.')) {
      const target = posix.join(posix.dirname(file), specifier);
      const intoPlatform = target === PLATFORM_FOLDER || target.startsWith(`${PLATFORM_FOLDER}/`);
      return intoPlatform ? INTO_PLATFORM : null;
    }
    if (specifier === '@/platform' || specifier === PLATFORM_KEY_PREFIX.slice(0, -1)) {
      return specifier;
    }
    return specifier.startsWith('@/platform/') ? '@/platform/*' : null;
  }

  keyOf(specifier) {
    const named =
      specifier.startsWith(PLATFORM_KEY_PREFIX) &&
      !this.keys.some(({ head, tail }) =>
        tail === null
          ? specifier === head
          : specifier.length > head.length + tail.length &&
            specifier.startsWith(head) &&
            specifier.endsWith(tail)
      );
    return named ? NOT_A_KEY : null;
  }

  validate() {
    const files = this.sourceFiles(PLATFORM_FOLDER);
    const consumers = CONSUMER_FOLDERS.flatMap((folder) => this.sourceFiles(folder)).filter(
      (file) => this.isConsumer(file)
    );
    if (files.length === 0 || consumers.length === 0) {
      return { vacuous: true, findings: [] };
    }
    return {
      vacuous: false,
      findings: [
        ...files.flatMap((file) => this.findingsIn(file, 'leaf')),
        ...consumers.flatMap((file) => this.findingsIn(file, 'outside')),
      ],
    };
  }

  isConsumer(file) {
    if (file.startsWith(`${PLATFORM_FOLDER}/`) || file.startsWith(TOOLING_TESTS)) {
      return false;
    }
    return !(file.startsWith('tests/') && file.split('/').slice(1, -1).includes('platform'));
  }

  sourceFiles(folder) {
    let entries;
    try {
      entries = readdirSync(join(this.root, folder), { recursive: true, withFileTypes: true });
    } catch {
      return [];
    }
    return entries
      .filter((entry) => entry.isFile() && SOURCE_EXTENSIONS.test(entry.name))
      .map((entry) => relative(this.root, join(entry.parentPath, entry.name)))
      .filter((file) => !file.split('/').includes('node_modules'))
      .sort();
  }

  breach(file, specifier, scope) {
    const boundary =
      scope === 'leaf' ? this.leafOf(file, specifier) : this.outsideOf(file, specifier);
    if (boundary) {
      return { rule: scope, alias: boundary };
    }
    const key = this.keyOf(specifier);
    return key ? { rule: 'key', alias: key } : null;
  }

  findingsIn(file, scope) {
    const text = readFileSync(join(this.root, file), 'utf8');
    const kind = /\.(?:js|mjs|cjs)$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TSX;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
    const findings = [];
    const visit = (node) => {
      const hit = this.classify(node);
      const breach = hit ? this.breach(file, hit.specifier, scope) : null;
      if (breach) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        findings.push({
          file,
          line: line + 1,
          form: hit.form,
          specifier: hit.specifier,
          ...breach,
        });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return findings;
  }

  classify(node) {
    if (ts.isImportDeclaration(node)) {
      return this.hit(
        node.importClause?.isTypeOnly ? 'import type' : 'import',
        node.moduleSpecifier
      );
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      return this.hit(this.exportForm(node), node.moduleSpecifier);
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      return this.hit("import('x').T", node.argument.literal);
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      return this.hit('import x = require', node.moduleReference.expression);
    }
    return ts.isCallExpression(node) ? this.callHit(node) : null;
  }

  exportForm(node) {
    if (node.isTypeOnly) {
      return 'export type … from';
    }
    return node.exportClause ? 'export … from' : 'export * from';
  }

  callHit(node) {
    const [argument] = node.arguments;
    if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      return this.hit('import()', argument);
    }
    const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
    return isRequire ? this.hit('require()', argument) : this.jestHit(node.expression, argument);
  }

  jestHit(callee, argument) {
    const isJestCall =
      ts.isPropertyAccessExpression(callee) &&
      ts.isIdentifier(callee.expression) &&
      callee.expression.text === 'jest' &&
      JEST_MODULE_CALLS.has(callee.name.text);
    return isJestCall ? this.hit(`jest.${callee.name.text}()`, argument) : null;
  }

  hit(form, specifierNode) {
    return specifierNode && ts.isStringLiteralLike(specifierNode)
      ? { form, specifier: specifierNode.text }
      : null;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.argv[2] ?? process.cwd();
  const result = new PlatformImportSpecifierValidator(root).validate();
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if (result.vacuous) {
    process.stderr.write(
      `No source file under ${PLATFORM_FOLDER}, or none outside it: the check would pass vacuously.\n`
    );
  }
  result.findings.forEach(({ file, line, form, specifier, rule, alias }) => {
    process.stderr.write(`${file}:${line}: ${form} '${specifier}' ${MESSAGES[rule]} ${alias}.\n`);
  });
  process.exitCode = result.vacuous || result.findings.length > 0 ? 1 : 0;
}
