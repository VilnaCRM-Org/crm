import '../../../setup';
import ApiError from '@/platform/lib/api-errors/api-error';
import ErrorParser from '@/platform/utils/error-parsing/error-parser';

const errorParser = new ErrorParser();

describe('ErrorParser Comprehensive Coverage', () => {
  describe('parseHttpError - Response instances', () => {
    it('should parse Response instance with status 404', () => {
      const response = new Response(null, { status: 404, statusText: 'Not Found' });

      const result = errorParser.parseHttpError(response);

      expect(result.code).toBe('HTTP_404');
      expect(result.message).toBe('HTTP error 404');
      expect(result.cause).toBe(response);
    });

    it('should parse Response instance with status 500', () => {
      const response = new Response(null, { status: 500, statusText: 'Internal Server Error' });

      const result = errorParser.parseHttpError(response);

      expect(result.code).toBe('HTTP_500');
      expect(result.message).toBe('HTTP error 500');
      expect(result.cause).toBe(response);
    });

    it('should parse Response instance with status 401', () => {
      const response = new Response(null, { status: 401, statusText: 'Unauthorized' });

      const result = errorParser.parseHttpError(response);

      expect(result.code).toBe('HTTP_401');
      expect(result.message).toBe('HTTP error 401');
      expect(result.cause).toBe(response);
    });

    it('should parse Response instance with status 200', () => {
      const response = new Response(null, { status: 200 });

      const result = errorParser.parseHttpError(response);

      expect(result.code).toBe('HTTP_200');
      expect(result.message).toBe('HTTP error 200');
      expect(result.cause).toBe(response);
    });
  });

  describe('parseHttpError - ApiError instances', () => {
    it('should parse ApiError with known code', () => {
      const apiError = new ApiError({
        message: 'Authentication failed',
        code: 'AUTH_FAILED',
        status: 401,
      });

      const result = errorParser.parseHttpError(apiError);

      expect(result.code).toBe('AUTH_FAILED');
      expect(result.message).toBe('Authentication failed');
      expect(result.cause).toBe(apiError);
    });

    it('should parse ApiError with custom message', () => {
      const apiError = new ApiError({ message: 'Custom error message', code: 'CUSTOM_ERROR' });

      const result = errorParser.parseHttpError(apiError);

      expect(result.code).toBe('CUSTOM_ERROR');
      expect(result.message).toBe('Custom error message');
      expect(result.cause).toBe(apiError);
    });

    it('should parse ApiError with network error code', () => {
      const apiError = new ApiError({ message: 'Network error', code: 'NETWORK_ERROR', status: 0 });

      const result = errorParser.parseHttpError(apiError);

      expect(result.code).toBe('NETWORK_ERROR');
      expect(result.message).toBe('Network error');
      expect(result.cause).toBe(apiError);
    });
  });

  describe('parseHttpError - Error instances', () => {
    it('should parse standard Error', () => {
      const error = new Error('Something went wrong');

      const result = errorParser.parseHttpError(error);

      expect(result.code).toBe('JS_ERROR');
      expect(result.message).toBe('Something went wrong');
      expect(result.cause).toBe(error);
    });

    it('should parse TypeError', () => {
      const error = new TypeError('Type mismatch');

      const result = errorParser.parseHttpError(error);

      expect(result.code).toBe('JS_ERROR');
      expect(result.message).toBe('Type mismatch');
      expect(result.cause).toBe(error);
    });

    it('should parse RangeError', () => {
      const error = new RangeError('Value out of range');

      const result = errorParser.parseHttpError(error);

      expect(result.code).toBe('JS_ERROR');
      expect(result.message).toBe('Value out of range');
      expect(result.cause).toBe(error);
    });

    it('should parse Error with empty message', () => {
      const error = new Error('');

      const result = errorParser.parseHttpError(error);

      expect(result.code).toBe('JS_ERROR');
      expect(result.message).toBe('');
      expect(result.cause).toBe(error);
    });

    it('should parse Error with very long message', () => {
      const longMessage = 'a'.repeat(1000);
      const error = new Error(longMessage);

      const result = errorParser.parseHttpError(error);

      expect(result.code).toBe('JS_ERROR');
      expect(result.message).toBe(longMessage);
      expect(result.cause).toBe(error);
    });
  });

  describe('parseHttpError - unknown types', () => {
    it('should parse string error', () => {
      const result = errorParser.parseHttpError('string error');

      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('An unknown error occurred');
      expect(result.cause).toBe('string error');
    });

    it('should parse number error', () => {
      const result = errorParser.parseHttpError(42);

      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('An unknown error occurred');
      expect(result.cause).toBe(42);
    });

    it('should parse null error', () => {
      const result = errorParser.parseHttpError(null);

      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('An unknown error occurred');
      expect(result.cause).toBe(null);
    });

    it('should parse undefined error', () => {
      const result = errorParser.parseHttpError(undefined);

      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('An unknown error occurred');
      expect(result.cause).toBe(undefined);
    });

    it('should parse object error', () => {
      const obj = { error: 'custom' };
      const result = errorParser.parseHttpError(obj);

      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('An unknown error occurred');
      expect(result.cause).toBe(obj);
    });

    it('should parse array error', () => {
      const arr = ['error1', 'error2'];
      const result = errorParser.parseHttpError(arr);

      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('An unknown error occurred');
      expect(result.cause).toBe(arr);
    });

    it('should parse boolean error', () => {
      const result = errorParser.parseHttpError(false);

      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('An unknown error occurred');
      expect(result.cause).toBe(false);
    });

    it('should parse symbol error', () => {
      const sym = Symbol('error');
      const result = errorParser.parseHttpError(sym);

      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.message).toBe('An unknown error occurred');
      expect(result.cause).toBe(sym);
    });
  });
});
