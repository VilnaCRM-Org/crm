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
