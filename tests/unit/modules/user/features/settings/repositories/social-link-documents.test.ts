import { print } from 'graphql';

import {
  SocialIdentitiesDocument as LIST,
  UnlinkSocialIdentityUserDocument as UNLINK,
} from '@/api/generated/graphql';

const compact = (document: Parameters<typeof print>[0]): string =>
  print(document).replace(/\s+/g, ' ').trim();

describe('social link GraphQL documents', () => {
  it('selects exactly the provider of each linked identity', () => {
    expect(compact(LIST)).toBe(
      'query SocialIdentities($first: Int) ' +
        '{ socialIdentities(first: $first) { edges { node { provider } } } }'
    );
  });

  it('selects exactly success from unlink', () => {
    expect(compact(UNLINK)).toBe(
      'mutation UnlinkSocialIdentityUser($input: unlinkSocialIdentityUserInput!) ' +
        '{ unlinkSocialIdentityUser(input: $input) { user { success } } }'
    );
  });
});
