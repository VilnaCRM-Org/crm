import '@testing-library/jest-dom';
import 'reflect-metadata';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type JSX, type ReactNode, useRef } from 'react';
import { I18nextProvider } from 'react-i18next';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import ProfileHeader from '@/modules/user/features/settings/components/profile-header';
import type { AvatarChangeOutcome } from '@/modules/user/features/settings/types/avatar';
import UserDisplayNameMapper from '@/modules/user/store/user-display-name-mapper';
import type { UserEntity } from '@/modules/user/types/user/user-entity';
import { buildAvatarFile, buildAvatarUrl, buildUserEntity } from '@tests/builders';
import { getPhoto } from '@tests/unit/utils/avatar-photo';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import { resetClientStores } from '@tests/utils/reset-client-stores';

const mockChange = jest.fn<Promise<AvatarChangeOutcome>, [unknown, AbortSignal]>();

jest.mock('@vilnacrm/platform-module/di', () => ({
  __esModule: true,
  useService: (token: unknown): unknown =>
    token === jest.requireActual('@/modules/user/config/tokens').default.AvatarProvider
      ? { change: mockChange }
      : new (jest.requireActual('@/modules/user/store/user-display-name-mapper').default)(),
}));

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>
    <main>{children}</main>
  </I18nextProvider>
);

const adopt = jest.fn();

let saveRef: { current: HTMLElement | null } = { current: null };

function Harness({ user }: { readonly user: UserEntity }): JSX.Element {
  const ref = useRef<HTMLElement>(null);
  saveRef = ref;
  return (
    <ProfileHeader
      user={user}
      adoption={{ adopt, confirm: jest.fn(), isCurrent: () => true, revision: () => 0 }}
      saveRef={ref}
    />
  );
}

const fileInput = (): HTMLInputElement =>
  screen.getByLabelText('Оберіть фото профілю (JPEG, PNG або WebP, до 2 МБ)');

describe('ProfileHeader with its avatar control', () => {
  beforeEach(() => {
    resetClientStores();
    adopt.mockReset();
    mockChange.mockReset();
  });

  it('reads the tokens it needs', () => {
    expect(AUTH_TOKENS.AvatarProvider).toBeDefined();
    expect(new UserDisplayNameMapper().fromFullName('Анна Коваль').monogram).toBe('АК');
  });

  it('shows the user photo and the named avatar button', () => {
    const user = buildUserEntity({ avatarUrl: buildAvatarUrl() });
    render(<Harness user={user} />, { wrapper });

    expect(getPhoto()).toHaveAttribute('src', user.avatarUrl);
    expect(screen.getByRole('button', { name: 'Змінити фото профілю' })).toBeVisible();
  });

  it('offers removal only when the user has a photo', () => {
    render(<Harness user={buildUserEntity({ avatarUrl: buildAvatarUrl() })} />, { wrapper });
    fireEvent.click(screen.getByRole('button', { name: 'Змінити фото профілю' }));

    expect(screen.getByRole('menuitem', { name: 'Видалити фото' })).toBeInTheDocument();
  });

  it('offers only an upload when the user has no photo', () => {
    render(<Harness user={buildUserEntity({ avatarUrl: null })} />, { wrapper });
    fireEvent.click(screen.getByRole('button', { name: 'Змінити фото профілю' }));

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Завантажити фото',
    ]);
  });

  it('uploads a picked file and returns toast focus to the avatar button', async () => {
    const user = buildUserEntity();
    const avatarUrl = buildAvatarUrl();
    mockChange.mockResolvedValue({ kind: 'changed', avatarUrl });
    const file = buildAvatarFile();
    render(<Harness user={user} />, { wrapper });

    fireEvent.change(fileInput(), { target: { files: [file] } });
    await waitFor(() => expect(adopt).toHaveBeenCalledTimes(1));

    expect(mockChange.mock.calls[0]?.[0]).toEqual({ kind: 'upload', userId: user.id, file });
    expect(adopt).toHaveBeenCalledWith({ ...user, avatarUrl });
    expect(saveRef.current).toBe(screen.getByRole('button', { name: 'Змінити фото профілю' }));
  });

  it('removes the photo from the menu', async () => {
    const user = buildUserEntity({ avatarUrl: buildAvatarUrl() });
    mockChange.mockResolvedValue({ kind: 'changed', avatarUrl: null });
    render(<Harness user={user} />, { wrapper });

    fireEvent.click(screen.getByRole('button', { name: 'Змінити фото профілю' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Видалити фото' }));
    await waitFor(() => expect(adopt).toHaveBeenCalledTimes(1));

    expect(mockChange.mock.calls[0]?.[0]).toEqual({ kind: 'remove', userId: user.id });
    expect(adopt).toHaveBeenCalledWith({ ...user, avatarUrl: null });
  });
});
