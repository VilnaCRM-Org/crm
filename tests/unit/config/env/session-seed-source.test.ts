import preloadedAuthTokenSeed from '@/config/env/preloaded-auth-token';
import sessionSeedSource, { SessionSeedSource } from '@/config/env/session-seed-source';
import type { SessionRestoreSource, SessionTokenSeed } from '@/config/env/types/session-seed';
import sandboxDemoRestoreSource from '@vilnacrm/crm-platform/session/sandbox-demo-restore-source';

const DEMO_TOKEN = 'restored-token';

const restoring = (token: string | null): SessionRestoreSource => ({
  restore: jest.fn(() => token),
});

const seeding = (token: string | null): SessionTokenSeed => ({ read: jest.fn(() => token) });

describe('SessionSeedSource', () => {
  it('returns the demo-restore token before the preloaded seed', () => {
    const seed = seeding('preloaded-token');

    expect(new SessionSeedSource(restoring(DEMO_TOKEN), seed).read()).toBe('restored-token');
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
      .spyOn(sandboxDemoRestoreSource, 'restore')
      .mockReturnValueOnce(DEMO_TOKEN)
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
