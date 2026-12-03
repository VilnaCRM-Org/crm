import type { ApolloClient, NormalizedCacheObject } from '@apollo/client';
import { HttpResponse } from 'msw';

import '../../../../setup';
import container from '@/config/dependency-injection-config';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import observabilityCore from '@/services/observability/observability-core';
import EmailTokenProvider from '@auth/data-providers/email-token-provider';
import { GraphQLEmailTokenRepository } from '@auth/repositories';
import { AuthProviderLoader } from '@auth/stores';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import EmailTokenTransformer from '@auth/transformers/email-token-transformer';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import {
  buildAccessToken,
  buildClientMutationId,
  buildCodedError,
  buildEmailToken,
  buildValidationError,
  buildViolation,
  TAKEN_EMAIL_CODE,
} from '@tests/builders';

import { answerEmailTokenOperation } from '../../../../mocks/email-token-operations';
import server from '../../../../mocks/server';

const ACTIONS: readonly EmailTokenAction[] = [
  'confirm_email',
  'confirm_email_change',
  'cancel_email_change',
];

const PAYLOAD_FIELDS: Readonly<Record<EmailTokenAction, string>> = {
  confirm_email: 'confirmUser',
  confirm_email_change: 'confirmEmailChangeUser',
  cancel_email_change: 'cancelEmailChangeUser',
};

const redeemedBody = (action: EmailTokenAction): Response =>
  HttpResponse.json({
    data: { [PAYLOAD_FIELDS[action]]: { clientMutationId: buildClientMutationId() } },
  });

const codedBody = (code: string, status: number): Response =>
  HttpResponse.json({ data: null, errors: [buildCodedError(code, status)] });

const violationBody = (path: string, code?: string): Response =>
  HttpResponse.json({
    data: null,
    errors: [buildValidationError([buildViolation(path, code === undefined ? {} : { code })])],
  });

const failed = (reason: string): EmailTokenOutcome =>
  ({ kind: 'failed', reason }) as EmailTokenOutcome;

describe('EmailTokenProvider over the container and msw', () => {
  let provider: EmailTokenProvider;

  beforeEach(async () => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    provider = await new AuthProviderLoader().resolve<EmailTokenProvider>(
      AUTH_TOKENS.EmailTokenProvider
    );
  });

  afterEach(() => {
    server.resetHandlers();
    useAuthStore.setState(CLEARED_AUTH_STATE);
  });

  it('registers the repository, transformer and provider as container singletons', () => {
    expect(provider).toBeInstanceOf(EmailTokenProvider);
    expect(container.resolve(AUTH_TOKENS.EmailTokenProvider)).toBe(provider);
    expect(container.resolve(AUTH_TOKENS.EmailTokenRepository)).toBeInstanceOf(
      GraphQLEmailTokenRepository
    );
    expect(container.resolve(AUTH_TOKENS.EmailTokenTransformer)).toBeInstanceOf(
      EmailTokenTransformer
    );
  });

  it.each(ACTIONS)('sends %s once with the token and a fresh clientMutationId', async (action) => {
    const token = buildEmailToken();
    const answered = answerEmailTokenOperation(action, () => redeemedBody(action));

    await expect(provider.redeem(action, token)).resolves.toEqual({ kind: 'redeemed' });

    expect(answered).toEqual([
      { variables: { input: { token, clientMutationId: expect.any(String) } } },
    ]);
  });

  it.each<[string, () => Response, EmailTokenAction, EmailTokenOutcome]>([
    [
      'EMAIL_CHANGE_TOKEN_NOT_FOUND',
      (): Response => codedBody('EMAIL_CHANGE_TOKEN_NOT_FOUND', 404),
      'confirm_email_change',
      failed('invalid_link'),
    ],
    [
      'EMAIL_CHANGE_TOKEN_NOT_FOUND on cancel',
      (): Response => codedBody('EMAIL_CHANGE_TOKEN_NOT_FOUND', 404),
      'cancel_email_change',
      failed('invalid_link'),
    ],
    [
      'EMAIL_CHANGE_TOKEN_EXPIRED',
      (): Response => codedBody('EMAIL_CHANGE_TOKEN_EXPIRED', 400),
      'confirm_email_change',
      failed('expired_link'),
    ],
    [
      'CONFIRMATION_TOKEN_NOT_FOUND',
      (): Response => codedBody('CONFIRMATION_TOKEN_NOT_FOUND', 404),
      'confirm_email',
      failed('invalid_link'),
    ],
    [
      'a top-level EMAIL_ALREADY_REGISTERED',
      (): Response => codedBody(TAKEN_EMAIL_CODE, 409),
      'confirm_email_change',
      failed('email_taken'),
    ],
    [
      'a taken-e-mail violation',
      (): Response => violationBody('email', TAKEN_EMAIL_CODE),
      'confirm_email_change',
      failed('email_taken'),
    ],
    [
      'an e-mail violation that is not a taken address',
      (): Response => violationBody('email'),
      'confirm_email_change',
      failed('transient'),
    ],
    [
      'a token violation',
      (): Response => violationBody('token'),
      'confirm_email',
      failed('invalid_link'),
    ],
    [
      'HTTP 429',
      (): Response => new HttpResponse(null, { status: 429 }),
      'confirm_email',
      failed('rate_limited'),
    ],
    [
      'HTTP 503',
      (): Response => new HttpResponse(null, { status: 503 }),
      'cancel_email_change',
      failed('transient'),
    ],
    [
      'a coded server error',
      (): Response => codedBody('INTERNAL_SERVER_ERROR', 500),
      'confirm_email_change',
      failed('transient'),
    ],
    ['a network error', (): Response => HttpResponse.error(), 'confirm_email', failed('transient')],
  ])('answers %s with its outcome', async (_name, respond, action, expected) => {
    const answered = answerEmailTokenOperation(action, respond);

    await expect(provider.redeem(action, buildEmailToken())).resolves.toEqual(expected);
    expect(answered).toHaveLength(1);
  });

  it('ends the local session after a confirmed e-mail change', async () => {
    useAuthStore.setState({ token: buildAccessToken() });
    answerEmailTokenOperation('confirm_email_change', () => redeemedBody('confirm_email_change'));

    await provider.redeem('confirm_email_change', buildEmailToken());

    expect(useAuthStore.getState().token).toBeNull();
  });

  it.each<EmailTokenAction>(['confirm_email', 'cancel_email_change'])(
    'keeps the local session after %s',
    async (action) => {
      const token = buildAccessToken();
      useAuthStore.setState({ token });
      answerEmailTokenOperation(action, () => redeemedBody(action));

      await provider.redeem(action, buildEmailToken());

      expect(useAuthStore.getState().token).toBe(token);
    }
  );

  it('keeps the local session when the e-mail change is refused', async () => {
    const token = buildAccessToken();
    useAuthStore.setState({ token });
    answerEmailTokenOperation('confirm_email_change', () =>
      codedBody('EMAIL_CHANGE_TOKEN_EXPIRED', 400)
    );

    await provider.redeem('confirm_email_change', buildEmailToken());

    expect(useAuthStore.getState().token).toBe(token);
  });
});

describe('GraphQLEmailTokenRepository over failures the Apollo link never saw', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reports a client error through the observability boundary and rethrows it', async () => {
    const caught = new TypeError('client bug');
    const captureError = jest.spyOn(observabilityCore, 'captureError').mockImplementation();
    const client = container.resolve<ApolloClient<NormalizedCacheObject>>(AUTH_TOKENS.ApolloClient);
    jest.spyOn(client, 'mutate').mockRejectedValue(caught);
    const repository = container.resolve<GraphQLEmailTokenRepository>(
      AUTH_TOKENS.EmailTokenRepository
    );

    await expect(repository.redeem('cancel_email_change', buildEmailToken())).rejects.toBe(caught);
    expect(captureError).toHaveBeenCalledWith(caught, {
      source: 'auth:email-token',
      stage: 'cancel_email_change',
    });
  });
});
