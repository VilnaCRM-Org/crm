import { print } from 'graphql';

import CURRENT from '@/modules/user/features/settings/repositories/current-user-query';
import RESEND from '@/modules/user/features/settings/repositories/resend-email-to-user-mutation';
import UPDATE from '@/modules/user/features/settings/repositories/update-user-mutation';

const USER_FIELDS =
  'id email initials confirmed twoFactorEnabled hasPassword pendingEmail avatarUrl';

const compact = (document: Parameters<typeof print>[0]): string =>
  print(document).replace(/\s+/g, ' ').trim();

describe('settings GraphQL documents', () => {
  it('selects exactly the current user fields through meUser', () => {
    expect(compact(CURRENT)).toBe(`query CurrentUser { meUser { ${USER_FIELDS} } }`);
  });

  it('selects exactly the same user fields in the update payload and no clientMutationId', () => {
    expect(compact(UPDATE)).toBe(
      'mutation UpdateUser($input: updateUserInput!) ' +
        `{ updateUser(input: $input) { user { ${USER_FIELDS} } } }`
    );
  });

  it('selects exactly the id and confirmed flag of the resend payload', () => {
    expect(compact(RESEND)).toBe(
      'mutation ResendEmailToUser($input: resendEmailToUserInput!) ' +
        '{ resendEmailToUser(input: $input) { user { id confirmed } } }'
    );
  });

  it.each([
    ['CurrentUser', CURRENT],
    ['UpdateUser', UPDATE],
    ['ResendEmailToUser', RESEND],
  ])('never selects clientMutationId in %s', (_name, document) => {
    expect(compact(document)).not.toContain('clientMutationId');
  });
});
