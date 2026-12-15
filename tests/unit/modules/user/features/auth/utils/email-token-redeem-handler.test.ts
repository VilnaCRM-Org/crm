import { print, type DocumentNode } from 'graphql';

import {
  CancelEmailChangeUserDocument,
  ConfirmEmailChangeUserDocument,
  ConfirmUserDocument,
} from '@/api/generated/graphql';
import type UserServiceGraphQLClient from '@/modules/user/lib/graphql/user-service-graphql-client';
import authSessionProvider from '@auth/stores/auth-session-provider';
import type EmailTokenTransformer from '@auth/transformers/email-token-transformer';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import emailTokenRedeemHandler, {
  EmailTokenRedeemHandler,
} from '@auth/utils/email-token-redeem-handler';
import { buildCodedError, buildEmailToken } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { ApiError } from '@vilnacrm/platform-module/api-errors';
import observabilityCore from '@vilnacrm/platform-module/observability';
import sessionCorrelation from '@vilnacrm/platform-module/observability/session-correlation';

const DOCUMENTS: ReadonlyArray<[EmailTokenAction, string, DocumentNode]> = [
  ['confirm_email', 'ConfirmUser', ConfirmUserDocument],
  ['confirm_email_change', 'ConfirmEmailChangeUser', ConfirmEmailChangeUserDocument],
  ['cancel_email_change', 'CancelEmailChangeUser', CancelEmailChangeUserDocument],
];

const REDEEMED = { kind: 'redeemed' };

const answer = (text: string, status = 200): jest.SpyInstance =>
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (): Promise<Response> => new Response(text, { status }));

const coded = (code: string, status: number): string =>
  JSON.stringify({ data: null, errors: [buildCodedError(code, status)] });

const sentInit = (fetchSpy: jest.SpyInstance): RequestInit =>
  (fetchSpy.mock.calls[0]?.[1] ?? {}) as RequestInit;

describe('emailTokenRedeemHandler', () => {
  let capture: jest.SpyInstance;

  beforeEach(() => {
    capture = jest.spyOn(observabilityCore, 'captureError').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(DOCUMENTS)(
    'posts %s as the %s mutation codegen checks, without a Bearer token',
    async (action, operationName, document) => {
      const fetchSpy = answer('{"data":{}}');
      const token = buildEmailToken();

      await expect(emailTokenRedeemHandler.redeem(action, token)).resolves.toEqual(REDEEMED);

      const init = sentInit(fetchSpy);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({
        accept: '*/*',
        'content-type': 'application/json',
        'X-Request-Id': expect.any(String),
        'X-Correlation-Id': sessionCorrelation.id(),
      });
      expect(JSON.parse(String(init.body))).toEqual({
        operationName,
        variables: { input: { token, clientMutationId: expect.any(String) } },
        query: print(document),
      });
      expect(capture).not.toHaveBeenCalled();
    }
  );

  it.each(DOCUMENTS)(
    'builds the %s request from the %s literals evaluated inside the test',
    async (action, operationName, document) => {
      const handler = await loadIsolated(
        async () => (await import('@auth/utils/email-token-redeem-handler')).default
      );
      const fetchSpy = answer('{"data":{}}');

      await expect(handler.redeem(action, buildEmailToken())).resolves.toEqual(REDEEMED);

      expect(JSON.parse(String(sentInit(fetchSpy).body))).toMatchObject({
        operationName,
        query: print(document),
      });
    }
  );

  it('sends a fresh clientMutationId with every redemption', async () => {
    const fetchSpy = answer('{"data":{}}');

    await expect(
      emailTokenRedeemHandler.redeem('confirm_email', buildEmailToken())
    ).resolves.toEqual(REDEEMED);
    await expect(
      emailTokenRedeemHandler.redeem('confirm_email', buildEmailToken())
    ).resolves.toEqual(REDEEMED);

    const [first, second] = fetchSpy.mock.calls.map(
      ([, init]: [unknown, RequestInit]) =>
        (JSON.parse(String(init.body)) as { variables: { input: { clientMutationId: string } } })
          .variables.input.clientMutationId
    );
    expect(first).not.toBe(second);
  });

  it.each<[string, string, number, string]>([
    ['a coded GraphQL refusal', coded('CONFIRMATION_TOKEN_NOT_FOUND', 404), 200, 'invalid_link'],
    ['a coded refusal at HTTP 299', coded('EMAIL_CHANGE_TOKEN_EXPIRED', 400), 299, 'expired_link'],
    ['any body at HTTP 300', coded('CONFIRMATION_TOKEN_NOT_FOUND', 404), 300, 'transient'],
    ['HTTP 429', '', 429, 'rate_limited'],
    ['HTTP 503', coded('CONFIRMATION_TOKEN_NOT_FOUND', 404), 503, 'transient'],
    ['an unreadable body', 'not json', 200, 'transient'],
    ['an error list with a null entry', '{"errors":[null]}', 200, 'transient'],
  ])('answers %s with its failure', async (_name, text, status, reason) => {
    answer(text, status);

    await expect(
      emailTokenRedeemHandler.redeem('confirm_email_change', buildEmailToken())
    ).resolves.toEqual({ kind: 'failed', reason });
  });

  it.each(['{"data":{},"errors":[]}', '{"data":{},"errors":"none"}', 'null'])(
    'redeems an answer whose error list is empty or not a list: %s',
    async (text) => {
      answer(text);

      await expect(
        emailTokenRedeemHandler.redeem('cancel_email_change', buildEmailToken())
      ).resolves.toEqual(REDEEMED);
    }
  );

  it('answers a request that never reached the API as transient', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      emailTokenRedeemHandler.redeem('confirm_email', buildEmailToken())
    ).resolves.toEqual({ kind: 'failed', reason: 'transient' });
  });

  it('reports a failure with its operation, reason, status and request id', async () => {
    const fetchSpy = answer(coded('CONFIRMATION_TOKEN_NOT_FOUND', 404));

    await emailTokenRedeemHandler.redeem('confirm_email', buildEmailToken());

    const requestId = (sentInit(fetchSpy).headers as Record<string, string>)['X-Request-Id'];
    expect(capture).toHaveBeenCalledTimes(1);
    const [error, context] = capture.mock.calls[0] as [ApiError, unknown];
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      message: 'ConfirmUser failed',
      code: 'confirmation_token_not_found',
      status: 404,
    });
    expect(context).toEqual({
      source: 'auth:email-token',
      stage: 'confirm_email',
      'X-Request-Id': requestId,
    });
  });

  it('reports a failure that carries no status without one', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    await emailTokenRedeemHandler.redeem('cancel_email_change', buildEmailToken());

    const [error] = capture.mock.calls[0] as [ApiError];
    expect(error).toMatchObject({ message: 'CancelEmailChangeUser failed', code: 'network' });
    expect(error.status).toBeUndefined();
  });

  it('ends a local session after a confirmed e-mail change', async () => {
    answer('{"data":{}}');
    jest.spyOn(authSessionProvider, 'token').mockReturnValue(buildEmailToken());
    const signOut = jest.spyOn(authSessionProvider, 'signOut').mockImplementation(() => undefined);

    await emailTokenRedeemHandler.redeem('confirm_email_change', buildEmailToken());

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('keeps a session that replaced the one held when the e-mail change was sent', async () => {
    answer('{"data":{}}');
    jest
      .spyOn(authSessionProvider, 'token')
      .mockReturnValueOnce(buildEmailToken())
      .mockReturnValue(buildEmailToken());
    const signOut = jest.spyOn(authSessionProvider, 'signOut').mockImplementation(() => undefined);

    await expect(
      emailTokenRedeemHandler.redeem('confirm_email_change', buildEmailToken())
    ).resolves.toEqual(REDEEMED);

    expect(signOut).not.toHaveBeenCalled();
  });

  it('redeems through the collaborators it is given', async () => {
    const send = jest.fn().mockResolvedValue({ status: 200, text: '{"data":{}}' });
    const outcome = { kind: 'redeemed' } as const;
    const toRedeemedOutcome = jest.fn().mockReturnValue(outcome);
    const handler = new EmailTokenRedeemHandler(
      { send } as unknown as UserServiceGraphQLClient,
      undefined,
      { toRedeemedOutcome } as unknown as EmailTokenTransformer
    );
    const fetchSpy = jest.spyOn(globalThis, 'fetch');

    await expect(handler.redeem('confirm_email', buildEmailToken())).resolves.toBe(outcome);
    expect(send).toHaveBeenCalledTimes(1);
    expect(toRedeemedOutcome).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('signs nobody out after a confirmed e-mail change without a session', async () => {
    answer('{"data":{}}');
    jest.spyOn(authSessionProvider, 'token').mockReturnValue(null);
    const signOut = jest.spyOn(authSessionProvider, 'signOut').mockImplementation(() => undefined);

    await emailTokenRedeemHandler.redeem('confirm_email_change', buildEmailToken());

    expect(signOut).not.toHaveBeenCalled();
  });

  it.each<EmailTokenAction>(['confirm_email', 'cancel_email_change'])(
    'keeps a local session after %s',
    async (action) => {
      answer('{"data":{}}');
      jest.spyOn(authSessionProvider, 'token').mockReturnValue(buildEmailToken());
      const signOut = jest
        .spyOn(authSessionProvider, 'signOut')
        .mockImplementation(() => undefined);

      await emailTokenRedeemHandler.redeem(action, buildEmailToken());

      expect(signOut).not.toHaveBeenCalled();
    }
  );

  it('keeps a local session when the e-mail change is refused', async () => {
    answer(coded('EMAIL_CHANGE_TOKEN_EXPIRED', 400));
    jest.spyOn(authSessionProvider, 'token').mockReturnValue(buildEmailToken());
    const signOut = jest.spyOn(authSessionProvider, 'signOut').mockImplementation(() => undefined);

    await emailTokenRedeemHandler.redeem('confirm_email_change', buildEmailToken());

    expect(signOut).not.toHaveBeenCalled();
  });
});
