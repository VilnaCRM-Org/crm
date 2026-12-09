import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

import ts from 'typescript';

const PLATFORM_FOLDER = 'src/platform';
const SOURCE_EXTENSIONS = /\.(?:ts|tsx|js|mjs|cjs)$/;
const PATHS_FILE = 'tsconfig.paths.json';
const PLATFORM_KEY_PREFIX = '@vilnacrm/crm-platform/';
const OUTSIDE_SRC = 'a relative path outside src/';

export class PlatformImportSpecifierValidator {
  constructor(root) {
    this.root = root;
    this.aliases = this.readAliases();
  }

  readAliases() {
    const { compilerOptions } = JSON.parse(readFileSync(join(this.root, PATHS_FILE), 'utf8'));
    return Object.keys(compilerOptions.paths).filter(
      (alias) => !alias.startsWith(PLATFORM_KEY_PREFIX)
    );
  }

  aliasOf(file, specifier) {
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

  validate() {
    const files = this.platformFiles();
    if (files.length === 0) {
      return { vacuous: true, findings: [] };
    }
    return { vacuous: false, findings: files.flatMap((file) => this.findingsIn(file)) };
  }

  platformFiles() {
    const folder = join(this.root, PLATFORM_FOLDER);
    let entries;
    try {
      entries = readdirSync(folder, { recursive: true, withFileTypes: true });
    } catch {
      return [];
    }
    return entries
      .filter((entry) => entry.isFile() && SOURCE_EXTENSIONS.test(entry.name))
      .map((entry) => relative(this.root, join(entry.parentPath, entry.name)))
      .sort();
  }

  findingsIn(file) {
    const text = readFileSync(join(this.root, file), 'utf8');
    const kind = /\.(?:js|mjs|cjs)$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TSX;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
    const findings = [];
    const visit = (node) => {
      const hit = this.classify(node);
      const alias = hit ? this.aliasOf(file, hit.specifier) : null;
      if (alias) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        findings.push({ file, line: line + 1, form: hit.form, specifier: hit.specifier, alias });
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
    return isRequire ? this.hit('require()', argument) : null;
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
      `No source file under ${PLATFORM_FOLDER}: the check would pass vacuously.\n`
    );
  }
  result.findings.forEach(({ file, line, form, specifier, alias }) => {
    process.stderr.write(
      `${file}:${line}: ${form} '${specifier}' leaves the platform through ${alias}.\n`
    );
  });
  process.exitCode = result.vacuous || result.findings.length > 0 ? 1 : 0;
}
