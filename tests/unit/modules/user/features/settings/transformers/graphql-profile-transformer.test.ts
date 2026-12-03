import GraphQLProfileTransformer from '@/modules/user/features/settings/transformers';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import type {
  FieldViolationReason,
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';
import {
  buildEmail,
  buildFullName,
  buildPassword,
  buildProfileChange,
  buildUserEntityFromNode,
  buildUserNode,
} from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';

const errors = new UserServiceErrorTransformer(new FieldViolationParser());
const transformer = new GraphQLProfileTransformer(errors);

const isolatedTransformer = (): Promise<GraphQLProfileTransformer> =>
  loadIsolated(async () => {
    const { default: Transformer } = await import('@/modules/user/features/settings/transformers');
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

const REJECTED = { kind: 'failed', reason: 'rejected' };


describe('GraphQLProfileTransformer.toUpdateInput', () => {
  it('maps a name-only change to id, password and the initials exactly as given', () => {
    const change = buildProfileChange({ fullName: '  Олена Петренко  ' });

    expect(transformer.toUpdateInput(change)).toEqual({
      id: change.id,
      password: change.currentPassword,
      initials: '  Олена Петренко  ',
    });
    expect(Object.keys(transformer.toUpdateInput(change)).sort()).toEqual([
      'id',
      'initials',
      'password',
    ]);
  });

  it.each([
    ['e-mail only', { email: buildEmail() }, ['email', 'id', 'password']],
    ['password only', { newPassword: buildPassword() }, ['id', 'newPassword', 'password']],
    [
      'all three',
      { fullName: buildFullName(), email: buildEmail(), newPassword: buildPassword() },
      ['email', 'id', 'initials', 'newPassword', 'password'],
    ],
  ])('sends exactly the %s keys with no undefined value', (_name, fields, keys) => {
    const change = {
      id: buildProfileChange().id,
      currentPassword: buildProfileChange().currentPassword,
      ...fields,
    };

    const input = transformer.toUpdateInput(change);

    expect(Object.keys(input).sort()).toEqual(keys);
    expect(Object.values(input)).not.toContain(undefined);
  });
});

describe('GraphQLProfileTransformer outcomes', () => {
  it('turns meUser into a user entity with the full name from initials', () => {
    const node = buildUserNode();

    expect(transformer.toReadOutcome({ meUser: node })).toStrictEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
  });

  it('carries the four account fields of meUser into the entity', () => {
    const node = buildUserNode({
      twoFactorEnabled: true,
      hasPassword: false,
      pendingEmail: buildEmail(),
      avatarUrl: 'https://cdn.example.com/avatars/olena.png',
    });

    expect(transformer.toReadOutcome({ meUser: node })).toStrictEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
  });

  it('keeps null account fields null', () => {
    const node = buildUserNode({
      twoFactorEnabled: null,
      hasPassword: null,
      pendingEmail: null,
      avatarUrl: null,
    });

    expect(transformer.toReadOutcome({ meUser: node })).toStrictEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
  });

  it('drops a field outside the selection, such as __typename', () => {
    const node = buildUserNode();

    expect(
      transformer.toReadOutcome({ meUser: { ...node, __typename: 'User' } } as never)
    ).toStrictEqual({ kind: 'ok', user: buildUserEntityFromNode(node) });
  });

  it.each([
    ['a null user', { meUser: null }],
    ['no data', null],
    ['undefined data', undefined],
    ['a schema failure', { meUser: { id: 1 } }],
  ])('turns %s into a rejected read', (_name, data) => {
    expect(transformer.toReadOutcome(data as never)).toEqual(REJECTED);
  });

  it('turns an update payload into the user entity', () => {
    const node = buildUserNode();

    expect(transformer.toUpdateOutcome({ updateUser: { user: node } })).toStrictEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
  });

  it.each([
    ['a null user', { updateUser: { user: null } }],
    ['a null payload', { updateUser: null }],
    ['no data', null],
    ['a schema failure', { updateUser: { user: { id: 'x' } } }],
  ])('turns %s into a rejected update', (_name, data) => {
    expect(transformer.toUpdateOutcome(data as never)).toEqual(REJECTED);
  });

  it.each([true, false])(
    'turns a resend payload with confirmed %s into a confirmation',
    (confirmed) => {
      expect(
        transformer.toResendOutcome({ resendEmailToUser: { user: { id: 'x', confirmed } } })
      ).toEqual({ kind: 'sent', confirmed });
    }
  );

  it.each([
    ['a null user', { resendEmailToUser: { user: null } }],
    ['a null payload', { resendEmailToUser: null }],
    ['no data', undefined],
    ['a schema failure', { resendEmailToUser: { user: { id: 'x' } } }],
  ])('turns %s into a rejected resend', (_name, data) => {
    expect(transformer.toResendOutcome(data as never)).toEqual(REJECTED);
  });
});

describe('GraphQLProfileTransformer.failed', () => {
  it.each([
    ['unauthenticated', 'session_ended'],
    ['access_denied', 'rejected'],
    ['rate_limited', 'rate_limited'],
    ['reauth_required', 'reauth_required'],
    ['two_factor_required', 'two_factor_required'],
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

describe('GraphQLProfileTransformer.invalid', () => {
  it('maps invalid_password to the wrong current password', () => {
    expect(transformer.invalid(failure('invalid_password'))).toEqual({
      kind: 'invalid',
      errors: { items: [{ field: 'currentPassword', reason: 'password_wrong' }] },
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

describe('GraphQLProfileTransformer.failure', () => {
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
