import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import type { JSX, ReactNode } from 'react';
import * as ReactI18next from 'react-i18next';
import { I18nextProvider } from 'react-i18next';

import CreateNewPasswordForm from '@auth/components/create-new-password/create-new-password-form';
import type { CreateNewPasswordFormProps } from '@auth/types/password-recovery/components';
import type { RecoveryFailure } from '@auth/types/password-recovery/outcome';
import { buildResetToken } from '@tests/builders';
import createRecoveryLocaleI18n from '@tests/unit/utils/create-recovery-locale-i18n';
import { styleRuleFor } from '@tests/unit/utils/emotion-style-rules';
import fieldGrid from '@tests/unit/utils/field-grid';
import loadIsolated from '@tests/unit/utils/isolated-module';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import useConnectivityStore from '@vilnacrm/platform-module/connectivity';

jest.mock('@/modules/user/components/ui-password-field/assets/eye.svg', () => ({
  __esModule: true,
  ReactComponent: (): JSX.Element => <svg />,
}));

jest.mock('@/modules/user/components/ui-password-field/assets/eye-off.svg', () => ({
  __esModule: true,
  ReactComponent: (): JSX.Element => <svg />,
}));

const i18n = createRecoveryLocaleI18n('uk');
const VALID = 'Password1';

function Wrapper({ children }: { children: ReactNode }): JSX.Element {
  return (
    <I18nextProvider i18n={i18n}>
      <main>{children}</main>
    </I18nextProvider>
  );
}

interface MountedForm extends CreateNewPasswordFormProps {
  readonly rerenderWith: (overrides: Partial<CreateNewPasswordFormProps>) => void;
}

const formFor = (props: CreateNewPasswordFormProps): JSX.Element => (
  <CreateNewPasswordForm
    token={props.token}
    onSubmit={props.onSubmit}
    onDismissFailure={props.onDismissFailure}
    failure={props.failure}
    failureOccurrence={props.failureOccurrence}
    isSubmitting={props.isSubmitting}
  />
);

const mountForm = (overrides: Partial<CreateNewPasswordFormProps> = {}): MountedForm => {
  const props: CreateNewPasswordFormProps = {
    token: buildResetToken(),
    onSubmit: jest.fn().mockResolvedValue(undefined),
    onDismissFailure: jest.fn(),
    failure: null,
    failureOccurrence: 0,
    isSubmitting: false,
    ...overrides,
  };
  const { rerender } = render(formFor(props), { wrapper: Wrapper });
  return { ...props, rerenderWith: (next) => rerender(formFor({ ...props, ...next })) };
};

const MISMATCH = 'Паролі не збігаються';

const newPassword = (): HTMLElement => screen.getByLabelText('Новий пароль');
const confirmation = (): HTMLElement => screen.getByLabelText('Підтвердьте пароль');
const submit = (): HTMLElement => screen.getByRole('button', { name: 'Підтвердити' });

const FIELD_GAP_SELECTOR = ':nth-of-type(-n+2):not(:last-of-type)';
const fieldGap = (field: HTMLElement, label: string): string | undefined =>
  styleRuleFor(fieldGrid(field, label), FIELD_GAP_SELECTOR)?.getPropertyValue('margin-bottom');

describe('CreateNewPasswordForm', () => {
  beforeEach(() => resetClientStores());

  it('gives both password field grids the auth field spacing', () => {
    mountForm();

    expect(fieldGap(newPassword(), 'Новий пароль')).toBe('0.5rem');
    expect(fieldGap(confirmation(), 'Підтвердьте пароль')).toBe('0.5rem');
  });

  it('renders the heading, both password fields, the rule list and the submit', () => {
    const { token } = mountForm();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Створіть новий пароль' })).toBeInTheDocument();
    expect(screen.getByText('Придумайте новий пароль для вашого аккаунту')).toBeInTheDocument();
    [newPassword(), confirmation()].forEach((field) => {
      expect(field).toHaveAttribute('type', 'password');
      expect(field).toHaveAttribute('autocomplete', 'new-password');
    });
    screen.getAllByRole('button', { name: 'Показати пароль' }).forEach((toggle) => {
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    });
    expect(newPassword()).toHaveAttribute('aria-describedby', 'new-password-rules');
    expect(newPassword()).toHaveAttribute('placeholder', 'Введіть новий пароль');
    expect(confirmation()).toHaveAttribute('placeholder', 'Повторіть новий пароль');
    expect(screen.getByRole('list')).toHaveAttribute('id', 'new-password-rules');
    expect(submit()).toHaveAttribute('type', 'submit');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(token);
  });

  it.each([
    ['a network failure', { reason: 'network', retryable: true }, 'Спробувати ще раз'],
    ['a server failure', { reason: 'server', retryable: true }, 'Спробувати ще раз'],
    ['the rate limit', { reason: 'rate_limited', retryable: false }, 'Підтвердити'],
  ] as const)('names the submit for %s', (_name, failure, name) => {
    mountForm({ failure });

    expect(screen.getByRole('button', { name })).toHaveAttribute('type', 'submit');
  });

  it('ties the rule list to the new password when the module loads in the test', async () => {
    const FreshForm = await loadIsolated(async () => {
      jest.doMock('react', () => React);
      jest.doMock('react-i18next', () => ReactI18next);
      return (await import('@auth/components/create-new-password/create-new-password-form'))
        .default;
    });

    render(
      <FreshForm
        token={buildResetToken()}
        onSubmit={jest.fn()}
        onDismissFailure={jest.fn()}
        failure={null}
        failureOccurrence={0}
        isSubmitting={false}
      />,
      { wrapper: Wrapper }
    );

    expect(newPassword()).toHaveAttribute('aria-describedby', 'new-password-rules');
    expect(screen.getByRole('list')).toHaveAttribute('id', 'new-password-rules');
  });

  it('leaves an unmet rule to the checklist, marks the field and does not submit', async () => {
    const { onSubmit } = mountForm();
    await userEvent.type(newPassword(), 'password1');
    await userEvent.type(confirmation(), 'password1');

    await userEvent.click(submit());

    await waitFor(() => expect(newPassword()).toHaveAttribute('aria-invalid', 'true'));
    expect(newPassword()).toHaveFocus();
    expect(newPassword()).toHaveAttribute('aria-describedby', 'new-password-rules');
    expect(
      screen.queryByText('Будь ласка, додайте принаймні одну велику латинську літеру (A–Z)')
    ).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('requires the new password with the field message', async () => {
    const { onSubmit } = mountForm();

    await userEvent.click(submit());

    await waitFor(() => expect(newPassword()).toHaveAttribute('aria-invalid', 'true'));
    expect(newPassword()).toHaveAccessibleDescription(
      expect.stringContaining("Це поле обов'язкове")
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('names a line break on the new-password field, which the checklist cannot show', async () => {
    const { onSubmit } = mountForm();
    fireEvent.change(newPassword(), { target: { value: 'Password1\u2028' } });

    await userEvent.click(submit());

    expect(
      await screen.findByText('Будь ласка, приберіть розриви рядків із пароля')
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('requires the confirmation', async () => {
    mountForm();
    await userEvent.type(newPassword(), VALID);

    await userEvent.click(submit());

    expect(await screen.findByText("Це поле обов'язкове")).toBeInTheDocument();
  });

  it('shows a mismatch on the confirmation and clears it once the values match', async () => {
    mountForm();
    await userEvent.type(newPassword(), VALID);
    await userEvent.type(confirmation(), `${VALID}x`);

    await userEvent.click(submit());

    expect(await screen.findByText('Паролі не збігаються')).toBeInTheDocument();
    expect(confirmation()).toHaveFocus();
    await userEvent.type(newPassword(), 'x');
    await waitFor(() => expect(screen.queryByText('Паролі не збігаються')).not.toBeInTheDocument());
  });

  it('shows the mismatch again when the new password diverges after matching', async () => {
    mountForm();
    await userEvent.type(newPassword(), VALID);
    await userEvent.type(confirmation(), `${VALID}x`);
    await userEvent.click(submit());
    await userEvent.type(newPassword(), 'x');
    await waitFor(() => expect(screen.queryByText(MISMATCH)).not.toBeInTheDocument());

    await userEvent.type(newPassword(), 'y');

    expect(await screen.findByText(MISMATCH)).toBeInTheDocument();
  });

  it('rechecks a touched confirmation on a new-password change before any submit', async () => {
    const { onSubmit } = mountForm();
    await userEvent.type(newPassword(), VALID);
    await userEvent.type(confirmation(), `${VALID}x`);
    await userEvent.tab();
    expect(await screen.findByText(MISMATCH)).toBeInTheDocument();

    fireEvent.change(newPassword(), { target: { value: `${VALID}x` } });

    await waitFor(() => expect(screen.queryByText(MISMATCH)).not.toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rechecks an untouched confirmation once the form was submitted', async () => {
    mountForm();
    fireEvent.change(newPassword(), { target: { value: VALID } });
    fireEvent.change(confirmation(), { target: { value: `${VALID}x` } });
    fireEvent.click(submit());
    expect(await screen.findByText(MISMATCH)).toBeInTheDocument();

    fireEvent.change(newPassword(), { target: { value: `${VALID}x` } });

    await waitFor(() => expect(screen.queryByText(MISMATCH)).not.toBeInTheDocument());
  });

  it('leaves an untouched confirmation alone while the new password changes', async () => {
    mountForm();
    fireEvent.change(confirmation(), { target: { value: `${VALID}x` } });

    fireEvent.change(newPassword(), { target: { value: VALID } });

    await waitFor(() => expect(newPassword()).toHaveValue(VALID));
    expect(screen.queryByText(MISMATCH)).not.toBeInTheDocument();
  });

  it('hands the DTO values to onSubmit on a valid submit', async () => {
    const { onSubmit, token } = mountForm();
    await userEvent.type(newPassword(), VALID);
    await userEvent.type(confirmation(), VALID);

    await userEvent.click(submit());

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(jest.mocked(onSubmit).mock.calls[0]?.[0]).toMatchObject({
      token,
      newPassword: VALID,
    });
  });

  it('puts a policy rejection on the new-password field and keeps both values', async () => {
    const { rerenderWith } = mountForm();
    await userEvent.type(newPassword(), VALID);
    await userEvent.type(confirmation(), VALID);

    rerenderWith({ failure: { reason: 'policy_rejected', retryable: false } });

    expect(newPassword()).toHaveValue(VALID);
    expect(confirmation()).toHaveValue(VALID);
    expect(
      await screen.findByText('Пароль не відповідає вимогам. Перевірте правила нижче')
    ).toBeInTheDocument();
    expect(newPassword()).toHaveFocus();
    expect(screen.getByRole('list')).toBeVisible();
  });

  it('puts the policy rejection back on a second identical rejection', async () => {
    const failure: RecoveryFailure = { reason: 'policy_rejected', retryable: false };
    const message = 'Пароль не відповідає вимогам. Перевірте правила нижче';
    const { rerenderWith } = mountForm();
    await userEvent.type(newPassword(), VALID);
    await userEvent.type(confirmation(), VALID);
    rerenderWith({ failure, failureOccurrence: 1 });
    expect(await screen.findByText(message)).toBeInTheDocument();
    await userEvent.click(submit());
    await waitFor(() => expect(newPassword()).toHaveAttribute('aria-invalid', 'false'));

    rerenderWith({ failure, failureOccurrence: 2 });

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(newPassword()).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the busy state while submitting', () => {
    mountForm({ isSubmitting: true });

    expect(screen.getByText('Збереження…')).toBeInTheDocument();
    expect((submit() as HTMLButtonElement).form).toHaveAttribute('aria-busy', 'true');
  });

  it('shows the offline notice and disables the submit while offline', () => {
    mountForm();

    act(() => useConnectivityStore.setState({ online: false }));

    expect(
      screen.getByText("Ви офлайн. Надсилання недоступне, доки з'єднання не відновиться.")
    ).toBeInTheDocument();
    expect(submit()).toBeDisabled();
  });

  it.each([
    ['resting', null],
    ['error', { reason: 'server', retryable: true } as const],
  ])('has no axe violations in the %s state', async (_name, failure) => {
    mountForm({ failure });

    await expectNoA11yViolations(document.body);
  });
});
