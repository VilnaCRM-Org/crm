import { ApolloError } from '@apollo/client';
import { faker } from '@faker-js/faker';
import type { GraphQLFormattedError } from 'graphql';

import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import type {
  FieldViolationReason,
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { HttpError } from '@vilnacrm/platform-module/https-client/http-error';

const transformer = new UserServiceErrorTransformer(new FieldViolationParser());

const none = { items: [], complete: true };

const withNetworkError = (networkError: Error): ApolloError => new ApolloError({ networkError });

const serverError = (statusCode: number): ApolloError =>
  withNetworkError(Object.assign(new Error('Response not successful'), { statusCode }));

const graphQLError = (message: string, extensions?: Record<string, unknown>): ApolloError =>
  new ApolloError({ graphQLErrors: [extensions ? { message, extensions } : { message }] });

const abortError = (): Error => Object.assign(new Error('aborted'), { name: 'AbortError' });

const violation = (
  path: string,
  status: number | null,
  reason: FieldViolationReason = 'other'
): UserServiceFailure => ({
  reason: 'violation',
  status,
  violations: { items: [{ path, reason }], complete: true },
});

const violationsAt = (paths: readonly string[], status: number | null): UserServiceFailure => ({
  reason: 'violation',
  status,
  violations: { items: paths.map((path) => ({ path, reason: 'other' as const })), complete: true },
});

const violationEntry = (path: string, code?: string): Record<string, unknown> => ({
  path,
  message: faker.lorem.sentence(),
  ...(code === undefined ? {} : { code }),
});

const validationError = (
  paths: readonly string[],
  status: number | null = 422
): GraphQLFormattedError => ({
  message: paths.map((path) => `${path}: ${faker.lorem.sentence()}`).join('\n'),
  extensions: {
    code: 'VALIDATION_FAILED',
    ...(status === null ? {} : { status }),
    violations: paths.map((path) => violationEntry(path)),
  },
});

const validationFailure = (paths: readonly string[], status: number | null = 422): ApolloError =>
  new ApolloError({ graphQLErrors: [validationError(paths, status)] });

const failed = (reason: UserServiceFailureReason, status: number | null): UserServiceFailure => ({
  reason,
  status,
  violations: none,
});

const loadTransformer = async (): Promise<UserServiceErrorTransformer> => {
  const { Transformer, Parser } = await loadIsolated(async () => ({
    Transformer: (await import('@/modules/user/transformers/user-service-error-transformer'))
      .default,
    Parser: (await import('@/modules/user/transformers/field-violation-parser')).default,
  }));
  return new Transformer(new Parser());
};

describe('UserServiceErrorTransformer', () => {
  it.each([
    [0, 'network'],
    [401, 'unauthenticated'],
    [422, 'violation'],
    [423, 'locked'],
    [429, 'rate_limited'],
  ])('maps a freshly loaded status %i to %s', async (statusCode, reason) => {
    const loaded = await loadTransformer();
    const networkError = Object.assign(new Error('failed'), { statusCode });

    expect(loaded.normalize(withNetworkError(networkError))).toEqual({
      reason,
      status: statusCode,
      violations: none,
    });
  });

  it.each(['email', 'token', 'newPassword', 'initials', 'twoFactorCode'])(
    'reads a freshly loaded VALIDATION_FAILED %s violation from extensions.violations',
    async (path) => {
      const loaded = await loadTransformer();

      expect(loaded.normalize(validationFailure([path]))).toEqual(violation(path, 422));
    }
  );

  it('classifies any error as aborted when the caller signal is aborted', () => {
    const controller = new AbortController();
    controller.abort();

    expect(transformer.normalize(serverError(503), controller.signal)).toEqual({
      reason: 'aborted',
      status: null,
      violations: none,
    });
  });

  it.each([
    ['a thrown AbortError', abortError()],
    ['an AbortError network error', withNetworkError(abortError())],
  ])('classifies %s as aborted', (_name, error) => {
    expect(transformer.normalize(error).reason).toBe('aborted');
  });

  it.each([
    [
      'the deadline HttpError',
      new HttpError({ status: 0, message: 'Request timed out' }),
      'network',
      0,
    ],
    ['HTTP 429', { statusCode: 429 }, 'rate_limited', 429],
    ['HTTP 500', { statusCode: 500 }, 'server', 500],
    ['HTTP 503', { statusCode: 503 }, 'server', 503],
    ['HTTP 599', { statusCode: 599 }, 'server', 599],
    ['HTTP 400', { statusCode: 400 }, 'unknown', 400],
    ['a statusCode beside a status', { statusCode: 401, status: 503 }, 'unauthenticated', 401],
    ['a status-only 503', { status: 503 }, 'server', 503],
    ['a status beside a non-numeric statusCode', { statusCode: '401', status: 503 }, 'server', 503],
    ['a non-numeric status', { status: '503' }, 'network', null],
  ])('classifies %s as %s with the status kept', (_name, cause, reason, status) => {
    const networkError = Object.assign(new Error('failed'), cause);

    expect(transformer.normalize(withNetworkError(networkError))).toEqual({
      reason,
      status,
      violations: none,
    });
  });

  it.each(['Failed to fetch', 'Load failed'])(
    'classifies a status-less "%s" network error as network',
    (message) => {
      expect(transformer.normalize(withNetworkError(new TypeError(message)))).toEqual({
        reason: 'network',
        status: null,
        violations: none,
      });
    }
  );

  describe('validation errors', () => {
    it('keeps a VALIDATION_FAILED error without a status as violations with a null status', () => {
      expect(transformer.normalize(validationFailure(['email'], null))).toEqual(
        violation('email', null)
      );
    });

    it('reads every violation of one error in order', () => {
      expect(transformer.normalize(validationFailure(['initials', 'email']))).toEqual(
        violationsAt(['initials', 'email'], 422)
      );
    });

    it('reads the EMAIL_ALREADY_REGISTERED violation code as a taken e-mail', () => {
      const error = graphQLError(`email: ${faker.lorem.sentence()}`, {
        code: 'VALIDATION_FAILED',
        status: 422,
        violations: [violationEntry('email', 'EMAIL_ALREADY_REGISTERED')],
      });

      expect(transformer.normalize(error)).toEqual(violation('email', 422, 'taken'));
    });

    it('reads a top-level EMAIL_ALREADY_REGISTERED, loaded in the test, as taken', async () => {
      const loaded = await loadTransformer();
      const error = graphQLError(faker.lorem.sentence(), {
        code: 'EMAIL_ALREADY_REGISTERED',
        status: 409,
      });

      expect(loaded.normalize(error)).toEqual(violation('email', 409, 'taken'));
    });

    it('flags the set incomplete when a violation has no path', () => {
      const error = graphQLError(faker.lorem.sentence(), {
        code: 'VALIDATION_FAILED',
        status: 422,
        violations: [violationEntry('initials'), { message: faker.lorem.sentence() }],
      });

      expect(transformer.normalize(error).violations).toEqual({
        items: [{ path: 'initials', reason: 'other' }],
        complete: false,
      });
    });

    it('reads a VALIDATION_FAILED error without violations as an empty violation set', () => {
      const error = graphQLError(faker.lorem.sentence(), {
        code: 'VALIDATION_FAILED',
        status: 422,
      });

      expect(transformer.normalize(error)).toEqual(failed('violation', 422));
    });

    it('never reads violations out of the message text', () => {
      const error = graphQLError('email: This email address is already registered', {
        status: 409,
      });

      expect(transformer.normalize(error)).toEqual(failed('unknown', 409));
    });

    it('ignores extensions.violations on an error whose code is not VALIDATION_FAILED', () => {
      const error = graphQLError(faker.lorem.sentence(), {
        code: 'BAD_REQUEST',
        status: 400,
        violations: [violationEntry('email')],
      });

      expect(transformer.normalize(error)).toEqual(failed('unknown', 400));
    });

    it('keeps a token violation that follows another violation', () => {
      expect(transformer.normalize(validationFailure(['newPassword', 'token']))).toEqual(
        violationsAt(['newPassword', 'token'], 422)
      );
    });

    it('prefers a token violation in a later GraphQL error over an earlier coded error', () => {
      const error = new ApolloError({
        graphQLErrors: [
          { message: faker.lorem.sentence(), extensions: { code: 'INTERNAL_SERVER_ERROR' } },
          validationError(['token']),
        ],
      });

      expect(transformer.normalize(error)).toEqual(violation('token', 422));
    });

    it('prefers a later GraphQL error whose violations include the token', () => {
      const error = new ApolloError({
        graphQLErrors: [validationError(['newPassword']), validationError(['email', 'token'])],
      });

      expect(transformer.normalize(error)).toEqual(violationsAt(['email', 'token'], 422));
    });

    it('classifies the first GraphQL error when none carries a token violation', () => {
      const error = new ApolloError({
        graphQLErrors: [
          {
            message: faker.lorem.sentence(),
            extensions: { code: 'INVALID_PASSWORD', status: 400 },
          },
          validationError(['email']),
        ],
      });

      expect(transformer.normalize(error)).toEqual(failed('invalid_password', 400));
    });
  });

  describe('codes', () => {
    it.each<[string, UserServiceFailureReason, number]>([
      ['INVALID_PASSWORD', 'invalid_password', 400],
      ['TWO_FACTOR_CODE_INVALID', 'invalid_code', 401],
      ['TWO_FACTOR_SESSION_EXPIRED', 'expired_session', 401],
      ['TWO_FACTOR_SETUP_NOT_INITIATED', 'setup_not_initiated', 401],
      ['TWO_FACTOR_ALREADY_ENABLED', 'already_enabled', 409],
      ['TWO_FACTOR_NOT_ENABLED', 'not_enabled', 403],
      ['REAUTHENTICATION_REQUIRED', 'reauth_required', 403],
      ['CONFIRMATION_RESEND_TOO_SOON', 'rate_limited', 429],
      ['PASSWORD_RESET_RATE_LIMITED', 'rate_limited', 429],
      ['TOO_MANY_REQUESTS', 'rate_limited', 429],
      ['PASSWORD_RESET_TOKEN_NOT_FOUND', 'invalid_reset_token', 404],
      ['PASSWORD_RESET_TOKEN_EXPIRED', 'invalid_reset_token', 400],
      ['PASSWORD_RESET_TOKEN_ALREADY_USED', 'invalid_reset_token', 400],
      ['PASSWORD_RESET_TOKEN_MISMATCH', 'invalid_reset_token', 400],
      ['PASSWORD_ALREADY_SET', 'password_already_set', 409],
      ['EMAIL_CHANGE_TOKEN_NOT_FOUND', 'email_change_token_not_found', 404],
      ['EMAIL_CHANGE_TOKEN_EXPIRED', 'email_change_token_expired', 400],
      ['CONFIRMATION_TOKEN_NOT_FOUND', 'confirmation_token_not_found', 404],
      ['INVALID_AVATAR', 'invalid_avatar', 422],
    ])(
      'maps the freshly loaded code %s to %s whatever the message',
      async (code, reason, status) => {
        const loaded = await loadTransformer();

        expect(loaded.normalize(graphQLError(faker.lorem.sentence(), { code, status }))).toEqual(
          failed(reason, status)
        );
        expect(loaded.normalize(graphQLError(faker.lorem.sentence(), { code }))).toEqual(
          failed(reason, null)
        );
      }
    );

    it.each<[string, UserServiceFailureReason]>([
      ['Access Denied.', 'access_denied'],
      ['Two-factor code required.', 'two_factor_required'],
    ])('maps FORBIDDEN "%s", loaded in the test, to %s', async (message, reason) => {
      const loaded = await loadTransformer();

      expect(loaded.normalize(graphQLError(message, { code: 'FORBIDDEN', status: 403 }))).toEqual(
        failed(reason, 403)
      );
    });

    it.each([
      ['another FORBIDDEN message', 'FORBIDDEN', 'Something else.'],
      ['a FORBIDDEN message with more text', 'FORBIDDEN', 'Access Denied. Now'],
      ['the message under another code', 'UNAUTHORIZED', 'Two-factor code required.'],
    ])('reads %s by its status only', (_name, code, message) => {
      expect(transformer.normalize(graphQLError(message, { code, status: 403 }))).toEqual(
        failed('unknown', 403)
      );
    });

    it.each(['Access Denied.', 'Two-factor code required.', 'Old password is invalid'])(
      'never reads "%s" without a code',
      (message) => {
        expect(transformer.normalize(graphQLError(message))).toEqual(failed('unknown', null));
        expect(transformer.normalize(graphQLError(message, { status: 403 }))).toEqual(
          failed('unknown', 403)
        );
      }
    );

    it.each<[string, number, UserServiceFailureReason]>([
      ['UNAUTHORIZED', 401, 'unauthenticated'],
      ['CLIENT_ERROR', 423, 'locked'],
      ['UNPROCESSABLE_ENTITY', 422, 'violation'],
      ['SERVER_ERROR', 500, 'server'],
      ['USER_NOT_FOUND', 404, 'unknown'],
      ['NOT_FOUND', 404, 'unknown'],
      ['CONFLICT', 409, 'unknown'],
      ['BAD_REQUEST', 400, 'unknown'],
    ])('reads a %s %i by its status as %s', (code, status, reason) => {
      expect(transformer.normalize(graphQLError(faker.lorem.sentence(), { code, status }))).toEqual(
        failed(reason, status)
      );
    });

    it.each([
      ['an uncoded message', undefined],
      ['empty extensions', {}],
      ['a code it does not know', { code: 'INTERNAL_SERVER_ERROR' }],
      ['a non-numeric status', { code: 'BAD_REQUEST', status: '400' }],
    ])('classifies %s without a numeric status as unknown', (_name, extensions) => {
      expect(transformer.normalize(graphQLError(faker.lorem.sentence(), extensions))).toEqual(
        failed('unknown', null)
      );
    });

    it('classifies extensions.status 423 without a code as locked', () => {
      expect(transformer.normalize(serverError(423))).toEqual(failed('locked', 423));
      expect(
        transformer.normalize(graphQLError('Account temporarily locked', { status: 423 }))
      ).toEqual(failed('locked', 423));
    });
  });

  it.each([
    ['a transport 401', serverError(401)],
    ['a GraphQL extensions.status 401', graphQLError('Unauthorized', { status: 401 })],
  ])('classifies %s as unauthenticated with status 401', (_name, error) => {
    expect(transformer.normalize(error)).toEqual(failed('unauthenticated', 401));
  });

  it.each([400, 402, 403, 404, 409])(
    'classifies a transport %i as unknown with its status',
    (status) => {
      expect(transformer.normalize(serverError(status))).toEqual(failed('unknown', status));
    }
  );

  it.each([
    ['a thrown non-Apollo error', new Error('boom')],
    ['a thrown string', 'boom'],
    ['null', null],
    ['an Apollo error with nothing in it', new ApolloError({})],
  ])('classifies %s as unknown', (_name, error) => {
    expect(transformer.normalize(error)).toEqual({
      reason: 'unknown',
      status: null,
      violations: none,
    });
  });
});
