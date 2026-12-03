import { buildToken } from '@tests/builders';

/**
 * The schemas are module-level values; importing inside each test keeps their construction
 * under test (see response-schemas.test.ts).
 */
describe('social sign-in REST schemas', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  describe('SocialCallbackPayloadSchema', () => {
    it('keeps a direct sign-in with both tokens', async () => {
      const { SocialCallbackPayloadSchema } = await import('@auth/utils/response-schemas');
      const body = {
        '2fa_enabled': false,
        access_token: buildToken(),
        refresh_token: buildToken(),
      };

      expect(SocialCallbackPayloadSchema.parse(body)).toEqual(body);
    });

    it('keeps a pending two-factor session', async () => {
      const { SocialCallbackPayloadSchema } = await import('@auth/utils/response-schemas');
      const body = { '2fa_enabled': true, pending_session_id: buildToken() };

      expect(SocialCallbackPayloadSchema.parse(body)).toEqual(body);
    });

    it.each([
      ['no 2fa_enabled flag', { access_token: 'a', refresh_token: 'r' }],
      ['a null 2fa_enabled flag', { '2fa_enabled': null, access_token: 'a', refresh_token: 'r' }],
      ['an empty access token', { '2fa_enabled': false, access_token: '', refresh_token: 'r' }],
      ['an empty refresh token', { '2fa_enabled': false, access_token: 'a', refresh_token: '' }],
      ['no refresh token', { '2fa_enabled': false, access_token: 'a' }],
      ['an empty pending session', { '2fa_enabled': true, pending_session_id: '' }],
      ['a challenge with tokens only', { '2fa_enabled': true, access_token: 'a' }],
    ])('rejects %s', async (_label, body) => {
      const { SocialCallbackPayloadSchema } = await import('@auth/utils/response-schemas');

      expect(SocialCallbackPayloadSchema.safeParse(body).success).toBe(false);
    });
  });

  describe('SocialProblemSchema', () => {
    it('reads the error code of a problem', async () => {
      const { SocialProblemSchema } = await import('@auth/utils/response-schemas');

      expect(
        SocialProblemSchema.parse({ status: 409, error_code: 'social_identity_unlinked' })
      ).toEqual({ error_code: 'social_identity_unlinked' });
    });

    it('accepts a problem without a code, and refuses a code that is not a string', async () => {
      const { SocialProblemSchema } = await import('@auth/utils/response-schemas');

      expect(SocialProblemSchema.parse({ status: 500 })).toEqual({});
      expect(SocialProblemSchema.safeParse({ error_code: 409 }).success).toBe(false);
    });
  });
});
