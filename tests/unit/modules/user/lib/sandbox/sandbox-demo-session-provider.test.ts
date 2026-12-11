import sandboxDemoSessionProvider, {
  SandboxDemoSessionProvider,
} from '@/modules/user/lib/sandbox/sandbox-demo-session-provider';
import { buildEmail, buildPassword } from '@tests/builders';
import sandboxDemoRestoreSource, {
  SandboxDemoRestoreSource,
} from '@vilnacrm/platform-module/session/sandbox-demo-restore-source';

const DEMO_EMAIL = 'demo@vilnacrm.com';
const DEMO_PASSWORD = 'Demo1234';
const DEMO_SESSION = { email: DEMO_EMAIL, token: 'sandbox-demo-session-token' };
const STORAGE_KEY = 'vilnacrm.sandbox-demo-session';
const demoCredentials = { email: DEMO_EMAIL, password: DEMO_PASSWORD };

const restoreSource = (active: boolean): SandboxDemoRestoreSource & { remember: jest.Mock } => {
  const source = new SandboxDemoRestoreSource({ localStorage });
  jest.spyOn(source, 'active').mockReturnValue(active);
  return Object.assign(source, { remember: jest.fn().mockReturnValue(true) });
};

describe('SandboxDemoSessionProvider', () => {
  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    jest.restoreAllMocks();
  });

  it('signs the published demo credentials in and remembers the demo session', () => {
    const source = restoreSource(true);

    expect(new SandboxDemoSessionProvider(source).signIn(demoCredentials)).toEqual(DEMO_SESSION);
    expect(source.remember).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['another email', { email: buildEmail(), password: DEMO_PASSWORD }],
    ['another password', { email: DEMO_EMAIL, password: buildPassword() }],
    ['an upper-cased email', { email: DEMO_EMAIL.toUpperCase(), password: DEMO_PASSWORD }],
    ['a lower-cased password', { email: DEMO_EMAIL, password: DEMO_PASSWORD.toLowerCase() }],
  ])('rejects %s and remembers nothing', (_label, credentials) => {
    const source = restoreSource(true);

    expect(new SandboxDemoSessionProvider(source).signIn(credentials)).toBeNull();
    expect(source.remember).not.toHaveBeenCalled();
  });

  it('matches the published demo credentials without remembering them', () => {
    const source = restoreSource(true);
    const provider = new SandboxDemoSessionProvider(source);

    expect(provider.match(demoCredentials)).toEqual(DEMO_SESSION);
    expect(source.remember).not.toHaveBeenCalled();
  });

  it('refuses the demo credentials where the sandbox restore source is inert', () => {
    const source = restoreSource(false);
    const provider = new SandboxDemoSessionProvider(source);

    expect(provider.match(demoCredentials)).toBeNull();
    expect(provider.signIn(demoCredentials)).toBeNull();
    expect(source.remember).not.toHaveBeenCalled();
  });

  it('signs in the same token the platform restore source restores after a reload', () => {
    const session = sandboxDemoSessionProvider.signIn(demoCredentials);

    expect(localStorage.getItem(STORAGE_KEY)).toBe(DEMO_EMAIL);
    expect(sandboxDemoRestoreSource.restore()).toBe(session?.token);
  });
});
