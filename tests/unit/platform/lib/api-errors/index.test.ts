import * as barrel from '@/platform/lib/api-errors';
import ErrorParser from '@/platform/utils/error-parsing/error-parser';
import type { ParsedError } from '@vilnacrm/platform-module/error-parsing/types';

import MockResponse from './mock-response';

global.Response = MockResponse as unknown as typeof Response;

describe('error module exports', () => {
  describe('ErrorParser export', () => {
    it('exports the error classes and codes as values, and ErrorParser as a type only', () => {
      expect(Object.keys(barrel).sort()).toEqual([
        'ApiError',
        'ApiErrorCodes',
        'AuthenticationError',
        'ConflictError',
        'ValidationError',
      ]);
    });

    it('should have a parseHttpError instance method', () => {
      const errorParser = new ErrorParser();
      expect(errorParser.parseHttpError).toBeDefined();
      expect(typeof errorParser.parseHttpError).toBe('function');
    });

    it('should allow calling parseHttpError', () => {
      const error = new Error('Test error');
      const result = new ErrorParser().parseHttpError(error);

      expect(result).toHaveProperty('code');
      expect(result).toHaveProperty('message');
      expect(result).toHaveProperty('cause');
    });
  });

  describe('ParsedError type export', () => {
    it('should allow using ParsedError type', () => {
      const parsedError: ParsedError = {
        code: 'TEST_CODE',
        message: 'Test message',
        cause: new Error('Original error'),
      };

      expect(parsedError.code).toBe('TEST_CODE');
      expect(parsedError.message).toBe('Test message');
      expect(parsedError.cause).toBeInstanceOf(Error);
    });

    it('should allow ParsedError without cause property', () => {
      const parsedError: ParsedError = {
        code: 'TEST_CODE',
        message: 'Test message',
      };

      expect(parsedError.code).toBe('TEST_CODE');
      expect(parsedError.message).toBe('Test message');
      expect(parsedError.cause).toBeUndefined();
    });
  });

  describe('integration', () => {
    it('should work together - parse error and type result', () => {
      const error = new Response(null, { status: 404 });
      const result: ParsedError = new ErrorParser().parseHttpError(error);

      expect(result.code).toBe('HTTP_404');
      expect(result.message).toBe('HTTP error 404');
      expect(result.cause).toBe(error);
    });
  });
});
