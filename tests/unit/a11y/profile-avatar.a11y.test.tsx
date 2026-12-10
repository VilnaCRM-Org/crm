import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type JSX } from 'react';
import { I18nextProvider } from 'react-i18next';

import {
  AvatarControl,
  ProfileHeaderView,
} from '@/modules/user/features/settings/components/profile-header';
import UserAvatar from '@/modules/user/features/settings/components/user-menu/user-avatar';
import type { AvatarIntent } from '@/modules/user/features/settings/types/avatar';
import { buildAvatarUrl } from '@tests/builders';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';

jest.mock('@vilnacrm/platform-module/di', () => ({
  __esModule: true,
  useService: (): unknown =>
    new (jest.requireActual('@/modules/user/store/user-display-name-mapper').default)(),
}));

function Header({
  avatarUrl,
  hasAvatar,
  busy,
}: {
  readonly avatarUrl: string | null;
  readonly hasAvatar: boolean;
  readonly busy: AvatarIntent | null;
}): JSX.Element {
  return (
    <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>
      <main>
        <ProfileHeaderView
          fullName="Олена Петренко"
          avatarUrl={avatarUrl}
          control={
            <AvatarControl
              hasAvatar={hasAvatar}
              busy={busy}
              accept="image/jpeg,image/png,image/webp"
              onUpload={jest.fn()}
              onRemove={jest.fn()}
              buttonRef={createRef()}
            />
          }
        />
      </main>
    </I18nextProvider>
  );
}

describe('profile avatar accessibility', () => {
  it.each([
    ['no photo, idle', null, null],
    ['a photo, idle', buildAvatarUrl(), null],
    ['a photo, uploading', buildAvatarUrl(), 'upload'],
    ['a photo, removing', buildAvatarUrl(), 'remove'],
  ] as const)('has no WCAG 2.1 AA violation with %s', async (_name, avatarUrl, busy) => {
    const { container } = render(
      <Header avatarUrl={avatarUrl} hasAvatar={avatarUrl !== null} busy={busy} />
    );

    await expectNoA11yViolations(container);
  });

  it('names the avatar once: the photo is decorative and the button carries the action', () => {
    render(<Header avatarUrl={buildAvatarUrl()} hasAvatar busy={null} />);

    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.getAllByText('Олена Петренко')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Змінити фото профілю' })).toBeVisible();
  });

  it('has no violation with the avatar menu open', async () => {
    render(<Header avatarUrl={buildAvatarUrl()} hasAvatar busy={null} />);

    await userEvent.click(screen.getByRole('button', { name: 'Змінити фото профілю' }));

    expect(screen.getByRole('menu')).toBeInTheDocument();
    await expectNoA11yViolations(document.body);
  });

  it('keeps the chip photo out of the accessibility tree', async () => {
    const { container } = render(
      <main>
        <UserAvatar monogram="ОП" size="avatar" avatarUrl={buildAvatarUrl()} />
      </main>
    );

    expect(screen.queryAllByRole('img')).toHaveLength(0);
    await expectNoA11yViolations(container);
  });
});
