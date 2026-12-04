import ProfileChangeDetector from '@/modules/user/features/settings/utils/profile-change-detector';
import TwoFactorCodeNormalizer from '@/modules/user/lib/two-factor-code-normalizer';
import {
  buildEmail,
  buildFullName,
  buildPassword,
  buildProfileFormValues,
  buildRecoveryCode,
  buildTotpCode,
  buildUserEntity,
} from '@tests/builders';

const NEW_FULL_NAME = buildFullName();
const NEW_EMAIL = buildEmail();
const NEW_PASSWORD = buildPassword();
const CURRENT_PASSWORD = buildPassword();
const PADDED_NEW_PASSWORD = ` ${NEW_PASSWORD} `;
const TOTP_CODE = buildTotpCode();

const detector = new ProfileChangeDetector(new TwoFactorCodeNormalizer());

const user = buildUserEntity({ fullName: 'Олена Петренко', email: 'Olena.Petrenko@Example.com' });

const socialUser = { ...user, hasPassword: false };

const unchanged = (overrides = {}): ReturnType<typeof buildProfileFormValues> =>
  buildProfileFormValues({
    fullName: user.fullName,
    email: user.email,
    emailTwoFactorCode: '',
    currentPassword: '',
    newPassword: '',
    passwordTwoFactorCode: '',
    ...overrides,
  });

describe('ProfileChangeDetector.detect', () => {
  it.each(['fullName', 'email', 'password'] as const)(
    'returns null for the %s section when only a password or a code is filled in',
    (section) => {
      const values = unchanged({
        currentPassword: CURRENT_PASSWORD,
        emailTwoFactorCode: TOTP_CODE,
        passwordTwoFactorCode: TOTP_CODE,
      });

      expect(detector.detect(section, user, values)).toBeNull();
    }
  );

  it.each([
    ['surrounding spaces on the name', 'fullName', { fullName: `  ${user.fullName}  ` }],
    ['a different e-mail case', 'email', { email: user.email.toLowerCase() }],
    ['an upper-cased e-mail', 'email', { email: user.email.toUpperCase() }],
    ['surrounding spaces on the e-mail', 'email', { email: `  ${user.email}  ` }],
  ] as const)('treats %s as no change', (_name, section, overrides) => {
    expect(detector.detect(section, user, unchanged(overrides))).toBeNull();
  });

  it('compares against a profile whose own values carry spaces and a different case', () => {
    const padded = buildUserEntity({ fullName: '  Олена  ', email: '  A@B.CO ' });
    const values = unchanged({ fullName: 'Олена', email: 'a@b.co' });

    expect(detector.detect('fullName', padded, values)).toBeNull();
    expect(detector.detect('email', padded, values)).toBeNull();
  });

  it('sends only the trimmed name and no password for a name change', () => {
    const values = unchanged({
      fullName: '  Ірина Коваль  ',
      currentPassword: CURRENT_PASSWORD,
      emailTwoFactorCode: TOTP_CODE,
    });

    expect(detector.detect('fullName', user, values)).toStrictEqual({
      kind: 'update',
      id: user.id,
      fullName: 'Ірина Коваль',
    });
  });

  it('sends the name and no e-mail for a name change with a case-only e-mail edit', () => {
    const fullName = buildFullName();
    const values = unchanged({ fullName, email: user.email.toUpperCase() });

    const change = detector.detect('fullName', user, values);

    expect(change).toStrictEqual({ kind: 'update', id: user.id, fullName });
    expect(detector.detect('email', user, values)).toBeNull();
  });

  it('sends the trimmed e-mail without a password or an empty code', () => {
    const values = unchanged({
      email: '  New.Person@Example.com ',
      currentPassword: CURRENT_PASSWORD,
      passwordTwoFactorCode: TOTP_CODE,
    });

    expect(detector.detect('email', user, values)).toStrictEqual({
      kind: 'update',
      id: user.id,
      email: 'New.Person@Example.com',
      twoFactorCode: undefined,
    });
  });

  it.each([
    ['an app code with spaces', ` ${TOTP_CODE.slice(0, 3)} ${TOTP_CODE.slice(3)} `, TOTP_CODE],
    ['a lower-case recovery code', 'abcd1234', 'ABCD-1234'],
  ])('sends the e-mail with %s normalized', (_name, typed, sent) => {
    const values = unchanged({ email: NEW_EMAIL, emailTwoFactorCode: typed });

    expect(detector.detect('email', user, values)).toStrictEqual({
      kind: 'update',
      id: user.id,
      email: NEW_EMAIL,
      twoFactorCode: sent,
    });
  });

  it('sends no code for one that is not a two-factor code', () => {
    const values = unchanged({ email: NEW_EMAIL, emailTwoFactorCode: '12345' });

    expect(detector.detect('email', user, values)).toMatchObject({ twoFactorCode: undefined });
  });

  it.each([' ', '   ', '\t'])('treats a whitespace-only new password %j as no change', (pw) => {
    expect(detector.detect('password', user, unchanged({ newPassword: pw }))).toBeNull();
    expect(detector.passwordChanged(pw)).toBe(false);
  });

  it('counts any non-space character in the new password as a change', () => {
    expect(detector.passwordChanged(' a ')).toBe(true);
    expect(detector.passwordChanged('')).toBe(false);
  });

  it('sends a non-empty new password exactly as typed, spaces included', () => {
    const values = unchanged({
      newPassword: PADDED_NEW_PASSWORD,
      currentPassword: CURRENT_PASSWORD,
      passwordTwoFactorCode: TOTP_CODE,
    });

    expect(detector.detect('password', user, values)).toStrictEqual({
      kind: 'update',
      id: user.id,
      currentPassword: CURRENT_PASSWORD,
      newPassword: PADDED_NEW_PASSWORD,
    });
  });

  it.each([true, null])('changes the password of an account whose hasPassword is %s', (flag) => {
    const values = unchanged({ newPassword: NEW_PASSWORD, currentPassword: CURRENT_PASSWORD });

    expect(detector.detect('password', { ...user, hasPassword: flag }, values)).toMatchObject({
      kind: 'update',
    });
  });

  it('sets a first password with its code for an account without a password', () => {
    const recovery = buildRecoveryCode();
    const values = unchanged({
      newPassword: PADDED_NEW_PASSWORD,
      currentPassword: CURRENT_PASSWORD,
      passwordTwoFactorCode: recovery,
    });

    expect(detector.detect('password', socialUser, values)).toStrictEqual({
      kind: 'set_password',
      id: user.id,
      newPassword: PADDED_NEW_PASSWORD,
      twoFactorCode: recovery,
    });
  });

  it('sets a first password without a code when none is typed', () => {
    const values = unchanged({ newPassword: NEW_PASSWORD });

    expect(detector.detect('password', socialUser, values)).toStrictEqual({
      kind: 'set_password',
      id: user.id,
      newPassword: NEW_PASSWORD,
      twoFactorCode: undefined,
    });
  });

  it('keeps a section to itself when the other sections hold edits too', () => {
    const values = unchanged({
      fullName: NEW_FULL_NAME,
      email: NEW_EMAIL,
      newPassword: NEW_PASSWORD,
    });

    expect(Object.keys(detector.detect('fullName', user, values) ?? {}).sort()).toEqual([
      'fullName',
      'id',
      'kind',
    ]);
    expect(Object.keys(detector.detect('email', user, values) ?? {}).sort()).toEqual([
      'email',
      'id',
      'kind',
      'twoFactorCode',
    ]);
    expect(Object.keys(detector.detect('password', user, values) ?? {}).sort()).toEqual([
      'currentPassword',
      'id',
      'kind',
      'newPassword',
    ]);
  });
});

describe('ProfileChangeDetector.nameChanged and emailChanged', () => {
  it.each([
    ['Олена Петренко', false],
    ['  Олена Петренко ', false],
    ['Олена', true],
    ['', true],
  ])('reports nameChanged for "%s" as %s', (name, expected) => {
    expect(detector.nameChanged(user, name)).toBe(expected);
  });

  it.each([
    ['olena.petrenko@example.com', false],
    ['  OLENA.PETRENKO@EXAMPLE.COM ', false],
    ['other@example.com', true],
    ['', true],
  ])('reports emailChanged for "%s" as %s', (email, expected) => {
    expect(detector.emailChanged(user, email)).toBe(expected);
  });

  it('lower-cases the profile e-mail too', () => {
    const mixed = buildUserEntity({ email: 'MiXeD@Case.COM' });

    expect(detector.emailChanged(mixed, 'mixed@case.com')).toBe(false);
  });
});

describe('ProfileChangeDetector.setsFirstPassword and twoFactorCode', () => {
  it.each([
    [false, true],
    [true, false],
    [null, false],
  ])('reports setsFirstPassword for hasPassword %s as %s', (hasPassword, expected) => {
    expect(detector.setsFirstPassword({ ...user, hasPassword })).toBe(expected);
  });

  it.each([
    [TOTP_CODE, TOTP_CODE],
    ['abcd-1234', 'ABCD-1234'],
    ['', undefined],
    ['12345', undefined],
  ])('normalizes the code %j to %j', (raw, expected) => {
    expect(detector.twoFactorCode(raw)).toBe(expected);
  });
});
