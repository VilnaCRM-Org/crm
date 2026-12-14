import fs from 'fs';
import path from 'path';

import PlatformBoundGroupSuite from './platform-bound-group-suite';

const repoRoot = path.resolve(__dirname, '..', '..', '..');

const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const readExisting = (relativePath: string): string => {
  const absolute = path.join(repoRoot, relativePath);
  const text = fs.existsSync(absolute) ? fs.readFileSync(absolute, 'utf8') : '';
  if (text.trim() === '')
    throw new Error(`state contract reads a missing or empty file: ${relativePath}`);
  return text;
};

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx']);
const CONNECTIVITY_STORE = 'src/features/connectivity/stores/use-connectivity-store.ts';
const OUTLET_STORE = 'src/features/notification-outlet/stores/use-notification-outlet-store.ts';
const SESSION_STATE = 'src/features/session/hooks/use-session-state.ts';
const SESSION_STORE = 'src/features/session/stores/session-store.ts';
const SESSION_TOKEN_HOOK = 'src/features/session/hooks/use-session-token.ts';
const SESSION_FILES = [SESSION_STATE, SESSION_STORE, SESSION_TOKEN_HOOK];
const RETIRED_FILES = [
  'src/lib/state',
  'src/features/connectivity/stores/connectivity-state-var.ts',
];

const walkSource = (dir: string, acc: string[] = []): string[] => {
  for (const entry of fs.readdirSync(path.join(repoRoot, dir))) {
    const relative = path.posix.join(dir, entry);
    if (fs.statSync(path.join(repoRoot, relative)).isDirectory()) walkSource(relative, acc);
    else if (SOURCE_EXTENSIONS.has(path.extname(entry))) acc.push(relative);
  }
  return acc;
};

const sourceFilesMatching = (pattern: RegExp): string[] =>
  walkSource('src').filter((file) => pattern.test(readFile(file)));

new PlatformBoundGroupSuite('state-architecture-contract').describe();

describe('frontend state architecture contract (issues #110, #334, ADR-002)', () => {
  it('takes zustand from the host as a peer and pins it for its own tests', () => {
    const manifest = JSON.parse(readFile('package.json')) as Record<string, unknown>;
    const peers = (manifest.peerDependencies ?? {}) as Record<string, string>;
    const dependencies = (manifest.dependencies ?? {}) as Record<string, string>;
    const devDependencies = (manifest.devDependencies ?? {}) as Record<string, string>;

    expect(peers.zustand).toBe('^5.1.0');
    expect(devDependencies.zustand).toBe(peers.zustand);
    expect(Object.keys(dependencies)).not.toContain('zustand');
  });

  it('imports zustand only from its root specifier, so no middleware subpath can appear', () => {
    const importers = sourceFilesMatching(/from\s+['"]zustand['"]/);

    expect(importers).toEqual(
      expect.arrayContaining([CONNECTIVITY_STORE, OUTLET_STORE, SESSION_STATE])
    );
    expect(sourceFilesMatching(/['"]zustand\//)).toEqual([]);
  });

  it('creates every store with create<State>() and no middleware', () => {
    expect(readExisting(CONNECTIVITY_STORE)).toContain('create<ConnectivityState>()(');
    expect(readExisting(OUTLET_STORE)).toContain('create<NotificationOutletState>()(');
    expect(readExisting(SESSION_STATE)).toContain('create<SessionState>()(');
  });

  it('reads only session files that exist and are non-empty (Story 2.14)', () => {
    expect(SESSION_FILES.map((file) => readExisting(file).length > 0)).toEqual([true, true, true]);
  });

  it('names a session file it reads that is missing (must-fail)', () => {
    expect(() => readExisting('src/features/session/stores/missing-session-store.ts')).toThrow(
      'state contract reads a missing or empty file: ' +
        'src/features/session/stores/missing-session-store.ts'
    );
  });

  it('keeps the session slice in the session store', () => {
    const sessionState = readExisting('src/features/session/types/session-state.ts');

    ['token', 'refreshToken', 'email'].forEach((field) => {
      expect(sessionState).toContain(`readonly ${field}:`);
    });
    expect(readExisting(SESSION_STORE)).toContain('public establish(grant: SessionGrant): void');
    expect(readExisting(SESSION_TOKEN_HOOK)).toContain('useSessionState(');
  });

  it('subscribes React to a store nowhere in src, since zustand owns the bridge', () => {
    expect(sourceFilesMatching(/useSyncExternalStore/)).toEqual([]);
  });

  it('deletes the reactive-var primitive and every name that used it', () => {
    RETIRED_FILES.forEach((retired) => {
      expect(fs.existsSync(path.join(repoRoot, retired))).toBe(false);
    });
    expect(
      sourceFilesMatching(/ReactiveVarFactory|useReactiveVar|AuthStateVar|ConnectivityStateVar/)
    ).toEqual([]);
  });

  it('drops the reactive-var suffixes from the class-naming policy', () => {
    const policy = readFile('config/class-naming-policy.js');

    expect(policy).not.toContain("suffix: 'Var'");
    expect(policy).not.toContain("suffix: 'State'");
  });

  it('keeps the useSyncExternalStore ban in the ESLint config and spreads it', () => {
    const eslintConfig = readFile('eslint.config.mjs');

    expect(eslintConfig).toContain('const clientStateSelectors = [');
    expect(eslintConfig).toContain('ImportSpecifier[imported.name="useSyncExternalStore"]');
    expect(eslintConfig).toContain('[computed=false][property.name="useSyncExternalStore"]');
    expect(eslintConfig).toContain('...clientStateSelectors,');
  });
});
