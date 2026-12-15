import ApiError from '@/platform/lib/api-errors/api-error';
import ParsedError from '@/platform/types/error-parsing/parsed-error';
import ErrorParser from '@/platform/utils/error-parsing/error-parser';

import MockResponse from '../../lib/api-errors/mock-response';

const errorParser = new ErrorParser();

const originalResponse = global.Response;

beforeAll(() => {
  global.Response = MockResponse as unknown as typeof Response;
});
afterAll(() => {
  global.Response = originalResponse;
});

describe('ErrorParser', () => {
  describe('parseHttpError', () => {
    describe('with Response objects', () => {
      it('should parse HTTP Response with status 404', () => {
        const response = new Response(null, { status: 404 });
        const result: ParsedError = errorParser.parseHttpError(response);

        expect(result).toEqual({
          code: 'HTTP_404',
          message: 'HTTP error 404',
          cause: response,
        });
      });

      it('should parse HTTP Response with status 500', () => {
        const response = new Response(null, { status: 500 });
        const result: ParsedError = errorParser.parseHttpError(response);

        expect(result).toEqual({
          code: 'HTTP_500',
          message: 'HTTP error 500',
          cause: response,
        });
      });

      it('should parse HTTP Response with status 401', () => {
        const response = new Response(null, { status: 401 });
        const result: ParsedError = errorParser.parseHttpError(response);

        expect(result).toEqual({
          code: 'HTTP_401',
          message: 'HTTP error 401',
          cause: response,
        });
      });

      it('should parse HTTP Response with status 403', () => {
        const response = new Response(null, { status: 403 });
        const result: ParsedError = errorParser.parseHttpError(response);

        expect(result).toEqual({
          code: 'HTTP_403',
          message: 'HTTP error 403',
          cause: response,
        });
      });

      it('should parse HTTP Response with status 400', () => {
        const response = new Response(null, { status: 400 });
        const result: ParsedError = errorParser.parseHttpError(response);

        expect(result).toEqual({
          code: 'HTTP_400',
          message: 'HTTP error 400',
          cause: response,
        });
      });

      it('should parse HTTP Response with status 200', () => {
        const response = new Response(null, { status: 200 });
        const result: ParsedError = errorParser.parseHttpError(response);

        expect(result).toEqual({
          code: 'HTTP_200',
          message: 'HTTP error 200',
          cause: response,
        });
      });
    });

    describe('with ApiError objects', () => {
      it('should parse ApiError with code and message', () => {
        const apiError = new ApiError({
          message: 'Authentication failed',
          code: 'AUTH_ERROR',
          status: 401,
        });
        const result: ParsedError = errorParser.parseHttpError(apiError);

        expect(result).toEqual({
          code: 'AUTH_ERROR',
          message: 'Authentication failed',
          cause: apiError,
        });
      });

      it('should parse ApiError without status', () => {
        const apiError = new ApiError({ message: 'Validation failed', code: 'VALIDATION_ERROR' });
        const result: ParsedError = errorParser.parseHttpError(apiError);

        expect(result).toEqual({
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          cause: apiError,
        });
      });

      it('should parse ApiError with cause', () => {
        const cause = new Error('Network error');
        const apiError = new ApiError({
          message: 'Request failed',
          code: 'NETWORK_ERROR',
          status: 500,
          cause,
        });
        const result: ParsedError = errorParser.parseHttpError(apiError);

        expect(result).toEqual({
          code: 'NETWORK_ERROR',
          message: 'Request failed',
          cause: apiError,
        });
      });

      it('should parse ApiError with empty message', () => {
        const apiError = new ApiError({ message: '', code: 'EMPTY_MESSAGE_ERROR' });
        const result: ParsedError = errorParser.parseHttpError(apiError);

        expect(result).toEqual({
          code: 'EMPTY_MESSAGE_ERROR',
          message: '',
          cause: apiError,
        });
      });

      it('should parse ApiError with special characters in code', () => {
        const apiError = new ApiError({ message: 'Test error', code: 'ERROR_CODE_123' });
        const result: ParsedError = errorParser.parseHttpError(apiError);

        expect(result).toEqual({
          code: 'ERROR_CODE_123',
          message: 'Test error',
          cause: apiError,
        });
      });

      it('should preserve all ApiError properties in result', () => {
        const apiError = new ApiError({ message: 'Test message', code: 'TEST_CODE', status: 400 });
        const result: ParsedError = errorParser.parseHttpError(apiError);

        expect(result.code).toBe('TEST_CODE');
        expect(result.message).toBe('Test message');
        expect(result.cause).toBe(apiError);
        expect(result.cause).toBeInstanceOf(ApiError);
      });

      it('should handle ApiError with long message', () => {
        const longMessage = 'A'.repeat(1000);
        const apiError = new ApiError({ message: longMessage, code: 'LONG_MESSAGE_ERROR' });
        const result: ParsedError = errorParser.parseHttpError(apiError);

        expect(result).toEqual({
          code: 'LONG_MESSAGE_ERROR',
          message: longMessage,
          cause: apiError,
        });
      });

      it('should handle ApiError with Unicode characters', () => {
        const apiError = new ApiError({
          message: 'Помилка автентифікації',
          code: 'AUTH_ERROR_UA',
        });
        const result: ParsedError = errorParser.parseHttpError(apiError);

        expect(result).toEqual({
          code: 'AUTH_ERROR_UA',
          message: 'Помилка автентифікації',
          cause: apiError,
        });
      });
    });

    describe('with Error objects', () => {
      it('should parse JavaScript Error', () => {
        const error = new Error('Something went wrong');
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'JS_ERROR',
          message: 'Something went wrong',
          cause: error,
        });
      });

      it('should parse TypeError', () => {
        const error = new TypeError('Type error occurred');
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'JS_ERROR',
          message: 'Type error occurred',
          cause: error,
        });
      });

      it('should parse ReferenceError', () => {
        const error = new ReferenceError('Variable not defined');
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'JS_ERROR',
          message: 'Variable not defined',
          cause: error,
        });
      });

      it('should parse Error with empty message', () => {
        const error = new Error('');
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'JS_ERROR',
          message: '',
          cause: error,
        });
      });

      it('should parse custom Error subclass', () => {
        class CustomError extends Error {
          constructor(message: string) {
            super(message);
            this.name = 'CustomError';
          }
        }

        const error = new CustomError('Custom error message');
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'JS_ERROR',
          message: 'Custom error message',
          cause: error,
        });
      });
    });

    describe('with unknown error types', () => {
      it('should parse string error as unknown', () => {
        const error = 'String error message';
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result.code).toBe('UNKNOWN_ERROR');
        expect(result.message).toBe('An unknown error occurred');
        expect(result.cause).toBe(error);
      });

      it('should parse number error', () => {
        const error = 42;
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });

      it('should parse null error', () => {
        const error = null;
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });

      it('should parse undefined error', () => {
        const error = undefined;
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });

      it('should parse object without Error properties', () => {
        const error = { foo: 'bar' };
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });

      it('should parse array error', () => {
        const error = ['error1', 'error2'];
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });

      it('should parse boolean error', () => {
        const error = false;
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });

      it('should parse Symbol error', () => {
        const error = Symbol('error');
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });

      it('should return UNKNOWN_ERROR code for non-Response non-Error types', () => {
        const plainObject = { data: 'test' };
        const result = errorParser.parseHttpError(plainObject);

        expect(result.code).toBe('UNKNOWN_ERROR');
        expect(result.message).toBe('An unknown error occurred');
        expect(result.cause).toBe(plainObject);
      });

      it('should handle all unknown error return properties', () => {
        const unknownError = 'some string';
        const result = errorParser.parseHttpError(unknownError);

        expect(result).toHaveProperty('code', 'UNKNOWN_ERROR');
        expect(result).toHaveProperty('message', 'An unknown error occurred');
        expect(result).toHaveProperty('cause', unknownError);
      });

      it('should construct unknown error object with all required fields', () => {
        const plainValue = 123;
        const parsed = errorParser.parseHttpError(plainValue);

        const expectedResult: ParsedError = {
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: plainValue,
        };

        expect(parsed).toMatchObject(expectedResult);
        expect(parsed.code).toStrictEqual('UNKNOWN_ERROR');
        expect(parsed.message).toStrictEqual('An unknown error occurred');
        expect(parsed.cause).toStrictEqual(plainValue);
      });
    });

    describe('edge cases', () => {
      it('should handle object with message but not Error instance', () => {
        const error = { message: 'Not an error object' };
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });

      it('should handle empty object', () => {
        const error = {};
        const result: ParsedError = errorParser.parseHttpError(error);

        expect(result).toEqual({
          code: 'UNKNOWN_ERROR',
          message: 'An unknown error occurred',
          cause: error,
        });
      });
    });
  });
});
