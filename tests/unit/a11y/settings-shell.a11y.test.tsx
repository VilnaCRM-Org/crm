import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';

import UserProfile from '@/modules/user/features/settings/routes/user-profile';
import '@tests/utils/shell-container';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import SessionOutlet from '@tests/unit/utils/session-outlet';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';

jest.mock('@/modules/user/features/settings/hooks/use-social-links', () =>
  jest.requireActual('@tests/unit/utils/social-links-stub')
);

jest.mock('@/modules/user/features/settings/hooks/use-profile-load', () =>
  jest.requireActual('@tests/unit/utils/loading-profile-load-stub')
);

describe('settings page shell accessibility', () => {
  it('has no axe violations inside the main landmark AppLayout provides', async () => {
    const view = render(
      <I18nextProvider i18n={createSettingsLocaleI18n('uk')}>
        <main>
          <MemoryRouter>
            <SessionOutlet>
              <UserProfile />
            </SessionOutlet>
          </MemoryRouter>
        </main>
      </I18nextProvider>
    );

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    await expectNoA11yViolations(view.container);
  });
});
