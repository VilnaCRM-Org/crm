import type { AuthError } from '@auth/types/auth-error';
import type {
  EmailAlreadyUsedKey,
  GenericSignupErrorKey,
  MessageKey,
} from '@auth/types/utils/map-registration-error';

export const EMAIL_ALREADY_USED_KEY: EmailAlreadyUsedKey = 'sign_up.errors.email_used';
export const GENERIC_SIGNUP_ERROR_KEY: GenericSignupErrorKey = 'sign_up.errors.signup_error';

const ERROR_PATTERNS = [
  { keys: ['email', 'exists'] as const, messageKey: EMAIL_ALREADY_USED_KEY },
  { keys: [EMAIL_ALREADY_USED_KEY] as const, messageKey: EMAIL_ALREADY_USED_KEY },
] as const;

class RegistrationErrorMapper {
  public displayText(error: AuthError | null): string | null {
    if (error === null) return null;
    return this.isEmailConflict(error) ? EMAIL_ALREADY_USED_KEY : error.displayMessage;
  }

  public map(rawError: string | null | undefined): MessageKey | null {
    if (!rawError) return null;

    const haystack = rawError.toLowerCase();
    const matchedPattern = ERROR_PATTERNS.find(({ keys }) =>
      keys.every((key) => haystack.includes(key.toLowerCase()))
    );

    return matchedPattern ? matchedPattern.messageKey : GENERIC_SIGNUP_ERROR_KEY;
  }

  private isEmailConflict(error: AuthError): boolean {
    return error.kind === 'conflict' && error.issues?.some(({ path }) => path === 'email') === true;
  }
}

export default new RegistrationErrorMapper();
