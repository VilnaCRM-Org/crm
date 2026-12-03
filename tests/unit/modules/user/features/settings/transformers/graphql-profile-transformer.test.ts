import GraphQLProfileTransformer, {
  ProfileFailureTransformer,
} from '@/modules/user/features/settings/transformers';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import type {
  FieldViolationReason,
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';
import {
  buildEmail,
  buildFirstPasswordChange,
  buildFullName,
  buildPassword,
  buildPasswordChange,
  buildProfileChange,
  buildTotpCode,
  buildUserEntityFromNode,
  buildUserNode,
} from '@tests/builders';

const errors = new UserServiceErrorTransformer(new FieldViolationParser());
const failures = new ProfileFailureTransformer(errors);
const transformer = new GraphQLProfileTransformer(failures);

const failure = (
  reason: UserServiceFailureReason,
  violations: Array<{ path: string; reason: FieldViolationReason }> = []
): UserServiceFailure => ({
  reason,
  status: null,
  violations: { items: violations, complete: true },
});

const REJECTED = { kind: 'failed', reason: 'rejected' };

describe('GraphQLProfileTransformer.toRequest for an update', () => {
  it('maps a name-only change to the id and the initials as given, with no password', () => {
    const change = buildProfileChange({ fullName: '  Олена Петренко  ' });

    expect(transformer.toRequest(change)).toStrictEqual({
      kind: 'update',
      input: { id: change.id, initials: '  Олена Петренко  ' },
    });
  });

  it.each([
    ['e-mail only', { email: buildEmail() }, ['email', 'id']],
    [
      'e-mail and code',
      { email: buildEmail(), twoFactorCode: buildTotpCode() },
      ['email', 'id', 'twoFactorCode'],
    ],
    [
      'password change',
      { currentPassword: buildPassword(), newPassword: buildPassword() },
      ['id', 'newPassword', 'password'],
    ],
    [
      'all of them',
      {
        fullName: buildFullName(),
        email: buildEmail(),
        currentPassword: buildPassword(),
        newPassword: buildPassword(),
        twoFactorCode: buildTotpCode(),
      },
      ['email', 'id', 'initials', 'newPassword', 'password', 'twoFactorCode'],
    ],
  ])('sends exactly the %s keys with no undefined value', (_name, fields, keys) => {
    const change = { kind: 'update' as const, id: buildProfileChange().id, ...fields };

    const { input } = transformer.toRequest(change);

    expect(Object.keys(input).sort()).toEqual(keys);
    expect(Object.values(input)).not.toContain(undefined);
  });

  it('sends each field under its API name', () => {
    const change = buildPasswordChange({
      fullName: buildFullName(),
      email: buildEmail(),
      twoFactorCode: buildTotpCode(),
    });

    expect(transformer.toRequest(change)).toStrictEqual({
      kind: 'update',
      input: {
        id: change.id,
        password: change.currentPassword,
        initials: change.fullName,
        email: change.email,
        newPassword: change.newPassword,
        twoFactorCode: change.twoFactorCode,
      },
    });
  });
});

describe('GraphQLProfileTransformer.toRequest for a first password', () => {
  it('sends the id and the new password without a code when none is given', () => {
    const change = buildFirstPasswordChange({ twoFactorCode: undefined });

    expect(transformer.toRequest(change)).toStrictEqual({
      kind: 'set_password',
      input: { id: change.id, newPassword: change.newPassword },
    });
  });

  it('sends the code beside the new password', () => {
    const change = buildFirstPasswordChange({ twoFactorCode: buildTotpCode() });

    expect(transformer.toRequest(change)).toStrictEqual({
      kind: 'set_password',
      input: {
        id: change.id,
        newPassword: change.newPassword,
        twoFactorCode: change.twoFactorCode,
      },
    });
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

    expect(transformer.toSavedOutcome({ updateUser: { user: node } })).toStrictEqual({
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
    expect(transformer.toSavedOutcome(data as never)).toEqual(REJECTED);
  });

  it('turns a setPasswordUser payload into the user entity', () => {
    const node = buildUserNode({ hasPassword: true });

    expect(transformer.toSavedOutcome({ setPasswordUser: { user: node } })).toStrictEqual({
      kind: 'ok',
      user: buildUserEntityFromNode(node),
    });
  });

  it.each([
    ['a null user', { setPasswordUser: { user: null } }],
    ['a null payload', { setPasswordUser: null }],
    ['no data', undefined],
    ['a schema failure', { setPasswordUser: { user: { id: 'x' } } }],
  ])('turns %s into a rejected first password', (_name, data) => {
    expect(transformer.toSavedOutcome(data as never)).toEqual(REJECTED);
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

describe('GraphQLProfileTransformer failure handling', () => {
  const rejected = failure('violation', [{ path: 'email', reason: 'taken' }]);

  it('hands the rejection and the signal to the profile failure transformer', () => {
    const rejection = new Error('boom');
    const { signal } = new AbortController();
    const normalize = jest.spyOn(failures, 'failure');

    const result = transformer.failure(rejection, signal);

    expect(normalize).toHaveBeenCalledWith(rejection, signal);
    expect(result).toBe(normalize.mock.results[0]?.value);
  });

  it('answers invalid with what the profile failure transformer gives', () => {
    const invalid = jest.spyOn(failures, 'invalid');

    const result = transformer.invalid(rejected);

    expect(invalid).toHaveBeenCalledWith(rejected);
    expect(result).toStrictEqual({
      kind: 'invalid',
      errors: { items: [{ field: 'email', reason: 'email_taken' }] },
    });
  });

  it('answers failed with what the profile failure transformer gives', () => {
    const failed = jest.spyOn(failures, 'failed');

    const result = transformer.failed(failure('rate_limited'));

    expect(failed).toHaveBeenCalledWith(failure('rate_limited'));
    expect(result).toStrictEqual({ kind: 'failed', reason: 'rate_limited' });
  });
});
