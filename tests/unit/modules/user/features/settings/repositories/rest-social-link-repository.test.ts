import 'reflect-metadata';

import { RestSocialLinkRepository } from '@/modules/user/features/settings/repositories';
import type { SocialLinkSession } from '@/modules/user/features/settings/types/social-link/session';
import * as schemas from '@/modules/user/features/settings/utils/response-schemas';
import type { HttpsClient } from '@/services/types/https-client/https-client';
import type UserServiceApiUrl from '@/utils/user-service-api-url';
import { buildToken } from '@tests/builders';

const { signal } = new AbortController();

const build = (
  token: string | null
): { repository: RestSocialLinkRepository; post: jest.Mock; resolve: jest.Mock } => {
  const post = jest.fn().mockResolvedValue({ authorization_url: 'https://provider.example/a' });
  const resolve = jest.fn((path: string) => `https://api.example${path}`);
  const session: SocialLinkSession = { getState: () => ({ token }) };
  return {
    repository: new RestSocialLinkRepository(
      { post } as unknown as HttpsClient,
      { resolve } as unknown as UserServiceApiUrl,
      session
    ),
    post,
    resolve,
  };
};

describe('RestSocialLinkRepository', () => {
  it('starts a link once, with the bearer token, cookies included and no retry', async () => {
    const token = buildToken();
    const { repository, post, resolve } = build(token);

    await expect(repository.start('github', signal)).resolves.toEqual({
      authorization_url: 'https://provider.example/a',
    });

    expect(resolve.mock.calls).toEqual([['/api/social-identities/github/link']]);
    expect(post.mock.calls).toEqual([
      [
        'https://api.example/api/social-identities/github/link',
        {},
        {
          schema: schemas.SocialLinkStartResultSchema,
          signal,
          headers: { items: [{ name: 'Authorization', value: `Bearer ${token}` }] },
          credentials: 'include',
          retry: false,
        },
      ],
    ]);
  });

  it('sends no Authorization header once the session has no token', async () => {
    const { repository, post } = build(null);

    await repository.start('google', signal);

    expect(post.mock.calls[0]?.[2]).toHaveProperty('headers', { items: [] });
  });

  it('reads the token at the time of each start', async () => {
    let token: string | null = 'first';
    const post = jest.fn().mockResolvedValue(undefined);
    const repository = new RestSocialLinkRepository(
      { post } as unknown as HttpsClient,
      { resolve: (path: string): string => path } as unknown as UserServiceApiUrl,
      { getState: (): { token: string | null } => ({ token }) }
    );

    await repository.start('google', signal);
    token = 'second';
    await repository.start('google', signal);

    expect(post.mock.calls.map(([, , config]) => config.headers.items[0].value)).toEqual([
      'Bearer first',
      'Bearer second',
    ]);
  });
});
