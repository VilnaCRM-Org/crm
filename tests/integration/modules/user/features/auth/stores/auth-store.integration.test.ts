import { http, HttpResponse } from 'msw';

import '../../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import type RegistrationAPI from '@auth/repositories/registration-api';
import { useAuthStore, AuthStoreSelectors, authActions } from '@auth/stores';
import authSessionProvider from '@auth/stores/auth-session-provider';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import {
  buildClientMutationId,
  buildCredentials,
  buildGraphqlUser,
  buildRegistrationResponse,
  buildPendingSessionId,
  buildToken,
  buildUser,
} from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import { PRELOADED_AUTH_TOKEN_WINDOW_KEY } from '@tests/utils/seed-preloaded-auth-token';
import container from '@tests/utils/shell-container';
import sessionStore from '@vilnacrm/platform-module/session';

import server, { GRAPHQL_URL } from '../../../../../mocks/server';

const registrationCredentials = buildUser();

const createUserSuccessBody = {
  data: {
    createUser: {
      user: buildGraphqlUser(),
      clientMutationId: buildClientMutationId(),
    },
  },
};

function createDelayedPromise(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

describe('Auth Store Integration', () => {
  beforeEach(() => {
    resetClientStores();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    authActions.reset();
    server.resetHandlers();
  });

  describe('initial state', () => {
    it('should have correct initial state', () => {
      const state = useAuthStore.getState();

      expect(sessionStore.token()).toBeNull();
      expect(state.loginLoading).toBe(false);
      expect(state.loginError).toBeNull();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeNull();
    });
  });

  describe('signing the session out', () => {
    it('should clear all auth state on sign-out', () => {
      const credentials = buildCredentials();
      const token = buildToken();
      sessionStore.establish({ token, refreshToken: buildToken(), email: credentials.email });
      useAuthStore.setState({
        pendingSessionId: buildPendingSessionId(),
        recoveryCodesRemaining: 2,
      });
      twoFactorStatusStore.record('enabled');

      authSessionProvider.signOut();

      const state = useAuthStore.getState();
      expect(sessionStore.token()).toBeNull();
      expect(sessionStore.refreshToken()).toBeNull();
      expect(state.loginError).toBeNull();
      expect(state.loginLoading).toBe(false);
      expect(state.registerError).toBeNull();
      expect(state.registerLoading).toBe(false);
      expect(twoFactorStatusStore.status()).toBe('unknown');
      expect(state.pendingSessionId).toBeNull();
      expect(state.recoveryCodesRemaining).toBeNull();
    });
  });

  describe('registerUser', () => {
    it('should handle successful registration', async () => {
      server.use(http.post(GRAPHQL_URL, () => HttpResponse.json(createUserSuccessBody)));

      await authActions.registerUser(registrationCredentials);

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeNull();
    });

    it('should set loading state during registration', async () => {
      server.use(
        http.post(GRAPHQL_URL, async () => {
          await createDelayedPromise(50);
          return HttpResponse.json(createUserSuccessBody);
        })
      );

      const promise = authActions.registerUser(registrationCredentials);
      expect(useAuthStore.getState().registerLoading).toBe(true);

      await promise;
      expect(useAuthStore.getState().registerLoading).toBe(false);

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeNull();
    });

    it('should handle validation error from API response', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json({
            data: {
              createUser: { user: { id: 'u', confirmed: true, email: 456, initials: 123 } },
            },
          })
        )
      );

      await authActions.registerUser(registrationCredentials);

      expect(consoleError).toHaveBeenCalledTimes(1);
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('https://go.apollo.dev/c/err')
      );

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeTruthy();
    });

    it('surfaces a register error when the payload contains no user', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

      server.use(
        http.post(GRAPHQL_URL, () => HttpResponse.json({ data: { createUser: { user: null } } }))
      );

      await authActions.registerUser(registrationCredentials);

      expect(consoleError).toHaveBeenCalledTimes(2);
      expect(consoleError).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('https://go.apollo.dev/c/err')
      );
      expect(consoleError).toHaveBeenNthCalledWith(2, 'Registration response validation failed', {
        issueCount: 1,
      });

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeTruthy();
    });

    it('should handle 400 error', async () => {
      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json({ errors: [{ message: 'Bad request' }] }, { status: 400 })
        )
      );

      await authActions.registerUser(registrationCredentials);

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeTruthy();
    });

    it('should handle 409 conflict error', async () => {
      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json({ errors: [{ message: 'User already exists' }] }, { status: 409 })
        )
      );

      await authActions.registerUser(registrationCredentials);

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toMatchObject({ kind: 'conflict' });
      expect(state.registerError).not.toHaveProperty('issues');
    });

    it('names the e-mail on the conflict reported for a registered address', async () => {
      const message = 'This email address is already registered';
      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json({
            data: { createUser: null },
            errors: [
              {
                message: `email: ${message}`,
                extensions: {
                  code: 'VALIDATION_FAILED',
                  status: 422,
                  violations: [{ path: 'email', message, code: 'EMAIL_ALREADY_REGISTERED' }],
                },
              },
            ],
          })
        )
      );

      await authActions.registerUser(registrationCredentials);

      expect(useAuthStore.getState().registerError).toMatchObject({
        kind: 'conflict',
        issues: [{ path: 'email' }],
      });
    });

    it('should handle network failure', async () => {
      server.use(http.post(GRAPHQL_URL, () => HttpResponse.error()));

      await authActions.registerUser(registrationCredentials);

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeTruthy();
    });

    it('should handle non-API errors from RegistrationAPI', async () => {
      const registrationAPI = container.resolve<RegistrationAPI>(AUTH_TOKENS.RegistrationAPI);
      jest.spyOn(registrationAPI, 'register').mockRejectedValue(new Error('Unexpected failure'));

      await authActions.registerUser(registrationCredentials);

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeTruthy();
    });

    it('should handle pre-aborted signal', async () => {
      const abortController = new AbortController();
      abortController.abort();
      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json({ errors: [{ message: 'should not surface' }] }, { status: 500 })
        )
      );

      await authActions.registerUser(registrationCredentials, abortController.signal);

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeNull();
    });
  });

  describe('selectors', () => {
    it('should select state values correctly', () => {
      const token = buildToken();
      sessionStore.establish({ token, refreshToken: null });

      const state = useAuthStore.getState();
      expect(sessionStore.token()).toBe(token);
      expect(AuthStoreSelectors.loginLoading(state)).toBe(false);
      expect(AuthStoreSelectors.loginError(state)).toBeNull();
      expect(AuthStoreSelectors.registerLoading(state)).toBe(false);
      expect(AuthStoreSelectors.registerError(state)).toBeNull();

      authSessionProvider.signOut();
      expect(sessionStore.token()).toBeNull();
    });

    it('should select registerUser from state', async () => {
      const user = buildRegistrationResponse();
      useAuthStore.setState({ user });

      const state = useAuthStore.getState();
      expect(AuthStoreSelectors.registerUser(state)).toEqual(user);

      useAuthStore.setState({ user: null });
      expect(AuthStoreSelectors.registerUser(useAuthStore.getState())).toBeNull();
    });
  });

  describe('real integration with DI container', () => {
    it('should use real RegistrationAPI from DI container', async () => {
      const registrationAPI = container.resolve<RegistrationAPI>(AUTH_TOKENS.RegistrationAPI);
      expect(registrationAPI).toBeDefined();

      server.use(http.post(GRAPHQL_URL, () => HttpResponse.json(createUserSuccessBody)));

      await authActions.registerUser(registrationCredentials);

      const state = useAuthStore.getState();
      expect(state.registerLoading).toBe(false);
      expect(state.registerError).toBeNull();
    });

    it('resetRegistration clears registration fields; retryable selector reads it', async () => {
      const token = buildToken();
      sessionStore.establish({ token, refreshToken: null });
      const pendingSessionId = buildPendingSessionId();
      useAuthStore.setState({
        pendingSessionId,
        user: { fullName: 'X', email: 'x@y.com' },
        registerError: { kind: 'unknown', displayMessage: 'oops', retryable: true },
        registerLoading: true,
      });

      expect(AuthStoreSelectors.registerRetryable(useAuthStore.getState())).toBe(true);

      authActions.resetRegistration();

      const state = useAuthStore.getState();
      expect(sessionStore.token()).toBe(token);
      expect(state.pendingSessionId).toBe(pendingSessionId);
      expect(state.user).toBeNull();
      expect(state.registerError).toBeNull();
      expect(state.registerLoading).toBe(false);
      expect(AuthStoreSelectors.registerRetryable(state)).toBeUndefined();
    });

    it('leaves the re-evaluated barrel unseeded even with an env token preset', async () => {
      const originalEnv = process.env.REACT_APP_LHCI_PRELOADED_AUTH_TOKEN;
      process.env.REACT_APP_LHCI_PRELOADED_AUTH_TOKEN = buildToken();

      try {
        await jest.isolateModulesAsync(async () => {
          const mod = await import('@auth/stores');
          const { default: session } = await import('@vilnacrm/platform-module/session');
          expect(mod.useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
          expect(session.token()).toBeNull();
        });
      } finally {
        if (originalEnv === undefined) {
          delete process.env.REACT_APP_LHCI_PRELOADED_AUTH_TOKEN;
        } else {
          process.env.REACT_APP_LHCI_PRELOADED_AUTH_TOKEN = originalEnv;
        }
      }
    });

    it('leaves the re-evaluated barrel unseeded even with a window token preset', async () => {
      await jest.isolateModulesAsync(async () => {
        window[PRELOADED_AUTH_TOKEN_WINDOW_KEY] = buildToken();
        try {
          const mod = await import('@auth/stores');
          const { default: session } = await import('@vilnacrm/platform-module/session');
          expect(mod.useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
          expect(session.token()).toBeNull();
        } finally {
          delete window[PRELOADED_AUTH_TOKEN_WINDOW_KEY];
        }
      });
    });
  });
});
