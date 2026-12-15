import { ApolloError } from '@apollo/client';
import { http, HttpResponse } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import RegistrationAPI from '@/modules/user/features/auth/repositories/registration-api';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import ApiErrorFactory from '@auth/repositories/api-error-factory';
import ApiStatusErrorFactory from '@auth/repositories/api-status-error-factory';
import { buildClientMutationId, buildUser, buildUserId } from '@tests/builders';
import { assertInstanceOf } from '@tests/utils/assert-result';
import container from '@tests/utils/shell-container';
import { ApiError, ConflictError } from '@vilnacrm/platform-module/api-errors';
import HttpErrorGuard from '@vilnacrm/platform-module/https-client/http-error-guard';

import server, { GRAPHQL_URL } from '../../../../mocks/server';

type ApolloClientLike = import('@apollo/client').ApolloClient<
  import('@apollo/client').NormalizedCacheObject
>;

type EmptyResponseCase = [label: string, body: Record<string, unknown>, missingFields: string[]];

const credentials = buildUser();
const { email, fullName, password } = credentials;

const createUserSuccessBody = {
  data: {
    createUser: {
      user: { id: buildUserId(), confirmed: true, email, initials: fullName },
      clientMutationId: buildClientMutationId(),
    },
  },
};

describe('RegistrationAPI Integration', () => {
  let registrationAPI: RegistrationAPI;

  afterEach(() => server.resetHandlers());

  beforeEach(() => {
    registrationAPI = container.resolve<RegistrationAPI>(AUTH_TOKENS.RegistrationAPI);
  });

  describe('successful registration', () => {
    it('creates the user via the GraphQL mutation and maps the payload', async () => {
      let capturedInput: Record<string, string> | undefined;

      server.use(
        http.post(GRAPHQL_URL, async ({ request }) => {
          const body = (await request.json()) as { variables?: { input?: Record<string, string> } };
          capturedInput = body.variables?.input;
          return HttpResponse.json(createUserSuccessBody);
        })
      );

      const result = await registrationAPI.register(credentials);

      expect(result).toEqual({ email, fullName });
      expect(capturedInput).toEqual({
        email,
        initials: fullName,
        password,
        clientMutationId: expect.any(String),
      });
    });

    it('trims the full name into initials before sending', async () => {
      let capturedInput: Record<string, string> | undefined;

      server.use(
        http.post(GRAPHQL_URL, async ({ request }) => {
          const body = (await request.json()) as { variables?: { input?: Record<string, string> } };
          capturedInput = body.variables?.input;
          return HttpResponse.json(createUserSuccessBody);
        })
      );

      await registrationAPI.register({ ...credentials, fullName: `  ${fullName}  ` });

      expect(capturedInput?.initials).toBe(fullName);
    });
  });

  describe('empty responses', () => {
    const emptyResponseCases: EmptyResponseCase[] = [
      ['data is null', { data: null }, ['createUser']],
      ['createUser is null', { data: { createUser: null } }, []],
      ['user is null', { data: { createUser: { user: null } } }, ['clientMutationId']],
    ];

    it.each(emptyResponseCases)(
      'resolves to undefined when %s',
      async (_label, body, missingCacheFields) => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

        server.use(http.post(GRAPHQL_URL, () => HttpResponse.json(body)));

        await expect(registrationAPI.register(credentials)).resolves.toBeUndefined();

        expect(consoleError).toHaveBeenCalledTimes(missingCacheFields.length);
        missingCacheFields.forEach((field, index) => {
          const [message] = consoleError.mock.calls[index] as [string];

          expect(message).toContain('https://go.apollo.dev/c/err#');
          expect(decodeURIComponent(message)).toContain(`"${field}"`);
        });
      }
    );
  });

  describe('error handling', () => {
    it('maps a transport 409 to a ConflictError that names no field', async () => {
      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json(
            {
              errors: [
                {
                  message: 'Email already exists',
                  extensions: { code: 'CONFLICT', http: { status: 409 } },
                },
              ],
            },
            { status: 409 }
          )
        )
      );

      const rejection = await registrationAPI
        .register(credentials)
        .catch((caught: unknown) => caught);

      assertInstanceOf(rejection, ConflictError);
      expect(rejection.field).toBeUndefined();
    });

    it('maps a 200 already-registered violation to a ConflictError on the e-mail', async () => {
      const message = 'This email address is already registered';
      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json({
            data: { createUser: null },
            errors: [
              {
                message: `email: ${message}`,
                extensions: {
                  code: 'VALIDATION_FAILED',
                  status: 422,
                  violations: [{ path: 'email', message, code: 'EMAIL_ALREADY_REGISTERED' }],
                },
              },
            ],
          })
        )
      );

      const rejection = await registrationAPI
        .register(credentials)
        .catch((caught: unknown) => caught);

      assertInstanceOf(rejection, ConflictError);
      expect(rejection.field).toBe('email');
    });

    it('throws an ApiError on a GraphQL error response without a status', async () => {
      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json({ data: null, errors: [{ message: 'Something wrong' }] })
        )
      );

      await expect(registrationAPI.register(credentials)).rejects.toBeInstanceOf(ApiError);
    });

    it('converts an Apollo error that carries no http status generically', async () => {
      const mutate = jest
        .fn()
        .mockRejectedValue(new ApolloError({ graphQLErrors: [{ message: 'no status' } as never] }));
      const api = new RegistrationAPI(
        { mutate } as unknown as ApolloClientLike,
        new ApiErrorFactory(new ApiStatusErrorFactory(), new HttpErrorGuard()),
        container.resolve<UserServiceErrorTransformer>(AUTH_TOKENS.UserServiceErrorTransformer)
      );

      await expect(api.register(credentials)).rejects.toBeInstanceOf(ApiError);
    });

    it('throws an ApiError on a network failure', async () => {
      server.use(http.post(GRAPHQL_URL, () => HttpResponse.error()));

      await expect(registrationAPI.register(credentials)).rejects.toBeInstanceOf(ApiError);
    });
  });

  describe('request cancellation', () => {
    it('throws an AbortError when the signal is already aborted', async () => {
      const controller = new AbortController();
      controller.abort();

      server.use(
        http.post(GRAPHQL_URL, () =>
          HttpResponse.json({ errors: [{ message: 'unused' }] }, { status: 500 })
        )
      );

      await expect(
        registrationAPI.register(credentials, { signal: controller.signal })
      ).rejects.toMatchObject({ name: 'AbortError' });
    });
  });

  describe('DI container integration', () => {
    it('is resolvable from the DI container multiple times', () => {
      const instance1 = container.resolve<RegistrationAPI>(AUTH_TOKENS.RegistrationAPI);
      const instance2 = container.resolve<RegistrationAPI>(AUTH_TOKENS.RegistrationAPI);

      expect(instance1).toBeInstanceOf(RegistrationAPI);
      expect(instance2).toBeInstanceOf(RegistrationAPI);
    });
  });
});
