// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import fs from 'fs';
import path from 'path';

import ts from 'typescript';

/**
 * The browser console must not print raw error objects, bodies or messages: they can hold personal
 * data. Every console or logger call under `src/` therefore names a fixed text and, at most, an
 * object of facts that carry no user data (issue #417). The error itself goes to observability,
 * which scrubs it.
 */
const projectRoot = path.resolve(__dirname, '..', '..', '..');
const SOURCE_ROOT = path.join(projectRoot, 'src');

/** The one place that may hold the console as a value: the default logger of `ErrorHandler`. */
const LOGGER_OWNER = 'src/services/error/error-handler.ts';

const SAFE_PROPERTIES = new Set(['length', 'name', 'status']);

const sourceFiles = (directory: string): string[] =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.[jt]sx?$/.test(entry.name) && !/\.(?:stories\.[jt]sx?|d\.ts)$/.test(entry.name)
      ? [file]
      : [];
  });

const isFixedText = (node: ts.Node | undefined): boolean =>
  node !== undefined && ts.isStringLiteralLike(node);

function isSafeValue(node: ts.Expression): boolean {
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return true;
  if (ts.isTypeOfExpression(node)) return true;
  if (ts.isConditionalExpression(node)) {
    return isSafeValue(node.whenTrue) && isSafeValue(node.whenFalse);
  }
  return ts.isPropertyAccessExpression(node) && SAFE_PROPERTIES.has(node.name.text);
}

const isSafeFacts = (node: ts.Expression): boolean =>
  ts.isObjectLiteralExpression(node) &&
  node.properties.every(
    (property) => ts.isPropertyAssignment(property) && isSafeValue(property.initializer)
  );

const isSafeCall = ({ arguments: [text, ...facts] }: ts.CallExpression): boolean =>
  isFixedText(text) && facts.length <= 1 && facts.every(isSafeFacts);

/** `console.error(…)` and `this.logger.error(…)`, optional chaining included. */
function loggingCallOf(node: ts.Node): ts.CallExpression | undefined {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) {
    return undefined;
  }
  const receiver = node.expression.expression;
  const name = ts.isPropertyAccessExpression(receiver) ? receiver.name : receiver;
  return ts.isIdentifier(name) && /^(?:console|\w*logger)$/i.test(name.text) ? node : undefined;
}

function violationsOf(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const reject = (node: ts.Node): void => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    found.push(`${file}:${line + 1} ${node.getText().split('\n')[0]}`);
  };
  const visit = (node: ts.Node): void => {
    const call = loggingCallOf(node);
    if (call !== undefined) {
      if (!isSafeCall(call)) reject(call);
      call.arguments.forEach(visit);
      return;
    }
    if (ts.isIdentifier(node) && node.text === 'console' && file !== LOGGER_OWNER) reject(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('raw errors stay out of the browser console', () => {
  const files = sourceFiles(SOURCE_ROOT).map((file) => ({
    name: path.relative(projectRoot, file),
    text: fs.readFileSync(file, 'utf8'),
  }));

  it('prints a fixed text and safe facts only, in every source file', () => {
    expect(files.flatMap(({ name, text }) => violationsOf(name, text))).toEqual([]);
  });

  it('reads the files that do write to the console, so the scan is not empty', () => {
    const writers = files.filter(({ text }) => /\bconsole\.|\blogger\.error\(/.test(text));

    expect(writers.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        LOGGER_OWNER,
        'src/index.tsx',
        'src/modules/user/features/auth/stores/index.ts',
        'src/services/https-client/http-error-response-parser.ts',
      ])
    );
  });

  it.each([
    ['the error itself', "console.error('Failed', error);"],
    ['the error alone', 'console.error(error);'],
    ['a message in the text', 'console.warn(`Failed: ${error.message}`);'],
    ['a message in the facts', "console.warn('Failed', { message: error.message });"],
    ['a shorthand fact', "console.warn('Failed', { message });"],
    ['a spread', "console.warn('Failed', { ...error });"],
    ['a stack', "console.warn('Failed', { stack: error.stack });"],
    ['a branch that is the error', "console.warn('Failed', { name: ok ? 'x' : error });"],
    ['a logger that gets the error', "this.logger.error('Failed', error);"],
    ['an optional call', "console?.error('Failed', error);"],
    ['a console of the window', "window.console.error('Failed', error);"],
    ['the console as a value', 'promise.catch(console.error);'],
    ['an element access', "console['error']('Failed', error);"],
    ['a destructured console', 'const { error: log } = console;'],
  ])('rejects %s', (_name, code) => {
    expect(violationsOf('src/fixture.ts', code)).toHaveLength(1);
  });

  it.each([
    ['a text alone', "console.error('Failed');"],
    [
      'the kind of the error',
      "console.error('Failed', { name: error instanceof Error ? error.name : typeof error });",
    ],
    ['a status and a count', "console.warn('Failed', { status: r.status, issues: list.length });"],
    ['a log line in a comment', "// console.error('Failed', error);"],
  ])('accepts %s', (_name, code) => {
    expect(violationsOf('src/fixture.ts', code)).toEqual([]);
  });
});
