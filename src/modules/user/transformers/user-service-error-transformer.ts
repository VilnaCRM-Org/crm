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

import {
  CODE_REASONS,
  FORBIDDEN_REASONS,
  STATUS_REASONS,
  VALIDATION_FAILED,
  VIOLATION_SETS,
} from './error-codes';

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
