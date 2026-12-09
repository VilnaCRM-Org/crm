import { create, type StoreApi } from 'zustand';

import loadIsolated from '@tests/unit/utils/isolated-module';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import sessionStore, { SessionStore } from '@vilnacrm/crm-platform/session';
import type { PlatformSession, SessionState } from '@vilnacrm/crm-platform/session/types';

import resetPlatformStores from '../utils/reset-platform-stores';

const SIGNED_OUT: SessionState = { token: null, refreshToken: null, email: '' };

const createState = (): StoreApi<SessionState> => create<SessionState>()(() => ({ ...SIGNED_OUT }));

const sessionOver = (state: StoreApi<SessionState>): PlatformSession => new SessionStore(state);

describe('SessionStore', () => {
  beforeEach(() => resetPlatformStores());

  it('starts signed out when the module loads inside the test', async () => {
    const { default: loaded, SIGNED_OUT_SESSION } = await loadIsolated(
      () => import('@/platform/session/use-session-state')
    );

    expect(SIGNED_OUT_SESSION).toEqual(SIGNED_OUT);
    expect(loaded.getState()).toEqual(SIGNED_OUT);
  });

  it('keeps a seed(null) session signed out while a subscriber listens', () => {
    const state = createState();
    const store = sessionOver(state);
    const listener = jest.fn();
    store.subscribe(listener);

    store.seed(null);

    expect(store.token()).toBeNull();
    expect(store.refreshToken()).toBeNull();
    expect(state.getState()).toEqual(SIGNED_OUT);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('seeds a token with no refresh token and no email', () => {
    const state = createState();
    state.setState({ token: 'old', refreshToken: 'old-refresh', email: 'old@example.com' });

    sessionOver(state).seed('seeded');

    expect(state.getState()).toEqual({ token: 'seeded', refreshToken: null, email: '' });
  });

  it('establishes a grant with its refresh token and email, notifying once', () => {
    const state = createState();
    const store = sessionOver(state);
    const listener = jest.fn();
    store.subscribe(listener);

    store.establish({ token: 'access', refreshToken: 'refresh', email: 'user@example.com' });

    expect(state.getState()).toEqual({
      token: 'access',
      refreshToken: 'refresh',
      email: 'user@example.com',
    });
    expect(store.token()).toBe('access');
    expect(store.refreshToken()).toBe('refresh');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps the email of the session it renews when a grant carries none', () => {
    const state = createState();
    const store = sessionOver(state);
    store.establish({ token: 'first', refreshToken: 'r1', email: 'first@example.com' });

    store.establish({ token: 'second', refreshToken: 'r2' });

    expect(state.getState()).toEqual({
      token: 'second',
      refreshToken: 'r2',
      email: 'first@example.com',
    });
  });

  it('starts a grant without an email from a signed-out session with an empty email', () => {
    const state = createState();

    sessionOver(state).establish({ token: 'access', refreshToken: null });

    expect(state.getState()).toEqual({ token: 'access', refreshToken: null, email: '' });
  });

  it('ends a session once, clearing it and the observability user', () => {
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const state = createState();
    const store = sessionOver(state);
    store.establish({ token: 'access', refreshToken: 'refresh', email: 'user@example.com' });
    const listener = jest.fn();
    store.subscribe(listener);

    store.end('signed-out');

    expect(state.getState()).toEqual(SIGNED_OUT);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(clearUser).toHaveBeenCalledTimes(1);
    clearUser.mockRestore();
  });

  it('stops notifying a listener once it unsubscribes', () => {
    const store = sessionOver(createState());
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    store.establish({ token: 'access', refreshToken: null });

    expect(listener).not.toHaveBeenCalled();
  });

  it('serves one shared store as the ./session key', () => {
    sessionStore.establish({ token: 'shared', refreshToken: 'shared-refresh' });

    expect(sessionStore).toBeInstanceOf(SessionStore);
    expect(sessionStore.token()).toBe('shared');
    expect(sessionStore.refreshToken()).toBe('shared-refresh');
  });

  it('is signed out again after the platform stores reset', () => {
    sessionStore.establish({ token: 'shared', refreshToken: 'shared-refresh' });

    resetPlatformStores();

    expect(sessionStore.token()).toBeNull();
    expect(sessionStore.refreshToken()).toBeNull();
  });
});
