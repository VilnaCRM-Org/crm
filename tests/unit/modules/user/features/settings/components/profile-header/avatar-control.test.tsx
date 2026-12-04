import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type JSX, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import { AvatarControl } from '@/modules/user/features/settings/components/profile-header';
import { buildAvatarFile } from '@tests/builders';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>
    <main>{children}</main>
  </I18nextProvider>
);

const ACCEPT = 'image/jpeg,image/png,image/webp';

const mountControl = (
  overrides: Partial<Parameters<typeof AvatarControl>[0]> = {}
): Parameters<typeof AvatarControl>[0] & {
  readonly onUpload: jest.Mock;
  readonly onRemove: jest.Mock;
} => {
  const props = {
    hasAvatar: false,
    busy: null,
    accept: ACCEPT,
    onUpload: jest.fn(),
    onRemove: jest.fn(),
    buttonRef: createRef<HTMLButtonElement>(),
    ...overrides,
  };
  render(
    <AvatarControl
      hasAvatar={props.hasAvatar}
      busy={props.busy}
      accept={props.accept}
      onUpload={props.onUpload}
      onRemove={props.onRemove}
      buttonRef={props.buttonRef}
    />,
    { wrapper }
  );
  return props as typeof props & { onUpload: jest.Mock; onRemove: jest.Mock };
};

const button = (): HTMLElement =>
  screen.getByRole('button', { name: 'Змінити фото профілю', hidden: true });

const fileInput = (): HTMLInputElement =>
  screen.getByLabelText('Оберіть фото профілю (JPEG, PNG або WebP, до 2 МБ)');

describe('AvatarControl', () => {
  it('is a named menu button whose ref the page can focus', () => {
    const handlers = mountControl();

    expect(button()).toHaveAttribute('aria-haspopup', 'menu');
    expect(button()).toHaveAttribute('aria-expanded', 'false');
    expect(button()).not.toHaveAttribute('aria-controls');
    expect(button()).toHaveAttribute('aria-disabled', 'false');
    expect(handlers.buttonRef.current).toBe(button());
  });

  it('opens a menu with only "upload" when there is no photo', async () => {
    mountControl();

    await userEvent.click(button());

    const menu = screen.getByRole('menu');
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    expect(button()).toHaveAttribute('aria-controls', menu.id);
    expect(menu).toHaveAttribute('aria-labelledby', button().id);
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent)
    ).toEqual(['Завантажити фото']);
  });

  it('offers "remove" as well when a photo exists, and removes through it', async () => {
    const handlers = mountControl({ hasAvatar: true });

    await userEvent.click(button());
    await userEvent.click(screen.getByRole('menuitem', { name: 'Видалити фото' }));

    expect(handlers.onRemove).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(handlers.onUpload).not.toHaveBeenCalled();
  });

  it('opens the hidden file input from "upload" and closes the menu', async () => {
    mountControl();
    const click = jest.spyOn(fileInput(), 'click');

    await userEvent.click(button());
    await userEvent.click(screen.getByRole('menuitem', { name: 'Завантажити фото' }));

    expect(click).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('is operable from the keyboard and returns focus to the button on Escape', async () => {
    mountControl({ hasAvatar: true });

    act(() => button().focus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Завантажити фото' })).toHaveFocus()
    );
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Видалити фото' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(button()).toHaveFocus());
    expect(button()).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps the file input out of the tab order and limited to the accepted types', () => {
    mountControl();

    expect(fileInput()).toHaveAttribute('type', 'file');
    expect(fileInput()).toHaveAttribute('tabindex', '-1');
    expect(fileInput()).toHaveAttribute('accept', ACCEPT);
  });

  it('hands the picked file on and clears the input so the same file can be picked again', () => {
    const handlers = mountControl();
    const file = buildAvatarFile();

    fireEvent.change(fileInput(), { target: { files: [file] } });

    expect(handlers.onUpload).toHaveBeenCalledWith(file);
    expect(fileInput().value).toBe('');
  });

  it('does nothing for an input that reports no file list', () => {
    const handlers = mountControl();
    Object.defineProperty(fileInput(), 'files', { value: null });

    fireEvent.change(fileInput());

    expect(handlers.onUpload).not.toHaveBeenCalled();
  });

  it('does nothing when the picker closes without a file', () => {
    const handlers = mountControl();

    fireEvent.change(fileInput(), { target: { files: [] } });

    expect(handlers.onUpload).not.toHaveBeenCalled();
  });

  it.each([
    ['upload', 'Завантажуємо фото…'],
    ['remove', 'Видаляємо фото…'],
  ] as const)(
    'while busy with %s, shows a spinner, announces it and opens no menu',
    async (busy, text) => {
      mountControl({ busy, hasAvatar: true });

      expect(screen.getByRole('status')).toHaveTextContent(text);
      expect(button()).toHaveAttribute('aria-disabled', 'true');
      expect(button().innerHTML).toMatch(
        /^<span[^>]*MuiCircularProgress-root[^>]*aria-hidden="true"/
      );

      await userEvent.click(button());

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    }
  );

  it('announces nothing and shows the pencil while idle', () => {
    mountControl();

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(button().innerHTML).not.toMatch(/MuiCircularProgress-root/);
    expect(button().innerHTML).toMatch(/^<svg/);
  });

  it.each([false, true])(
    'has no axe violation with the menu open (photo: %s)',
    async (hasAvatar) => {
      mountControl({ hasAvatar });
      await userEvent.click(button());

      await expectNoA11yViolations(document.body);
    }
  );
});
