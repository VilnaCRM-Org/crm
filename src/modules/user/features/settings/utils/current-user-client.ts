import UserServiceGraphQLClient from '@/modules/user/lib/graphql/user-service-graphql-client';

import type {
  CurrentUserRequest,
  CurrentUserResponse,
} from '../types/current-user/current-user-read';

const CURRENT_USER_QUERY = `query CurrentUser {
  meUser {
    id
    email
    initials
    confirmed
    twoFactorEnabled
    hasPassword
    pendingEmail
    avatarUrl
  }
}`;

const CURRENT_USER_BODY = JSON.stringify({
  operationName: 'CurrentUser',
  variables: {},
  query: CURRENT_USER_QUERY,
});

export default class CurrentUserClient {
  private readonly transport = new UserServiceGraphQLClient();

  public send({ token, requestId, signal }: CurrentUserRequest): Promise<CurrentUserResponse> {
    return this.transport.send({ body: CURRENT_USER_BODY, token, requestId, signal });
  }
}
