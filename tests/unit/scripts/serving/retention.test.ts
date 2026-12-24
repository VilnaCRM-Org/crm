/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */
import { parseManifest, planRetention } from '@scripts/ci/serving/retention.mjs';

type Entry = ReturnType<typeof parseManifest>[number];

const DAY = 86_400_000;
const NOW = '2026-12-23T12:00:00.000Z';
const at = (days: number): string => new Date(Date.parse(NOW) + days * DAY).toISOString();

const entry = (release: string, overrides: Partial<Entry> = {}): Entry => ({
  release,
  releaseDate: at(-60),
  endOfService: null,
  abortedBeforeUserWeight: false,
  chunkIndex: [`/static/js/${release}.js`],
  ...overrides,
});

const plan = (
  previous: Entry[],
  overrides: Partial<Parameters<typeof planRetention>[0]> = {}
): ReturnType<typeof planRetention> =>
  planRetention({
    current: { release: 'new', releaseDate: NOW, chunkIndex: ['/static/js/new.js'] },
    previous,
    predecessorDigest: 'sha256:abc',
    now: NOW,
    ...overrides,
  });

const kept = (previous: Entry[], overrides = {}): string[] =>
  plan(previous, overrides).manifest.entries.map(({ release }) => release);

describe('planRetention (issue #417)', () => {
  it('starts a manifest with the current release alone', () => {
    const { manifest, expired } = plan([], { predecessorDigest: null });

    expect(manifest).toEqual({
      schema: 1,
      predecessorDigest: null,
      entries: [entry('new', { releaseDate: NOW })],
    });
    expect(expired).toEqual([]);
  });

  it('closes a replaced release a week after the first build that sees it replaced', () => {
    const { manifest } = plan([entry('a'), entry('b')]);

    expect(manifest.entries.map(({ endOfService }) => endOfService)).toEqual([at(7), null, null]);
  });

  it('drops a release once fourteen days passed since its end, and names it', () => {
    const old = entry('old', { endOfService: at(-15) });
    const recent = entry('recent', { endOfService: at(-14) });
    const { manifest, expired } = plan([
      old,
      recent,
      entry('a', { endOfService: at(-3) }),
      entry('b'),
    ]);

    expect(manifest.entries.map(({ release }) => release)).toEqual(['recent', 'a', 'b', 'new']);
    expect(expired).toEqual(['old']);
  });

  it('keeps the two releases that served last, whatever their age', () => {
    const previous = [
      entry('a', { endOfService: at(-90) }),
      entry('b', { endOfService: at(-60) }),
      entry('c'),
    ];

    expect(kept(previous)).toEqual(['b', 'c', 'new']);
  });

  it('does not count an aborted release as one of the two', () => {
    const previous = [
      entry('a', { endOfService: at(-90) }),
      entry('b', { endOfService: at(-60) }),
      entry('c'),
    ];

    expect(kept(previous, { aborted: true })).toEqual(['a', 'b', 'c', 'new']);
  });

  it('refuses to mark a release as aborted that does not exist or has ended', () => {
    const message = 'the predecessor manifest has no open entry to mark as aborted';

    expect(() => plan([], { aborted: true })).toThrow(message);
    expect(() => plan([entry('a', { endOfService: at(-1) })], { aborted: true })).toThrow(message);
  });

  it('keeps the release that production serves beside the two, and reopens it', () => {
    const previous = [
      entry('served', { endOfService: at(-90) }),
      entry('b', { endOfService: at(-60) }),
      entry('c'),
    ];
    const { manifest } = plan(previous, { servingRelease: 'served' });

    expect(manifest.entries.map(({ release }) => release)).toEqual(['served', 'b', 'c', 'new']);
    expect(manifest.entries[0]?.endOfService).toBeNull();
  });

  it('refuses to add a release twice', () => {
    expect(() => plan([entry('new')])).toThrow('release new is already in the predecessor');
  });
});

const OUTSIDE = [
  '/index.html',
  '/static/../index.html',
  '/static/js/../../index.html',
  '/static/js/.hidden.js',
  'static/js/a.js',
];

describe('parseManifest (issue #417)', () => {
  const manifest = (entries: unknown): unknown => ({ schema: 1, entries });

  it('returns sorted, distinct files', () => {
    const files = ['/static/js/b.js', '/static/js/a.js', '/static/js/b.js'];

    expect(parseManifest(manifest([entry('a', { chunkIndex: files })]))[0]?.chunkIndex).toEqual([
      '/static/js/a.js',
      '/static/js/b.js',
    ]);
  });

  it.each<[string, unknown, string]>([
    ['another schema', { schema: 2, entries: [entry('a')] }, 'must have schema 1'],
    ['a list', [], 'must have schema 1'],
    ['no entries', manifest([]), 'has no entries'],
    ['a release twice', manifest([entry('a'), entry('a')]), 'holds a release twice'],
    ['an entry that is no object', manifest([null]), 'entries[0] must be an object'],
    ['an entry without a name', manifest([entry('')]), 'release must be a non-empty string'],
    ['a bad date', manifest([entry('a', { releaseDate: 'today' })]), 'releaseDate is not a date'],
    ['a bad end', manifest([entry('a', { endOfService: 'soon' })]), 'endOfService is not a date'],
    [
      'a missing abort mark',
      manifest([{ ...entry('a'), abortedBeforeUserWeight: undefined }]),
      'abortedBeforeUserWeight must be a boolean',
    ],
    ...OUTSIDE.map((file): [string, unknown, string] => [
      `the file ${file}`,
      manifest([entry('a', { chunkIndex: [file] })]),
      'chunkIndex must list paths below /static/',
    ]),
  ])('refuses %s', (_label, value, message) => {
    expect(() => parseManifest(value)).toThrow(message);
  });
});
