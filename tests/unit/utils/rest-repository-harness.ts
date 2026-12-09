import type { SocialLinkSession } from '@/modules/user/features/settings/types/social-link/session';
import type UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import type { HttpsClient } from '@vilnacrm/crm-platform/types/https-client';

type RestRepositoryClass<R> = new (
  httpsClient: HttpsClient,
  apiUrl: UserServiceApiUrl,
  session: SocialLinkSession
) => R;

export interface RestRepositoryHarness<R> {
  readonly repository: R;
  readonly post: jest.Mock;
  readonly resolve: jest.Mock;
}

const restRepositoryHarness = <R>(
  Repository: RestRepositoryClass<R>,
  token: string | null,
  answer: unknown
): RestRepositoryHarness<R> => {
  const post = jest.fn().mockResolvedValue(answer);
  const resolve = jest.fn((path: string) => `https://api.example${path}`);
  const session: SocialLinkSession = { getState: () => ({ token }) };
  return {
    repository: new Repository(
      { post } as unknown as HttpsClient,
      { resolve } as unknown as UserServiceApiUrl,
      session
    ),
    post,
    resolve,
  };
};

export default restRepositoryHarness;
