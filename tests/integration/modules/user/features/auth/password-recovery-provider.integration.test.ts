import type { ApolloClient, NormalizedCacheObject } from '@apollo/client';
import { HttpResponse } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import PasswordRecoveryProvider from '@auth/data-providers/password-recovery-provider';
import { AuthProviderLoader } from '@auth/stores';
import type {
  CreateNewPasswordOutcome,
  RecoveryStep,
  ResetPasswordOutcome,
} from '@auth/types/password-recovery/outcome';
import {
  buildCodedError,
  buildPassword,
  buildResetToken,
  buildValidationError,
  buildViolation,
} from '@tests/builders';
import container from '@tests/utils/shell-container';
import observabilityCore from '@vilnacrm/platform-module/observability';

import { answerRecoveryOperation } from '../../../../mocks/password-recovery-operations';
import server from '../../../../mocks/server';

type Outcome = ResetPasswordOutcome | CreateNewPasswordOutcome;

const EMAIL = 'eirene@gmail.com';

const errorBody = (message: string, extensions?: Record<string, unknown>): Response =>
  HttpResponse.json({ data: null, errors: [{ message, extensions }] });

const violationBody = (path: string): Response =>
  HttpResponse.json({ data: null, errors: [buildValidationError([buildViolation(path)])] });

const codedBody = (code: string, status: number): Response =>
  HttpResponse.json({ data: null, errors: [buildCodedError(code, status)] });

const run = async (provider: PasswordRecoveryProvider, step: RecoveryStep): Promise<Outcome> => {
  const { signal } = new AbortController();
  return step === 'request'
    ? provider.requestReset({ email: EMAIL }, signal)
    : provider.confirmReset({ token: buildResetToken(), newPassword: buildPassword() }, signal);
};

const failed = (reason: string, retryable: boolean): Outcome =>
  ({ kind: 'failed', failure: { reason, retryable } }) as Outcome;

describe('PasswordRecoveryProvider over the container and msw', () => {
  let provider: PasswordRecoveryProvider;

  beforeEach(async () => {
    provider = await new AuthProviderLoader().resolve<PasswordRecoveryProvider>(
      AUTH_TOKENS.PasswordRecoveryProvider
    );
  });

  afterEach(() => server.resetHandlers());

  it('resolves the container singleton through two loaders', async () => {
    const other = await new AuthProviderLoader().resolve<PasswordRecoveryProvider>(
      AUTH_TOKENS.PasswordRecoveryProvider
    );

    expect(provider).toBeInstanceOf(PasswordRecoveryProvider);
    expect(other).toBe(provider);
    expect(container.resolve(AUTH_TOKENS.PasswordRecoveryProvider)).toBe(provider);
  });

  it.each<[string, () => Response, RecoveryStep, Outcome]>([
    [
      'a resolved request payload',
      (): Response =>
        HttpResponse.json({ data: { requestPasswordResetUser: { clientMutationId: 'id' } } }),
      'request',
      { kind: 'sent', maskedEmail: 'eir*****@gmail.com' },
    ],
    [
      'a null request payload',
      (): Response => HttpResponse.json({ data: { requestPasswordResetUser: null } }),
      'request',
      { kind: 'sent', maskedEmail: 'eir*****@gmail.com' },
    ],
    [
      'a resolved confirm payload',
      (): Response => HttpResponse.json({ data: { confirmPasswordResetUser: null } }),
      'confirm',
      { kind: 'confirmed' },
    ],
    [
      'an email violation',
      (): Response => violationBody('email'),
      'request',
      failed('invalid_email', false),
    ],
    [
      'a newPassword violation',
      (): Response => violationBody('newPassword'),
      'confirm',
      failed('policy_rejected', false),
    ],
    [
      'a token violation',
      (): Response => violationBody('token'),
      'confirm',
      failed('invalid_link', false),
    ],
    [
      'PASSWORD_RESET_RATE_LIMITED',
      (): Response => codedBody('PASSWORD_RESET_RATE_LIMITED', 429),
      'request',
      failed('rate_limited', false),
    ],
    [
      'PASSWORD_RESET_TOKEN_EXPIRED',
      (): Response => codedBody('PASSWORD_RESET_TOKEN_EXPIRED', 400),
      'confirm',
      failed('invalid_link', false),
    ],
    [
      'PASSWORD_RESET_TOKEN_NOT_FOUND',
      (): Response => codedBody('PASSWORD_RESET_TOKEN_NOT_FOUND', 404),
      'confirm',
      failed('invalid_link', false),
    ],
    [
      'a coded server error on request',
      (): Response =>
        errorBody('Something went wrong on the server.', { code: 'INTERNAL_SERVER_ERROR' }),
      'request',
      failed('server', true),
    ],
    [
      'a coded server error on confirm, which keeps the link usable',
      (): Response =>
        errorBody('Something went wrong on the server.', { code: 'INTERNAL_SERVER_ERROR' }),
      'confirm',
      failed('server', true),
    ],
    [
      'a schema without the confirm operation',
      (): Response =>
        errorBody('Cannot query field "confirmPasswordResetUser" on type "Mutation".', {
          code: 'GRAPHQL_VALIDATION_FAILED',
        }),
      'confirm',
      failed('server', true),
    ],
    [
      'HTTP 429',
      (): Response => new HttpResponse(null, { status: 429 }),
      'request',
      failed('rate_limited', false),
    ],
    [
      'HTTP 503',
      (): Response => new HttpResponse(null, { status: 503 }),
      'confirm',
      failed('server', true),
    ],
    ['a network error', (): Response => HttpResponse.error(), 'request', failed('network', true)],
  ])('answers %s with its outcome and one request', async (_name, response, step, expected) => {
    const answered = answerRecoveryOperation(step, response);
    const sent: string[] = [];
    const onRequest = ({ request }: { request: Request }): void => {
      sent.push(request.url);
    };
    server.events.on('request:start', onRequest);

    try {
      await expect(run(provider, step)).resolves.toEqual(expected);
    } finally {
      server.events.removeListener('request:start', onRequest);
    }

    expect(answered).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });
});
describe('PasswordRecoveryProvider over failures the Apollo link never saw', () => {
  const clientOf = (): ApolloClient<NormalizedCacheObject> =>
    container.resolve<ApolloClient<NormalizedCacheObject>>(AUTH_TOKENS.ApolloClient);

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['a client error', new TypeError('client bug'), 'confirm'],
    ['a null rejection', null, 'request'],
    ['an Apollo error without GraphQL errors', { graphQLErrors: [] }, 'request'],
  ] as const)('reports %s through the observability boundary', async (_label, caught, step) => {
    const captureError = jest.spyOn(observabilityCore, 'captureError').mockImplementation();
    jest.spyOn(clientOf(), 'mutate').mockRejectedValue(caught);
    const provider = container.resolve<PasswordRecoveryProvider>(
      AUTH_TOKENS.PasswordRecoveryProvider
    );

    await expect(run(provider, step)).resolves.toEqual(failed('server', true));
    expect(captureError).toHaveBeenCalledWith(caught, {
      source: 'auth:password-recovery',
      stage: step,
    });
  });

  it.each([
    ['a coded GraphQL error', { graphQLErrors: [{ message: 'x', extensions: { code: 'X' } }] }],
    ['an unmapped network status', { networkError: { statusCode: 404 } }],
    ['an abort', Object.assign(new Error('aborted'), { name: 'AbortError' })],
  ])('leaves %s to the Apollo link', async (_label, caught) => {
    const captureError = jest.spyOn(observabilityCore, 'captureError').mockImplementation();
    jest.spyOn(clientOf(), 'mutate').mockRejectedValue(caught);
    const provider = container.resolve<PasswordRecoveryProvider>(
      AUTH_TOKENS.PasswordRecoveryProvider
    );

    await run(provider, 'request');

    expect(captureError).not.toHaveBeenCalled();
  });
});

const useShellSource = async (): Promise<void> => {
  const { default: holder } = await import('@vilnacrm/platform-module/di/container');
  const { default: source } = await import('@/config/shell-registrar-source');
  holder.use('shell', source);
};

describe('AuthProviderLoader load failure', () => {
  beforeEach(async () => {
    jest.resetModules();
    await useShellSource();
  });

  afterEach(() => {
    jest.resetModules();
    jest.restoreAllMocks();
  });

  it('captures the failure, forgets it and loads the container on the next call', async () => {
    const failure = new Error('container failed');
    let attempts = 0;
    jest.doMock('@/config/dependency-injection-config', () => {
      attempts += 1;
      if (attempts === 1) throw failure;
      return jest.requireActual('@/config/dependency-injection-config');
    });
    const observability = (await import('@vilnacrm/platform-module/observability')).default;
    const capture = jest.spyOn(observability, 'captureError').mockImplementation(() => undefined);
    const { AuthProviderLoader: Loader } = await import('@auth/stores');
    const { default: tokens } = await import('@/modules/user/config/tokens');
    const loader = new Loader();

    await expect(loader.resolve(tokens.PasswordRecoveryProvider)).rejects.toBe(failure);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:provider-load' });

    await expect(loader.resolve(tokens.PasswordRecoveryProvider)).resolves.toBeDefined();
    expect(attempts).toBe(2);
  });

  it('captures an unregistered token under provider-resolve, not provider-load', async () => {
    const observability = (await import('@vilnacrm/platform-module/observability')).default;
    const capture = jest.spyOn(observability, 'captureError').mockImplementation(() => undefined);
    const { AuthProviderLoader: Loader } = await import('@auth/stores');
    const loader = new Loader();
    const unregistered = Symbol('UnregisteredProvider');

    const caught = await loader.resolve(unregistered).catch((error: unknown) => error);

    expect(caught).toBeInstanceOf(Error);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(caught, { source: 'auth:provider-resolve' });
  });

  it('reports a sign-in chunk load failure once under sign-in-load', async () => {
    const observability = (await import('@vilnacrm/platform-module/observability')).default;
    const capture = jest.spyOn(observability, 'captureError').mockImplementation(() => undefined);
    const { AuthProviderLoader: Loader } = await import('@auth/stores');
    const failure = new Error('sign-in processor chunk failed');

    new Loader().reportLoadFailure(failure);

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:sign-in-load' });
  });
});
