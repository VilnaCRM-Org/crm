import AuthStoreSelectors from '@auth/stores/auth-store-selectors';
import type { AuthState } from '@auth/types/auth-store';

const base: AuthState = {
  user: { email: 'a@b.c' },
  loginLoading: true,
  loginError: { kind: 'unknown', displayMessage: 'x', retryable: true },
  registerLoading: false,
  registerError: { kind: 'conflict', displayMessage: 'y', retryable: false },
  twoFactorStatus: 'unknown',
  pendingSessionId: null,
  recoveryCodesRemaining: null,
};

describe('AuthStoreSelectors', () => {
  it('keeps its six public methods and gains none for the session or the two-factor status', () => {
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(AuthStoreSelectors)).filter(
      (name) => name !== 'constructor'
    );

    expect(methods.sort()).toEqual([
      'loginError',
      'loginLoading',
      'registerError',
      'registerLoading',
      'registerRetryable',
      'registerUser',
    ]);
  });

  it('reads scalar state', () => {
    expect(AuthStoreSelectors.loginLoading(base)).toBe(true);
    expect(AuthStoreSelectors.registerLoading(base)).toBe(false);
  });

  it('reads structured errors, user, and derived retryable', () => {
    expect(AuthStoreSelectors.loginError(base)?.displayMessage).toBe('x');
    expect(AuthStoreSelectors.registerError(base)?.kind).toBe('conflict');
    expect(AuthStoreSelectors.registerUser(base)).toEqual({ email: 'a@b.c' });
    expect(AuthStoreSelectors.registerRetryable(base)).toBe(false);
  });

  it('handles a null register error', () => {
    const state: AuthState = { ...base, registerError: null };
    expect(AuthStoreSelectors.registerError(state)).toBeNull();
    expect(AuthStoreSelectors.registerRetryable(state)).toBeUndefined();
  });
});
