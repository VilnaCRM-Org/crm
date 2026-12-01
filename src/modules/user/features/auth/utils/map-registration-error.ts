import type { AuthError } from '@auth/types/auth-error';
import type {
  EmailAlreadyUsedKey,
  GenericSignupErrorKey,
  MessageKey,
} from '@auth/types/utils/map-registration-error';

export const EMAIL_ALREADY_USED_KEY: EmailAlreadyUsedKey = 'sign_up.errors.email_used';
export const GENERIC_SIGNUP_ERROR_KEY: GenericSignupErrorKey = 'sign_up.errors.signup_error';

class RegistrationErrorMapper {
  public displayText(error: AuthError | null): string | null {
    if (error === null) return null;
    return this.isEmailConflict(error) ? EMAIL_ALREADY_USED_KEY : error.displayMessage;
  }

  public map(rawError: string | null | undefined): MessageKey | null {
    if (!rawError) return null;
    return rawError === EMAIL_ALREADY_USED_KEY ? EMAIL_ALREADY_USED_KEY : GENERIC_SIGNUP_ERROR_KEY;
  }

  private isEmailConflict(error: AuthError): boolean {
    return error.kind === 'conflict' && error.issues?.some(({ path }) => path === 'email') === true;
  }
}

export default new RegistrationErrorMapper();
