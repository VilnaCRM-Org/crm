import { act, renderHook, type RenderHookResult } from '@testing-library/react';

import '../../../setup';
import useAbortableSubmit from '@/modules/user/hooks/use-abortable-submit';
import type { AbortableSubmit } from '@/modules/user/types/hooks/use-abortable-submit';

interface Deferred {
  readonly promise: Promise<string>;
  readonly resolve: (value: string) => void;
  readonly reject: (reason: Error) => void;
}

const deferred = (): Deferred => {
  let resolve: (value: string) => void = () => undefined;
  let reject: (reason: Error) => void = () => undefined;
  const promise = new Promise<string>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
};

interface MountedSubmit {
  readonly run: jest.Mock<Promise<string>, [string, AbortSignal]>;
  readonly view: RenderHookResult<AbortableSubmit<string, string>, unknown>;
}

const mount = (pending: Deferred): MountedSubmit => {
  const run = jest.fn((_input: string, _signal: AbortSignal) => pending.promise);
  const view = renderHook(() => useAbortableSubmit(run));
  return { run, view };
};

describe('useAbortableSubmit (integration with a real abort controller)', () => {
  it('resolves the outcome and clears the submitting flag', async () => {
    const pending = deferred();
    const { run, view } = mount(pending);

    let submitted: Promise<string | null> = Promise.resolve(null);
    act(() => {
      submitted = view.result.current.submit('input');
    });
    expect(view.result.current.isSubmitting).toBe(true);
    pending.resolve('done');

    await act(async () => expect(await submitted).toBe('done'));
    expect(view.result.current.isSubmitting).toBe(false);
    expect(run).toHaveBeenCalledWith('input', expect.any(AbortSignal));
  });

  it('answers a second submit with null while the first is in flight', async () => {
    const pending = deferred();
    const { run, view } = mount(pending);

    let first: Promise<string | null> = Promise.resolve(null);
    let second: Promise<string | null> = Promise.resolve(null);
    act(() => {
      first = view.result.current.submit('a');
      second = view.result.current.submit('b');
    });
    pending.resolve('done');

    await act(async () => {
      expect(await second).toBeNull();
      expect(await first).toBe('done');
    });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('rethrows a failure of a submit that was not aborted', async () => {
    const pending = deferred();
    const { view } = mount(pending);
    const failure = new Error('boom');

    let submitted: Promise<string | null> = Promise.resolve(null);
    act(() => {
      submitted = view.result.current.submit('input');
    });
    pending.reject(failure);

    await act(async () => expect(await submitted.catch((caught: unknown) => caught)).toBe(failure));
    expect(view.result.current.isSubmitting).toBe(false);
  });

  it.each([
    ['resolves', (pending: Deferred): void => pending.resolve('late')],
    ['rejects', (pending: Deferred): void => pending.reject(new Error('late'))],
  ])('answers null when the run %s after an unmount aborted it', async (_name, settle) => {
    const pending = deferred();
    const { run, view } = mount(pending);

    let submitted: Promise<string | null> = Promise.resolve(null);
    act(() => {
      submitted = view.result.current.submit('input');
    });
    const signal = run.mock.calls[0]?.[1];
    view.unmount();
    expect(signal?.aborted).toBe(true);
    settle(pending);

    await expect(submitted).resolves.toBeNull();
  });
});
