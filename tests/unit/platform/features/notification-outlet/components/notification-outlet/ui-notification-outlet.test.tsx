import '@testing-library/jest-dom';
import { act, render, renderHook, screen } from '@testing-library/react';
import { createRef, type JSX, type ReactNode, type RefObject, useRef } from 'react';
import { I18nextProvider } from 'react-i18next';

import useNotifications from '@vilnacrm/platform-module/hooks/use-notifications';
import ALTERNATING_MARK from '@vilnacrm/platform-module/live-region/alternating-mark';
import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import UINotificationOutlet from '@vilnacrm/platform-module/ui/notification-outlet';

import createPlatformI18n from '../../../../utils/create-platform-i18n';
import resetPlatformStores from '../../../../utils/reset-platform-stores';

const CLEARED_NOTIFICATION_OUTLET = useNotificationOutletStore.getInitialState();

const OUTLET_COPY = {
  en: {
    notice: {
      saved: 'Changes saved',
      save_failed: 'The changes could not be saved. Please try again later.',
    },
  },
};

const outletI18n = (): ReturnType<typeof createPlatformI18n> =>
  createPlatformI18n('en', [], OUTLET_COPY);

const success = { kind: 'success', messageKey: 'notice.saved' } as const;
const failure = { kind: 'error', messageKey: 'notice.save_failed' } as const;

interface HostProps {
  readonly withFallback?: boolean;
}

function Host({ withFallback = true }: HostProps): JSX.Element {
  const save = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <I18nextProvider i18n={outletI18n()}>
      <h1 ref={heading} tabIndex={-1}>
        Settings
      </h1>
      <button type="button" ref={save}>
        Save
      </button>
      <UINotificationOutlet
        returnFocusRef={save}
        fallbackFocusRef={withFallback ? heading : undefined}
      />
    </I18nextProvider>
  );
}

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={outletI18n()}>{children}</I18nextProvider>
);

const portOf = (): ReturnType<typeof useNotifications> =>
  renderHook(() => useNotifications(), { wrapper }).result.current;

describe('UINotificationOutlet', () => {
  beforeEach(() => resetPlatformStores());

  it('holds one empty status region and one empty alert region before any raise', () => {
    render(<Host />);

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
    expect(screen.getByRole('status')).toHaveAttribute('aria-atomic', 'true');
    expect(screen.getByRole('alert')).toHaveAttribute('aria-atomic', 'true');
  });

  it('speaks a success in the status region and an error in the alert region only', () => {
    const port = portOf();
    render(<Host />);
    screen.getByRole('button', { name: 'Save' }).focus();

    act(() => port.raise({ items: [success, failure] }));

    expect(screen.getByRole('status')).toHaveTextContent(/^Changes saved/u);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The changes could not be saved. Please try again later.'
    );
    expect(screen.getByRole('status')).not.toHaveTextContent('could not be saved');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Changes saved');
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  });

  it('changes the text by the alternating mark on an identical repeat raise', () => {
    const port = portOf();
    render(<Host />);

    act(() => port.raise({ items: [success] }));
    const first = screen.getByRole('status').textContent;
    act(() => port.raise({ items: [success] }));
    const second = screen.getByRole('status').textContent;
    act(() => port.raise({ items: [success] }));
    const third = screen.getByRole('status').textContent;

    expect(first).toBe(`Changes saved${ALTERNATING_MARK}`);
    expect(second).toBe('Changes saved');
    expect(third).toBe(first);
  });

  it('publishes both focus return refs on mount', () => {
    render(<Host />);

    const { focus } = useNotificationOutletStore.getState();

    expect(focus?.primary.current).toBe(screen.getByRole('button', { name: 'Save' }));
    expect(focus?.fallback?.current).toBe(screen.getByRole('heading', { name: 'Settings' }));
  });

  it('publishes no fallback when none is given', () => {
    render(<Host withFallback={false} />);

    const { focus } = useNotificationOutletStore.getState();

    expect(focus?.primary.current).toBe(screen.getByRole('button', { name: 'Save' }));
    expect(focus?.fallback).toBeUndefined();
  });

  it('clears the whole outlet when it unmounts', () => {
    const port = portOf();
    const { unmount } = render(<Host />);
    act(() => port.raise({ items: [success, failure] }));

    unmount();

    const state = useNotificationOutletStore.getState();
    expect(state.shown).toEqual(CLEARED_NOTIFICATION_OUTLET.shown);
    expect(state.raised).toEqual(CLEARED_NOTIFICATION_OUTLET.raised);
    expect(state.announcement).toEqual({ polite: '', assertive: '' });
    expect(state.focus).toBeNull();
  });

  it('republishes changed focus refs and keeps what is shown and announced', () => {
    const port = portOf();
    const outlet = (
      primary: RefObject<HTMLElement | null>,
      fallback: RefObject<HTMLElement | null>
    ): JSX.Element => <UINotificationOutlet returnFocusRef={primary} fallbackFocusRef={fallback} />;
    const refs = [0, 1, 2].map(() => createRef<HTMLElement>());
    const [first, second, third] = refs as [
      RefObject<HTMLElement | null>,
      RefObject<HTMLElement | null>,
      RefObject<HTMLElement | null>,
    ];
    const { rerender } = render(outlet(first, second), { wrapper });
    act(() => port.raise({ items: [success, failure] }));
    const { shown, raised, announcement } = useNotificationOutletStore.getState();

    rerender(outlet(third, second));
    expect(useNotificationOutletStore.getState().focus?.primary).toBe(third);
    rerender(outlet(third, first));

    const state = useNotificationOutletStore.getState();
    expect(state.focus).toEqual({ primary: third, fallback: first });
    expect(state.focus?.fallback).toBe(first);
    expect(state.shown).toBe(shown);
    expect(state.raised).toBe(raised);
    expect(state.announcement).toBe(announcement);
    expect(state.shown.items).toHaveLength(2);
  });

  it('adds no notification region other than the two', () => {
    render(<Host />);

    expect(screen.queryAllByRole('status').length + screen.queryAllByRole('alert').length).toBe(2);
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
  });

  it('draws nothing but the two regions after a raise', () => {
    const port = portOf();
    render(<Host />);

    act(() => port.raise({ items: [success] }));

    expect(screen.getAllByText(/^Changes saved/u)).toEqual([screen.getByRole('status')]);
    expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: 'Save' })]);
  });
});
