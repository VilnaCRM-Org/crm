import '../../../../setup';
import { container } from 'tsyringe';

import ApiStatusErrorFactory from '@auth/repositories/api-status-error-factory';
import { ApiError, AuthenticationError } from '@vilnacrm/platform-module/api-errors';
import { ErrorHandler } from '@vilnacrm/platform-module/error-handling';
import errorsRegistrar from '@vilnacrm/platform-module/error-parsing/di';
import ERROR_UTILS_TOKENS from '@vilnacrm/platform-module/error-parsing/tokens';
import type { ErrorParser } from '@vilnacrm/platform-module/error-parsing/types';
import type { ObservabilityService } from '@vilnacrm/platform-module/observability/types';

const observability: jest.Mocked<ObservabilityService> = {
  init: jest.fn(),
  captureError: jest.fn(),
  setUser: jest.fn(),
  clearUser: jest.fn(),
  reportVital: jest.fn(),
};

describe('a module AuthenticationError crosses into the shell parser (integration)', () => {
  const moduleError = new ApiStatusErrorFactory().fromHttpError(
    { status: 401, message: 'Unauthorized' },
    'Login'
  );
  const errors = container.createChildContainer();
  errorsRegistrar.register(errors);
  const parsed = errors
    .resolve<ErrorParser>(ERROR_UTILS_TOKENS.ErrorParser)
    .parseHttpError(moduleError);

  it('stays an ApiError of the platform class', () => {
    expect(moduleError).toBeInstanceOf(AuthenticationError);
    expect(moduleError).toBeInstanceOf(ApiError);
    expect(parsed.cause).toBe(moduleError);
  });

  it('maps to the same UiError the shell shows today', () => {
    expect(new ErrorHandler(observability).handleAuthError(parsed)).toEqual({
      displayMessage: 'Invalid credentials',
      retryable: false,
    });
  });
});
