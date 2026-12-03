import type {
  ClientMutationInput,
  CompleteTwoFactorInput,
  SignInUserInput,
  TwoFactorCodeInput,
  TwoFactorPayload,
  TwoFactorPayloadData,
} from './types';
import { recordSignIn } from './profile-account';
import { issueSessionTokens } from './session-tokens';
import { isValidEmail, MAX_EMAIL_LENGTH, rejectFieldViolation } from './violations';

const TOTP_CODE_REGEX = /^\d{6}$/u;
const RECOVERY_CODE_REGEX = /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/u;

const CHALLENGE_LOCAL_PART = '2fa';

const MOCK_PAYLOAD_ID = '/api/users/0193a9e2-7c1d-7d8e-9f3a-5b6c7d8e9f01';
const MOCK_PENDING_SESSION_ID = '01JAQZ8M3K5N7P9R2T4V6X8Z0B';
const MOCK_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const MOCK_OTPAUTH_URI = `otpauth://totp/VilnaCRM%3Aolena.petrenko%40example.com?secret=${MOCK_SECRET}&issuer=VilnaCRM`;
const MOCK_RECOVERY_CODES: readonly string[] = [
  'AB12-CD34',
  'EF56-GH78',
  'JK90-LM12',
  'NP34-QR56',
  'ST78-UV90',
  'WX12-YZ34',
  'AB56-CD78',
  'EF90-GH12',
];

const BLANK_PAYLOAD_DATA: TwoFactorPayloadData = {
  id: MOCK_PAYLOAD_ID,
  _id: MOCK_PAYLOAD_ID,
  success: true,
  twoFactorEnabled: null,
  accessToken: null,
  refreshToken: null,
  pendingSessionId: null,
  otpauthUri: null,
  secret: null,
  recoveryCodes: [],
  recoveryCodesRemaining: null,
  warning: null,
};

export const twoFactorPayload = (
  data: Partial<TwoFactorPayloadData>,
  { clientMutationId }: ClientMutationInput
): TwoFactorPayload => ({
  user: { ...BLANK_PAYLOAD_DATA, ...data },
  clientMutationId: clientMutationId ?? null,
});

export const rejectBlank = (property: string, value: string): void => {
  if (value.trim() === '') rejectFieldViolation(property, 'This value should not be blank.');
};

export const isWellFormedTwoFactorCode = (code: string): boolean =>
  [TOTP_CODE_REGEX, RECOVERY_CODE_REGEX].some((shape) => shape.test(code));

const rejectMalformedCode = (code: string, shapes: readonly RegExp[]): void => {
  if (!shapes.some((shape) => shape.test(code))) {
    rejectFieldViolation('twoFactorCode', 'This value is not a valid two-factor code.');
  }
};

let accountTwoFactorEnabled = false;

const recordTwoFactor = (enabled: boolean): void => {
  accountTwoFactorEnabled = enabled;
};

export const twoFactorEnabledOfAccount = (): boolean => accountTwoFactorEnabled;

export const resetAccountTwoFactor = (): void => recordTwoFactor(false);

const requiresChallenge = (email: string): boolean =>
  email.slice(0, email.indexOf('@')).toLowerCase() === CHALLENGE_LOCAL_PART;

export const twoFactorResolvers = {
  Mutation: {
    signInUser: async (
      _: unknown,
      { input }: { input: SignInUserInput }
    ): Promise<TwoFactorPayload> => {
      if (input.email.length > MAX_EMAIL_LENGTH || !isValidEmail(input.email)) {
        rejectFieldViolation('email', 'This value is not a valid email address.');
      }
      rejectBlank('password', input.password);
      recordTwoFactor(requiresChallenge(input.email));
      if (!requiresChallenge(input.email)) recordSignIn(true);
      return twoFactorPayload(
        requiresChallenge(input.email)
          ? { twoFactorEnabled: true, pendingSessionId: MOCK_PENDING_SESSION_ID }
          : { twoFactorEnabled: false, ...issueSessionTokens() },
        input
      );
    },
    completeTwoFactorUser: async (
      _: unknown,
      { input }: { input: CompleteTwoFactorInput }
    ): Promise<TwoFactorPayload> => {
      rejectBlank('pendingSessionId', input.pendingSessionId);
      rejectMalformedCode(input.twoFactorCode, [TOTP_CODE_REGEX, RECOVERY_CODE_REGEX]);
      recordTwoFactor(true);
      recordSignIn(true);
      return twoFactorPayload({ twoFactorEnabled: true, ...issueSessionTokens() }, input);
    },
    setupTwoFactorUser: async (
      _: unknown,
      { input }: { input: ClientMutationInput }
    ): Promise<TwoFactorPayload> =>
      twoFactorPayload({ otpauthUri: MOCK_OTPAUTH_URI, secret: MOCK_SECRET }, input),
    confirmTwoFactorUser: async (
      _: unknown,
      { input }: { input: TwoFactorCodeInput }
    ): Promise<TwoFactorPayload> => {
      rejectMalformedCode(input.twoFactorCode, [TOTP_CODE_REGEX]);
      recordTwoFactor(true);
      return twoFactorPayload({ recoveryCodes: [...MOCK_RECOVERY_CODES] }, input);
    },
    disableTwoFactorUser: async (
      _: unknown,
      { input }: { input: TwoFactorCodeInput }
    ): Promise<TwoFactorPayload> => {
      rejectMalformedCode(input.twoFactorCode, [TOTP_CODE_REGEX, RECOVERY_CODE_REGEX]);
      recordTwoFactor(false);
      return twoFactorPayload({}, input);
    },
    regenerateRecoveryCodesUser: async (
      _: unknown,
      { input }: { input: ClientMutationInput }
    ): Promise<TwoFactorPayload> =>
      twoFactorPayload({ recoveryCodes: [...MOCK_RECOVERY_CODES] }, input),
  },
};
