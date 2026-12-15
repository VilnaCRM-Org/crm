import type { ERROR_CODES } from '../../lib/error-handling/error-codes';

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
