import { HttpResponse, delay, http } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import useSessionState from '@/platform/features/session/hooks/use-session-state';
import securityEventConfig from '@/platform/lib/security-events/security-event-config';
import SecurityEventSignal from '@/platform/lib/security-events/security-event-signal';
import SocialSignInProvider from '@auth/data-providers/social-sign-in-provider';
import { AuthProviderLoader, useAuthStore } from '@auth/stores';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildAppConfigReader, buildToken, buildUserId } from '@tests/builders';
import container from '@tests/utils/shell-container';
import HTTP_TOKENS from '@vilnacrm/crm-platform/https-client';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import type DeadlineFactory from '@vilnacrm/crm-platform/reliability/request-deadline-factory';
import sessionStore from '@vilnacrm/crm-platform/session';
import sandboxDemoRestoreSource from '@vilnacrm/crm-platform/session/sandbox-demo-restore-source';

import server from '../../../../mocks/server';

const PARAMS = { code: 'code-1', state: 'state-1' };
const SOCIAL_URL = new UserServiceApiUrl(buildAppConfigReader()).resolve('/api/auth/social');
const CALLBACK_URL = `${SOCIAL_URL}/:provider/callback`;

interface SeenRequest {
  provider: unknown;
  search: string;
  credentials: RequestCredentials;
}

const answer = (respond: () => Response | Promise<Response>): SeenRequest[] => {
  const seen: SeenRequest[] = [];
  server.use(
    http.get(CALLBACK_URL, ({ request, params }) => {
      seen.push({
        provider: params.provider,
        search: new URL(request.url).search,
        credentials: request.credentials,
      });
      return respond();
    })
  );
  return seen;
};

const signedIn = (accessToken: string, refreshToken = buildToken()): Response =>
  HttpResponse.json({
    '2fa_enabled': false,
    access_token: accessToken,
    refresh_token: refreshToken,
  });

const refused = (errorCode: string, status = 422): Response =>
  HttpResponse.json(
    { type: 'about:blank', title: 'refused', status, detail: 'refused', error_code: errorCode },
    { status, headers: { 'Content-Type': 'application/problem+json' } }
  );

let clock = Date.now();

const leaveEveryEarlierWindow = (): void => {
  clock = Math.max(clock, Date.now()) + securityEventConfig.windowMs() + 1;
  jest.spyOn(Date, 'now').mockReturnValue(clock);
};

const reportedEvents = (): jest.SpyInstance => {
  leaveEveryEarlierWindow();
  return jest.spyOn(observabilityCore, 'report').mockImplementation();
};

const loginFailure = (reason: string, failureCount = 1): unknown[] => [
  expect.any(SecurityEventSignal),
  expect.objectContaining({
    event: 'auth_failure',
    category: 'login',
    severity: 'warning',
    reason,
    failureCount,
  }),
];

describe('SocialSignInProvider over the container and msw', () => {
  let provider: SocialSignInProvider;

  beforeEach(async () => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
    twoFactorStatusStore.record('unknown');
    provider = await new AuthProviderLoader().resolve<SocialSignInProvider>(
      AUTH_TOKENS.SocialSignInProvider
    );
  });

  afterEach(() => {
    server.resetHandlers();
    jest.restoreAllMocks();
  });

  it('resolves one container singleton', () => {
    expect(provider).toBeInstanceOf(SocialSignInProvider);
    expect(container.resolve(AUTH_TOKENS.SocialSignInProvider)).toBe(provider);
  });

  it('starts at the user-service start URL for the provider', () => {
    expect(provider.start('github')).toEqual({
      kind: 'redirect',
      authorizationUrl: `${SOCIAL_URL}/github`,
    });
  });

  it('forwards a linking popup redirect to the user-service callback with its query', () => {
    expect(
      provider.forwardLink('google', { code: 'c 1', state: 's/1', error: 'access_denied' })
    ).toEqual({
      kind: 'redirect',
      authorizationUrl: `${SOCIAL_URL}/google/callback?code=c+1&state=s%2F1&error=access_denied`,
    });
  });

  it('signs in with the tokens the credentialed callback returns', async () => {
    const accessToken = buildToken();
    const refreshToken = buildToken();
    const seen = answer(() => signedIn(accessToken, refreshToken));

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'signed-in' });
    expect(useAuthStore.getState()).toMatchObject({ pendingSessionId: null });
    expect(twoFactorStatusStore.status()).toBe('disabled');
    expect(sessionStore.token()).toBe(accessToken);
    expect(sessionStore.refreshToken()).toBe(refreshToken);
    expect(seen).toEqual([
      { provider: 'google', search: '?code=code-1&state=state-1', credentials: 'include' },
    ]);
  });

  it('hands a 2FA account its pending session without signing in', async () => {
    const pendingSessionId = buildUserId();
    answer(() => HttpResponse.json({ '2fa_enabled': true, pending_session_id: pendingSessionId }));

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'two-factor', pendingSessionId });
    expect(useAuthStore.getState()).toMatchObject({ pendingSessionId });
    expect(sessionStore.token()).toBeNull();
  });

  it('ends an earlier session, a demo one included, before the social one starts', async () => {
    const demoForget = jest.spyOn(sandboxDemoRestoreSource, 'forget');
    twoFactorStatusStore.record('enabled');
    sessionStore.establish({
      token: 'demo-token',
      refreshToken: null,
      email: 'demo@vilnacrm.com',
    });
    const accessToken = buildToken();
    answer(() => signedIn(accessToken));

    await provider.complete('google', PARAMS, new AbortController().signal);

    expect(demoForget).toHaveBeenCalledTimes(1);
    expect(twoFactorStatusStore.status()).toBe('disabled');
    expect(useSessionState.getState()).toMatchObject({ token: accessToken, email: '' });
  });

  it.each([
    ['missing_oauth_parameters', 400, 'missing_parameters'],
    ['provider_mismatch', 400, 'provider_mismatch'],
    ['invalid_state', 422, 'expired'],
    ['provider_email_unavailable', 422, 'email_unavailable'],
    ['unverified_provider_email', 422, 'email_unverified'],
    ['duplicate_email', 409, 'duplicate_email'],
    ['social_identity_unlinked', 409, 'identity_unlinked'],
    ['provider_unavailable', 503, 'unavailable'],
  ] as const)(
    'maps the %s problem (%s) to %s and asks only once',
    async (errorCode, status, kind) => {
      const seen = answer(() => refused(errorCode, status));

      await expect(
        provider.complete('google', PARAMS, new AbortController().signal)
      ).resolves.toEqual({ kind: 'failed', error: kind });
      expect(seen).toHaveLength(1);
      expect(sessionStore.token()).toBeNull();
    }
  );

  it.each([
    ['a refused completion', 'validation', 422],
    ['a conflicting completion', 'conflict', 409],
    ['a completion the provider could not serve', 'server', 503],
  ])('records %s with its reason code', async (_label, reason, status) => {
    const reported = reportedEvents();
    answer(() => refused('x', status));

    await provider.complete('google', PARAMS, new AbortController().signal);

    expect(reported.mock.calls).toEqual([loginFailure(reason)]);
  });

  const answered = (status: number) => (): Response => new HttpResponse(null, { status });
  const gateway = (): Response => new HttpResponse('<html>Bad gateway</html>', { status: 502 });

  it.each<[string, () => Response, string, string]>([
    ['an HTTP 423', answered(423), 'locked', 'generic'],
    ['an HTTP 429', answered(429), 'rate_limited', 'generic'],
    ['an HTTP 500', answered(500), 'server', 'unavailable'],
    ['a gateway page', gateway, 'server', 'unavailable'],
  ])('shows the right error for %s and records why', async (_label, respond, reason, kind) => {
    const reported = reportedEvents();
    answer(respond);

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'failed', error: kind });
    expect(reported.mock.calls).toEqual([loginFailure(reason)]);
  });

  it.each([
    ['an unparsable body', (): Response => new HttpResponse('<html>', { status: 200 })],
    ['an empty body', (): Response => new HttpResponse(null, { status: 204 })],
    [
      'tokens without a refresh token',
      (): Response => HttpResponse.json({ '2fa_enabled': false, access_token: buildToken() }),
    ],
  ])('refuses %s as generic and stays signed out', async (_label, respond) => {
    answer(respond);

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'failed', error: 'generic' });
    expect(sessionStore.token()).toBeNull();
  });

  it('maps a dropped connection to unavailable and records a network failure', async () => {
    const reported = reportedEvents();
    answer(() => HttpResponse.error());

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'failed', error: 'unavailable' });
    expect(reported.mock.calls).toEqual([loginFailure('network')]);
  });

  it('shows unavailable for a request the deadline cut short', async () => {
    const reported = reportedEvents();
    jest
      .spyOn(
        container.resolve<DeadlineFactory>(HTTP_TOKENS.RequestDeadlineFactory),
        'defaultTimeoutMs'
      )
      .mockReturnValue(20);
    answer(async () => {
      await delay('infinite');
      return HttpResponse.json({});
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'failed', error: 'unavailable' });
    expect(reported.mock.calls).toEqual([loginFailure('network')]);
  });

  it('never retries the single-use code', async () => {
    const seen = answer(answered(503));

    await provider.complete('google', PARAMS, new AbortController().signal);

    expect(seen).toHaveLength(1);
  });

  it('keeps a newer session that started while the completion ran', async () => {
    answer(() => {
      sessionStore.establish({ token: 'newer-token', refreshToken: null });
      return signedIn(buildToken());
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'aborted' });
    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(sessionStore.token()).toBe('newer-token');
  });

  it('keeps a newer 2FA challenge that started while the completion ran', async () => {
    answer(() => {
      useAuthStore.setState({ pendingSessionId: 'newer-pending' });
      return signedIn(buildToken());
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'aborted' });
    expect(useAuthStore.getState()).toEqual({
      ...CLEARED_AUTH_STATE,
      pendingSessionId: 'newer-pending',
    });
    expect(sessionStore.token()).toBeNull();
  });

  it('stays signed out when the user signed out while the completion ran', async () => {
    sessionStore.establish({ token: buildToken(), refreshToken: null });
    answer(() => {
      sessionStore.seed(null);
      return signedIn(buildToken());
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'aborted' });
    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(sessionStore.token()).toBeNull();
  });

  it('signs in although another part of the store changed while the completion ran', async () => {
    const accessToken = buildToken();
    answer(() => {
      useAuthStore.setState({ loginLoading: true });
      return signedIn(accessToken);
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'signed-in' });
    expect(sessionStore.token()).toBe(accessToken);
  });

  it('signs in although the session store re-seeded the same signed-out token', async () => {
    const accessToken = buildToken();
    answer(() => {
      sessionStore.seed(null);
      return signedIn(accessToken);
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'signed-in' });
    expect(sessionStore.token()).toBe(accessToken);
  });

  it('settles as aborted, changing nothing, when its page goes mid-request', async () => {
    const reported = reportedEvents();
    const controller = new AbortController();
    answer(async () => {
      controller.abort();
      await delay(20);
      return signedIn(buildToken());
    });

    await expect(provider.complete('google', PARAMS, controller.signal)).resolves.toEqual({
      kind: 'aborted',
    });
    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(sessionStore.token()).toBeNull();
    expect(reported).not.toHaveBeenCalled();
  });

  it('reports nothing for a completion the caller already aborted', async () => {
    const seen = answer(() => refused('invalid_state'));
    const controller = new AbortController();
    controller.abort();

    await expect(provider.complete('google', PARAMS, controller.signal)).resolves.toEqual({
      kind: 'aborted',
    });
    expect(seen).toHaveLength(0);
    expect(sessionStore.token()).toBeNull();
  });
});
