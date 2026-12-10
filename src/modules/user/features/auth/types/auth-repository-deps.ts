import type AuthUiErrorMapper from '@/modules/user/store/auth-ui-error-mapper';
import type RegistrationResponseMapper from '@/modules/user/store/registration-response-mapper';
import type { AuthErrorFactory, RegistrationAPI } from '@auth/repositories';
import type AbortErrorDetector from '@vilnacrm/platform-module/error-parsing/abort-error-detector';

export interface AuthRepositoryDeps {
  readonly registrationAPI: RegistrationAPI;
  readonly registrationResponseMapper: RegistrationResponseMapper;
  readonly authUiErrorMapper: AuthUiErrorMapper;
  readonly abortDetector: AbortErrorDetector;
  readonly authErrorFactory: AuthErrorFactory;
}
