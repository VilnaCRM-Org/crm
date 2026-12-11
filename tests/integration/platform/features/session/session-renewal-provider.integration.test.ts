import sessionRenewalProvider from '@/platform/features/session/utils/session-renewal-provider';
import sessionStore from '@vilnacrm/platform-module/session';
import type { SessionRenewer } from '@vilnacrm/platform-module/session/types';

import { buildToken } from '../../../../unit/platform/utils/builders';

const renewer = (): jest.Mocked<SessionRenewer> => ({
  refresh: jest.fn().mockResolvedValue('refreshed'),
  signOut: jest.fn().mockResolvedValue(undefined),
});

describe('the platform renewal behind the session store (integration)', () => {
  beforeEach(() => {
    sessionStore.establish({ token: buildToken(), refreshToken: buildToken() });
  });

  afterEach(() => {
    sessionRenewalProvider.provide(null);
    sessionStore.seed(null);
  });

  it('refreshes on the platform timer through the renewer the session was given', async () => {
    const given = renewer();
    sessionStore.provide(given);

    await expect(sessionRenewalProvider.refresh()).resolves.toBe('refreshed');

    expect(given.refresh).toHaveBeenCalledTimes(1);
  });

  it('answers a timed refresh as refused, asking nothing, once no renewer is left', async () => {
    const given = renewer();
    sessionStore.provide(given);
    sessionRenewalProvider.provide(null);

    await expect(sessionRenewalProvider.refresh()).resolves.toBe('refused');

    expect(given.refresh).not.toHaveBeenCalled();
  });
});
