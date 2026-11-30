import registrationErrorMapper, {
  EMAIL_ALREADY_USED_KEY,
  GENERIC_SIGNUP_ERROR_KEY,
} from '@/modules/user/features/auth/utils/map-registration-error';
import type { AuthError } from '@auth/types/auth-error';

describe('mapRegistrationError', () => {
  describe('EMAIL_ALREADY_USED_KEY constant', () => {
    it('should have correct value', () => {
      expect(EMAIL_ALREADY_USED_KEY).toBe('sign_up.errors.email_used');
    });
  });

  describe('GENERIC_SIGNUP_ERROR_KEY constant', () => {
    it('should have correct value', () => {
      expect(GENERIC_SIGNUP_ERROR_KEY).toBe('sign_up.errors.signup_error');
    });
  });

  describe('registrationErrorMapper.displayText', () => {
    const emailIssue = { path: 'email', message: 'taken' };
    const initialsIssue = { path: 'initials', message: 'taken' };
    const conflictOn = (issues?: (typeof emailIssue)[]): AuthError => ({
      kind: 'conflict',
      displayMessage: 'Resource already exists',
      retryable: false,
      ...(issues === undefined ? {} : { issues }),
    });

    it('names the used e-mail for a conflict on the e-mail', () => {
      expect(registrationErrorMapper.displayText(conflictOn([emailIssue]))).toBe(
        EMAIL_ALREADY_USED_KEY
      );
    });

    it('names the used e-mail when the e-mail is one of several conflicting fields', () => {
      expect(registrationErrorMapper.displayText(conflictOn([initialsIssue, emailIssue]))).toBe(
        EMAIL_ALREADY_USED_KEY
      );
    });

    it.each([
      ['names no field', undefined],
      ['names another field', [initialsIssue]],
    ])('keeps the generic text of a conflict that %s', (_case, issues) => {
      expect(registrationErrorMapper.displayText(conflictOn(issues))).toBe(
        'Resource already exists'
      );
    });

    it('keeps the message of an error that is not a conflict, even on the e-mail', () => {
      expect(
        registrationErrorMapper.displayText({
          kind: 'validation',
          displayMessage: 'Invalid data provided',
          retryable: false,
          issues: [emailIssue],
        })
      ).toBe('Invalid data provided');
    });

    it('keeps the message of any other error', () => {
      expect(
        registrationErrorMapper.displayText({
          kind: 'server',
          displayMessage: 'Internal server error',
          retryable: true,
        })
      ).toBe('Internal server error');
    });

    it('has no text without an error', () => {
      expect(registrationErrorMapper.displayText(null)).toBeNull();
    });
  });

  describe('registrationErrorMapper.map', () => {
    it('keeps the e-mail-used key it is handed', () => {
      expect(registrationErrorMapper.map(EMAIL_ALREADY_USED_KEY)).toBe(EMAIL_ALREADY_USED_KEY);
    });

    it.each([
      ['legacy duplicate-email text', 'Email already exists'],
      ['an upper-cased key', EMAIL_ALREADY_USED_KEY.toUpperCase()],
      ['text around the key', `error: ${EMAIL_ALREADY_USED_KEY}`],
      ['the generic message of a conflict', 'Resource already exists'],
      ['a server message', 'Internal server error'],
      ['whitespace only', '   '],
    ])('resolves %s to the generic sign-up error', (_case, rawError) => {
      expect(registrationErrorMapper.map(rawError)).toBe(GENERIC_SIGNUP_ERROR_KEY);
    });

    it.each([
      ['an empty string', ''],
      ['null', null],
      ['undefined', undefined],
    ])('has no key for %s', (_case, rawError) => {
      expect(registrationErrorMapper.map(rawError)).toBeNull();
    });
  });
});
