import { inject, injectable } from 'tsyringe';

import OBSERVABILITY_TOKENS from '../../observability/tokens';
import type { ErrorCode } from '../../types/error-handling/error-codes';
import type { ErrorLogger, UiError } from '../../types/error-handling/error-handler';
import type ParsedError from '../../types/error-parsing/parsed-error';
import type { ObservabilityService } from '../../types/observability/observability';

import { ERROR_CODES } from './error-codes';

const errorMap: Record<ErrorCode, UiError> = {
  [ERROR_CODES.AUTH_INVALID]: {
    displayMessage: 'Invalid credentials',
    retryable: false,
  },
  [ERROR_CODES.HTTP_401]: {
    displayMessage: 'Unauthorized',
    retryable: false,
  },
  [ERROR_CODES.HTTP_500]: {
    displayMessage: 'Internal server error',
    retryable: false,
  },
  [ERROR_CODES.JS_ERROR]: { displayMessage: 'JavaScript error occurred', retryable: false },
  [ERROR_CODES.UNKNOWN_ERROR]: { displayMessage: 'An unknown error occurred', retryable: false },
  AUTHENTICATION_ERROR: {
    displayMessage: 'Invalid credentials',
    retryable: false,
  },
  VALIDATION_ERROR: {
    displayMessage: 'Invalid data provided',
    retryable: false,
  },
  CONFLICT_ERROR: {
    displayMessage: 'Resource already exists',
    retryable: false,
  },
  SERVER_ERROR: {
    displayMessage: 'Internal server error',
    retryable: true,
  },
  SERVICE_UNAVAILABLE_ERROR: {
    displayMessage: 'Service unavailable. Please try again later.',
    retryable: true,
  },
  NETWORK_ERROR: {
    displayMessage: 'Network error. Please check your connection.',
    retryable: true,
  },
  FORBIDDEN: {
    displayMessage: 'Access forbidden',
    retryable: false,
  },
  NOT_FOUND: {
    displayMessage: 'Resource not found',
    retryable: false,
  },
  TIMEOUT: {
    displayMessage: 'Request timed out',
    retryable: true,
  },
  RATE_LIMITED: {
    displayMessage: 'Too many requests. Please slow down.',
    retryable: true,
  },
  CANCELLED: {
    displayMessage: 'Request was cancelled',
    retryable: false,
  },
};

@injectable()
export class ErrorHandler {
  private logger: ErrorLogger = console;

  constructor(
    @inject(OBSERVABILITY_TOKENS.ObservabilityService)
    private readonly observability: ObservabilityService
  ) {}

  public setLogger(logger?: ErrorLogger): void {
    this.logger = logger ?? console;
  }

  public handleAuthError(error: ParsedError): UiError {
    return (
      errorMap[error.code as ErrorCode] ?? {
        displayMessage: 'Something went wrong. Please try again.',
        retryable: false,
      }
    );
  }

  public handle(error: unknown): void {
    this.logger.error('[ErrorHandler]', error);
    this.observability.captureError(error);
  }
}
