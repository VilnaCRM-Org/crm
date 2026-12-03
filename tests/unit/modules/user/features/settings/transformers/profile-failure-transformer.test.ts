import { ProfileFailureTransformer } from '@/modules/user/features/settings/transformers';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import type {
  FieldViolationReason,
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';
import loadIsolated from '@tests/unit/utils/isolated-module';

const errors = new UserServiceErrorTransformer(new FieldViolationParser());
const transformer = new ProfileFailureTransformer(errors);

const isolatedTransformer = (): Promise<ProfileFailureTransformer> =>
  loadIsolated(async () => {
    const { ProfileFailureTransformer: Transformer } =
      await import('@/modules/user/features/settings/transformers');
    return new Transformer(errors);
  });

const failure = (
  reason: UserServiceFailureReason,
  violations: Array<{ path: string; reason: FieldViolationReason }> = []
): UserServiceFailure => ({
  reason,
  status: null,
  violations: { items: violations, complete: true },
});

describe('ProfileFailureTransformer.failed', () => {
  it.each([
    ['unauthenticated', 'session_ended'],
    ['access_denied', 'rejected'],
    ['rate_limited', 'rate_limited'],
    ['reauth_required', 'reauth_required'],
    ['two_factor_required', 'rejected'],
    ['password_already_set', 'password_already_set'],
    ['invalid_code', 'rejected'],
    ['network', 'transient'],
    ['server', 'transient'],
    ['aborted', 'transient'],
    ['violation', 'rejected'],
    ['access_denied', 'rejected'],
    ['unknown', 'rejected'],
    ['invalid_password', 'rejected'],
  ] as const)('maps %s to %s', async (reason, expected) => {
    const isolated = await isolatedTransformer();

    expect(isolated.failed(failure(reason))).toEqual({ kind: 'failed', reason: expected });
  });
});

describe('ProfileFailureTransformer.invalid', () => {
  it.each([
    ['invalid_password', { field: 'currentPassword', reason: 'password_wrong' }],
    ['two_factor_required', { field: 'twoFactorCode', reason: 'code_required' }],
    ['invalid_code', { field: 'twoFactorCode', reason: 'code_invalid' }],
  ] as const)('maps %s to its field error', async (reason, expected) => {
    const isolated = await isolatedTransformer();

    expect(isolated.invalid(failure(reason))).toEqual({
      kind: 'invalid',
      errors: { items: [expected] },
    });
  });

  it.each([
    ['initials', 'other', { field: 'fullName', reason: 'name_rejected' }],
    ['email', 'taken', { field: 'email', reason: 'email_taken' }],
    ['email', 'other', { field: 'email', reason: 'email_invalid' }],
    ['newPassword', 'other', { field: 'newPassword', reason: 'new_password_rejected' }],
  ] as const)('maps a %s violation (%s) to its field error', async (path, reason, expected) => {
    const isolated = await isolatedTransformer();

    expect(isolated.invalid(failure('violation', [{ path, reason }]))).toEqual({
      kind: 'invalid',
      errors: { items: [expected] },
    });
  });

  it('gives one field error per path, in order', () => {
    const outcome = transformer.invalid(
      failure('violation', [
        { path: 'initials', reason: 'other' },
        { path: 'email', reason: 'taken' },
      ])
    );

    expect(outcome).toEqual({
      kind: 'invalid',
      errors: {
        items: [
          { field: 'fullName', reason: 'name_rejected' },
          { field: 'email', reason: 'email_taken' },
        ],
      },
    });
  });

  it.each([
    ['an unknown path', failure('violation', [{ path: 'clientMutationId', reason: 'other' }])],
    ['a password violation', failure('violation', [{ path: 'password', reason: 'other' }])],
    [
      'a known path beside an unknown one',
      failure('violation', [
        { path: 'initials', reason: 'other' },
        { path: 'token', reason: 'other' },
      ]),
    ],
    [
      'a taken reason on a non-email path',
      failure('violation', [{ path: 'initials', reason: 'taken' }]),
    ],
    [
      'known paths whose message also carried an unrecognised line',
      {
        reason: 'violation',
        status: 422,
        violations: { items: [{ path: 'initials', reason: 'other' }], complete: false },
      } as const,
    ],
    ['an empty violation set', failure('violation')],
    ['a rate limit', failure('rate_limited')],
    ['a server failure', failure('server')],
    ['an unauthenticated failure', failure('unauthenticated')],
    [
      'a rate limit whose items would map to a field error',
      failure('rate_limited', [{ path: 'email', reason: 'taken' }]),
    ],
    [
      'an unknown failure whose items would map to a field error',
      failure('unknown', [{ path: 'initials', reason: 'other' }]),
    ],
    [
      'a denied access whose items would map to a field error',
      failure('access_denied', [{ path: 'email', reason: 'other' }]),
    ],
  ])('gives null for %s', (_name, input) => {
    expect(transformer.invalid(input)).toBeNull();
  });
});

describe('ProfileFailureTransformer.failure', () => {
  it('hands the rejection and the signal to the shared error transformer', () => {
    const rejection = new Error('boom');
    const { signal } = new AbortController();
    const normalize = jest.spyOn(errors, 'normalize');

    const result = transformer.failure(rejection, signal);

    expect(normalize).toHaveBeenCalledWith(rejection, signal);
    expect(result).toBe(normalize.mock.results[0]?.value);
    expect(result.reason).toBe('unknown');
  });
});
