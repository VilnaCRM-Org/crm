import { screen } from '@testing-library/react';

import localization from '@/i18n/localization.json';
import Notification from '@auth/components/form-section/auth-forms/registration-notification';

import createLocaleI18n from '../../../../../../../utils/create-locale-i18n';
import renderWithProviders from '../../../../../../../utils/render-with-providers';

jest.mock('@auth/assets/notification/confetti.svg', () => ({ ReactComponent: 'svg' }));
jest.mock('@auth/assets/notification/error.svg', () => ({ ReactComponent: 'svg' }));
jest.mock('@auth/assets/notification/settings.svg', () => ({ ReactComponent: 'svg' }));

const ukrainianTranslation = localization.uk.translation;

describe('RegistrationNotification', () => {
  const baseProps = {
    isSubmitting: false,
    onBack: jest.fn(),
    view: 'error' as const,
  };

  it('shows the Ukrainian registration error for the English validation fallback', () => {
    renderWithProviders(
      <Notification
        isSubmitting={baseProps.isSubmitting}
        onBack={baseProps.onBack}
        view={baseProps.view}
        errorText="Invalid data provided"
      />,
      { i18nMock: createLocaleI18n('uk') }
    );

    expect(screen.getByText(ukrainianTranslation.sign_up.errors.signup_error)).toBeInTheDocument();
  });

  it('replaces unrecognized backend error text with the localized generic error', () => {
    renderWithProviders(
      <Notification
        isSubmitting={baseProps.isSubmitting}
        onBack={baseProps.onBack}
        view={baseProps.view}
        errorText="Unexpected response from server"
      />,
      { i18nMock: createLocaleI18n('uk') }
    );

    expect(screen.getByText(ukrainianTranslation.sign_up.errors.signup_error)).toBeInTheDocument();
    expect(screen.queryByText('Unexpected response from server')).not.toBeInTheDocument();
  });

  it('shows the localized email-in-use message for the e-mail conflict key', () => {
    renderWithProviders(
      <Notification
        isSubmitting={baseProps.isSubmitting}
        onBack={baseProps.onBack}
        view={baseProps.view}
        errorText="sign_up.errors.email_used"
      />,
      { i18nMock: createLocaleI18n('uk') }
    );

    expect(screen.getByText(ukrainianTranslation.sign_up.errors.email_used)).toBeInTheDocument();
  });

  it('treats whitespace-only backend error text as absent', () => {
    renderWithProviders(
      <Notification
        isSubmitting={baseProps.isSubmitting}
        onBack={baseProps.onBack}
        view={baseProps.view}
        errorText="   "
      />,
      { i18nMock: createLocaleI18n('uk') }
    );

    expect(
      screen.getByText(ukrainianTranslation.failure_responses.client_errors.something_went_wrong)
    ).toBeInTheDocument();
  });

  it('falls back to the default localized error when no error text is provided', () => {
    renderWithProviders(
      <Notification
        isSubmitting={baseProps.isSubmitting}
        onBack={baseProps.onBack}
        view={baseProps.view}
      />,
      { i18nMock: createLocaleI18n('uk') }
    );

    expect(
      screen.getByText(ukrainianTranslation.failure_responses.client_errors.something_went_wrong)
    ).toBeInTheDocument();
  });
});
