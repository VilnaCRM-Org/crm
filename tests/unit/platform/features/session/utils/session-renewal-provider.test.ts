import { SessionRenewalProvider } from '@/platform/features/session/utils/session-renewal-provider';
import type { SessionRenewer } from '@vilnacrm/platform-module/session/types';

const renewer = (): SessionRenewer & { refresh: jest.Mock; signOut: jest.Mock } => ({
  refresh: jest.fn().mockResolvedValue('refreshed'),
  signOut: jest.fn().mockResolvedValue(undefined),
});

describe('SessionRenewalProvider', () => {
  it('answers refused and signs nobody out while no renewer is provided', async () => {
    const renewal = new SessionRenewalProvider();

    await expect(renewal.refresh()).resolves.toBe('refused');
    await expect(renewal.signOut('access')).resolves.toBeUndefined();
  });

  it('hands refresh and sign-out to the provided renewer', async () => {
    const renewal = new SessionRenewalProvider();
    const provided = renewer();

    renewal.provide(provided);

    await expect(renewal.refresh()).resolves.toBe('refreshed');
    await renewal.signOut('access');
    expect(provided.refresh).toHaveBeenCalledTimes(1);
    expect(provided.signOut).toHaveBeenCalledWith('access');
  });

  it('forgets the renewer once it is provided as null', async () => {
    const renewal = new SessionRenewalProvider();
    const provided = renewer();
    renewal.provide(provided);

    renewal.provide(null);

    await expect(renewal.refresh()).resolves.toBe('refused');
    await renewal.signOut('access');
    expect(provided.refresh).not.toHaveBeenCalled();
    expect(provided.signOut).not.toHaveBeenCalled();
  });

  it('passes a rejected renewer sign-out on to its caller', async () => {
    const renewal = new SessionRenewalProvider();
    const provided = renewer();
    provided.signOut.mockRejectedValue(new Error('offline'));
    renewal.provide(provided);

    await expect(renewal.signOut('access')).rejects.toThrow('offline');
  });

  it.each<[string, string | null, string | null, string, number]>([
    ['a signed-out session', 'access', null, 'refused', 0],
    ['the current token', 'access', 'access', 'refreshed', 1],
    ['a token another refresh replaced', 'older', 'newer', 'refreshed', 0],
  ])('answers a rejected %s', async (_label, token, current, expected, refreshes) => {
    const renewal = new SessionRenewalProvider();
    const provided = renewer();
    renewal.provide(provided);

    await expect(renewal.rejected(token, current)).resolves.toBe(expected);
    expect(provided.refresh).toHaveBeenCalledTimes(refreshes);
  });

  it('answers refused for any rejected token while no renewer is provided', async () => {
    const renewal = new SessionRenewalProvider();

    await expect(renewal.rejected('access', 'access')).resolves.toBe('refused');
    await expect(renewal.rejected('older', 'newer')).resolves.toBe('refused');
  });
});
