import { renderHook } from '@testing-library/react';
import * as React from 'react';
import type { JSX, ReactNode } from 'react';
import * as ReactI18next from 'react-i18next';
import { I18nextProvider } from 'react-i18next';

import type { NotificationDraft } from '@/lib/notifications/types/notification-draft';
import useNotificationOutletStore from '@/lib/notifications/use-notification-outlet-store';
import useSaveSettle from '@/modules/user/features/settings/hooks/use-save-settle';
import type { ProfileChange } from '@/modules/user/features/settings/types/user-profile';
import {
  buildEmail,
  buildFirstPasswordChange,
  buildFullName,
  buildPasswordChange,
  buildAvatarUrl,
  buildUserEntity,
} from '@tests/builders';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { resetClientStores } from '@tests/utils/reset-client-stores';

type SaveSettleOptions = Parameters<typeof useSaveSettle>[0];

interface Parts {
  readonly options: SaveSettleOptions;
  readonly adopt: jest.Mock;
  readonly dispatch: jest.Mock;
  readonly signOut: jest.Mock;
  readonly button: HTMLButtonElement;
  readonly shared: HTMLButtonElement;
}

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>{children}</I18nextProvider>
);

const NAME_CHANGE: ProfileChange = {
  kind: 'update',
  id: buildUserEntity().id,
  fullName: buildFullName(),
};

const raised = (): readonly NotificationDraft[] =>
  useNotificationOutletStore
    .getState()
    .raised.items.map(({ kind, messageKey, action }) => ({ kind, messageKey, action }));

const raiseCount = (): number => useNotificationOutletStore.getState().revision;

const partsOf = (): Parts => {
  const adopt = jest.fn();
  const dispatch = jest.fn();
  const signOut = jest.fn();
  const button = document.createElement('button');
  const shared = document.createElement('button');
  const target = document.createElement('input');
  const options: SaveSettleOptions = {
    props: {
      user: buildUserEntity(),
      adoption: {
        adopt,
        confirm: jest.fn(),
        isCurrent: (): boolean => true,
        revision: (): number => 0,
      },
      saveRef: { current: shared },
      headingRef: { current: null },
      twoFactorOn: false,
      signOut,
    },
    targets: { buttonRef: { current: button }, focusRef: { current: target } },
    dispatch,
  };
  return { options, adopt, dispatch, signOut, button, shared };
};

describe('useSaveSettle', () => {
  beforeEach(() => resetClientStores());

  it('adopts a saved user and raises its saved draft once', () => {
    const { options, adopt, dispatch } = partsOf();
    const user = buildUserEntity();
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current({ kind: 'ok', user }, NAME_CHANGE);

    expect(adopt).toHaveBeenCalledWith(user);
    expect(raised()).toEqual([{ kind: 'success', messageKey: 'settings.toasts.saved' }]);
    expect(raiseCount()).toBe(1);
    expect(dispatch).toHaveBeenCalledWith({ type: 'settled', saved: true });
  });

  it('raises one set for a combined save, in name, e-mail and password order', () => {
    const { options } = partsOf();
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current(
      { kind: 'ok', user: buildUserEntity() },
      { ...NAME_CHANGE, ...buildPasswordChange({ email: buildEmail() }) }
    );

    expect(raised()).toEqual([
      { kind: 'success', messageKey: 'settings.toasts.saved' },
      { kind: 'success', messageKey: 'settings.toasts.email_sent' },
      { kind: 'success', messageKey: 'settings.toasts.password_changed' },
    ]);
    expect(raiseCount()).toBe(1);
  });

  it('raises the transient failure with a Try again action that clicks the section Save', () => {
    const { options, button, shared } = partsOf();
    const click = jest.spyOn(button, 'click');
    const sharedClick = jest.spyOn(shared, 'click');
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current({ kind: 'failed', reason: 'transient' }, NAME_CHANGE);
    const [draft] = raised();

    expect(draft?.kind).toBe('error');
    expect(draft?.messageKey).toBe('settings.toasts.save_failed_transient');
    expect(draft?.action?.labelKey).toBe('auth.error.tryAgain');

    draft?.action?.onActivate();

    expect(click).toHaveBeenCalledTimes(1);
    expect(sharedClick).not.toHaveBeenCalled();
  });

  it('lets the retry do nothing once the section button is gone', () => {
    const { options, shared } = partsOf();
    const sharedClick = jest.spyOn(shared, 'click');
    const gone = { ...options, targets: { ...options.targets, buttonRef: { current: null } } };
    const { result } = renderHook(() => useSaveSettle(gone), { wrapper });

    result.current({ kind: 'failed', reason: 'transient' }, NAME_CHANGE);
    const [draft] = raised();

    expect(() => draft?.action?.onActivate()).not.toThrow();
    expect(sharedClick).not.toHaveBeenCalled();
  });

  it.each([
    ['rejected', 'settings.toasts.save_failed'],
    ['rate_limited', 'settings.toasts.rate_limited'],
    ['unconfirmed', 'settings.toasts.save_unconfirmed'],
  ] as const)('raises a %s failure with no retry action', (reason, messageKey) => {
    const { options, adopt, dispatch } = partsOf();
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current({ kind: 'failed', reason }, NAME_CHANGE);

    expect(raised()).toEqual([{ kind: 'error', messageKey }]);
    expect(raised()[0]?.action).toBeUndefined();
    expect(adopt).not.toHaveBeenCalled();
    expect(raiseCount()).toBe(1);
    expect(dispatch).toHaveBeenCalledWith({ type: 'settled', saved: false });
  });

  it('raises one password-set draft for a first password', () => {
    const { options, adopt, dispatch } = partsOf();
    const user = buildUserEntity({ hasPassword: true });
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current({ kind: 'ok', user }, buildFirstPasswordChange());

    expect(adopt).toHaveBeenCalledWith(user);
    expect(raised()).toEqual([{ kind: 'success', messageKey: 'settings.toasts.password_set' }]);
    expect(dispatch).toHaveBeenCalledWith({ type: 'settled', saved: true });
  });

  it('raises the re-authentication failure with a Sign in again action that signs out', () => {
    const { options, adopt, dispatch, signOut, button } = partsOf();
    const click = jest.spyOn(button, 'click');
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current({ kind: 'failed', reason: 'reauth_required' }, NAME_CHANGE);
    const [draft] = raised();

    expect(draft?.kind).toBe('error');
    expect(draft?.messageKey).toBe('settings.toasts.reauth_required');
    expect(draft?.action?.labelKey).toBe('settings.toasts.sign_in_again');
    expect(signOut).not.toHaveBeenCalled();

    draft?.action?.onActivate();

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(click).not.toHaveBeenCalled();
    expect(adopt).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({ type: 'settled', saved: false });
  });

  it('adopts the profile as one with a password when a first password was already set', () => {
    const { options, adopt, dispatch } = partsOf();
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current({ kind: 'failed', reason: 'password_already_set' }, buildFirstPasswordChange());

    expect(adopt).toHaveBeenCalledWith({ ...options.props.user, hasPassword: true });
    expect(raised()).toEqual([
      { kind: 'error', messageKey: 'settings.toasts.password_already_set' },
    ]);
    expect(dispatch).toHaveBeenCalledWith({ type: 'settled', saved: false });
  });

  it('adopts the password into the latest user, not the one held when the save began', () => {
    const { options, adopt } = partsOf();
    const { result, rerender } = renderHook((props: SaveSettleOptions) => useSaveSettle(props), {
      wrapper,
      initialProps: options,
    });
    const settle = result.current;
    const newer = { ...options.props.user, avatarUrl: buildAvatarUrl() };

    rerender({ ...options, props: { ...options.props, user: newer } });
    settle({ kind: 'failed', reason: 'password_already_set' }, buildFirstPasswordChange());

    expect(adopt).toHaveBeenCalledWith({ ...newer, hasPassword: true });
  });

  it('dispatches field errors without raising', () => {
    const { options, dispatch } = partsOf();
    const errors = { items: [{ field: 'fullName', reason: 'name_rejected' }] } as const;
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current({ kind: 'invalid', errors }, NAME_CHANGE);

    expect(dispatch).toHaveBeenCalledWith({ type: 'invalid', errors });
    expect(raiseCount()).toBe(0);
  });

  it('raises and dispatches nothing when the session ended', () => {
    const { options, dispatch } = partsOf();
    const { result } = renderHook(() => useSaveSettle(options), { wrapper });

    result.current({ kind: 'failed', reason: 'session_ended' }, NAME_CHANGE);

    expect(raiseCount()).toBe(0);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it.each([
    ['unconfirmed', { kind: 'failed', reason: 'unconfirmed' }, NAME_CHANGE, 'save_unconfirmed'],
    ['reauth', { kind: 'failed', reason: 'reauth_required' }, NAME_CHANGE, 'reauth_required'],
    [
      'already-set',
      { kind: 'failed', reason: 'password_already_set' },
      buildFirstPasswordChange(),
      'password_already_set',
    ],
    [
      'password-set',
      { kind: 'ok', user: buildUserEntity() },
      buildFirstPasswordChange(),
      'password_set',
    ],
  ] as const)(
    'raises the %s toast from a hook loaded inside the test',
    async (_label, outcome, change, key) => {
      const [{ default: useIsolatedSettle }, { default: isolatedOutlet }] = await loadIsolated(
        () => {
          jest.doMock('react', () => React);
          jest.doMock('react-i18next', () => ReactI18next);
          return Promise.all([
            import('@/modules/user/features/settings/hooks/use-save-settle'),
            import('@/lib/notifications/use-notification-outlet-store'),
          ]);
        }
      );
      const { options } = partsOf();
      const { result } = renderHook(() => useIsolatedSettle(options), { wrapper });

      result.current(outcome, change);

      expect(isolatedOutlet.getState().raised.items.map(({ messageKey }) => messageKey)).toEqual([
        `settings.toasts.${key}`,
      ]);
    }
  );
});
