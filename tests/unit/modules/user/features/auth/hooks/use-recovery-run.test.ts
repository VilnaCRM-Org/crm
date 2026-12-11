import { renderHook } from '@testing-library/react';
import * as React from 'react';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { AbortableRun } from '@/modules/user/types/hooks/use-abortable-submit';
import useRecoveryRun from '@auth/hooks/use-recovery-run';
import type { AuthProviderLoader } from '@auth/stores';
import type { RecoveryProviderStep } from '@auth/types/password-recovery/state';
import { buildEmail } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import observabilityCore from '@vilnacrm/platform-module/observability';
import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';

interface StepCall {
  readonly dto: string;
  readonly signal: AbortSignal;
}

type Step = RecoveryProviderStep<string, StepCall> & jest.Mock;

const providerLoader = (provider: object): AuthProviderLoader =>
  ({ resolve: jest.fn().mockResolvedValue(provider) }) as unknown as AuthProviderLoader;

const echoStep = (): Step =>
  jest.fn(async (_provider: unknown, dto: string, signal: AbortSignal) => ({ dto, signal }));

interface RunProps {
  readonly loader: AuthProviderLoader;
  readonly step: Step;
}

describe('useRecoveryRun', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resolves the recovery provider and hands it the dto and signal', async () => {
    const provider = { name: 'provider' };
    const loader = providerLoader(provider);
    const step = echoStep();
    const dto = buildEmail();
    const { signal } = new AbortController();
    const { result } = renderHook(() => useRecoveryRun(loader, step));

    await expect(result.current(dto, signal)).resolves.toEqual({ dto, signal });

    expect(loader.resolve).toHaveBeenCalledWith(AUTH_TOKENS.PasswordRecoveryProvider);
    expect(step).toHaveBeenCalledWith(provider, dto, signal);
  });

  it('maps a rejected provider load to a retryable network failure', async () => {
    const capture = jest.spyOn(observabilityCore, 'captureError').mockImplementation(() => {});
    const loader = {
      resolve: jest.fn().mockRejectedValue(new Error('chunk failed')),
    } as unknown as AuthProviderLoader;
    const step = echoStep();
    const { result } = renderHook(() => useRecoveryRun(loader, step));

    await expect(result.current(buildEmail(), new AbortController().signal)).resolves.toEqual({
      kind: 'failed',
      failure: { reason: 'network', retryable: true },
    });
    expect(step).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it('maps a token module that fails to load to the same failure, resolving nothing', async () => {
    const failure = new Error('chunk failed');
    const capture = jest.spyOn(observabilityCore, 'captureError').mockImplementation(() => {});
    jest.spyOn(ChunkRetryLoader.prototype, 'load').mockRejectedValueOnce(failure);
    const loader = providerLoader({});
    const step = echoStep();
    const { result } = renderHook(() => useRecoveryRun(loader, step));

    await expect(result.current(buildEmail(), new AbortController().signal)).resolves.toEqual({
      kind: 'failed',
      failure: { reason: 'network', retryable: true },
    });
    expect(loader.resolve).not.toHaveBeenCalled();
    expect(step).not.toHaveBeenCalled();
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:recovery-load' });
  });

  it('builds one token loader per mount and reuses it across that mount', async () => {
    const load = jest.spyOn(ChunkRetryLoader.prototype, 'load');
    const run = async (current: AbortableRun<string, unknown>): Promise<unknown> =>
      current(buildEmail(), new AbortController().signal);
    const view = renderHook(() => useRecoveryRun(providerLoader({}), echoStep()));
    await run(view.result.current);
    view.rerender();
    await run(view.result.current);
    const { result: secondResult } = renderHook(() =>
      useRecoveryRun(providerLoader({}), echoStep())
    );
    await run(secondResult.current);

    const [firstMount, rerendered, secondMount] = load.mock.contexts;
    expect(load).toHaveBeenCalledTimes(3);
    expect(firstMount).toBeInstanceOf(ChunkRetryLoader);
    expect(rerendered).toBe(firstMount);
    expect(secondMount).toBeInstanceOf(ChunkRetryLoader);
    expect(secondMount).not.toBe(firstMount);
  });

  it('keeps one run across renders and rebuilds it for a new loader or step', async () => {
    const first: RunProps = { loader: providerLoader({}), step: echoStep() };
    const { result, rerender } = renderHook(
      (props: RunProps) => useRecoveryRun(props.loader, props.step),
      { initialProps: first }
    );
    const initial = result.current;

    rerender(first);
    expect(result.current).toBe(initial);

    const nextLoader: RunProps = { ...first, loader: providerLoader({}) };
    rerender(nextLoader);
    await result.current(buildEmail(), new AbortController().signal);
    expect(nextLoader.loader.resolve).toHaveBeenCalledTimes(1);
    expect(first.loader.resolve).not.toHaveBeenCalled();

    const nextStep: RunProps = { ...nextLoader, step: echoStep() };
    rerender(nextStep);
    await result.current(buildEmail(), new AbortController().signal);
    expect(nextStep.step).toHaveBeenCalledTimes(1);
    expect(first.step).toHaveBeenCalledTimes(1);
  });
});

describe('useRecoveryRun loaded inside the test', () => {
  it('evaluates the load-failure outcome it returns for a rejected provider load', async () => {
    const freshUseRecoveryRun = await loadIsolated(async () => {
      jest.doMock('react', () => React);
      return (await import('@auth/hooks/use-recovery-run')).default;
    });
    const loader = {
      resolve: jest.fn().mockRejectedValue(new Error('chunk failed')),
    } as unknown as AuthProviderLoader;
    const { result } = renderHook(() => freshUseRecoveryRun(loader, echoStep()));

    await expect(result.current(buildEmail(), new AbortController().signal)).resolves.toEqual({
      kind: 'failed',
      failure: { reason: 'network', retryable: true },
    });
  });
});
