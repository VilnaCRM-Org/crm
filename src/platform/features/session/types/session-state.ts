export interface SessionState {
  readonly token: string | null;
  readonly refreshToken: string | null;
  readonly email: string;
}
