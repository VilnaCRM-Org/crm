import { ApiErrorCodes } from '@/platform/lib/api-errors/api-error-codes';
import AuthenticationError from '@/platform/lib/api-errors/authentication-error';

describe('AuthenticationError', () => {
  describe('constructor', () => {
    it('should create error with default message', () => {
      const error = new AuthenticationError();

      expect(error.message).toBe('Invalid credentials');
      expect(error.code).toBe(ApiErrorCodes.AUTH);
      expect(error.status).toBe(401);
      expect(error.name).toBe('AuthenticationError');
    });

    it('should create error with custom message', () => {
      const error = new AuthenticationError('User not found');

      expect(error.message).toBe('User not found');
      expect(error.code).toBe(ApiErrorCodes.AUTH);
      expect(error.status).toBe(401);
      expect(error.name).toBe('AuthenticationError');
    });

    it('should create error with empty message', () => {
      const error = new AuthenticationError('');

      expect(error.message).toBe('');
      expect(error.code).toBe(ApiErrorCodes.AUTH);
      expect(error.status).toBe(401);
    });

    it('should always have status 401', () => {
      const error1 = new AuthenticationError();
      const error2 = new AuthenticationError('Custom message');

      expect(error1.status).toBe(401);
      expect(error2.status).toBe(401);
    });

    it('should always have AUTH error code', () => {
      const error1 = new AuthenticationError();
      const error2 = new AuthenticationError('Custom message');

      expect(error1.code).toBe('AUTHENTICATION_ERROR');
      expect(error2.code).toBe('AUTHENTICATION_ERROR');
    });
  });

  describe('properties', () => {
    it('should have correct error code', () => {
      const error = new AuthenticationError();

      expect(error.code).toBe('AUTHENTICATION_ERROR');
    });

    it('should expose its specific error name', () => {
      const error = new AuthenticationError();

      expect(error.name).toBe('AuthenticationError');
    });

    it('should have code property set correctly', () => {
      const error = new AuthenticationError();

      expect(error.code).toBe(ApiErrorCodes.AUTH);
      // TypeScript enforces readonly at compile-time, not runtime
    });

    it('should have status property set correctly', () => {
      const error = new AuthenticationError();

      expect(error.status).toBe(401);
      // TypeScript enforces readonly at compile-time, not runtime
    });

    it('should not have cause property by default', () => {
      const error = new AuthenticationError();

      expect(error.cause).toBeUndefined();
    });
  });

  describe('stack trace', () => {
    it('should have stack trace', () => {
      const error = new AuthenticationError();

      expect(error.stack).toBeDefined();
      expect(typeof error.stack).toBe('string');
    });

    it('should pass the concrete subclass to captureStackTrace', () => {
      const originalCapture = Error.captureStackTrace;
      const captureStackTraceSpy = jest.fn();

      Error.captureStackTrace = captureStackTraceSpy as typeof Error.captureStackTrace;

      try {
        const error = new AuthenticationError();

        expect(captureStackTraceSpy).toHaveBeenCalledWith(error, AuthenticationError);
      } finally {
        Error.captureStackTrace = originalCapture;
      }
    });

    it('should include error message in stack', () => {
      const error = new AuthenticationError('Custom auth error');

      expect(error.stack).toContain('Custom auth error');
    });

    it('should omit AuthenticationError constructor frames from stack', () => {
      const error = new AuthenticationError();
      const frames = (error.stack ?? '').split('\n').slice(1).join('\n');

      expect(frames).not.toMatch(/at new AuthenticationError\b/);
    });
  });
});
