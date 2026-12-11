import { act, renderHook, type RenderHookResult } from '@testing-library/react';
import * as React from 'react';

import useStore from '@/modules/user/features/settings/hooks/use-two-factor-transition';
import type { TwoFactorStatus } from '@/modules/user/types/two-factor/two-factor-status';
import { buildOtpauthUri, buildRecoveryCodeSet, buildTotpSecret } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';

import { EMPTY_SETTINGS, viewState } from './two-factor-test-deps';

const otpauthUri = buildOtpauthUri();
const secret = buildTotpSecret();
const recoveryCodes = buildRecoveryCodeSet();
const FULL = { status: 'unknown' as const, otpauthUri, secret, recoveryCodes };

describe('useTwoFactorTransition', () => {
  it.each([
    ['enabled', 'on', 'enabled'],
    ['disabled', 'off', 'disabled'],
    ['unknown', 'off', 'disabled'],
  ] as const)('starts from the %s status in the %s view', (status, view, entityStatus) => {
    const { result } = renderHook(() => useStore(status));

    expect(result.current.current).toEqual({
      settings: { status: entityStatus, otpauthUri: null, secret: null, recoveryCodes: null },
      view: viewState(view),
    });
  });

  it('reads the same transition as current on mount', () => {
    const { result } = renderHook(() => useStore('enabled'));

    expect(result.current.read()).toBe(result.current.current);
  });

  it.each([
    ['setup', 'disabled', otpauthUri, secret, null],
    ['codes', 'enabled', null, null, recoveryCodes],
    ['off', 'disabled', null, null, null],
    ['on', 'enabled', null, null, null],
    ['disable', 'enabled', null, null, null],
    ['regenerate', 'enabled', null, null, null],
    ['reauth', 'enabled', null, null, null],
  ] as const)(
    'reconciles the %s view to status %s, keeping secrets only where they show',
    (view, status, uri, key, codes) => {
      const { result } = renderHook(() => useStore('disabled'));

      act(() => result.current.apply({ settings: FULL, view: viewState(view) }));

      expect(result.current.current).toEqual({
        settings: { status, otpauthUri: uri, secret: key, recoveryCodes: codes },
        view: viewState(view),
      });
    }
  );

  it('reads the latest transition at once, before the next render', () => {
    const { result } = renderHook(() => useStore('disabled'));
    const { read, apply } = result.current;

    act(() => {
      apply({ settings: EMPTY_SETTINGS, view: viewState('disable') });
      expect(read().view.view).toBe('disable');
    });
  });

  it('keeps read and apply working across renders', () => {
    const { result, rerender } = renderHook(() => useStore('disabled'));
    const { apply } = result.current;
    rerender();

    act(() => apply({ settings: EMPTY_SETTINGS, view: viewState('setup') }));

    expect(result.current.read().view.view).toBe('setup');
    expect(result.current.current.view.view).toBe('setup');
  });
});

describe('useTwoFactorTransition following a seeded status', () => {
  const render = (
    status: TwoFactorStatus
  ): RenderHookResult<ReturnType<typeof useStore>, { status: TwoFactorStatus }> =>
    renderHook((props: { status: TwoFactorStatus }) => useStore(props.status), {
      initialProps: { status },
    });

  it.each([
    ['unknown', 'enabled', 'on', 'enabled'],
    ['unknown', 'disabled', 'off', 'disabled'],
    ['disabled', 'enabled', 'on', 'enabled'],
    ['enabled', 'disabled', 'off', 'disabled'],
  ] as const)(
    'moves from %s to the %s status in the %s view before any local change',
    (from, to, view, entityStatus) => {
      const { result, rerender } = render(from);

      rerender({ status: to });

      const expected = {
        settings: { status: entityStatus, otpauthUri: null, secret: null, recoveryCodes: null },
        view: viewState(view),
      };
      expect(result.current.current).toStrictEqual(expected);
      expect(result.current.read()).toBe(result.current.current);
    }
  );

  it('keeps the same transition while the status does not change', () => {
    const { result, rerender } = render('disabled');
    const mounted = result.current.current;

    rerender({ status: 'disabled' });

    expect(result.current.current).toBe(mounted);
    expect(result.current.read()).toBe(mounted);
  });

  it.each(['setup', 'off', 'codes'] as const)(
    'keeps the %s view applied locally when a status arrives afterwards',
    (view) => {
      const { result, rerender } = render('unknown');
      act(() => result.current.apply({ settings: FULL, view: viewState(view) }));
      const applied = result.current.current;

      rerender({ status: 'enabled' });

      expect(result.current.current).toBe(applied);
      expect(result.current.read().view.view).toBe(view);
    }
  );

  it('follows a status back to the one it started from', () => {
    const { result, rerender } = render('disabled');

    rerender({ status: 'enabled' });
    rerender({ status: 'disabled' });

    expect(result.current.current.view.view).toBe('off');
    expect(result.current.current.settings.status).toBe('disabled');
  });
});

describe('useTwoFactorTransition table loaded inside the test', () => {
  const loadStore = (): Promise<typeof useStore> =>
    loadIsolated(async () => {
      jest.doMock('react', () => React);
      return (await import('@/modules/user/features/settings/hooks/use-two-factor-transition'))
        .default;
    });

  it.each([
    ['off', 'disabled'],
    ['setup', 'disabled'],
    ['on', 'enabled'],
    ['codes', 'enabled'],
    ['disable', 'enabled'],
    ['regenerate', 'enabled'],
    ['reauth', 'enabled'],
  ] as const)(
    'reconciles the %s view to the %s status whatever the entity said',
    async (view, status) => {
      const fresh = await loadStore();
      const initial = status === 'enabled' ? 'disabled' : 'enabled';
      const { result } = renderHook(() => fresh(initial));

      act(() =>
        result.current.apply({ settings: { ...FULL, status: initial }, view: viewState(view) })
      );

      expect(result.current.read().settings.status).toBe(status);
      expect(result.current.current.settings.status).toBe(status);
    }
  );

  it.each([
    ['enabled', 'on', 'enabled'],
    ['disabled', 'off', 'disabled'],
    ['unknown', 'off', 'disabled'],
  ] as const)(
    'starts from the %s status in the %s view with status %s',
    async (status, view, entityStatus) => {
      const fresh = await loadStore();

      const { result } = renderHook(() => fresh(status));

      expect(result.current.current).toStrictEqual({
        settings: { status: entityStatus, otpauthUri: null, secret: null, recoveryCodes: null },
        view: viewState(view),
      });
    }
  );
});
