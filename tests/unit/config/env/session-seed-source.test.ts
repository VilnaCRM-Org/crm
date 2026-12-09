import preloadedAuthTokenSeed from '@/config/env/preloaded-auth-token';
import sandboxDemoSessionProvider from '@/config/env/sandbox-demo-session-provider';
import sessionSeedSource, { SessionSeedSource } from '@/config/env/session-seed-source';
import type { SandboxDemoSession } from '@/config/env/types/sandbox-demo-session';
import type { SessionRestoreSource, SessionTokenSeed } from '@/config/env/types/session-seed';

const DEMO: SandboxDemoSession = { email: 'demo@example.com', token: 'restored-token' };

const restoring = (session: SandboxDemoSession | null): SessionRestoreSource => ({
  restore: jest.fn(() => session),
});

const seeding = (token: string | null): SessionTokenSeed => ({ read: jest.fn(() => token) });

describe('SessionSeedSource', () => {
  it('returns the demo-restore token before the preloaded seed', () => {
    const seed = seeding('preloaded-token');

    expect(new SessionSeedSource(restoring(DEMO), seed).read()).toBe('restored-token');
    expect(seed.read).not.toHaveBeenCalled();
  });

  it('returns the preloaded seed when there is no demo session to restore', () => {
    expect(new SessionSeedSource(restoring(null), seeding('preloaded-token')).read()).toBe(
      'preloaded-token'
    );
  });

  it('returns null when there is neither a demo session nor a seed', () => {
    expect(new SessionSeedSource(restoring(null), seeding(null)).read()).toBeNull();
  });

  it('reads the restore token, the seed and null in turn from the shell singletons', () => {
    const restore = jest
      .spyOn(sandboxDemoSessionProvider, 'restore')
      .mockReturnValueOnce(DEMO)
      .mockReturnValue(null);
    const read = jest
      .spyOn(preloadedAuthTokenSeed, 'read')
      .mockReturnValueOnce('preloaded-token')
      .mockReturnValueOnce(null);

    expect([sessionSeedSource.read(), sessionSeedSource.read(), sessionSeedSource.read()]).toEqual([
      'restored-token',
      'preloaded-token',
      null,
    ]);
    expect(restore).toHaveBeenCalledTimes(3);
    expect(read).toHaveBeenCalledTimes(2);
    restore.mockRestore();
    read.mockRestore();
  });
});
