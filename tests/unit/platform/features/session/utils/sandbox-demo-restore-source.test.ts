import sandboxDemoRestoreSource, {
  SandboxDemoRestoreSource,
} from '@vilnacrm/platform-module/session/sandbox-demo-restore-source';
import type { SandboxDemoHost } from '@vilnacrm/platform-module/session/types';

import { buildEmail } from '../../../utils/builders';

const DEMO_EMAIL = 'demo@vilnacrm.com';
const DEMO_TOKEN = 'sandbox-demo-session-token';
const STORAGE_KEY = 'vilnacrm.sandbox-demo-session';
const SANDBOX_HOST =
  'sandbox-crm-prod-feat-309-error-pages-f5c76b8f.s3-website.eu-central-1.amazonaws.com';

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

const sourceOn = (
  hostname: string | null,
  localStorage: SandboxDemoHost['localStorage'] = fakeStorage()
): SandboxDemoRestoreSource =>
  new SandboxDemoRestoreSource(
    hostname === null ? { localStorage } : { location: { hostname }, localStorage }
  );

describe('SandboxDemoRestoreSource', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    Object.defineProperty(process, 'env', { configurable: true, value: originalEnv });
    localStorage.removeItem(STORAGE_KEY);
  });

  describe('outside a production build', () => {
    it('is active and remembers only the demo email', () => {
      const storage = fakeStorage();
      const source = sourceOn('localhost', storage);

      expect(source.active()).toBe(true);
      expect(source.remember()).toBe(true);
      expect([...storage.entries.entries()]).toEqual([[STORAGE_KEY, DEMO_EMAIL]]);
    });

    it('reports a marker the browser refuses to store', () => {
      expect(sourceOn('localhost', throwingStorage()).remember()).toBe(false);
    });

    it('restores the demo token only for the remembered demo email', () => {
      expect(sourceOn('localhost', fakeStorage({ [STORAGE_KEY]: DEMO_EMAIL })).restore()).toBe(
        DEMO_TOKEN
      );
      expect(
        sourceOn('localhost', fakeStorage({ [STORAGE_KEY]: buildEmail() })).restore()
      ).toBeNull();
      expect(sourceOn('localhost').restore()).toBeNull();
      expect(sourceOn('localhost', throwingStorage()).restore()).toBeNull();
    });

    it('forgets the marker and reports whether it could', () => {
      const storage = fakeStorage({ [STORAGE_KEY]: DEMO_EMAIL, other: 'kept' });

      expect(sourceOn('localhost', storage).forget()).toBe(true);
      expect(storage.entries.has(STORAGE_KEY)).toBe(false);
      expect(storage.entries.get('other')).toBe('kept');
      expect(sourceOn('localhost', throwingStorage()).forget()).toBe(false);
    });

    it('reads the browser location and storage by default', () => {
      expect(sandboxDemoRestoreSource.remember()).toBe(true);
      expect(localStorage.getItem(STORAGE_KEY)).toBe(DEMO_EMAIL);
      expect(sandboxDemoRestoreSource.restore()).toBe(DEMO_TOKEN);

      expect(sandboxDemoRestoreSource.forget()).toBe(true);
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
      expect(sandboxDemoRestoreSource.restore()).toBeNull();
    });
  });

  describe('in a production build', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'production';
    });

    it.each([
      ['the S3 website endpoint of a pull-request sandbox', SANDBOX_HOST],
      [
        'a dash-style S3 website endpoint',
        'sandbox-crm-prod-main.s3-website-us-east-1.amazonaws.com',
      ],
    ])('is active and restores on %s', (_label, hostname) => {
      const source = sourceOn(hostname, fakeStorage({ [STORAGE_KEY]: DEMO_EMAIL }));

      expect(source.active()).toBe(true);
      expect(source.restore()).toBe(DEMO_TOKEN);
    });

    it.each([
      ['the production domain', 'crm.vilnacrm.com'],
      ['localhost', 'localhost'],
      ['a look-alike outside AWS', 'sandbox-crm-x.evil.com'],
      ['a path that only mentions the prefix', 'evil.com/sandbox-crm-'],
      ['an S3 website of another bucket', 'other-crm.s3-website.eu-central-1.amazonaws.com'],
      ['a sandbox bucket that is not a website', 'sandbox-crm-x.s3.eu-central-1.amazonaws.com'],
      ['a non-S3 AWS host', 'sandbox-crm-x.ec2.amazonaws.com'],
      ['a near-miss website label', 'sandbox-crm-x.s3-websites.eu-central-1.amazonaws.com'],
      ['an AWS-looking suffix', 'sandbox-crm-x.s3-website.eu-central-1.amazonaws.com.evil.com'],
      ['an empty hostname', ''],
    ])('is inert on %s', (_label, hostname) => {
      const source = sourceOn(hostname, fakeStorage({ [STORAGE_KEY]: DEMO_EMAIL }));

      expect(source.active()).toBe(false);
      expect(source.restore()).toBeNull();
    });

    it('is inert where there is no location at all', () => {
      const source = sourceOn(null, fakeStorage({ [STORAGE_KEY]: DEMO_EMAIL }));

      expect(source.active()).toBe(false);
      expect(source.restore()).toBeNull();
    });
  });
});
