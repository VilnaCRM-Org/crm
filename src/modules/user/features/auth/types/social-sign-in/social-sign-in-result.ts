export interface SocialInitiation {
  readonly authorizationUrl: string;
}

export interface SocialDirectCompletion {
  readonly twoFactorEnabled: false;
  readonly accessToken: string;
  readonly refreshToken: string;
}

export interface SocialPendingCompletion {
  readonly twoFactorEnabled: true;
  readonly pendingSessionId: string;
}

export type SocialCompletion = SocialDirectCompletion | SocialPendingCompletion;

export interface SocialDirectPayload {
  readonly '2fa_enabled': false;
  readonly access_token: string;
  readonly refresh_token: string;
}

export interface SocialPendingPayload {
  readonly '2fa_enabled': true;
  readonly pending_session_id: string;
}

export type SocialCallbackPayload = SocialDirectPayload | SocialPendingPayload;

export interface SocialProblem {
  readonly error_code?: string | undefined;
}

export interface SocialHttpFailure {
  readonly name?: string | undefined;
  readonly status?: number | undefined;
  readonly cause?: unknown;
}
