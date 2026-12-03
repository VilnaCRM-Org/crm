import { fireEvent, render, screen } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form';

import type { SignInDto } from '@/modules/user/types/user/sign-in-dto';
import UserOptions from '@auth/components/form-section/components/user-options';

jest.mock('react-i18next', () => ({
  useTranslation: (): { t: (key: string) => string } => ({
    t: (key: string): string => key,
  }),
}));

const FORGOT_PASSWORD_LABEL = 'sign_in.form.forgot_password';

interface FormHarnessProps {
  readonly defaults: SignInDto;
  readonly onForm: (form: UseFormReturn<SignInDto>) => void;
  readonly children: ReactNode;
}

function FormHarness({ defaults, onForm, children }: FormHarnessProps): JSX.Element {
  const form = useForm<SignInDto>({ defaultValues: defaults });
  onForm(form);
  return <FormProvider {...form}>{children}</FormProvider>;
}

const mountOptions = (defaults: SignInDto): (() => UseFormReturn<SignInDto>) => {
  let current: UseFormReturn<SignInDto> | undefined;
  render(
    <FormHarness
      defaults={defaults}
      onForm={(form) => {
        current = form;
      }}
    >
      <UserOptions />
    </FormHarness>
  );
  return () => {
    if (current === undefined) throw new Error('form not rendered');
    return current;
  };
};

describe('UserOptions', () => {
  it('always renders the forgot-password link to the password-recovery route', () => {
    mountOptions({ email: '', password: '', rememberMe: false });

    const link = screen.getByRole('link', { name: FORGOT_PASSWORD_LABEL });

    expect(link).toHaveAttribute('href', '/password-recovery');
    expect(screen.queryByRole('button', { name: FORGOT_PASSWORD_LABEL })).not.toBeInTheDocument();
    expect(screen.getByText('sign_in.form.remember_me')).toBeInTheDocument();
  });

  it('writes the remember-me box into the form values on every click', () => {
    const form = mountOptions({ email: '', password: '', rememberMe: false });

    const checkbox = screen.getByRole('checkbox', { name: 'sign_in.form.remember_me' });
    expect(checkbox).not.toBeChecked();
    expect(form().getValues('rememberMe')).toBe(false);

    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(form().getValues('rememberMe')).toBe(true);

    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(form().getValues('rememberMe')).toBe(false);
  });

  it('shows the box checked when the form starts with remember-me on', () => {
    mountOptions({ email: '', password: '', rememberMe: true });

    expect(screen.getByRole('checkbox', { name: 'sign_in.form.remember_me' })).toBeChecked();
  });

  it('shows the box unchecked when the form never set remember-me', () => {
    mountOptions({ email: '', password: '' });

    expect(screen.getByRole('checkbox', { name: 'sign_in.form.remember_me' })).not.toBeChecked();
  });
});
