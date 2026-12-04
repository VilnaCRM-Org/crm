const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  BEARER_PATTERN,
  HOST_PATTERN,
  LINK_RESULTS,
  ORIGIN_PATTERN,
  PROVIDER_PATTERN,
  REDIRECT_URI_PATTERN,
  REFERER_PATTERN,
  SCENARIO_ANSWERS,
  STATE_PATTERN,
  SCENARIOS,
  addMockRoutes,
  main,
} = require('../../../scripts/mockoon-social-oauth');

const importedEnv = () => ({
  uuid: 'env',
  routes: [{ uuid: 'health', method: 'get', endpoint: 'api/health', responses: [] }],
  rootChildren: [{ type: 'route', uuid: 'health' }],
  cors: true,
});

describe('mockoon-social-oauth', () => {
  it('puts its routes ahead of the imported routes and keeps them', () => {
    const merged = addMockRoutes(importedEnv());

    expect(merged.routes.map((r) => `${r.method} ${r.endpoint}`)).toEqual([
      'get __mock-oauth/:provider/authorize',
      'get __mock-oauth/:provider/link',
      'options api/social-identities/:provider/link',
      'post api/social-identities/:provider/link',
      'get api/auth/social/:provider',
      'options api/auth/social/:provider/callback',
      'get api/auth/social/:provider/callback',
      'get api/health',
    ]);
    expect(merged.rootChildren.map((c) => c.uuid)).toEqual(merged.routes.map((r) => r.uuid));
    expect(merged.cors).toBe(true);
  });

  it.each(['__mock-oauth/:provider/authorize', '__mock-oauth/:provider/link'])(
    'refuses to shadow a consent route the imported spec already declares: %s',
    (endpoint) => {
      const env = importedEnv();
      env.routes.push({ method: 'get', endpoint, responses: [] });

      expect(() => addMockRoutes(env)).toThrow(
        `the imported spec already declares ${endpoint}; delete this overlay.`
      );
    }
  );

  it('shadows the link start the imported spec answers with an unreachable host', () => {
    const env = importedEnv();
    env.routes.push({ method: 'post', endpoint: 'api/social-identities/:provider/link' });

    const routes = addMockRoutes(env).routes.map((r) => `${r.method} ${r.endpoint}`);

    expect(routes.indexOf('post api/social-identities/:provider/link')).toBe(3);
    expect(routes.lastIndexOf('post api/social-identities/:provider/link')).toBe(8);
  });

  it('links every scenario and a denial back to the redirect URI with the given state', () => {
    const [response] = addMockRoutes(importedEnv()).routes[0].responses;
    const back = "{{queryParam 'redirect_uri'}}";
    const state = "{{queryParam 'state'}}";

    expect(response).toMatchObject({ default: false, statusCode: 200, rulesOperator: 'AND' });
    expect(response.headers).toEqual([{ key: 'Content-Type', value: 'text/html; charset=utf-8' }]);
    for (const [code, label] of Object.entries(SCENARIOS)) {
      expect(response.body).toContain(
        `<a href="${back}?code=${code}&amp;state=${state}">${label}</a>`
      );
    }
    expect(response.body).toContain(
      `<a href="${back}?error=access_denied&amp;state=${state}">Deny</a>`
    );
    expect(response.body).toContain('<html lang="en">');
    expect(Object.keys(SCENARIOS)).toEqual([
      'mock-success',
      'mock-2fa',
      'mock-expired',
      'mock-unverified',
      'mock-no-email',
      'mock-duplicate',
      'mock-unlinked',
      'mock-unavailable',
    ]);
    expect(Object.keys(SCENARIO_ANSWERS)).toEqual(Object.keys(SCENARIOS));
  });

  describe('reflected input', () => {
    const rules = () => addMockRoutes(importedEnv()).routes[0].responses[0].rules;
    const matches = (pattern, value) => new RegExp(pattern).test(value);

    it('renders the page only when the provider, redirect URI and state all match', () => {
      expect(rules()).toEqual([
        {
          target: 'params',
          modifier: 'provider',
          value: PROVIDER_PATTERN,
          invert: false,
          operator: 'regex',
        },
        {
          target: 'templating',
          modifier: "{{queryParam 'redirect_uri'}}",
          value: REDIRECT_URI_PATTERN,
          invert: false,
          operator: 'regex',
        },
        {
          target: 'templating',
          modifier: "{{queryParam 'state'}}",
          value: STATE_PATTERN,
          invert: false,
          operator: 'regex',
        },
      ]);
    });

    it('tests the very text the page renders for each query value', () => {
      const [page] = addMockRoutes(importedEnv()).routes[0].responses;
      const tested = page.rules.slice(1).map(({ modifier }) => modifier);
      const rendered = page.body.match(/\{\{queryParam [^}]*\}\}/g);

      expect(new Set(rendered)).toEqual(new Set(tested));
    });

    it.each([
      [REDIRECT_URI_PATTERN, 'http://localhost:3000/auth/callback/google'],
      [STATE_PATTERN, '3f2504e0-4f89-41d3-9a0c-0305e82c3301'],
    ])('refuses a repeated value, which Mockoon renders as a JSON array: %s', (pattern, value) => {
      expect(matches(pattern, value)).toBe(true);
      expect(matches(pattern, JSON.stringify([value, 'x']))).toBe(false);
      expect(matches(pattern, JSON.stringify([value]))).toBe(false);
      expect(matches(pattern, JSON.stringify({ a: value }))).toBe(false);
    });

    it('rejects anything else with a plain-text 400 that reflects nothing', () => {
      const [, rejected] = addMockRoutes(importedEnv()).routes[0].responses;

      expect(rejected).toMatchObject({
        default: true,
        statusCode: 400,
        body: 'Invalid mock consent request.',
        rules: [],
        headers: [{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }],
      });
    });

    it.each([
      ['http://localhost:3000/auth/callback/google', true],
      ['https://crm.localhost:3001/auth/callback/twitter', true],
      ['http://localhost/auth/callback/github', true],
      ['http://evil.test/auth/callback/google', false],
      ['http://localhost.evil.test/auth/callback/google', false],
      ['javascript:alert(1)//localhost/auth/callback/google', false],
      ['http://localhost:3000/auth/callback/google"><script>', false],
      ['http://localhost:3000/auth/callback/myspace', false],
      ['http://localhost:3000/sign-in', false],
    ])('accepts %s as a redirect URI: %s', (value, expected) => {
      expect(matches(REDIRECT_URI_PATTERN, value)).toBe(expected);
    });

    it.each([
      ['3f2504e0-4f89-41d3-9a0c-0305e82c3301', true],
      ['"><script>alert(1)</script>', false],
      ['3F2504E0-4F89-41D3-9A0C-0305E82C3301', false],
      ['3f2504e0-4f89-11d3-9a0c-0305e82c3301', false],
      ['3f2504e0-4f89-41d3-ca0c-0305e82c3301', false],
      ['3f2504e0-4f89-41d3-7a0c-0305e82c3301', false],
      ['', false],
    ])('accepts %s as a state: %s', (value, expected) => {
      expect(matches(STATE_PATTERN, value)).toBe(expected);
    });

    it.each([
      ['google', true],
      ['twitter', true],
      ['<b>google</b>', false],
      ['googlex', false],
    ])('accepts %s as a provider: %s', (value, expected) => {
      expect(matches(PROVIDER_PATTERN, value)).toBe(expected);
    });
  });

  describe('account linking', () => {
    const routeOf = (method, endpoint) =>
      addMockRoutes(importedEnv()).routes.find(
        (r) => r.method === method && r.endpoint === endpoint
      );
    const origin = "{{header 'Origin'}}";
    const cors = [
      { key: 'Access-Control-Allow-Origin', value: origin },
      { key: 'Access-Control-Allow-Credentials', value: 'true' },
      { key: 'Vary', value: 'Origin' },
    ];
    const localOrigin = {
      target: 'header',
      modifier: 'Origin',
      value: ORIGIN_PATTERN,
      invert: false,
      operator: 'regex',
    };

    it('answers a signed-in start with the link consent page for that provider', () => {
      const [started] = routeOf('post', 'api/social-identities/:provider/link').responses;

      expect(started).toMatchObject({ statusCode: 200, default: false, rulesOperator: 'AND' });
      expect(JSON.parse(started.body)).toEqual({
        authorization_url:
          "http://{{header 'Host'}}/__mock-oauth/{{urlParam 'provider'}}/link?origin=" + origin,
      });
      expect(started.headers).toEqual([
        ...cors,
        { key: 'Content-Type', value: 'application/json' },
        { key: 'Cache-Control', value: 'no-store' },
      ]);
      expect(started.rules).toEqual([
        { ...localOrigin, target: 'params', modifier: 'provider', value: PROVIDER_PATTERN },
        localOrigin,
        { ...localOrigin, modifier: 'Host', value: HOST_PATTERN },
        { ...localOrigin, modifier: 'Authorization', value: BEARER_PATTERN },
      ]);
    });

    it('refuses a start without a bearer token, and anything else bare', () => {
      const [, unauthenticated, rejected] = routeOf(
        'post',
        'api/social-identities/:provider/link'
      ).responses;

      expect(unauthenticated).toMatchObject({
        statusCode: 401,
        default: false,
        rules: [localOrigin],
        headers: [...cors, { key: 'Content-Type', value: 'application/problem+json' }],
      });
      expect(JSON.parse(unauthenticated.body)).toEqual({
        type: '/errors/401',
        title: 'An error occurred',
        detail: 'Authentication required.',
        status: 401,
      });
      expect(rejected).toMatchObject({
        statusCode: 400,
        default: true,
        rules: [],
        body: 'Invalid mock link request.',
        headers: [{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }],
      });
    });

    it('lets a local origin send the credentialed start, and no other', () => {
      const [allowed, rejected] = routeOf(
        'options',
        'api/social-identities/:provider/link'
      ).responses;

      expect(allowed).toMatchObject({ statusCode: 204, body: '', rules: [localOrigin] });
      expect(allowed.headers).toEqual([
        ...cors,
        { key: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' },
        {
          key: 'Access-Control-Allow-Headers',
          value: 'Authorization, Content-Type, X-Request-Id, X-Correlation-Id',
        },
      ]);
      expect(rejected).toMatchObject({
        statusCode: 400,
        default: true,
        body: 'Invalid mock link preflight.',
      });
    });

    it('sends every result to the SPA callback the way a provider redirect would', () => {
      const [consent, rejected] = routeOf('get', '__mock-oauth/:provider/link').responses;
      const provider = "{{urlParam 'provider'}}";
      const back = `{{queryParam 'origin'}}/auth/callback/${provider}`;

      expect(Object.keys(LINK_RESULTS)).toEqual([
        'linked',
        'cancelled',
        'link_session_ended',
        'provider_already_linked',
        'provider_account_already_linked',
        'provider_unavailable',
      ]);
      for (const [result, label] of Object.entries(LINK_RESULTS)) {
        const query =
          result === 'cancelled'
            ? 'error=access_denied&amp;state={{uuid}}'
            : `code=mock-link-${result}&amp;state={{uuid}}`;
        expect(consent.body).toContain(`<a href="${back}?${query}">${label}</a>`);
      }
      expect(consent.body).toContain(`<h1>Mock ${provider} link consent</h1>`);
      expect(consent.rules).toEqual([
        { ...localOrigin, target: 'params', modifier: 'provider', value: PROVIDER_PATTERN },
        {
          ...localOrigin,
          target: 'templating',
          modifier: "{{queryParam 'origin'}}",
        },
      ]);
      expect(rejected).toMatchObject({
        statusCode: 400,
        default: true,
        body: 'Invalid mock link consent request.',
      });
    });

    it.each([
      [ORIGIN_PATTERN, 'http://localhost:3000', true],
      [ORIGIN_PATTERN, 'http://vilnacrm.localhost', true],
      [ORIGIN_PATTERN, 'http://evil.test', false],
      [ORIGIN_PATTERN, 'http://localhost:3000/settings', false],
      [ORIGIN_PATTERN, JSON.stringify(['http://localhost:3000', 'x']), false],
      [HOST_PATTERN, 'localhost:8080', true],
      [HOST_PATTERN, 'localhost:8080"><b>', false],
      [BEARER_PATTERN, 'Bearer abc.def', true],
      [BEARER_PATTERN, 'Bearer ', false],
      [BEARER_PATTERN, 'Basic abc', false],
    ])('matches %s against %s: %s', (pattern, value, expected) => {
      expect(new RegExp(pattern).test(value)).toBe(expected);
    });
  });

  describe('social sign-in over REST', () => {
    const routeOf = (method, endpoint) =>
      addMockRoutes(importedEnv()).routes.find(
        (r) => r.method === method && r.endpoint === endpoint
      );
    const provider = "{{urlParam 'provider'}}";
    const referer = "{{header 'Referer'}}";
    const regex = (target, modifier, value, invert = false) => ({
      target,
      modifier,
      value,
      invert,
      operator: 'regex',
    });
    const cors = [
      { key: 'Access-Control-Allow-Origin', value: "{{header 'Origin'}}" },
      { key: 'Access-Control-Allow-Credentials', value: 'true' },
      { key: 'Vary', value: 'Origin' },
    ];

    it('starts by binding the flow and redirecting a local page to the consent page', () => {
      const [started, unsupported, rejected] = routeOf(
        'get',
        'api/auth/social/:provider'
      ).responses;

      expect(started).toMatchObject({ statusCode: 302, default: false, rulesOperator: 'AND' });
      expect(started.headers).toEqual([
        {
          key: 'Location',
          value:
            "http://{{header 'Host'}}/__mock-oauth/" +
            `${provider}/authorize?redirect_uri=${referer}auth/callback/${provider}&state={{uuid}}`,
        },
        { key: 'Cache-Control', value: 'no-store' },
        {
          key: 'Set-Cookie',
          value: 'oauth_flow_binding={{uuid}}; Path=/api/auth/social; HttpOnly; SameSite=Lax',
        },
      ]);
      expect(started.rules).toEqual([
        regex('params', 'provider', PROVIDER_PATTERN),
        regex('header', 'Referer', REFERER_PATTERN),
        regex('header', 'Host', HOST_PATTERN),
      ]);
      expect(unsupported).toMatchObject({ statusCode: 400, default: false });
      expect(unsupported.rules).toEqual([regex('params', 'provider', PROVIDER_PATTERN, true)]);
      expect(JSON.parse(unsupported.body)).toEqual({
        type: '/errors/400',
        title: 'An error occurred',
        detail: 'Unsupported OAuth provider.',
        status: 400,
        error_code: 'unsupported_provider',
      });
      expect(rejected).toMatchObject({
        statusCode: 400,
        default: true,
        body: 'Invalid mock social sign-in start.',
      });
    });

    it.each(Object.keys(SCENARIOS))('answers the %s scenario like user-service', (code) => {
      const answer = routeOf('get', 'api/auth/social/:provider/callback').responses.find(
        ({ label }) => label === `Sign-in flow: ${code}`
      );
      const [status, errorCode, detail] = SCENARIO_ANSWERS[code];

      expect(answer.statusCode).toBe(status);
      expect(answer.rules).toEqual([
        regex('query', 'code', `^${code}$`),
        regex('header', 'Origin', ORIGIN_PATTERN),
      ]);
      expect(answer.headers.slice(0, 3)).toEqual(cors);
      expect(answer.headers).toContainEqual({ key: 'Cache-Control', value: 'no-store' });
      expect(answer.headers).toContainEqual({
        key: 'Content-Type',
        value: status === 200 ? 'application/json' : 'application/problem+json',
      });
      expect(JSON.parse(answer.body)).toMatchObject(
        status === 200
          ? { '2fa_enabled': code === 'mock-2fa' }
          : { status, error_code: errorCode, detail }
      );
    });

    it('answers the two success shapes with the tokens or the pending session', () => {
      const responses = routeOf('get', 'api/auth/social/:provider/callback').responses;
      const bodyOf = (code) =>
        JSON.parse(responses.find(({ label }) => label === `Sign-in flow: ${code}`).body);

      expect(bodyOf('mock-success')).toEqual({
        '2fa_enabled': false,
        access_token: 'mock-access-{{uuid}}',
        refresh_token: 'mock-refresh-{{uuid}}',
      });
      expect(bodyOf('mock-2fa')).toEqual({ '2fa_enabled': true, pending_session_id: '{{uuid}}' });
    });

    it.each(Object.keys(LINK_RESULTS))('sends a %s link flow on to the relay route', (result) => {
      const answer = routeOf('get', 'api/auth/social/:provider/callback').responses.find(
        ({ label }) => label === `Link flow: ${result}`
      );
      const matched =
        result === 'cancelled'
          ? regex('query', 'error', '^access_denied$')
          : regex('query', 'code', `^mock-link-${result}$`);

      expect(answer.statusCode).toBe(302);
      expect(answer.headers[0]).toEqual({
        key: 'Location',
        value: `${referer}auth/social-link?social_link=${result}&provider=${provider}`,
      });
      expect(answer.rules).toEqual([matched, regex('header', 'Referer', REFERER_PATTERN)]);
    });

    it('lets a local origin send the credentialed callback, and refuses anything else', () => {
      const [allowed] = routeOf('options', 'api/auth/social/:provider/callback').responses;
      const responses = routeOf('get', 'api/auth/social/:provider/callback').responses;

      expect(allowed.headers).toContainEqual({
        key: 'Access-Control-Allow-Methods',
        value: 'GET, OPTIONS',
      });
      expect(responses.at(-1)).toMatchObject({
        default: true,
        statusCode: 400,
        body: 'Invalid mock social sign-in callback.',
      });
    });

    it.each([
      ['http://localhost:3000/', true],
      ['http://crm.localhost/', true],
      ['http://localhost:3000/sign-in', false],
      ['http://evil.test/', false],
    ])('accepts %s as a referer: %s', (value, expected) => {
      expect(new RegExp(REFERER_PATTERN).test(value)).toBe(expected);
    });
  });

  describe('main', () => {
    let dir;

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mockoon-social-'));
    });

    afterEach(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });

    it('writes the merged environment and reports it', () => {
      const input = path.join(dir, 'base.json');
      const output = path.join(dir, 'env.json');
      fs.writeFileSync(input, JSON.stringify(importedEnv()));
      const write = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);

      try {
        main([input, output]);

        expect(JSON.parse(fs.readFileSync(output, 'utf8')).routes).toHaveLength(8);
        expect(fs.readFileSync(output, 'utf8').endsWith('}\n')).toBe(true);
        expect(write).toHaveBeenCalledWith(
          'mockoon-social-oauth: added the social sign-in routes, the consent pages and the ' +
            'link start\n'
        );
      } finally {
        write.mockRestore();
      }
    });

    it('exits 1 with the reason on stderr when it is run without its paths', () => {
      const script = path.join(__dirname, '..', '..', '..', 'scripts', 'mockoon-social-oauth.js');

      const { status, stderr, stdout } = spawnSync(process.execPath, [script], {
        encoding: 'utf8',
      });

      expect(status).toBe(1);
      expect(stderr).toContain('usage: mockoon-social-oauth.js <imported.json> <output.json>');
      expect(stdout).toBe('');
    });

    it('requires both paths', () => {
      expect(() => main([path.join(dir, 'base.json')])).toThrow(
        'usage: mockoon-social-oauth.js <imported.json> <output.json>'
      );
    });
  });
});
