import '@testing-library/jest-dom';
import 'reflect-metadata';
import { fireEvent, render, screen } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import { ProfileHeaderView } from '@/modules/user/features/settings/components/profile-header';
import { buildAvatarUrl } from '@tests/builders';
import { getPhoto, hiddenPhotoPattern, queryPhoto } from '@tests/unit/utils/avatar-photo';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';

jest.mock('@vilnacrm/platform-module/di', () => ({
  __esModule: true,
  useService: (): unknown =>
    new (jest.requireActual('@/modules/user/store/user-display-name-mapper').default)(),
}));

const ProfileHeader = ProfileHeaderView;

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>
    <main>{children}</main>
  </I18nextProvider>
);

const monogramOf = (name: string): HTMLElement | undefined =>
  screen.queryAllByText(name, { ignore: 'p' }).at(0);

describe('ProfileHeader', () => {
  it.each([
    ['Олена Петренко', 'ОП'],
    ['Admin', 'A'],
    ['Петренко Олена Іванівна', 'ОП'],
    ['  олена   петренко  ', 'ОП'],
    ['😀 smile', '😀S'],
    ['Анна-Марія\tКоваль', 'АК'],
  ])('shows the monogram of "%s" as %s', (name, letters) => {
    render(<ProfileHeader avatarUrl={null} fullName={name} />, { wrapper });

    expect(monogramOf(letters)).toBeInTheDocument();
  });

  it.each([
    ['Маслова Євгенія Олегівна', 'Євгенія Маслова'],
    ['Петренко Олена Іванівна Друга', 'Олена Петренко'],
    ['  Петренко\tОлена   Іванівна ', 'Олена Петренко'],
    ['Олена Петренко', 'Олена Петренко'],
    ['Admin', 'Admin'],
  ])('greets the full name "%s" by first name and surname as "%s"', (name, shown) => {
    render(<ProfileHeader avatarUrl={null} fullName={name} />, { wrapper });

    expect(screen.getByText(shown, { selector: 'p', normalizer: (text) => text })).toBeVisible();
  });

  it('upper-cases a lower-case name', () => {
    render(<ProfileHeader avatarUrl={null} fullName="анна коваль" />, { wrapper });

    expect(monogramOf('АК')).toBeInTheDocument();
  });

  it('shows a decorative person glyph instead of letters for an empty name', () => {
    const { container } = render(<ProfileHeader avatarUrl={null} fullName="" />, { wrapper });

    expect(container.innerHTML).toContain('data-testid="PersonOutlinedIcon"');
    expect(container.innerHTML).toContain('aria-hidden="true"');
  });

  it('shows a glyph for a name that is only whitespace', () => {
    const { container } = render(<ProfileHeader avatarUrl={null} fullName="   " />, { wrapper });

    expect(container.innerHTML).toContain('data-testid="PersonOutlinedIcon"');
  });

  it('hides the monogram and exposes the greeting and name as plain text', () => {
    render(<ProfileHeader avatarUrl={null} fullName="Олена Петренко" />, { wrapper });

    expect(screen.getByText('Вітаємо!')).toBeVisible();
    expect(screen.getByText('Олена Петренко')).toBeVisible();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('ОП')).toHaveAttribute('aria-hidden', 'true');
  });

  it('greets in English when the language is English', async () => {
    const i18n = createSettingsLocaleI18n('uk', ['en']);
    await i18n.changeLanguage('en');
    render(
      <I18nextProvider i18n={i18n}>
        <ProfileHeader avatarUrl={null} fullName="Olena Petrenko" />
      </I18nextProvider>
    );

    expect(screen.getByText('Welcome!')).toBeInTheDocument();
  });

  it('colours the greeting, the name and the monogram from the palette', () => {
    render(<ProfileHeader avatarUrl={null} fullName="Олена Петренко" />, { wrapper });

    expect(screen.getByText('Вітаємо!')).toHaveStyle({ color: '#969B9D' });
    expect(screen.getByText('Вітаємо!')).toHaveAttribute('id', 'settings-greeting');
    expect(screen.getByText('Олена Петренко')).toHaveStyle({ color: '#1A1C1E' });
  });

  it('renders no photo and no control of its own without a URL or a control', () => {
    const { container } = render(<ProfileHeader avatarUrl={null} fullName="Олена Петренко" />, {
      wrapper,
    });

    expect(container.innerHTML).not.toMatch(/<img|<input|type="file"|<button/);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('draws a decorative pencil badge beside the hidden monogram by default', () => {
    const { container } = render(<ProfileHeader avatarUrl={null} fullName="Олена Петренко" />, {
      wrapper,
    });

    expect(screen.getByText('ОП')).toHaveAttribute('aria-hidden', 'true');
    expect(container.innerHTML).toMatch(/>ОП<\/div><div [^>]*aria-hidden="true"><svg/);
    expect(container.innerHTML).not.toMatch(/<svg[\s\S]*<svg/);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('shows the photo with an empty alt inside the hidden face, instead of the letters', () => {
    const avatarUrl = buildAvatarUrl();
    const { container } = render(
      <ProfileHeader avatarUrl={avatarUrl} fullName="Олена Петренко" />,
      { wrapper }
    );

    expect(container.innerHTML).toMatch(hiddenPhotoPattern(avatarUrl));
    expect(getPhoto()).toHaveAttribute('src', avatarUrl);
    expect(screen.queryAllByRole('presentation')).toHaveLength(0);
    expect(screen.queryByText('ОП', { ignore: 'p' })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('img')).toHaveLength(0);
  });

  it('falls back to the letters when the photo fails to load', () => {
    render(<ProfileHeader avatarUrl={buildAvatarUrl()} fullName="Олена Петренко" />, {
      wrapper,
    });

    fireEvent.error(getPhoto());

    expect(queryPhoto()).not.toBeInTheDocument();
    expect(screen.getByText('ОП')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders the control it is given in place of the decorative badge', () => {
    const { container } = render(
      <ProfileHeader
        avatarUrl={null}
        fullName="Олена Петренко"
        control={<button type="button">photo</button>}
      />,
      { wrapper }
    );

    expect(screen.getByRole('button', { name: 'photo' })).toBeVisible();
    expect(container.innerHTML).toMatch(/>ОП<\/div><button type="button">photo<\/button>/);
    expect(container.innerHTML).not.toMatch(/<svg/);
  });

  it.each(['Олена Петренко', ''])('has no axe violation for the name "%s"', async (name) => {
    const view = render(<ProfileHeader avatarUrl={null} fullName={name} />, { wrapper });

    await expectNoA11yViolations(view.container);
  });
});
