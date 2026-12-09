import { renderHook, act } from '@testing-library/react';
import { create, type StoreApi } from 'zustand';

import useTwoFactorStatus from '@/modules/user/hooks/use-two-factor-status';
import twoFactorStatusStore, {
  TwoFactorStatusStore,
} from '@/modules/user/lib/two-factor/two-factor-status-store';
import useTwoFactorStatusState, {
  UNKNOWN_TWO_FACTOR_STATUS,
} from '@/modules/user/lib/two-factor/use-two-factor-status-state';
import type { TwoFactorStatusState } from '@/modules/user/types/two-factor/two-factor-status';
import sessionStore, { SessionStore } from '@/platform/features/session/stores/session-store';
import * as demoRestore from '@/platform/features/session/utils/sandbox-demo-restore-source';
import { SessionRenewalProvider } from '@/platform/features/session/utils/session-renewal-provider';
import { buildToken } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import type { PlatformSession, SessionState } from '@vilnacrm/crm-platform/session/types';

const platformSession = (): PlatformSession =>
  new SessionStore(
    create<SessionState>()(() => ({ token: null, refreshToken: null, email: '' })),
    new SessionRenewalProvider(),
    new demoRestore.SandboxDemoRestoreSource({ localStorage })
  );

const statusState = (): StoreApi<TwoFactorStatusState> =>
  create<TwoFactorStatusState>()(() => UNKNOWN_TWO_FACTOR_STATUS);

describe('TwoFactorStatusStore', () => {
  afterEach(() => {
    act(() => resetClientStores());
  });

  it('starts unknown when the module loads inside the test', async () => {
    const { default: loaded, UNKNOWN_TWO_FACTOR_STATUS: initial } = await loadIsolated(
      () => import('@/modules/user/lib/two-factor/use-two-factor-status-state')
    );

    expect(initial).toEqual({ status: 'unknown' });
    expect(loaded.getState()).toEqual({ status: 'unknown' });
  });

  it.each(['enabled', 'disabled'] as const)('records the %s status', (status) => {
    const state = statusState();
    const store = new TwoFactorStatusStore(state, platformSession());

    store.record(status);

    expect(store.status()).toBe(status);
    expect(state.getState()).toEqual({ status });
  });

  it('clears a known status once the session it belongs to ends', () => {
    const state = statusState();
    const session = platformSession();
    session.establish({ token: buildToken(), refreshToken: null });
    const store = new TwoFactorStatusStore(state, session);
    store.attach();
    store.record('enabled');

    session.end('signed-out');

    expect(store.status()).toBe('unknown');
  });

  it('keeps the status while a session is established or renewed', () => {
    const state = statusState();
    const session = platformSession();
    const store = new TwoFactorStatusStore(state, session);
    store.attach();
    store.record('enabled');

    session.establish({ token: buildToken(), refreshToken: null });
    session.establish({ token: buildToken(), refreshToken: null });

    expect(store.status()).toBe('enabled');
  });

  it('stops clearing once it is detached', () => {
    const state = statusState();
    const session = platformSession();
    session.establish({ token: buildToken(), refreshToken: null });
    const store = new TwoFactorStatusStore(state, session);
    const detach = store.attach();
    store.record('disabled');

    detach();
    session.end('signed-out');

    expect(store.status()).toBe('disabled');
  });

  it('serves one store attached to the platform session, so a new sign-in starts unknown', () => {
    sessionStore.establish({ token: buildToken(), refreshToken: null });
    twoFactorStatusStore.record('enabled');

    sessionStore.end('signed-out');
    sessionStore.establish({ token: buildToken(), refreshToken: null });

    expect(twoFactorStatusStore.status()).toBe('unknown');
    expect(useTwoFactorStatusState.getState()).toEqual({ status: 'unknown' });
  });
});

describe('useTwoFactorStatus', () => {
  afterEach(() => {
    act(() => resetClientStores());
  });

  it('reads the recorded status and records through one stable callback', () => {
    const { result, rerender } = renderHook(() => useTwoFactorStatus());
    const { record } = result.current;
    expect(result.current.status).toBe('unknown');

    act(() => result.current.record('enabled'));
    rerender();

    expect(result.current.status).toBe('enabled');
    expect(result.current.record).toBe(record);
    expect(twoFactorStatusStore.status()).toBe('enabled');
  });
});
