import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';

import i18n from '@/i18n';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import renderUserProfile from '@tests/unit/utils/render-user-profile';
import UIShellContent from '@vilnacrm/platform-module/ui/ui-shell-content';

jest.mock('@/modules/user/features/settings/hooks/use-social-links', () =>
  jest.requireActual('@tests/unit/utils/social-links-stub')
);

jest.mock('@/modules/user/features/settings/hooks/use-profile-load', () =>
  jest.requireActual('@tests/unit/utils/loading-profile-load-stub')
);

describe('UserProfile', () => {
  it('renders one level-1 heading, the social card heading and the subtitle', () => {
    renderUserProfile(createSettingsLocaleI18n('uk'));

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Налаштування' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Соціальні мережі' })).toBeInTheDocument();
    expect(
      screen.getByText('Керуйте особистими даними та безпекою облікового запису.')
    ).toBeInTheDocument();
  });

  it('renders the English copy for an English session', () => {
    renderUserProfile(createSettingsLocaleI18n('en'));

    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(
      screen.getByText('Manage your personal details and account security.')
    ).toBeInTheDocument();
  });

  it('leaves the main landmark to AppLayout, with the two-factor section its only region', () => {
    renderUserProfile(createSettingsLocaleI18n('uk'));

    expect(screen.queryByRole('main')).not.toBeInTheDocument();
    expect(screen.getByRole('region')).toHaveAccessibleName('Двофакторна автентифікація');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('lays its content out in the shared shell content container (NFR-22)', () => {
    const view = render(<UIShellContent>probe</UIShellContent>);
    const shellContent = screen.getByText('probe').className;
    view.unmount();
    renderUserProfile(createSettingsLocaleI18n('uk'));

    const holders = screen
      .getAllByRole('generic')
      .filter((box) => box.className === shellContent)
      .filter((box) => within(box).queryByRole('heading', { level: 1 }) !== null);

    expect(holders).toHaveLength(1);
  });

  it('puts the subtitle after the heading, as the subtitle', () => {
    renderUserProfile(createSettingsLocaleI18n('uk'));

    const heading = screen.getByRole('heading', { level: 1 });
    const subtitle = screen.getByText('Керуйте особистими даними та безпекою облікового запису.');

    expect(heading.compareDocumentPosition(subtitle)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('sets the document title from the settings catalog', async () => {
    renderUserProfile(createSettingsLocaleI18n('uk'));

    await waitFor(() => expect(document.title).toBe('Налаштування - VilnaCRM'));
  });

  it('registers both locale bundles on the shared instance when the module evaluates', () => {
    expect(i18n.getResource('uk', 'translation', 'settings.title')).toBe('Налаштування');
    expect(i18n.getResource('en', 'translation', 'settings.title')).toBe('Settings');
  });
});
