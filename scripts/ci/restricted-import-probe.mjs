// Lints one source snippet with the RESOLVED `no-restricted-imports` options of a src path and
// prints the rule's messages as JSON (issue #419, AD-9). Usage:
//   node scripts/ci/restricted-import-probe.mjs <src path> <source text>
// The ESLint Node API runs here, in a child process, because Jest's CJS vm cannot load ESLint
// v9's dynamic import() of the flat config. The rule is syntactic, so the type-aware parser
// settings are dropped: they reject a path whose text is not the file on disk.
import { ESLint, Linter } from 'eslint';

const [file, code] = process.argv.slice(2);
const eslint = new ESLint();
const config = await eslint.calculateConfigForFile(file);
const parserOptions = { ...(config.languageOptions.parserOptions || {}) };
[
  'project',
  'projectService',
  'program',
  'EXPERIMENTAL_useProjectService',
  'tsconfigRootDir',
].forEach((key) => delete parserOptions[key]);
const messages = new Linter({ configType: 'flat' }).verify(
  code,
  [
    {
      files: ['**/*.ts', '**/*.tsx'],
      languageOptions: { ...config.languageOptions, parserOptions },
      rules: { 'no-restricted-imports': config.rules['no-restricted-imports'] },
    },
  ],
  { filename: file }
);

process.stdout.write(JSON.stringify(messages.map(({ ruleId, message }) => ({ ruleId, message }))));
