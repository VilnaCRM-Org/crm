import { render, type RenderResult, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import UIFooterContent from '@/platform/components/ui-footer/ui-footer-content/ui-footer';

import createPlatformI18n from '../../utils/create-platform-i18n';

jest.mock('@/platform/components/ui-footer/vilna-logo.svg', () => ({ ReactComponent: 'svg' }));

const renderFooterContent = (): RenderResult =>
  render(
    <I18nextProvider i18n={createPlatformI18n('en')}>
      <UIFooterContent />
    </I18nextProvider>
  );

describe('UIFooterContent', () => {
  it('renders the privacy link with its localized label, text and href', () => {
    renderFooterContent();

    const privacyLink = screen.getByRole('link', { name: 'Privacy Policy' });

    expect(privacyLink).toHaveAttribute('href', '/privacy-policy');
    expect(privacyLink).toHaveAttribute('aria-label', 'Privacy Policy');
    expect(privacyLink).toHaveTextContent('Privacy Policy');
  });

  it('renders the terms link with its localized label, text and href', () => {
    renderFooterContent();

    const termsLink = screen.getByRole('link', { name: 'Terms of Use' });

    expect(termsLink).toHaveAttribute('href', '/terms-of-use');
    expect(termsLink).toHaveAttribute('aria-label', 'Terms of Use');
    expect(termsLink).toHaveTextContent('Terms of Use');
  });

  it('exposes exactly the two localized legal links', () => {
    renderFooterContent();

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('aria-label'))).toEqual([
      'Privacy Policy',
      'Terms of Use',
    ]);
  });
});
