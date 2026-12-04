import 'reflect-metadata';

import { RestAvatarRepository } from '@/modules/user/features/settings/repositories';
import type { SocialLinkSession } from '@/modules/user/features/settings/types/social-link/session';
import * as schemas from '@/modules/user/features/settings/utils/response-schemas';
import type { HttpsClient } from '@/services/types/https-client/https-client';
import type UserServiceApiUrl from '@/utils/user-service-api-url';
import { buildAvatarFile, buildAvatarUrl, buildToken, buildUserId } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';

const { signal } = new AbortController();

const build = (
  token: string | null
): { repository: RestAvatarRepository; post: jest.Mock; resolve: jest.Mock } => {
  const post = jest.fn().mockResolvedValue({ avatarUrl: 'stored' });
  const resolve = jest.fn((path: string) => `https://api.example${path}`);
  const session: SocialLinkSession = { getState: () => ({ token }) };
  return {
    repository: new RestAvatarRepository(
      { post } as unknown as HttpsClient,
      { resolve } as unknown as UserServiceApiUrl,
      session
    ),
    post,
    resolve,
  };
};

describe('RestAvatarRepository', () => {
  it('posts the file once as the multipart "avatar" part, with a token and no retry', async () => {
    const token = buildToken();
    const uuid = buildUserId();
    const file = buildAvatarFile();
    const { repository, post, resolve } = build(token);
    const stored = { avatarUrl: buildAvatarUrl() };
    post.mockResolvedValueOnce(stored);

    await expect(
      repository.upload({ kind: 'upload', userId: `/api/users/${uuid}`, file }, signal)
    ).resolves.toBe(stored);
    expect(resolve.mock.calls).toEqual([[`/api/users/${uuid}/avatar`]]);
    expect(post).toHaveBeenCalledTimes(1);
    const [url, body, config] = post.mock.calls[0] as [string, FormData, Record<string, unknown>];
    expect(url).toBe(`https://api.example/api/users/${uuid}/avatar`);
    expect(body).toBeInstanceOf(FormData);
    expect([...body.keys()]).toEqual(['avatar']);
    expect((body.get('avatar') as File).name).toBe(file.name);
    expect((body.get('avatar') as File).size).toBe(file.size);
    expect(config).toEqual({
      schema: schemas.AvatarUploadResultSchema,
      signal,
      headers: { items: [{ name: 'Authorization', value: `Bearer ${token}` }] },
      retry: false,
    });
  });

  it('uses a bare id as it is and encodes it for the path', async () => {
    const { repository, resolve } = build(buildToken());

    await repository.upload({ kind: 'upload', userId: 'a b', file: buildAvatarFile() }, signal);

    expect(resolve.mock.calls).toEqual([['/api/users/a%20b/avatar']]);
  });

  it('sends no Authorization header once the session has no token', async () => {
    const { repository, post } = build(null);

    await repository.upload(
      { kind: 'upload', userId: buildUserId(), file: buildAvatarFile() },
      signal
    );

    expect(post.mock.calls[0]?.[2]).toHaveProperty('headers', { items: [] });
  });

  it('names the multipart part "avatar" from a repository loaded inside the test', async () => {
    const { default: Isolated } = await loadIsolated(
      () => import('@/modules/user/features/settings/repositories/rest-avatar-repository')
    );
    const post = jest.fn().mockResolvedValue(undefined);
    const repository = new Isolated(
      { post } as unknown as HttpsClient,
      { resolve: (path: string): string => path } as unknown as UserServiceApiUrl,
      { getState: (): { token: null } => ({ token: null }) }
    );

    await repository.upload(
      { kind: 'upload', userId: buildUserId(), file: buildAvatarFile() },
      signal
    );

    const [, body] = post.mock.calls[0] as [string, FormData];
    expect([...body.keys()]).toEqual(['avatar']);
  });
});
