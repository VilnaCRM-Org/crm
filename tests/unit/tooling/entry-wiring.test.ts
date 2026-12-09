import { readFileSync } from 'node:fs';
import path from 'node:path';

import ts from 'typescript';

interface EntryShape {
  readonly functions: number;
  readonly catchClauses: number;
  readonly ifStatements: number;
  readonly conditionals: number;
  readonly logicalExpressions: number;
  readonly optionalChains: number;
  readonly dynamicImports: number;
}

type ShapeField = keyof EntryShape;

const ENTRY = path.join(__dirname, '..', '..', '..', 'src', 'index.tsx');

const SHAPE_AT_BASE: EntryShape = {
  functions: 2,
  catchClauses: 1,
  ifStatements: 2,
  conditionals: 1,
  logicalExpressions: 0,
  optionalChains: 0,
  dynamicImports: 0,
};

const FUNCTION_KINDS = new Set([
  ts.SyntaxKind.ArrowFunction,
  ts.SyntaxKind.FunctionExpression,
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.MethodDeclaration,
]);

const LOGICAL_OPERATORS = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);

const FIELD_MATCHERS: ReadonlyArray<readonly [ShapeField, (node: ts.Node) => boolean]> = [
  ['functions', (node): boolean => FUNCTION_KINDS.has(node.kind)],
  ['catchClauses', ts.isCatchClause],
  ['ifStatements', ts.isIfStatement],
  ['conditionals', ts.isConditionalExpression],
  [
    'logicalExpressions',
    (node): boolean =>
      ts.isBinaryExpression(node) && LOGICAL_OPERATORS.has(node.operatorToken.kind),
  ],
  [
    'optionalChains',
    (node): boolean => 'questionDotToken' in node && node.questionDotToken !== undefined,
  ],
  [
    'dynamicImports',
    (node): boolean =>
      ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword,
  ],
];

const fieldOf = (node: ts.Node): ShapeField | null =>
  FIELD_MATCHERS.find(([, matches]) => matches(node))?.[0] ?? null;

const shapeOf = (source: string): EntryShape => {
  const counts: Record<ShapeField, number> = { ...SHAPE_AT_BASE };
  (Object.keys(counts) as ShapeField[]).forEach((field) => {
    counts[field] = 0;
  });
  const file = ts.createSourceFile('index.tsx', source, ts.ScriptTarget.Latest, true);
  const visit = (node: ts.Node): void => {
    const field = fieldOf(node);
    if (field !== null) counts[field] += 1;
    ts.forEachChild(node, visit);
  };
  visit(file);
  return counts;
};

const entrySource = readFileSync(ENTRY, 'utf8');

describe('src/index.tsx gains calls, never a branch (R4-9)', () => {
  it('keeps the function, catch, if and conditional counts of the base commit', () => {
    expect(shapeOf(entrySource)).toEqual(SHAPE_AT_BASE);
  });

  it('registers the shell registrar source with one call', () => {
    expect(entrySource).toContain("containerProvider.use('shell', shellRegistrarSource);");
  });

  it('seeds the platform session store with one call before the first render (Story 2.14)', () => {
    const seed = 'sessionStore.seed(sessionSeedSource.read());';

    expect(entrySource.split(seed)).toHaveLength(2);
    expect(entrySource.indexOf(seed)).toBeLessThan(entrySource.indexOf('root.render('));
  });

  it.each([
    ['an arrow function', 'functions', 'const probe = (): void => undefined;'],
    ['a catch clause', 'catchClauses', 'try {\n  root.unmount();\n} catch {\n  root.unmount();\n}'],
    ['a nullish fallback', 'logicalExpressions', 'const fallback = rootElement ?? document.body;'],
    ['an optional chain', 'optionalChains', 'rootElement?.focus();'],
    ['a conditional', 'conditionals', 'const mode = rootElement ? 1 : 0;'],
    ['a dynamic import', 'dynamicImports', "void import('./app');"],
  ] as [string, ShapeField, string][])(
    'fails a copy of the entry with %s more',
    (_name, field, statement) => {
      const shape = shapeOf(`${entrySource}\n${statement}\n`);

      expect(shape).not.toEqual(SHAPE_AT_BASE);
      expect(shape[field]).toBe(SHAPE_AT_BASE[field] + 1);
    }
  );
});
