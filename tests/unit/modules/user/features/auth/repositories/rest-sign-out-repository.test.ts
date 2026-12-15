import 'reflect-metadata';

import type UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import RestSignOutRepository from '@auth/repositories/rest-sign-out-repository';
import { SignOutResponseSchema } from '@auth/utils/response-schemas';
import { buildToken } from '@tests/builders';
import type { HttpsClient } from '@vilnacrm/platform-module/https-client/types';

const API_ORIGIN = 'https://user-service.example';

const setUp = (): { repository: RestSignOutRepository; post: jest.Mock } => {
  const post = jest.fn();
  const apiUrl = { resolve: (path: string): string => `${API_ORIGIN}${path}` };
  return {
    repository: new RestSignOutRepository(
      { post } as unknown as HttpsClient,
      apiUrl as unknown as UserServiceApiUrl
    ),
    post,
  };
};

describe('RestSignOutRepository', () => {
  it('posts an empty body to /api/signout with the bearer and the session cookie', async () => {
    const { repository, post } = setUp();
    const token = buildToken();
    post.mockResolvedValue(undefined);

    await expect(repository.signOut(token)).resolves.toBeUndefined();

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(
      `${API_ORIGIN}/api/signout`,
      {},
      {
        schema: SignOutResponseSchema,
        headers: { items: [{ name: 'Authorization', value: `Bearer ${token}` }] },
        credentials: 'include',
        retry: false,
      }
    );
  });

  it('rethrows a failed sign-out unchanged', async () => {
    const { repository, post } = setUp();
    const failure = new Error(buildToken());
    post.mockRejectedValue(failure);

    await expect(repository.signOut(buildToken())).rejects.toBe(failure);
  });

  it('accepts any answer body, including none', () => {
    expect(SignOutResponseSchema.safeParse(undefined).success).toBe(true);
    expect(SignOutResponseSchema.safeParse({ status: 'ok' }).success).toBe(true);
  });
});
