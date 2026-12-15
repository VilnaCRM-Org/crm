import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Route-coverage inventory gate (issue #169).
 *
 * The browser-level suites are hand-written and nothing verified they tracked the route
 * table, so a route could ship — and one had — with zero e2e or visual verification and no
 * signal. This gate reconciles the composed route table — the shell's `src/routes/route-paths.ts`
 * and the user module's `src/modules/user/lib/route-paths.ts` — against an explicit manifest
 * naming the covering spec per route. A key may live in one of the two sets only.
 *
 * Route path *values* are deliberately never matched against spec text: `/` occurs in every
 * spec, so the `home` row could never fail, and `*` occurs in none, so the `notFound` row
 * could never pass. The manifest maps route *keys* and is validated in both directions.
 */

const MANIFEST_PATH = process.env.ROUTE_COVERAGE_MANIFEST ?? 'tests/e2e/route-coverage.tsv';
const ROUTE_PATHS_PATH = process.env.ROUTE_PATHS_FILE ?? 'src/routes/route-paths.ts';
const USER_ROUTE_PATHS_PATH =
  process.env.USER_ROUTE_PATHS_FILE ?? 'src/modules/user/lib/route-paths.ts';
const ROUTE_TABLES = `${ROUTE_PATHS_PATH} or ${USER_ROUTE_PATHS_PATH}`;
const ROUTE_SOURCE_ROOT = process.env.ROUTE_SOURCE_ROOT ?? 'src';

const HEADER = ['route', 'suite', 'spec', 'details'].join('\t');
const ALLOWLISTED = 'allowlisted';
const SPEC_SUFFIX = '.spec.ts';
const SUITE_ROOTS: Record<string, string> = {
  e2e: 'tests/e2e/',
  visual: 'tests/visual/',
};
// A route contract registers a key by binding it to a `path:`. Matching the binding rather than
// any `ROUTE_PATHS.<key>` reference keeps a link `href` (which renders no route) out of the set.
// Both member spellings count: Prettier's `as-needed` quoteProps normalises a quoted `'path':`
// key away, but it leaves `ROUTE_PATHS['key']` alone, so bracket access is reachable source.
const ROUTE_KEY = String.raw`([A-Za-z0-9_$]+)`;
const REGISTERED_ROUTE = new RegExp(
  String.raw`\bpath:\s*(?:USER_)?ROUTE_PATHS(?:\.${ROUTE_KEY}|\[\s*['"]${ROUTE_KEY}['"]\s*\])`,
  'g'
);
const SOURCE_FILE = /\.tsx?$/;

interface CoverageRow {
  route: string;
  suite: string;
  spec: string;
  details: string;
  line: number;
}

function fromRoot(relativePath: string): string {
  return resolve(process.cwd(), relativePath);
}

/**
 * Load the route keys from the real route table. A computed specifier keeps TypeScript from
 * resolving the `.ts` path at compile time (which would need `allowImportingTsExtensions`),
 * while Node's native type stripping loads it at runtime.
 */
async function loadRouteKeys(routePathsPath: string): Promise<string[]> {
  const file = fromRoot(routePathsPath);
  if (!existsSync(file)) {
    throw new Error(`Route source of truth "${routePathsPath}" not found; refusing to pass.`);
  }

  const loaded = (await import(pathToFileURL(file).href)) as { default?: unknown };
  const routePaths = loaded.default;
  if (typeof routePaths !== 'object' || routePaths === null) {
    throw new TypeError(`"${routePathsPath}" must default-export an object of route paths.`);
  }
  const keys = Object.keys(routePaths);
  if (keys.length === 0) {
    throw new Error(`${routePathsPath} declares no routes; refusing to pass vacuously.`);
  }
  return keys;
}

/** The shell and user-module keys, failing on either table being empty and on a shared key. */
async function loadComposedRouteKeys(): Promise<string[]> {
  const shellKeys = await loadRouteKeys(ROUTE_PATHS_PATH);
  const userKeys = await loadRouteKeys(USER_ROUTE_PATHS_PATH);
  const shared = shellKeys.filter((key) => userKeys.includes(key));
  if (shared.length > 0) {
    throw new Error(
      `route "${shared.join('", "')}" is declared in both ${ROUTE_PATHS_PATH} and ` +
        `${USER_ROUTE_PATHS_PATH}; a key belongs to one table.`
    );
  }
  return [...shellKeys, ...userKeys];
}

/**
 * Route keys some contract under `ROUTE_SOURCE_ROOT` actually registers as a route `path:`.
 * An `allowlisted` row is a claim that nothing renders the route, so it has to expire the moment
 * a contract does — otherwise a temporal justification survives the flow that invalidates it.
 */
function registeredRouteKeys(): Set<string> {
  const root = fromRoot(ROUTE_SOURCE_ROOT);
  if (!existsSync(root)) {
    throw new Error(`Route source root "${ROUTE_SOURCE_ROOT}" not found; refusing to pass.`);
  }

  const keys = new Set<string>();
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && SOURCE_FILE.test(entry.name))
    .forEach((entry) => {
      const source = readFileSync(resolve(entry.parentPath, entry.name), 'utf8');
      [...source.matchAll(REGISTERED_ROUTE)].forEach(([, dotKey, quotedKey]) => {
        const key = dotKey ?? quotedKey;
        if (key !== undefined) keys.add(key);
      });
    });
  return keys;
}

function readManifest(): CoverageRow[] {
  const file = fromRoot(MANIFEST_PATH);
  if (!existsSync(file)) {
    throw new Error(`Route coverage manifest "${MANIFEST_PATH}" not found.`);
  }

  const rows = readFileSync(file, 'utf8')
    .split('\n')
    .map((text, index) => ({ text, line: index + 1 }))
    .filter(({ text }) => text.trim() !== '' && !text.startsWith('#'));

  // Require the header explicitly rather than blind-dropping the first row: a manifest whose
  // header was deleted would otherwise silently lose its first route from the inventory.
  if (rows[0]?.text !== HEADER) {
    throw new Error(`"${MANIFEST_PATH}" must start with the tab-separated header "${HEADER}".`);
  }

  return rows.slice(1).map(({ text, line }) => {
    const [route = '', suite = '', spec = '', details = ''] = text.split('\t');
    return { route: route.trim(), suite: suite.trim(), spec: spec.trim(), details, line };
  });
}

/** True when `candidate` is strictly inside `root` after both are fully resolved. */
function isInside(root: string, candidate: string): boolean {
  const within = relative(root, candidate);
  return within !== '' && within !== '..' && !within.startsWith(`..${sep}`) && !isAbsolute(within);
}

function suiteProblems(row: CoverageRow, at: string, root: string): string[] {
  // Containment is checked on the *real* path: `tests/e2e/../../src/x` starts with the suite
  // root as a string, and a symlink out of the suite would survive `resolve()` alone because
  // it does not dereference while `statSync` does.
  const specFile = fromRoot(row.spec);
  const outside = [
    `${at}: "${row.spec}" is not under "${root}" as its "${row.suite}" suite requires.`,
  ];
  if (!isInside(fromRoot(root), specFile)) {
    return outside;
  }
  if (!existsSync(specFile) || !statSync(specFile).isFile()) {
    return [`${at}: covering spec "${row.spec}" for route "${row.route}" does not exist.`];
  }
  if (!isInside(realpathSync(fromRoot(root)), realpathSync(specFile))) {
    return outside;
  }
  // Playwright's testMatch is `**/*.spec.ts`, so anything else is never executed and cannot
  // be evidence of coverage however real the file is.
  if (!row.spec.endsWith(SPEC_SUFFIX)) {
    return [`${at}: "${row.spec}" is not a ${SPEC_SUFFIX} file, so Playwright never runs it.`];
  }
  return [];
}

function rowProblems(row: CoverageRow): string[] {
  const at = `${MANIFEST_PATH}:${row.line}`;

  if (row.suite === ALLOWLISTED) {
    return row.details.trim() === ''
      ? [`${at}: allowlisted route "${row.route}" must state why it is out of browser scope.`]
      : [];
  }

  const root = SUITE_ROOTS[row.suite];
  if (root === undefined) {
    const known = [...Object.keys(SUITE_ROOTS), ALLOWLISTED].join(', ');
    return [`${at}: unknown suite "${row.suite}" for route "${row.route}" (expected ${known}).`];
  }
  return suiteProblems(row, at, root);
}

function inventoryProblems(
  rows: CoverageRow[],
  routeKeys: string[],
  registered: Set<string>
): string[] {
  const problems: string[] = [];
  const known = new Set(routeKeys);

  rows
    .filter((row) => !known.has(row.route))
    .forEach((row) => {
      problems.push(
        `${MANIFEST_PATH}:${row.line}: route "${row.route}" is not declared in ${ROUTE_TABLES}.`
      );
    });

  routeKeys.forEach((route) => {
    const forRoute = rows.filter((row) => row.route === route);
    const allowlisted = forRoute.filter((row) => row.suite === ALLOWLISTED);

    if (forRoute.length === 0) {
      problems.push(
        `route "${route}" has no row in ${MANIFEST_PATH}; add its covering spec or allowlist it.`
      );
      return;
    }
    if (allowlisted.length > 0 && allowlisted.length !== forRoute.length) {
      problems.push(
        `route "${route}" is both allowlisted and covered in ${MANIFEST_PATH}; ` +
          'drop the stale allowlist row.'
      );
    }
    if (allowlisted.length > 0 && registered.has(route)) {
      problems.push(
        `route "${route}" is allowlisted in ${MANIFEST_PATH} but ${ROUTE_SOURCE_ROOT} registers ` +
          'it as a route path; replace the allowlist row with a covering spec.'
      );
    }
  });

  return problems;
}

async function main(): Promise<void> {
  const routeKeys = await loadComposedRouteKeys();
  const rows = readManifest();
  const registered = registeredRouteKeys();
  const problems = [
    ...rows.flatMap(rowProblems),
    ...inventoryProblems(rows, routeKeys, registered),
  ];

  if (problems.length > 0) {
    process.stderr.write(`Route coverage gate failed (${problems.length} problem(s)):\n`);
    problems.forEach((problem) => process.stderr.write(`  - ${problem}\n`));
    process.exitCode = 1;
    return;
  }

  process.stdout.write(
    `route coverage: ${routeKeys.length} route(s) in ${ROUTE_PATHS_PATH} and ` +
      `${USER_ROUTE_PATHS_PATH}, ` +
      `${rows.length} manifest row(s), every route covered\n`
  );
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
