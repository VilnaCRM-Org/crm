import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import {
  ApiErrorFactory,
  ApiStatusErrorFactory,
  BaseAPI,
  RegistrationAPI,
} from '@/modules/user/features/auth/repositories';
import container from '@tests/utils/shell-container';
import { ApiErrorCodes } from '@vilnacrm/platform-module/api-errors';
import HttpErrorGuard from '@vilnacrm/platform-module/https-client/http-error-guard';

describe('Repositories index integration', () => {
  it('should export BaseAPI class', () => {
    const api = new BaseAPI(new ApiErrorFactory(new ApiStatusErrorFactory(), new HttpErrorGuard()));

    expect(api).toBeInstanceOf(BaseAPI);
  });

  it('should export RegistrationAPI class resolvable from DI container', () => {
    const registrationAPI = container.resolve<RegistrationAPI>(AUTH_TOKENS.RegistrationAPI);

    expect(registrationAPI).toBeInstanceOf(RegistrationAPI);
  });

  it('should export ApiStatusErrorFactory and produce a service-unavailable error for 503', () => {
    const error = new ApiStatusErrorFactory().fromHttpError(
      { status: 503, message: 'down' },
      'Login'
    );

    expect(error.code).toBe(ApiErrorCodes.SERVICE_UNAVAILABLE);
  });
});
