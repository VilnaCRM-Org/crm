import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { type ComponentProps, type JSX, type ReactNode, useEffect } from 'react';
import * as ReactHookForm from 'react-hook-form';
import { FormProvider, useForm, useFormContext } from 'react-hook-form';
import * as ReactI18next from 'react-i18next';
import { I18nextProvider } from 'react-i18next';

import SectionFields from '@/modules/user/features/settings/components/profile-form/section-fields';
import type { ProfileSave } from '@/modules/user/features/settings/types/hooks/use-profile-save';
import type { ProfileFormValues } from '@/modules/user/features/settings/types/user-profile';
import ProfileChangeDetector from '@/modules/user/features/settings/utils/profile-change-detector';
import TwoFactorCodeNormalizer from '@/modules/user/lib/two-factor-code-normalizer';
import passwordValidator from '@/modules/user/lib/validations/password';
import { buildEmail, buildFullName, buildPassword, buildUserEntity } from '@tests/builders';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import loadIsolated from '@tests/unit/utils/isolated-module';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';

type ProfileSectionFieldsProps = ComponentProps<typeof SectionFields>;

const mockResend = jest.fn();

jest.mock('@vilnacrm/platform-module/di', () => ({
  __esModule: true,
  useService: (): object => ({ update: jest.fn(), resend: mockResend }),
}));

const NAME = 'Ваше ПІБ';
const EMAIL = 'E-mail';
const CODE = 'Код із застосунку';
const CURRENT = 'Поточний пароль';
const NEW = 'Новий пароль';
const EMAIL_HINT =
  'Ми надішлемо посилання для підтвердження на нову адресу. ' +
  'Поточна адреса діятиме, доки ви не підтвердите нову.';
const CODE_HINT = 'Введіть 6-значний код із застосунку автентифікації або код відновлення.';
const FIRST_NOTE =
  'Ви входите через соціальну мережу. Встановіть пароль, щоб також входити за e-mail.';

const user = buildUserEntity({
  fullName: buildFullName(),
  email: buildEmail(),
  confirmed: true,
});

const values: ProfileFormValues = {
  fullName: user.fullName,
  email: user.email,
  emailTwoFactorCode: '',
  passwordTwoFactorCode: '',
  currentPassword: '',
  newPassword: '',
};

const rules = {
  fullName: {},
  email: {},
  emailTwoFactorCode: {},
  passwordTwoFactorCode: {},
  currentPassword: {},
  newPassword: {},
  evaluate: (value: string): ReturnType<typeof passwordValidator.evaluate> =>
    passwordValidator.evaluate(value),
};

const stateOf = (codeRequested = false): ProfileSave['state'] => ({
  fieldErrors: { items: [] },
  noChanges: false,
  noChangesMarked: false,
  settled: 0,
  saved: 0,
  lastSettleSaved: false,
  cleared: 0,
  attempts: 0,
  codeRequested,
});

const saveOf = (overrides: Partial<ProfileSave> = {}): ProfileSave => ({
  state: stateOf(),
  isSubmitting: false,
  changes: new ProfileChangeDetector(new TwoFactorCodeNormalizer()),
  buttonRef: { current: null },
  save: jest.fn(),
  clear: jest.fn(),
  block: jest.fn(),
  ...overrides,
});

const contextOf = (entity = user, twoFactorOn = false): ProfileSectionFieldsProps['context'] => ({
  user: entity,
  adoption: {
    adopt: jest.fn(),
    confirm: jest.fn(),
    isCurrent: (): boolean => true,
    revision: (): number => 0,
  },
  saveRef: { current: null },
  headingRef: { current: null },
  twoFactorOn,
  signOut: jest.fn(),
});

function Frame({ children }: { children: ReactNode }): JSX.Element {
  const methods = useForm<ProfileFormValues>({ defaultValues: values });
  return (
    <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>
      <FormProvider {...methods}>{children}</FormProvider>
    </I18nextProvider>
  );
}

function ServerError({ name, message }: { name: keyof ProfileFormValues; message: string }): null {
  const { setError } = useFormContext<ProfileFormValues>();
  useEffect(() => {
    setError(name, { type: 'server', message });
  }, [setError, name, message]);
  return null;
}

interface Options {
  readonly save?: ProfileSave;
  readonly entity?: typeof user;
  readonly onChange?: jest.Mock;
  readonly twoFactorOn?: boolean;
}

const fieldsOf = (
  section: ProfileSectionFieldsProps['section'],
  { save = saveOf(), entity = user, onChange = jest.fn(), twoFactorOn = false }: Options = {}
): JSX.Element => (
  <SectionFields
    context={contextOf(entity, twoFactorOn)}
    section={section}
    rules={rules}
    save={save}
    onChange={onChange}
  />
);

const loadFreshSectionFields = (): Promise<typeof SectionFields> =>
  loadIsolated(async () => {
    jest.doMock('react', () => React);
    jest.doMock('react-hook-form', () => ReactHookForm);
    jest.doMock('react-i18next', () => ReactI18next);
    return (await import('@/modules/user/features/settings/components/profile-form/section-fields'))
      .default;
  });

const ENTERED = buildPassword();
const WRONG_PASSWORD = 'Неправильний поточний пароль';
const social = { ...user, hasPassword: false };

const ERROR_FIELDS = [
  ['fullName', 'fullName'],
  ['email', 'email'],
  ['password', 'newPassword'],
] as const;

const field = (label: string): HTMLInputElement => screen.getByLabelText(label) as HTMLInputElement;

describe('SectionFields', () => {
  describe('the name section', () => {
    it('shows only the name, with no description, and reports a change', async () => {
      const onChange = jest.fn();
      render(fieldsOf('fullName', { onChange }), { wrapper: Frame });

      expect(field(NAME)).toHaveValue(user.fullName);
      expect(field(NAME)).toHaveAttribute('type', 'text');
      expect(field(NAME)).toHaveAttribute('autocomplete', 'name');
      expect(field(NAME)).toHaveAttribute('placeholder', 'Михайло Светський');
      expect(field(NAME)).not.toHaveAttribute('aria-describedby');
      expect(screen.queryByLabelText(EMAIL)).not.toBeInTheDocument();
      expect(onChange).toHaveBeenLastCalledWith(false);

      await userEvent.type(field(NAME), 'x');

      expect(onChange).toHaveBeenLastCalledWith(true);
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
    });

    it('asks for no code to rename, even with 2FA on', async () => {
      render(fieldsOf('fullName', { twoFactorOn: true }), { wrapper: Frame });

      await userEvent.type(field(NAME), 'x');

      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
    });

    it('makes the name read-only while busy', () => {
      render(fieldsOf('fullName', { save: saveOf({ isSubmitting: true }) }), { wrapper: Frame });

      expect(field(NAME)).toHaveAttribute('readonly');
    });
  });

  describe('the e-mail section', () => {
    it('shows only the e-mail at rest, described by the hidden change hint', () => {
      render(fieldsOf('email'), { wrapper: Frame });

      expect(field(EMAIL)).toHaveValue(user.email);
      expect(field(EMAIL)).toHaveAttribute('type', 'email');
      expect(field(EMAIL)).toHaveAttribute('autocomplete', 'email');
      expect(field(EMAIL)).toHaveAttribute('placeholder', 'vilnaCRM@gmail.com');
      expect(field(EMAIL)).toHaveAttribute('aria-describedby', 'email-change-hint');
      expect(field(EMAIL)).toHaveAccessibleDescription(EMAIL_HINT);
      expect(screen.getByText(EMAIL_HINT)).toHaveStyle({ position: 'absolute', width: '1px' });
      expect(screen.queryByText('E-mail не підтверджено')).not.toBeInTheDocument();
      expect(screen.queryByText(/Очікує підтвердження/)).not.toBeInTheDocument();
    });

    it('adds the status row to the description of an unconfirmed address', () => {
      render(fieldsOf('email', { entity: { ...user, confirmed: false } }), { wrapper: Frame });

      expect(field(EMAIL)).toHaveAttribute('aria-describedby', 'email-change-hint email-status');
      expect(screen.getByText('E-mail не підтверджено')).toHaveAttribute('id', 'email-status');
    });

    it('shows the pending address and adds it to the description', () => {
      const pendingEmail = buildEmail();
      render(fieldsOf('email', { entity: { ...user, confirmed: false, pendingEmail } }), {
        wrapper: Frame,
      });

      const pending = screen.getByText(
        `Очікує підтвердження: ${pendingEmail}. Поточна адреса діє, ` +
          'доки ви не відкриєте посилання, яке ми надіслали на нову.'
      );
      expect(pending).toHaveAttribute('id', 'email-pending');
      expect(pending.tagName).toBe('P');
      expect(pending).toHaveStyle({ overflowWrap: 'anywhere', flexBasis: '100%' });
      expect(field(EMAIL)).toHaveAttribute(
        'aria-describedby',
        'email-change-hint email-status email-pending'
      );
    });

    it('shows only the pending address for a confirmed address with a change on its way', () => {
      const pendingEmail = buildEmail();
      render(fieldsOf('email', { entity: { ...user, confirmed: true, pendingEmail } }), {
        wrapper: Frame,
      });

      const pending = screen.getByText((text) =>
        text.startsWith(`Очікує підтвердження: ${pendingEmail}.`)
      );
      expect(pending).toHaveAttribute('id', 'email-pending');
      expect(screen.queryByText('E-mail не підтверджено')).not.toBeInTheDocument();
      expect(field(EMAIL)).toHaveAttribute('aria-describedby', 'email-change-hint email-pending');
    });

    it('renders no notes row at all for a confirmed address with nothing pending', () => {
      const view = render(
        fieldsOf('email', { entity: { ...user, confirmed: true, pendingEmail: buildEmail() } }),
        { wrapper: Frame }
      );
      const [, notesClass] =
        /<div class="([^"]+)"><p[^>]*id="email-pending"/.exec(document.body.innerHTML) ?? [];
      view.unmount();

      render(fieldsOf('email', { entity: { ...user, confirmed: true, pendingEmail: null } }), {
        wrapper: Frame,
      });

      expect(notesClass).toEqual(expect.any(String));
      expect(document.body.innerHTML).not.toContain(`class="${String(notesClass)}"`);
      expect(field(EMAIL)).toHaveAttribute('aria-describedby', 'email-change-hint');
    });

    it('resends through the status row', async () => {
      mockResend.mockResolvedValue({ kind: 'sent', confirmed: false });
      render(fieldsOf('email', { entity: { ...user, confirmed: false } }), { wrapper: Frame });

      await userEvent.click(screen.getByRole('button', { name: 'Надіслати повторно' }));

      expect(mockResend).toHaveBeenCalledTimes(1);
      await act(async () => undefined);
    });

    it('marks the resend busy while this section saves', () => {
      render(
        fieldsOf('email', {
          entity: { ...user, confirmed: false },
          save: saveOf({ isSubmitting: true }),
        }),
        { wrapper: Frame }
      );

      expect(screen.getByRole('button', { name: 'Надіслати повторно' })).toHaveAttribute(
        'aria-disabled',
        'true'
      );
    });

    it('asks for no code or password for a change while 2FA is off', async () => {
      const onChange = jest.fn();
      render(fieldsOf('email', { onChange }), { wrapper: Frame });

      await userEvent.type(field(EMAIL), '.ua');

      expect(onChange).toHaveBeenLastCalledWith(true);
      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(CURRENT)).not.toBeInTheDocument();
    });

    it('reveals the code field for a 2FA change and hides it when restored', async () => {
      render(fieldsOf('email', { twoFactorOn: true }), { wrapper: Frame });
      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();

      await userEvent.type(field(EMAIL), '.ua');

      expect(field(CODE)).toHaveAttribute('id', 'emailTwoFactorCode');
      expect(field(CODE)).toHaveAttribute('type', 'text');
      expect(field(CODE)).toHaveAttribute('autocomplete', 'one-time-code');
      expect(field(CODE)).toHaveAttribute('aria-describedby', 'emailTwoFactorCode-hint');
      expect(field(CODE)).toHaveAccessibleDescription(CODE_HINT);
      expect(screen.getByText(CODE_HINT)).toHaveAttribute('id', 'emailTwoFactorCode-hint');

      await userEvent.type(field(EMAIL), '{Backspace}{Backspace}{Backspace}');

      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
    });

    it('reveals the code field once the server asked for a code', async () => {
      render(fieldsOf('email', { save: saveOf({ state: stateOf(true) }) }), { wrapper: Frame });

      await userEvent.type(field(EMAIL), '.ua');

      expect(field(CODE)).toBeInTheDocument();
    });

    it('makes the e-mail and the code read-only while busy', async () => {
      const view = render(fieldsOf('email', { twoFactorOn: true }), { wrapper: Frame });
      await userEvent.type(field(EMAIL), '.ua');
      expect(field(EMAIL)).not.toHaveAttribute('readonly');
      expect(field(CODE)).not.toHaveAttribute('readonly');

      view.rerender(fieldsOf('email', { twoFactorOn: true, save: saveOf({ isSubmitting: true }) }));

      expect(field(EMAIL)).toHaveAttribute('readonly');
      expect(field(CODE)).toHaveAttribute('readonly');
    });
  });

  describe('the password section', () => {
    it('renders the current and new password pair and never reports a change', async () => {
      const onChange = jest.fn();
      render(fieldsOf('password', { onChange, twoFactorOn: true }), { wrapper: Frame });

      expect(screen.getByRole('heading', { level: 2, name: 'Пароль' })).toBeInTheDocument();
      expect(field(CURRENT)).toHaveValue('');
      expect(field(NEW)).toHaveValue('');
      await userEvent.type(field(NEW), buildPassword());

      expect(onChange).not.toHaveBeenCalled();
      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
    });

    it('passes the busy flag down to both fields', () => {
      render(fieldsOf('password', { save: saveOf({ isSubmitting: true }) }), { wrapper: Frame });

      expect(field(CURRENT)).toHaveAttribute('readonly');
      expect(field(NEW)).toHaveAttribute('readonly');
    });

    it('resets the password toggles when the section is cleared', async () => {
      const base = saveOf();
      const view = render(fieldsOf('password', { save: base }), { wrapper: Frame });
      const [toggle] = screen.getAllByRole('button', { name: 'Показати пароль' });
      await userEvent.click(toggle as HTMLElement);
      expect(field(CURRENT)).toHaveAttribute('type', 'text');

      view.rerender(
        fieldsOf('password', { save: { ...base, state: { ...base.state, cleared: 1 } } })
      );

      expect(field(CURRENT)).toHaveAttribute('type', 'password');
    });

    it('keeps the toggles when the section was not cleared', async () => {
      const base = saveOf();
      const view = render(fieldsOf('password', { save: base }), { wrapper: Frame });
      const [toggle] = screen.getAllByRole('button', { name: 'Показати пароль' });
      await userEvent.click(toggle as HTMLElement);

      view.rerender(
        fieldsOf('password', { save: { ...base, state: { ...base.state, attempts: 1 } } })
      );

      expect(field(CURRENT)).toHaveAttribute('type', 'text');
    });

    it('asks for a first password only, without a code while 2FA is off', () => {
      render(fieldsOf('password', { entity: social }), { wrapper: Frame });

      expect(screen.queryByLabelText(CURRENT)).not.toBeInTheDocument();
      expect(screen.getByText(FIRST_NOTE)).toBeInTheDocument();
      expect(field(NEW)).toHaveValue('');
      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
    });

    it.each([
      ['2FA is on', true, false],
      ['the server asked for a code', false, true],
    ] as const)('adds the code field to a first password when %s', (_, twoFactorOn, asked) => {
      render(
        fieldsOf('password', {
          entity: social,
          twoFactorOn,
          save: saveOf({ state: stateOf(asked), isSubmitting: true }),
        }),
        { wrapper: Frame }
      );

      expect(field(CODE)).toHaveAttribute('id', 'passwordTwoFactorCode');
      expect(field(CODE)).toHaveAttribute('aria-describedby', 'passwordTwoFactorCode-hint');
      expect(field(CODE)).toHaveAttribute('readonly');
    });

    it('swaps to the current-password pair once the password is set', () => {
      const view = render(fieldsOf('password', { entity: social }), { wrapper: Frame });

      view.rerender(fieldsOf('password', { entity: { ...social, hasPassword: true } }));

      expect(field(CURRENT)).toHaveValue('');
      expect(screen.queryByText(FIRST_NOTE)).not.toBeInTheDocument();
    });
  });

  describe('the e-mail description ids, with the module loaded inside the test', () => {
    const renderFresh = async (entity = user): Promise<void> => {
      const Fresh = await loadFreshSectionFields();
      render(
        <Fresh
          context={contextOf(entity)}
          section="email"
          rules={rules}
          save={saveOf()}
          onChange={jest.fn()}
        />,
        { wrapper: Frame }
      );
    };

    it('points a confirmed e-mail field at the hint element carrying exactly its id', async () => {
      await renderFresh();

      expect(screen.getByText(EMAIL_HINT)).toHaveAttribute('id', 'email-change-hint');
      expect(field(EMAIL)).toHaveAttribute('aria-describedby', 'email-change-hint');
    });

    it('lists the hint, the status row and the pending row in that order', async () => {
      await renderFresh({ ...user, confirmed: false, pendingEmail: buildEmail() });

      expect(screen.getByText(/Очікує підтвердження/)).toHaveAttribute('id', 'email-pending');
      expect(field(EMAIL)).toHaveAttribute(
        'aria-describedby',
        'email-change-hint email-status email-pending'
      );
    });
  });

  describe('accessibility', () => {
    it.each(['fullName', 'email', 'password'] as const)(
      'has no violation in the %s section at rest',
      async (section) => {
        const { container } = render(fieldsOf(section), { wrapper: Frame });

        await expectNoA11yViolations(container);
      }
    );

    it('has no violation with the code field and a pending address', async () => {
      const { container } = render(
        fieldsOf('email', {
          twoFactorOn: true,
          entity: { ...user, confirmed: false, pendingEmail: buildEmail() },
        }),
        { wrapper: Frame }
      );
      await userEvent.type(field(EMAIL), '.ua');

      expect(field(CODE)).toBeInTheDocument();
      await expectNoA11yViolations(container);
    });

    it('has no violation in the first-password section with the code field', async () => {
      const { container } = render(fieldsOf('password', { entity: social, twoFactorOn: true }), {
        wrapper: Frame,
      });

      await expectNoA11yViolations(container);
    });

    it.each([
      ['fullName', NAME, 'x'],
      ['email', EMAIL, '.ua'],
      ['password', CURRENT, ENTERED],
    ] as const)('has no violation in the busy %s section', async (section, label, edit) => {
      const view = render(fieldsOf(section), { wrapper: Frame });
      await userEvent.type(field(label), edit);

      view.rerender(fieldsOf(section, { save: saveOf({ isSubmitting: true }) }));

      expect(field(label)).toHaveAttribute('readonly');
      await expectNoA11yViolations(view.container);
    });

    it.each(ERROR_FIELDS)(
      'has no violation in the %s section with a field error',
      async (section, name) => {
        const { container } = render(
          <>
            <ServerError name={name} message={WRONG_PASSWORD} />
            {fieldsOf(section)}
          </>,
          { wrapper: Frame }
        );

        expect(await screen.findByText(WRONG_PASSWORD)).toBeInTheDocument();
        await expectNoA11yViolations(container);
      }
    );

    it('has no violation with a code field error', async () => {
      const { container } = render(
        <>
          <ServerError name="emailTwoFactorCode" message="Невірний код. Спробуйте ще раз." />
          {fieldsOf('email', { twoFactorOn: true })}
        </>,
        { wrapper: Frame }
      );
      await userEvent.type(field(EMAIL), '.ua');

      expect(field(CODE)).toHaveAttribute('aria-invalid', 'true');
      await expectNoA11yViolations(container);
    });
  });
});
