import ApiError from '@/platform/lib/api-errors/api-error';
import { ApiErrorCodes } from '@/platform/lib/api-errors/api-error-codes';
import AuthenticationError from '@/platform/lib/api-errors/authentication-error';
import ConflictError from '@/platform/lib/api-errors/conflict-error';
import ValidationError from '@/platform/lib/api-errors/validation-error';
import { assertInstanceOf } from '@tests/utils/assert-result';

type ApiErrorSubclass = typeof AuthenticationError | typeof ConflictError | typeof ValidationError;

type SubclassContract = {
  className: string;
  ErrorClass: ApiErrorSubclass;
  create: (message?: string) => ApiError;
  code: string;
  status: number;
  scenarios: readonly string[];
};

const SUBCLASSES: readonly SubclassContract[] = [
  {
    className: 'AuthenticationError',
    ErrorClass: AuthenticationError,
    create: (message) => new AuthenticationError(message),
    code: ApiErrorCodes.AUTH,
    status: 401,
    scenarios: [
      'Invalid email or password',
      'Token has expired',
      'No credentials provided',
      'Session timed out',
      'User does not exist',
      'Account is locked due to multiple failed login attempts',
    ],
  },
  {
    className: 'ConflictError',
    ErrorClass: ConflictError,
    create: (message) => new ConflictError(message),
    code: ApiErrorCodes.CONFLICT,
    status: 409,
    scenarios: [
      'Email address is already registered',
      'Username is already taken',
      'A resource with this ID already exists',
      'Resource has been modified by another user',
      'Version conflict detected',
      'Unique constraint violation: duplicate key',
      'Duplicate entry for key "unique_email_index"',
    ],
  },
  {
    className: 'ValidationError',
    ErrorClass: ValidationError,
    create: (message) => new ValidationError(message === undefined ? {} : { message }),
    code: ApiErrorCodes.VALIDATION,
    status: 400,
    scenarios: ['Email is required', 'Password is too short'],
  },
];

describe.each(SUBCLASSES)(
  '$className',
  ({ className, ErrorClass, create, code, status, scenarios }) => {
    describe('inheritance', () => {
      it('should extend ApiError', () => {
        expect(create() instanceof ApiError).toBe(true);
      });

      it('should be instance of Error', () => {
        expect(create() instanceof Error).toBe(true);
      });

      it(`should be instance of ${className}`, () => {
        expect(create() instanceof ErrorClass).toBe(true);
      });

      it('should have correct prototype chain', () => {
        const error = create();

        expect(Object.getPrototypeOf(error)).toBe(ErrorClass.prototype);
        expect(Object.getPrototypeOf(ErrorClass.prototype)).toBe(ApiError.prototype);
      });
    });

    describe('throw and catch', () => {
      it('should be catchable as Error', () => {
        expect(() => {
          throw create();
        }).toThrow(Error);
      });

      it('should be catchable as ApiError', () => {
        expect(() => {
          throw create();
        }).toThrow(ApiError);
      });

      it(`should be catchable as ${className}`, () => {
        expect(() => {
          throw create();
        }).toThrow(ErrorClass);
      });

      it('should preserve error details when caught', () => {
        let thrown: unknown;

        try {
          throw create('Request rejected');
        } catch (error) {
          thrown = error;
        }

        assertInstanceOf(thrown, ErrorClass);
        expect(thrown.message).toBe('Request rejected');
        expect(thrown.status).toBe(status);
        expect(thrown.code).toBe(code);
      });

      it('should work with Promise.reject', async () => {
        await expect(Promise.reject(create('Request rejected'))).rejects.toThrow(ErrorClass);
      });
    });

    describe('messages', () => {
      it.each(scenarios)('should keep the domain message "%s"', (message) => {
        const error = create(message);

        expect(error.message).toBe(message);
        expect(error.status).toBe(status);
        expect(error.code).toBe(code);
      });

      it.each([
        ['a very long message', 'A'.repeat(10000)],
        ['special characters', 'Request failed: @#$%^&*()!'],
        ['Unicode characters', 'Помилка запиту: дані не прийнято'],
        ['newlines', 'Request failed\nPlease try again\nContact support if the issue persists'],
        ['quotes', 'Request failed: "invalid token"'],
        ['escape sequences', 'Error:\t\n\r\b\f'],
        ['HTML entities', 'Error: &lt;token&gt; is invalid'],
        ['JSON', '{"error": "invalid_token", "description": "Token expired"}'],
        ['a URL', 'Redirect to https://example.com/login for authentication'],
      ])('should keep a message with %s', (_label, message) => {
        expect(create(message).message).toBe(message);
      });
    });

    describe('comparison with other errors', () => {
      it('should be distinguishable from ApiError', () => {
        const apiError = new ApiError({ message: 'Test', code: 'CODE' });

        expect(create() instanceof ErrorClass).toBe(true);
        expect(apiError instanceof ErrorClass).toBe(false);
      });

      it('should be distinguishable from standard Error', () => {
        expect(new Error('Test') instanceof ErrorClass).toBe(false);
      });

      it('should have a distinct name from ApiError', () => {
        const apiError = new ApiError({ message: 'Test', code: 'CODE' });

        expect(create().name).toBe(className);
        expect(apiError.name).toBe('ApiError');
      });

      it(`should default to HTTP status ${status}`, () => {
        expect(create().status).toBe(status);
      });
    });

    describe('serialization', () => {
      it('should be serializable to JSON', () => {
        expect(JSON.stringify(create('Serialized error'))).toBeDefined();
      });

      it('should include custom properties in JSON serialization', () => {
        const parsed = JSON.parse(JSON.stringify(create('Custom message')));

        expect(parsed.code).toBe(code);
        expect(parsed.status).toBe(status);
      });

      it('should serialize correctly with default message', () => {
        const parsed = JSON.parse(JSON.stringify(create()));

        expect(parsed.code).toBe(code);
        expect(parsed.status).toBe(status);
      });
    });
  }
);
