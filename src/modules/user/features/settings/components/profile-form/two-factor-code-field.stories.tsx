import type { Meta, StoryObj } from '@storybook/react-webpack5';

import passwordValidator from '@/modules/user/lib/validations/password';
import { withFormProvider } from '@stories/form-decorators';

import type { ProfileFormRules } from '../../types/hooks/use-profile-form-rules';
import type { ProfileFormValues } from '../../types/user-profile/profile-form-values';

import TwoFactorCodeField from './two-factor-code-field';

const DEFAULTS: ProfileFormValues = {
  fullName: 'Олена Петренко',
  email: 'olena.nova@example.com',
  emailTwoFactorCode: '',
  currentPassword: '',
  newPassword: '',
  passwordTwoFactorCode: '',
};

const RULES: ProfileFormRules = {
  fullName: {},
  email: {},
  emailTwoFactorCode: {},
  currentPassword: {},
  newPassword: {},
  passwordTwoFactorCode: {},
  evaluate: (value: string) => passwordValidator.evaluate(value),
};

const meta: Meta<typeof TwoFactorCodeField> = {
  title: 'Settings/TwoFactorCodeField',
  component: TwoFactorCodeField,
  tags: ['autodocs'],
  args: {
    name: 'emailTwoFactorCode',
    rules: RULES,
    busy: false,
  },
  decorators: [withFormProvider(DEFAULTS)],
  parameters: {
    docs: {
      description: {
        component:
          'The step-up code an e-mail change, or a first password, sends while two-factor ' +
          'authentication is on. It takes a 6-digit code from the authenticator app or a ' +
          'recovery code, autocompletes as `one-time-code`, and is described by a visually ' +
          'hidden hint. While a save runs it turns `readOnly`, not disabled, so it stays ' +
          'focusable.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof TwoFactorCodeField>;

export const ForEmailChange: Story = {};

export const ForFirstPassword: Story = { args: { name: 'passwordTwoFactorCode' } };

export const Busy: Story = { args: { busy: true } };
