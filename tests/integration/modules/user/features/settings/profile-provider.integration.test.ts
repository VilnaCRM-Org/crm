import { HttpResponse } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import ProfileProvider from '@/modules/user/features/settings/data-providers/profile-provider';
import type GraphQLProfileRepository from '@/modules/user/features/settings/repositories';
import type GraphQLProfileTransformer from '@/modules/user/features/settings/transformers';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import {
  buildCodedError,
  buildEmail,
  buildFirstPasswordChange,
  buildFullName,
  buildPassword,
  buildPasswordChange,
  buildProfileChange,
  buildToken,
  buildUserIri,
  buildUserEntityFromNode,
  buildUserNode,
  buildValidationError,
  buildViolation,
  TAKEN_EMAIL_CODE,
} from '@tests/builders';
import container from '@tests/utils/shell-container';
import DeadlineFetchAdapter from '@vilnacrm/platform-module/https-client/deadline-fetch-adapter';
import { HttpError } from '@vilnacrm/platform-module/https-client/http-error';
import OBSERVABILITY_TOKENS from '@vilnacrm/platform-module/observability/tokens';
import type { ObservabilityService } from '@vilnacrm/platform-module/observability/types';
import UnseenFailureReporter from '@vilnacrm/platform-module/observability/unseen-failure-reporter';
import sessionStore from '@vilnacrm/platform-module/session';

import {
  answerProfileOperation,
  type ProfileOperation,
} from '../../../../mocks/profile-operations';
import server from '../../../../mocks/server';

const provider = container.resolve<ProfileProvider>(AUTH_TOKENS.ProfileProvider);

const { signal } = new AbortController();

const run = (operation: ProfileOperation, caller: AbortSignal = signal): Promise<unknown> => {
  if (operation === 'CurrentUser') return provider.read(caller);
  if (operation === 'UpdateUser') return provider.update(buildProfileChange(), caller);
  return provider.resend(buildUserIri(), caller);
};

const OPERATIONS = ['CurrentUser', 'UpdateUser', 'ResendEmailToUser'] as const;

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

const failed = (reason: string): object => ({ kind: 'failed', reason });

const NO_ANSWER: Readonly<Record<(typeof OPERATIONS)[number], string>> = {
  CurrentUser: 'transient',
  UpdateUser: 'unconfirmed',
  ResendEmailToUser: 'transient',
};

describe('ProfileProvider over the container client (integration)', () => {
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

  it('resolves one singleton', () => {
    expect(container.resolve(AUTH_TOKENS.ProfileProvider)).toBe(provider);
    expect(provider).toBeInstanceOf(ProfileProvider);
  });

  it('returns the user entity for a read and the update outcome for a save', async () => {
    const node = buildUserNode();
    answerProfileOperation('CurrentUser', {
      respond: () => HttpResponse.json({ data: { meUser: node } }),
    });
    answerProfileOperation('UpdateUser', {
      respond: () => HttpResponse.json({ data: { updateUser: { user: node } } }),
    });
    const user = buildUserEntityFromNode(node);

    await expect(provider.read(signal)).resolves.toEqual({ kind: 'ok', user });
    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
      kind: 'ok',
      user,
    });
  });

  it('carries two-factor, password, pending e-mail and avatar into the entity', async () => {
    const node = buildUserNode({
      twoFactorEnabled: true,
      hasPassword: false,
      pendingEmail: buildEmail(),
      avatarUrl: 'https://cdn.example.com/avatars/olena.png',
    });
    answerProfileOperation('CurrentUser', {
      respond: () => HttpResponse.json({ data: { meUser: { ...node, __typename: 'User' } } }),
    });
    answerProfileOperation('UpdateUser', {
      respond: () => HttpResponse.json({ data: { updateUser: { user: node } } }),
    });
    const user = buildUserEntityFromNode(node);

    await expect(provider.read(signal)).resolves.toStrictEqual({ kind: 'ok', user });
    await expect(provider.update(buildProfileChange(), signal)).resolves.toStrictEqual({
      kind: 'ok',
      user,
    });
  });

  it('returns the confirmation of a resend', async () => {
    answerProfileOperation('ResendEmailToUser', {
      respond: () =>
        HttpResponse.json({
          data: { resendEmailToUser: { user: { id: buildUserIri(), confirmed: false } } },
        }),
    });

    await expect(provider.resend(buildUserIri(), signal)).resolves.toEqual({
      kind: 'sent',
      confirmed: false,
    });
  });

  describe.each(OPERATIONS)('%s', (operation) => {
    beforeEach(() => {
      answerProfileOperation('CurrentUser', {
        respond: () => HttpResponse.json({ data: { meUser: buildUserNode() } }),
      });
    });

    it('clears the token on a transport 401 and ends the session', async () => {
      answerProfileOperation(operation, { respond: (): Response => problem(401) });

      await expect(run(operation)).resolves.toEqual(failed('session_ended'));
      expect(sessionStore.token()).toBeNull();
    });

    it.each([
      ['FORBIDDEN', buildCodedError('FORBIDDEN', 403, 'Access Denied.')],
      ['no code', { message: 'Access Denied.', extensions: { status: 403 } }],
    ])('rejects "Access Denied." with %s and keeps the live session', async (_n, error) => {
      answerProfileOperation(operation, { respond: (): Response => graphQLError(error) });

      await expect(run(operation)).resolves.toEqual(failed('rejected'));
      expect(sessionStore.token()).toBe(token);
    });

    it.each([
      ['HTTP 429', (): Response => problem(429), 'rate_limited'],
      ['HTTP 500', (): Response => problem(500), 'transient'],
      ['HTTP 503', (): Response => problem(503), 'transient'],
      [
        'a code-less GraphQL error',
        (): Response => graphQLError({ message: 'Something odd' }),
        'rejected',
      ],
      [
        'a coded GraphQL error',
        (): Response =>
          graphQLError({ message: 'Server crash', extensions: { code: 'BAD_REQUEST' } }),
        'rejected',
      ],
    ])('answers %s with %s', async (_name, respond, reason) => {
      const answered = answerProfileOperation(operation, { respond });

      await expect(run(operation)).resolves.toEqual(failed(reason));
      expect(answered).toHaveLength(1);
      expect(sessionStore.token()).toBe(token);
    });

    it(`answers a network failure with ${NO_ANSWER[operation]}`, async () => {
      answerProfileOperation(operation, { respond: (): Response => HttpResponse.error() });

      await expect(run(operation)).resolves.toEqual(failed(NO_ANSWER[operation]));
      expect(sessionStore.token()).toBe(token);
    });

    it(`answers a deadline with ${NO_ANSWER[operation]}`, async () => {
      jest
        .spyOn(DeadlineFetchAdapter.prototype, 'fetch')
        .mockRejectedValueOnce(new HttpError({ status: 0, message: 'Request timed out' }));

      await expect(run(operation)).resolves.toEqual(failed(NO_ANSWER[operation]));
    });

    it('sends nothing and settles for a signal that was aborted before the call', async () => {
      const answered = answerProfileOperation(operation, { respond: () => HttpResponse.json({}) });
      const controller = new AbortController();
      controller.abort();

      const outcome = await run(operation, controller.signal);

      expect(outcome).toEqual(failed('transient'));
      expect(answered).toHaveLength(0);
    });
  });

  it('re-reads after an unanswered save and reports it saved when the read shows it', async () => {
    const fullName = buildFullName();
    const change = buildProfileChange({ fullName });
    const node = buildUserNode({ id: change.id, initials: fullName });
    answerProfileOperation('UpdateUser', { respond: () => HttpResponse.error() });
    const reread = answerProfileOperation('CurrentUser', {
      respond: () => HttpResponse.json({ data: { meUser: node } }),
    });

    await expect(provider.update(change, signal)).resolves.toEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
    expect(reread).toHaveLength(1);
  });

  it('reports an unanswered e-mail change saved once the re-read shows it pending', async () => {
    const email = buildEmail();
    const change = buildProfileChange({ fullName: undefined, email });
    const node = buildUserNode({ id: change.id, pendingEmail: email });
    answerProfileOperation('UpdateUser', { respond: () => HttpResponse.error() });
    answerProfileOperation('CurrentUser', {
      respond: () => HttpResponse.json({ data: { meUser: node } }),
    });

    await expect(provider.update(change, signal)).resolves.toEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
  });

  it('reports an unanswered password change unconfirmed even after a good re-read', async () => {
    const fullName = buildFullName();
    const change = buildPasswordChange({ fullName });
    answerProfileOperation('UpdateUser', { respond: () => HttpResponse.error() });
    answerProfileOperation('CurrentUser', {
      respond: () =>
        HttpResponse.json({
          data: { meUser: buildUserNode({ id: change.id, initials: fullName }) },
        }),
    });

    await expect(provider.update(change, signal)).resolves.toEqual(failed('unconfirmed'));
  });

  it('reports an unanswered first password saved once the re-read shows a password', async () => {
    const change = buildFirstPasswordChange();
    const node = buildUserNode({ id: change.id, hasPassword: true });
    answerProfileOperation('SetPasswordUser', { respond: () => HttpResponse.error() });
    answerProfileOperation('CurrentUser', {
      respond: () => HttpResponse.json({ data: { meUser: node } }),
    });

    await expect(provider.update(change, signal)).resolves.toEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
  });

  it('ends the session when the re-read after an unanswered save gets a 401', async () => {
    answerProfileOperation('UpdateUser', { respond: () => HttpResponse.error() });
    answerProfileOperation('CurrentUser', { respond: (): Response => problem(401) });

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual(
      failed('session_ended')
    );
  });

  it('reports an unanswered save unconfirmed when the re-read fails too', async () => {
    answerProfileOperation('UpdateUser', { respond: () => HttpResponse.error() });
    answerProfileOperation('CurrentUser', { respond: () => HttpResponse.error() });

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual(
      failed('unconfirmed')
    );
  });

  it('answers the users connection and a null meUser with a rejection', async () => {
    answerProfileOperation('CurrentUser', {
      respond: () => HttpResponse.json({ data: { users: { edges: [{ node: buildUserNode() }] } } }),
    });
    await expect(provider.read(signal)).resolves.toEqual(failed('rejected'));

    answerProfileOperation('CurrentUser', {
      respond: () => HttpResponse.json({ data: { meUser: null } }),
    });
    await expect(provider.read(signal)).resolves.toEqual(failed('rejected'));
  });

  it('sends the changed e-mail and new password without a name the user left alone', async () => {
    const answered = answerProfileOperation('UpdateUser', {
      respond: () => HttpResponse.json({ data: { updateUser: { user: buildUserNode() } } }),
    });
    const change = {
      kind: 'update',
      id: buildUserIri(),
      currentPassword: buildPassword(),
      email: buildEmail(),
      newPassword: buildPassword(),
    } as const;

    await provider.update(change, signal);

    expect(answered).toHaveLength(1);
    expect(answered[0]?.variables['input']).toEqual({
      id: change.id,
      password: change.currentPassword,
      email: change.email,
      newPassword: change.newPassword,
      clientMutationId: expect.any(String),
    });
  });

  it.each([
    [
      'CurrentUser',
      (): Response =>
        HttpResponse.json({
          data: { meUser: { ...buildUserNode(), confirmed: 'yes' } },
        }),
    ],
    [
      'UpdateUser',
      (): Response =>
        HttpResponse.json({
          data: { updateUser: { user: { ...buildUserNode(), confirmed: 'yes' } } },
        }),
    ],
    [
      'ResendEmailToUser',
      (): Response =>
        HttpResponse.json({
          data: { resendEmailToUser: { user: { id: buildUserIri(), confirmed: 'yes' } } },
        }),
    ],
    [
      'ResendEmailToUser',
      (): Response => HttpResponse.json({ data: { resendEmailToUser: { user: null } } }),
    ],
  ] as const)('rejects a %s answer outside the response contract', async (operation, respond) => {
    answerProfileOperation(operation, { respond });

    await expect(run(operation)).resolves.toEqual(failed('rejected'));
  });

  it.each([
    ['carries a violation without a path', [buildViolation('initials'), { message: 'Broke.' }]],
    ['names a field the form does not own', [buildViolation('token')]],
  ])('rejects an update whose violation list %s', async (_name, violations) => {
    answerProfileOperation('UpdateUser', {
      respond: () =>
        graphQLError({
          message: 'Validation failed.',
          extensions: { code: 'VALIDATION_FAILED', status: 422, violations },
        }),
    });

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual(
      failed('rejected')
    );
  });

  it('maps an update violation to a field error, a resend one to a rejection', async () => {
    const violation = (): Response =>
      graphQLError(buildValidationError([buildViolation('initials')]));
    answerProfileOperation('UpdateUser', { respond: violation });
    answerProfileOperation('ResendEmailToUser', { respond: violation });

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
      kind: 'invalid',
      errors: { items: [{ field: 'fullName', reason: 'name_rejected' }] },
    });
    await expect(provider.resend(buildUserIri(), signal)).resolves.toEqual(failed('rejected'));
  });

  it.each([
    ['a violation', buildValidationError([buildViolation('email', { code: TAKEN_EMAIL_CODE })])],
    ['a top-level 409', buildCodedError(TAKEN_EMAIL_CODE, 409)],
  ])('answers a taken e-mail reported as %s with the taken field error', async (_name, error) => {
    answerProfileOperation('UpdateUser', { respond: () => graphQLError(error) });

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
      kind: 'invalid',
      errors: { items: [{ field: 'email', reason: 'email_taken' }] },
    });
  });

  it.each([
    [
      'REAUTHENTICATION_REQUIRED',
      buildCodedError('REAUTHENTICATION_REQUIRED', 403),
      'reauth_required',
    ],
  ])(
    'answers %s on UpdateUser with its own outcome and no unseen-failure report',
    async (_name, error, reason) => {
      const report = jest.spyOn(UnseenFailureReporter.prototype, 'report');
      answerProfileOperation('UpdateUser', { respond: () => graphQLError(error) });

      await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual(failed(reason));
      expect(report).not.toHaveBeenCalled();
      expect(sessionStore.token()).toBe(token);
    }
  );

  it.each([
    [
      'FORBIDDEN "Two-factor code required."',
      buildCodedError('FORBIDDEN', 403, 'Two-factor code required.'),
      'code_required',
    ],
    [
      'TWO_FACTOR_CODE_INVALID',
      buildCodedError('TWO_FACTOR_CODE_INVALID', 401, 'Invalid two-factor code.'),
      'code_invalid',
    ],
  ])('answers %s on UpdateUser with a code field error', async (_name, error, reason) => {
    answerProfileOperation('UpdateUser', { respond: () => graphQLError(error) });

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
      kind: 'invalid',
      errors: { items: [{ field: 'twoFactorCode', reason }] },
    });
    expect(sessionStore.token()).toBe(token);
  });

  it('sends an e-mail change with its code and no password', async () => {
    const answered = answerProfileOperation('UpdateUser', {
      respond: () => HttpResponse.json({ data: { updateUser: { user: buildUserNode() } } }),
    });
    const change = {
      kind: 'update',
      id: buildUserIri(),
      email: buildEmail(),
      twoFactorCode: '123456',
    } as const;

    await provider.update(change, signal);

    expect(answered[0]?.variables['input']).toStrictEqual({
      id: change.id,
      email: change.email,
      twoFactorCode: '123456',
      clientMutationId: expect.any(String),
    });
  });

  describe('a first password', () => {
    it('sends setPasswordUser with the new password and code, and adopts the answer', async () => {
      const node = { ...buildUserNode(), hasPassword: true };
      const answered = answerProfileOperation('SetPasswordUser', {
        respond: () => HttpResponse.json({ data: { setPasswordUser: { user: node } } }),
      });
      const change = buildFirstPasswordChange({ twoFactorCode: 'ABCD-EFGH' });

      await expect(provider.update(change, signal)).resolves.toEqual({
        kind: 'ok',
        user: buildUserEntityFromNode(node),
      });
      expect(answered).toHaveLength(1);
      expect(answered[0]?.authorization).toBe(`Bearer ${token}`);
      expect(answered[0]?.variables['input']).toStrictEqual({
        id: change.id,
        newPassword: change.newPassword,
        twoFactorCode: 'ABCD-EFGH',
        clientMutationId: expect.any(String),
      });
    });

    it.each([
      [
        'PASSWORD_ALREADY_SET',
        buildCodedError('PASSWORD_ALREADY_SET', 409, 'Password is already set'),
        failed('password_already_set'),
      ],
      [
        'REAUTHENTICATION_REQUIRED',
        buildCodedError('REAUTHENTICATION_REQUIRED', 403, 'Re-authentication required.'),
        failed('reauth_required'),
      ],
      [
        'TWO_FACTOR_CODE_INVALID',
        buildCodedError('TWO_FACTOR_CODE_INVALID', 401, 'Invalid two-factor code.'),
        {
          kind: 'invalid',
          errors: { items: [{ field: 'twoFactorCode', reason: 'code_invalid' }] },
        },
      ],
    ])('answers %s with its own outcome', async (_name, error, outcome) => {
      answerProfileOperation('SetPasswordUser', { respond: () => graphQLError(error) });

      await expect(provider.update(buildFirstPasswordChange(), signal)).resolves.toEqual(outcome);
    });

    it('rejects an answer without a user', async () => {
      answerProfileOperation('SetPasswordUser', {
        respond: () => HttpResponse.json({ data: { setPasswordUser: { user: null } } }),
      });

      await expect(provider.update(buildFirstPasswordChange(), signal)).resolves.toEqual(
        failed('rejected')
      );
    });
  });

  it('answers INVALID_PASSWORD on UpdateUser with password_wrong', async () => {
    answerProfileOperation('UpdateUser', {
      respond: (): Response =>
        graphQLError(buildCodedError('INVALID_PASSWORD', 400, 'Old password is invalid')),
    });

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
      kind: 'invalid',
      errors: { items: [{ field: 'currentPassword', reason: 'password_wrong' }] },
    });
  });
  it('captures a programming error through the container observability service', async () => {
    const bug = new TypeError('Cannot read properties of undefined');
    const transformer = container.resolve<GraphQLProfileTransformer>(
      AUTH_TOKENS.GraphQLProfileTransformer
    );
    const observability = container.resolve<ObservabilityService>(
      OBSERVABILITY_TOKENS.ObservabilityService
    );
    jest.spyOn(transformer, 'toRequest').mockImplementation(() => {
      throw bug;
    });
    const captureError = jest.spyOn(observability, 'captureError');

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual(
      failed('rejected')
    );
    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledWith(bug, {
      source: 'settings:profile',
      stage: 'update',
    });
  });
  it('captures a non-Error rejection of a read, which never reached the link', async () => {
    const repository = container.resolve<GraphQLProfileRepository>(
      AUTH_TOKENS.GraphQLProfileRepository
    );
    const observability = container.resolve<ObservabilityService>(
      OBSERVABILITY_TOKENS.ObservabilityService
    );
    jest.spyOn(repository, 'read').mockRejectedValue('not an error');
    const captureError = jest.spyOn(observability, 'captureError');

    await expect(provider.read(signal)).resolves.toEqual(failed('rejected'));
    expect(captureError).toHaveBeenCalledWith('not an error', {
      source: 'settings:profile',
      stage: 'read',
    });
  });
});
