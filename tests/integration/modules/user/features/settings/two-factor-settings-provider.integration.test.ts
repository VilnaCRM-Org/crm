import type { ApolloClient, NormalizedCacheObject } from '@apollo/client';
import { HttpResponse } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import { TwoFactorSettingsProvider } from '@/modules/user/features/settings/data-providers';
import type {
  TwoFactorSettingsFailureReason,
  TwoFactorSettingsOutcome,
} from '@/modules/user/features/settings/types/two-factor/outcome';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import {
  buildCodedError,
  buildOtpauthUri,
  buildRecoveryCodeSet,
  buildToken,
  buildTotpCode,
  buildTotpSecret,
} from '@tests/builders';
import container from '@tests/utils/shell-container';
import DeadlineFetchAdapter from '@vilnacrm/platform-module/https-client/deadline-fetch-adapter';
import { HttpError } from '@vilnacrm/platform-module/https-client/http-error';
import observabilityCore from '@vilnacrm/platform-module/observability';
import securityEventCore from '@vilnacrm/platform-module/security-events';
import SECURITY_EVENT_TOKENS from '@vilnacrm/platform-module/security-events/tokens';
import type { SecurityEventRecorder } from '@vilnacrm/platform-module/security-events/types';
import sessionStore from '@vilnacrm/platform-module/session';

import server from '../../../../mocks/server';
import {
  answerTwoFactorSettings,
  type TwoFactorSettingsOperationName,
} from '../../../../mocks/two-factor-settings-operations';

const provider = container.resolve<TwoFactorSettingsProvider>(
  AUTH_TOKENS.TwoFactorSettingsProvider
);

const client = container.resolve<ApolloClient<NormalizedCacheObject>>(AUTH_TOKENS.ApolloClient);

const { signal } = new AbortController();
const dto = { twoFactorCode: buildTotpCode() };

const run = (
  operation: TwoFactorSettingsOperationName,
  caller: AbortSignal = signal
): Promise<TwoFactorSettingsOutcome> => {
  if (operation === 'SetupTwoFactorUser') return provider.setup(caller);
  if (operation === 'ConfirmTwoFactorUser') return provider.confirm(dto, caller);
  if (operation === 'DisableTwoFactorUser') return provider.disable(dto, caller);
  return provider.regenerate(caller);
};

const OPERATIONS: readonly TwoFactorSettingsOperationName[] = [
  'SetupTwoFactorUser',
  'ConfirmTwoFactorUser',
  'DisableTwoFactorUser',
  'RegenerateRecoveryCodesUser',
];

const problem = (status: number): Response =>
  new HttpResponse(
    JSON.stringify({
      type: 'about:blank',
      title: status === 401 ? 'Unauthorized' : 'Error',
      status,
      detail: 'Authentication required.',
    }),
    {
      status,
      headers: { 'Content-Type': 'application/problem+json', 'WWW-Authenticate': 'Bearer' },
    }
  );

const graphQLError = (error: object): Response =>
  HttpResponse.json({ data: null, errors: [error] });

const reporter = container.resolve<SecurityEventRecorder>(
  SECURITY_EVENT_TOKENS.SecurityEventReporter
);

const watchSecuritySignals = (): readonly jest.SpyInstance[] => [
  jest.spyOn(observabilityCore, 'report'),
  jest.spyOn(securityEventCore, 'authFailure'),
  jest.spyOn(securityEventCore, 'unauthorizedResponse'),
  jest.spyOn(securityEventCore, 'boundaryCatch'),
  jest.spyOn(reporter, 'authFailure'),
  jest.spyOn(reporter, 'unauthorizedResponse'),
  jest.spyOn(reporter, 'boundaryCatch'),
];

const failed = (reason: TwoFactorSettingsFailureReason): object => ({ kind: 'failed', reason });

describe('TwoFactorSettingsProvider over the container client (integration)', () => {
  const token = buildToken();

  beforeEach(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.establish({ token, refreshToken: null });
  });

  afterEach(() => {
    server.resetHandlers();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
  });

  it('resolves one singleton of the provider class', () => {
    expect(container.resolve(AUTH_TOKENS.TwoFactorSettingsProvider)).toBe(provider);
    expect(provider).toBeInstanceOf(TwoFactorSettingsProvider);
  });

  it('answers every operation with the changed entity and writes no cache', async () => {
    const write = jest.spyOn(client.cache, 'write');
    const otpauthUri = buildOtpauthUri();
    const secret = buildTotpSecret();
    const set = buildRecoveryCodeSet();
    const codes = set.items.map((code) => code.value);
    answerTwoFactorSettings('SetupTwoFactorUser', () =>
      HttpResponse.json({ data: { setupTwoFactorUser: { user: { otpauthUri, secret } } } })
    );
    answerTwoFactorSettings('ConfirmTwoFactorUser', () =>
      HttpResponse.json({ data: { confirmTwoFactorUser: { user: { recoveryCodes: codes } } } })
    );
    answerTwoFactorSettings('DisableTwoFactorUser', () =>
      HttpResponse.json({ data: { disableTwoFactorUser: { user: { success: true } } } })
    );
    answerTwoFactorSettings('RegenerateRecoveryCodesUser', () =>
      HttpResponse.json({
        data: { regenerateRecoveryCodesUser: { user: { recoveryCodes: codes } } },
      })
    );

    await expect(run('SetupTwoFactorUser')).resolves.toEqual({
      kind: 'changed',
      settings: { status: 'disabled', otpauthUri, secret, recoveryCodes: null },
    });
    expect(write).not.toHaveBeenCalled();
    await expect(run('ConfirmTwoFactorUser')).resolves.toEqual({
      kind: 'changed',
      settings: { status: 'enabled', otpauthUri: null, secret: null, recoveryCodes: set },
    });
    expect(write).not.toHaveBeenCalled();
    await expect(run('DisableTwoFactorUser')).resolves.toEqual({
      kind: 'changed',
      settings: { status: 'disabled', otpauthUri: null, secret: null, recoveryCodes: null },
    });
    expect(write).not.toHaveBeenCalled();
    await expect(run('RegenerateRecoveryCodesUser')).resolves.toEqual({
      kind: 'changed',
      settings: { status: 'enabled', otpauthUri: null, secret: null, recoveryCodes: set },
    });
    expect(write).not.toHaveBeenCalled();
  });

  describe.each(OPERATIONS)('%s', (operation) => {
    it('carries the Bearer token, a clientMutationId and the code where one is sent', async () => {
      const answered = answerTwoFactorSettings(operation, () => HttpResponse.json({ data: null }));

      await run(operation);

      expect(answered).toHaveLength(1);
      expect(answered[0]?.authorization).toBe(`Bearer ${token}`);
      const input = answered[0]?.variables['input'] as Record<string, unknown>;
      expect(input['clientMutationId']).toEqual(expect.any(String));
      const sendsCode =
        operation === 'ConfirmTwoFactorUser' || operation === 'DisableTwoFactorUser';
      expect(input['twoFactorCode']).toBe(sendsCode ? dto.twoFactorCode : undefined);
    });

    it('clears the token on a transport 401 and ends the session', async () => {
      answerTwoFactorSettings(operation, (): Response => problem(401));

      await expect(run(operation)).resolves.toEqual(failed('session_ended'));
      expect(sessionStore.token()).toBeNull();
    });

    it.each([
      ['FORBIDDEN', { message: 'Access Denied.', extensions: { code: 'FORBIDDEN', status: 403 } }],
      [
        'FORBIDDEN without a status',
        { message: 'Access Denied.', extensions: { code: 'FORBIDDEN' } },
      ],
    ])('ends the session on "Access Denied." with %s and keeps the token', async (_n, error) => {
      answerTwoFactorSettings(operation, (): Response => graphQLError(error));

      await expect(run(operation)).resolves.toEqual(failed('session_ended'));
      expect(sessionStore.token()).toBe(token);
    });

    it.each([
      ['HTTP 429', (): Response => problem(429), 'rate_limited'],
      ['HTTP 503', (): Response => problem(503), 'server'],
      ['a network failure', (): Response => HttpResponse.error(), 'network'],
      [
        'a code-less GraphQL error',
        (): Response => graphQLError({ message: 'Something odd' }),
        'server',
      ],
      ['an empty answer', (): Response => HttpResponse.json({ data: null }), 'server'],
    ] as const)('answers %s with %s', async (_name, respond, reason) => {
      const answered = answerTwoFactorSettings(operation, respond);

      await expect(run(operation)).resolves.toEqual(failed(reason));
      expect(answered).toHaveLength(1);
      expect(sessionStore.token()).toBe(token);
    });

    it('answers a deadline as a network failure', async () => {
      jest
        .spyOn(DeadlineFetchAdapter.prototype, 'fetch')
        .mockRejectedValueOnce(new HttpError({ status: 0, message: 'Request timed out' }));

      await expect(run(operation)).resolves.toEqual(failed('network'));
    });

    it('sends nothing and settles as network for a signal aborted before the call', async () => {
      const answered = answerTwoFactorSettings(operation, () => HttpResponse.json({}));
      const controller = new AbortController();
      controller.abort();

      await expect(run(operation, controller.signal)).resolves.toEqual(failed('network'));
      expect(answered).toHaveLength(0);
    });
  });

  it.each([
    ['TWO_FACTOR_ALREADY_ENABLED', 409, 'already_enabled', 'SetupTwoFactorUser'],
    ['TWO_FACTOR_ALREADY_ENABLED', 409, 'already_enabled', 'ConfirmTwoFactorUser'],
    ['TWO_FACTOR_SETUP_NOT_INITIATED', 401, 'setup_not_initiated', 'ConfirmTwoFactorUser'],
    ['TWO_FACTOR_CODE_INVALID', 401, 'invalid_code', 'ConfirmTwoFactorUser'],
    ['TWO_FACTOR_CODE_INVALID', 401, 'invalid_code', 'DisableTwoFactorUser'],
    ['TWO_FACTOR_NOT_ENABLED', 403, 'not_enabled', 'DisableTwoFactorUser'],
    ['TWO_FACTOR_NOT_ENABLED', 403, 'not_enabled', 'RegenerateRecoveryCodesUser'],
    ['REAUTHENTICATION_REQUIRED', 403, 'reauth_required', 'RegenerateRecoveryCodesUser'],
  ] as const)('maps %s %i to %s for %s', async (code, status, reason, operation) => {
    answerTwoFactorSettings(operation, () => graphQLError(buildCodedError(code, status)));

    await expect(run(operation)).resolves.toEqual(failed(reason));
  });

  it('settles a malformed recovery code list as the server failure', async () => {
    answerTwoFactorSettings('ConfirmTwoFactorUser', () =>
      HttpResponse.json({ data: { confirmTwoFactorUser: { user: { recoveryCodes: 'x' } } } })
    );

    await expect(run('ConfirmTwoFactorUser')).resolves.toEqual(failed('server'));
  });

  it.each([
    ['SetupTwoFactorUser', { setupTwoFactorUser: { user: { otpauthUri: 1, secret: 2 } } }],
    [
      'RegenerateRecoveryCodesUser',
      { regenerateRecoveryCodesUser: { user: { recoveryCodes: 'x' } } },
    ],
    ['DisableTwoFactorUser', { disableTwoFactorUser: { user: { success: 'yes' } } }],
  ] as const)(
    'settles a %s answer that fails its schema as the server failure',
    async (operation, data) => {
      answerTwoFactorSettings(operation, () => HttpResponse.json({ data }));

      await expect(run(operation)).resolves.toEqual(failed('server'));
    }
  );

  it('settles a disable the server reports as unsuccessful as the server failure', async () => {
    answerTwoFactorSettings('DisableTwoFactorUser', () =>
      HttpResponse.json({ data: { disableTwoFactorUser: { user: { success: false } } } })
    );

    await expect(run('DisableTwoFactorUser')).resolves.toEqual(failed('server'));
  });

  describe.each(OPERATIONS)('%s records no security signal', (operation) => {
    it.each([
      [
        'a success',
        'changed',
        (): Response => {
          const codes = buildRecoveryCodeSet().items.map((code) => code.value);

          return HttpResponse.json({
            data: {
              setupTwoFactorUser: {
                user: { otpauthUri: buildOtpauthUri(), secret: buildTotpSecret() },
              },
              confirmTwoFactorUser: { user: { recoveryCodes: codes } },
              disableTwoFactorUser: { user: { success: true } },
              regenerateRecoveryCodesUser: { user: { recoveryCodes: codes } },
            },
          });
        },
      ],
      ['HTTP 401', 'failed', (): Response => problem(401)],
      ['HTTP 429', 'failed', (): Response => problem(429)],
      ['HTTP 503', 'failed', (): Response => problem(503)],
      ['a network failure', 'failed', (): Response => HttpResponse.error()],
      [
        'a wrong code',
        'failed',
        (): Response => graphQLError(buildCodedError('TWO_FACTOR_CODE_INVALID', 401)),
      ],
    ] as const)('when it settles as %s', async (_name, kind, respond) => {
      const spies = watchSecuritySignals();
      answerTwoFactorSettings(operation, respond);

      const outcome = await run(operation);

      expect(outcome.kind).toBe(kind);
      spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    });
  });
});
