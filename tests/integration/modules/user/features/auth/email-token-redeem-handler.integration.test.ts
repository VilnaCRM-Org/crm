import { HttpResponse } from 'msw';

import '../../../../setup';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import emailTokenRedeemHandler from '@auth/utils/email-token-redeem-handler';
import {
  buildAccessToken,
  buildClientMutationId,
  buildCodedError,
  buildEmailToken,
  buildValidationError,
  buildViolation,
  TAKEN_EMAIL_CODE,
} from '@tests/builders';
import observabilityCore from '@vilnacrm/platform-module/observability';
import sessionStore from '@vilnacrm/platform-module/session';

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

describe('emailTokenRedeemHandler over msw', () => {
  beforeEach(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
    jest.spyOn(observabilityCore, 'captureError').mockImplementation(() => undefined);
  });

  afterEach(() => {
    server.resetHandlers();
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
    jest.restoreAllMocks();
  });

  it.each(ACTIONS)('sends %s once with the token and a fresh clientMutationId', async (action) => {
    const token = buildEmailToken();
    const answered = answerEmailTokenOperation(action, () => redeemedBody(action));

    await expect(emailTokenRedeemHandler.redeem(action, token)).resolves.toEqual({
      kind: 'redeemed',
    });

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
    [
      'an unreadable body',
      (): Response => new HttpResponse('not json', { status: 200 }),
      'confirm_email',
      failed('transient'),
    ],
    ['a network error', (): Response => HttpResponse.error(), 'confirm_email', failed('transient')],
  ])('answers %s with its outcome', async (_name, respond, action, expected) => {
    const answered = answerEmailTokenOperation(action, respond);

    await expect(emailTokenRedeemHandler.redeem(action, buildEmailToken())).resolves.toEqual(
      expected
    );
    expect(answered).toHaveLength(1);
  });

  it('ends the local session after a confirmed e-mail change', async () => {
    sessionStore.establish({ token: buildAccessToken(), refreshToken: null });
    answerEmailTokenOperation('confirm_email_change', () => redeemedBody('confirm_email_change'));

    await emailTokenRedeemHandler.redeem('confirm_email_change', buildEmailToken());

    expect(sessionStore.token()).toBeNull();
  });

  it.each<EmailTokenAction>(['confirm_email', 'cancel_email_change'])(
    'keeps the local session after %s',
    async (action) => {
      const token = buildAccessToken();
      sessionStore.establish({ token, refreshToken: null });
      answerEmailTokenOperation(action, () => redeemedBody(action));

      await emailTokenRedeemHandler.redeem(action, buildEmailToken());

      expect(sessionStore.token()).toBe(token);
    }
  );

  it('keeps the local session when the e-mail change is refused', async () => {
    const token = buildAccessToken();
    sessionStore.establish({ token, refreshToken: null });
    answerEmailTokenOperation('confirm_email_change', () =>
      codedBody('EMAIL_CHANGE_TOKEN_EXPIRED', 400)
    );

    await emailTokenRedeemHandler.redeem('confirm_email_change', buildEmailToken());

    expect(sessionStore.token()).toBe(token);
  });

  it('reports a refused redemption through the observability boundary', async () => {
    answerEmailTokenOperation('confirm_email', () =>
      codedBody('CONFIRMATION_TOKEN_NOT_FOUND', 404)
    );

    await emailTokenRedeemHandler.redeem('confirm_email', buildEmailToken());

    expect(observabilityCore.captureError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'ConfirmUser failed',
        code: 'confirmation_token_not_found',
        status: 404,
      }),
      expect.objectContaining({ source: 'auth:email-token', stage: 'confirm_email' })
    );
  });
});
