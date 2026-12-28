import { HttpResponse } from 'msw';

import '../../../../setup';
import container from '@/config/dependency-injection-config';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import SessionTokenProvider from '@auth/data-providers/session-token-provider';
import { GraphQLSignInRepository } from '@auth/repositories';
import RestSignOutRepository from '@auth/repositories/rest-sign-out-repository';
import { AuthProviderLoader, authActions } from '@auth/stores';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';

import server from '../../../../mocks/server';
import { answerRefresh, answerSignOut } from '../../../../mocks/sign-in-operations';

const session = container.resolve<SessionTokenProvider>(AUTH_TOKENS.SessionTokenProvider);

const rotated = (accessToken: string, refreshToken: string): Response =>
  HttpResponse.json({ data: { refreshTokenUser: { user: { accessToken, refreshToken } } } });

const refusedRefresh = (): Response =>
  HttpResponse.json({
    data: null,
    errors: [
      {
        message: 'Invalid refresh token.',
        extensions: { code: 'UNAUTHORIZED', status: 401 },
      },
    ],
  });

const seedSession = (): { token: string; refreshToken: string } => {
  const seeded = { token: buildToken(), refreshToken: buildToken() };
  useAuthStore.setState({ ...CLEARED_AUTH_STATE, ...seeded });
  return seeded;
};

describe('session refresh through the container (integration)', () => {
  afterEach(() => {
    server.resetHandlers();
    useAuthStore.setState(CLEARED_AUTH_STATE);
  });

  it('resolves the provider and the sign-out repository as singletons', () => {
    expect(session).toBeInstanceOf(SessionTokenProvider);
    expect(container.resolve(AUTH_TOKENS.SessionTokenProvider)).toBe(session);
    const repository = container.resolve(AUTH_TOKENS.RestSignOutRepository);
    expect(repository).toBeInstanceOf(RestSignOutRepository);
    expect(container.resolve(AUTH_TOKENS.RestSignOutRepository)).toBe(repository);
  });

  it('rotates the held refresh token anonymously and stores the new pair', async () => {
    const seeded = seedSession();
    const next = { token: buildToken(), refreshToken: buildToken() };
    const answered = answerRefresh(() => rotated(next.token, next.refreshToken));

    await expect(session.refresh()).resolves.toEqual({ kind: 'refreshed', ...next });

    expect(answered).toEqual([
      {
        variables: {
          input: { refreshToken: seeded.refreshToken, clientMutationId: expect.any(String) },
        },
        authorization: null,
      },
    ]);
    expect(useAuthStore.getState()).toMatchObject(next);
  });

  it('sends one refresh for two concurrent triggers', async () => {
    seedSession();
    const next = { token: buildToken(), refreshToken: buildToken() };
    const answered = answerRefresh(() => rotated(next.token, next.refreshToken));

    const results = await Promise.all([session.refresh(), session.refresh()]);

    expect(answered).toHaveLength(1);
    expect(results).toEqual([
      { kind: 'refreshed', ...next },
      { kind: 'refreshed', ...next },
    ]);
  });

  it('starts a new refresh for a session replaced while the old one is in flight', async () => {
    const old = seedSession();
    const pairs = [0, 1].map(() => ({ token: buildToken(), refreshToken: buildToken() }));
    const answered = answerRefresh(() => {
      const next = pairs[answered.length - 1] ?? { token: '', refreshToken: '' };
      return rotated(next.token, next.refreshToken);
    });

    const first = session.refresh();
    const replaced = seedSession();
    const second = session.refresh();

    await expect(Promise.all([first, second])).resolves.toEqual([
      { kind: 'transient' },
      { kind: 'refreshed', ...pairs[1] },
    ]);
    expect(answered.map(({ variables }) => variables['input'])).toEqual([
      { refreshToken: old.refreshToken, clientMutationId: expect.any(String) },
      { refreshToken: replaced.refreshToken, clientMutationId: expect.any(String) },
    ]);
    expect(useAuthStore.getState()).toMatchObject(pairs[1] ?? {});
  });

  it('ends the session when user-service refuses the refresh token', async () => {
    seedSession();
    answerRefresh(refusedRefresh);

    await expect(session.refresh()).resolves.toEqual({ kind: 'refused' });

    expect(useAuthStore.getState()).toMatchObject({ token: null, refreshToken: null });
  });

  it('ends the session when user-service answers a rotation without tokens', async () => {
    seedSession();
    answerRefresh(() => HttpResponse.json({ data: { refreshTokenUser: null } }));

    await expect(session.refresh()).resolves.toEqual({ kind: 'refused' });

    expect(useAuthStore.getState().token).toBeNull();
  });

  it('answers transient for a session signed out while its refresh was in flight', async () => {
    seedSession();
    const next = { token: buildToken(), refreshToken: buildToken() };
    answerRefresh(() => {
      useAuthStore.setState(CLEARED_AUTH_STATE);
      return rotated(next.token, next.refreshToken);
    });

    await expect(session.refresh()).resolves.toEqual({ kind: 'transient' });

    expect(useAuthStore.getState()).toMatchObject({ token: null, refreshToken: null });
  });

  it('ends a session that holds no refresh token without calling user-service', async () => {
    useAuthStore.setState({ ...CLEARED_AUTH_STATE, token: buildToken() });
    const answered = answerRefresh(() => rotated(buildToken(), buildToken()));

    await expect(session.refresh()).resolves.toEqual({ kind: 'refused' });

    expect(answered).toHaveLength(0);
    expect(useAuthStore.getState().token).toBeNull();
  });

  it('resolves null from the repository when the server answers no data and no error', async () => {
    const answered = answerRefresh((): Response => HttpResponse.json({ data: null }));
    const repository = container.resolve<GraphQLSignInRepository>(
      AUTH_TOKENS.GraphQLSignInRepository
    );

    await expect(repository.refresh(buildToken())).resolves.toBeNull();
    expect(answered).toHaveLength(1);
  });

  it('keeps the session on a transient server failure', async () => {
    const seeded = seedSession();
    answerRefresh(() => new HttpResponse(null, { status: 503 }));

    await expect(session.refresh()).resolves.toEqual({ kind: 'transient' });

    expect(useAuthStore.getState()).toMatchObject(seeded);
  });

  it('keeps the session on a network failure', async () => {
    const seeded = seedSession();
    answerRefresh(() => HttpResponse.error());

    await expect(session.refresh()).resolves.toEqual({ kind: 'transient' });

    expect(useAuthStore.getState()).toMatchObject(seeded);
  });
});

describe('server sign-out through the container (integration)', () => {
  afterEach(() => {
    server.resetHandlers();
    useAuthStore.setState(CLEARED_AUTH_STATE);
  });

  it('posts an empty body with the bearer token and the session cookie, then clears', async () => {
    const { token } = seedSession();
    const answered = answerSignOut(() => new HttpResponse(null, { status: 204 }));

    await authActions.logout();

    expect(answered).toEqual([
      { authorization: `Bearer ${token}`, credentials: 'include', body: '{}' },
    ]);
    expect(useAuthStore.getState()).toMatchObject({ token: null, refreshToken: null });
  });

  it.each([
    ['a 401', (): Response => new HttpResponse(null, { status: 401 })],
    [
      'the 403 of the gateway for a caller without a role',
      (): Response =>
        HttpResponse.json({ type: '/problems/permission_missing', status: 403 }, { status: 403 }),
    ],
    ['a 500', (): Response => new HttpResponse(null, { status: 500 })],
    ['a network failure', (): Response => HttpResponse.error()],
  ])('still clears the local session after %s', async (_label, respond) => {
    seedSession();
    const answered = answerSignOut(respond);

    await expect(authActions.logout()).resolves.toBeUndefined();

    expect(answered).toHaveLength(1);
    expect(useAuthStore.getState()).toMatchObject({ token: null, refreshToken: null });
  });

  it('still clears the local session when the container cannot be loaded', async () => {
    seedSession();
    const answered = answerSignOut(() => new HttpResponse(null, { status: 204 }));
    const resolve = jest
      .spyOn(AuthProviderLoader.prototype, 'resolve')
      .mockRejectedValueOnce(new Error('chunk'));

    await expect(authActions.logout()).resolves.toBeUndefined();

    expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.SessionTokenProvider);
    expect(answered).toHaveLength(0);
    expect(useAuthStore.getState()).toMatchObject({ token: null, refreshToken: null });
    resolve.mockRestore();
  });

  it('does not call the server when no session is held', async () => {
    const answered = answerSignOut(() => new HttpResponse(null, { status: 204 }));

    await authActions.logout();

    expect(answered).toHaveLength(0);
  });
});
