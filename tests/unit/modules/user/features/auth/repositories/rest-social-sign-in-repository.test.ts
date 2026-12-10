import 'reflect-metadata';

import type UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import RestSocialSignInRepository from '@auth/repositories/rest-social-sign-in-repository';
import { SocialCallbackPayloadSchema } from '@auth/utils/response-schemas';
import { buildToken } from '@tests/builders';
import type { HttpsClient } from '@vilnacrm/platform-module/https-client/types';

const API_ORIGIN = 'https://user-service.example';

const setUp = (): { repository: RestSocialSignInRepository; get: jest.Mock } => {
  const get = jest.fn();
  const apiUrl = { resolve: (path: string): string => `${API_ORIGIN}${path}` };
  return {
    repository: new RestSocialSignInRepository(
      { get } as unknown as HttpsClient,
      apiUrl as unknown as UserServiceApiUrl
    ),
    get,
  };
};

describe('RestSocialSignInRepository', () => {
  it('starts a sign-in at the provider route of the user-service API', () => {
    const { repository } = setUp();

    expect(repository.startUrl('github')).toBe(`${API_ORIGIN}/api/auth/social/github`);
  });

  it('builds the callback URL from every query value the provider sent', () => {
    const { repository } = setUp();
    const code = buildToken();

    expect(repository.callbackUrl('google', { code, state: 's 1&x', error: 'access_denied' })).toBe(
      `${API_ORIGIN}/api/auth/social/google/callback?code=${code}&state=s+1%26x&error=access_denied`
    );
  });

  it('leaves out the query values the provider did not send', () => {
    const { repository } = setUp();

    expect(repository.callbackUrl('twitter', { code: null, state: 'abc', error: null })).toBe(
      `${API_ORIGIN}/api/auth/social/twitter/callback?state=abc`
    );
  });

  it('finishes a sign-in once, with the flow cookie and the validated body', async () => {
    const { repository, get } = setUp();
    const controller = new AbortController();
    const body = { '2fa_enabled': true, pending_session_id: buildToken() };
    get.mockResolvedValue(body);

    await expect(
      repository.complete('facebook', { code: 'c', state: 's' }, controller.signal)
    ).resolves.toBe(body);

    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith(
      `${API_ORIGIN}/api/auth/social/facebook/callback?code=c&state=s`,
      {
        schema: SocialCallbackPayloadSchema,
        signal: controller.signal,
        credentials: 'include',
        retry: false,
      }
    );
  });

  it('rethrows a refused callback unchanged', async () => {
    const { repository, get } = setUp();
    const failure = new Error(buildToken());
    get.mockRejectedValue(failure);

    await expect(
      repository.complete('github', { code: 'c', state: 's' }, new AbortController().signal)
    ).rejects.toBe(failure);
  });
});
