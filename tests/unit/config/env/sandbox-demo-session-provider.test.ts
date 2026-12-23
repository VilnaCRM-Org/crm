import sandboxDemoSessionProvider, {
  SandboxDemoSessionProvider,
} from '@/config/env/sandbox-demo-session-provider';
import type { SandboxDemoHost } from '@/config/env/types/sandbox-demo-session';
import { buildEmail, buildPassword } from '@tests/builders';

const DEMO_EMAIL = 'demo@vilnacrm.com';
const DEMO_PASSWORD = 'Demo1234';
const DEMO_SESSION = { email: DEMO_EMAIL, token: 'sandbox-demo-session-token' };
const STORAGE_KEY = 'vilnacrm.sandbox-demo-session';
const demoCredentials = { email: DEMO_EMAIL, password: DEMO_PASSWORD };

type FakeStorage = SandboxDemoHost['localStorage'] & { readonly entries: Map<string, string> };

const fakeStorage = (initial: Record<string, string> = {}): FakeStorage => {
  const entries = new Map(Object.entries(initial));
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      entries.set(key, value);
    },
    removeItem: (key: string): void => {
      entries.delete(key);
    },
  };
};

const throwingStorage = (): SandboxDemoHost['localStorage'] => ({
  getItem: (): never => {
    throw new Error('storage disabled');
  },
  setItem: (): never => {
    throw new Error('quota exceeded');
  },
  removeItem: (): never => {
    throw new Error('storage disabled');
  },
});

const providerWith = (
  localStorage: SandboxDemoHost['localStorage'] = fakeStorage()
): SandboxDemoSessionProvider => new SandboxDemoSessionProvider({ localStorage });

describe('SandboxDemoSessionProvider', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    Object.defineProperty(process, 'env', { configurable: true, value: originalEnv });
    localStorage.removeItem(STORAGE_KEY);
  });

  describe('outside a production build', () => {
    it('signs the published demo credentials in and remembers the demo email', () => {
      const storage = fakeStorage();

      expect(providerWith(storage).signIn(demoCredentials)).toEqual(DEMO_SESSION);
      expect(storage.entries.get(STORAGE_KEY)).toBe(DEMO_EMAIL);
      expect([...storage.entries.values()]).not.toContain(DEMO_PASSWORD);
    });

    it.each([
      ['another email', { email: buildEmail(), password: DEMO_PASSWORD }],
      ['another password', { email: DEMO_EMAIL, password: buildPassword() }],
      ['an upper-cased email', { email: DEMO_EMAIL.toUpperCase(), password: DEMO_PASSWORD }],
      ['a lower-cased password', { email: DEMO_EMAIL, password: DEMO_PASSWORD.toLowerCase() }],
    ])('rejects %s and remembers nothing', (_label, credentials) => {
      const storage = fakeStorage();

      expect(providerWith(storage).signIn(credentials)).toBeNull();
      expect(storage.entries.size).toBe(0);
    });

    it('matches the published demo credentials without remembering them', () => {
      const storage = fakeStorage();
      const provider = providerWith(storage);

      expect(provider.match(demoCredentials)).toEqual(DEMO_SESSION);
      expect(provider.match({ email: DEMO_EMAIL, password: buildPassword() })).toBeNull();
      expect(provider.match({ email: buildEmail(), password: DEMO_PASSWORD })).toBeNull();
      expect(storage.entries.size).toBe(0);
    });

    it('still signs in when the browser refuses to store the marker', () => {
      expect(providerWith(throwingStorage()).signIn(demoCredentials)).toEqual(DEMO_SESSION);
    });

    it('restores only the remembered demo email', () => {
      expect(providerWith(fakeStorage({ [STORAGE_KEY]: DEMO_EMAIL })).restore()).toEqual(
        DEMO_SESSION
      );
      expect(providerWith(fakeStorage({ [STORAGE_KEY]: buildEmail() })).restore()).toBeNull();
      expect(providerWith().restore()).toBeNull();
      expect(providerWith(throwingStorage()).restore()).toBeNull();
    });

    it('forgets the marker on sign-out and reports whether it could', () => {
      const storage = fakeStorage({ [STORAGE_KEY]: DEMO_EMAIL, other: 'kept' });

      expect(providerWith(storage).signOut()).toBe(true);
      expect(storage.entries.has(STORAGE_KEY)).toBe(false);
      expect(storage.entries.get('other')).toBe('kept');
      expect(providerWith(throwingStorage()).signOut()).toBe(false);
    });

    it('reads the browser storage by default', () => {
      expect(sandboxDemoSessionProvider.signIn(demoCredentials)).toEqual(DEMO_SESSION);
      expect(localStorage.getItem(STORAGE_KEY)).toBe(DEMO_EMAIL);
      expect(sandboxDemoSessionProvider.restore()).toEqual(DEMO_SESSION);

      expect(sandboxDemoSessionProvider.signOut()).toBe(true);
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
      expect(sandboxDemoSessionProvider.restore()).toBeNull();
    });
  });

  describe('in a production build', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'production';
    });

    it('is inert, whatever the browser remembers', () => {
      const provider = providerWith(fakeStorage({ [STORAGE_KEY]: DEMO_EMAIL }));

      expect(provider.signIn(demoCredentials)).toBeNull();
      expect(provider.match(demoCredentials)).toBeNull();
      expect(provider.restore()).toBeNull();
    });

    it('remembers nothing for a refused sign-in', () => {
      const storage = fakeStorage();

      expect(providerWith(storage).signIn(demoCredentials)).toBeNull();
      expect(storage.entries.size).toBe(0);
    });
  });
});
