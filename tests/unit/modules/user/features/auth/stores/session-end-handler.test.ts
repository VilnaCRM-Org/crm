import { create } from 'zustand';

import { SandboxDemoRestoreSource } from '@/platform/session/sandbox-demo-restore-source';
import { SessionRenewalProvider } from '@/platform/session/session-renewal-provider';
import { SessionStore } from '@/platform/session/session-store';
import SessionEndHandler from '@auth/stores/session-end-handler';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import type { AuthState } from '@auth/types/auth-store';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import sessionStore from '@vilnacrm/crm-platform/session';
import type { PlatformSession, SessionState } from '@vilnacrm/crm-platform/session/types';

const STALE: AuthState = {
  ...CLEARED_AUTH_STATE,
  twoFactorStatus: 'enabled',
  recoveryCodesRemaining: 1,
};

const session = (): PlatformSession =>
  new SessionStore(
    create<SessionState>()(() => ({ token: null, refreshToken: null, email: '' })),
    new SessionRenewalProvider(),
    new SandboxDemoRestoreSource({ localStorage })
  );

describe('SessionEndHandler', () => {
  afterEach(() => {
    resetClientStores();
    jest.restoreAllMocks();
  });

  it('clears the auth state when a held session ends', () => {
    const platform = session();
    platform.establish({ token: buildToken(), refreshToken: null });
    const setState = jest.fn();
    new SessionEndHandler(platform, { setState }, CLEARED_AUTH_STATE).attach();

    platform.end('signed-out');

    expect(setState).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledWith(CLEARED_AUTH_STATE);
  });

  it('keeps the auth state through a refresh and a sign-in', () => {
    const platform = session();
    const setState = jest.fn();
    new SessionEndHandler(platform, { setState }, CLEARED_AUTH_STATE).attach();

    platform.establish({ token: buildToken(), refreshToken: null });
    platform.establish({ token: buildToken(), refreshToken: null });

    expect(setState).not.toHaveBeenCalled();
  });

  it('keeps a pending challenge when a session that never started is cleared again', () => {
    const platform = session();
    const setState = jest.fn();
    new SessionEndHandler(platform, { setState }, CLEARED_AUTH_STATE).attach();

    platform.seed(null);
    platform.end('signed-out');

    expect(setState).not.toHaveBeenCalled();
  });

  it('stops clearing once it is detached', () => {
    const platform = session();
    platform.establish({ token: buildToken(), refreshToken: null });
    const setState = jest.fn();
    const detach = new SessionEndHandler(platform, { setState }, CLEARED_AUTH_STATE).attach();

    detach();
    platform.end('signed-out');

    expect(setState).not.toHaveBeenCalled();
  });

  it('is attached to the platform session by the auth store', () => {
    sessionStore.establish({ token: buildToken(), refreshToken: null });
    useAuthStore.setState(STALE);

    sessionStore.end('signed-out');

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
  });
});
