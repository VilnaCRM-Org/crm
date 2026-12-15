import { renderHook } from '@testing-library/react';
import type { FormEvent } from 'react';

import type { SubmitBlock } from '@/modules/user/components/types/ui-form';
import useSubmitBlock from '@/modules/user/components/ui-form/use-submit-block';

const REASON = 'Спочатку підтвердьте, що зберегли коди';
const NOTICE_ID = 'offline-notice';

const run = (
  reason: string | undefined,
  nativelyDisabled: boolean,
  onSubmit = jest.fn(),
  held = false
): SubmitBlock =>
  renderHook(() =>
    useSubmitBlock({ reason, nativelyDisabled, held, noticeId: NOTICE_ID, onSubmit })
  ).result.current;

const submitEvent = (): FormEvent<HTMLFormElement> =>
  ({ preventDefault: jest.fn() }) as unknown as FormEvent<HTMLFormElement>;

describe('useSubmitBlock', () => {
  it('blocks with the reason when no native disabled state applies', () => {
    const block = run(REASON, false);

    expect(block.blocked).toBe(true);
    expect(block.reason).toBe(REASON);
    expect(block.describedBy).toBe(`${NOTICE_ID} ${block.reasonId}`);
    expect(block.reasonId).not.toBe('');
  });

  it('refuses the submit event instead of passing it on while blocked', () => {
    const onSubmit = jest.fn();
    const event = submitEvent();

    run(REASON, false, onSubmit).onSubmit(event);

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('passes the submit handler through when there is no reason', () => {
    const onSubmit = jest.fn();
    const block = run(undefined, false, onSubmit);

    expect(block.blocked).toBe(false);
    expect(block.reason).toBe('');
    expect(block.describedBy).toBe(NOTICE_ID);
    expect(block.onSubmit).toBe(onSubmit);
  });

  it('treats an empty reason as no reason', () => {
    const onSubmit = jest.fn();
    const block = run('', false, onSubmit);

    expect(block.blocked).toBe(false);
    expect(block.onSubmit).toBe(onSubmit);
  });

  it('lets a native disabled state win over the reason', () => {
    const block = run(REASON, true);

    expect(block.blocked).toBe(false);
    expect(block.reason).toBe('');
    expect(block.describedBy).toBe(NOTICE_ID);
  });

  it('blocks a held submit without a reason, describing it by the notice only', () => {
    const onSubmit = jest.fn();
    const event = submitEvent();
    const block = run(undefined, false, onSubmit, true);

    block.onSubmit(event);

    expect(block.blocked).toBe(true);
    expect(block.reason).toBe('');
    expect(block.describedBy).toBe(NOTICE_ID);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('lets a native disabled state win over a hold', () => {
    expect(run(undefined, true, jest.fn(), true).blocked).toBe(false);
  });

  it('describes the submit by nothing when no notice renders and nothing blocks it', () => {
    const block = renderHook(() =>
      useSubmitBlock({
        nativelyDisabled: false,
        held: false,
        noticeId: undefined,
        onSubmit: jest.fn(),
      })
    ).result.current;

    expect(block.describedBy).toBeUndefined();
  });

  it('describes the submit by the reason alone when no notice renders', () => {
    const block = renderHook(() =>
      useSubmitBlock({
        reason: REASON,
        nativelyDisabled: false,
        held: false,
        noticeId: undefined,
        onSubmit: jest.fn(),
      })
    ).result.current;

    expect(block.describedBy).toBe(block.reasonId);
  });

  it.each([
    ['with a reason', REASON],
    ['without a reason', undefined],
  ])('refuses the submit event while natively disabled %s', (_name, reason) => {
    const onSubmit = jest.fn();
    const event = submitEvent();

    run(reason, true, onSubmit).onSubmit(event);

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
