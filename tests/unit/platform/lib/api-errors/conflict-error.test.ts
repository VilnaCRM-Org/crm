import { ApiErrorCodes } from '@/platform/lib/api-errors/api-error-codes';
import ConflictError from '@/platform/lib/api-errors/conflict-error';
import apiErrorGuard from '@/platform/lib/api-errors/is-api-error';

describe('ConflictError', () => {
  describe('constructor', () => {
    it('should create error with default message', () => {
      const error = new ConflictError();

      expect(error.message).toBe('Resource already exists');
      expect(error.code).toBe(ApiErrorCodes.CONFLICT);
      expect(error.status).toBe(409);
      expect(error.name).toBe('ConflictError');
    });

    it('should create error with custom message', () => {
      const error = new ConflictError('Email already registered');

      expect(error.message).toBe('Email already registered');
      expect(error.code).toBe(ApiErrorCodes.CONFLICT);
      expect(error.status).toBe(409);
      expect(error.name).toBe('ConflictError');
    });

    it('names no conflicting field unless one is given', () => {
      expect(new ConflictError().field).toBeUndefined();
      expect(new ConflictError('Email already registered').field).toBeUndefined();
    });

    it('carries the conflicting field it is given', () => {
      const error = new ConflictError('Email already registered', 'email');

      expect(error.field).toBe('email');
      expect(error.message).toBe('Email already registered');
      expect(error.status).toBe(409);
    });

    it('should create error with empty message', () => {
      const error = new ConflictError('');

      expect(error.message).toBe('');
      expect(error.code).toBe(ApiErrorCodes.CONFLICT);
      expect(error.status).toBe(409);
    });

    it('should always have status 409', () => {
      const error1 = new ConflictError();
      const error2 = new ConflictError('Custom message');

      expect(error1.status).toBe(409);
      expect(error2.status).toBe(409);
    });

    it('should always have CONFLICT error code', () => {
      const error1 = new ConflictError();
      const error2 = new ConflictError('Custom message');

      expect(error1.code).toBe('CONFLICT_ERROR');
      expect(error2.code).toBe('CONFLICT_ERROR');
    });
  });

  describe('properties', () => {
    it('should have correct error code', () => {
      const error = new ConflictError();

      expect(error.code).toBe('CONFLICT_ERROR');
    });

    it('should expose its specific error name', () => {
      const error = new ConflictError();

      expect(error.name).toBe('ConflictError');
    });

    it('should have code property set correctly', () => {
      const error = new ConflictError();

      expect(error.code).toBe(ApiErrorCodes.CONFLICT);
      // TypeScript enforces readonly at compile-time, not runtime
    });

    it('should have status property set correctly', () => {
      const error = new ConflictError();

      expect(error.status).toBe(409);
      // TypeScript enforces readonly at compile-time, not runtime
    });

    it('should not have cause property by default', () => {
      const error = new ConflictError();

      expect(error.cause).toBeUndefined();
    });

    it('returns true from isAPIError for a ConflictError', () => {
      expect(apiErrorGuard.is(new ConflictError())).toBe(true);
    });

    it('returns false from isAPIError for a plain Error', () => {
      expect(apiErrorGuard.is(new Error('plain error'))).toBe(false);
    });
  });

  describe('stack trace', () => {
    it('should have stack trace', () => {
      const error = new ConflictError();

      expect(error.stack).toBeDefined();
      expect(typeof error.stack).toBe('string');
    });

    it('should include error message in stack', () => {
      const error = new ConflictError('Custom conflict error');

      expect(error.stack).toContain('Custom conflict error');
    });

    it('should omit ConflictError constructor frames from stack', () => {
      const error = new ConflictError();
      const frames = (error.stack ?? '').split('\n').slice(1).join('\n');

      expect(frames).not.toMatch(/at new ConflictError\b/);
    });
  });

  describe('comparison with similar errors', () => {
    it('should have different status than ValidationError', () => {
      const conflictError = new ConflictError();

      expect(conflictError.status).toBe(409);
      // ValidationError typically uses 400 or 422
    });

    it('should have different code than other ApiError types', () => {
      const error = new ConflictError();

      expect(error.code).toBe('CONFLICT_ERROR');
      expect(error.code).not.toBe('VALIDATION_ERROR');
      expect(error.code).not.toBe('AUTHENTICATION_ERROR');
    });
  });
});
