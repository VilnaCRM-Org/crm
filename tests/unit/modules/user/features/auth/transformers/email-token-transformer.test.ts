import 'reflect-metadata';

import type {
  FieldViolation,
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';
import EmailTokenTransformer from '@auth/transformers/email-token-transformer';
import loadIsolated from '@tests/unit/utils/isolated-module';

const failure = (
  reason: UserServiceFailureReason,
  items: readonly FieldViolation[] = []
): UserServiceFailure => ({ reason, status: null, violations: { items, complete: true } });

describe('EmailTokenTransformer', () => {
  const transformer = new EmailTokenTransformer();

  it('returns one shared redeemed outcome', () => {
    expect(transformer.toRedeemedOutcome()).toEqual({ kind: 'redeemed' });
    expect(transformer.toRedeemedOutcome()).toBe(transformer.toRedeemedOutcome());
  });

  it.each<[UserServiceFailureReason, string]>([
    ['email_change_token_not_found', 'invalid_link'],
    ['confirmation_token_not_found', 'invalid_link'],
    ['email_change_token_expired', 'expired_link'],
    ['rate_limited', 'rate_limited'],
    ['network', 'transient'],
    ['server', 'transient'],
    ['aborted', 'transient'],
    ['unknown', 'transient'],
    ['invalid_reset_token', 'transient'],
  ])('maps %s to %s', (reason, expected) => {
    expect(transformer.fromFailure(failure(reason))).toEqual({ kind: 'failed', reason: expected });
  });

  it('reads a token violation as an invalid link, ahead of a taken address', () => {
    const outcome = transformer.fromFailure(
      failure('violation', [
        { path: 'email', reason: 'taken' },
        { path: 'token', reason: 'other' },
      ])
    );

    expect(outcome).toEqual({ kind: 'failed', reason: 'invalid_link' });
  });

  it('reads a taken address on any path as a taken e-mail', () => {
    expect(
      transformer.fromFailure(failure('violation', [{ path: 'newEmail', reason: 'taken' }]))
    ).toEqual({ kind: 'failed', reason: 'email_taken' });
  });

  it('leaves any other violation transient', () => {
    expect(
      transformer.fromFailure(failure('violation', [{ path: 'email', reason: 'other' }]))
    ).toEqual({ kind: 'failed', reason: 'transient' });
  });

  it('maps every failure code from a transformer loaded inside the test', async () => {
    const { default: Isolated } = await loadIsolated(
      () => import('@auth/transformers/email-token-transformer')
    );
    const isolated = new Isolated();

    expect(
      (
        [
          'email_change_token_not_found',
          'confirmation_token_not_found',
          'email_change_token_expired',
          'rate_limited',
        ] as const
      ).map((reason) => isolated.fromFailure(failure(reason)).reason)
    ).toEqual(['invalid_link', 'invalid_link', 'expired_link', 'rate_limited']);
  });
});
