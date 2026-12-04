import '../../../../setup';
import ResponseParser from '@/modules/user/features/settings/utils/current-user-response-parser';
import { buildAvatarUrl, buildUserNode } from '@tests/builders';

const parser = new ResponseParser();

const parse = (body: unknown, status = 200): ReturnType<typeof parser.parse> =>
  parser.parse({ status, text: JSON.stringify(body) });

describe('CurrentUserResponseParser (integration)', () => {
  it('reads the initials of meUser as the full name', () => {
    const node = buildUserNode();

    expect(parse({ data: { meUser: node }, errors: [] })).toEqual({
      kind: 'ok',
      fullName: node.initials,
      id: node.id,
      avatarUrl: null,
    });
  });

  it('reads the photo URL of meUser when it has one', () => {
    const avatarUrl = buildAvatarUrl();
    const node = { ...buildUserNode(), avatarUrl };

    expect(parse({ data: { meUser: node } })).toMatchObject({ id: node.id, avatarUrl });
  });

  it('reads a user without a string id or photo URL as no id and no photo', () => {
    const node = { ...buildUserNode(), id: 7, avatarUrl: 7 };

    expect(parse({ data: { meUser: node } })).toEqual({
      kind: 'ok',
      fullName: node.initials,
      id: '',
      avatarUrl: null,
    });
  });

  it.each([
    [401, 'unauthorized'],
    [500, 'unavailable'],
  ] as const)('reads a %s status as %s', (status, reason) => {
    expect(parse({}, status)).toMatchObject({ kind: 'failed', reason });
  });

  it.each([
    ['a body that is not JSON', { status: 200, text: '{' }],
    ['a null body', { status: 200, text: 'null' }],
    ['a null user', { status: 200, text: '{"data":{"meUser":null}}' }],
    [
      'the users connection',
      { status: 200, text: '{"data":{"users":{"edges":[{"node":{"initials":"A B"}}]}}}' },
    ],
    ['non-string initials', { status: 200, text: '{"data":{"meUser":{"initials":1}}}' }],
  ])('reads %s as unavailable', (_name, response) => {
    expect(parser.parse(response)).toMatchObject({ kind: 'failed', reason: 'unavailable' });
  });

  it.each([
    ['an Access Denied. message', { message: 'Access Denied.' }, 'unavailable'],
    ['an extension status of 401', { extensions: { status: 401 } }, 'denied'],
    ['another error', { message: 'boom' }, 'unavailable'],
  ] as const)('reads %s on the first GraphQL error as %s', (_name, first, reason) => {
    expect(parse({ errors: [first] })).toMatchObject({ kind: 'failed', reason });
  });
});
