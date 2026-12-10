import { act, render, renderHook } from '@testing-library/react';
import { type JSX, type ReactNode, useRef } from 'react';
import { I18nextProvider } from 'react-i18next';

import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';
import useNotifications from '@vilnacrm/platform-module/hooks/use-notifications';
import UINotificationOutlet from '@vilnacrm/platform-module/ui/notification-outlet';

import createPlatformI18n from '../../../../utils/create-platform-i18n';
import resetPlatformStores from '../../../../utils/reset-platform-stores';

const OUTLET_COPY = {
  uk: {
    notice: {
      saved: 'Зміни збережено',
      save_failed: 'Не вдалося зберегти зміни. Спробуйте пізніше.',
    },
  },
};

const outletI18n = (): ReturnType<typeof createPlatformI18n> =>
  createPlatformI18n('uk', [], OUTLET_COPY);

const success = { kind: 'success', messageKey: 'notice.saved' } as const;
const failure = { kind: 'error', messageKey: 'notice.save_failed' } as const;

function Stage(): JSX.Element {
  const save = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <I18nextProvider i18n={outletI18n()}>
      <main>
        <h1 ref={heading} tabIndex={-1}>
          Налаштування
        </h1>
        <button type="button" ref={save}>
          Зберегти
        </button>
        <UINotificationOutlet returnFocusRef={save} fallbackFocusRef={heading} />
      </main>
    </I18nextProvider>
  );
}

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={outletI18n()}>{children}</I18nextProvider>
);

describe('UINotificationOutlet accessibility', () => {
  beforeEach(() => resetPlatformStores());

  it('has no axe violations before any raise', async () => {
    const { container } = render(<Stage />);

    await expectNoA11yViolations(container);
  });

  it.each([
    ['a success', [success]],
    ['an error', [failure]],
    ['a success and an error', [success, failure]],
  ] as const)('has no axe violations after %s is raised', async (_name, items) => {
    const port = renderHook(() => useNotifications(), { wrapper }).result.current;
    const { container } = render(<Stage />);

    act(() => port.raise({ items }));

    await expectNoA11yViolations(container);
  });
});
