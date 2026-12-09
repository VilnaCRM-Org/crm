import { inject, injectable } from 'tsyringe';

import type { ErrorHandler, UiError } from '@vilnacrm/crm-platform/error-handling';
import ERROR_TOKENS from '@vilnacrm/crm-platform/error-handling/tokens';
import ERROR_UTILS_TOKENS from '@vilnacrm/crm-platform/error-parsing/tokens';
import type { ErrorParser } from '@vilnacrm/crm-platform/error-parsing/types';

export type { UiError };

@injectable()
export default class AuthErrorHandler {
  constructor(
    @inject(ERROR_TOKENS.ErrorHandler) private readonly errorHandler: ErrorHandler,
    @inject(ERROR_UTILS_TOKENS.ErrorParser) private readonly errorParser: ErrorParser
  ) {}

  public handle(error: unknown): UiError {
    return this.errorHandler.handleAuthError(this.errorParser.parseHttpError(error));
  }
}
