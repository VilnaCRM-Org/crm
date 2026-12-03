import { HttpResponse, type JsonBodyType } from 'msw';

import '../../../../setup';
import currentUserSource from '@/modules/user/features/settings/utils/current-user-source';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken, buildUserNode } from '@tests/builders';

import { answerProfileOperation } from '../../../../mocks/profile-operations';
import server from '../../../../mocks/server';

const freshSignal = (): AbortSignal => new AbortController().signal;

const answerJson = (body: JsonBodyType, status = 200): ReturnType<typeof answerProfileOperation> =>
  answerProfileOperation('CurrentUser', { respond: () => HttpResponse.json(body, { status }) });

const read = (): ReturnType<typeof currentUserSource.read> =>
  currentUserSource.read(authSessionProvider, freshSignal());

describe('currentUserSource over msw (integration)', () => {
  let token: string;

  beforeEach(() => {
    token = buildToken();
    useAuthStore.setState({ ...CLEARED_AUTH_STATE, token });
  });

  afterEach(() => {
    server.resetHandlers();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
  });

  it('reads the signed-in user with the session token and maps the display name', async () => {
    const node = buildUserNode({ initials: 'Koval Anna Petrivna' });
    const answered = answerJson({ data: { meUser: node } });

    await expect(read()).resolves.toEqual({
      kind: 'ok',
      identity: { displayName: 'Anna Koval', monogram: 'AK', id: node.id, avatarUrl: null },
    });
    expect(answered[0]?.authorization).toBe(`Bearer ${token}`);
  });

  it('ends the session the 401 answered and reports it ended', async () => {
    answerProfileOperation('CurrentUser', {
      respond: () => new HttpResponse(null, { status: 401 }),
    });

    await expect(read()).resolves.toEqual({ kind: 'failed', reason: 'session_ended' });
    expect(useAuthStore.getState().token).toBeNull();
  });

  it('keeps a newer session when the 401 answered an older token', async () => {
    const newer = buildToken();
    answerProfileOperation('CurrentUser', {
      respond: () => {
        useAuthStore.setState({ token: newer });
        return new HttpResponse(null, { status: 401 });
      },
    });

    await expect(read()).resolves.toEqual({ kind: 'failed', reason: 'session_ended' });
    expect(useAuthStore.getState().token).toBe(newer);
  });

  it('reports a session without a token as ended and sends nothing', async () => {
    const answered = answerJson({ data: null });
    useAuthStore.setState({ token: null });

    await expect(read()).resolves.toEqual({ kind: 'failed', reason: 'session_ended' });
    expect(answered).toHaveLength(0);
  });

  it.each([
    ['an Access Denied. message', { message: 'Access Denied.' }, 'unavailable'],
    ['an extension status of 401', { message: 'x', extensions: { status: 401 } }, 'session_ended'],
    ['another GraphQL error', { message: 'x', extensions: { status: 500 } }, 'unavailable'],
  ] as const)('reads %s on the first GraphQL error', async (_name, first, reason) => {
    answerJson({ data: null, errors: [first] });

    await expect(read()).resolves.toEqual({ kind: 'failed', reason });
    expect(useAuthStore.getState().token).toBe(token);
  });

  it.each([
    ['a server error', (): Response => new HttpResponse(null, { status: 503 })],
    ['a body that is not JSON', (): Response => new HttpResponse('<html>', { status: 200 })],
    ['an empty envelope', (): Response => HttpResponse.json({})],
    ['a null body', (): Response => HttpResponse.json(null)],
    [
      'the users connection',
      (): Response =>
        HttpResponse.json({ data: { users: { edges: [{ node: buildUserNode() }] } } }),
    ],
    ['no user', (): Response => HttpResponse.json({ data: { meUser: null } })],
    ['a transport failure', (): Response => HttpResponse.error()],
  ])('reports %s as unavailable and keeps the session', async (_name, respond) => {
    answerProfileOperation('CurrentUser', { respond });

    await expect(read()).resolves.toEqual({ kind: 'failed', reason: 'unavailable' });
    expect(useAuthStore.getState().token).toBe(token);
  });

  it('reports an aborted read as unavailable though the user arrives later', async () => {
    answerProfileOperation('CurrentUser', {
      delayMs: 50,
      respond: () =>
        HttpResponse.json({
          data: { meUser: buildUserNode({ initials: 'Koval Anna' }) },
        }),
    });
    const controller = new AbortController();

    const reading = currentUserSource.read(authSessionProvider, controller.signal);
    controller.abort();

    await expect(reading).resolves.toEqual({ kind: 'failed', reason: 'unavailable' });
    expect(useAuthStore.getState().token).toBe(token);
  });

  it('keeps the session when a 401 arrives for a read its caller already aborted', async () => {
    const controller = new AbortController();
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      controller.abort();
      return new Response(null, { status: 401 });
    });

    await expect(currentUserSource.read(authSessionProvider, controller.signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'unavailable',
    });
    expect(useAuthStore.getState().token).toBe(token);
  });
});
