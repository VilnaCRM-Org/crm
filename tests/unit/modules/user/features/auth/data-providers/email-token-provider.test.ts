import 'reflect-metadata';

import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import EmailTokenProvider from '@auth/data-providers/email-token-provider';
import type GraphQLEmailTokenRepository from '@auth/repositories/graphql-email-token-repository';
import EmailTokenTransformer from '@auth/transformers/email-token-transformer';
import type { EarlierSession } from '@auth/types/earlier-session';
import { buildAccessToken, buildEmailToken } from '@tests/builders';

interface SetUp {
  provider: EmailTokenProvider;
  redeem: jest.Mock;
  session: jest.Mocked<EarlierSession>;
  errors: UserServiceErrorTransformer;
}

const setUp = (token: string | null = null): SetUp => {
  const redeem = jest.fn().mockResolvedValue(undefined);
  const session = { token: jest.fn().mockReturnValue(token), signOut: jest.fn() };
  const errors = new UserServiceErrorTransformer(new FieldViolationParser());
  const provider = new EmailTokenProvider({
    repository: { redeem } as unknown as GraphQLEmailTokenRepository,
    transformer: new EmailTokenTransformer(),
    errors,
    session,
  });
  return { provider, redeem, session, errors };
};

describe('EmailTokenProvider', () => {
  it.each(['confirm_email', 'confirm_email_change', 'cancel_email_change'] as const)(
    'redeems %s with the token and reports it redeemed',
    async (action) => {
      const { provider, redeem } = setUp();
      const token = buildEmailToken();

      await expect(provider.redeem(action, token)).resolves.toEqual({ kind: 'redeemed' });
      expect(redeem).toHaveBeenCalledWith(action, token);
    }
  );

  it('ends a live local session after a confirmed e-mail change', async () => {
    const { provider, session } = setUp(buildAccessToken());

    await provider.redeem('confirm_email_change', buildEmailToken());

    expect(session.signOut).toHaveBeenCalledTimes(1);
  });

  it('leaves a signed-out visitor alone after a confirmed e-mail change', async () => {
    const { provider, session } = setUp(null);

    await provider.redeem('confirm_email_change', buildEmailToken());

    expect(session.token).toHaveBeenCalledTimes(1);
    expect(session.signOut).not.toHaveBeenCalled();
  });

  it.each(['confirm_email', 'cancel_email_change'] as const)(
    'keeps the session after %s',
    async (action) => {
      const { provider, session } = setUp(buildAccessToken());

      await provider.redeem(action, buildEmailToken());

      expect(session.token).not.toHaveBeenCalled();
      expect(session.signOut).not.toHaveBeenCalled();
    }
  );

  it('classifies a rejection and keeps the session', async () => {
    const { provider, redeem, session, errors } = setUp(buildAccessToken());
    const caught = { networkError: { statusCode: 429 } };
    redeem.mockRejectedValue(caught);
    const normalize = jest.spyOn(errors, 'normalize');

    await expect(provider.redeem('confirm_email_change', buildEmailToken())).resolves.toEqual({
      kind: 'failed',
      reason: 'rate_limited',
    });
    expect(normalize).toHaveBeenCalledWith(caught);
    expect(session.signOut).not.toHaveBeenCalled();
  });
});
