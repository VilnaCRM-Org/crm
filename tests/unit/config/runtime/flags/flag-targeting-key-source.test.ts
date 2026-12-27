const STORAGE_KEY = 'crm.flags.targetingKey';
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function loadSource(): Promise<{ key: () => string }> {
  jest.resetModules();
  const loaded = await import('@/config/runtime/flags/flag-targeting-key-source');

  return loaded.default;
}

describe('flagTargetingKeySource', () => {
  beforeEach(() => window.sessionStorage.clear());

  afterEach(() => jest.restoreAllMocks());

  it('creates a random id and keeps it for the session', async () => {
    const key = (await loadSource()).key();

    expect(key).toMatch(UUID_V4);
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBe(key);
    expect((await loadSource()).key()).toBe(key);
  });

  it('creates another id for another session', async () => {
    const key = (await loadSource()).key();
    window.sessionStorage.clear();

    expect((await loadSource()).key()).not.toBe(key);
  });

  it.each(['getItem', 'setItem'] as const)('still answers an id when %s throws', async (method) => {
    jest.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    expect((await loadSource()).key()).toMatch(UUID_V4);
  });
});
