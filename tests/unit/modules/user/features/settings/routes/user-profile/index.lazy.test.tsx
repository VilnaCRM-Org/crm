import '@testing-library/jest-dom';
import { screen } from '@testing-library/react';

import createLocaleI18n from '@tests/unit/utils/create-locale-i18n';
import renderUserProfile from '@tests/unit/utils/render-user-profile';

jest.mock('@/modules/user/features/settings/hooks/use-social-links', () =>
  jest.requireActual('@tests/unit/utils/social-links-stub')
);

jest.mock('@/modules/user/features/settings/hooks/use-profile-load', () =>
  jest.requireActual('@tests/unit/utils/loading-profile-load-stub')
);

describe('UserProfile lazy catalog', () => {
  it('renders the raw settings keys for an instance built from the merged catalog alone', () => {
    renderUserProfile(createLocaleI18n('uk'));

    expect(screen.getByRole('heading', { level: 1, name: 'settings.heading' })).toBeInTheDocument();
    expect(screen.getByText('settings.subtitle')).toBeInTheDocument();
  });
});
