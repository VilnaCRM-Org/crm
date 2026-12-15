import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';
import UIFooter from '@vilnacrm/platform-module/ui/ui-footer';

import createPlatformI18n from '../../utils/create-platform-i18n';

jest.mock('@/platform/components/ui-footer/vilna-logo.svg', () => ({ ReactComponent: 'svg' }));

describe('UIFooter', () => {
  it('renders one accessible footer landmark holding the two legal links', async () => {
    const { container } = render(
      <I18nextProvider i18n={createPlatformI18n('uk')}>
        <UIFooter />
      </I18nextProvider>
    );

    const footer = screen.getByRole('contentinfo');

    expect(footer.tagName).toBe('FOOTER');
    expect(
      within(footer)
        .getAllByRole('link')
        .map((link) => [link.getAttribute('href'), link.textContent])
    ).toEqual([
      ['/privacy-policy', 'Політика конфіденційності'],
      ['/terms-of-use', 'Умови користування'],
    ]);
    await expectNoA11yViolations(container);
  });
});
