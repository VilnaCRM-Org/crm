import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type JSX, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import ProfileForm from '@/modules/user/features/settings/components/profile-form';
import type { UserEntity } from '@/modules/user/types/user/user-entity';
import { buildPassword, buildUserEntity } from '@tests/builders';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';

const NEW_PASSWORD = buildPassword();

const mockUpdate = jest.fn();

jest.mock('@vilnacrm/platform-module/di', () => ({
  __esModule: true,
  useService: (): object => ({ update: mockUpdate, resend: jest.fn() }),
}));

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <I18nextProvider i18n={createSettingsLocaleI18n('uk')}>
    <main>{children}</main>
  </I18nextProvider>
);

const form = (overrides: Partial<UserEntity> = {}, twoFactorOn = false): JSX.Element => (
  <ProfileForm
    user={buildUserEntity({
      fullName: 'Олена Петренко',
      email: 'olena@example.com',
      ...overrides,
    })}
    adoption={{
      adopt: jest.fn(),
      confirm: jest.fn(),
      isCurrent: (): boolean => true,
      revision: (): number => 0,
    }}
    refocus={false}
    saveRef={createRef<HTMLElement>()}
    headingRef={createRef<HTMLElement>()}
    twoFactorOn={twoFactorOn}
    signOut={jest.fn()}
  />
);

describe('profile form accessibility', () => {
  beforeEach(() => mockUpdate.mockReset());

  it('has no axe violations at rest', async () => {
    const view = render(form(), { wrapper });

    await expectNoA11yViolations(view.container);
  });

  it('has no axe violations while a save is running', async () => {
    mockUpdate.mockReturnValue(new Promise(() => undefined));
    const view = render(form(), { wrapper });
    await userEvent.type(screen.getByLabelText('Новий пароль'), NEW_PASSWORD);
    await userEvent.type(screen.getByLabelText('Поточний пароль'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));

    expect(document.forms[2]).toHaveAttribute('aria-busy', 'true');
    await expectNoA11yViolations(view.container);
  });

  it('has no axe violations with field errors showing', async () => {
    const view = render(form(), { wrapper });
    await userEvent.type(screen.getByLabelText('Новий пароль'), 'Pa1');
    await userEvent.type(screen.getByLabelText('Поточний пароль'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));
    await screen.findByText('Будь ласка, введіть від 8 до 64 символів');

    await expectNoA11yViolations(view.container);
  });

  it('has no axe violations with the rules shown for the focused new password', async () => {
    const view = render(form(), { wrapper });
    await userEvent.click(screen.getByLabelText('Новий пароль'));

    expect(screen.getByLabelText('Новий пароль')).toHaveFocus();
    await expectNoA11yViolations(view.container);
  });

  it('has no axe violations for the Clear button idle', async () => {
    const view = render(form(), { wrapper });

    await act(async () => undefined);

    await expectNoA11yViolations(view.container);
    expect(screen.getByRole('button', { name: 'Очистити' })).toBeInTheDocument();
  });

  it('has no axe violations with the name form revealed', async () => {
    const view = render(form(), { wrapper });

    await userEvent.type(screen.getByLabelText('Ваше ПІБ'), ' Іванівна');

    expect(screen.getByRole('button', { name: 'Зберегти ім’я' })).toBeVisible();
    await expectNoA11yViolations(view.container);
  });

  it('has no axe violations with the name and e-mail forms revealed together', async () => {
    const view = render(form(), { wrapper });

    await userEvent.type(screen.getByLabelText('Ваше ПІБ'), ' Іванівна');
    await userEvent.type(screen.getByLabelText('E-mail'), '.ua');

    expect(screen.getAllByRole('button', { name: 'Очистити' })).toHaveLength(3);
    await expectNoA11yViolations(view.container);
  });

  it('has no axe violations with the e-mail code field showing a server error', async () => {
    mockUpdate.mockResolvedValue({
      kind: 'invalid',
      errors: { items: [{ field: 'twoFactorCode', reason: 'code_invalid' }] },
    });
    const view = render(form({}, true), { wrapper });
    await userEvent.type(screen.getByLabelText('E-mail'), '.ua');
    await userEvent.type(screen.getByLabelText('Код із застосунку'), '123456');

    await userEvent.click(screen.getByRole('button', { name: 'Зберегти пошту' }));
    await screen.findByText('Невірний код. Спробуйте ще раз.');

    expect(screen.getByLabelText('Код із застосунку')).toHaveAttribute('aria-invalid', 'true');
    await expectNoA11yViolations(view.container);
  });

  it('has no axe violations with a pending e-mail change and an unconfirmed address', async () => {
    const view = render(form({ confirmed: false, pendingEmail: 'nova@example.com' }), { wrapper });

    expect(screen.getByText(/Очікує підтвердження: nova@example.com/)).toBeInTheDocument();
    await expectNoA11yViolations(view.container);
  });

  it('has no axe violations in the set-a-password section with its code field', async () => {
    const view = render(form({ hasPassword: false }, true), { wrapper });
    await userEvent.type(screen.getByLabelText('Новий пароль'), NEW_PASSWORD);

    expect(screen.queryByLabelText('Поточний пароль')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Код із застосунку')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Встановити пароль' })).toBeVisible();
    await expectNoA11yViolations(view.container);
  });
});
