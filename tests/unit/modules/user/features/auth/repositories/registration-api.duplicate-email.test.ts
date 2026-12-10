import { ApolloError } from '@apollo/client';

import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import ApiErrorFactory from '@auth/repositories/api-error-factory';
import ApiStatusErrorFactory from '@auth/repositories/api-status-error-factory';
import RegistrationAPI from '@auth/repositories/registration-api';
import { buildUser } from '@tests/builders';
import { assertInstanceOf } from '@tests/utils/assert-result';
import { ApiError, ApiErrorCodes, ConflictError } from '@vilnacrm/platform-module/api-errors';
import HttpErrorGuard from '@vilnacrm/platform-module/https-client/http-error-guard';

type ApolloClientLike = import('@apollo/client').ApolloClient<
  import('@apollo/client').NormalizedCacheObject
>;

const TAKEN = 'EMAIL_ALREADY_REGISTERED';

const rejectionFor = (extensions: Record<string, unknown>): Promise<unknown> => {
  const graphQLErrors = [
    { message: 'email: This email address is already registered', extensions },
  ];
  const mutate = jest.fn().mockRejectedValue(new ApolloError({ graphQLErrors }));
  const api = new RegistrationAPI(
    { mutate } as unknown as ApolloClientLike,
    new ApiErrorFactory(new ApiStatusErrorFactory(), new HttpErrorGuard()),
    new UserServiceErrorTransformer(new FieldViolationParser())
  );
  return api.register(buildUser()).catch((caught: unknown) => caught);
};

const validation = (...violations: Record<string, unknown>[]): Record<string, unknown> => ({
  code: 'VALIDATION_FAILED',
  status: 422,
  violations,
});

describe('RegistrationAPI — an address user-service already has', () => {
  it.each([
    ['the violation code', validation({ path: 'email', message: 'Taken', code: TAKEN })],
    ['the top-level code', { code: TAKEN, status: 409 }],
  ])('reports a conflict on the e-mail for %s', async (_case, extensions) => {
    const rejection = await rejectionFor(extensions);

    assertInstanceOf(rejection, ConflictError);
    expect(rejection.message).toBe('Registration conflict. The e-mail address is registered.');
    expect(rejection.field).toBe('email');
  });

  it('reports a conflict on the e-mail when it is one of several violations', async () => {
    const rejection = await rejectionFor(
      validation(
        { path: 'password', message: 'This value is too weak.' },
        { path: 'email', message: 'Taken', code: TAKEN }
      )
    );

    assertInstanceOf(rejection, ConflictError);
    expect(rejection.field).toBe('email');
  });

  it.each([
    ['another e-mail violation', validation({ path: 'email', message: 'Not valid.' })],
    ['another property', validation({ path: 'initials', message: 'Taken', code: TAKEN })],
    ['the uniqueness message without a code', { status: 422 }],
  ])('keeps %s out of the conflict path', async (_case, extensions) => {
    const rejection = await rejectionFor(extensions);

    expect(rejection).toBeInstanceOf(ApiError);
    expect((rejection as ApiError).code).toBe(ApiErrorCodes.UNKNOWN);
  });
});
