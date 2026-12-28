/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */
import { buildServingConfig } from '@scripts/ci/serving/serving-config.mjs';

import { CSP_HEADER, loadPolicy } from '../../../../scripts/security-headers';

type Input = Parameters<typeof buildServingConfig>[0];

const input = (overrides: Partial<Input> = {}): Input => ({
  policy: {
    root: '/srv/crm/site',
    port: 8080,
    noStore: ['/runtime-config.js'],
    shellRoutes: ['/sign-in', '/auth/callback/*'],
  },
  headers: loadPolicy(),
  files: ['/index.html', '/static/js/b.0123.js', '/static/js/a.4567.js'],
  ...overrides,
});

const rulesOf = (config: string): { source: string; body: string }[] =>
  config
    .split('[[advanced.headers]]\n')
    .slice(1)
    .map((block) => {
      const [first = '', , ...body] = block.split('\n');
      return {
        source: JSON.parse(first.replace('source = ', '')) as string,
        body: body.join('\n'),
      };
    });

describe('buildServingConfig (issue #417)', () => {
  it('rewrites each route with and without a trailing slash to the app shell', () => {
    const config = buildServingConfig(input());
    const sources = [...config.matchAll(/\[\[advanced\.rewrites\]\]\nsource = (".+")/g)].map(
      ([, source]) => JSON.parse(source ?? '""') as string
    );

    expect(sources).toEqual(['/sign-in', '/sign-in/', '/auth/callback/*', '/auth/callback/*/']);
    expect(config.match(/destination = "\/index\.html"/g)).toHaveLength(4);
  });

  it('lets nothing of a request reach the log', () => {
    const config = buildServingConfig(input());

    expect(config).toContain(
      [
        'log-level = "error"',
        'log-remote-address = false',
        'log-x-real-ip = false',
        'log-forwarded-for = false',
      ].join('\n')
    );
  });

  it('answers an unknown address with the shell and its real status', () => {
    const config = buildServingConfig(input());

    expect(config).toContain('page404 = "/srv/crm/site/index.html"');
    expect(config).not.toContain('page-fallback');
  });

  it('keeps the exact hashed files for a year and stores nothing else below /static/', () => {
    const rules = rulesOf(buildServingConfig(input()));

    expect(rules.map(({ source }) => source)).toEqual([
      '**',
      '/site.webmanifest',
      '/runtime-config.js',
      '/static/**',
      '{/static/js/a.4567.js,/static/js/b.0123.js}',
    ]);
    expect(rules[2]?.body).toContain('Cache-Control = "no-store"');
    expect(rules[3]?.body).toContain('Cache-Control = "no-store"');
    expect(rules[4]?.body).toContain('Cache-Control = "public, max-age=31536000, immutable"');
  });

  it('sends the shared header baseline and leaves the CSP to the route', () => {
    const headers = loadPolicy();
    const [everything] = rulesOf(buildServingConfig(input()));

    for (const { key, value } of [...headers.response.headers, ...headers.document.headers]) {
      expect(everything?.body).toContain(`${key} = ${JSON.stringify(value)}`);
    }
    expect(everything?.body).toContain('Cache-Control = "no-cache"');
    expect(buildServingConfig(input())).not.toContain(CSP_HEADER);

    headers.document.headers.push({ key: 'content-security-policy', value: "default-src 'self'" });
    expect(() => buildServingConfig(input({ headers }))).toThrow(
      'serving-config: Content-Security-Policy belongs to the route of the environment'
    );
  });

  it.each(['/static/js/{a}.js', '/static/js/a,b.js', '/static/js/*.js', '/static/js/a"b.js'])(
    'refuses %s, which would mean something else in a rule',
    (file) => {
      expect(() => buildServingConfig(input({ files: [file] }))).toThrow('is not a plain path');
    }
  );

  it('refuses a bundle without hashed files and a policy without a cache rule', () => {
    expect(() => buildServingConfig(input({ files: ['/index.html'] }))).toThrow(
      'serving-config: no file below /static/'
    );
    expect(() =>
      buildServingConfig(input({ headers: { ...loadPolicy(), cacheControl: [] } }))
    ).toThrow('config/security-headers.json has no cacheControl for /index.html');
  });
});
