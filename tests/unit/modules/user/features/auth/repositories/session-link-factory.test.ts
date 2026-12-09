import { ApolloLink, Observable, execute, gql } from '@apollo/client';

import type { SandboxDemoSessionProvider } from '@/config/env/sandbox-demo-session-provider';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import SessionLinkFactory from '@auth/repositories/session-link-factory';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import type { AuthState } from '@auth/types/auth-store';
import { buildToken } from '@tests/builders';
import type { SessionRejection } from '@vilnacrm/crm-platform/routes';
import type { PlatformSession } from '@vilnacrm/crm-platform/session/types';

const operationOf = (name: string): ReturnType<typeof gql> => gql`
  query ${name} {
    field
  }
`;

interface SessionBox {
  token: string | null;
}

interface Harness {
  readonly factory: SessionLinkFactory;
  readonly link: ApolloLink;
  readonly end: jest.Mock;
  readonly signOut: jest.Mock;
  readonly setState: jest.Mock;
  readonly rejected: jest.Mock<Promise<SessionRejection>, [string | null]>;
  readonly signedOut: AuthState;
  readonly headers: Array<Record<string, string> | undefined>;
}

const harness = (session: SessionBox, terminal: ApolloLink | null = null): Harness => {
  const end = jest.fn();
  const signOut = jest.fn();
  const setState = jest.fn();
  const signedOut: AuthState = { ...CLEARED_AUTH_STATE, recoveryCodesRemaining: 0 };
  const sessionStore: PlatformSession = {
    token: () => session.token,
    refreshToken: () => null,
    subscribe: () => () => undefined,
    establish: jest.fn(),
    end,
    seed: jest.fn(),
  };
  const headers: Harness['headers'] = [];
  const rejected = jest
    .fn<Promise<SessionRejection>, [string | null]>()
    .mockResolvedValue('refused');
  const factory = new SessionLinkFactory({
    authStore: { setState },
    sessionStore,
    signedOut,
    sandboxDemoSession: { signOut } as unknown as SandboxDemoSessionProvider,
    errors: new UserServiceErrorTransformer(new FieldViolationParser()),
    session: { rejected },
  });
  const recorder = new ApolloLink((operation) => {
    headers.push(operation.getContext().headers as Record<string, string> | undefined);
    return Observable.of({ data: { field: 'value' } });
  });
  return {
    factory,
    link: factory.build().concat(terminal ?? recorder),
    end,
    signOut,
    setState,
    rejected,
    signedOut,
    headers,
  };
};

const send = (link: ApolloLink, name: string): Promise<unknown> =>
  new Promise((resolve) => {
    execute(link, { query: operationOf(name) }).subscribe({
      complete: () => resolve('complete'),
      error: (error: unknown) => resolve(error),
    });
  });

const unauthorizedError = (): Error =>
  Object.assign(new Error('Response not successful'), { statusCode: 401 });

const failing = (error: Error, beforeError: () => void = (): void => undefined): ApolloLink =>
  new ApolloLink(
    () =>
      new Observable((observer) => {
        beforeError();
        observer.error(error);
      })
  );

const unauthorized = failing(unauthorizedError());

const unauthorizedOnce = (headers: Harness['headers']): ApolloLink => {
  let calls = 0;
  return new ApolloLink((operation) => {
    calls += 1;
    headers.push(operation.getContext().headers as Record<string, string> | undefined);
    if (calls === 1) return new Observable((observer) => observer.error(unauthorizedError()));
    return Observable.of({ data: { field: 'value' } });
  });
};

describe('SessionLinkFactory', () => {
  it('sends the token read from the platform session as a Bearer header', async () => {
    const token = buildToken();
    const { link, headers } = harness({ token });

    await send(link, 'Profile');

    expect(headers[0]).toEqual({ Authorization: `Bearer ${token}` });
  });

  it('sends no Authorization header without a token', async () => {
    const { link, headers } = harness({ token: null });

    await send(link, 'Profile');

    expect(headers[0]).toBeUndefined();
  });

  it.each([
    'CreateUser',
    'RequestPasswordReset',
    'ConfirmPasswordReset',
    'SignInUser',
    'CompleteTwoFactorUser',
    'RefreshTokenUser',
  ])('sends %s without an Authorization header', async (name) => {
    const { link, headers } = harness({ token: buildToken() });

    await send(link, name);

    expect(headers[0]).toBeUndefined();
  });

  it('ends the session for the token it still holds, in the order logout() uses', () => {
    const token = buildToken();
    const { factory, end, signOut, setState, signedOut } = harness({ token });

    expect(factory.currentToken()).toBe(token);
    factory.endSessionFor(token);

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith('refused');
    expect(setState).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledWith(signedOut);
    expect(signOut.mock.invocationCallOrder[0]).toBeLessThan(
      end.mock.invocationCallOrder[0] as number
    );
    expect(end.mock.invocationCallOrder[0]).toBeLessThan(
      setState.mock.invocationCallOrder[0] as number
    );
  });

  it.each([
    ['a token that has since been replaced', (): string => buildToken()],
    ['no token', (): null => null],
  ])('keeps the session when asked to end it for %s', (_case, tokenOf) => {
    const { factory, end, signOut, setState, rejected } = harness({ token: buildToken() });

    factory.endSessionFor(tokenOf());

    expect(end).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
    expect(rejected).not.toHaveBeenCalled();
  });

  it('keeps the session when no session is held', () => {
    const { factory, setState } = harness({ token: null });

    expect(factory.currentToken()).toBeNull();
    factory.endSessionFor(null);

    expect(setState).not.toHaveBeenCalled();
  });

  it('hands the rejected token to the session and passes the error on when refused', async () => {
    const token = buildToken();
    const error = unauthorizedError();
    const { link, rejected, setState } = harness({ token }, failing(error));

    await expect(send(link, 'Profile')).resolves.toBe(error);

    expect(rejected).toHaveBeenCalledTimes(1);
    expect(rejected).toHaveBeenCalledWith(token);
    expect(setState).not.toHaveBeenCalled();
  });

  it('sends the operation again with the refreshed token after a 401', async () => {
    const session: SessionBox = { token: buildToken() };
    const refreshed = buildToken();
    const sent: Harness['headers'] = [];
    const { link, rejected } = harness(session, unauthorizedOnce(sent));
    rejected.mockImplementation(() => {
      session.token = refreshed;
      return Promise.resolve('refreshed');
    });

    await expect(send(link, 'Profile')).resolves.toBe('complete');

    expect(sent).toEqual([
      expect.objectContaining({ Authorization: expect.stringMatching(/^Bearer /) }),
      { Authorization: `Bearer ${refreshed}` },
    ]);
    expect(sent[0]).not.toEqual(sent[1]);
  });

  it.each<[string, SessionRejection, string | null]>([
    ['a transient refresh', 'transient', buildToken()],
    ['a refresh that left no session', 'refreshed', null],
  ])('passes the 401 on after %s', async (_case, kind, next) => {
    const session: SessionBox = { token: buildToken() };
    const error = unauthorizedError();
    let sent = 0;
    const { link, rejected } = harness(
      session,
      failing(error, () => {
        sent += 1;
      })
    );
    rejected.mockImplementation(() => {
      session.token = next;
      return Promise.resolve(kind);
    });

    await expect(send(link, 'Profile')).resolves.toBe(error);
    expect(sent).toBe(1);
  });

  it('asks the session to renew on a status-only 401 too', async () => {
    const statusOnly = new ApolloLink(
      () =>
        new Observable((observer) =>
          observer.error(Object.assign(new Error('Unauthorized'), { status: 401 }))
        )
    );
    const { link, rejected } = harness({ token: buildToken() }, statusOnly);

    await send(link, 'Profile');

    expect(rejected).toHaveBeenCalledTimes(1);
  });

  it.each(['ConfirmPasswordReset', 'SignInUser', 'CompleteTwoFactorUser'])(
    'leaves the session alone when %s is answered with 401',
    async (name) => {
      const { link, end, signOut, setState, rejected } = harness(
        { token: buildToken() },
        unauthorized
      );

      await send(link, name);

      expect(end).not.toHaveBeenCalled();
      expect(signOut).not.toHaveBeenCalled();
      expect(setState).not.toHaveBeenCalled();
      expect(rejected).not.toHaveBeenCalled();
    }
  );

  it("leaves a newer session alone when a 401 answers an earlier token's request", async () => {
    const session: SessionBox = { token: buildToken() };
    const later = buildToken();
    const rotating = failing(unauthorizedError(), () => {
      session.token = later;
    });
    const { link, end, signOut, setState, rejected } = harness(session, rotating);

    await send(link, 'Profile');

    expect(end).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
    expect(rejected).not.toHaveBeenCalled();
  });

  it('leaves a signed-out store alone when a 401 answers a pre-sign-out request', async () => {
    const session: SessionBox = { token: buildToken() };
    const signingOut = failing(unauthorizedError(), () => {
      session.token = null;
    });
    const { link, end, signOut, setState, rejected } = harness(session, signingOut);

    await send(link, 'Profile');

    expect(end).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
    expect(rejected).not.toHaveBeenCalled();
  });

  it('leaves the store alone when a 401 answers a request that carried no token', async () => {
    const { link, end, signOut, setState, rejected } = harness({ token: null }, unauthorized);

    await send(link, 'Profile');

    expect(end).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
    expect(rejected).not.toHaveBeenCalled();
  });

  it.each([403, 429, 503])('leaves the session alone on a transport %i', async (statusCode) => {
    const rejecting = failing(Object.assign(new Error('failed'), { statusCode }));
    const { link, rejected } = harness({ token: buildToken() }, rejecting);

    await send(link, 'Profile');

    expect(rejected).not.toHaveBeenCalled();
  });

  it('leaves the session alone on a GraphQL error at HTTP 200', async () => {
    const graphQLFailure = new ApolloLink(() =>
      Observable.of({
        data: null,
        errors: [{ message: 'Unauthorized', extensions: { status: 401 } }],
      })
    );
    const { link, rejected } = harness({ token: buildToken() }, graphQLFailure);

    await send(link, 'Profile');

    expect(rejected).not.toHaveBeenCalled();
  });

  it('leaves the session alone on a network error without a status', async () => {
    const rejecting = failing(new TypeError('Failed to fetch'));
    const { link, rejected } = harness({ token: buildToken() }, rejecting);

    await send(link, 'Profile');

    expect(rejected).not.toHaveBeenCalled();
  });
});
