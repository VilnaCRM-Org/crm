import ResponseParser from '@/modules/user/features/settings/utils/current-user-response-parser';
import { buildAvatarUrl, buildFullName, buildUserNode } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { ApiError } from '@vilnacrm/platform-module/api-errors';

const parser = new ResponseParser();

const ok = (body: unknown, status = 200): ReturnType<typeof parser.parse> =>
  parser.parse({ status, text: JSON.stringify(body) });

const loadParser = async (): Promise<ResponseParser> => {
  const Parser = await loadIsolated(
    async () =>
      (await import('@/modules/user/features/settings/utils/current-user-response-parser')).default
  );
  return new Parser();
};

const nodes = new Map<string, ReturnType<typeof buildUserNode>>();

const userBody = (initials: string): unknown => {
  const node = buildUserNode({ initials, avatarUrl: buildAvatarUrl() });
  nodes.set(initials, node);
  return { data: { meUser: node } };
};

const parsedOk = (fullName: string): unknown => {
  const node = nodes.get(fullName);
  return { kind: 'ok', fullName, id: node?.id, avatarUrl: node?.avatarUrl };
};

describe('CurrentUserResponseParser', () => {
  it.each([
    ['unparseable text', 'not json', 'Failed to parse JSON response'],
    [
      'GraphQL errors',
      JSON.stringify({ errors: [{ message: 'x' }] }),
      'The CurrentUser query returned GraphQL errors',
    ],
    ['a body with no user', JSON.stringify({}), 'Response did not match the expected schema'],
  ])('names the failure for %s on a parser loaded in the test', async (_name, text, message) => {
    const Fresh = await loadIsolated(
      async () =>
        (await import('@/modules/user/features/settings/utils/current-user-response-parser'))
          .default
    );

    const parsed = new Fresh().parse({ status: 200, text });

    expect(parsed.kind === 'failed' && parsed.error).toMatchObject({ message });
  });

  it('reads the full name of meUser', () => {
    const fullName = buildFullName();

    expect(ok(userBody(fullName))).toEqual(parsedOk(fullName));
  });

  it('reads the name beside an empty errors list or a non-list errors value', () => {
    const fullName = buildFullName();
    const body = userBody(fullName) as Record<string, unknown>;

    expect(ok({ ...body, errors: [] })).toEqual(parsedOk(fullName));
    expect(ok({ ...body, errors: 'ignored' })).toEqual(parsedOk(fullName));
  });

  it('reads a name from a node that carries only the initials', () => {
    const fullName = buildFullName();

    expect(ok({ data: { meUser: { initials: fullName } } })).toEqual({
      kind: 'ok',
      fullName,
      id: '',
      avatarUrl: null,
    });
  });

  it('reads the id and the avatar URL beside the name', () => {
    const fullName = buildFullName();
    const avatarUrl = buildAvatarUrl();

    expect(ok({ data: { meUser: { initials: fullName, id: 'iri', avatarUrl } } })).toEqual({
      kind: 'ok',
      fullName,
      id: 'iri',
      avatarUrl,
    });
  });

  it.each([
    ['a null avatar URL and a numeric id', { id: 7, avatarUrl: null }],
    ['a non-string avatar URL', { id: 7, avatarUrl: 42 }],
  ])('reads %s as no avatar and no id', (_name, fields) => {
    const fullName = buildFullName();

    expect(ok({ data: { meUser: { initials: fullName, ...fields } } })).toEqual({
      kind: 'ok',
      fullName,
      id: '',
      avatarUrl: null,
    });
  });

  it.each([
    ['a 401 status', 401, 'unauthorized'],
    ['a 300 status', 300, 'unavailable'],
    ['a 403 status', 403, 'unavailable'],
    ['a 500 status', 500, 'unavailable'],
  ] as const)('fails %s as an HTTP error, whatever the body says', (_name, status, reason) => {
    const parsed = ok(userBody(buildFullName()), status);

    expect(parsed).toEqual({ kind: 'failed', reason, error: expect.any(ApiError) });
    expect(parsed.kind === 'failed' && parsed.error).toMatchObject({
      status,
      code: 'UNKNOWN_ERROR',
      message: `Response not successful: Received status code ${status}`,
    });
  });

  it('accepts a 299 status as a successful response', () => {
    const fullName = buildFullName();

    expect(ok(userBody(fullName), 299)).toEqual(parsedOk(fullName));
  });

  it('fails a body that is not JSON', () => {
    const parsed = parser.parse({ status: 200, text: '<html>' });

    expect(parsed).toEqual({ kind: 'failed', reason: 'unavailable', error: expect.any(ApiError) });
    expect(parsed.kind === 'failed' && parsed.error).toMatchObject({
      status: 200,
      code: 'UNKNOWN_ERROR',
      message: 'Failed to parse JSON response',
    });
  });

  it.each([
    ['an envelope with neither data nor errors', {}],
    ['a non-object body', 'text'],
    ['a null body', null],
    ['null data', { data: null }],
    ['a string in place of data', { data: 'users' }],
    [
      'the users connection instead of meUser',
      { data: { users: { edges: [{ node: { initials: 'Олена Петренко' } }] } } },
    ],
    ['a string in place of meUser', { data: { meUser: 'Олена Петренко' } }],
    ['a null meUser', { data: { meUser: null } }],
    ['a node without initials', { data: { meUser: { id: 'u' } } }],
    ['non-string initials', { data: { meUser: { initials: 7 } } }],
  ])('fails %s as a response that is not a user', (_name, body) => {
    const parsed = ok(body, 202);

    expect(parsed).toEqual({ kind: 'failed', reason: 'unavailable', error: expect.any(ApiError) });
    expect(parsed.kind === 'failed' && parsed.error).toMatchObject({
      status: 202,
      code: 'UNKNOWN_ERROR',
      message: 'Response did not match the expected schema',
    });
  });

  it('fails GraphQL errors as one API error that carries them all', () => {
    const errors = [{ message: 'Internal server error' }, { message: 'second' }];
    const parsed = ok({ data: null, errors });

    expect(parsed).toEqual({ kind: 'failed', reason: 'unavailable', error: expect.any(ApiError) });
    expect(parsed.kind === 'failed' && parsed.error).toMatchObject({
      message: 'The CurrentUser query returned GraphQL errors',
      code: 'UNKNOWN_ERROR',
      status: 200,
      cause: errors,
    });
  });

  it('reads an extension status of 401 on the first GraphQL error as a denied session', () => {
    const first = { message: 'Nope', extensions: { status: 401 } };

    expect(ok({ errors: [first, { message: 'later' }] })).toMatchObject({
      kind: 'failed',
      reason: 'denied',
    });
  });

  it.each([
    ['another message', { message: 'Access denied' }],
    ['another extension status', { message: 'Nope', extensions: { status: 403 } }],
    ['an Access Denied. message', { message: 'Access Denied.' }],
    ['a null first error', null],
    ['a string first error', 'Access Denied.'],
  ])('reads %s on the first GraphQL error as unavailable', (_name, first) => {
    expect(ok({ errors: [first, { message: 'Access Denied.' }] })).toMatchObject({
      kind: 'failed',
      reason: 'unavailable',
    });
  });

  it('reads only extension status 401 as denied, with a freshly loaded parser', async () => {
    const loaded = await loadParser();

    expect(
      loaded.parse({
        status: 200,
        text: JSON.stringify({
          errors: [{ message: 'Unauthorized', extensions: { status: 401 } }],
        }),
      })
    ).toMatchObject({ kind: 'failed', reason: 'denied' });
    expect(
      loaded.parse({
        status: 200,
        text: JSON.stringify({ errors: [{ message: 'Access Denied.' }] }),
      })
    ).toMatchObject({ kind: 'failed', reason: 'unavailable' });
  });

  it.each([
    [
      'GraphQL errors',
      JSON.stringify({ errors: [{ message: 'Internal server error' }] }),
      'The CurrentUser query returned GraphQL errors',
    ],
    ['an unparseable body', '<html>', 'Failed to parse JSON response'],
    ['a body that is not a user', '{}', 'Response did not match the expected schema'],
  ])('words the failure for %s with a freshly loaded parser', async (_name, text, message) => {
    const loaded = await loadParser();
    const parsed = loaded.parse({ status: 200, text });

    expect(parsed.kind === 'failed' && parsed.error.message).toBe(message);
  });
});
