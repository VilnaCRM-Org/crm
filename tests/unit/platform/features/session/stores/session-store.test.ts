import { create, type StoreApi } from 'zustand';

import * as demoRestore from '@/platform/features/session/utils/sandbox-demo-restore-source';
import { SessionRenewalProvider } from '@/platform/features/session/utils/session-renewal-provider';
import loadIsolated from '@tests/unit/utils/isolated-module';
import observabilityCore from '@vilnacrm/platform-module/observability';
import sessionStore, { SessionStore } from '@vilnacrm/platform-module/session';
import type { PlatformSession, SessionState } from '@vilnacrm/platform-module/session/types';

import resetPlatformStores from '../../../utils/reset-platform-stores';

const SIGNED_OUT: SessionState = { token: null, refreshToken: null, email: '' };

const createState = (): StoreApi<SessionState> => create<SessionState>()(() => ({ ...SIGNED_OUT }));

const sessionOver = (
  state: StoreApi<SessionState>,
  renewal: SessionRenewalProvider = new SessionRenewalProvider(),
  demo: demoRestore.SandboxDemoRestoreSource = new demoRestore.SandboxDemoRestoreSource({
    localStorage,
  })
): PlatformSession => new SessionStore(state, renewal, demo);

describe('SessionStore', () => {
  beforeEach(() => resetPlatformStores());

  it('starts signed out when the module loads inside the test', async () => {
    const { default: loaded, SIGNED_OUT_SESSION } = await loadIsolated(
      () => import('@/platform/features/session/hooks/use-session-state')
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

  it('ends an already-ended session without notifying again', () => {
    const state = createState();
    const store = sessionOver(state);
    store.establish({ token: 'access', refreshToken: 'refresh', email: 'user@example.com' });
    store.end('signed-out');
    const listener = jest.fn();
    store.subscribe(listener);

    store.end('signed-out');

    expect(state.getState()).toEqual(SIGNED_OUT);
    expect(listener).not.toHaveBeenCalled();
  });

  it('forgets a remembered sandbox demo session when it ends', () => {
    const demo = new demoRestore.SandboxDemoRestoreSource({ localStorage });
    const forget = jest.spyOn(demo, 'forget');
    const store = sessionOver(createState(), new SessionRenewalProvider(), demo);

    store.end('signed-out');

    expect(forget).toHaveBeenCalledTimes(1);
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

describe('SessionStore renewal', () => {
  beforeEach(() => resetPlatformStores());

  const renewing = (kind: 'refreshed' | 'refused' | 'transient'): jest.Mock =>
    jest.fn().mockResolvedValue(kind);

  it('answers refused for any token while no renewer is provided', async () => {
    const store = sessionOver(createState());
    store.establish({ token: 'access', refreshToken: 'refresh' });

    await expect(store.rejected('access')).resolves.toBe('refused');
    await expect(store.rejected('older')).resolves.toBe('refused');
  });

  it('answers refused without renewing once the session has ended', async () => {
    const refresh = renewing('refreshed');
    const store = sessionOver(createState());
    store.provide({ refresh, signOut: jest.fn() });

    await expect(store.rejected('access')).resolves.toBe('refused');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('renews the current token through the provided renewer', async () => {
    const refresh = renewing('transient');
    const store = sessionOver(createState());
    store.provide({ refresh, signOut: jest.fn() });
    store.establish({ token: 'access', refreshToken: 'refresh' });

    await expect(store.rejected('access')).resolves.toBe('transient');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('answers refreshed for a token another refresh already replaced', async () => {
    const refresh = renewing('refused');
    const store = sessionOver(createState());
    store.provide({ refresh, signOut: jest.fn() });
    store.establish({ token: 'newer', refreshToken: 'refresh' });

    await expect(store.rejected('older')).resolves.toBe('refreshed');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('provides the renewer to the shared renewal the platform hooks use', async () => {
    const refresh = renewing('refreshed');
    const renewal = new SessionRenewalProvider();

    sessionOver(createState(), renewal).provide({ refresh, signOut: jest.fn() });

    await expect(renewal.refresh()).resolves.toBe('refreshed');
  });
});
