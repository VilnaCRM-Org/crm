import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import type { SocialLinkProviderId } from '@/modules/user/types/social-link/social-link-callback';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import type { HttpsClient, RequestHeaders } from '@vilnacrm/platform-module/https-client/types';

import type { SocialLinkSession } from '../types/social-link/session';
import type { SocialLinkStartResult } from '../types/social-link/start-result';
import { SocialLinkStartResultSchema } from '../utils/response-schemas';

@injectable()
export default class RestSocialLinkRepository {
  constructor(
    @inject(HTTP_TOKENS.HttpsClient) private readonly httpsClient: HttpsClient,
    @inject(AUTH_TOKENS.UserServiceApiUrl) private readonly apiUrl: UserServiceApiUrl,
    @inject(AUTH_TOKENS.SessionStore) private readonly session: SocialLinkSession
  ) {}

  public start(
    provider: SocialLinkProviderId,
    signal: AbortSignal
  ): Promise<SocialLinkStartResult | undefined> {
    return this.httpsClient.post(
      this.apiUrl.resolve(`/api/social-identities/${provider}/link`),
      {},
      {
        schema: SocialLinkStartResultSchema,
        signal,
        headers: this.headers(),
        credentials: 'include',
        retry: false,
      }
    );
  }

  private headers(): RequestHeaders {
    const token = this.session.token();
    return { items: token === null ? [] : [{ name: 'Authorization', value: `Bearer ${token}` }] };
  }
}
