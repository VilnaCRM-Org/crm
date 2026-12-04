export interface UserServiceGraphQLRequest {
  readonly body: string;
  readonly token: string | null;
  readonly requestId: string;
  readonly signal?: AbortSignal | undefined;
}

export interface UserServiceGraphQLResponse {
  readonly status: number;
  readonly text: string;
}
