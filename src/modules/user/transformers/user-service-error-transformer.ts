import type { ApolloError } from '@apollo/client';
import type { NetworkError } from '@apollo/client/errors';
import type { GraphQLFormattedError } from 'graphql';
import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import type {
  FieldViolationSet,
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';

const STATUS_REASONS = new Map<number, UserServiceFailureReason>([
  [0, 'network'],
  [401, 'unauthenticated'],
  [422, 'violation'],
  [423, 'locked'],
  [429, 'rate_limited'],
]);

const CODE_REASONS = new Map<string, UserServiceFailureReason>([
  ['INVALID_PASSWORD', 'invalid_password'],
  ['TWO_FACTOR_CODE_INVALID', 'invalid_code'],
  ['TWO_FACTOR_SESSION_EXPIRED', 'expired_session'],
  ['TWO_FACTOR_SETUP_NOT_INITIATED', 'setup_not_initiated'],
  ['TWO_FACTOR_ALREADY_ENABLED', 'already_enabled'],
  ['TWO_FACTOR_NOT_ENABLED', 'not_enabled'],
  ['REAUTHENTICATION_REQUIRED', 'reauth_required'],
  ['CONFIRMATION_RESEND_TOO_SOON', 'rate_limited'],
  ['PASSWORD_RESET_RATE_LIMITED', 'rate_limited'],
  ['TOO_MANY_REQUESTS', 'rate_limited'],
  ['PASSWORD_RESET_TOKEN_NOT_FOUND', 'invalid_reset_token'],
  ['PASSWORD_RESET_TOKEN_EXPIRED', 'invalid_reset_token'],
  ['PASSWORD_RESET_TOKEN_ALREADY_USED', 'invalid_reset_token'],
  ['PASSWORD_RESET_TOKEN_MISMATCH', 'invalid_reset_token'],
  ['PASSWORD_ALREADY_SET', 'password_already_set'],
  ['EMAIL_CHANGE_TOKEN_NOT_FOUND', 'email_change_token_not_found'],
  ['EMAIL_CHANGE_TOKEN_EXPIRED', 'email_change_token_expired'],
  ['CONFIRMATION_TOKEN_NOT_FOUND', 'confirmation_token_not_found'],
  ['INVALID_AVATAR', 'invalid_avatar'],
]);

const FORBIDDEN_REASONS = new Map<string, UserServiceFailureReason>([
  ['FORBIDDEN Access Denied.', 'access_denied'],
  ['FORBIDDEN Two-factor code required.', 'two_factor_required'],
]);

const VALIDATION_FAILED = 'VALIDATION_FAILED';

const TAKEN_EMAIL: FieldViolationSet = {
  items: [{ path: 'email', reason: 'taken' }],
  complete: true,
};

const VIOLATION_SETS = new Map<string, FieldViolationSet>([
  ['EMAIL_ALREADY_REGISTERED', TAKEN_EMAIL],
]);

const NO_VIOLATIONS: FieldViolationSet = { items: [], complete: true };

@injectable()
export default class UserServiceErrorTransformer {
  constructor(
    @inject(AUTH_TOKENS.FieldViolationParser)
    private readonly violations: FieldViolationParser
  ) {}

  public normalize(error: unknown, signal?: AbortSignal): UserServiceFailure {
    const { networkError, graphQLErrors } = (error ?? {}) as Partial<ApolloError>;
    if (signal?.aborted || this.isAbortError(error) || this.isAbortError(networkError)) {
      return this.failure('aborted', null, NO_VIOLATIONS);
    }
    if (networkError) return this.fromStatus(this.statusOf(networkError));
    return this.fromGraphQLError(this.primaryError(graphQLErrors ?? []));
  }

  private primaryError(
    graphQLErrors: readonly GraphQLFormattedError[]
  ): GraphQLFormattedError | undefined {
    const tokenError = graphQLErrors.find((graphQLError) =>
      this.violations
        .parse(graphQLError.extensions)
        .items.some((violation) => violation.path === 'token')
    );
    return tokenError ?? graphQLErrors[0];
  }

  private fromGraphQLError(graphQLError: GraphQLFormattedError | undefined): UserServiceFailure {
    if (!graphQLError) return this.failure('unknown', null, NO_VIOLATIONS);
    const extensionStatus = graphQLError.extensions?.status;
    const status = typeof extensionStatus === 'number' ? extensionStatus : null;
    const code = String(graphQLError.extensions?.code);
    const violations =
      code === VALIDATION_FAILED
        ? this.violations.parse(graphQLError.extensions)
        : VIOLATION_SETS.get(code);
    if (violations) return this.failure('violation', status, violations);
    return this.fromCode(code, graphQLError.message, status);
  }

  private fromCode(code: string, message: string, status: number | null): UserServiceFailure {
    const reason = CODE_REASONS.get(code) ?? FORBIDDEN_REASONS.get(`${code} ${message}`);
    if (reason !== undefined) return this.failure(reason, status, NO_VIOLATIONS);
    return status === null ? this.failure('unknown', null, NO_VIOLATIONS) : this.fromStatus(status);
  }

  private fromStatus(status: number | null): UserServiceFailure {
    if (status === null) return this.failure('network', null, NO_VIOLATIONS);
    const isServer = status >= 500 && status <= 599;
    return this.failure(
      isServer ? 'server' : (STATUS_REASONS.get(status) ?? 'unknown'),
      status,
      NO_VIOLATIONS
    );
  }

  private statusOf(networkError: NonNullable<NetworkError>): number | null {
    if ('statusCode' in networkError && typeof networkError.statusCode === 'number') {
      return networkError.statusCode;
    }
    if ('status' in networkError && typeof networkError.status === 'number') {
      return networkError.status;
    }
    return null;
  }

  private isAbortError(value: unknown): boolean {
    return (value as { name?: unknown } | null | undefined)?.name === 'AbortError';
  }

  private failure(
    reason: UserServiceFailureReason,
    status: number | null,
    violations: FieldViolationSet
  ): UserServiceFailure {
    return { reason, status, violations };
  }
}
