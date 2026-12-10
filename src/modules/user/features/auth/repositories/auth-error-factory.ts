import { inject, injectable } from 'tsyringe';

import { ConflictError } from '@vilnacrm/platform-module/api-errors';
import type { UiError } from '@vilnacrm/platform-module/error-handling';
import ERROR_UTILS_TOKENS from '@vilnacrm/platform-module/error-parsing/tokens';
import type { ErrorParser } from '@vilnacrm/platform-module/error-parsing/types';

import type { AuthError, AuthErrorKind, FieldIssue } from '../types/auth-error';

const KIND_BY_CODE: Readonly<Record<string, AuthErrorKind>> = {
  AUTH_INVALID: 'authentication',
  AUTHENTICATION_ERROR: 'authentication',
  HTTP_401: 'authentication',
  VALIDATION_ERROR: 'validation',
  CONFLICT_ERROR: 'conflict',
  SERVER_ERROR: 'server',
  SERVICE_UNAVAILABLE_ERROR: 'server',
  RATE_LIMITED: 'server',
  HTTP_500: 'server',
  NETWORK_ERROR: 'network',
  TIMEOUT: 'network',
};

@injectable()
export default class AuthErrorFactory {
  constructor(@inject(ERROR_UTILS_TOKENS.ErrorParser) private readonly errorParser: ErrorParser) {}

  public fromUiError(error: UiError, cause?: unknown): AuthError {
    const parsed = this.errorParser.parseHttpError(cause);
    const status = this.statusOf(parsed.cause);
    const issues = this.issuesOf(cause);
    return {
      kind: KIND_BY_CODE[parsed.code] ?? 'unknown',
      displayMessage: error.displayMessage,
      retryable: error.retryable,
      ...(status === undefined ? {} : { status }),
      ...(issues === undefined ? {} : { issues }),
    };
  }

  private issuesOf(cause: unknown): readonly FieldIssue[] | undefined {
    return cause instanceof ConflictError && cause.field !== undefined
      ? [{ path: cause.field, message: cause.message }]
      : undefined;
  }

  private statusOf(original: unknown): number | undefined {
    const status = (original as { status?: unknown } | null | undefined)?.status;
    return typeof status === 'number' ? status : undefined;
  }
}
