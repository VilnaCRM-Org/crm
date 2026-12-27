/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */

import { createHash } from 'crypto';
import fs from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { brotliDecompressSync, gunzipSync } from 'zlib';

import { buildServedRoot } from '@scripts/ci/serving/served-root.mjs';

import { loadPolicy } from '../../../../scripts/security-headers';

type Input = Parameters<typeof buildServedRoot>[0];

const COMMIT = 'a'.repeat(40);
const NEXT_COMMIT = 'b'.repeat(40);
const DIGEST = `sha256:${'c'.repeat(64)}`;
const SHELL = [
  '<!doctype html><html lang="uk"><head>',
  '<script id="app-runtime-config" type="application/json">{ "flags": {} }</script>',
  '<script defer src="/runtime-config.js"></script>',
  '<script defer src="/static/js/index.0123.js"></script>',
  `</head><body><div id="root"></div>${'<!-- text -->'.repeat(40)}</body></html>`,
].join('');
const BUNDLE = {
  'index.html': SHELL,
  'runtime-config.js': '/* placeholder */',
  'favicon.ico': 'icon',
  'static/js/index.0123.js': 'console.log("index");'.repeat(40),
};

const root = fs.mkdtempSync(path.join(tmpdir(), 'served-root-'));
let count = 0;

const directory = (files: Record<string, string> = {}): string => {
  count += 1;
  const dir = path.join(root, String(count));
  fs.mkdirSync(dir);
  for (const [name, contents] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), contents);
  }
  return dir;
};

const input = (overrides: Partial<Input> = {}): Input => ({
  dist: directory(BUNDLE),
  predecessor: directory(),
  output: path.join(directory(), 'srv/crm'),
  serverConfig: path.join(directory(), 'etc/server.toml'),
  policy: {
    root: '/srv/crm/site',
    port: 8080,
    requiredRuntimeConfig: ['apiBaseUrl', 'graphqlUrl'],
    noStore: ['/runtime-config.js', '/version.json'],
    shellRoutes: ['/sign-in'],
  },
  headers: loadPolicy(),
  version: '1.2.3',
  commit: COMMIT,
  date: '2026-12-23T12:00:00.000Z',
  predecessorDigest: '',
  predecessorAborted: false,
  servingRelease: '',
  ...overrides,
});

const site = (built: Input, file: string): Buffer =>
  fs.readFileSync(path.join(built.output, 'site', file));

describe('buildServedRoot (issue #417)', () => {
  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('serves the bundle without the placeholder of the runtime configuration', () => {
    const built = input();
    const { files, retained } = buildServedRoot(built);

    expect(files).toEqual([
      '/favicon.ico',
      '/index.html',
      '/static/js/index.0123.js',
      '/version.json',
    ]);
    expect(retained).toBe(0);
    expect(site(built, 'favicon.ico').toString()).toBe('icon');
    expect(JSON.parse(site(built, 'version.json').toString())).toEqual({
      version: '1.2.3',
      commit: COMMIT,
      builtAt: '2026-12-23T12:00:00.000Z',
      indexSha256: createHash('sha256').update(site(built, 'index.html')).digest('hex'),
    });
  });

  it('makes the shell name the settings that the app cannot start without', () => {
    const built = input();
    buildServedRoot(built);

    expect(site(built, 'index.html').toString()).toContain(
      '<script data-required="apiBaseUrl graphqlUrl" id="app-runtime-config"'
    );
  });

  it('writes copies that hold the served bytes, and none that is larger or not text', () => {
    const built = input();
    buildServedRoot(built);

    for (const file of ['index.html', 'static/js/index.0123.js']) {
      expect(brotliDecompressSync(site(built, `${file}.br`))).toEqual(site(built, file));
      expect(gunzipSync(site(built, `${file}.gz`))).toEqual(site(built, file));
    }
    expect(fs.readdirSync(path.join(built.output, 'site')).sort()).not.toContain('favicon.ico.br');
  });

  it('lets another user read every file and change none', () => {
    const built = input();
    buildServedRoot(built);
    const mode = (file: string): number => fs.statSync(path.join(built.output, file)).mode & 0o777;

    expect(mode('site/static')).toBe(0o755);
    expect(mode('site/index.html')).toBe(0o644);
    expect(mode('retention-manifest.json')).toBe(0o644);
    expect(fs.statSync(built.serverConfig).mode & 0o777).toBe(0o644);
  });

  it('carries the hashed files of the previous release and marks them cacheable', () => {
    const first = input();
    buildServedRoot(first);
    const predecessor = directory();
    fs.cpSync(first.output, path.join(predecessor, 'srv/crm'), { recursive: true });
    const second = input({
      dist: directory({
        ...BUNDLE,
        'static/js/index.0123.js': '',
        'static/js/index.4567.js': 'console.log("next");',
      }),
      commit: NEXT_COMMIT,
      date: '2026-12-24T12:00:00.000Z',
      predecessor,
      predecessorDigest: DIGEST,
    });
    fs.rmSync(path.join(second.dist, 'static/js/index.0123.js'));

    expect(buildServedRoot(second)).toMatchObject({ retained: 1, warnings: [] });
    expect(site(second, 'static/js/index.0123.js')).toEqual(site(first, 'static/js/index.0123.js'));
    expect(fs.readFileSync(second.serverConfig, 'utf8')).toContain(
      'source = "{/static/js/index.0123.js,/static/js/index.4567.js}"'
    );
    expect(
      JSON.parse(fs.readFileSync(path.join(second.output, 'retention-manifest.json'), 'utf8'))
    ).toMatchObject({ predecessorDigest: DIGEST, entries: [{ release: COMMIT }, {}] });
  });

  it('warns when the predecessor does not hold the release that prod serves', () => {
    expect(buildServedRoot(input({ servingRelease: COMMIT })).warnings).toEqual([]);
    expect(buildServedRoot(input({ servingRelease: NEXT_COMMIT })).warnings).toEqual([
      `prod serves ${NEXT_COMMIT}, whose files the predecessor image does not hold: an open page ` +
        'of that release can miss a script once this image serves',
    ]);
  });

  it.each<[string, (file: string) => void, string]>([
    ['is not there', (): void => undefined, 'but does not hold it'],
    ['is a directory', (file): void => void fs.mkdirSync(file), 'but does not hold it'],
    [
      'is a link',
      (file): void => fs.symlinkSync('/etc/hostname', file),
      '/static/js/index.0123.js is neither a file nor a directory',
    ],
    [
      'is below a linked folder',
      (file): void => {
        const linked = path.dirname(file);
        fs.rmSync(linked, { recursive: true });
        fs.symlinkSync(directory({ 'index.0123.js': 'from elsewhere' }), linked);
      },
      '/static/js is neither a file nor a directory',
    ],
  ])('stops when a file that the previous release lists %s', (_, replace, problem) => {
    const first = input();
    buildServedRoot(first);
    const predecessor = directory();
    fs.cpSync(first.output, path.join(predecessor, 'srv/crm'), { recursive: true });
    const retained = path.join(predecessor, 'srv/crm/site/static/js/index.0123.js');
    fs.rmSync(retained);
    replace(retained);
    const dist = directory({ ...BUNDLE, 'static/js/index.4567.js': 'next' });
    fs.rmSync(path.join(dist, 'static/js/index.0123.js'));

    expect(() =>
      buildServedRoot(input({ dist, commit: NEXT_COMMIT, predecessor, predecessorDigest: DIGEST }))
    ).toThrow(problem);
  });

  it.each<[string, () => Partial<Input>, string]>([
    [
      'a digest without an image',
      (): Partial<Input> => ({ predecessorDigest: DIGEST }),
      'PREDECESSOR_DIGEST is set, but no predecessor image is supplied',
    ],
    [
      'an image without a digest',
      (): Partial<Input> => ({ predecessor: directory({ 'etc/hosts': '' }) }),
      'PREDECESSOR_DIGEST must be the sha256 digest',
    ],
    [
      'an image without a manifest',
      (): Partial<Input> => ({
        predecessor: directory({ 'etc/hosts': '' }),
        predecessorDigest: DIGEST,
      }),
      'the predecessor image has no retention manifest',
    ],
    ['a short commit', (): Partial<Input> => ({ commit: 'abc123' }), 'COMMIT_SHA must be'],
    ['an existing output', (): Partial<Input> => ({ output: directory() }), 'exists already'],
    ...['static/js/index.0123.js.map', 'static/js/index.0123.js.br', '.env'].map(
      (file): [string, () => Partial<Input>, string] => [
        `the file ${file}`,
        (): Partial<Input> => ({ dist: directory({ ...BUNDLE, [file]: '' }) }),
        'must not be in the bundle',
      ]
    ),
    [
      'a shell without the block',
      (): Partial<Input> => ({
        dist: directory({ ...BUNDLE, 'index.html': '<script src="/runtime-config.js"></script>' }),
      }),
      'must hold exactly one #app-runtime-config block',
    ],
    [
      'a shell that never loads the mounted script',
      (): Partial<Input> => ({
        dist: directory({ ...BUNDLE, 'index.html': SHELL.replace('/runtime-config.js', '/x.js') }),
      }),
      'does not load /runtime-config.js',
    ],
  ])('refuses %s', (_label, overrides, message) => {
    expect(() => buildServedRoot(input(overrides()))).toThrow(message);
  });

  it('tells two builds without a commit apart by their shell', () => {
    const release = (dist: Record<string, string>): string => {
      const built = input({ dist: directory(dist), commit: 'unknown' });
      buildServedRoot(built);
      const manifest = JSON.parse(
        fs.readFileSync(path.join(built.output, 'retention-manifest.json'), 'utf8')
      ) as { entries: { release: string }[] };
      return manifest.entries[0]?.release ?? '';
    };

    expect(release(BUNDLE)).toMatch(/^unknown-[0-9a-f]{16}$/);
    expect(release(BUNDLE)).not.toBe(release({ ...BUNDLE, 'index.html': `${SHELL}\n` }));
  });
});
