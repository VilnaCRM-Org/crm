// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import fs from 'fs';
import path from 'path';

import PlatformBoundPathGuard from '@tests/unit/utils/platform-bound-path-guard';

const projectRoot = path.resolve(__dirname, '..', '..', '..');

new PlatformBoundPathGuard(projectRoot).verify('state-architecture-contract');

const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');

const readExisting = (relativePath: string): string => {
  const absolute = path.join(projectRoot, relativePath);
  const text = fs.existsSync(absolute) ? fs.readFileSync(absolute, 'utf8') : '';
  if (text.trim() === '')
    throw new Error(`state contract reads a missing or empty file: ${relativePath}`);
  return text;
};

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx']);
const AUTH_STORE = 'src/modules/user/features/auth/stores/use-auth-store.ts';
const CONNECTIVITY_STORE = 'src/platform/features/connectivity/stores/use-connectivity-store.ts';
const SESSION_STATE = 'src/platform/features/session/hooks/use-session-state.ts';
const SESSION_STORE = 'src/platform/features/session/stores/session-store.ts';
const SESSION_TOKEN_HOOK = 'src/platform/features/session/hooks/use-session-token.ts';
const SESSION_FILES = [SESSION_STATE, SESSION_STORE, SESSION_TOKEN_HOOK];
const RETIRED_FILES = [
  'src/lib/state',
  'src/modules/user/features/auth/stores/auth-var.ts',
  'src/platform/features/connectivity/stores/connectivity-state-var.ts',
];
const ADR = 'docs/adr/002-zustand-over-redux.md';
const GUIDE = 'docs/state-architecture.md';
const CONTRIBUTOR_DOCS = ['CLAUDE.md', 'AGENTS.md', '.github/copilot-instructions.md'];

function walkSource(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(path.join(projectRoot, dir))) {
    const relative = path.join(dir, entry);
    if (fs.statSync(path.join(projectRoot, relative)).isDirectory()) walkSource(relative, acc);
    else if (SOURCE_EXTENSIONS.has(path.extname(entry))) acc.push(relative);
  }
  return acc;
}

const sourceFilesMatching = (pattern: RegExp): string[] =>
  walkSource('src').filter((file) => pattern.test(readFile(file)));

describe('frontend state architecture contract (issues #110, #334, ADR-002)', () => {
  it('declares zustand as a production dependency and locks it', () => {
    const manifest = JSON.parse(readFile('package.json')) as Record<string, unknown>;
    const dependencies = manifest.dependencies as Record<string, string>;
    const devDependencies = (manifest.devDependencies ?? {}) as Record<string, string>;

    expect(dependencies.zustand).toBe('^5.1.0');
    expect(Object.keys(devDependencies)).not.toContain('zustand');
    expect(readFile('bun.lock')).toContain('"zustand": ["zustand@5.1.0"');
  });

  it('imports zustand only from its root specifier, so no middleware subpath can appear', () => {
    const importers = sourceFilesMatching(/from\s+['"]zustand['"]/);

    expect(importers).toEqual(
      expect.arrayContaining([AUTH_STORE, CONNECTIVITY_STORE, SESSION_STATE])
    );
    expect(sourceFilesMatching(/['"]zustand\//)).toEqual([]);
  });

  it('creates every store with create<State>() and no middleware', () => {
    expect(readFile(AUTH_STORE)).toContain('create<AuthState>()(');
    expect(readFile(CONNECTIVITY_STORE)).toContain('create<ConnectivityState>()(');
    expect(readExisting(SESSION_STATE)).toContain('create<SessionState>()(');
  });

  it('reads only platform session files that exist and are non-empty (Story 2.14)', () => {
    expect(SESSION_FILES.map((file) => readExisting(file).length > 0)).toEqual([true, true, true]);
  });

  it('names a platform session file it reads that is missing (must-fail)', () => {
    expect(() =>
      readExisting('src/platform/features/session/stores/missing-session-store.ts')
    ).toThrow(
      'state contract reads a missing or empty file: ' +
        'src/platform/features/session/stores/missing-session-store.ts'
    );
  });

  it('keeps the session slice in the platform session store, not in the auth store', () => {
    const sessionState = readExisting('src/platform/features/session/types/session-state.ts');
    const authState = readFile('src/modules/user/features/auth/types/auth-store.ts');

    ['token', 'refreshToken', 'email'].forEach((field) => {
      expect(sessionState).toContain(`readonly ${field}:`);
      expect(authState).not.toMatch(new RegExp(`^\\s+${field}:`, 'm'));
    });
    expect(readExisting(SESSION_STORE)).toContain('public establish(grant: SessionGrant): void');
    expect(readExisting(SESSION_TOKEN_HOOK)).toContain('useSessionState(');
  });

  it('subscribes React to a store nowhere in src, since zustand owns the bridge', () => {
    expect(sourceFilesMatching(/useSyncExternalStore/)).toEqual([]);
  });

  it('deletes the reactive-var primitive and every name that used it', () => {
    RETIRED_FILES.forEach((retired) => {
      expect(fs.existsSync(path.join(projectRoot, retired))).toBe(false);
    });
    expect(
      sourceFilesMatching(/ReactiveVarFactory|useReactiveVar|AuthStateVar|ConnectivityStateVar/)
    ).toEqual([]);
  });

  it('records Zustand in an approved ADR-002, indexed, with the retired records gone', () => {
    const adr = readFile(ADR);
    const index = readFile('docs/adr/README.md');

    expect(adr).toMatch(/^- Status: Approved$/m);
    expect(adr).toContain('## Current rules');
    expect(index).toContain('./002-zustand-over-redux.md');
    ['008-frontend-state-architecture.md', '023-zustand-client-state.md'].forEach((retired) => {
      expect(fs.existsSync(path.join(projectRoot, 'docs/adr', retired))).toBe(false);
      expect(index).not.toContain(retired);
    });
  });

  it('defines exactly the three state categories in the ADR and the guide', () => {
    const adr = readFile(ADR);
    const guide = readFile(GUIDE);

    for (const category of ['Server state', 'Client/UI state', 'Session state']) {
      expect(adr).toContain(`**${category}**`);
      expect(guide).toContain(category);
    }
    expect(adr).toContain('useAuthStore');
    expect(adr).toContain('AUTH_TOKENS.AuthStore');
    expect(adr).toContain('persist');
  });

  it('points every contributor guide at the Zustand stores, never at the reactive var', () => {
    for (const doc of [...CONTRIBUTOR_DOCS, GUIDE, '.claude/skills/AI-AGENT-GUIDE.md']) {
      const text = readFile(doc);

      expect(text).not.toMatch(/useReactiveVar/);
      expect(text).not.toMatch(/AuthStateVar/);
      expect(text).not.toMatch(/ReactiveVarFactory/);
    }
    expect(readFile('CLAUDE.md')).toContain('useAuthStore');
    expect(readFile('AGENTS.md')).toContain('useAuthStore');
    expect(readFile('.claude/react-sdlc.yml')).toMatch(/^\s+state: zustand$/m);
  });

  it('documents the store, a selector, a patch and the reset helper in the guide', () => {
    const guide = readFile(GUIDE);
    const ciSectionStart = guide.indexOf('## What fails CI');

    expect(guide).toContain('create<ContactFilter>()(');
    expect(guide).toContain('useContactFilterStore((filter');
    expect(guide).toContain('ContactFilterPatch');
    expect(guide).toContain('resetClientStores()');
    expect(ciSectionStart).toBeGreaterThanOrEqual(0);
    expect(guide.slice(ciSectionStart)).not.toContain("from 'zustand'");
  });

  it('drops the reactive-var suffixes from the class-naming policy', () => {
    const policy = readFile('config/class-naming-policy.js');

    expect(policy).not.toContain("suffix: 'Var'");
    expect(policy).not.toContain("suffix: 'State'");
  });

  it('names the gates in the guide so a reader can map a failure to its rule', () => {
    const guide = readFile(GUIDE);
    const eslintConfig = readFile('eslint.config.mjs');
    const depcruise = readFile('.dependency-cruiser.js');

    expect(guide).toContain('clientStateSelectors');
    expect(eslintConfig).toContain('const clientStateSelectors = [');
    for (const rule of ['no-apollo-client-outside-data-layer', 'no-shared-ui-to-http-client']) {
      expect(guide).toContain(rule);
      expect(depcruise).toContain(`name: '${rule}'`);
    }
  });
});
