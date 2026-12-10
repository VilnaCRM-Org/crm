import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import { SignOutResponseSchema } from '@auth/utils/response-schemas';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import type { HttpsClient } from '@vilnacrm/platform-module/https-client/types';

@injectable()
export default class RestSignOutRepository {
  constructor(
    @inject(HTTP_TOKENS.HttpsClient) private readonly httpsClient: HttpsClient,
    @inject(AUTH_TOKENS.UserServiceApiUrl) private readonly apiUrl: UserServiceApiUrl
  ) {}

  public async signOut(token: string): Promise<void> {
    await this.httpsClient.post(
      this.apiUrl.resolve('/api/signout'),
      {},
      {
        schema: SignOutResponseSchema,
        headers: { items: [{ name: 'Authorization', value: `Bearer ${token}` }] },
        credentials: 'include',
        retry: false,
      }
    );
  }
}
