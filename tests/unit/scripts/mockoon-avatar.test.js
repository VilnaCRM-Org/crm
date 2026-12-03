const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  AVATAR_FILE,
  STORED_AVATAR_NAME,
  STORED_AVATAR_PATTERN,
  MULTIPART_PATTERN,
  USER_ID_PATTERN,
  addAvatarRoutes,
  main,
} = require('../../../scripts/mockoon-avatar');
const {
  BEARER_PATTERN,
  CORS_REQUEST_HEADERS,
  HOST_PATTERN,
  ORIGIN_PATTERN,
} = require('../../../scripts/mockoon-social-oauth');

const importedEnv = () => ({
  uuid: 'env',
  routes: [
    { uuid: 'spec-upload', method: 'post', endpoint: 'api/users/:id/avatar', responses: [] },
  ],
  rootChildren: [{ type: 'route', uuid: 'spec-upload' }],
  cors: true,
});

const routeOf = (method, endpoint) =>
  addAvatarRoutes(importedEnv()).routes.find(
    (candidate) => candidate.method === method && candidate.endpoint === endpoint
  );

const headerOf = (answer, key) => answer.headers.find((header) => header.key === key)?.value;

const ruleSummary = (answer) =>
  answer.rules.map(({ target, modifier, value, operator, invert }) => ({
    target,
    modifier,
    value,
    operator,
    invert,
  }));

const ownerRules = [
  { target: 'params', modifier: 'id', value: USER_ID_PATTERN, operator: 'regex', invert: false },
  { target: 'header', modifier: 'Origin', value: ORIGIN_PATTERN, operator: 'regex', invert: false },
  {
    target: 'header',
    modifier: 'Authorization',
    value: BEARER_PATTERN,
    operator: 'regex',
    invert: false,
  },
];

describe('mockoon-avatar', () => {
  it('puts its routes ahead of the imported ones, which it keeps', () => {
    const merged = addAvatarRoutes(importedEnv());

    expect(merged.routes.map((r) => `${r.method} ${r.endpoint}`)).toEqual([
      'options api/users/:id/avatar',
      'post api/users/:id/avatar',
      'delete api/users/:id/avatar',
      'get api/avatars/:key',
      'post api/users/:id/avatar',
    ]);
    expect(merged.rootChildren).toEqual(merged.routes.map(({ uuid }) => ({ type: 'route', uuid })));
    expect(merged.cors).toBe(true);
    expect(merged.uuid).toBe('env');
  });

  it('answers an owner upload with a photo URL on the host the request reached', () => {
    const [stored, unauthenticated, fallback] = routeOf('post', 'api/users/:id/avatar').responses;

    expect(JSON.parse(stored.body)).toEqual({
      id: "{{urlParam 'id'}}",
      avatarUrl: `http://{{header 'Host'}}/api/avatars/${STORED_AVATAR_NAME}`,
    });
    expect(stored).toMatchObject({ statusCode: 200, rulesOperator: 'AND', default: false });
    expect(ruleSummary(stored)).toEqual([
      ...ownerRules,
      { target: 'header', modifier: 'Host', value: HOST_PATTERN, operator: 'regex', invert: false },
      {
        target: 'header',
        modifier: 'Content-Type',
        value: MULTIPART_PATTERN,
        operator: 'regex',
        invert: false,
      },
    ]);
    expect(headerOf(stored, 'Access-Control-Allow-Origin')).toBe("{{header 'Origin'}}");
    expect(headerOf(stored, 'Content-Type')).toBe('application/json');
    expect(headerOf(stored, 'Cache-Control')).toBe('no-store');
    expect(unauthenticated).toMatchObject({ statusCode: 401, default: false });
    expect(JSON.parse(unauthenticated.body).status).toBe(401);
    expect(headerOf(unauthenticated, 'Content-Type')).toBe('application/problem+json');
    expect(fallback).toMatchObject({ statusCode: 400, default: true });
    expect(fallback.body).toBe('Invalid mock avatar upload.');
  });

  it('answers an owner removal with 204 and no body', () => {
    const [removed, unauthenticated, fallback] = routeOf(
      'delete',
      'api/users/:id/avatar'
    ).responses;

    expect(removed).toMatchObject({ statusCode: 204, body: '', rulesOperator: 'AND' });
    expect(ruleSummary(removed)).toEqual(ownerRules);
    expect(headerOf(removed, 'Vary')).toBe('Origin');
    expect(unauthenticated.statusCode).toBe(401);
    expect(fallback.body).toBe('Invalid mock avatar removal.');
  });

  it('allows the preflight of both methods and the headers the SPA sends', () => {
    const [allowed, fallback] = routeOf('options', 'api/users/:id/avatar').responses;

    expect(allowed.statusCode).toBe(204);
    expect(headerOf(allowed, 'Access-Control-Allow-Methods')).toBe('POST, DELETE, OPTIONS');
    expect(headerOf(allowed, 'Access-Control-Allow-Headers')).toBe(CORS_REQUEST_HEADERS);
    expect(ruleSummary(allowed)).toEqual([ownerRules[1]]);
    expect(fallback.body).toBe('Invalid mock avatar preflight.');
  });

  it('serves the shipped WebP for a well-formed key and 404 otherwise', () => {
    const [photo, missing] = routeOf('get', 'api/avatars/:key').responses;

    expect(photo).toMatchObject({
      bodyType: 'FILE',
      filePath: AVATAR_FILE,
      sendFileAsBody: false,
      statusCode: 200,
      default: false,
    });
    expect(ruleSummary(photo)).toEqual([
      {
        target: 'params',
        modifier: 'key',
        value: STORED_AVATAR_PATTERN,
        operator: 'regex',
        invert: false,
      },
    ]);
    expect(headerOf(photo, 'Content-Type')).toBe('image/webp');
    expect(headerOf(photo, 'Cross-Origin-Resource-Policy')).toBe('cross-origin');
    expect(missing).toMatchObject({ statusCode: 404, default: true });
    expect(JSON.parse(missing.body).detail).toBe('Avatar not found.');
  });

  it.each([
    [STORED_AVATAR_PATTERN, STORED_AVATAR_NAME, true],
    [STORED_AVATAR_PATTERN, '0123456789ABCDEF0123456789abcdef.webp', false],
    [STORED_AVATAR_PATTERN, '0123456789abcdef0123456789abcdef.png', false],
    [STORED_AVATAR_PATTERN, `x${STORED_AVATAR_NAME}`, false],
    [USER_ID_PATTERN, '01HZ8Y8V4M6F2N9W0Q3R5T7K1B', true],
    [USER_ID_PATTERN, '"><img>', false],
    [USER_ID_PATTERN, 'a'.repeat(65), false],
    [MULTIPART_PATTERN, 'multipart/form-data; boundary=----x', true],
    [MULTIPART_PATTERN, 'application/json', false],
  ])('matches %s against %s: %s', (pattern, value, expected) => {
    expect(new RegExp(pattern).test(value)).toBe(expected);
  });

  describe('main', () => {
    let dir;

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mockoon-avatar-'));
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

        expect(JSON.parse(fs.readFileSync(output, 'utf8')).routes).toHaveLength(5);
        expect(fs.readFileSync(output, 'utf8').endsWith('}\n')).toBe(true);
        expect(write).toHaveBeenCalledWith(
          'mockoon-avatar: answered the avatar routes and the photo route\n'
        );
      } finally {
        write.mockRestore();
      }
    });

    it('exits 1 with the reason on stderr when it is run without its paths', () => {
      const script = path.join(__dirname, '..', '..', '..', 'scripts', 'mockoon-avatar.js');

      const { status, stderr, stdout } = spawnSync(process.execPath, [script], {
        encoding: 'utf8',
      });

      expect(status).toBe(1);
      expect(stderr).toContain('mockoon-avatar: usage: mockoon-avatar.js');
      expect(stdout).toBe('');
    });

    it('requires both paths', () => {
      expect(() => main([path.join(dir, 'base.json')])).toThrow(
        'usage: mockoon-avatar.js <environment.json> <output.json>'
      );
    });
  });
});
