export interface SessionGrant {
  readonly token: string;
  readonly refreshToken: string | null;
  readonly email?: string | undefined;
}
