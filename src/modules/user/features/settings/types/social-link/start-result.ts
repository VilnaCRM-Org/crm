export interface SocialLinkStartResult {
  readonly authorization_url: string;
}

export interface SocialLinkProblem {
  readonly type?: string | undefined;
  readonly detail?: string | undefined;
  readonly error_code?: string | undefined;
}

export interface SocialLinkHttpFailure {
  readonly name: string;
  readonly status: number;
  readonly cause: unknown;
}
