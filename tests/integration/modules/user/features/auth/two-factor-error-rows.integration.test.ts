import { HttpResponse } from 'msw';

import '../../../../setup';
import container from '@/config/dependency-injection-config';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';
import type { GraphQLPasswordRecoveryRepository } from '@auth/repositories';
import {
  buildCodedError,
  buildPassword,
  buildResetToken,
  buildValidationError,
  buildViolation,
  type UserServiceErrorData,
} from '@tests/builders';

import { answerRecoveryOperation } from '../../../../mocks/password-recovery-operations';
import server from '../../../../mocks/server';

const repository = (): GraphQLPasswordRecoveryRepository =>
  container.resolve<GraphQLPasswordRecoveryRepository>(AUTH_TOKENS.PasswordRecoveryRepository);
const errors = (): UserServiceErrorTransformer =>
  container.resolve<UserServiceErrorTransformer>(AUTH_TOKENS.UserServiceErrorTransformer);

const graphQLErrorBody = (message: string, extensions?: Record<string, unknown>): Response =>
  HttpResponse.json({ data: null, errors: [{ message, extensions }] });

const errorBody = (error: UserServiceErrorData): Response =>
  HttpResponse.json({ data: null, errors: [error] });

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

describe('the two-factor rows of the container-resolved UserServiceErrorTransformer', () => {
  afterEach(() => server.resetHandlers());

  it.each<[string, () => Response, UserServiceFailure]>([
    [
      'a transport 423',
      (): Response => new HttpResponse(null, { status: 423 }),
      failureOf('locked', 423),
    ],
    [
      'a GraphQL extensions.status 423',
      (): Response => graphQLErrorBody('Account temporarily locked', { status: 423 }),
      failureOf('locked', 423),
    ],
    [
      'a CLIENT_ERROR 423',
      (): Response => errorBody(buildCodedError('CLIENT_ERROR', 423)),
      failureOf('locked', 423),
    ],
    [
      'TWO_FACTOR_CODE_INVALID',
      (): Response => errorBody(buildCodedError('TWO_FACTOR_CODE_INVALID', 401)),
      failureOf('invalid_code', 401),
    ],
    [
      'TWO_FACTOR_SESSION_EXPIRED',
      (): Response => errorBody(buildCodedError('TWO_FACTOR_SESSION_EXPIRED', 401)),
      failureOf('expired_session', 401),
    ],
    [
      'TWO_FACTOR_SETUP_NOT_INITIATED',
      (): Response => errorBody(buildCodedError('TWO_FACTOR_SETUP_NOT_INITIATED', 401)),
      failureOf('setup_not_initiated', 401),
    ],
    [
      'TWO_FACTOR_ALREADY_ENABLED',
      (): Response => errorBody(buildCodedError('TWO_FACTOR_ALREADY_ENABLED', 409)),
      failureOf('already_enabled', 409),
    ],
    [
      'TWO_FACTOR_NOT_ENABLED',
      (): Response => errorBody(buildCodedError('TWO_FACTOR_NOT_ENABLED', 403)),
      failureOf('not_enabled', 403),
    ],
    [
      'REAUTHENTICATION_REQUIRED',
      (): Response => errorBody(buildCodedError('REAUTHENTICATION_REQUIRED', 403)),
      failureOf('reauth_required', 403),
    ],
    [
      'FORBIDDEN "Two-factor code required."',
      (): Response => errorBody(buildCodedError('FORBIDDEN', 403, 'Two-factor code required.')),
      failureOf('two_factor_required', 403),
    ],
    [
      'a twoFactorCode violation',
      (): Response => errorBody(buildValidationError([buildViolation('twoFactorCode')])),
      failureOf('violation', 422, [{ path: 'twoFactorCode', reason: 'other' }]),
    ],
    [
      'the wrong-code text without its code',
      (): Response => graphQLErrorBody('Invalid two-factor code.', { status: 401 }),
      failureOf('unauthenticated', 401),
    ],
  ])('normalises %s', async (_name, response, expected) => {
    await expect(normalized(response)).resolves.toEqual(expected);
  });
});
