import { renderHook } from '@testing-library/react';

import useTwoFactorSeed from '@/modules/user/features/settings/hooks/use-two-factor-seed';

describe('useTwoFactorSeed', () => {
  it.each([
    [true, 'enabled'],
    [false, 'disabled'],
  ] as const)('records a %s flag as the %s status once', (twoFactorEnabled, status) => {
    const recordStatus = jest.fn();

    renderHook(() => useTwoFactorSeed(twoFactorEnabled, recordStatus));

    expect(recordStatus).toHaveBeenCalledTimes(1);
    expect(recordStatus).toHaveBeenCalledWith(status);
  });

  it('records nothing while the flag is unknown', () => {
    const recordStatus = jest.fn();

    renderHook(() => useTwoFactorSeed(null, recordStatus));

    expect(recordStatus).not.toHaveBeenCalled();
  });

  it('records again only when the flag changes', () => {
    const recordStatus = jest.fn();
    const { rerender } = renderHook(
      ({ enabled }: { enabled: boolean | null }) => useTwoFactorSeed(enabled, recordStatus),
      { initialProps: { enabled: null as boolean | null } }
    );

    rerender({ enabled: true });
    rerender({ enabled: true });
    rerender({ enabled: false });

    expect(recordStatus.mock.calls).toEqual([['enabled'], ['disabled']]);
  });

  it('records the flag through a recorder that changes', () => {
    const first = jest.fn();
    const second = jest.fn();
    const { rerender } = renderHook(
      ({ record }: { record: jest.Mock }) => useTwoFactorSeed(true, record),
      { initialProps: { record: first } }
    );

    rerender({ record: second });

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledWith('enabled');
  });
});
