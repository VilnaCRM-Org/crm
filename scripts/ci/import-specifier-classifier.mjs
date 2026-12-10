import ts from 'typescript';

const JEST_MODULE_CALLS = new Set([
  'mock',
  'doMock',
  'unmock',
  'dontMock',
  'setMock',
  'createMockFromModule',
  'requireActual',
  'requireMock',
]);

export class ImportSpecifierClassifier {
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
      ? { form, specifier: specifierNode.text, unresolved: false }
      : { form, specifier: undefined, unresolved: true };
  }
}
