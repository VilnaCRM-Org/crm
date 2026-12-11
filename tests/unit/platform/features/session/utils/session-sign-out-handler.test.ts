import sessionRenewalProvider, {
  SessionRenewalProvider,
} from '@/platform/features/session/utils/session-renewal-provider';
import sessionSignOutHandler, {
  SessionSignOutHandler,
} from '@/platform/features/session/utils/session-sign-out-handler';
import observabilityCore from '@vilnacrm/platform-module/observability';
import sessionStore from '@vilnacrm/platform-module/session';

import { buildToken } from '../../../utils/builders';
import resetPlatformStores from '../../../utils/reset-platform-stores';

describe('SessionSignOutHandler', () => {
  beforeEach(() => resetPlatformStores());
  afterEach(() => {
    jest.restoreAllMocks();
    resetPlatformStores();
  });

  it('signs the held token out through the renewer, then ends the session', async () => {
    const token = buildToken();
    const order: string[] = [];
    const signOut = jest.fn(async (): Promise<void> => {
      order.push(`renewer:${String(sessionStore.token() === token)}`);
    });
    sessionStore.provide({ refresh: jest.fn(), signOut });
    sessionStore.establish({ token, refreshToken: null });
    const end = jest.spyOn(sessionStore, 'end').mockImplementation(() => order.push('end'));

    await sessionSignOutHandler.run();

    expect(signOut).toHaveBeenCalledWith(token);
    expect(end).toHaveBeenCalledWith('signed-out');
    expect(order).toEqual(['renewer:true', 'end']);
  });

  it('captures a renewer whose sign-out rejects and still ends the session', async () => {
    const failure = new Error('offline');
    const capture = jest
      .spyOn(observabilityCore, 'captureError')
      .mockImplementation(() => undefined);
    sessionStore.provide({ refresh: jest.fn(), signOut: jest.fn().mockRejectedValue(failure) });
    sessionStore.establish({ token: buildToken(), refreshToken: null });

    await sessionSignOutHandler.run();

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'session:sign-out' });
    expect(sessionStore.token()).toBeNull();
  });

  it('ends the session locally with no renewer provided', async () => {
    sessionStore.establish({ token: buildToken(), refreshToken: null });

    await sessionSignOutHandler.run();

    expect(sessionStore.token()).toBeNull();
  });

  it('asks no renewer to sign out a session that holds no token', async () => {
    const renewal = new SessionRenewalProvider();
    const signOut = jest.spyOn(renewal, 'signOut');
    const end = jest.spyOn(sessionStore, 'end');

    await new SessionSignOutHandler(sessionStore, renewal).run();

    expect(signOut).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledWith('signed-out');
    expect(sessionRenewalProvider).not.toBe(renewal);
  });
});
