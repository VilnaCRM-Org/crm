import ApiError from './api-error';
import { ApiErrorCodes } from './api-error-codes';

export default class ConflictError extends ApiError {
  public readonly field: string | undefined;

  constructor(message = 'Resource already exists', field?: string) {
    super({ message, code: ApiErrorCodes.CONFLICT, status: 409 });
    this.name = 'ConflictError';
    this.field = field;
  }
}
