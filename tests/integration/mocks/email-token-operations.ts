import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';

import server, { userServiceGraphql } from './server';

export interface AnsweredEmailTokenOperation {
  readonly variables: Readonly<Record<string, unknown>>;
}

const EMAIL_TOKEN_OPERATIONS: Readonly<Record<EmailTokenAction, string>> = {
  confirm_email: 'ConfirmUser',
  confirm_email_change: 'ConfirmEmailChangeUser',
  cancel_email_change: 'CancelEmailChangeUser',
};

export const answerEmailTokenOperation = (
  action: EmailTokenAction,
  respond: () => Response
): AnsweredEmailTokenOperation[] => {
  const answered: AnsweredEmailTokenOperation[] = [];
  server.use(
    userServiceGraphql.mutation(EMAIL_TOKEN_OPERATIONS[action], ({ variables }) => {
      answered.push({ variables });
      return respond();
    })
  );
  return answered;
};
