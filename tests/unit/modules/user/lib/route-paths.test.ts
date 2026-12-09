import type USER_ROUTE_PATHS_TYPE from '@/modules/user/lib/route-paths';
import loadIsolated from '@tests/unit/utils/isolated-module';

const loadUserRoutePaths = (): Promise<typeof USER_ROUTE_PATHS_TYPE> =>
  loadIsolated(async () => (await import('@/modules/user/lib/route-paths')).default);

const EXPECTED_USER_ROUTE_PATHS: ReadonlyArray<readonly [string, string]> = [
  ['signUp', '/sign-up'],
  ['signIn', '/sign-in'],
  ['twoFactorChallenge', '/sign-in/two-factor'],
  ['passwordRecovery', '/password-recovery'],
  ['passwordReset', '/password-reset'],
  ['socialCallback', '/auth/callback/:provider'],
  ['socialLinkReturn', '/auth/social-link'],
  ['confirmEmail', '/confirm-email'],
  ['emailChangeConfirm', '/email-change/confirm'],
  ['emailChangeCancel', '/email-change/cancel'],
  ['settings', '/settings'],
];

describe('USER_ROUTE_PATHS', () => {
  it('pins every user module route path value, in order', async () => {
    const USER_ROUTE_PATHS = await loadUserRoutePaths();

    expect(Object.entries(USER_ROUTE_PATHS)).toStrictEqual(EXPECTED_USER_ROUTE_PATHS);
  });

  it('shares no key with the shell route table', async () => {
    const USER_ROUTE_PATHS = await loadUserRoutePaths();
    const { default: ROUTE_PATHS } = await import('@/routes/route-paths');

    expect(Object.keys(USER_ROUTE_PATHS).filter((key) => key in ROUTE_PATHS)).toEqual([]);
  });
});
