import '../../../../setup';
import { container } from 'tsyringe';

import type { ObservabilityService } from '@/services/types/observability/observability';
import ApiStatusErrorFactory from '@auth/repositories/api-status-error-factory';
import { ErrorHandler } from '@vilnacrm/crm-platform/error-handling';
import { ApiError, AuthenticationError } from '@vilnacrm/crm-platform/errors';
import type { ErrorParser } from '@vilnacrm/crm-platform/errors';
import errorsRegistrar from '@vilnacrm/crm-platform/errors/di';
import ERROR_UTILS_TOKENS from '@vilnacrm/crm-platform/errors/tokens';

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
