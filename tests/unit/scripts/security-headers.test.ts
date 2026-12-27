import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { buildHttpUrl } from '@tests/builders';

import {
  loadBuildEnv,
  renderServeJson as composeServeJson,
} from '../../../scripts/generate-serve-config';
import * as headerRenderer from '../../../scripts/render-security-headers';
import {
  CSP_HEADER,
  HARNESS_PROFILE,
  assertBaselineFloors,
  assertRuntimeOrigins,
  buildCsp,
  committedConnectSrc,
  committedImgSrc,
  extendRuntimeConnectSrc,
  extendRuntimeImgSrc,
  isLoopbackOrigin,
  loadPolicy,
  originOf,
  originsFromEnv,
  parseCsp,
  renderServeConfig as composeServeConfig,
  serializeCsp,
} from '../../../scripts/security-headers';

type Policy = ReturnType<typeof loadPolicy>;

const projectRoot = resolve(__dirname, '../../..');

const clonePolicy = (): Policy => JSON.parse(JSON.stringify(loadPolicy())) as Policy;

type HeaderRules = { headers: Array<{ headers: Array<{ key: string; value: string }> }> };

const cspOf = (serveConfig: HeaderRules): string =>
  serveConfig.headers.flatMap((rule) => rule.headers).find((header) => header.key === CSP_HEADER)
    ?.value ?? '';

describe('scripts/security-headers.js (issue #113)', () => {
  describe('originOf', () => {
    it('reduces an http(s) URL to its origin', () => {
      const url = buildHttpUrl();

      expect(originOf(`${url}/api/users?x=1`)).toBe(new URL(url).origin);
    });

    it.each(['', '   ', undefined, 'not a url', 'ftp://files.example/api', 'mailto:a@b.c'])(
      'returns null for %p',
      (raw) => {
        expect(originOf(raw)).toBeNull();
      }
    );
  });

  describe('originsFromEnv', () => {
    it('collects distinct origins in variable order and skips empty values', () => {
      const env = {
        A: 'https://api.example/v1',
        B: '',
        C: 'https://api.example/other',
        D: 'https://graphql.example/graphql',
      };

      expect(originsFromEnv(['A', 'B', 'C', 'D', 'E'], env)).toEqual([
        'https://api.example',
        'https://graphql.example',
      ]);
    });

    it('refuses a non-empty value that is not an absolute http(s) URL', () => {
      expect(() =>
        originsFromEnv(['APP_CONFIG_API_BASE_URL'], { APP_CONFIG_API_BASE_URL: 'nope' })
      ).toThrow('APP_CONFIG_API_BASE_URL must be an absolute http or https URL, got "nope".');
    });
  });

  describe('isLoopbackOrigin', () => {
    it.each([
      'http://localhost:8080',
      'http://localhost.',
      'http://api.vilnacrm.localhost',
      'http://127.0.0.1',
      'http://127.8.9.10:3000',
      'http://0.0.0.0:3000',
      'http://[::1]:3000',
      'http://[::]:3000',
      'http://[::ffff:127.0.0.1]:3000',
    ])('recognizes %s', (origin) => {
      expect(isLoopbackOrigin(origin)).toBe(true);
    });

    it.each([
      'https://api.vilnacrm.example',
      'https://localhost.vilnacrm.example',
      'https://mylocalhost',
      'https://127.0.0.1.example',
      'https://10.0.0.1',
      'https://[2001:db8::1]',
    ])('leaves %s alone', (origin) => {
      expect(isLoopbackOrigin(origin)).toBe(false);
    });
  });

  describe('assertRuntimeOrigins', () => {
    it.each([
      'APP_CONFIG_API_BASE_URL',
      'APP_CONFIG_GRAPHQL_URL',
      'APP_CONFIG_NOTIFICATION_EVENTS_URL',
      'APP_CONFIG_FLAGS_ENDPOINT',
      'APP_CONFIG_AVATAR_ORIGIN',
    ])('names %s when it points a production browser at its own machine', (variable) => {
      const env = { [variable]: 'http://localhost:4000/graphql' };

      expect(() => assertRuntimeOrigins(clonePolicy(), env, 'production')).toThrow(
        `${variable} must not be a loopback address, got "http://localhost:4000/graphql".`
      );
      expect(() => assertRuntimeOrigins(clonePolicy(), env, HARNESS_PROFILE)).not.toThrow();
    });

    it('accepts public origins and unset settings', () => {
      const env = { APP_CONFIG_API_BASE_URL: 'https://api.example', APP_CONFIG_GRAPHQL_URL: '' };

      expect(() => assertRuntimeOrigins(clonePolicy(), env, 'production')).not.toThrow();
    });

    it('refuses an unknown profile', () => {
      expect(() => assertRuntimeOrigins(clonePolicy(), {}, 'test')).toThrow(
        'the header profile must be production or harness, got "test".'
      );
    });
  });

  describe('CSP serialization', () => {
    it('round-trips a policy through serialize and parse', () => {
      const directives = clonePolicy().contentSecurityPolicy.directives;

      expect(parseCsp(serializeCsp(directives))).toEqual(directives);
    });

    it('rejects a repeated directive instead of letting the last one win', () => {
      expect(() => parseCsp("script-src 'unsafe-inline'; script-src 'self'")).toThrow(
        'repeats the script-src directive; browsers enforce only the first one.'
      );
    });

    it('normalizes directive names to lowercase so a case variant cannot hide a duplicate', () => {
      expect(parseCsp("Script-Src 'self'")).toEqual({ 'script-src': ["'self'"] });
      expect(() => parseCsp("script-src 'self'; SCRIPT-SRC 'unsafe-eval'")).toThrow(
        'repeats the script-src directive'
      );
    });

    it('appends extra connect-src origins once and leaves every other directive untouched', () => {
      const policy = clonePolicy();
      const csp = parseCsp(buildCsp(policy, ['https://api.example', 'https://api.example']));

      expect(csp['connect-src']).toEqual(["'self'", 'https://api.example']);
      expect(csp['script-src']).toEqual(policy.contentSecurityPolicy.directives['script-src']);
      expect(csp['frame-ancestors']).toEqual(["'none'"]);
      expect(csp['img-src']).toEqual(["'self'", 'data:']);
    });

    it('appends extra img-src origins once, apart from connect-src', () => {
      const csp = parseCsp(
        buildCsp(clonePolicy(), [], ['https://cdn.example', 'https://cdn.example'])
      );

      expect(csp['img-src']).toEqual(["'self'", 'data:', 'https://cdn.example']);
      expect(csp['connect-src']).toEqual(["'self'"]);
    });
  });

  describe('composeServeConfig (renderServeConfig)', () => {
    it('derives connect-src from the build-time env and keeps unrelated serve keys', () => {
      const policy = clonePolicy();
      const rendered = composeServeConfig(
        policy,
        {
          REACT_APP_MOCKOON_URL: 'http://localhost:8080',
          REACT_APP_GRAPHQL_URL: 'http://localhost:4000/graphql',
        },
        { existing: { cleanUrls: false }, profile: HARNESS_PROFILE }
      );

      expect(rendered.cleanUrls).toBe(false);
      expect(parseCsp(cspOf(rendered))['connect-src']).toEqual([
        "'self'",
        'http://localhost:8080',
        'http://localhost:4000',
      ]);
      expect(parseCsp(cspOf(rendered))['img-src']).toEqual([
        "'self'",
        'data:',
        'http://localhost:8080',
      ]);
      expect(rendered.headers.map((rule) => rule.source)).toEqual([
        '**',
        '/index.html',
        '/',
        '/index.html',
        '/site.webmanifest',
        '/static/**',
      ]);
    });

    it('drops the mocks from the production profile and keeps Sentry', () => {
      const policy = clonePolicy();
      const rendered = composeServeConfig(policy, {
        REACT_APP_MOCKOON_URL: 'http://localhost:8080',
        REACT_APP_GRAPHQL_URL: 'http://127.0.0.1:4000/graphql',
        REACT_APP_SENTRY_DSN: 'https://key@o1.ingest.sentry.example/1',
      });

      expect(parseCsp(cspOf(rendered))['connect-src']).toEqual([
        "'self'",
        'https://o1.ingest.sentry.example',
      ]);
      expect(parseCsp(cspOf(rendered))['img-src']).toEqual(["'self'", 'data:']);
    });

    it('refuses an unknown profile instead of guessing one', () => {
      expect(() =>
        composeServeConfig(clonePolicy(), {}, { profile: 'staging' as 'production' })
      ).toThrow('the header profile must be production or harness, got "staging".');
    });

    it('emits response headers everywhere and document headers after the CSP', () => {
      const policy = clonePolicy();
      const [response, document] = composeServeConfig(policy, {}).headers;

      expect(response?.source).toBe('**');
      expect(response?.headers.map((header) => header.key)).toEqual(
        policy.response.headers.map((header) => header.key)
      );
      expect(document?.source).toBe('/index.html');
      expect(document?.headers.map((header) => header.key)).toEqual([
        CSP_HEADER,
        ...policy.document.headers.map((header) => header.key),
      ]);
    });
  });

  describe('extendRuntimeConnectSrc', () => {
    it('appends runtime API origins to connect-src, idempotently', () => {
      const policy = clonePolicy();
      const serveConfig = composeServeConfig(policy, {
        REACT_APP_MOCKOON_URL: 'https://build.example',
      });
      const env = {
        APP_CONFIG_API_BASE_URL: 'https://api.example/api',
        APP_CONFIG_GRAPHQL_URL: 'https://graphql.example/graphql',
        APP_CONFIG_NOTIFICATION_EVENTS_URL: 'https://events.example',
        APP_CONFIG_FLAGS_ENDPOINT: 'https://flags.example/relay',
      };

      expect(extendRuntimeConnectSrc(serveConfig, policy, env)).toEqual([
        'https://api.example',
        'https://graphql.example',
        'https://events.example',
        'https://flags.example',
      ]);
      extendRuntimeConnectSrc(serveConfig, policy, env);

      expect(parseCsp(cspOf(serveConfig))['connect-src']).toEqual([
        "'self'",
        'https://build.example',
        'https://api.example',
        'https://graphql.example',
        'https://events.example',
        'https://flags.example',
      ]);
    });

    it('leaves serve.json unchanged when no runtime override is set', () => {
      const policy = clonePolicy();
      const serveConfig = composeServeConfig(policy, {});
      const before = JSON.stringify(serveConfig);

      expect(extendRuntimeConnectSrc(serveConfig, policy, {})).toEqual([]);
      expect(JSON.stringify(serveConfig)).toBe(before);
    });

    it('refuses a serve.json that carries no CSP for the policy source', () => {
      expect(() => extendRuntimeConnectSrc({ headers: [] }, clonePolicy(), {})).toThrow(
        'serve.json carries no Content-Security-Policy header for source "/index.html".'
      );
    });
  });

  describe('extendRuntimeImgSrc', () => {
    it('appends the runtime API and avatar origins to img-src only, idempotently', () => {
      const policy = clonePolicy();
      const serveConfig = composeServeConfig(policy, {
        REACT_APP_MOCKOON_URL: 'https://build.example',
      });
      const env = {
        APP_CONFIG_API_BASE_URL: 'https://api.example/api',
        APP_CONFIG_GRAPHQL_URL: 'https://graphql.example/graphql',
        APP_CONFIG_AVATAR_ORIGIN: 'https://cdn.example/avatars/',
      };

      expect(extendRuntimeImgSrc(serveConfig, policy, env)).toEqual([
        'https://api.example',
        'https://cdn.example',
      ]);
      extendRuntimeImgSrc(serveConfig, policy, env);

      expect(committedImgSrc(serveConfig, policy)).toEqual([
        "'self'",
        'data:',
        'https://build.example',
        'https://api.example',
        'https://cdn.example',
      ]);
      expect(committedConnectSrc(serveConfig, policy)).toEqual(["'self'", 'https://build.example']);
    });

    it('fails container start on an avatar origin that is not an http(s) URL', () => {
      const policy = clonePolicy();
      const serveConfig = composeServeConfig(policy, {});

      expect(() =>
        extendRuntimeImgSrc(serveConfig, policy, { APP_CONFIG_AVATAR_ORIGIN: 'javascript:x' })
      ).toThrow(
        'APP_CONFIG_AVATAR_ORIGIN must be an absolute http or https URL, got "javascript:x".'
      );
    });

    it('reads no img-src sources from a serve.json whose CSP omits the directive', () => {
      const policy = clonePolicy();
      const serveConfig = {
        headers: [
          { source: '/index.html', headers: [{ key: CSP_HEADER, value: "default-src 'self'" }] },
        ],
      };

      expect(committedImgSrc(serveConfig, policy)).toEqual([]);
      expect(extendRuntimeImgSrc(serveConfig, policy, {})).toEqual([]);
      expect(parseCsp(cspOf(serveConfig))['img-src']).toEqual([]);
    });
  });

  describe('assertBaselineFloors', () => {
    it('accepts the committed policy', () => {
      expect(() => assertBaselineFloors(clonePolicy())).not.toThrow();
    });

    const mapRule = (
      policy: Policy,
      map: (headers: Policy['response']['headers']) => Policy['response']['headers']
    ): Policy => ({
      ...policy,
      response: { ...policy.response, headers: map(policy.response.headers) },
      document: { ...policy.document, headers: map(policy.document.headers) },
    });
    const withHeader = (policy: Policy, key: string, value: string): Policy =>
      mapRule(policy, (headers) => headers.map((h) => (h.key === key ? { key, value } : h)));
    const withoutHeader = (policy: Policy, key: string): Policy =>
      mapRule(policy, (headers) => headers.filter((h) => h.key !== key));
    const withDirective = (policy: Policy, directive: string, sources: string[]): Policy => ({
      ...policy,
      contentSecurityPolicy: {
        ...policy.contentSecurityPolicy,
        directives: { ...policy.contentSecurityPolicy.directives, [directive]: sources },
      },
    });
    const scriptSrc = (policy: Policy): string[] =>
      policy.contentSecurityPolicy.directives['script-src'] ?? [];

    it.each<[string, (policy: Policy) => Policy, string]>([
      [
        'nosniff removed',
        (policy): Policy => withoutHeader(policy, 'X-Content-Type-Options'),
        'X-Content-Type-Options is missing',
      ],
      [
        'HSTS max-age below one year',
        (policy): Policy =>
          withHeader(
            policy,
            'Strict-Transport-Security',
            'max-age=31535999; includeSubDomains; preload'
          ),
        'Strict-Transport-Security "max-age=31535999; includeSubDomains; preload" is weaker',
      ],
      [
        'HSTS without includeSubDomains',
        (policy): Policy =>
          withHeader(policy, 'Strict-Transport-Security', 'max-age=31536000; preload'),
        'Strict-Transport-Security "max-age=31536000; preload" is weaker',
      ],
      [
        'HSTS without preload',
        (policy): Policy =>
          withHeader(policy, 'Strict-Transport-Security', 'max-age=31536000; includeSubDomains'),
        'Strict-Transport-Security "max-age=31536000; includeSubDomains" is weaker',
      ],
      [
        'Cross-Origin-Resource-Policy opened to other origins',
        (policy): Policy => withHeader(policy, 'Cross-Origin-Resource-Policy', 'cross-origin'),
        'Cross-Origin-Resource-Policy "cross-origin" is weaker',
      ],
      [
        'HSTS whose max-age is only a substring of another directive',
        (policy): Policy =>
          withHeader(
            policy,
            'Strict-Transport-Security',
            'notmax-age=31536000; includeSubDomains; preload'
          ),
        'Strict-Transport-Security "notmax-age=31536000; includeSubDomains; preload" is weaker',
      ],
      [
        'X-Frame-Options ALLOWALL',
        (policy): Policy => withHeader(policy, 'X-Frame-Options', 'ALLOWALL'),
        'X-Frame-Options "ALLOWALL" is weaker',
      ],
      [
        'form-action removed',
        (policy): Policy => {
          const { 'form-action': _dropped, ...directives } =
            policy.contentSecurityPolicy.directives;

          return {
            ...policy,
            contentSecurityPolicy: { ...policy.contentSecurityPolicy, directives },
          };
        },
        "form-action must be exactly 'self'",
      ],
      [
        'unsafe-eval on script-src',
        (policy): Policy =>
          withDirective(policy, 'script-src', [...scriptSrc(policy), "'unsafe-eval'"]),
        "script-src must not carry 'unsafe-eval'",
      ],
      [
        'unsafe-inline on script-src',
        (policy): Policy =>
          withDirective(policy, 'script-src', [...scriptSrc(policy), "'unsafe-inline'"]),
        "script-src must not carry 'unsafe-inline'",
      ],
      [
        'frame-ancestors widened',
        (policy): Policy => withDirective(policy, 'frame-ancestors', ["'self'"]),
        "frame-ancestors must be exactly 'none'",
      ],
      [
        'object-src widened',
        (policy): Policy => withDirective(policy, 'object-src', ["'self'"]),
        "object-src must be exactly 'none'",
      ],
      [
        'default-src wildcard',
        (policy): Policy => withDirective(policy, 'default-src', ['*']),
        "default-src must be exactly 'self'",
      ],
      [
        'wildcard on any directive',
        (policy): Policy => withDirective(policy, 'img-src', ["'self'", '*']),
        'img-src must not carry the * wildcard',
      ],
    ])('rejects a policy with %s', (_label, weaken, message) => {
      expect(() => assertBaselineFloors(weaken(clonePolicy()))).toThrow(message);
    });
  });

  describe('loadPolicy', () => {
    it('refuses a malformed policy file', () => {
      const dir = mkdtempSync(join(tmpdir(), 'security-headers-'));
      const file = join(dir, 'policy.json');

      writeFileSync(file, JSON.stringify({ response: { source: '**', headers: [] } }));

      expect(() => loadPolicy(file)).toThrow('config/security-headers.json is malformed');
    });

    it.each([
      [
        'without imgSrcFromEnv',
        (policy: Policy): unknown => ({
          ...policy,
          contentSecurityPolicy: { ...policy.contentSecurityPolicy, imgSrcFromEnv: undefined },
        }),
      ],
      [
        'with a non-array imgSrcFromEnv.build',
        (policy: Policy): unknown => ({
          ...policy,
          contentSecurityPolicy: {
            ...policy.contentSecurityPolicy,
            imgSrcFromEnv: { build: 'REACT_APP_MOCKOON_URL', runtime: [] },
          },
        }),
      ],
      [
        'with a non-array imgSrcFromEnv.runtime',
        (policy: Policy): unknown => ({
          ...policy,
          contentSecurityPolicy: {
            ...policy.contentSecurityPolicy,
            imgSrcFromEnv: { build: [], runtime: 'APP_CONFIG_AVATAR_ORIGIN' },
          },
        }),
      ],
      [
        'without an img-src directive',
        (policy: Policy): unknown => ({
          ...policy,
          contentSecurityPolicy: {
            ...policy.contentSecurityPolicy,
            directives: { ...policy.contentSecurityPolicy.directives, 'img-src': undefined },
          },
        }),
      ],
    ])('refuses a policy file %s', (_label, malform) => {
      const dir = mkdtempSync(join(tmpdir(), 'security-headers-'));
      const file = join(dir, 'policy.json');

      writeFileSync(file, JSON.stringify(malform(clonePolicy())));

      expect(() => loadPolicy(file)).toThrow(
        'contentSecurityPolicy.directives (with connect-src and img-src)'
      );
    });

    it('refuses a weakened policy file', () => {
      const dir = mkdtempSync(join(tmpdir(), 'security-headers-'));
      const file = join(dir, 'policy.json');
      const policy = clonePolicy();

      policy.contentSecurityPolicy.directives['object-src'] = ["'self'"];
      writeFileSync(file, JSON.stringify(policy));

      expect(() => loadPolicy(file)).toThrow("object-src must be exactly 'none'");
    });
  });
});

describe('scripts/generate-serve-config.js (issue #113)', () => {
  it('expands dotenv references without touching process.env', () => {
    const dir = mkdtempSync(join(tmpdir(), 'serve-config-'));
    const dotenv = join(dir, '.env');

    writeFileSync(
      dotenv,
      [
        'WEBSITE_DOMAIN=localhost',
        'MOCKOON_PORT=8080',
        'REACT_APP_MOCKOON_URL=http://${WEBSITE_DOMAIN}:${MOCKOON_PORT}',
        '',
      ].join('\n')
    );

    const before = process.env.WEBSITE_DOMAIN;

    expect(loadBuildEnv(dotenv)).toMatchObject({ REACT_APP_MOCKOON_URL: 'http://localhost:8080' });
    expect(process.env.WEBSITE_DOMAIN).toBe(before);
  });

  it('returns an empty environment when the dotenv file is absent', () => {
    expect(loadBuildEnv(join(tmpdir(), 'absent-serve-config', '.env'))).toEqual({});
  });

  it.each([
    ['serve.json', 'production'],
    ['config/serve.harness.json', 'harness'],
  ] as const)('renders the committed %s byte for byte from the policy', (file, profile) => {
    const env = loadBuildEnv(join(projectRoot, '.env.example'));
    const committed = readFileSync(join(projectRoot, file), 'utf8');

    expect(composeServeJson(loadPolicy(), env, JSON.parse(committed), profile)).toBe(committed);
  });

  it('allows the mocks in the harness baseline alone', () => {
    const cspIn = (file: string): string =>
      cspOf(JSON.parse(readFileSync(join(projectRoot, file), 'utf8')) as HeaderRules);

    expect(cspIn('serve.json')).not.toMatch(/localhost|127\.0\.0\.1/);
    expect(parseCsp(cspIn('config/serve.harness.json'))['connect-src']).toEqual([
      "'self'",
      'http://localhost:8080',
      'http://localhost:4000',
    ]);
  });
});

describe('scripts/render-security-headers.js (issue #113)', () => {
  it('refuses a loopback runtime origin unless the image is the test harness', () => {
    const committed = readFileSync(join(projectRoot, 'serve.json'), 'utf8');
    const env = { APP_CONFIG_GRAPHQL_URL: 'http://localhost:4000/graphql' };
    const render = (profile: Record<string, string>): string[] =>
      headerRenderer.renderSecurityHeaders(committed, { ...env, ...profile }, loadPolicy()).origins;

    expect(() => render({})).toThrow('APP_CONFIG_GRAPHQL_URL must not be a loopback address');
    expect(render({ SECURITY_HEADERS_PROFILE: 'harness' })).toEqual(['http://localhost:4000']);
  });

  it('rewrites only the connect-src and img-src directives of the served config', () => {
    const policy = loadPolicy();
    const committed = readFileSync(join(projectRoot, 'serve.json'), 'utf8');
    const { origins, imgOrigins, rendered } = headerRenderer.renderSecurityHeaders(
      committed,
      {
        APP_CONFIG_API_BASE_URL: 'https://api.vilnacrm.example/api',
        APP_CONFIG_AVATAR_ORIGIN: 'https://cdn.vilnacrm.example',
      },
      policy
    );
    const before = parseCsp(cspOf(JSON.parse(committed)));
    const after = parseCsp(cspOf(JSON.parse(rendered)));

    expect(origins).toEqual(['https://api.vilnacrm.example']);
    expect(imgOrigins).toEqual(['https://api.vilnacrm.example', 'https://cdn.vilnacrm.example']);
    expect(after['connect-src']).toEqual([
      ...(before['connect-src'] ?? []),
      'https://api.vilnacrm.example',
    ]);
    expect(after['img-src']).toEqual([
      ...(before['img-src'] ?? []),
      'https://api.vilnacrm.example',
      'https://cdn.vilnacrm.example',
    ]);
    expect({ ...after, 'connect-src': undefined, 'img-src': undefined }).toEqual({
      ...before,
      'connect-src': undefined,
      'img-src': undefined,
    });
    expect(rendered.replace(/"value": "default-src[^"]*"/, '')).toBe(
      committed.replace(/"value": "default-src[^"]*"/, '')
    );
  });
});
