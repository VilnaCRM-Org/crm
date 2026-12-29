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

/** `ErrorHandler` holds the console as a value, as its default logger, in these two places only. */
const LOGGER_OWNER = 'src/services/error/error-handler.ts';
const DEFAULT_LOGGERS = new Set([
  'private logger: ErrorLogger = console;',
  'this.logger = logger ?? console',
]);

/** Facts by their whole source: a safe last name alone would let `user.name` through. */
const SAFE_FACTS = new Set(['parsed.error.issues.length', 'response.status']);

/** The kind of a caught value, and nothing else of it. */
const ERROR_KIND = /^(\w+) instanceof Error \? \1\.name : typeof \1$/;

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

const isSafeValue = (node: ts.Expression): boolean =>
  ts.isStringLiteralLike(node) ||
  ts.isNumericLiteral(node) ||
  SAFE_FACTS.has(node.getText()) ||
  ERROR_KIND.test(node.getText());

const isSafeFacts = (node: ts.Expression): boolean =>
  ts.isObjectLiteralExpression(node) &&
  node.properties.every(
    (property) =>
      ts.isPropertyAssignment(property) &&
      ts.isIdentifier(property.name) &&
      isSafeValue(property.initializer)
  );

const isDefaultLogger = (file: string, node: ts.Node): boolean => {
  const holder = ts.isPropertyDeclaration(node.parent) ? node.parent : node.parent.parent;
  return file === LOGGER_OWNER && DEFAULT_LOGGERS.has(holder.getText());
};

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
    if (ts.isIdentifier(node) && node.text === 'console' && !isDefaultLogger(file, node)) {
      reject(node);
    }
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

  describe.each(['src/fixture.ts', LOGGER_OWNER])('in %s', (file) => {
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
      ['an alias of the console', 'const log = console.error;'],
      ['an error behind a safe name', "console.error('Failed', { name: details.name });"],
      ['the name of a person', "console.error('Failed', { name: user.name });"],
      [
        'the name of another value than the tested one',
        "console.error('Failed', { name: error instanceof Error ? user.name : typeof error });",
      ],
      ['a message as a key', "console.error('Failed', { [error.message]: 'Error' });"],
    ])('rejects %s', (_name, code) => {
      expect(violationsOf(file, code)).toHaveLength(1);
    });
  });

  it.each([
    ['a text alone', "console.error('Failed');"],
    [
      'the kind of the error',
      "console.error('Failed', { name: error instanceof Error ? error.name : typeof error });",
    ],
    [
      'a status and a count',
      "console.warn('Failed', { status: response.status, issues: parsed.error.issues.length });",
    ],
    ['a log line in a comment', "// console.error('Failed', error);"],
  ])('accepts %s', (_name, code) => {
    expect(violationsOf('src/fixture.ts', code)).toEqual([]);
  });
});
