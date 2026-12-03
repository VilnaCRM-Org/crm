import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';

import UserProfile from '@/modules/user/features/settings/routes/user-profile';
import { buildUserEntity } from '@tests/builders';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import useLoadingProfileLoadStub from '@tests/unit/utils/loading-profile-load-stub';
import SessionOutlet from '@tests/unit/utils/session-outlet';

import { panelProps } from '../../components/two-factor-settings/render-panel';

jest.mock('@/modules/user/features/settings/hooks/use-social-links', () =>
  jest.requireActual('@tests/unit/utils/social-links-stub')
);

const mockTwoFactorHook = jest.fn();

const mockProfileLoad = jest.fn();

jest.mock('@/modules/user/features/settings/hooks/use-two-factor-settings', () => ({
  __esModule: true,
  default: (twoFactorEnabled: boolean | null): unknown => mockTwoFactorHook(twoFactorEnabled),
}));

jest.mock('@/modules/user/features/settings/hooks/use-profile-load', () => ({
  __esModule: true,
  default: (): unknown => mockProfileLoad(),
}));

const renderPage = (): void => {
  render(
    <I18nextProvider i18n={createSettingsLocaleI18n('uk')}>
      <MemoryRouter>
        <SessionOutlet>
          <UserProfile />
        </SessionOutlet>
      </MemoryRouter>
    </I18nextProvider>
  );
};

describe('UserProfile two-factor section', () => {
  beforeEach(() => {
    mockTwoFactorHook.mockReset();
    mockTwoFactorHook.mockReturnValue(panelProps());
    mockProfileLoad.mockReset();
    mockProfileLoad.mockImplementation(useLoadingProfileLoadStub);
  });

  it('always shows the section in the off view after the profile column', () => {
    renderPage();

    const section = screen.getByRole('region', { name: 'Двофакторна автентифікація' });
    const social = screen.getByRole('heading', { level: 2, name: 'Соціальні мережі' });
    expect(section).toBeInTheDocument();
    expect(social.compareDocumentPosition(section)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole('button', { name: 'Почати налаштування' })).toBeInTheDocument();
    expect(mockTwoFactorHook).toHaveBeenCalled();
  });

  it('hands the section no two-factor flag while the profile has not loaded', () => {
    renderPage();

    expect(mockTwoFactorHook).toHaveBeenCalledWith(null);
    expect(mockTwoFactorHook).not.toHaveBeenCalledWith(expect.any(Boolean));
  });

  it.each([true, false, null])(
    'hands the section the two-factor flag %s of the loaded user',
    (twoFactorEnabled) => {
      const user = buildUserEntity({ twoFactorEnabled });
      mockProfileLoad.mockImplementation(() => ({ ...useLoadingProfileLoadStub(), user }));

      renderPage();

      expect(mockTwoFactorHook).toHaveBeenLastCalledWith(twoFactorEnabled);
    }
  );
});
