import { act, renderHook } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import useNotificationOutletStore from '@/lib/notifications/use-notification-outlet-store';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import useAvatarChange from '@/modules/user/features/settings/hooks/use-avatar-change';
import useAvatarOverrideStore from '@/modules/user/features/settings/stores';
import type { AvatarChangeOutcome } from '@/modules/user/features/settings/types/avatar';
import type { UserEntity } from '@/modules/user/types/user/user-entity';
import {
  AVATAR_MAX_BYTES,
  buildAvatarFile,
  buildAvatarUrl,
  buildFullName,
  buildUserEntity,
} from '@tests/builders';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import { resetClientStores } from '@tests/utils/reset-client-stores';

const mockChange = jest.fn<Promise<AvatarChangeOutcome>, [unknown, AbortSignal]>();
const mockResolvedTokens: unknown[] = [];

jest.mock('@/providers/di', () => ({
  __esModule: true,
  useService: (token: unknown): unknown => {
    mockResolvedTokens.push(token);
    return { change: mockChange };
  },
}));

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>{children}</I18nextProvider>
);

interface Setup {
  readonly result: { readonly current: ReturnType<typeof useAvatarChange> };
  readonly rerender: (props: { user: UserEntity }) => void;
  readonly adopt: jest.Mock;
  readonly saveRef: { current: HTMLElement | null };
  readonly button: HTMLButtonElement;
}

const setup = (user: UserEntity): Setup => {
  const adopt = jest.fn();
  const saveRef: { current: HTMLElement | null } = { current: null };
  const button = document.createElement('button');
  const buttonRef = { current: button };
  const adoption = {
    adopt,
    confirm: jest.fn(),
    isCurrent: (): boolean => true,
    revision: (): number => 0,
  };
  const { result, rerender } = renderHook(
    (props: { user: UserEntity }) =>
      useAvatarChange({ user: props.user, adoption, saveRef, buttonRef }),
    { wrapper, initialProps: { user } }
  );
  return { result, rerender, adopt, saveRef, button };
};

const raised = (): unknown =>
  useNotificationOutletStore
    .getState()
    .raised.items.map(({ kind, messageKey }) => ({ kind, messageKey }));

const deferred = (): {
  promise: Promise<AvatarChangeOutcome>;
  resolve: (outcome: AvatarChangeOutcome) => void;
} => {
  let resolve: (outcome: AvatarChangeOutcome) => void = () => undefined;
  const promise = new Promise<AvatarChangeOutcome>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
};

describe('useAvatarChange', () => {
  beforeEach(() => {
    resetClientStores();
    mockChange.mockReset();
    mockResolvedTokens.length = 0;
  });

  it('resolves the avatar provider and offers the accepted types', () => {
    const { result } = setup(buildUserEntity());

    expect(mockResolvedTokens).toContain(AUTH_TOKENS.AvatarProvider);
    expect(result.current.accept).toBe('image/jpeg,image/png,image/webp');
    expect(result.current.busy).toBeNull();
  });

  it('uploads a valid file, is busy meanwhile, then adopts the new URL everywhere', async () => {
    const user = buildUserEntity();
    const file = buildAvatarFile();
    const avatarUrl = buildAvatarUrl();
    const pending = deferred();
    mockChange.mockReturnValue(pending.promise);
    const { result, adopt, saveRef, button } = setup(user);

    act(() => result.current.upload(file));

    expect(result.current.busy).toBe('upload');
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange.mock.calls[0]?.[0]).toEqual({ kind: 'upload', userId: user.id, file });
    expect(mockChange.mock.calls[0]?.[1]).toBeInstanceOf(AbortSignal);

    await act(async () => pending.resolve({ kind: 'changed', avatarUrl }));

    expect(result.current.busy).toBeNull();
    expect(adopt).toHaveBeenCalledWith({ ...user, avatarUrl });
    expect(useAvatarOverrideStore.getState().override).toEqual({ userId: user.id, avatarUrl });
    expect(raised()).toEqual([{ kind: 'success', messageKey: 'settings.avatar.uploaded' }]);
    expect(saveRef.current).toBe(button);
  });

  it('removes the photo and adopts a null URL', async () => {
    const user = buildUserEntity({ avatarUrl: buildAvatarUrl() });
    const pending = deferred();
    mockChange.mockReturnValue(pending.promise);
    const { result, adopt } = setup(user);

    act(() => result.current.remove());

    expect(result.current.busy).toBe('remove');
    expect(mockChange.mock.calls[0]?.[0]).toEqual({ kind: 'remove', userId: user.id });

    await act(async () => pending.resolve({ kind: 'changed', avatarUrl: null }));

    expect(adopt).toHaveBeenCalledWith({ ...user, avatarUrl: null });
    expect(useAvatarOverrideStore.getState().override).toEqual({
      userId: user.id,
      avatarUrl: null,
    });
    expect(raised()).toEqual([{ kind: 'success', messageKey: 'settings.avatar.removed' }]);
  });

  it('adopts the URL onto the latest user, not the one the upload started with', async () => {
    const user = buildUserEntity();
    const renamed = { ...user, fullName: buildFullName() };
    const avatarUrl = buildAvatarUrl();
    const pending = deferred();
    mockChange.mockReturnValue(pending.promise);
    const { result, rerender, adopt } = setup(user);

    act(() => result.current.upload(buildAvatarFile()));
    rerender({ user: renamed });
    await act(async () => pending.resolve({ kind: 'changed', avatarUrl }));

    expect(adopt).toHaveBeenCalledWith({ ...renamed, avatarUrl });
  });

  it.each([
    ['wrong_type', buildAvatarFile({ type: 'image/gif' })],
    ['too_large', buildAvatarFile({ size: AVATAR_MAX_BYTES + 1 })],
  ])('announces %s without sending anything', (reason, file) => {
    const { result, adopt, saveRef, button } = setup(buildUserEntity());

    act(() => result.current.upload(file));

    expect(mockChange).not.toHaveBeenCalled();
    expect(adopt).not.toHaveBeenCalled();
    expect(raised()).toEqual([{ kind: 'error', messageKey: `settings.avatar.failures.${reason}` }]);
    expect(saveRef.current).toBe(button);
  });

  it.each([
    'invalid',
    'rate_limited',
    'unavailable',
    'transient',
    'session_ended',
    'rejected',
  ] as const)('announces a %s failure and keeps the old photo', async (reason) => {
    mockChange.mockResolvedValue({ kind: 'failed', reason });
    const { result, adopt } = setup(buildUserEntity());

    await act(async () => result.current.upload(buildAvatarFile()));

    expect(adopt).not.toHaveBeenCalled();
    expect(useAvatarOverrideStore.getState().override).toBeNull();
    expect(raised()).toEqual([{ kind: 'error', messageKey: `settings.avatar.failures.${reason}` }]);
  });

  it('ignores a second change while one is in flight', () => {
    mockChange.mockReturnValue(new Promise(() => undefined));
    const { result } = setup(buildUserEntity());

    act(() => result.current.upload(buildAvatarFile()));
    act(() => result.current.remove());

    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(result.current.busy).toBe('upload');
  });

  it('settles nothing once unmounted mid-request', async () => {
    const pending = deferred();
    mockChange.mockReturnValue(pending.promise);
    const adopt = jest.fn();
    const { result, unmount } = renderHook(
      () =>
        useAvatarChange({
          user: buildUserEntity(),
          adoption: { adopt, confirm: jest.fn(), isCurrent: () => true, revision: () => 0 },
          saveRef: { current: null },
          buttonRef: { current: null },
        }),
      { wrapper }
    );

    act(() => result.current.upload(buildAvatarFile()));
    const signal = mockChange.mock.calls[0]?.[1];
    unmount();
    await act(async () => pending.resolve({ kind: 'changed', avatarUrl: buildAvatarUrl() }));

    expect(signal?.aborted).toBe(true);
    expect(adopt).not.toHaveBeenCalled();
    expect(raised()).toEqual([]);
  });
});
