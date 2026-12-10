import { inject, injectable } from 'tsyringe';

import type { ErrorHandler, UiError } from '@vilnacrm/platform-module/error-handling';
import ERROR_TOKENS from '@vilnacrm/platform-module/error-handling/tokens';
import ERROR_UTILS_TOKENS from '@vilnacrm/platform-module/error-parsing/tokens';
import type { ErrorParser } from '@vilnacrm/platform-module/error-parsing/types';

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
