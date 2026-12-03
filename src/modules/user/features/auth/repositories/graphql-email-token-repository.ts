import type { ApolloClient, NormalizedCacheObject, TypedDocumentNode } from '@apollo/client';
import { inject, injectable } from 'tsyringe';
import { v4 as uuidv4 } from 'uuid';

import type { ConfirmUserMutationVariables } from '@/api/generated/graphql';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import OBSERVABILITY_TOKENS from '@/services/observability/tokens';
import type UnseenFailureReporter from '@/services/observability/unseen-failure-reporter';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';

import CANCEL_EMAIL_CHANGE_USER from './cancel-email-change-user-mutation';
import CONFIRM_EMAIL_CHANGE_USER from './confirm-email-change-user-mutation';
import CONFIRM_USER from './confirm-user-mutation';

const DOCUMENTS: Readonly<
  Record<EmailTokenAction, TypedDocumentNode<unknown, ConfirmUserMutationVariables>>
> = {
  confirm_email: CONFIRM_USER,
  confirm_email_change: CONFIRM_EMAIL_CHANGE_USER,
  cancel_email_change: CANCEL_EMAIL_CHANGE_USER,
};

@injectable()
export default class GraphQLEmailTokenRepository {
  constructor(
    @inject(AUTH_TOKENS.ApolloClient)
    private readonly apolloClient: ApolloClient<NormalizedCacheObject>,
    @inject(OBSERVABILITY_TOKENS.UnseenFailureReporter)
    private readonly unseenFailures: UnseenFailureReporter
  ) {}

  public async redeem(action: EmailTokenAction, token: string): Promise<void> {
    try {
      await this.apolloClient.mutate<unknown, ConfirmUserMutationVariables>({
        mutation: DOCUMENTS[action],
        variables: { input: { token, clientMutationId: uuidv4() } },
        fetchPolicy: 'no-cache',
      });
    } catch (caught) {
      this.unseenFailures.report(caught, { source: 'auth:email-token', stage: action });
      throw caught;
    }
  }
}
