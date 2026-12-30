import {
  buildAccessToken,
  buildClientMutationId,
  buildGraphqlUser,
  buildToken,
} from '@tests/builders';
import { PROFILE_NODE } from '@tests/e2e/modules/user/features/settings/utils/profile-stub';

import type { GatewayRequest, Upstream, UpstreamAnswer } from './gateway-mock';

export interface UserServiceStub {
  readonly upstream: Upstream;
  /** Answers the operation, or the path of a REST call, like this from now on. */
  readonly answer: (target: string, answer: UpstreamAnswer) => void;
}

const data = (payload: unknown): UpstreamAnswer => ({ status: 200, body: { data: payload } });

/** What user-service answers to a bearer token it does not accept. */
export const INVALID_TOKEN: UpstreamAnswer = {
  status: 401,
  contentType: 'application/problem+json',
  body: { type: 'about:blank', title: 'Unauthorized', status: 401 },
};

/** What user-service answers to a REST call that the account may not make. */
export const REST_ACCESS_DENIED: UpstreamAnswer = {
  status: 403,
  contentType: 'application/problem+json',
  body: { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Access Denied.' },
};

/** What user-service answers to an operation that the account may not run. */
export const ACCESS_DENIED: UpstreamAnswer = {
  status: 200,
  body: {
    data: null,
    errors: [{ message: 'Access Denied.', extensions: { code: 'FORBIDDEN', status: 403 } }],
  },
};

const session = (): UpstreamAnswer =>
  data({
    signInUser: {
      user: {
        success: true,
        twoFactorEnabled: false,
        accessToken: buildAccessToken(),
        refreshToken: buildToken(),
        pendingSessionId: null,
      },
    },
  });

const created = ({ body }: GatewayRequest): UpstreamAnswer => {
  const input = body.variables?.input ?? {};
  return data({
    createUser: {
      user: buildGraphqlUser({ email: String(input.email), initials: String(input.initials) }),
      clientMutationId: input.clientMutationId ?? null,
    },
  });
};

const updated = ({ body }: GatewayRequest): UpstreamAnswer =>
  data({
    updateUser: { user: { ...PROFILE_NODE, initials: String(body.variables?.input?.initials) } },
  });

const OPERATIONS: Readonly<Record<string, Upstream>> = {
  CreateUser: created,
  ConfirmUser: () => data({ confirmUser: { clientMutationId: buildClientMutationId() } }),
  SignInUser: session,
  CurrentUser: () => data({ meUser: PROFILE_NODE }),
  UpdateUser: updated,
  RemoveAvatarUser: () =>
    data({ removeAvatarUser: { user: { id: PROFILE_NODE.id, avatarUrl: null } } }),
  SocialIdentities: () => data({ socialIdentities: { edges: [] } }),
};

const UNKNOWN: UpstreamAnswer = { status: 500, body: undefined };

/** user-service v2.9.2 behind the gateway mock, for a new account that signs in. */
export function stubUserService(): UserServiceStub {
  const answers = new Map<string, UpstreamAnswer>([
    ['/api/signout', { status: 204, body: undefined }],
  ]);

  return {
    upstream: (request): UpstreamAnswer => {
      const target = request.operation ?? request.path;
      return answers.get(target) ?? OPERATIONS[target]?.(request) ?? UNKNOWN;
    },
    answer: (target, answer): void => {
      answers.set(target, answer);
    },
  };
}
