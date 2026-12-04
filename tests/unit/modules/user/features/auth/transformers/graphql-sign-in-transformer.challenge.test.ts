import 'reflect-metadata';

import type { CompleteTwoFactorUserMutation } from '@/api/generated/graphql';
import type {
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';
import GraphQLSignInTransformer from '@auth/transformers/graphql-sign-in-transformer';
import type { ChallengeFailureReason } from '@auth/types/two-factor/challenge';
import { buildToken } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';

const NO_VIOLATIONS = { items: [], complete: true };

const failure = (
  reason: UserServiceFailureReason,
  status: number | null = null
): UserServiceFailure => ({ reason, status, violations: NO_VIOLATIONS });

const completion = (
  fields: Partial<
    NonNullable<NonNullable<CompleteTwoFactorUserMutation['completeTwoFactorUser']>['user']>
  >
): CompleteTwoFactorUserMutation => ({
  completeTwoFactorUser: {
    user: {
      twoFactorEnabled: true,
      accessToken: null,
      refreshToken: null,
      recoveryCodesRemaining: null,
      ...fields,
    },
  },
});

const REASONS_BY_OUTCOME: Record<ChallengeFailureReason, readonly UserServiceFailureReason[]> = {
  invalid_code: ['invalid_code', 'violation'],
  expired_session: ['expired_session', 'unauthenticated'],
  locked: ['locked'],
  rate_limited: ['rate_limited'],
  network: ['network', 'aborted'],
  server: [
    'server',
    'unknown',
    'access_denied',
    'invalid_password',
    'setup_not_initiated',
    'already_enabled',
    'not_enabled',
    'reauth_required',
  ],
};

const FAILURE_ROWS = (Object.keys(REASONS_BY_OUTCOME) as ChallengeFailureReason[]).flatMap(
  (expected) => REASONS_BY_OUTCOME[expected].map((reason) => [reason, expected] as const)
);

describe('GraphQLSignInTransformer.toChallengeResult', () => {
  const transformer = new GraphQLSignInTransformer();

  it.each([[0], [1], [2], [7], [null]])(
    'turns a payload with a token and recoveryCodesRemaining %p into a completed outcome',
    (remaining) => {
      const token = buildToken();
      const refreshToken = buildToken();

      expect(
        transformer.toChallengeResult(
          completion({ accessToken: token, refreshToken, recoveryCodesRemaining: remaining })
        )
      ).toEqual({ kind: 'completed', token, refreshToken, recoveryCodesRemaining: remaining });
    }
  );

  it('drops an empty refresh token from a completed outcome', () => {
    const token = buildToken();

    expect(
      transformer.toChallengeResult(completion({ accessToken: token, refreshToken: '' }))
    ).toEqual({ kind: 'completed', token, refreshToken: null, recoveryCodesRemaining: null });
  });

  it('keeps a completed outcome when twoFactorEnabled is absent', () => {
    const token = buildToken();

    expect(
      transformer.toChallengeResult(completion({ twoFactorEnabled: null, accessToken: token }))
    ).toEqual({ kind: 'completed', token, refreshToken: null, recoveryCodesRemaining: null });
  });

  it.each<[string, CompleteTwoFactorUserMutation | null | undefined]>([
    ['no payload', null],
    ['an undefined payload', undefined],
    ['no completion', { completeTwoFactorUser: null }],
    ['no user', { completeTwoFactorUser: { user: null } }],
    ['no token', completion({ accessToken: null })],
    ['an empty token', completion({ accessToken: '' })],
  ])('turns %s into the server failure', (_label, payload) => {
    expect(transformer.toChallengeResult(payload)).toEqual({ kind: 'failed', reason: 'server' });
  });
});

describe('GraphQLSignInTransformer.toChallengeResult schema', () => {
  const loadTransformer = async (): Promise<GraphQLSignInTransformer> => {
    const Loaded = await loadIsolated(
      async () => (await import('@auth/transformers/graphql-sign-in-transformer')).default
    );
    return new Loaded();
  };

  const wire = (value: unknown): CompleteTwoFactorUserMutation => JSON.parse(JSON.stringify(value));
  const node = (fields: object): CompleteTwoFactorUserMutation =>
    wire({ completeTwoFactorUser: { user: { twoFactorEnabled: true, ...fields } } });

  it.each<[string, CompleteTwoFactorUserMutation]>([
    ['a numeric token', node({ accessToken: 42 })],
    ['an object token', node({ accessToken: { value: buildToken() } })],
    ['a numeric refresh token', node({ accessToken: buildToken(), refreshToken: 42 })],
    [
      'a string recoveryCodesRemaining',
      node({ accessToken: buildToken(), recoveryCodesRemaining: '2' }),
    ],
    [
      'a negative recoveryCodesRemaining',
      node({ accessToken: buildToken(), recoveryCodesRemaining: -1 }),
    ],
    [
      'a fractional recoveryCodesRemaining',
      node({ accessToken: buildToken(), recoveryCodesRemaining: 1.5 }),
    ],
    ['a string user', wire({ completeTwoFactorUser: { user: 'user' } })],
    ['a string completion', wire({ completeTwoFactorUser: 'done' })],
    ['a string payload', wire('payload')],
  ])('turns %s into the server failure', async (_label, payload) => {
    const loaded = await loadTransformer();

    expect(loaded.toChallengeResult(payload)).toEqual({ kind: 'failed', reason: 'server' });
  });

  it('parses a valid completion inside the test', async () => {
    const loaded = await loadTransformer();
    const token = buildToken();

    const refreshToken = buildToken();

    expect(
      loaded.toChallengeResult(
        node({ accessToken: token, refreshToken, recoveryCodesRemaining: 3 })
      )
    ).toEqual({ kind: 'completed', token, refreshToken, recoveryCodesRemaining: 3 });
    expect(loaded.toChallengeResult(node({ accessToken: token }))).toEqual({
      kind: 'completed',
      token,
      refreshToken: null,
      recoveryCodesRemaining: null,
    });
  });
});

describe('GraphQLSignInTransformer.toChallengeFailure', () => {
  const transformer = new GraphQLSignInTransformer();

  it.each(FAILURE_ROWS)('maps the %s reason to the %s outcome', (reason, expected) => {
    expect(transformer.toChallengeFailure(failure(reason, 400))).toEqual({
      kind: 'failed',
      reason: expected,
    });
  });

  it.each<UserServiceFailureReason>(['expired_session', 'unauthenticated'])(
    'maps a %s reason with status 401 to the expired_session outcome (FR-20)',
    (reason) => {
      expect(transformer.toChallengeFailure(failure(reason, 401))).toEqual({
        kind: 'failed',
        reason: 'expired_session',
      });
    }
  );

  it('decides on the reason, never on a 401 status alone', () => {
    expect(transformer.toChallengeFailure(failure('unknown', 401))).toEqual({
      kind: 'failed',
      reason: 'server',
    });
  });

  it('keeps a 401 invalid_code answer as the wrong-code outcome (FR-19)', () => {
    expect(transformer.toChallengeFailure(failure('invalid_code', 401))).toEqual({
      kind: 'failed',
      reason: 'invalid_code',
    });
  });

  it('loads the same table when the module evaluates inside the test', async () => {
    const Loaded = await loadIsolated(
      async () => (await import('@auth/transformers/graphql-sign-in-transformer')).default
    );
    const loaded = new Loaded();

    expect(FAILURE_ROWS.map(([reason]) => loaded.toChallengeFailure(failure(reason)))).toEqual(
      FAILURE_ROWS.map(([, expected]) => ({ kind: 'failed', reason: expected }))
    );
  });
});
