import { v4 as uuidv4 } from 'uuid';

import UserServiceGraphQLClient from '@/modules/user/lib/graphql/user-service-graphql-client';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import type { UserServiceGraphQLResponse } from '@/modules/user/types/lib/user-service-graphql';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';
import authSessionProvider from '@auth/stores/auth-session-provider';
import EmailTokenTransformer from '@auth/transformers/email-token-transformer';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenMutation } from '@auth/types/email-token/email-token-mutation';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import { ApiError } from '@vilnacrm/platform-module/api-errors';
import observabilityCore from '@vilnacrm/platform-module/observability';
import correlationIdProvider from '@vilnacrm/platform-module/observability/correlation-id-provider';

const MUTATIONS: Readonly<Record<EmailTokenAction, EmailTokenMutation>> = {
  confirm_email: {
    operationName: 'ConfirmUser',
    query: `mutation ConfirmUser($input: confirmUserInput!) {
  confirmUser(input: $input) {
    clientMutationId
  }
}`,
  },
  confirm_email_change: {
    operationName: 'ConfirmEmailChangeUser',
    query: `mutation ConfirmEmailChangeUser($input: confirmEmailChangeUserInput!) {
  confirmEmailChangeUser(input: $input) {
    clientMutationId
  }
}`,
  },
  cancel_email_change: {
    operationName: 'CancelEmailChangeUser',
    query: `mutation CancelEmailChangeUser($input: cancelEmailChangeUserInput!) {
  cancelEmailChangeUser(input: $input) {
    clientMutationId
  }
}`,
  },
};

export class EmailTokenRedeemHandler {
  constructor(
    private readonly client = new UserServiceGraphQLClient(),
    private readonly failures = new UserServiceErrorTransformer(new FieldViolationParser()),
    private readonly transformer = new EmailTokenTransformer()
  ) {}

  public async redeem(action: EmailTokenAction, token: string): Promise<EmailTokenOutcome> {
    const requestId = correlationIdProvider.next();
    const session = authSessionProvider.token();
    const failure = await this.attempt(action, token, requestId);
    if (failure === null) return this.redeemed(action, session);
    this.capture(failure, action, requestId);

    return this.transformer.fromFailure(failure);
  }

  private async attempt(
    action: EmailTokenAction,
    token: string,
    requestId: string
  ): Promise<UserServiceFailure | null> {
    try {
      return this.failureOf(
        await this.client.send({ body: this.bodyOf(action, token), token: null, requestId })
      );
    } catch (error) {
      return this.failures.normalize({ networkError: error });
    }
  }

  private failureOf({ status, text }: UserServiceGraphQLResponse): UserServiceFailure | null {
    const errors = status < 300 ? this.graphQLErrorsOf(text) : null;
    if (errors === null) return this.failures.normalize({ networkError: { statusCode: status } });

    return errors.length > 0 ? this.failures.normalize({ graphQLErrors: errors }) : null;
  }

  private graphQLErrorsOf(text: string): readonly unknown[] | null {
    try {
      const { errors } = Object(JSON.parse(text)) as { errors?: unknown };

      return Array.isArray(errors) ? errors : [];
    } catch {
      return null;
    }
  }

  private redeemed(action: EmailTokenAction, session: string | null): EmailTokenOutcome {
    if (action === 'confirm_email_change' && session !== null && this.holds(session)) {
      authSessionProvider.signOut();
    }

    return this.transformer.toRedeemedOutcome();
  }

  private holds(session: string): boolean {
    return authSessionProvider.token() === session;
  }

  private bodyOf(action: EmailTokenAction, token: string): string {
    const { operationName, query } = MUTATIONS[action];

    return JSON.stringify({
      operationName,
      variables: { input: { token, clientMutationId: uuidv4() } },
      query,
    });
  }

  private capture(failure: UserServiceFailure, action: EmailTokenAction, requestId: string): void {
    observabilityCore.captureError(
      new ApiError({
        message: `${MUTATIONS[action].operationName} failed`,
        code: failure.reason,
        status: failure.status ?? undefined,
      }),
      { source: 'auth:email-token', stage: action, [correlationIdProvider.header]: requestId }
    );
  }
}

const emailTokenRedeemHandler = new EmailTokenRedeemHandler();

export default emailTokenRedeemHandler;
