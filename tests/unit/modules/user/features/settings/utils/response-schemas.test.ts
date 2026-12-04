import {
  buildEmail,
  buildOtpauthUri,
  buildRecoveryCode,
  buildRecoveryCodeSet,
  buildTotpSecret,
  buildUserNode,
} from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';

type SchemasModule = typeof import('@/modules/user/features/settings/utils/response-schemas');

const ACCOUNT_FIELDS = ['twoFactorEnabled', 'hasPassword', 'pendingEmail', 'avatarUrl'];

const nodeWithout = (key: string): Record<string, unknown> =>
  Object.fromEntries(Object.entries(buildUserNode()).filter(([name]) => name !== key));

const loadSchemas = (): Promise<SchemasModule> =>
  loadIsolated(async () => await import('@/modules/user/features/settings/utils/response-schemas'));

describe('settings response schemas', () => {
  it('accepts the generated CurrentUser shape and hands the node back unchanged', async () => {
    const { CurrentUserResultSchema } = await loadSchemas();
    const node = buildUserNode();
    const payload = { meUser: node };

    expect(CurrentUserResultSchema.safeParse(payload)).toEqual({ success: true, data: payload });
  });

  it.each([
    ['a null user', { meUser: null }],
    ['undefined data', undefined],
    ['null data', null],
  ])('accepts %s as a nullish CurrentUser envelope', async (_name, payload) => {
    const { CurrentUserResultSchema } = await loadSchemas();

    expect(CurrentUserResultSchema.safeParse(payload)).toEqual({ success: true, data: payload });
  });

  it('accepts a node whose four account fields are all null', async () => {
    const { CurrentUserResultSchema } = await loadSchemas();
    const node = buildUserNode({
      twoFactorEnabled: null,
      hasPassword: null,
      pendingEmail: null,
      avatarUrl: null,
    });

    expect(CurrentUserResultSchema.safeParse({ meUser: node })).toEqual({
      success: true,
      data: { meUser: node },
    });
  });

  it('accepts two-factor on, no password, a pending address and an avatar', async () => {
    const { CurrentUserResultSchema } = await loadSchemas();
    const node = buildUserNode({
      twoFactorEnabled: true,
      hasPassword: false,
      pendingEmail: buildEmail(),
      avatarUrl: 'https://cdn.example.com/avatars/olena.png',
    });

    expect(CurrentUserResultSchema.safeParse({ meUser: node })).toEqual({
      success: true,
      data: { meUser: node },
    });
  });

  it.each(['id', 'email', 'initials', 'confirmed', ...ACCOUNT_FIELDS])(
    'rejects a CurrentUser node without %s',
    async (key) => {
      const { CurrentUserResultSchema } = await loadSchemas();

      expect(CurrentUserResultSchema.safeParse({ meUser: nodeWithout(key) }).success).toBe(false);
    }
  );

  it.each([
    ['a non-boolean confirmed flag', 'confirmed', 'yes'],
    ['a non-boolean two-factor flag', 'twoFactorEnabled', 'yes'],
    ['a non-boolean password flag', 'hasPassword', 1],
    ['a non-string pending e-mail', 'pendingEmail', false],
    ['a non-string avatar URL', 'avatarUrl', 7],
  ])('rejects a CurrentUser node with %s', async (_name, key, value) => {
    const { CurrentUserResultSchema } = await loadSchemas();
    const node = { ...buildUserNode(), [key]: value };

    expect(CurrentUserResultSchema.safeParse({ meUser: node }).success).toBe(false);
  });

  it('accepts the generated UpdateUser shape and hands the user back unchanged', async () => {
    const { UpdateUserResultSchema } = await loadSchemas();
    const payload = { updateUser: { user: buildUserNode() } };

    expect(UpdateUserResultSchema.safeParse(payload)).toEqual({ success: true, data: payload });
    expect(UpdateUserResultSchema.safeParse({ updateUser: { user: null } })).toEqual({
      success: true,
      data: { updateUser: { user: null } },
    });
  });

  it.each(['confirmed', ...ACCOUNT_FIELDS])(
    'rejects an UpdateUser user without %s',
    async (key) => {
      const { UpdateUserResultSchema } = await loadSchemas();

      expect(
        UpdateUserResultSchema.safeParse({ updateUser: { user: nodeWithout(key) } }).success
      ).toBe(false);
    }
  );

  it('accepts the generated ResendEmailToUser shape and hands the user back as is', async () => {
    const { ResendEmailResultSchema } = await loadSchemas();
    const payload = { resendEmailToUser: { user: { id: 'a', confirmed: false } } };

    expect(ResendEmailResultSchema.safeParse(payload)).toEqual({ success: true, data: payload });
    expect(ResendEmailResultSchema.safeParse({ resendEmailToUser: null })).toEqual({
      success: true,
      data: { resendEmailToUser: null },
    });
  });

  it.each([
    ['without an id', { confirmed: true }],
    ['without the confirmed flag', { id: 'a' }],
  ])('rejects a ResendEmailToUser user %s', async (_name, user) => {
    const { ResendEmailResultSchema } = await loadSchemas();

    expect(ResendEmailResultSchema.safeParse({ resendEmailToUser: { user } }).success).toBe(false);
  });

  describe('two-factor settings results', () => {
    const codes = buildRecoveryCodeSet().items.map((item) => item.value);
    const code = buildRecoveryCode();
    const secret = buildTotpSecret();
    const otpauthUri = buildOtpauthUri(buildEmail(), secret);

    it('accepts the generated setup shape and hands the secret back unchanged', async () => {
      const { SetupTwoFactorResultSchema } = await loadSchemas();
      const payload = {
        setupTwoFactorUser: {
          user: { otpauthUri, secret },
        },
      };

      expect(SetupTwoFactorResultSchema.safeParse(payload)).toEqual({
        success: true,
        data: payload,
      });
    });

    it.each([
      ['an empty URI', { otpauthUri: '', secret }],
      ['an empty secret', { otpauthUri, secret: '' }],
      ['a missing secret', { otpauthUri }],
      ['a null URI', { otpauthUri: null, secret }],
    ])('rejects a setup user with %s', async (_name, user) => {
      const { SetupTwoFactorResultSchema } = await loadSchemas();

      expect(SetupTwoFactorResultSchema.safeParse({ setupTwoFactorUser: { user } }).success).toBe(
        false
      );
    });

    it('accepts the generated confirm and regenerate shapes', async () => {
      const { ConfirmTwoFactorResultSchema, RegenerateRecoveryCodesResultSchema } =
        await loadSchemas();
      const confirm = { confirmTwoFactorUser: { user: { recoveryCodes: codes } } };
      const regenerate = { regenerateRecoveryCodesUser: { user: { recoveryCodes: codes } } };

      expect(ConfirmTwoFactorResultSchema.safeParse(confirm)).toEqual({
        success: true,
        data: confirm,
      });
      expect(RegenerateRecoveryCodesResultSchema.safeParse(regenerate)).toEqual({
        success: true,
        data: regenerate,
      });
    });

    it('accepts a set of one one-character code', async () => {
      const { ConfirmTwoFactorResultSchema, RegenerateRecoveryCodesResultSchema } =
        await loadSchemas();
      const user = { recoveryCodes: ['A'] };

      expect(
        ConfirmTwoFactorResultSchema.safeParse({ confirmTwoFactorUser: { user } }).success
      ).toBe(true);
      expect(
        RegenerateRecoveryCodesResultSchema.safeParse({ regenerateRecoveryCodesUser: { user } })
          .success
      ).toBe(true);
    });

    it.each([
      ['an empty list', []],
      ['a list holding a blank code', [code, '']],
      ['a string', code],
      ['an object', { 0: code }],
      ['an array holding a number', [code, 7]],
      ['null', null],
      ['undefined', undefined],
    ])('rejects recovery codes given as %s', async (_name, recoveryCodes) => {
      const { ConfirmTwoFactorResultSchema, RegenerateRecoveryCodesResultSchema } =
        await loadSchemas();

      expect(
        ConfirmTwoFactorResultSchema.safeParse({
          confirmTwoFactorUser: { user: { recoveryCodes } },
        }).success
      ).toBe(false);
      expect(
        RegenerateRecoveryCodesResultSchema.safeParse({
          regenerateRecoveryCodesUser: { user: { recoveryCodes } },
        }).success
      ).toBe(false);
    });

    it('accepts the generated disable shape and rejects a non-boolean success', async () => {
      const { DisableTwoFactorResultSchema } = await loadSchemas();
      const payload = { disableTwoFactorUser: { user: { success: true } } };

      expect(DisableTwoFactorResultSchema.safeParse(payload)).toEqual({
        success: true,
        data: payload,
      });
      expect(
        DisableTwoFactorResultSchema.safeParse({
          disableTwoFactorUser: { user: { success: 'yes' } },
        }).success
      ).toBe(false);
    });

    it.each([
      ['SetupTwoFactorResultSchema', 'setupTwoFactorUser'],
      ['ConfirmTwoFactorResultSchema', 'confirmTwoFactorUser'],
      ['DisableTwoFactorResultSchema', 'disableTwoFactorUser'],
      ['RegenerateRecoveryCodesResultSchema', 'regenerateRecoveryCodesUser'],
    ] as const)('accepts a nullish %s envelope', async (schema, field) => {
      const schemas = await loadSchemas();

      expect(schemas[schema].safeParse(undefined).success).toBe(true);
      expect(schemas[schema].safeParse(null).success).toBe(true);
      expect(schemas[schema].safeParse({ [field]: null }).success).toBe(true);
      expect(schemas[schema].safeParse({ [field]: { user: null } }).success).toBe(true);
    });
  });

  it('keeps the four providers of the identity list and drops any other', async () => {
    const { SocialIdentitiesResultSchema: schema } = await loadSchemas();
    const edges = ['google', 'apple', 'facebook', 'Google', 'github', 'twitter'].map(
      (provider) => ({ node: { provider } })
    );

    expect(schema.parse({ socialIdentities: { edges } })).toEqual([
      'google',
      'facebook',
      'github',
      'twitter',
    ]);
  });

  it.each([
    ['an empty page', { socialIdentities: { edges: [] } }],
    ['no edges', { socialIdentities: { edges: null } }],
    ['no connection', { socialIdentities: null }],
    ['an empty edge', { socialIdentities: { edges: [null] } }],
    ['an edge without its node', { socialIdentities: { edges: [{ node: null }] } }],
  ])('reads %s as no linked provider', async (_name, payload) => {
    const { SocialIdentitiesResultSchema: schema } = await loadSchemas();

    expect(schema.parse(payload)).toEqual([]);
  });

  it.each([
    undefined,
    null,
    {},
    { socialIdentities: {} },
    { socialIdentities: { edges: [{}] } },
    { socialIdentities: { edges: [{ node: {} }] } },
    { socialIdentities: { edges: [{ node: { provider: 1 } }] } },
  ])('rejects the identity list %j', async (payload) => {
    const { SocialIdentitiesResultSchema: schema } = await loadSchemas();

    expect(schema.safeParse(payload).success).toBe(false);
  });

  it.each(['https://provider.example/authorize?a=b', 'http://localhost:8080/consent'])(
    'accepts a link start that leaves for %s',
    async (url) => {
      const { SocialLinkStartResultSchema: schema } = await loadSchemas();

      expect(schema.parse({ authorization_url: url, extra: 1 })).toStrictEqual({
        authorization_url: url,
      });
    }
  );

  it.each([
    ['a script URL', 'javascript:alert(1)'],
    ['a scheme that ends like http', 'xhttp://provider.example'],
    ['a scheme that starts like https', 'httpsx://provider.example'],
    ['a relative URL', '/authorize'],
    ['no URL', undefined],
  ])('rejects a link start that leaves for %s', async (_name, url) => {
    const { SocialLinkStartResultSchema: schema } = await loadSchemas();

    expect(schema.safeParse({ authorization_url: url }).success).toBe(false);
  });

  it.each([
    [{}, {}],
    [
      { detail: 'Re-authentication required.', status: 403 },
      { detail: 'Re-authentication required.' },
    ],
    [{ error_code: 'provider_already_linked' }, { error_code: 'provider_already_linked' }],
  ])('reads the problem %j', async (payload, expected) => {
    const { SocialLinkProblemSchema: schema } = await loadSchemas();

    expect(schema.parse(payload)).toStrictEqual(expected);
  });

  it.each([null, { detail: 1 }, { error_code: false }])(
    'rejects the problem %j',
    async (payload) => {
      const { SocialLinkProblemSchema: schema } = await loadSchemas();

      expect(schema.safeParse(payload).success).toBe(false);
    }
  );

  it.each([
    null,
    { unlinkSocialIdentityUser: null },
    { unlinkSocialIdentityUser: { user: null } },
    { unlinkSocialIdentityUser: { user: { success: true } } },
    { unlinkSocialIdentityUser: { user: { success: false } } },
  ])('accepts the contract-legal unlink %j', async (payload) => {
    const { UnlinkSocialIdentityResultSchema: schema } = await loadSchemas();

    expect(schema.parse(payload)).toEqual(payload);
  });

  it.each([
    undefined,
    {},
    { unlinkSocialIdentityUser: {} },
    { unlinkSocialIdentityUser: { user: {} } },
    { unlinkSocialIdentityUser: { user: { success: 'yes' } } },
  ])('rejects the unlink %j', async (payload) => {
    const { UnlinkSocialIdentityResultSchema: schema } = await loadSchemas();

    expect(schema.safeParse(payload).success).toBe(false);
  });

  it('keeps the set-password payload with its user node', async () => {
    const { SetPasswordResultSchema } = await loadSchemas();
    const payload = { setPasswordUser: { user: buildUserNode() } };

    expect(SetPasswordResultSchema.parse(payload)).toEqual(payload);
  });
});
