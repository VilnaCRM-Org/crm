// @jest-environment jsdom

import '@tests/unit/utils/setup-bun-dom';
import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import type { JSX, ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';

import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';
import type { ErrorReporter } from '@vilnacrm/platform-module/error-reporting';
import type {
  RecoverableError,
  RecoveryStrategy,
} from '@vilnacrm/platform-module/reliability/types';
import UIErrorBoundary from '@vilnacrm/platform-module/ui/error-boundary';
import ErrorFallback from '@vilnacrm/platform-module/ui/error-boundary/error-fallback';
import RouteFallback from '@vilnacrm/platform-module/ui/route-fallback';
import UIButton from '@vilnacrm/platform-module/ui/ui-button';
import UIContainer from '@vilnacrm/platform-module/ui/ui-container';
import UILink from '@vilnacrm/platform-module/ui/ui-link';
import UILiveStatus from '@vilnacrm/platform-module/ui/ui-live-status';
import UITypography from '@vilnacrm/platform-module/ui/ui-typography';

import createPlatformI18n from '../utils/create-platform-i18n';

const ROUTE_FALLBACK_DELAY_MS = 150;
const HEADING = 'Something went wrong';
const UNEXPECTED = 'An unexpected error occurred. You can try again or go to the homepage.';

const recoveryFor = (strategy: RecoveryStrategy): RecoverableError => ({
  recoverable: strategy !== 'none',
  strategy,
  messageKey: 'error_boundary.unexpected',
  severity: 'error',
});

function Bomb(): JSX.Element {
  throw new Error('boom');
}

const renderPlatform = (
  element: ReactElement,
  options: Parameters<typeof render>[1] = {}
): ReturnType<typeof render> =>
  render(
    <MemoryRouter>
      <I18nextProvider i18n={createPlatformI18n('en')}>{element}</I18nextProvider>
    </MemoryRouter>,
    options
  );

interface ComponentCase {
  name: string;
  element: ReactElement;
  semantics: () => void;
}

const componentCases: ComponentCase[] = [
  {
    name: 'ui-button as a button',
    element: <UIButton>Save changes</UIButton>,
    semantics: () => expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled(),
  },
  {
    name: 'ui-button with an icon only',
    element: (
      <UIButton aria-label="Close">
        <svg aria-hidden="true" />
      </UIButton>
    ),
    semantics: () => expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument(),
  },
  {
    name: 'ui-button as a router link',
    element: <UIButton to="/settings">Open settings</UIButton>,
    semantics: () =>
      expect(screen.getByRole('link', { name: 'Open settings' })).toHaveAttribute(
        'href',
        '/settings'
      ),
  },
  {
    name: 'ui-button as a disabled outlined pill',
    element: (
      <UIButton variant="outlinedPill" disabled>
        Dismiss
      </UIButton>
    ),
    semantics: () => expect(screen.getByRole('button', { name: 'Dismiss' })).toBeDisabled(),
  },
  {
    name: 'ui-link',
    element: <UILink href="/docs">Documentation</UILink>,
    semantics: () =>
      expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', '/docs'),
  },
  {
    name: 'ui-typography heading',
    element: <UITypography component="h1">Title</UITypography>,
    semantics: () =>
      expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument(),
  },
  {
    name: 'ui-live-status, polite',
    element: <UILiveStatus message="Saved" />,
    semantics: () => expect(screen.getByRole('status')).toHaveTextContent('Saved'),
  },
  {
    name: 'ui-live-status, assertive',
    element: <UILiveStatus message="Save failed" politeness="assertive" />,
    semantics: () => expect(screen.getByRole('alert')).toHaveTextContent('Save failed'),
  },
  {
    name: 'ui-live-status with no message yet',
    element: <UILiveStatus message="" />,
    semantics: () => expect(screen.getByRole('status')).toBeEmptyDOMElement(),
  },
  {
    name: 'ui-container',
    element: (
      <UIContainer>
        <p>Content</p>
      </UIContainer>
    ),
    semantics: () => expect(screen.getByText('Content')).toBeInTheDocument(),
  },
  {
    name: 'error-boundary/error-fallback as the main landmark',
    element: <ErrorFallback recovery={recoveryFor('reset')} reset={jest.fn()} landmark="main" />,
    semantics: (): void => {
      expect(screen.getByRole('main')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: HEADING })).toHaveFocus();
      expect(screen.getByRole('alert')).toHaveTextContent(UNEXPECTED);
    },
  },
  {
    name: 'error-boundary/error-fallback as a region',
    element: <ErrorFallback recovery={recoveryFor('reset')} reset={jest.fn()} landmark="region" />,
    semantics: (): void => {
      expect(screen.queryByRole('main')).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: HEADING })).toBeInTheDocument();
    },
  },
  {
    name: 'error-boundary/error-fallback with a reload action and diagnostics',
    element: (
      <ErrorFallback
        error={new Error('chunk missing')}
        recovery={recoveryFor('reload')}
        reset={jest.fn()}
        reload={jest.fn()}
      />
    ),
    semantics: (): void => {
      expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument();
      expect(screen.getByText('Error details')).toBeInTheDocument();
    },
  },
  {
    name: 'error-boundary/error-fallback with no recovery action',
    element: <ErrorFallback recovery={recoveryFor('none')} reset={jest.fn()} />,
    semantics: (): void => {
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to homepage' })).toHaveAttribute('href', '/');
    },
  },
];

describe('WCAG 2.1 AA axe gate over the platform ui entries', () => {
  it.each(componentCases)('$name has no axe violations', async ({ element, semantics }) => {
    const { container } = renderPlatform(element);

    semantics();
    await expectNoA11yViolations(container);
  });

  describe('route-fallback', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('has no axe violations before and after its loader paints', async () => {
      const { container } = renderPlatform(<RouteFallback />);
      const status = screen.getByRole('status');

      expect(status).toBeEmptyDOMElement();
      act(() => {
        jest.advanceTimersByTime(ROUTE_FALLBACK_DELAY_MS);
      });
      expect(status).not.toBeEmptyDOMElement();
      jest.useRealTimers();

      await expectNoA11yViolations(container);
    });
  });

  it('error-boundary has no axe violations while it shows its fallback', async () => {
    const reporter: ErrorReporter = { report: jest.fn() };
    const onCaughtError = jest.fn();
    const { container } = renderPlatform(
      <UIErrorBoundary surface="app" reporter={reporter}>
        <Bomb />
      </UIErrorBoundary>,
      { onCaughtError }
    );

    expect(onCaughtError).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { level: 1, name: HEADING })).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent(UNEXPECTED);
    await expectNoA11yViolations(container);
  });
});
