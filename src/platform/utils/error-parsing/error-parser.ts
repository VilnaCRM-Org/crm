import { injectable } from 'tsyringe';

import ApiError from '../../lib/api-errors/api-error';
import type { Matcher } from '../../types/error-parsing/error-parser';
import type ParsedError from '../../types/error-parsing/parsed-error';

const UNKNOWN_ERROR: Omit<ParsedError, 'cause'> = {
  code: 'UNKNOWN_ERROR',
  message: 'An unknown error occurred',
};

@injectable()
export default class ErrorParser {
  private readonly matchers: Matcher[];

  constructor() {
    this.matchers = [
      {
        match: (error): boolean => typeof Response !== 'undefined' && error instanceof Response,
        parse: (error): ParsedError => {
          const response = error as Response;
          return {
            code: `HTTP_${response.status}`,
            message: `HTTP error ${response.status}`,
            cause: response,
          };
        },
      },
      {
        match: (error): boolean => error instanceof ApiError,
        parse: (error): ParsedError => {
          const apiError = error as ApiError;
          return { code: apiError.code, message: apiError.message, cause: apiError };
        },
      },
      {
        match: (error): boolean => error instanceof Error,
        parse: (error): ParsedError => {
          const jsError = error as Error;
          return { code: 'JS_ERROR', message: jsError.message, cause: jsError };
        },
      },
    ];
  }

  public parseHttpError(error: unknown): ParsedError {
    return this.parse(error);
  }

  private parse(error: unknown): ParsedError {
    const matched = this.matchers.find((matcher) => matcher.match(error));
    return matched ? matched.parse(error) : { ...UNKNOWN_ERROR, cause: error };
  }
}
