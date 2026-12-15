import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { AuthErrorHandler } from '@auth';
import type { UiError } from '@vilnacrm/platform-module/error-handling';

@injectable()
export default class AuthUiErrorMapper {
  constructor(
    @inject(AUTH_TOKENS.AuthErrorHandler) private readonly authErrorHandler: AuthErrorHandler
  ) {}

  public map(error: unknown): UiError {
    return this.authErrorHandler.handle(error);
  }
}
