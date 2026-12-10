import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { NodePlopAPI } from 'plop';

export interface ModuleShape {
  version: number;
  namePattern: string;
  locales: string[];
  module: { allowedFolders: string[] };
  feature: { allowedFolders: string[] };
  platform: { root: string; testsRoots: string[] };
  tests: {
    rootAllowedFolders: string[];
    moduleAllowedFolders: string[];
    featureAllowedFolders: string[];
  };
}

export interface ScaffoldFile {
  template: string;
  path: string;
}

export type RenderData = Record<string, string>;

export type TemplateData = RenderData & { module: string; feature: string };

export interface ScaffoldContext {
  root: string;
  camel: (input: string) => string;
  render: (template: string, data: RenderData) => string;
}

export type PlatformEntries = Record<string, string>;

export interface PlatformRegistrarLine {
  name: string;
  specifier: string;
}

export interface PlatformEntryFiles {
  exports: string;
  tsconfig: string;
  readme: string;
}

export interface Undo {
  roots: string[];
  files: Record<string, string>;
}

export interface RegistrarBinding {
  module: string;
  feature: string;
  tokens: string;
  tokenBase: string;
}

export const MODULE_FILES: ScaffoldFile[] = [
  { template: 'module/package.json.hbs', path: 'src/modules/{{module}}/package.json' },
  { template: 'module/README.md.hbs', path: 'src/modules/{{module}}/README.md' },
  { template: 'module/index.ts.hbs', path: 'src/modules/{{module}}/index.ts' },
  { template: 'module/config/tokens.ts.hbs', path: 'src/modules/{{module}}/config/tokens.ts' },
  { template: 'module/config/di.ts.hbs', path: 'src/modules/{{module}}/config/di.ts' },
];

const FEATURE_ROOT = 'src/modules/{{module}}/features/{{feature}}';
const UNIT_ROOT = 'tests/unit/modules/{{module}}/features/{{feature}}';
const E2E_ROOT = 'tests/e2e/modules/{{module}}/features/{{feature}}';

export const FEATURE_FILES: ScaffoldFile[] = [
  { template: 'feature/index.tsx.hbs', path: `${FEATURE_ROOT}/index.tsx` },
  {
    template: 'feature/components/panel.tsx.hbs',
    path: `${FEATURE_ROOT}/components/{{feature}}-panel/index.tsx`,
  },
  { template: 'feature/hooks/index.ts.hbs', path: `${FEATURE_ROOT}/hooks/index.ts` },
  {
    template: 'feature/hooks/use-feature.ts.hbs',
    path: `${FEATURE_ROOT}/hooks/use-{{feature}}.ts`,
  },
  { template: 'feature/i18n/en.json.hbs', path: `${FEATURE_ROOT}/i18n/en.json` },
  { template: 'feature/i18n/uk.json.hbs', path: `${FEATURE_ROOT}/i18n/uk.json` },
  { template: 'feature/repositories/index.ts.hbs', path: `${FEATURE_ROOT}/repositories/index.ts` },
  {
    template: 'feature/repositories/repository-impl.ts.hbs',
    path: `${FEATURE_ROOT}/repositories/{{feature}}-repository-impl.ts`,
  },
  { template: 'feature/routes/index.ts.hbs', path: `${FEATURE_ROOT}/routes/index.ts` },
  { template: 'feature/stores/index.ts.hbs', path: `${FEATURE_ROOT}/stores/index.ts` },
  {
    template: 'feature/types/repository.ts.hbs',
    path: `${FEATURE_ROOT}/types/{{feature}}-repository.ts`,
  },
  {
    template: 'feature/types/components/panel.ts.hbs',
    path: `${FEATURE_ROOT}/types/components/{{feature}}-panel.ts`,
  },
  {
    template: 'feature/types/hooks/use-feature.ts.hbs',
    path: `${FEATURE_ROOT}/types/hooks/use-{{feature}}.ts`,
  },
  {
    template: 'tests/unit/use-feature.test.ts.hbs',
    path: `${UNIT_ROOT}/hooks/use-{{feature}}.test.ts`,
  },
  {
    template: 'tests/unit/repository-impl.test.ts.hbs',
    path: `${UNIT_ROOT}/repositories/{{feature}}-repository-impl.test.ts`,
  },
  { template: 'tests/e2e/feature.spec.ts.hbs', path: `${E2E_ROOT}/{{feature}}.spec.ts` },
];

const PLATFORM_ROOT = 'src/platform';
const PLATFORM_UNIT_ROOT = 'tests/unit/platform';
const PLATFORM_SPECIFIER = '@vilnacrm/platform-module';

export const PLATFORM_LAYERS = ['lib', 'utils', 'config'];

export const PLATFORM_AREA_FILES: ScaffoldFile[] = [
  { template: 'platform/area/index.ts.hbs', path: `${PLATFORM_ROOT}/{{layer}}/{{area}}/index.ts` },
  { template: 'platform/area/types.ts.hbs', path: `${PLATFORM_ROOT}/types/{{area}}/index.ts` },
  {
    template: 'platform/tests/area.test.ts.hbs',
    path: `${PLATFORM_UNIT_ROOT}/{{layer}}/{{area}}/index.test.ts`,
  },
];

export const PLATFORM_REGISTRAR_FILES: ScaffoldFile[] = [
  {
    template: 'platform/area/tokens.ts.hbs',
    path: `${PLATFORM_ROOT}/{{layer}}/{{area}}/tokens.ts`,
  },
  { template: 'platform/area/di.ts.hbs', path: `${PLATFORM_ROOT}/{{layer}}/{{area}}/di.ts` },
  {
    template: 'platform/tests/area-di.test.ts.hbs',
    path: `${PLATFORM_UNIT_ROOT}/{{layer}}/{{area}}/di.test.ts`,
  },
];

const PLATFORM_FEATURE_ROOT = `${PLATFORM_ROOT}/features/{{feature}}`;

export const PLATFORM_FEATURE_FILES: ScaffoldFile[] = [
  {
    template: 'platform/feature/types/index.ts.hbs',
    path: `${PLATFORM_FEATURE_ROOT}/types/index.ts`,
  },
  {
    template: 'platform/feature/stores/use-feature-store.ts.hbs',
    path: `${PLATFORM_FEATURE_ROOT}/stores/use-{{feature}}-store.ts`,
  },
  {
    template: 'platform/feature/hooks/use-feature.ts.hbs',
    path: `${PLATFORM_FEATURE_ROOT}/hooks/use-{{feature}}.ts`,
  },
  {
    template: 'platform/tests/use-feature.test.ts.hbs',
    path: `${PLATFORM_UNIT_ROOT}/features/{{feature}}/hooks/use-{{feature}}.test.ts`,
  },
];

const FILLED_MODULE_FOLDERS = ['config', 'features'];
const FILLED_FEATURE_FOLDERS = [
  'components',
  'hooks',
  'i18n',
  'repositories',
  'routes',
  'stores',
  'types',
];

const MAX_LINE_LENGTH = 100;
const LINTABLE = ['.ts', '.tsx'];

export function loadModuleShape(root: string = process.cwd()): ModuleShape {
  const raw = readFileSync(join(root, 'config', 'module-shape.json'), 'utf8');
  return JSON.parse(raw) as ModuleShape;
}

export function placeholderFolders(allowed: string[], filled: string[]): string[] {
  return allowed.filter((folder) => !filled.includes(folder));
}

export function fillPath(template: string, module: string, feature: string): string {
  return template.split('{{module}}').join(module).split('{{feature}}').join(feature);
}

export function fillTokens(template: string, data: RenderData): string {
  return Object.entries(data).reduce(
    (path, [name, value]) => path.split(`{{${name}}}`).join(value),
    template
  );
}

export function platformAreaEntries(
  layer: string,
  area: string,
  registrar: boolean
): PlatformEntries {
  const folder = `./${layer}/${area}`;
  const di = registrar
    ? { [`./${area}/di`]: `${folder}/di.ts`, [`./${area}/tokens`]: `${folder}/tokens.ts` }
    : {};
  return {
    [`./${area}`]: `${folder}/index.ts`,
    [`./${area}/types`]: `./types/${area}/index.ts`,
    ...di,
  };
}

export function platformFeatureEntries(feature: string): PlatformEntries {
  const folder = `./features/${feature}`;
  return {
    [`./${feature}`]: `${folder}/hooks/use-${feature}.ts`,
    [`./${feature}/store`]: `${folder}/stores/use-${feature}-store.ts`,
    [`./${feature}/types`]: `${folder}/types/index.ts`,
  };
}

export function readmeGroup(target: string): { folder: string; relative: string } {
  const segments = target.slice(2).split('/');
  const folder = `${segments.slice(0, segments.length > 2 ? 2 : 1).join('/')}/`;
  return { folder, relative: target.slice(2 + folder.length) };
}

export function addReadmeRow(readme: string, key: string, target: string): string {
  const { folder, relative } = readmeGroup(target);
  const row = `| \`${key}\` | \`${relative}\` |`;
  const lines = readme.replace(/\n*$/, '').split('\n');
  const heading = lines.indexOf(`### \`${folder}\``);
  const separator = lines.findIndex((line, index) => index > heading && line.startsWith('| -'));
  if (heading === -1 || separator === -1) {
    const table = ['| Key | Target |', '| --- | ------ |', row].join('\n');
    return `${lines.join('\n')}\n\n### \`${folder}\`\n\n${table}\n`;
  }
  lines.splice(separator + 1, 0, row);
  return `${lines.join('\n')}\n`;
}

export function applyPlatformEntries(
  files: PlatformEntryFiles,
  entries: PlatformEntries
): PlatformEntryFiles {
  const manifest = JSON.parse(files.exports) as { exports: Record<string, string> };
  const tsconfig = JSON.parse(files.tsconfig) as {
    compilerOptions: { paths: Record<string, string[]> };
  };
  Object.entries(entries).forEach(([key, target]) => {
    manifest.exports[key] = target;
    tsconfig.compilerOptions.paths[`${PLATFORM_SPECIFIER}/${key.slice(2)}`] = [
      `./${PLATFORM_ROOT}/${target.slice(2)}`,
    ];
  });
  return {
    exports: `${JSON.stringify(manifest, null, 2)}\n`,
    tsconfig: `${JSON.stringify(tsconfig, null, 2)}\n`,
    readme: Object.entries(entries).reduce(
      (readme, [key, target]) => addReadmeRow(readme, key, target),
      files.readme
    ),
  };
}

export function platformInstructions(
  entries: PlatformEntries,
  registrar: PlatformRegistrarLine | null
): string {
  const pairs = Object.entries(entries);
  const shell = registrar
    ? [
        '',
        '  src/config/dependency-injection-config.ts',
        `    import ${registrar.name} from '${registrar.specifier}';`,
        '    const shellRegistrars: ModuleRegistrarSet = ' +
          `{ items: [/* ... */, ${registrar.name}] };`,
      ]
    : [];
  return [
    '',
    'The order-sensitive files below were deliberately NOT rewritten.',
    'Add these lines yourself:',
    '',
    '  src/platform/package.json ("exports")',
    ...pairs.map(([key, target]) => `    "${key}": "${target}",`),
    '',
    '  tsconfig.paths.json ("compilerOptions.paths")',
    ...pairs.map(
      ([key, target]) =>
        `    "${PLATFORM_SPECIFIER}/${key.slice(2)}": ["./${PLATFORM_ROOT}/${target.slice(2)}"],`
    ),
    '',
    '  src/platform/README.md (key table)',
    ...pairs.map(([key, target]) => {
      const { folder, relative } = readmeGroup(target);
      return `    under ### \`${folder}\`: | \`${key}\` | \`${relative}\` |`;
    }),
    ...shell,
    '',
    'Then run: make format && make lint && make test-unit-all',
    '',
  ].join('\n');
}

export function modulePaths(shape: ModuleShape, module: string, feature: string): string[] {
  const files = MODULE_FILES.map((file) => fillPath(file.path, module, feature));
  const folders = placeholderFolders(shape.module.allowedFolders, FILLED_MODULE_FOLDERS);
  return [...files, ...folders.map((folder) => `src/modules/${module}/${folder}/.gitignore`)];
}

export function featurePaths(shape: ModuleShape, module: string, feature: string): string[] {
  const files = FEATURE_FILES.map((file) => fillPath(file.path, module, feature));
  const folders = placeholderFolders(shape.feature.allowedFolders, FILLED_FEATURE_FOLDERS);
  const root = fillPath(FEATURE_ROOT, module, feature);
  return [...files, ...folders.map((folder) => `${root}/${folder}/.gitignore`)];
}

export function addTokenEntry(source: string, tokenBase: string): string {
  if (source.includes(`${tokenBase}: Symbol(`)) {
    return source;
  }
  const anchor = /^(const [A-Z0-9_]+_TOKENS = Object\.freeze\(\{\n)/m;
  if (!anchor.test(source)) {
    throw new Error('config/tokens.ts no longer exposes the generated Object.freeze anchor');
  }
  return source.replace(anchor, `$1  ${tokenBase}: Symbol('${tokenBase}'),\n`);
}

export function addRegistrarBinding(source: string, binding: RegistrarBinding): string {
  const implName = `${binding.tokenBase}Impl`;
  if (source.includes(implName)) {
    return source;
  }
  const lines = source.split('\n');
  const lastImport = lines.map((line) => line.startsWith('import ')).lastIndexOf(true);
  const registerAt = lines.findIndex((line) => line.includes('public register('));
  if (lastImport === -1 || registerAt === -1) {
    throw new Error('config/di.ts no longer exposes the generated import / register anchors');
  }
  const closeAt = lines.findIndex((line, index) => index > registerAt && /^\s*\}\s*$/.test(line));
  if (closeAt === -1) {
    throw new Error('config/di.ts no longer closes register() on a line of its own');
  }
  const call = `container.registerSingleton(${binding.tokens}.${binding.tokenBase}, ${implName});`;
  lines.splice(closeAt, 0, `    ${call}`);
  const from = `@/modules/${binding.module}/features/${binding.feature}/repositories`;
  lines.splice(lastImport + 1, 0, `import { ${implName} } from '${from}';`);
  return lines.join('\n');
}

export function codeownersEntry(source: string, module: string, owner: string): string {
  const prefix = `/src/modules/${module}/`;
  if (source.split('\n').some((entry) => entry.trim().startsWith(prefix))) {
    return source;
  }
  return `${source.replace(/\n*$/, '')}\n${prefix} ${owner}\n`;
}

export function defaultOwner(source: string): string {
  const wildcard = source
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .find((parts) => parts[0] === '*');
  return wildcard?.[1] ?? '';
}

// Feature names are only unique within their module, so an unqualified `/<feature>` URL
// collides across modules and RouteValidator does not check for duplicate paths — it only
// rejects duplicate module ids. Qualify the path with the module unless they are the same.
export function routePath(module: string, feature: string): string {
  return module === feature ? `/${module}` : `/${module}/${feature}`;
}

export function overLongLines(source: string): number[] {
  return source
    .split('\n')
    .map((line, index) => (line.length > MAX_LINE_LENGTH ? index + 1 : 0))
    .filter((line) => line > 0);
}

function writePlaceholder(root: string, relativePath: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, '');
}

function assertLineLength(root: string, paths: string[]): void {
  const offenders = paths
    .filter((path) => LINTABLE.some((extension) => path.endsWith(extension)))
    .flatMap((path) =>
      overLongLines(readFileSync(join(root, path), 'utf8')).map((line) => `${path}:${line}`)
    );
  if (offenders.length > 0) {
    throw new Error(
      `Generated code exceeds the ${MAX_LINE_LENGTH}-character max-len gate:\n  ` +
        `${offenders.join('\n  ')}\nUse a shorter module or feature name and generate again.`
    );
  }
}

async function formatGenerated(root: string, paths: string[]): Promise<void> {
  const absolute = paths.map((path) => join(root, path));
  const { ESLint } = await import('eslint');
  const eslint = new ESLint({ cwd: root, fix: true });
  const lintable = absolute.filter((path) => LINTABLE.some((ext) => path.endsWith(ext)));
  const results = await eslint.lintFiles(lintable);
  await ESLint.outputFixes(results);

  const unfixed = results.filter((result) => result.errorCount > 0);
  if (unfixed.length > 0) {
    const detail = unfixed
      .flatMap((result) =>
        result.messages
          .filter((message) => message.severity === 2)
          .map((message) => `${result.filePath}:${message.line} ${message.message}`)
      )
      .join('\n  ');
    throw new Error(`Generated code still fails ESLint after --fix:\n  ${detail}`);
  }

  const prettier = await import('prettier');
  await Promise.all(
    absolute.map(async (target) => {
      const info = await prettier.getFileInfo(target, {
        ignorePath: join(root, '.prettierignore'),
      });
      if (!info.inferredParser || info.ignored) {
        return;
      }
      const options = await prettier.resolveConfig(target);
      const formatted = await prettier.format(readFileSync(target, 'utf8'), {
        ...options,
        filepath: target,
      });
      writeFileSync(target, formatted);
    })
  );
}

export function assertName(shape: ModuleShape, label: string, value: string): void {
  if (!new RegExp(shape.namePattern).test(value ?? '')) {
    throw new Error(`${label} "${value}" must be lowercase kebab-case (${shape.namePattern})`);
  }
}

function instructions(module: string, feature: string, registrar: string, routes: string): string {
  return [
    '',
    'Two hand-maintained, order-sensitive files were deliberately NOT rewritten.',
    'Add these lines yourself:',
    '',
    '  src/config/dependency-injection-config.ts',
    `    import ${registrar} from '@/modules/${module}/config/di';`,
    `    const shellRegistrars: ModuleRegistrarSet = { items: [/* ... */, ${registrar}] };`,
    '',
    '  src/routes/registry.ts',
    `    import ${routes} from '@/modules/${module}/features/${feature}/routes';`,
    `    const routeModules: readonly RouteModule[] = [/* ... */, ${routes}];`,
    '',
    `The spec tests/e2e/modules/${module}/features/${feature}/${feature}.spec.ts ships live`,
    '(the suite bans skipped tests) and fails until that route line is added.',
    'Then run: make format && make lint && make test-unit-all',
    '',
  ].join('\n');
}

// Deliberately not plop's built-in `add`: it renders and writes one file at a time, so a
// failure part-way leaves the earlier files behind and sits outside the rollback wrapper.
// Rendering the whole set first makes a template error a no-op, and doing the writes here
// puts them inside the transaction with every other mutation.
function writeGenerated(ctx: ScaffoldContext, files: ScaffoldFile[], data: RenderData): string {
  const rendered = files.map((file) => ({
    path: fillTokens(file.path, data),
    content: ctx.render(
      readFileSync(join(ctx.root, 'scripts', 'templates', file.template), 'utf8'),
      data
    ),
  }));
  rendered.forEach((file) => {
    const target = join(ctx.root, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
    process.stdout.write(`  ++ ${file.path}\n`);
  });
  return `wrote ${rendered.length} generated file(s)`;
}

function writePlaceholders(ctx: ScaffoldContext, paths: string[]): string {
  const created = paths.filter((path) => path.endsWith('.gitignore'));
  created.forEach((path) => writePlaceholder(ctx.root, path));
  return `kept ${created.length} allowed folder(s) with an empty .gitignore`;
}

// A half-written scaffold is worse than none: the existence guards would then reject the
// retry. Anything the run created is rolled back before the failure propagates.
function rollback(ctx: ScaffoldContext, undo: Undo): void {
  Object.entries(undo.files).forEach(([path, content]) => {
    try {
      writeFileSync(path, content);
    } catch (error) {
      process.stderr.write(`  !! could not restore ${path}: ${String(error)}\n`);
    }
  });
  undo.roots
    .map((relative) => join(ctx.root, relative))
    .filter((absolute) => existsSync(absolute))
    .forEach((absolute) => {
      try {
        rmSync(absolute, { recursive: true, force: true });
      } catch (error) {
        process.stderr.write(`  !! could not remove ${absolute}: ${String(error)}\n`);
      }
    });
}

// Every action that mutates the worktree runs through this, so a failure anywhere after the
// first write still leaves the repository exactly as the run found it.
function guarded<T>(ctx: ScaffoldContext, undo: Undo, step: () => T): () => T {
  return () => {
    try {
      return step();
    } catch (error) {
      rollback(ctx, undo);
      throw error;
    }
  };
}

// The whole body is guarded, not just the formatting: writing the closing instructions can
// fail too (a closed or broken stdout), and that must not strand a generated tree either.
async function finalize(
  ctx: ScaffoldContext,
  closing: () => string,
  paths: string[],
  undo: Undo
): Promise<string> {
  try {
    await formatGenerated(ctx.root, paths);
    assertLineLength(ctx.root, paths);
    process.stdout.write(closing());
    return 'formatted, auto-fixed and length-checked the generated files';
  } catch (error) {
    rollback(ctx, undo);
    throw error;
  }
}

export function guardFreshKeys(root: string, entries: PlatformEntries): void {
  const manifest = JSON.parse(readFileSync(join(root, PLATFORM_ROOT, 'package.json'), 'utf8')) as {
    exports: Record<string, string>;
  };
  const taken = Object.keys(entries).filter((key) => key in manifest.exports);
  if (taken.length > 0) {
    throw new Error(`Refusing to generate: these platform keys already exist: ${taken.join(', ')}`);
  }
}

// plop's `add` fails on the first existing destination, and the actions before it have
// already written. Refuse the whole run up front instead — this also covers the mirrored
// tests/ roots, which a previous aborted run can leave behind without a src/ counterpart.
function guardDestinations(root: string, paths: string[]): void {
  const taken = paths.filter((path) => existsSync(join(root, path)));
  if (taken.length > 0) {
    throw new Error(
      `Refusing to generate: these paths already exist:\n  ${taken.join('\n  ')}\n` +
        'Remove them (or pick another name) and generate again.'
    );
  }
}

function guardOwner(owner: string): void {
  if (!/^@[\w./-]+$/.test(owner ?? '')) {
    throw new Error(
      `CODEOWNERS owner "${owner}" must be an @user or @org/team handle. ` +
        'Pass owner=@handle, or add a `*` owner line to .github/CODEOWNERS.'
    );
  }
}

export function guardPlatformAreaAnswers(layer: string, di: string): void {
  if (!PLATFORM_LAYERS.includes(layer) || !['yes', 'no'].includes(di)) {
    throw new Error(
      `layer must be one of ${PLATFORM_LAYERS.join(', ')} and di yes or no, ` +
        `not "${layer}" and "${di}"`
    );
  }
}

export default function plopfile(plop: NodePlopAPI): void {
  const root = plop.getPlopfilePath();
  const shape = loadModuleShape(root);
  const codeownersPath = join(root, '.github', 'CODEOWNERS');
  const camel = plop.getHelper('camelCase') as (input: string) => string;
  const pascal = plop.getHelper('pascalCase') as (input: string) => string;
  const constant = plop.getHelper('constantCase') as (input: string) => string;
  const ctx: ScaffoldContext = {
    root,
    camel,
    render: (template, data) => plop.renderString(template, data),
  };

  plop.setHelper('routePath', (module: string, feature: string) => routePath(module, feature));

  const moduleClosing =
    (data: TemplateData): (() => string) =>
    () =>
      instructions(
        data.module,
        data.feature,
        `${camel(data.module)}Registrar`,
        `${camel(data.feature)}Routes`
      );

  const guardNames = (data: TemplateData): void => {
    assertName(shape, 'Module name', data.module);
    assertName(shape, 'Feature name', data.feature);
  };

  plop.setGenerator('module', {
    description: 'Scaffold a compliant module plus its first feature',
    prompts: [
      { type: 'input', name: 'module', message: 'Module name (kebab-case)' },
      { type: 'input', name: 'feature', message: 'First feature name (kebab-case)' },
      {
        type: 'input',
        name: 'owner',
        message: 'CODEOWNERS owner',
        default: (): string => defaultOwner(readFileSync(codeownersPath, 'utf8')),
      },
    ],
    actions: (answers) => {
      const data = answers as unknown as TemplateData & { owner: string };
      guardNames(data);
      guardOwner(data.owner);
      if (existsSync(join(root, 'src', 'modules', data.module))) {
        throw new Error(`src/modules/${data.module} already exists — use \`make new-feature\``);
      }
      const paths = [
        ...modulePaths(shape, data.module, data.feature),
        ...featurePaths(shape, data.module, data.feature),
      ];
      guardDestinations(root, [
        ...paths,
        `tests/unit/modules/${data.module}`,
        `tests/e2e/modules/${data.module}`,
      ]);
      const codeowners = readFileSync(codeownersPath, 'utf8');
      const undo: Undo = {
        roots: [
          `src/modules/${data.module}`,
          `tests/unit/modules/${data.module}`,
          `tests/e2e/modules/${data.module}`,
        ],
        files: { [codeownersPath]: codeowners },
      };
      return [
        guarded(ctx, undo, () => writeGenerated(ctx, [...MODULE_FILES, ...FEATURE_FILES], data)),
        guarded(ctx, undo, () => writePlaceholders(ctx, paths)),
        guarded(ctx, undo, () => {
          writeFileSync(codeownersPath, codeownersEntry(codeowners, data.module, data.owner));
          return '.github/CODEOWNERS';
        }),
        (): Promise<string> => finalize(ctx, moduleClosing(data), paths, undo),
      ];
    },
  });

  plop.setGenerator('feature', {
    description: 'Scaffold a compliant feature inside an existing module',
    prompts: [
      { type: 'input', name: 'module', message: 'Existing module name (kebab-case)' },
      { type: 'input', name: 'feature', message: 'Feature name (kebab-case)' },
    ],
    actions: (answers) => {
      const data = answers as unknown as TemplateData;
      guardNames(data);
      const configRoot = join(root, 'src', 'modules', data.module, 'config');
      if (!existsSync(configRoot)) {
        throw new Error(`src/modules/${data.module} is not a scaffolded module`);
      }
      const featureRoot = fillPath(FEATURE_ROOT, data.module, data.feature);
      if (existsSync(join(root, featureRoot))) {
        throw new Error(`${featureRoot} already exists`);
      }
      const binding: RegistrarBinding = {
        module: data.module,
        feature: data.feature,
        tokens: `${constant(data.module)}_TOKENS`,
        tokenBase: `${pascal(data.feature)}Repository`,
      };
      const paths = featurePaths(shape, data.module, data.feature);
      const tokensPath = join(configRoot, 'tokens.ts');
      const diPath = join(configRoot, 'di.ts');
      const config = {
        tokens: readFileSync(tokensPath, 'utf8'),
        di: readFileSync(diPath, 'utf8'),
      };
      guardDestinations(root, [
        ...paths,
        `tests/unit/modules/${data.module}/features/${data.feature}`,
        `tests/e2e/modules/${data.module}/features/${data.feature}`,
      ]);
      const undo: Undo = {
        roots: [
          featureRoot,
          `tests/unit/modules/${data.module}/features/${data.feature}`,
          `tests/e2e/modules/${data.module}/features/${data.feature}`,
        ],
        files: { [tokensPath]: config.tokens, [diPath]: config.di },
      };
      return [
        guarded(ctx, undo, () => writeGenerated(ctx, FEATURE_FILES, data)),
        guarded(ctx, undo, () => writePlaceholders(ctx, paths)),
        guarded(ctx, undo, () => {
          writeFileSync(tokensPath, addTokenEntry(config.tokens, binding.tokenBase));
          writeFileSync(diPath, addRegistrarBinding(config.di, binding));
          return `wired ${binding.tokenBase} into src/modules/${data.module}/config`;
        }),
        (): Promise<string> =>
          finalize(
            ctx,
            moduleClosing(data),
            [
              ...paths,
              `src/modules/${data.module}/config/tokens.ts`,
              `src/modules/${data.module}/config/di.ts`,
            ],
            undo
          ),
      ];
    },
  });
  plop.setGenerator('platform-area', {
    description: 'Scaffold a platform area in lib/, utils/ or config/',
    prompts: [
      { type: 'input', name: 'area', message: 'Area name (kebab-case)' },
      { type: 'input', name: 'layer', message: 'Layer (lib, utils or config)', default: 'lib' },
      { type: 'input', name: 'di', message: 'Add a di.ts registrar (yes or no)', default: 'no' },
    ],
    actions: (answers) => {
      const data = answers as unknown as RenderData & { area: string; layer: string; di: string };
      assertName(shape, 'Area name', data.area);
      guardPlatformAreaAnswers(data.layer, data.di);
      const registrar = data.di === 'yes';
      const files = [...PLATFORM_AREA_FILES, ...(registrar ? PLATFORM_REGISTRAR_FILES : [])];
      const paths = files.map((file) => fillTokens(file.path, data));
      const entries = platformAreaEntries(data.layer, data.area, registrar);
      const roots = [
        `${PLATFORM_ROOT}/${data.layer}/${data.area}`,
        `${PLATFORM_ROOT}/types/${data.area}`,
        `${PLATFORM_UNIT_ROOT}/${data.layer}/${data.area}`,
      ];
      guardDestinations(root, roots);
      guardFreshKeys(root, entries);
      const undo: Undo = { roots, files: {} };
      const line: PlatformRegistrarLine = {
        name: `${camel(data.area)}Registrar`,
        specifier: `${PLATFORM_SPECIFIER}/${data.area}/di`,
      };
      return [
        guarded(ctx, undo, () => writeGenerated(ctx, files, data)),
        (): Promise<string> =>
          finalize(ctx, () => platformInstructions(entries, registrar ? line : null), paths, undo),
      ];
    },
  });

  plop.setGenerator('platform-feature', {
    description: 'Scaffold a platform feature from the feature-allowed folders only',
    prompts: [{ type: 'input', name: 'feature', message: 'Feature name (kebab-case)' }],
    actions: (answers) => {
      const data = answers as unknown as RenderData & { feature: string };
      assertName(shape, 'Feature name', data.feature);
      const paths = PLATFORM_FEATURE_FILES.map((file) => fillTokens(file.path, data));
      const entries = platformFeatureEntries(data.feature);
      const roots = [
        `${PLATFORM_ROOT}/features/${data.feature}`,
        `${PLATFORM_UNIT_ROOT}/features/${data.feature}`,
      ];
      guardDestinations(root, roots);
      guardFreshKeys(root, entries);
      const undo: Undo = { roots, files: {} };
      return [
        guarded(ctx, undo, () => writeGenerated(ctx, PLATFORM_FEATURE_FILES, data)),
        (): Promise<string> =>
          finalize(ctx, () => platformInstructions(entries, null), paths, undo),
      ];
    },
  });
}
