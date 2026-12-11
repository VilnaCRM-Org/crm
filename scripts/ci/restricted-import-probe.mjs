import { ESLint, Linter } from 'eslint';

const [file, code, ruleList = 'no-restricted-imports', settingsJson = '{}'] = process.argv.slice(2);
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
const rules = Object.fromEntries(ruleList.split(',').map((rule) => [rule, config.rules[rule]]));
const messages = new Linter({ configType: 'flat' }).verify(
  code,
  [
    {
      files: ['**/*.ts', '**/*.tsx'],
      languageOptions: { ...config.languageOptions, parserOptions },
      plugins: config.plugins,
      settings: { ...config.settings, ...JSON.parse(settingsJson) },
      rules,
    },
  ],
  { filename: file }
);

process.stdout.write(JSON.stringify(messages.map(({ ruleId, message }) => ({ ruleId, message }))));
