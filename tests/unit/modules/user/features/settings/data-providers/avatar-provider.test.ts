import 'reflect-metadata';

import { ApolloError } from '@apollo/client';

import { AvatarProvider } from '@/modules/user/features/settings/data-providers';
import type GraphQLProfileRepository from '@/modules/user/features/settings/repositories';
import type { RestAvatarRepository } from '@/modules/user/features/settings/repositories';
import { AvatarTransformer } from '@/modules/user/features/settings/transformers';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import type { SessionRejection } from '@/routes/types/protected-outlet-context';
import { buildAvatarFile, buildAvatarUrl, buildUserIri } from '@tests/builders';
import { HttpError } from '@vilnacrm/crm-platform/https-client/http-error';
import type * as UnseenFailure from '@vilnacrm/crm-platform/observability/unseen-failure-reporter';

const { signal } = new AbortController();
const startToken = 'token-at-start';

const build = (): {
  provider: AvatarProvider;
  rest: Record<'upload', jest.Mock>;
  profile: Record<'removeAvatar', jest.Mock>;
  report: jest.Mock;
  rejected: jest.Mock<Promise<SessionRejection>, [string | null]>;
} => {
  const rest = { upload: jest.fn() };
  const profile = { removeAvatar: jest.fn() };
  const report = jest.fn();
  const rejected = jest
    .fn<Promise<SessionRejection>, [string | null]>()
    .mockResolvedValue('refused');
  const errors = new UserServiceErrorTransformer(new FieldViolationParser());
  const provider = new AvatarProvider({
    rest: rest as unknown as RestAvatarRepository,
    profile: profile as unknown as GraphQLProfileRepository,
    transformer: new AvatarTransformer(errors),
    session: { token: (): string => startToken, rejected },
    unseenFailures: { report } as unknown as UnseenFailure.default,
  });
  return { provider, rest, profile, report, rejected };
};

const upload = (): { kind: 'upload'; userId: string; file: File } => ({
  kind: 'upload',
  userId: buildUserIri(),
  file: buildAvatarFile(),
});

describe('AvatarProvider', () => {
  it('uploads through the REST repository and answers the stored URL', async () => {
    const { provider, rest, report } = build();
    const avatarUrl = buildAvatarUrl();
    const request = upload();
    rest.upload.mockResolvedValue({ avatarUrl });

    await expect(provider.change(request, signal)).resolves.toEqual({
      kind: 'changed',
      avatarUrl,
    });

    expect(rest.upload).toHaveBeenCalledWith(request, signal);
    expect(report).not.toHaveBeenCalled();
  });

  it('removes through the GraphQL repository with the user id', async () => {
    const { provider, profile, rest } = build();
    const userId = buildUserIri();
    profile.removeAvatar.mockResolvedValue({
      removeAvatarUser: { user: { id: userId, avatarUrl: null } },
    });

    await expect(provider.change({ kind: 'remove', userId }, signal)).resolves.toEqual({
      kind: 'changed',
      avatarUrl: null,
    });

    expect(profile.removeAvatar).toHaveBeenCalledWith(userId, signal);
    expect(rest.upload).not.toHaveBeenCalled();
  });

  it.each([
    ['transient', 'transient'],
    ['refused', 'session_ended'],
  ] as const)('answers an upload refused with 401 and a %s session as %s', async (kind, reason) => {
    const { provider, rest, rejected } = build();
    rejected.mockResolvedValue(kind);
    rest.upload.mockRejectedValue(new HttpError({ status: 401, message: 'Unauthorized' }));

    await expect(provider.upload(upload(), signal)).resolves.toEqual({ kind: 'failed', reason });
    expect(rejected).toHaveBeenCalledWith(startToken);
    expect(rest.upload).toHaveBeenCalledTimes(1);
  });

  it('sends an upload refused with 401 once more after the session refreshed', async () => {
    const { provider, rest, rejected } = build();
    const request = upload();
    const avatarUrl = buildAvatarUrl();
    rejected.mockResolvedValue('refreshed');
    rest.upload
      .mockRejectedValueOnce(new HttpError({ status: 401, message: 'Unauthorized' }))
      .mockResolvedValueOnce({ avatarUrl });

    await expect(provider.upload(request, signal)).resolves.toEqual({
      kind: 'changed',
      avatarUrl,
    });
    expect(rest.upload).toHaveBeenCalledTimes(2);
    expect(rest.upload).toHaveBeenLastCalledWith(request, signal);
    expect(rejected).toHaveBeenCalledTimes(1);
  });

  it('answers transient when the resent upload is refused with 401 again', async () => {
    const { provider, rest, rejected } = build();
    rejected.mockResolvedValue('refreshed');
    rest.upload.mockRejectedValue(new HttpError({ status: 401, message: 'Unauthorized' }));

    await expect(provider.upload(upload(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'transient',
    });
    expect(rest.upload).toHaveBeenCalledTimes(2);
    expect(rejected).toHaveBeenCalledTimes(2);
  });

  it('ends the session that started an upload answered 401', async () => {
    const { provider, rest, rejected, report } = build();
    rest.upload.mockRejectedValue(new HttpError({ status: 401, message: 'Unauthorized' }));

    await expect(provider.upload(upload(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'session_ended',
    });

    expect(rejected).toHaveBeenCalledWith(startToken);
    expect(report).not.toHaveBeenCalled();
  });

  it.each([
    [413, 'too_large'],
    [422, 'invalid'],
    [429, 'rate_limited'],
    [503, 'unavailable'],
  ])('answers an upload HTTP %i as %s without ending the session', async (status, reason) => {
    const { provider, rest, rejected, report } = build();
    rest.upload.mockRejectedValue(new HttpError({ status, message: `${status}` }));

    await expect(provider.upload(upload(), signal)).resolves.toEqual({ kind: 'failed', reason });

    expect(rejected).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  it('reports an unexpected upload rejection to observability', async () => {
    const { provider, rest, report } = build();
    const caught = new HttpError({ status: 400, message: 'Bad Request' });
    rest.upload.mockRejectedValue(caught);

    await expect(provider.upload(upload(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'rejected',
    });

    expect(report).toHaveBeenCalledWith(caught, { source: 'settings:avatar', stage: 'upload' });
  });

  it('answers an upload without a body as rejected and reports it once', async () => {
    const { provider, rest, report } = build();
    rest.upload.mockResolvedValue(undefined);

    await expect(provider.upload(upload(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'rejected',
    });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(new Error('The avatar upload answer carried no photo'), {
      source: 'settings:avatar',
      stage: 'upload',
    });
  });

  it('answers a removal without a user as rejected and reports it once', async () => {
    const { provider, profile, report } = build();
    profile.removeAvatar.mockResolvedValue({ removeAvatarUser: null });

    await expect(provider.remove(buildUserIri(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'rejected',
    });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(new Error('The avatar remove answer carried no photo'), {
      source: 'settings:avatar',
      stage: 'remove',
    });
  });

  it('answers a removal rejected as unauthenticated as an ended session', async () => {
    const { provider, profile, report, rejected } = build();
    profile.removeAvatar.mockRejectedValue(
      new ApolloError({
        networkError: Object.assign(new Error('Unauthorized'), { statusCode: 401 }),
      })
    );

    await expect(provider.remove(buildUserIri(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'session_ended',
    });
    expect(report).not.toHaveBeenCalled();
    expect(rejected).not.toHaveBeenCalled();
  });

  it('reports an unexpected removal failure to observability', async () => {
    const { provider, profile, report } = build();
    const caught = new Error('surprise');
    profile.removeAvatar.mockRejectedValue(caught);

    await expect(provider.remove(buildUserIri(), signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'rejected',
    });

    expect(report).toHaveBeenCalledWith(caught, { source: 'settings:avatar', stage: 'remove' });
  });
});
