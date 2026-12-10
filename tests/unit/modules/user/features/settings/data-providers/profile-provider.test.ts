import 'reflect-metadata';

import { ApolloError } from '@apollo/client';

import ProfileProvider from '@/modules/user/features/settings/data-providers/profile-provider';
import type GraphQLProfileRepository from '@/modules/user/features/settings/repositories';
import GraphQLProfileTransformer, {
  ProfileFailureTransformer,
} from '@/modules/user/features/settings/transformers';
import type { ProfileChange } from '@/modules/user/features/settings/types/user-profile';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import {
  buildEmail,
  buildFirstPasswordChange,
  buildFullName,
  buildPasswordChange,
  buildProfileChange,
  buildUserIri,
  buildUserEntityFromNode,
  buildUserNode,
} from '@tests/builders';
import type { ObservabilityService } from '@vilnacrm/platform-module/observability/types';
import UnseenFailureReporter from '@vilnacrm/platform-module/observability/unseen-failure-reporter';

interface FakeRepository {
  readonly read: jest.Mock;
  readonly update: jest.Mock;
  readonly setPassword: jest.Mock;
  readonly resend: jest.Mock;
}

const build = (): {
  provider: ProfileProvider;
  repository: FakeRepository;
  transformer: GraphQLProfileTransformer;
  errors: UserServiceErrorTransformer;
  captureError: jest.Mock;
} => {
  const repository: FakeRepository = {
    read: jest.fn(),
    update: jest.fn(),
    setPassword: jest.fn(),
    resend: jest.fn(),
  };
  const errors = new UserServiceErrorTransformer(new FieldViolationParser());
  const transformer = new GraphQLProfileTransformer(new ProfileFailureTransformer(errors));
  const captureError = jest.fn();
  const provider = new ProfileProvider(
    repository as unknown as GraphQLProfileRepository,
    transformer,
    new UnseenFailureReporter({ captureError } as unknown as ObservabilityService)
  );
  return { provider, repository, transformer, errors, captureError };
};

const { signal } = new AbortController();

describe('ProfileProvider', () => {
  it('reads through the repository and returns the transformer outcome', async () => {
    const { provider, repository } = build();
    const node = buildUserNode();
    repository.read.mockResolvedValue({ meUser: node });

    await expect(provider.read(signal)).resolves.toEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
    expect(repository.read).toHaveBeenCalledWith(signal);
  });

  it('updates with the transformer input and returns the update outcome', async () => {
    const { provider, repository, transformer } = build();
    const node = buildUserNode();
    const change = buildProfileChange();
    repository.update.mockResolvedValue({ updateUser: { user: node } });

    const outcome = await provider.update(change, signal);

    expect(outcome.kind).toBe('ok');
    expect(repository.update).toHaveBeenCalledWith(transformer.toRequest(change).input, signal);
    expect(repository.setPassword).not.toHaveBeenCalled();
  });

  it('sets a first password through setPasswordUser and returns its outcome', async () => {
    const { provider, repository, transformer } = build();
    const node = buildUserNode({ hasPassword: true });
    const change = buildFirstPasswordChange();
    repository.setPassword.mockResolvedValue({ setPasswordUser: { user: node } });

    const outcome = await provider.update(change, signal);

    expect(outcome).toEqual({ kind: 'ok', user: buildUserEntityFromNode(node) });
    expect(repository.setPassword).toHaveBeenCalledWith(
      transformer.toRequest(change).input,
      signal
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('turns a refused first password into its outcome', async () => {
    const { provider, repository } = build();
    repository.setPassword.mockRejectedValue(
      new ApolloError({
        graphQLErrors: [
          {
            message: 'Password is already set',
            extensions: { code: 'PASSWORD_ALREADY_SET', status: 409 },
          },
        ],
      })
    );

    await expect(provider.update(buildFirstPasswordChange(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'password_already_set',
    });
  });

  it('resends for the user id and returns the confirmation outcome', async () => {
    const { provider, repository } = build();
    const userId = buildUserIri();
    repository.resend.mockResolvedValue({
      resendEmailToUser: { user: { id: userId, confirmed: true } },
    });

    await expect(provider.resend(userId, signal)).resolves.toEqual({
      kind: 'sent',
      confirmed: true,
    });
    expect(repository.resend).toHaveBeenCalledWith(userId, signal);
  });

  it('normalizes a rejection with the caller signal and fails the read', async () => {
    const { provider, repository, errors } = build();
    const rejection = new ApolloError({
      networkError: Object.assign(new Error('boom'), { statusCode: 503 }),
    });
    const normalize = jest.spyOn(errors, 'normalize');
    repository.read.mockRejectedValue(rejection);

    await expect(provider.read(signal)).resolves.toEqual({ kind: 'failed', reason: 'transient' });
    expect(normalize).toHaveBeenCalledWith(rejection, signal);
  });

  it('asks invalid first on an update rejection and falls back to failed', async () => {
    const { provider, repository, transformer } = build();
    const invalid = jest.spyOn(transformer, 'invalid');
    const failed = jest.spyOn(transformer, 'failed');
    repository.update.mockRejectedValue(
      new ApolloError({ networkError: Object.assign(new Error('boom'), { statusCode: 503 }) })
    );

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'transient',
    });
    expect(invalid).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledTimes(1);
  });

  describe('when an update gets no answer', () => {
    const timedOut = (): ApolloError =>
      new ApolloError({
        networkError: Object.assign(new Error('Request timed out'), { status: 0 }),
      });

    it('re-reads the user and reports the change saved when the read shows it', async () => {
      const { provider, repository } = build();
      const fullName = buildFullName();
      const change = buildProfileChange({ fullName });
      const node = buildUserNode({ id: change.id, initials: fullName });
      repository.update.mockRejectedValue(timedOut());
      repository.read.mockResolvedValue({ meUser: node });

      await expect(provider.update(change, signal)).resolves.toEqual({
        kind: 'ok',
        user: buildUserEntityFromNode(node),
      });
      expect(repository.read).toHaveBeenCalledWith(signal);
    });

    it('reports the change unconfirmed when the read does not show it', async () => {
      const { provider, repository } = build();
      const change = buildProfileChange();
      repository.update.mockRejectedValue(
        new ApolloError({ networkError: new TypeError('Failed to fetch') })
      );
      repository.read.mockResolvedValue({ meUser: buildUserNode({ id: change.id }) });

      await expect(provider.update(change, signal)).resolves.toEqual({
        kind: 'failed',
        reason: 'unconfirmed',
      });
    });

    const afterReread = async (
      change: ProfileChange,
      overrides: Parameters<typeof buildUserNode>[0]
    ): Promise<string> => {
      const { provider, repository } = build();
      repository.update.mockRejectedValue(timedOut());
      repository.setPassword.mockRejectedValue(timedOut());
      repository.read.mockResolvedValue({ meUser: buildUserNode({ id: change.id, ...overrides }) });
      return (await provider.update(change, signal)).kind;
    };

    const NAME = buildFullName();
    const EMAIL = buildEmail();

    it.each([
      ['a rename the read shows', buildProfileChange({ fullName: NAME }), { initials: NAME }, 'ok'],
      [
        'a rename the read lacks',
        buildProfileChange({ fullName: NAME }),
        { initials: `${NAME}x` },
        'failed',
      ],
      [
        'an e-mail change now pending',
        buildProfileChange({ fullName: undefined, email: EMAIL }),
        { pendingEmail: EMAIL },
        'ok',
      ],
      [
        'an e-mail change the server stored in lower case',
        buildProfileChange({ fullName: undefined, email: EMAIL.toUpperCase() }),
        { pendingEmail: EMAIL.toLowerCase() },
        'ok',
      ],
      [
        'an e-mail change the server stored in upper case',
        buildProfileChange({ fullName: undefined, email: EMAIL.toLowerCase() }),
        { pendingEmail: EMAIL.toUpperCase() },
        'ok',
      ],
      [
        'an e-mail change only stored, not pending',
        buildProfileChange({ fullName: undefined, email: EMAIL }),
        { email: EMAIL, pendingEmail: null },
        'failed',
      ],
      [
        'a rename and e-mail with only the name shown',
        buildProfileChange({ fullName: NAME, email: EMAIL }),
        { initials: NAME, pendingEmail: null },
        'failed',
      ],
      [
        'a rename and e-mail with only the e-mail shown',
        buildProfileChange({ fullName: NAME, email: EMAIL }),
        { pendingEmail: EMAIL },
        'failed',
      ],
      ['a change with nothing to compare', buildProfileChange({ fullName: undefined }), {}, 'ok'],
      [
        'a password change, which a read cannot show',
        buildPasswordChange({ fullName: NAME }),
        { initials: NAME },
        'failed',
      ],
      ['a first password now held', buildFirstPasswordChange(), { hasPassword: true }, 'ok'],
      ['a first password not held', buildFirstPasswordChange(), { hasPassword: false }, 'failed'],
      ['a first password unknown', buildFirstPasswordChange(), { hasPassword: null }, 'failed'],
    ] as const)('settles %s by the re-read', async (_case, change, overrides, kind) => {
      await expect(afterReread(change, overrides)).resolves.toBe(kind);
    });

    it('ends the session when the re-read is refused as unauthenticated', async () => {
      const { provider, repository } = build();
      repository.update.mockRejectedValue(timedOut());
      repository.read.mockRejectedValue(
        new ApolloError({
          networkError: Object.assign(new Error('Unauthorized'), { statusCode: 401 }),
        })
      );

      await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
        kind: 'failed',
        reason: 'session_ended',
      });
    });

    it('reports the change unconfirmed when the read fails too', async () => {
      const { provider, repository } = build();
      repository.update.mockRejectedValue(timedOut());
      repository.read.mockRejectedValue(timedOut());

      await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
        kind: 'failed',
        reason: 'unconfirmed',
      });
    });
  });

  it('returns the invalid outcome without asking failed when invalid is not null', async () => {
    const { provider, repository, transformer } = build();
    const failed = jest.spyOn(transformer, 'failed');
    repository.update.mockRejectedValue({
      graphQLErrors: [
        { message: 'Old password is invalid', extensions: { code: 'INVALID_PASSWORD' } },
      ],
    });

    await expect(provider.update(buildProfileChange(), signal)).resolves.toEqual({
      kind: 'invalid',
      errors: { items: [{ field: 'currentPassword', reason: 'password_wrong' }] },
    });
    expect(failed).not.toHaveBeenCalled();
  });

  it('uses failed for a resend rejection, never invalid', async () => {
    const { provider, repository, transformer } = build();
    const invalid = jest.spyOn(transformer, 'invalid');
    repository.resend.mockRejectedValue({
      graphQLErrors: [
        { message: 'Old password is invalid', extensions: { code: 'INVALID_PASSWORD' } },
      ],
    });

    await expect(provider.resend(buildUserIri(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'rejected',
    });
    expect(invalid).not.toHaveBeenCalled();
  });

  it('classifies a rejection raised with an aborted signal as a transient failure', async () => {
    const { provider, repository } = build();
    const controller = new AbortController();
    controller.abort();
    repository.read.mockRejectedValue(new DOMException('aborted', 'AbortError'));

    await expect(provider.read(controller.signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'transient',
    });
  });
  it.each([
    ['read', (provider: ProfileProvider): Promise<unknown> => provider.read(signal)],
    [
      'update',
      (provider: ProfileProvider): Promise<unknown> =>
        provider.update(buildProfileChange(), signal),
    ],
    [
      'resend',
      (provider: ProfileProvider): Promise<unknown> => provider.resend(buildUserIri(), signal),
    ],
  ])('captures a %s failure that never reached the link and fails it', async (stage, call) => {
    const { provider, repository, captureError } = build();
    const bug = new TypeError('Cannot read properties of undefined');
    repository.read.mockRejectedValue(bug);
    repository.update.mockRejectedValue(bug);
    repository.resend.mockRejectedValue(bug);

    await expect(call(provider)).resolves.toEqual({ kind: 'failed', reason: 'rejected' });
    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledWith(bug, { source: 'settings:profile', stage });
  });

  it('captures a non-Error rejection as a failure that never reached the link', async () => {
    const { provider, repository, captureError } = build();
    repository.read.mockRejectedValue('boom');

    await provider.read(signal);

    expect(captureError).toHaveBeenCalledWith('boom', {
      source: 'settings:profile',
      stage: 'read',
    });
  });

  it('captures an Apollo error that carries neither a network nor a GraphQL error', async () => {
    const { provider, repository, captureError } = build();
    const empty = new ApolloError({ graphQLErrors: [] });
    repository.read.mockRejectedValue(empty);

    await provider.read(signal);

    expect(empty.networkError).toBeNull();
    expect(captureError).toHaveBeenCalledWith(empty, { source: 'settings:profile', stage: 'read' });
  });

  it.each([
    [
      'an unmapped coded GraphQL error',
      new ApolloError({
        graphQLErrors: [{ message: 'Boom', extensions: { code: 'INTERNAL' } }],
      }),
    ],
    [
      'an unmapped transport status',
      new ApolloError({
        networkError: Object.assign(new Error('Not found'), { statusCode: 404 }),
      }),
    ],
  ])('leaves %s to the link, which already captured it', async (_name, rejection) => {
    const { provider, repository, captureError } = build();
    repository.read.mockRejectedValue(rejection);

    await expect(provider.read(signal)).resolves.toEqual({ kind: 'failed', reason: 'rejected' });
    expect(captureError).not.toHaveBeenCalled();
  });

  it.each([
    ['a transient failure', new ApolloError({ networkError: new TypeError('Failed to fetch') })],
    [
      'a recognised refusal',
      new ApolloError({
        graphQLErrors: [{ message: 'Access Denied.', extensions: { code: 'FORBIDDEN' } }],
      }),
    ],
  ])('captures nothing for %s', async (_name, rejection) => {
    const { provider, repository, captureError } = build();
    repository.update.mockRejectedValue(rejection);

    await provider.update(buildProfileChange(), signal);

    expect(captureError).not.toHaveBeenCalled();
  });

  it('captures nothing for a rejection raised by an aborted signal', async () => {
    const { provider, repository, captureError } = build();
    const controller = new AbortController();
    controller.abort();
    repository.resend.mockRejectedValue(new DOMException('aborted', 'AbortError'));

    await provider.resend(buildUserIri(), controller.signal);

    expect(captureError).not.toHaveBeenCalled();
  });
});
