import '../../setup';
import { ApiError, ApiErrorCodes, AuthenticationError } from '@/platform/errors';
import type ErrorParser from '@/platform/errors/error-parser';
import ERROR_UTILS_TOKENS from '@/platform/errors/tokens';

import container from '../utils/platform-test-container';

describe('platform error classes keep their identity through the parser (integration)', () => {
  const parser = container.resolve<ErrorParser>(ERROR_UTILS_TOKENS.ErrorParser);

  it('parses an AuthenticationError as an ApiError with its own code and message', () => {
    const error = new AuthenticationError();

    expect(error).toBeInstanceOf(ApiError);
    expect(parser.parseHttpError(error)).toEqual({
      code: ApiErrorCodes.AUTH,
      message: 'Invalid credentials',
      cause: error,
    });
  });

  it('reads the class from the barrel and from its own file as the same constructor', async () => {
    const { default: ApiErrorClass } = await import('@/platform/errors/api-error');

    expect(ApiErrorClass).toBe(ApiError);
  });
});
