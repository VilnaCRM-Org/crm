import { HttpResponse, type JsonBodyType } from 'msw';

import '../../../../setup';
import '@tests/utils/shell-container';
import currentUserSource from '@/modules/user/features/settings/utils/current-user-source';
import useSessionState from '@/platform/features/session/hooks/use-session-state';
import sessionRenewalProvider from '@/platform/features/session/utils/session-renewal-provider';
import sessionRenewalAdapter from '@auth/data-providers/session-renewal-adapter';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken, buildUserNode } from '@tests/builders';
import sessionStore from '@vilnacrm/crm-platform/session';

import { answerProfileOperation } from '../../../../mocks/profile-operations';
import server from '../../../../mocks/server';
import { answerRefresh } from '../../../../mocks/sign-in-operations';

const freshSignal = (): AbortSignal => new AbortController().signal;

const answerJson = (body: JsonBodyType, status = 200): ReturnType<typeof answerProfileOperation> =>
  answerProfileOperation('CurrentUser', { respond: () => HttpResponse.json(body, { status }) });

const read = (): ReturnType<typeof currentUserSource.read> =>
  currentUserSource.read(sessionStore, freshSignal());

describe('currentUserSource over msw (integration)', () => {
  let token: string;

  beforeEach(() => {
    token = buildToken();
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.provide(sessionRenewalAdapter);
    sessionStore.establish({ token, refreshToken: null });
  });

  afterEach(() => {
    server.resetHandlers();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
    sessionRenewalProvider.provide(null);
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

  it('refreshes the session behind a 401 and reads again with the rotated token', async () => {
    const rotated = { token: buildToken(), refreshToken: buildToken() };
    useSessionState.setState({ refreshToken: buildToken() });
    answerRefresh(() =>
      HttpResponse.json({
        data: {
          refreshTokenUser: {
            user: { accessToken: rotated.token, refreshToken: rotated.refreshToken },
          },
        },
      })
    );
    const answered = answerProfileOperation('CurrentUser', {
      respond: () =>
        answered.length === 1
          ? new HttpResponse(null, { status: 401 })
          : HttpResponse.json({ data: { meUser: buildUserNode({ initials: 'Koval Anna' }) } }),
    });

    await expect(read()).resolves.toMatchObject({ kind: 'ok' });
    expect(answered.map((request) => request.authorization)).toEqual([
      `Bearer ${token}`,
      `Bearer ${rotated.token}`,
    ]);
  });

  it('reports unavailable when the read with the rotated token is refused too', async () => {
    useSessionState.setState({ refreshToken: buildToken() });
    answerRefresh(() =>
      HttpResponse.json({
        data: {
          refreshTokenUser: { user: { accessToken: buildToken(), refreshToken: buildToken() } },
        },
      })
    );
    const answered = answerProfileOperation('CurrentUser', {
      respond: () => new HttpResponse(null, { status: 401 }),
    });

    await expect(read()).resolves.toEqual({ kind: 'failed', reason: 'unavailable' });
    expect(answered).toHaveLength(2);
    expect(sessionStore.token()).not.toBeNull();
  });

  it('ends the session when the refresh behind a 401 is refused', async () => {
    answerProfileOperation('CurrentUser', {
      respond: () => new HttpResponse(null, { status: 401 }),
    });

    await expect(read()).resolves.toEqual({ kind: 'failed', reason: 'session_ended' });
    expect(sessionStore.token()).toBeNull();
  });

  it('keeps a newer session when the 401 answered an older token and reads with it', async () => {
    const newer = buildToken();
    const answered = answerProfileOperation('CurrentUser', {
      respond: () => {
        if (answered.length > 1) return HttpResponse.json({ data: { meUser: buildUserNode() } });
        sessionStore.establish({ token: newer, refreshToken: null });
        return new HttpResponse(null, { status: 401 });
      },
    });

    await expect(read()).resolves.toMatchObject({ kind: 'ok' });
    expect(answered[1]?.authorization).toBe(`Bearer ${newer}`);
    expect(sessionStore.token()).toBe(newer);
  });

  it('reports a session without a token as ended and sends nothing', async () => {
    const answered = answerJson({ data: null });
    sessionStore.seed(null);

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
    expect(sessionStore.token()).toBe(token);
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
    expect(sessionStore.token()).toBe(token);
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

    const reading = currentUserSource.read(sessionStore, controller.signal);
    controller.abort();

    await expect(reading).resolves.toEqual({ kind: 'failed', reason: 'unavailable' });
    expect(sessionStore.token()).toBe(token);
  });

  it('keeps the session when a 401 arrives for a read its caller already aborted', async () => {
    const controller = new AbortController();
    jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      controller.abort();
      return new Response(null, { status: 401 });
    });

    await expect(currentUserSource.read(sessionStore, controller.signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'unavailable',
    });
    expect(sessionStore.token()).toBe(token);
  });
});
