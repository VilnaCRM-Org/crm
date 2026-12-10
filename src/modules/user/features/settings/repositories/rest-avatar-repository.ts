import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import type { HttpsClient, RequestHeaders } from '@vilnacrm/platform-module/https-client/types';

import type { AvatarUploadRequest, AvatarUploadResult } from '../types/avatar';
import type { SocialLinkSession } from '../types/social-link/session';
import { AvatarUploadResultSchema } from '../utils/response-schemas';

const AVATAR_PART = 'avatar';

@injectable()
export default class RestAvatarRepository {
  private readonly uploadTimeoutMs = 60_000;

  constructor(
    @inject(HTTP_TOKENS.HttpsClient) private readonly httpsClient: HttpsClient,
    @inject(AUTH_TOKENS.UserServiceApiUrl) private readonly apiUrl: UserServiceApiUrl,
    @inject(AUTH_TOKENS.SessionStore) private readonly session: SocialLinkSession
  ) {}

  public upload(
    { userId, file }: AvatarUploadRequest,
    signal: AbortSignal
  ): Promise<AvatarUploadResult | undefined> {
    const body = new FormData();
    body.append(AVATAR_PART, file);
    return this.httpsClient.post(
      this.apiUrl.resolve(`/api/users/${this.pathId(userId)}/avatar`),
      body,
      {
        schema: AvatarUploadResultSchema,
        signal,
        headers: this.headers(),
        timeoutMs: this.uploadTimeoutMs,
        retry: false,
      }
    );
  }

  private pathId(userId: string): string {
    return encodeURIComponent(userId.slice(userId.lastIndexOf('/') + 1));
  }

  private headers(): RequestHeaders {
    const token = this.session.token();
    return { items: token === null ? [] : [{ name: 'Authorization', value: `Bearer ${token}` }] };
  }
}
