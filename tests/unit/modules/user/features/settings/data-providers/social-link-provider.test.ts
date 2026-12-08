import 'reflect-metadata';

import { ApolloError } from '@apollo/client';

import { SocialLinkProvider } from '@/modules/user/features/settings/data-providers';
import type {
  GraphQLSocialLinkRepository,
  RestSocialLinkRepository,
} from '@/modules/user/features/settings/repositories';
import {
  GraphQLSocialLinkTransformer,
  SocialLinkStartTransformer,
} from '@/modules/user/features/settings/transformers';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import type { SessionRejection } from '@/routes/types/protected-outlet-context';
import { HttpError } from '@vilnacrm/crm-platform/https-client/http-error';
import type * as UnseenFailure from '@vilnacrm/crm-platform/observability/unseen-failure-reporter';

const { signal } = new AbortController();
const authorizationUrl = 'https://provider.example/authorize';
const startToken = 'token-at-start';

const build = (): {
  provider: SocialLinkProvider;
  repository: Record<'list' | 'unlink', jest.Mock>;
  rest: Record<'start', jest.Mock>;
  report: jest.Mock;
  rejected: jest.Mock<Promise<SessionRejection>, [string | null]>;
} => {
  const repository = { list: jest.fn(), unlink: jest.fn() };
  const rest = { start: jest.fn() };
  const report = jest.fn();
  const rejected = jest
    .fn<Promise<SessionRejection>, [string | null]>()
    .mockResolvedValue('refused');
  const errors = new UserServiceErrorTransformer(new FieldViolationParser());
  const provider = new SocialLinkProvider({
    repository: repository as unknown as GraphQLSocialLinkRepository,
    rest: rest as unknown as RestSocialLinkRepository,
    transformer: new GraphQLSocialLinkTransformer(errors),
    starts: new SocialLinkStartTransformer(errors),
    session: { token: (): string => startToken, rejected },
    unseenFailures: { report } as unknown as UnseenFailure.default,
  });
  return { provider, repository, rest, report, rejected };
};

const unavailable = { kind: 'failed', reason: 'unavailable' };

const unauthenticated = (): ApolloError =>
  new ApolloError({
    networkError: Object.assign(new Error('Unauthorized'), { statusCode: 401 }),
  });

describe('SocialLinkProvider', () => {
  it('lists the linked providers', async () => {
    const { provider, repository, report } = build();
    repository.list.mockResolvedValue({
      socialIdentities: { edges: [{ node: { provider: 'github' } }] },
    });

    await expect(provider.linked(signal)).resolves.toEqual({
      kind: 'listed',
      linked: { items: ['github'] },
    });
    expect(repository.list).toHaveBeenCalledWith(signal);
    expect(report).not.toHaveBeenCalled();
  });

  it('reports a list it cannot read, once, before it answers unavailable', async () => {
    const { provider, repository, report } = build();
    const caught = new Error('boom');
    repository.list.mockRejectedValue(caught);

    await expect(provider.linked(signal)).resolves.toEqual(unavailable);
    expect(report.mock.calls).toEqual([
      [caught, { source: 'settings:social-link', stage: 'list' }],
    ]);
  });

  it('reports a malformed list as a failure it never saw', async () => {
    const { provider, repository, report } = build();
    repository.list.mockResolvedValue({});

    await expect(provider.linked(signal)).resolves.toEqual(unavailable);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0]?.[1]).toEqual({ source: 'settings:social-link', stage: 'list' });
  });

  it('answers a list read the server refused with a 401 as the end of the session', async () => {
    const { provider, repository, report } = build();
    repository.list.mockRejectedValue(unauthenticated());

    await expect(provider.linked(signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'session_ended',
    });
    expect(report).not.toHaveBeenCalled();
  });

  it('reports a start failure it never saw as generic', async () => {
    const { provider, rest, report } = build();
    const caught = new TypeError('broken');
    rest.start.mockRejectedValue(caught);

    await expect(provider.start('google', signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'generic',
    });
    expect(report.mock.calls).toEqual([
      [caught, { source: 'settings:social-link', stage: 'start' }],
    ]);
  });

  it('reports an unlink failure it never saw as generic', async () => {
    const { provider, repository, report } = build();
    const caught = new TypeError('broken');
    repository.unlink.mockRejectedValue(caught);

    await expect(provider.unlink('google', signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'generic',
    });
    expect(report.mock.calls).toEqual([
      [caught, { source: 'settings:social-link', stage: 'unlink' }],
    ]);
  });

  it('starts a link', async () => {
    const { provider, rest } = build();
    rest.start.mockResolvedValue({ authorization_url: authorizationUrl });

    await expect(provider.start('google', signal)).resolves.toEqual({
      kind: 'started',
      authorizationUrl,
    });
    expect(rest.start).toHaveBeenCalledWith('google', signal);
  });

  it('reads what the popup brought back', () => {
    const { provider } = build();

    expect(provider.returned('linked')).toEqual({ kind: 'changed' });
    expect(provider.returned('cancelled')).toEqual({ kind: 'failed', reason: 'cancelled' });
  });

  it('unlinks', async () => {
    const { provider, repository } = build();
    repository.unlink.mockResolvedValue({ unlinkSocialIdentityUser: { user: { success: true } } });

    await expect(provider.unlink('google', signal)).resolves.toEqual({ kind: 'changed' });
    expect(repository.unlink).toHaveBeenCalledWith('google', signal);
  });

  it('turns refusals into failures it does not report', async () => {
    const { provider, repository, rest, report } = build();
    repository.unlink.mockRejectedValue(
      new ApolloError({
        graphQLErrors: [
          { message: 'no', extensions: { code: 'LAST_SIGN_IN_METHOD', status: 409 } },
        ],
      })
    );
    rest.start.mockRejectedValueOnce(
      new HttpError({
        status: 403,
        message: '403',
        cause: { body: JSON.stringify({ detail: 'Re-authentication required.' }) },
      })
    );

    await expect(provider.unlink('google', signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'last_method',
    });
    await expect(provider.start('google', signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'reauthenticate',
    });
    expect(report).not.toHaveBeenCalled();
  });

  it.each<[SessionRejection, unknown]>([
    ['refused', { kind: 'aborted' }],
    ['refreshed', { kind: 'failed', reason: 'unavailable' }],
    ['transient', { kind: 'failed', reason: 'unavailable' }],
  ])(
    'hands the token of a link start refused with 401 to the session (%s)',
    async (kind, expected) => {
      const { provider, rest, report, rejected } = build();
      rejected.mockResolvedValue(kind);
      rest.start.mockRejectedValue(
        new HttpError({
          status: 401,
          message: '401',
          cause: { body: JSON.stringify({ detail: 'Authentication required.' }) },
        })
      );

      await expect(provider.start('google', signal)).resolves.toEqual(expected);
      expect(rejected).toHaveBeenCalledTimes(1);
      expect(rejected).toHaveBeenCalledWith(startToken);
      expect(report).not.toHaveBeenCalled();
    }
  );

  it('keeps the session when a refusal is not an ended session', async () => {
    const { provider, rest, rejected } = build();
    rest.start.mockRejectedValue(
      new HttpError({
        status: 401,
        message: '401',
        cause: { body: JSON.stringify({ detail: 'Invalid two-factor code.' }) },
      })
    );

    await expect(provider.start('google', signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'two_factor',
    });
    expect(rejected).not.toHaveBeenCalled();
  });

  it('reports nothing for an empty start, which still fails generically', async () => {
    const { provider, rest, report } = build();
    rest.start.mockResolvedValue(undefined);

    await expect(provider.start('google', signal)).resolves.toEqual({
      kind: 'failed',
      reason: 'generic',
    });
    expect(report).not.toHaveBeenCalled();
  });

  it('answers aborted when the caller gave up, and reports nothing', async () => {
    const { provider, repository, rest, report } = build();
    const controller = new AbortController();
    controller.abort();
    rest.start.mockRejectedValue(new DOMException('gone', 'AbortError'));
    repository.unlink.mockRejectedValue(new DOMException('gone', 'AbortError'));
    repository.list.mockRejectedValue(new DOMException('gone', 'AbortError'));

    await expect(provider.start('google', controller.signal)).resolves.toEqual({ kind: 'aborted' });
    await expect(provider.unlink('google', controller.signal)).resolves.toEqual({
      kind: 'aborted',
    });
    await expect(provider.linked(controller.signal)).resolves.toEqual(unavailable);
    expect(report).not.toHaveBeenCalled();
  });
});
