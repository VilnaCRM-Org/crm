import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { type ComponentProps, createRef, type JSX, type ReactNode, useState } from 'react';
import * as ReactHookForm from 'react-hook-form';
import * as ReactI18next from 'react-i18next';
import { I18nextProvider } from 'react-i18next';

import Form from '@/modules/user/features/settings/components/profile-form/profile-section-form';
import type { ProfileFieldError } from '@/modules/user/features/settings/types/user-profile';
import { buildEmail, buildFullName, buildPassword, buildUserEntity } from '@tests/builders';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import { styleRuleFor } from '@tests/unit/utils/emotion-style-rules';
import loadIsolated from '@tests/unit/utils/isolated-module';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import useConnectivityStore from '@vilnacrm/platform-module/connectivity';

type ProfileSectionFormProps = ComponentProps<typeof Form>;
type ProfileSection = ProfileSectionFormProps['section'];

const NEW_NAME = buildFullName();
const NEW_PASSWORD = buildPassword();
const ENTERED_PASSWORD = buildPassword();

const mockUpdate = jest.fn();

jest.mock('@vilnacrm/platform-module/di', () => ({
  __esModule: true,
  useService: (): object => ({ update: mockUpdate, resend: jest.fn() }),
}));

const NAME = 'Ваше ПІБ';
const EMAIL = 'E-mail';
const CODE = 'Код із застосунку';
const TOTP = '123456';
const CURRENT = 'Поточний пароль';
const NEW = 'Новий пароль';
const SAVE_NAME = 'Зберегти ім’я';
const SAVE_EMAIL = 'Зберегти пошту';
const SAVE = 'Зберегти зміни';
const CLEAR = 'Очистити';
const NO_CHANGES = 'Немає змін для збереження';
const OFFLINE = "Ви офлайн. Надсилання недоступне, доки з'єднання не відновиться.";
const WRONG_PASSWORD = 'Неправильний поточний пароль';
const WRONG_CODE = 'Невірний код. Спробуйте ще раз.';
const BAD_NAME = 'Будь ласка, введіть повне ім’я у правильному форматі';

const user = buildUserEntity({
  fullName: buildFullName(),
  email: buildEmail(),
  confirmed: true,
});

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>
    <main>{children}</main>
  </I18nextProvider>
);

const contextOf = (entity = user, twoFactorOn = false): ProfileSectionFormProps['context'] => ({
  user: entity,
  adoption: {
    adopt: jest.fn(),
    confirm: jest.fn(),
    isCurrent: (): boolean => true,
    revision: (): number => 0,
  },
  saveRef: createRef<HTMLElement>(),
  headingRef: createRef<HTMLElement>(),
  twoFactorOn,
  signOut: jest.fn(),
});

const contextFor = (section: ProfileSection): ProfileSectionFormProps['context'] =>
  contextOf(user, section === 'email');

const renderFresh = async (section: ProfileSection, context = contextOf()): Promise<void> => {
  const Fresh = await loadIsolated(async () => {
    jest.doMock('react', () => React);
    jest.doMock('react-hook-form', () => ReactHookForm);
    jest.doMock('react-i18next', () => ReactI18next);
    return (
      await import('@/modules/user/features/settings/components/profile-form/profile-section-form')
    ).default;
  });
  render(<Fresh context={context} section={section} />, { wrapper });
};

const sectionForm = (section: ProfileSection, context = contextOf()): JSX.Element => (
  <Form context={context} section={section} />
);

function AdoptingSection(): JSX.Element {
  const [current, setCurrent] = useState(user);
  const [context] = useState(() => contextOf());
  return (
    <Form
      section="fullName"
      context={{
        ...context,
        user: current,
        adoption: { ...context.adoption, adopt: setCurrent },
      }}
    />
  );
}

const field = (label: string): HTMLInputElement => screen.getByLabelText(label) as HTMLInputElement;

const hiddenButton = (name: string): HTMLElement => {
  const button = screen
    .getAllByRole('button', { hidden: true })
    .find((candidate) => candidate.textContent === name);
  if (button === undefined) throw new Error(`no ${name} button`);
  return button;
};

const noticeHolder = (): HTMLElement => {
  const text = screen.getByText(OFFLINE);
  const holder = [...screen.queryAllByRole('status'), ...screen.getAllByRole('generic')].find(
    (node) => node.getAttribute('tabindex') === '-1' && node.contains(text)
  );
  if (holder === undefined) throw new Error('no offline notice');
  return holder;
};

const invalidWith = (...items: ProfileFieldError[]): object => ({
  kind: 'invalid',
  errors: { items },
});

const revealName = async (): Promise<void> => {
  await userEvent.type(field(NAME), ' Іванівна');
};

const revealEmail = async (): Promise<void> => {
  await userEvent.type(field(EMAIL), '.ua');
  await userEvent.type(field(CODE), TOTP);
};

const revealPassword = async (): Promise<void> => {
  await userEvent.type(field(CURRENT), ENTERED_PASSWORD);
  await userEvent.type(field(NEW), NEW_PASSWORD);
};

const REVEALS: Record<ProfileSection, () => Promise<void>> = {
  fullName: revealName,
  email: revealEmail,
  password: revealPassword,
};

type A11yState = 'resting' | 'revealed' | 'busy' | 'field error';

const A11Y_STATES: readonly A11yState[] = ['resting', 'revealed', 'busy', 'field error'];

const A11Y_SECTIONS = [
  ['fullName', SAVE_NAME],
  ['email', SAVE_EMAIL],
  ['password', SAVE],
] as const;

const A11Y_ERRORS: Record<ProfileSection, readonly [ProfileFieldError, string, string]> = {
  fullName: [{ field: 'fullName', reason: 'name_rejected' }, NAME, BAD_NAME],
  email: [{ field: 'twoFactorCode', reason: 'code_invalid' }, CODE, WRONG_CODE],
  password: [{ field: 'currentPassword', reason: 'password_wrong' }, CURRENT, WRONG_PASSWORD],
};

const A11Y_CASES = A11Y_SECTIONS.flatMap(([section, saveLabel]) =>
  A11Y_STATES.map((state) => [section, state, saveLabel] as const)
);

const submit = async (saveLabel: string): Promise<void> => {
  await userEvent.click(screen.getByRole('button', { name: saveLabel }));
};

const A11Y_DRIVERS: Record<
  A11yState,
  (section: ProfileSection, saveLabel: string) => Promise<void>
> = {
  resting: async () => undefined,
  revealed: async (section) => {
    await REVEALS[section]();
  },
  busy: async (section, saveLabel) => {
    mockUpdate.mockReturnValue(new Promise(() => undefined));
    await REVEALS[section]();
    await submit(saveLabel);
    await waitFor(() => expect(screen.getByRole('button', { name: saveLabel })).toBeDisabled());
  },
  'field error': async (section, saveLabel) => {
    const [error, label, message] = A11Y_ERRORS[section];
    mockUpdate.mockResolvedValue(invalidWith(error));
    await REVEALS[section]();
    await submit(saveLabel);
    expect(await screen.findByText(message)).toBeInTheDocument();
    await waitFor(() => expect(field(label)).toHaveAttribute('aria-invalid', 'true'));
  },
};

describe('ProfileSectionForm', () => {
  beforeEach(() => {
    mockUpdate.mockReset();
    mockUpdate.mockResolvedValue({ kind: 'ok', user });
    resetClientStores();
  });

  describe('at rest', () => {
    it.each([
      ['fullName', NAME, SAVE_NAME],
      ['email', EMAIL, SAVE_EMAIL],
    ] as const)(
      'shows only the %s field and hides its Save with display none',
      (section, label, saveLabel) => {
        render(sectionForm(section, contextOf(user, true)), { wrapper });

        expect(field(label)).toBeVisible();
        expect(screen.getAllByRole('textbox')).toHaveLength(1);
        expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: saveLabel })).not.toBeInTheDocument();
        expect(hiddenButton(saveLabel)).toHaveStyle({ display: 'none' });
        expect(screen.queryByRole('button', { name: CLEAR })).not.toBeInTheDocument();
      }
    );

    it('keeps the password form fully visible with its Save and Clear', () => {
      render(sectionForm('password'), { wrapper });

      expect(field(CURRENT)).toBeVisible();
      expect(field(NEW)).toBeVisible();
      expect(screen.getByRole('button', { name: SAVE })).toBeVisible();
      expect(screen.getByRole('button', { name: CLEAR })).toBeVisible();
    });

    it('draws the actions divider in the password form only', () => {
      const dividers = (): HTMLElement[] =>
        screen
          .getAllByRole('generic', { hidden: true })
          .filter(
            (node) =>
              node.getAttribute('aria-hidden') === 'true' &&
              styleRuleFor(node)?.getPropertyValue('border-top') === '1px solid #EAECEE'
          );
      const { unmount } = render(sectionForm('password'), { wrapper });
      expect(dividers()).toHaveLength(1);
      unmount();

      render(sectionForm('fullName'), { wrapper });

      expect(dividers()).toEqual([]);
    });

    it('keeps its status region empty', () => {
      render(sectionForm('fullName'), { wrapper });

      screen.getAllByRole('status').forEach((region) => expect(region).toBeEmptyDOMElement());
    });

    it('never moves focus', () => {
      render(sectionForm('fullName'), { wrapper });

      expect(document.body).toHaveFocus();
    });
  });

  describe('reveal and collapse', () => {
    it.each([
      ['fullName', NAME, ' Іванівна', SAVE_NAME],
      ['email', EMAIL, '.ua', SAVE_EMAIL],
    ] as const)(
      'reveals the %s Save and Clear, and no password, once the value differs',
      async (section, label, edit, saveLabel) => {
        render(sectionForm(section), { wrapper });

        await userEvent.type(field(label), edit);

        expect(screen.getAllByRole('textbox')).toHaveLength(1);
        expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
        const save = screen.getByRole('button', { name: saveLabel });
        expect(save).toBeVisible();
        expect(save).toHaveStyle({ display: 'inline-flex' });
        expect(screen.getByRole('button', { name: CLEAR })).toBeVisible();
      }
    );

    it('reveals the code field of an e-mail change while 2FA is on', async () => {
      render(sectionForm('email', contextOf(user, true)), { wrapper });

      await userEvent.type(field(EMAIL), '.ua');

      expect(field(CODE)).toBeVisible();
      expect(screen.getByRole('button', { name: SAVE_EMAIL })).toBeVisible();
    });

    it('collapses again when the value is typed back to the saved one', async () => {
      render(sectionForm('email', contextOf(user, true)), { wrapper });
      await userEvent.type(field(EMAIL), 'x');
      expect(field(CODE)).toBeVisible();

      await userEvent.type(field(EMAIL), '{Backspace}');

      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: CLEAR })).not.toBeInTheDocument();
      expect(hiddenButton(SAVE_EMAIL)).toHaveStyle({ display: 'none' });
      expect(field(EMAIL)).toHaveFocus();
    });

    it('moves focus to the input when Clear removes itself', async () => {
      render(sectionForm('email', contextOf(user, true)), { wrapper });
      await revealEmail();

      await userEvent.click(screen.getByRole('button', { name: CLEAR }));

      expect(field(EMAIL)).toHaveValue(user.email);
      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: CLEAR })).not.toBeInTheDocument();
      expect(field(EMAIL)).toHaveFocus();
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('keeps focus on the password Clear, which never leaves', async () => {
      render(sectionForm('password'), { wrapper });
      await userEvent.type(field(NEW), NEW_PASSWORD);
      const clear = screen.getByRole('button', { name: CLEAR });

      await userEvent.click(clear);

      expect(field(NEW)).toHaveValue('');
      expect(clear).toHaveFocus();
    });

    it('collapses after a save and reads the new value from the saved entity', async () => {
      const saved = { ...user, fullName: NEW_NAME };
      mockUpdate.mockResolvedValue({ kind: 'ok', user: saved });
      render(<AdoptingSection />, { wrapper });
      await userEvent.clear(field(NAME));
      await userEvent.type(field(NAME), NEW_NAME);

      await userEvent.click(screen.getByRole('button', { name: SAVE_NAME }));

      await waitFor(() => expect(field(NAME)).toHaveFocus());
      expect(field(NAME)).toHaveValue(NEW_NAME);
      expect(hiddenButton(SAVE_NAME)).toHaveStyle({ display: 'none' });
    });

    it('keeps the form open and its values after a failed save', async () => {
      mockUpdate.mockResolvedValue({ kind: 'failed', reason: 'rejected' });
      render(sectionForm('email', contextOf(user, true)), { wrapper });
      await revealEmail();

      await userEvent.click(screen.getByRole('button', { name: SAVE_EMAIL }));

      await waitFor(() => expect(screen.getByRole('button', { name: SAVE_EMAIL })).toHaveFocus());
      expect(field(CODE)).toHaveValue(TOTP);
      expect(field(EMAIL)).toHaveValue(`${user.email}.ua`);
    });
  });

  describe('submitting', () => {
    it.each([
      ['fullName', NAME],
      ['email', EMAIL],
    ] as const)('says there is nothing to save on Enter in a clean %s form', async (section, l) => {
      render(sectionForm(section), { wrapper });

      await userEvent.type(field(l), '{Enter}');

      expect(await screen.findByText(NO_CHANGES)).toBeInTheDocument();
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: CLEAR })).not.toBeInTheDocument();
    });

    it('sends only the name, with no password', async () => {
      render(sectionForm('fullName'), { wrapper });
      await revealName();

      await userEvent.click(screen.getByRole('button', { name: SAVE_NAME }));

      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
      expect(mockUpdate.mock.calls[0]?.[0]).toStrictEqual({
        kind: 'update',
        id: user.id,
        fullName: `${user.fullName} Іванівна`,
      });
    });

    it('sends only the e-mail with its code, with no password', async () => {
      render(sectionForm('email', contextOf(user, true)), { wrapper });
      await revealEmail();

      await userEvent.click(screen.getByRole('button', { name: SAVE_EMAIL }));

      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
      expect(mockUpdate.mock.calls[0]?.[0]).toStrictEqual({
        kind: 'update',
        id: user.id,
        email: `${user.email}.ua`,
        twoFactorCode: TOTP,
      });
    });

    it('labels the Save of a first password and sends it with no current password', async () => {
      render(sectionForm('password', contextOf({ ...user, hasPassword: false })), { wrapper });
      await userEvent.type(field(NEW), NEW_PASSWORD);

      await userEvent.click(screen.getByRole('button', { name: 'Встановити пароль' }));

      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
      expect(screen.queryByLabelText(CURRENT)).not.toBeInTheDocument();
      expect(mockUpdate.mock.calls[0]?.[0]).toStrictEqual({
        kind: 'set_password',
        id: user.id,
        newPassword: NEW_PASSWORD,
        twoFactorCode: undefined,
      });
    });

    it('announces the running save with the saving label', async () => {
      mockUpdate.mockReturnValue(new Promise(() => undefined));
      render(sectionForm('fullName'), { wrapper });
      await revealName();

      await userEvent.click(screen.getByRole('button', { name: SAVE_NAME }));

      expect(screen.getAllByRole('status').map((node) => node.textContent)).toContain(
        'Збереження…'
      );
    });
  });

  describe('server errors', () => {
    it.each([
      ['code_required', 'Введіть код із застосунку автентифікації'],
      ['code_invalid', WRONG_CODE],
    ] as const)('routes a %s error to the e-mail code field', async (reason, message) => {
      mockUpdate.mockResolvedValue(invalidWith({ field: 'twoFactorCode', reason }));
      render(sectionForm('email', contextOf(user, true)), { wrapper });
      await revealEmail();

      await userEvent.click(screen.getByRole('button', { name: SAVE_EMAIL }));

      expect(await screen.findByText(message)).toHaveAttribute(
        'id',
        'emailTwoFactorCode-helper-text'
      );
      expect(field(CODE)).toHaveAttribute('aria-invalid', 'true');
      expect(field(CODE)).toHaveAccessibleDescription(expect.stringContaining(message));
      await waitFor(() => expect(field(CODE)).toHaveFocus());
    });

    it.each([
      ['code_required', 'Введіть код із застосунку автентифікації'],
      ['code_invalid', WRONG_CODE],
    ] as const)('routes a %s error to the first-password code field', async (reason, message) => {
      mockUpdate.mockResolvedValue(invalidWith({ field: 'twoFactorCode', reason }));
      render(sectionForm('password', contextOf({ ...user, hasPassword: false }, true)), {
        wrapper,
      });
      await userEvent.type(field(NEW), NEW_PASSWORD);
      await userEvent.type(field(CODE), TOTP);

      await userEvent.click(screen.getByRole('button', { name: 'Встановити пароль' }));

      expect(await screen.findByText(message)).toHaveAttribute(
        'id',
        'passwordTwoFactorCode-helper-text'
      );
      expect(field(CODE)).toHaveAttribute('aria-invalid', 'true');
      expect(field(CODE)).toHaveAccessibleDescription(expect.stringContaining(message));
      expect(field(NEW)).not.toHaveAttribute('aria-invalid', 'true');
      await waitFor(() => expect(field(CODE)).toHaveFocus());
      expect(mockUpdate.mock.calls[0]?.[0]).toStrictEqual({
        kind: 'set_password',
        id: user.id,
        newPassword: NEW_PASSWORD,
        twoFactorCode: TOTP,
      });
    });

    it('ignores a current password error in the e-mail form', async () => {
      mockUpdate.mockResolvedValue(
        invalidWith({ field: 'currentPassword', reason: 'password_wrong' })
      );
      render(sectionForm('email', contextOf(user, true)), { wrapper });
      await revealEmail();

      await userEvent.click(screen.getByRole('button', { name: SAVE_EMAIL }));
      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
      await act(async () => undefined);

      expect(screen.queryByText(WRONG_PASSWORD)).not.toBeInTheDocument();
    });

    it('routes a current password error to the current field of the password form', async () => {
      mockUpdate.mockResolvedValue(
        invalidWith({ field: 'currentPassword', reason: 'password_wrong' })
      );
      render(sectionForm('password'), { wrapper });
      await userEvent.type(field(CURRENT), ENTERED_PASSWORD);
      await userEvent.type(field(NEW), NEW_PASSWORD);

      await userEvent.click(screen.getByRole('button', { name: SAVE }));

      expect(await screen.findByText(WRONG_PASSWORD)).toHaveAttribute(
        'id',
        'currentPassword-helper-text'
      );
      await waitFor(() => expect(field(CURRENT)).toHaveFocus());
    });

    it('focuses the e-mail before its code when the server rejects both', async () => {
      mockUpdate.mockResolvedValue(
        invalidWith(
          { field: 'twoFactorCode', reason: 'code_invalid' },
          { field: 'email', reason: 'email_taken' }
        )
      );
      render(sectionForm('email', contextOf(user, true)), { wrapper });
      await revealEmail();

      await userEvent.click(screen.getByRole('button', { name: SAVE_EMAIL }));

      expect(await screen.findByText(WRONG_CODE)).toBeInTheDocument();
      expect(field(CODE)).toHaveAttribute('aria-invalid', 'true');
      await waitFor(() => expect(field(EMAIL)).toHaveFocus());
    });

    it.each([
      ['email_taken', 'Електронна адреса вже використовується'],
      ['email_invalid', 'Будь ласка, введіть коректну електронну адресу'],
    ] as const)('shows the %s message on the e-mail field', async (reason, message) => {
      mockUpdate.mockResolvedValue(invalidWith({ field: 'email', reason }));
      render(sectionForm('email', contextOf(user, true)), { wrapper });
      await revealEmail();

      await userEvent.click(screen.getByRole('button', { name: SAVE_EMAIL }));

      await waitFor(() => expect(field(EMAIL)).toHaveAttribute('aria-invalid', 'true'));
      expect(field(EMAIL)).toHaveAccessibleDescription(expect.stringContaining(message));
    });

    it('shows the new password error on the new password field', async () => {
      mockUpdate.mockResolvedValue(
        invalidWith({ field: 'newPassword', reason: 'new_password_rejected' })
      );
      render(sectionForm('password'), { wrapper });
      await userEvent.type(field(CURRENT), ENTERED_PASSWORD);
      await userEvent.type(field(NEW), NEW_PASSWORD);

      await userEvent.click(screen.getByRole('button', { name: SAVE }));

      expect(
        await screen.findByText('Пароль не відповідає вимогам. Перевірте правила нижче')
      ).toHaveAttribute('id', 'newPassword-helper-text');
      await waitFor(() => expect(field(NEW)).toHaveFocus());
    });

    it('ignores an error on a field its section does not own', async () => {
      mockUpdate.mockResolvedValue(invalidWith({ field: 'email', reason: 'email_taken' }));
      render(sectionForm('fullName'), { wrapper });
      await revealName();

      await userEvent.click(screen.getByRole('button', { name: SAVE_NAME }));
      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
      await act(async () => undefined);

      expect(screen.queryByText('Електронна адреса вже використовується')).not.toBeInTheDocument();
      expect(field(NAME)).not.toHaveAttribute('aria-invalid', 'true');
    });

    it('ignores an unknown reason on a field it owns', async () => {
      mockUpdate.mockResolvedValue(
        invalidWith({ field: 'fullName', reason: 'unknown' } as unknown as ProfileFieldError)
      );
      render(sectionForm('fullName'), { wrapper });
      await revealName();

      await userEvent.click(screen.getByRole('button', { name: SAVE_NAME }));
      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
      await act(async () => undefined);

      expect(field(NAME)).not.toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('on a module loaded in the test', () => {
    it.each([
      ['fullName', SAVE_NAME],
      ['email', SAVE_EMAIL],
      ['password', SAVE],
    ] as const)('labels the %s Save', async (section, label) => {
      await renderFresh(section);

      expect(hiddenButton(label)).toBeInTheDocument();
    });

    it.each([
      ['fullName', SAVE_NAME],
      ['email', SAVE_EMAIL],
    ] as const)('keeps the %s Save label for a user with no password', async (section, label) => {
      await renderFresh(section, contextOf({ ...user, hasPassword: false }));

      expect(hiddenButton(label)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Встановити пароль' })).not.toBeInTheDocument();
    });

    it('labels the Save of a first password', async () => {
      await renderFresh('password', contextOf({ ...user, hasPassword: false }));

      expect(hiddenButton('Встановити пароль')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: SAVE })).not.toBeInTheDocument();
    });

    it.each([
      [
        'name_rejected',
        'fullName',
        'fullName',
        NAME,
        'Будь ласка, введіть повне ім’я у правильному форматі',
      ],
      ['email_taken', 'email', 'email', EMAIL, 'Електронна адреса вже використовується'],
      ['email_invalid', 'email', 'email', EMAIL, 'Будь ласка, введіть коректну електронну адресу'],
      ['code_invalid', 'twoFactorCode', 'email', CODE, WRONG_CODE],
      ['code_required', 'twoFactorCode', 'email', CODE, 'Введіть код із застосунку автентифікації'],
      ['password_wrong', 'currentPassword', 'password', CURRENT, 'Неправильний поточний пароль'],
      [
        'new_password_rejected',
        'newPassword',
        'password',
        NEW,
        'Пароль не відповідає вимогам. Перевірте правила нижче',
      ],
    ] as const)(
      'maps %s on %s to its message, under its field, focused, in the %s section',
      async (reason, name, section, label, message) => {
        mockUpdate.mockResolvedValue(invalidWith({ field: name, reason }));
        await renderFresh(section, contextFor(section));
        await REVEALS[section]();

        await userEvent.keyboard('{Enter}');

        await waitFor(() => expect(field(label)).toHaveFocus());
        expect(field(label)).toHaveAttribute('aria-invalid', 'true');
        expect(field(label)).toHaveAccessibleDescription(expect.stringContaining(message));
      }
    );

    it('links the e-mail to its status row', async () => {
      await renderFresh('email', contextOf(buildUserEntity({ confirmed: false })));

      expect(screen.getByText('E-mail не підтверджено')).toHaveAttribute('id', 'email-status');
      expect(field(EMAIL).getAttribute('aria-describedby')?.split(' ')).toContain('email-status');
    });
  });

  describe('offline notice', () => {
    const goOffline = (): void => {
      act(() => useConnectivityStore.setState({ online: false }));
    };

    it('renders no notice in a clean name form, even offline, and holds its Save', () => {
      render(sectionForm('fullName'), { wrapper });

      goOffline();

      expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
      expect(hiddenButton(SAVE_NAME)).toHaveAttribute('aria-disabled', 'true');
      expect(hiddenButton(SAVE_NAME)).not.toHaveAttribute('aria-describedby');
    });

    it('renders the notice before the Save of a revealed form, in no live region', async () => {
      render(sectionForm('email'), { wrapper });
      await userEvent.type(field(EMAIL), '.ua');

      goOffline();

      const save = screen.getByRole('button', { name: SAVE_EMAIL });
      const holder = noticeHolder();
      expect(holder).not.toHaveAttribute('role');
      expect(holder).not.toHaveAttribute('aria-atomic');
      expect(field(EMAIL).compareDocumentPosition(holder)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(holder.compareDocumentPosition(save)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(save).toBeDisabled();
      expect(save).toHaveAccessibleDescription(OFFLINE);
    });

    it('announces through the live notice in the password form', () => {
      render(sectionForm('password'), { wrapper });

      goOffline();

      expect(noticeHolder()).toHaveAttribute('role', 'status');
      expect(screen.getByRole('button', { name: SAVE })).toBeDisabled();
    });
  });

  describe('accessibility', () => {
    it.each(A11Y_CASES)(
      'has no accessibility violation in the %s section, %s',
      async (section, state, saveLabel) => {
        const { container } = render(sectionForm(section, contextFor(section)), { wrapper });
        await A11Y_DRIVERS[state](section, saveLabel);

        await expectNoA11yViolations(container);
      }
    );
  });

  describe('three forms side by side', () => {
    it('never duplicates an input id, with both code fields revealed', async () => {
      const social = { ...user, hasPassword: false };
      render(
        <>
          {sectionForm('fullName', contextOf(social, true))}
          {sectionForm('email', contextOf(social, true))}
          {sectionForm('password', contextOf(social, true))}
        </>,
        { wrapper }
      );

      await userEvent.type(field(NAME), 'x');
      await userEvent.type(field(EMAIL), 'x');

      const [emailCode, passwordCode] = screen.getAllByLabelText(CODE);
      expect([
        field(NAME).id,
        field(EMAIL).id,
        emailCode?.id,
        passwordCode?.id,
        field(NEW).id,
      ]).toEqual([
        'fullName',
        'email',
        'emailTwoFactorCode',
        'passwordTwoFactorCode',
        'newPassword',
      ]);
      const allIds = [...document.body.innerHTML.matchAll(/ id="([^"]+)"/g)].map((id) => id[1]);
      expect(allIds.length).toBeGreaterThan(6);
      expect(new Set(allIds).size).toBe(allIds.length);
    });
  });
});
