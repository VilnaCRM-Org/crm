import { posix } from 'node:path';

import ts from 'typescript';

import { ImportSpecifierClassifier } from './import-specifier-classifier.mjs';

const SHIPPED_FOLDER = 'src/';
const UNRESOLVED = Symbol('unresolved');

export class ClosureSpecifierParser {
  constructor() {
    this.classifier = new ImportSpecifierClassifier();
  }

  specifierAt(node, source) {
    const imported = this.classifier.classify(node);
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
    return ts.isStringLiteralLike(target) && options.length === 0 ? target.text : UNRESOLVED;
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
}
