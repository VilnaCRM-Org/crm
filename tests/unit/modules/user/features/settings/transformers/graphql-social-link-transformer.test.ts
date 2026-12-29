import 'reflect-metadata';

import { ApolloError } from '@apollo/client';

import type { GraphQLSocialLinkTransformer } from '@/modules/user/features/settings/transformers';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';
import loadIsolated from '@tests/unit/utils/isolated-module';

const failureOf = (reason: UserServiceFailure['reason']): UserServiceFailure => ({
  reason,
  status: null,
  violations: { items: [], complete: true },
});

const normalized = failureOf('network');

const errors = { normalize: jest.fn((): UserServiceFailure => normalized) };

const isolatedTransformer = (): Promise<GraphQLSocialLinkTransformer> =>
  loadIsolated(async () => {
    const { GraphQLSocialLinkTransformer: Transformer } =
      await import('@/modules/user/features/settings/transformers');
    return new Transformer(errors as unknown as UserServiceErrorTransformer);
  });

const GENERIC = { kind: 'failed', reason: 'generic' };

const identities = (...providers: string[]): never =>
  ({ socialIdentities: { edges: providers.map((provider) => ({ node: { provider } })) } }) as never;

const TWO_FACTOR_REQUIRED = 'Two-factor code required.';

const refusal = (code?: unknown, message = 'refused'): ApolloError =>
  new ApolloError({
    graphQLErrors: [
      { message, ...(code === undefined ? {} : { extensions: { code, status: 403 } }) },
    ],
  });

describe('GraphQLSocialLinkTransformer', () => {
  let transformer: GraphQLSocialLinkTransformer;

  beforeEach(async () => {
    transformer = await isolatedTransformer();
  });

  it('reads the linked providers', () => {
    expect(transformer.toLinked(identities('google', 'facebook', 'github', 'twitter'))).toEqual({
      kind: 'listed',
      linked: { items: ['google', 'facebook', 'github', 'twitter'] },
    });
  });

  it('ignores a provider the card does not show', () => {
    expect(transformer.toLinked(identities('apple', 'github'))).toEqual({
      kind: 'listed',
      linked: { items: ['github'] },
    });
  });

  it.each([undefined, null, {}, { socialIdentities: { edges: [{ node: { provider: 1 } }] } }])(
    'refuses the malformed list %j',
    (payload) => {
      expect(() => transformer.toLinked(payload as never)).toThrow();
    }
  );

  it('reads a failed list read as the end of the session only for a 401', () => {
    expect(transformer.toListFailure(failureOf('unauthenticated'))).toEqual({
      kind: 'failed',
      reason: 'session_ended',
    });
  });

  it.each(['aborted', 'network', 'server', 'access_denied', 'unknown'] as const)(
    'reads a %s list failure as unavailable',
    (reason) => {
      expect(transformer.toListFailure(failureOf(reason))).toEqual({
        kind: 'failed',
        reason: 'unavailable',
      });
    }
  );

  it('normalizes a caught error through the shared error transformer', () => {
    const caught = new Error('boom');
    const { signal } = new AbortController();

    expect(transformer.failure(caught, signal)).toBe(normalized);
    expect(errors.normalize.mock.calls).toEqual([[caught, signal]]);
  });

  it('reads a removed link', () => {
    expect(
      transformer.toUnlinked({ unlinkSocialIdentityUser: { user: { success: true } } })
    ).toEqual({ kind: 'changed' });
  });

  it.each([null, { user: null }, { user: { success: false } }])(
    'answers the unsuccessful answer %j as a generic failure',
    (answer) => {
      expect(transformer.toUnlinked({ unlinkSocialIdentityUser: answer })).toEqual(GENERIC);
    }
  );

  it('answers an empty change as a generic failure', () => {
    expect(transformer.toUnlinked(null)).toEqual(GENERIC);
  });

  it.each([{}, { user: {} }, { user: { success: 'yes' } }])(
    'refuses the malformed answer %j',
    (answer) => {
      expect(() => transformer.toUnlinked({ unlinkSocialIdentityUser: answer as never })).toThrow();
    }
  );

  it.each([
    ['LAST_SIGN_IN_METHOD', 'last_method'],
    ['REAUTHENTICATION_REQUIRED', 'reauthenticate'],
    ['FORBIDDEN', 'generic'],
    ['TWO_FACTOR_CODE_INVALID', 'two_factor'],
    ['last_sign_in_method', 'generic'],
    ['ANYTHING_ELSE', 'generic'],
    ['constructor', 'generic'],
    ['__proto__', 'generic'],
    [undefined, 'generic'],
  ])('reads the unlink refusal %s as %s', (code, reason) => {
    expect(transformer.toUnlinkFailure(refusal(code), failureOf('unknown'))).toEqual({
      kind: 'failed',
      reason,
    });
  });

  it.each([
    ['FORBIDDEN', TWO_FACTOR_REQUIRED, 'two_factor'],
    ['FORBIDDEN', 'Access Denied.', 'generic'],
    ['FORBIDDEN', 'Two-factor code required', 'generic'],
    ['FORBIDDEN', `${TWO_FACTOR_REQUIRED} `, 'generic'],
    ['ANYTHING_ELSE', TWO_FACTOR_REQUIRED, 'generic'],
    [undefined, TWO_FACTOR_REQUIRED, 'generic'],
  ])('reads the unlink refusal %s with the message %j as %s', (code, message, reason) => {
    expect(transformer.toUnlinkFailure(refusal(code, message), failureOf('unknown'))).toEqual({
      kind: 'failed',
      reason,
    });
  });

  it('reads a two-factor refusal before the status it came with', () => {
    expect(
      transformer.toUnlinkFailure(refusal('FORBIDDEN', TWO_FACTOR_REQUIRED), failureOf('server'))
    ).toEqual({ kind: 'failed', reason: 'two_factor' });
  });

  it('reads a provider that is no longer linked as unlinked', () => {
    expect(
      transformer.toUnlinkFailure(refusal('SOCIAL_IDENTITY_NOT_FOUND'), failureOf('unknown'))
    ).toEqual({ kind: 'changed' });
  });

  it('reads the refusal code before the status it came with', () => {
    expect(
      transformer.toUnlinkFailure(refusal('LAST_SIGN_IN_METHOD'), failureOf('server'))
    ).toEqual({ kind: 'failed', reason: 'last_method' });
  });

  it.each([
    ['network', 'unavailable'],
    ['server', 'unavailable'],
    ['rate_limited', 'unavailable'],
    ['access_denied', 'forbidden'],
    ['reauth_required', 'generic'],
    ['unknown', 'generic'],
  ] as const)('reads a %s failure as %s', (cause, reason) => {
    expect(transformer.toUnlinkFailure(new Error('boom'), failureOf(cause))).toEqual({
      kind: 'failed',
      reason,
    });
  });

  it.each([undefined, null, 'text', new ApolloError({})])('survives the error %s', (error) => {
    expect(transformer.toUnlinkFailure(error, failureOf('unknown'))).toEqual(GENERIC);
  });

  it.each(['SOCIAL_IDENTITY_NOT_FOUND', 'LAST_SIGN_IN_METHOD', undefined])(
    'shows nothing for %s once the caller gave up',
    (code) => {
      expect(transformer.toUnlinkFailure(refusal(code), failureOf('aborted'))).toEqual({
        kind: 'aborted',
      });
    }
  );

  it.each([new Error('boom'), refusal(), refusal('ANYTHING_ELSE')])(
    'shows nothing for an ended session without a known refusal',
    (error) => {
      expect(transformer.toUnlinkFailure(error, failureOf('unauthenticated'))).toEqual({
        kind: 'aborted',
      });
    }
  );

  it.each([
    ['TWO_FACTOR_CODE_INVALID', 'two_factor'],
    ['REAUTHENTICATION_REQUIRED', 'reauthenticate'],
  ])('reads the refusal %s that came as a 401 as %s', (code, reason) => {
    expect(transformer.toUnlinkFailure(refusal(code), failureOf('unauthenticated'))).toEqual({
      kind: 'failed',
      reason,
    });
  });

  it('reads a provider that is no longer linked as unlinked even for an ended session', () => {
    expect(
      transformer.toUnlinkFailure(
        refusal('SOCIAL_IDENTITY_NOT_FOUND'),
        failureOf('unauthenticated')
      )
    ).toEqual({ kind: 'changed' });
  });
});
