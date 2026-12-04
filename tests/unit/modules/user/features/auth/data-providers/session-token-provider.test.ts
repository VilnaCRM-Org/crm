import 'reflect-metadata';
import type { StoreApi } from 'zustand';
import { createStore } from 'zustand/vanilla';

import type GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import SessionTokenProvider from '@auth/data-providers/session-token-provider';
import type RestSignOutRepository from '@auth/repositories/rest-sign-out-repository';
import type SessionLinkFactory from '@auth/repositories/session-link-factory';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import type { AuthState } from '@auth/types/auth-store';
import type { SessionRefreshResult } from '@auth/types/session/session-refresh';
import { buildToken } from '@tests/builders';

interface Harness {
  readonly session: SessionTokenProvider;
  readonly authStore: StoreApi<AuthState>;
  readonly refresh: jest.Mock;
  readonly signOut: jest.Mock;
  readonly endSessionFor: jest.Mock;
}

const harness = (state: Partial<AuthState> = {}): Harness => {
  const authStore = createStore<AuthState>()(() => ({ ...CLEARED_AUTH_STATE, ...state }));
  const refresh = jest.fn();
  const signOut = jest.fn();
  const endSessionFor = jest.fn();
  const session = new SessionTokenProvider({
    provider: { refresh } as unknown as GraphQLSignInProvider,
    signOutRepository: { signOut } as unknown as RestSignOutRepository,
    authStore,
    sessionLink: { endSessionFor } as unknown as SessionLinkFactory,
  });
  return { session, authStore, refresh, signOut, endSessionFor };
};

const signedIn = (): Partial<AuthState> => ({ token: buildToken(), refreshToken: buildToken() });

const deferred = (): {
  promise: Promise<SessionRefreshResult>;
  resolve: (result: SessionRefreshResult) => void;
} => {
  let resolve: (result: SessionRefreshResult) => void = () => undefined;
  const promise = new Promise<SessionRefreshResult>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
};

describe('SessionTokenProvider.refresh', () => {
  it('rotates the held refresh token and replaces both tokens', async () => {
    const state = signedIn();
    const h = harness(state);
    const rotated = { kind: 'refreshed', token: buildToken(), refreshToken: buildToken() } as const;
    h.refresh.mockResolvedValue(rotated);

    await expect(h.session.refresh()).resolves.toBe(rotated);

    expect(h.refresh).toHaveBeenCalledWith(state.refreshToken);
    expect(h.authStore.getState()).toEqual({
      ...CLEARED_AUTH_STATE,
      token: rotated.token,
      refreshToken: rotated.refreshToken,
    });
    expect(h.endSessionFor).not.toHaveBeenCalled();
  });

  it('sends one refresh for two concurrent triggers and hands both the same result', async () => {
    const h = harness(signedIn());
    const pending = deferred();
    h.refresh.mockReturnValue(pending.promise);

    const first = h.session.refresh();
    const second = h.session.refresh();
    pending.resolve({ kind: 'transient' });

    await expect(Promise.all([first, second])).resolves.toEqual([
      { kind: 'transient' },
      { kind: 'transient' },
    ]);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  it('starts a new refresh for a session that changed while an old one is in flight', async () => {
    const h = harness(signedIn());
    const old = deferred();
    const fresh = deferred();
    h.refresh.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
    const first = h.session.refresh();
    const replaced = signedIn();
    h.authStore.setState(replaced);

    const second = h.session.refresh();
    expect(second).not.toBe(first);
    expect(h.refresh).toHaveBeenLastCalledWith(replaced.refreshToken);

    old.resolve({ kind: 'transient' });
    await first;
    expect(h.session.refresh()).toBe(second);

    const rotated = { kind: 'refreshed', token: buildToken(), refreshToken: buildToken() } as const;
    fresh.resolve(rotated);
    await expect(second).resolves.toBe(rotated);
    expect(h.refresh).toHaveBeenCalledTimes(2);
    expect(h.authStore.getState()).toMatchObject({ token: rotated.token });
  });

  it('starts a new refresh once the previous one has settled', async () => {
    const h = harness(signedIn());
    h.refresh.mockResolvedValue({ kind: 'transient' });

    await h.session.refresh();
    await h.session.refresh();

    expect(h.refresh).toHaveBeenCalledTimes(2);
  });

  it('starts a new refresh after a settled one even when it was refused', async () => {
    const h = harness(signedIn());
    h.refresh.mockResolvedValue({ kind: 'refused' });

    await h.session.refresh();
    h.authStore.setState(signedIn());
    await h.session.refresh();

    expect(h.refresh).toHaveBeenCalledTimes(2);
  });

  it('ends the session the way a 401 does when the refresh is refused', async () => {
    const state = signedIn();
    const h = harness(state);
    h.refresh.mockResolvedValue({ kind: 'refused' });

    await expect(h.session.refresh()).resolves.toEqual({ kind: 'refused' });

    expect(h.endSessionFor).toHaveBeenCalledTimes(1);
    expect(h.endSessionFor).toHaveBeenCalledWith(state.token);
  });

  it('keeps the session untouched on a transient failure', async () => {
    const state = signedIn();
    const h = harness(state);
    h.refresh.mockResolvedValue({ kind: 'transient' });

    await h.session.refresh();

    expect(h.endSessionFor).not.toHaveBeenCalled();
    expect(h.authStore.getState()).toEqual({ ...CLEARED_AUTH_STATE, ...state });
  });

  it('ends a session that holds no refresh token without asking the API', async () => {
    const token = buildToken();
    const h = harness({ token });

    await expect(h.session.refresh()).resolves.toEqual({ kind: 'refused' });

    expect(h.refresh).not.toHaveBeenCalled();
    expect(h.endSessionFor).toHaveBeenCalledWith(token);
  });

  it.each<[string, SessionRefreshResult]>([
    ['a rotated pair', { kind: 'refreshed', token: buildToken(), refreshToken: buildToken() }],
    ['a refusal', { kind: 'refused' }],
  ])(
    'drops %s and answers transient when the session changed while the refresh was in flight',
    async (_label, result) => {
      const h = harness(signedIn());
      const pending = deferred();
      h.refresh.mockReturnValue(pending.promise);
      const refreshing = h.session.refresh();
      const replaced = signedIn();

      h.authStore.setState(replaced);
      pending.resolve(result);

      await expect(refreshing).resolves.toEqual({ kind: 'transient' });
      expect(h.authStore.getState()).toEqual({ ...CLEARED_AUTH_STATE, ...replaced });
      expect(h.endSessionFor).not.toHaveBeenCalled();
    }
  );
});

describe('SessionTokenProvider.rejected', () => {
  it('reads the token the store holds now', () => {
    const state = signedIn();
    const h = harness(state);

    expect(h.session.token()).toBe(state.token);
  });

  it('refreshes the session the rejected token still belongs to', async () => {
    const state = signedIn();
    const h = harness(state);
    h.refresh.mockResolvedValue({ kind: 'refused' });

    await expect(h.session.rejected(state.token ?? null)).resolves.toBe('refused');

    expect(h.refresh).toHaveBeenCalledWith(state.refreshToken);
  });

  it('answers transient when another session replaced it during the refresh', async () => {
    const state = signedIn();
    const h = harness(state);
    const pending = deferred();
    h.refresh.mockReturnValue(pending.promise);
    const answer = h.session.rejected(state.token ?? null);

    h.authStore.setState(signedIn());
    pending.resolve({ kind: 'refreshed', token: buildToken(), refreshToken: buildToken() });

    await expect(answer).resolves.toBe('transient');
  });

  it('answers refreshed without a refresh when a newer token already replaced it', async () => {
    const h = harness(signedIn());

    await expect(h.session.rejected(buildToken())).resolves.toBe('refreshed');

    expect(h.refresh).not.toHaveBeenCalled();
  });

  it.each([null, 'stale-token'])(
    'answers refused without a refresh when no session is left (rejected %s)',
    async (token) => {
      const h = harness();

      await expect(h.session.rejected(token)).resolves.toBe('refused');

      expect(h.refresh).not.toHaveBeenCalled();
    }
  );
});

describe('SessionTokenProvider.signOut', () => {
  it('signs the held access token out on the server', async () => {
    const token = buildToken();
    const h = harness({ token });
    h.signOut.mockResolvedValue(undefined);

    await h.session.signOut();

    expect(h.signOut).toHaveBeenCalledTimes(1);
    expect(h.signOut).toHaveBeenCalledWith(token);
  });

  it('settles when the server sign-out fails', async () => {
    const h = harness({ token: buildToken() });
    h.signOut.mockRejectedValue(new Error(buildToken()));

    await expect(h.session.signOut()).resolves.toBeUndefined();
  });

  it('calls nothing when no session is held', async () => {
    const h = harness();

    await h.session.signOut();

    expect(h.signOut).not.toHaveBeenCalled();
  });
});
