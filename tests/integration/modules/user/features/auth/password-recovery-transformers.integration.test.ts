import { HttpResponse } from 'msw';

import '../../../../setup';
import container from '@/config/dependency-injection-config';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';
import type { GraphQLPasswordRecoveryRepository } from '@auth/repositories';
import PasswordRecoveryTransformer from '@auth/transformers/password-recovery-transformer';
import type {
  RecoveryFailedOutcome,
  RecoveryStep,
  RecoverySentOutcome,
} from '@auth/types/password-recovery/outcome';
import {
  buildCodedError,
  buildPassword,
  buildResetToken,
  buildValidationError,
  buildViolation,
  TAKEN_EMAIL_CODE,
  type UserServiceErrorData,
} from '@tests/builders';

import { answerRecoveryOperation } from '../../../../mocks/password-recovery-operations';
import server from '../../../../mocks/server';

const repository = (): GraphQLPasswordRecoveryRepository =>
  container.resolve<GraphQLPasswordRecoveryRepository>(AUTH_TOKENS.PasswordRecoveryRepository);
const errors = (): UserServiceErrorTransformer =>
  container.resolve<UserServiceErrorTransformer>(AUTH_TOKENS.UserServiceErrorTransformer);
const outcomes = (): PasswordRecoveryTransformer =>
  container.resolve<PasswordRecoveryTransformer>(AUTH_TOKENS.PasswordRecoveryTransformer);

const graphQLErrorBody = (message: string, extensions?: Record<string, unknown>): Response =>
  HttpResponse.json({ data: null, errors: [{ message, extensions }] });

const errorBody = (error: UserServiceErrorData): Response =>
  HttpResponse.json({ data: null, errors: [error] });

const violationsBody = (...paths: string[]): Response =>
  errorBody(buildValidationError(paths.map((path) => buildViolation(path))));

const run = async (
  step: RecoveryStep,
  controller: AbortController = new AbortController()
): Promise<RecoverySentOutcome | RecoveryFailedOutcome> => {
  const { signal } = controller;
  const email = 'eirene@gmail.com';
  try {
    if (step === 'request') {
      await repository().requestReset({ email }, signal);
    } else {
      await repository().confirmReset(
        { token: buildResetToken(), newPassword: buildPassword() },
        signal
      );
    }
    return outcomes().toSentOutcome({ email });
  } catch (caught: unknown) {
    return outcomes().fromFailure(step, errors().normalize(caught, signal));
  }
};

describe('password recovery transformers over real GraphQL answers', () => {
  afterEach(() => server.resetHandlers());

  it('resolves both transformers as singletons', () => {
    expect(errors()).toBeInstanceOf(UserServiceErrorTransformer);
    expect(errors()).toBe(errors());
    expect(outcomes()).toBeInstanceOf(PasswordRecoveryTransformer);
    expect(outcomes()).toBe(outcomes());
  });

  it('turns a resolved request into the masked sent outcome', async () => {
    const answered = answerRecoveryOperation('request', () =>
      HttpResponse.json({ data: { requestPasswordResetUser: null } })
    );

    await expect(run('request')).resolves.toEqual({
      kind: 'sent',
      maskedEmail: 'eir*****@gmail.com',
    });
    expect(answered).toHaveLength(1);
    expect(outcomes().toConfirmedOutcome()).toEqual({ kind: 'confirmed' });
  });

  it.each<[string, () => Response, RecoveryStep, RecoveryFailedOutcome['failure']]>([
    [
      'an e-mail violation',
      (): Response => violationsBody('email'),
      'request',
      { reason: 'invalid_email', retryable: false },
    ],
    [
      'a newPassword violation',
      (): Response => violationsBody('newPassword'),
      'confirm',
      { reason: 'policy_rejected', retryable: false },
    ],
    ...(
      [
        ['PASSWORD_RESET_TOKEN_NOT_FOUND', 404],
        ['PASSWORD_RESET_TOKEN_EXPIRED', 400],
        ['PASSWORD_RESET_TOKEN_ALREADY_USED', 400],
        ['PASSWORD_RESET_TOKEN_MISMATCH', 400],
      ] as const
    ).map(
      ([code, status]): [
        string,
        () => Response,
        RecoveryStep,
        RecoveryFailedOutcome['failure'],
      ] => [
        code,
        (): Response => errorBody(buildCodedError(code, status)),
        'confirm',
        { reason: 'invalid_link', retryable: false },
      ]
    ),
    [
      'PASSWORD_RESET_RATE_LIMITED',
      (): Response => errorBody(buildCodedError('PASSWORD_RESET_RATE_LIMITED', 429)),
      'request',
      { reason: 'rate_limited', retryable: false },
    ],
    [
      'an uncoded refusal on confirm',
      (): Response => graphQLErrorBody('Token has expired.'),
      'confirm',
      { reason: 'server', retryable: true },
    ],
    [
      'HTTP 429',
      (): Response => new HttpResponse(null, { status: 429 }),
      'request',
      { reason: 'rate_limited', retryable: false },
    ],
    [
      'a token violation on confirm',
      (): Response => violationsBody('token'),
      'confirm',
      { reason: 'invalid_link', retryable: false },
    ],
    [
      'a 429 GraphQL error without a property',
      (): Response => graphQLErrorBody('Too many requests.', { status: 429 }),
      'request',
      { reason: 'rate_limited', retryable: false },
    ],
    [
      'HTTP 400',
      (): Response => new HttpResponse(null, { status: 400 }),
      'request',
      { reason: 'server', retryable: true },
    ],
    [
      'HTTP 503',
      (): Response => new HttpResponse(null, { status: 503 }),
      'confirm',
      { reason: 'server', retryable: true },
    ],
    [
      'a network error',
      (): Response => HttpResponse.error(),
      'request',
      { reason: 'network', retryable: true },
    ],
  ])('turns %s into its outcome', async (_name, response, step, expected) => {
    const answered = answerRecoveryOperation(step, response);

    await expect(run(step)).resolves.toEqual({ kind: 'failed', failure: expected });
    expect(answered).toHaveLength(1);
  });

  it('turns a request aborted before it is sent into a retryable network outcome', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(run('confirm', controller)).resolves.toEqual({
      kind: 'failed',
      failure: { reason: 'network', retryable: true },
    });
  });

  it.each([
    ['jo@x.io', 'j*****@x.io'],
    ['no-at-sign', '*****'],
  ])('masks %s as %s', (email, maskedEmail) => {
    expect(outcomes().toSentOutcome({ email })).toEqual({ kind: 'sent', maskedEmail });
  });

  it.each([
    ['null', null, 'unknown'],
    ['a thrown AbortError', new DOMException('aborted', 'AbortError'), 'aborted'],
    [
      'a network error with an out-of-range status',
      { networkError: { statusCode: 600 } },
      'unknown',
    ],
  ])('normalises %s to %s', (_name, error, reason) => {
    expect(errors().normalize(error).reason).toBe(reason);
  });
});

const normalized = async (response: () => Response): Promise<UserServiceFailure> => {
  answerRecoveryOperation('confirm', response);
  const caught = await repository()
    .confirmReset(
      { token: buildResetToken(), newPassword: buildPassword() },
      new AbortController().signal
    )
    .then(
      () => null,
      (error: unknown) => error
    );
  return errors().normalize(caught);
};

const failureOf = (
  reason: UserServiceFailure['reason'],
  status: number | null,
  items: UserServiceFailure['violations']['items'] = []
): UserServiceFailure => ({ reason, status, violations: { items, complete: true } });

describe('the settings rows of the container-resolved UserServiceErrorTransformer', () => {
  afterEach(() => server.resetHandlers());

  it.each<[string, () => Response, UserServiceFailure]>([
    [
      'a transport 401',
      (): Response => new HttpResponse(null, { status: 401 }),
      failureOf('unauthenticated', 401),
    ],
    [
      'a GraphQL extensions.status 401',
      (): Response => graphQLErrorBody('Unauthorized', { status: 401 }),
      failureOf('unauthenticated', 401),
    ],
    [
      'Access Denied. without a code',
      (): Response => graphQLErrorBody('Access Denied.', { status: 403 }),
      failureOf('unknown', 403),
    ],
    [
      'Access Denied. with FORBIDDEN and 403',
      (): Response => errorBody(buildCodedError('FORBIDDEN', 403, 'Access Denied.')),
      failureOf('access_denied', 403),
    ],
    [
      'INVALID_PASSWORD in English',
      (): Response =>
        errorBody(buildCodedError('INVALID_PASSWORD', 400, 'Old password is invalid')),
      failureOf('invalid_password', 400),
    ],
    [
      'INVALID_PASSWORD in Ukrainian',
      (): Response => errorBody(buildCodedError('INVALID_PASSWORD', 400, 'Старий пароль невірний')),
      failureOf('invalid_password', 400),
    ],
    [
      'the EMAIL_ALREADY_REGISTERED violation',
      (): Response =>
        errorBody(buildValidationError([buildViolation('email', { code: TAKEN_EMAIL_CODE })])),
      failureOf('violation', 422, [{ path: 'email', reason: 'taken' }]),
    ],
    [
      'a top-level EMAIL_ALREADY_REGISTERED',
      (): Response => errorBody(buildCodedError(TAKEN_EMAIL_CODE, 409)),
      failureOf('violation', 409, [{ path: 'email', reason: 'taken' }]),
    ],
    [
      'the uniqueness text without a code',
      (): Response =>
        graphQLErrorBody('email: This email address is already registered', { status: 422 }),
      failureOf('violation', 422),
    ],
    [
      'an initials violation',
      (): Response => violationsBody('initials'),
      failureOf('violation', 422, [{ path: 'initials', reason: 'other' }]),
    ],
  ])('normalises %s', async (_name, response, expected) => {
    await expect(normalized(response)).resolves.toEqual(expected);
  });

  it.each<[string, readonly string[], RecoveryFailedOutcome['failure']]>([
    [
      'a newPassword violation before a token violation',
      ['newPassword', 'token'],
      { reason: 'invalid_link', retryable: false },
    ],
    [
      'a token violation before a newPassword violation',
      ['token', 'newPassword'],
      { reason: 'invalid_link', retryable: false },
    ],
    [
      'a token violation beside an unknown one',
      ['token', 'clientMutationId'],
      { reason: 'invalid_link', retryable: false },
    ],
    [
      'a newPassword violation beside an unknown one',
      ['newPassword', 'clientMutationId'],
      { reason: 'policy_rejected', retryable: false },
    ],
  ])('keeps the confirm outcome of %s', async (_name, paths, expected) => {
    answerRecoveryOperation('confirm', () => violationsBody(...paths));

    await expect(run('confirm')).resolves.toEqual({ kind: 'failed', failure: expected });
  });
});
