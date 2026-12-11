import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import type { SocialCallbackQuery } from '@auth/types/social-sign-in/social-callback-view';
import type { SocialProvider } from '@auth/types/social-sign-in/social-provider';
import type { SocialCallbackParams } from '@auth/types/social-sign-in/social-sign-in-outcome';
import type { SocialCallbackPayload } from '@auth/types/social-sign-in/social-sign-in-result';
import { SocialCallbackPayloadSchema } from '@auth/utils/response-schemas';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import type { HttpsClient } from '@vilnacrm/platform-module/https-client/types';

@injectable()
export default class RestSocialSignInRepository {
  constructor(
    @inject(HTTP_TOKENS.HttpsClient) private readonly httpsClient: HttpsClient,
    @inject(AUTH_TOKENS.UserServiceApiUrl) private readonly apiUrl: UserServiceApiUrl
  ) {}

  public startUrl(provider: SocialProvider): string {
    return this.apiUrl.resolve(`/api/auth/social/${provider}`);
  }

  public callbackUrl(provider: SocialProvider, query: SocialCallbackQuery): string {
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
      if (typeof value === 'string') search.set(name, value);
    }
    return `${this.startUrl(provider)}/callback?${search.toString()}`;
  }

  public complete(
    provider: SocialProvider,
    params: SocialCallbackParams,
    signal: AbortSignal
  ): Promise<SocialCallbackPayload | undefined> {
    return this.httpsClient.get(this.callbackUrl(provider, { ...params, error: null }), {
      schema: SocialCallbackPayloadSchema,
      signal,
      credentials: 'include',
      retry: false,
    });
  }
}
