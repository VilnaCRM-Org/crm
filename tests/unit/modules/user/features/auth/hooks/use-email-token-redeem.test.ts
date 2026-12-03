import { renderHook } from '@testing-library/react';
import * as React from 'react';

import ChunkRetryLoader from '@/lib/reliability/chunk-retry-loader';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import observabilityCore from '@/services/observability/observability-core';
import useEmailTokenRedeem from '@auth/hooks/use-email-token-redeem';
import { AuthProviderLoader } from '@auth/stores';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import { buildEmailToken } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';

const TRANSIENT = { kind: 'failed', reason: 'transient' };

const resolveProvider = (redeem: jest.Mock): jest.SpyInstance =>
  jest.spyOn(AuthProviderLoader.prototype, 'resolve').mockResolvedValue({ redeem });

describe('useEmailTokenRedeem', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each<EmailTokenAction>(['confirm_email', 'confirm_email_change', 'cancel_email_change'])(
    'resolves the e-mail token provider and redeems the token for %s',
    async (action) => {
      const outcome = { kind: 'redeemed' };
      const redeem = jest.fn().mockResolvedValue(outcome);
      const resolve = resolveProvider(redeem);
      const token = buildEmailToken();
      const { result } = renderHook(() => useEmailTokenRedeem(action));

      await expect(result.current(token)).resolves.toBe(outcome);

      expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.EmailTokenProvider);
      expect(redeem).toHaveBeenCalledTimes(1);
      expect(redeem).toHaveBeenCalledWith(action, token);
    }
  );

  it('maps a rejected provider load to a transient failure without capturing it', async () => {
    const capture = jest.spyOn(observabilityCore, 'captureError').mockImplementation(() => {});
    jest
      .spyOn(AuthProviderLoader.prototype, 'resolve')
      .mockRejectedValue(new Error('chunk failed'));
    const { result } = renderHook(() => useEmailTokenRedeem('confirm_email'));

    await expect(result.current(buildEmailToken())).resolves.toEqual(TRANSIENT);
    expect(capture).not.toHaveBeenCalled();
  });

  it('captures a token module that fails to load and resolves nothing', async () => {
    const failure = new Error('chunk failed');
    const capture = jest.spyOn(observabilityCore, 'captureError').mockImplementation(() => {});
    jest.spyOn(ChunkRetryLoader.prototype, 'load').mockRejectedValueOnce(failure);
    const resolve = resolveProvider(jest.fn());
    const { result } = renderHook(() => useEmailTokenRedeem('confirm_email_change'));

    await expect(result.current(buildEmailToken())).resolves.toEqual(TRANSIENT);
    expect(resolve).not.toHaveBeenCalled();
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:email-token-load' });
  });

  it('keeps one redeem across renders and rebuilds it for a new action', async () => {
    const load = jest.spyOn(ChunkRetryLoader.prototype, 'load');
    resolveProvider(jest.fn().mockResolvedValue({ kind: 'redeemed' }));
    const { result, rerender } = renderHook(
      ({ action }: { action: EmailTokenAction }) => useEmailTokenRedeem(action),
      { initialProps: { action: 'confirm_email' } }
    );
    const initial = result.current;
    await initial(buildEmailToken());

    rerender({ action: 'confirm_email' });
    expect(result.current).toBe(initial);
    await result.current(buildEmailToken());

    rerender({ action: 'cancel_email_change' });
    expect(result.current).not.toBe(initial);
    await result.current(buildEmailToken());

    const [first, second, third] = load.mock.contexts;
    expect(first).toBeInstanceOf(ChunkRetryLoader);
    expect(second).toBe(first);
    expect(third).toBe(first);
  });
});

describe('useEmailTokenRedeem loaded inside the test', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('evaluates the transient outcome it returns for a rejected provider load', async () => {
    const fresh = await loadIsolated(async () => {
      jest.doMock('react', () => React);
      const hook = (await import('@auth/hooks/use-email-token-redeem')).default;
      const { AuthProviderLoader: FreshLoader } = await import('@auth/stores');
      return { hook, FreshLoader };
    });
    jest.spyOn(fresh.FreshLoader.prototype, 'resolve').mockRejectedValue(new Error('x'));
    const { result } = renderHook(() => fresh.hook('confirm_email'));

    await expect(result.current(buildEmailToken())).resolves.toEqual(TRANSIENT);
  });
});
