export interface ApiErrorOptions {
  readonly message: string;
  readonly code: string;
  readonly status?: number | undefined;
  readonly cause?: unknown;
}
