import type { Meta, StoryObj } from '@storybook/react-webpack5';

import UserOptions from '@auth/components/form-section/components/user-options';
import { withFormProvider } from '@stories/form-decorators';

const meta: Meta<typeof UserOptions> = {
  title: 'Auth/Fields/UserOptions',
  component: UserOptions,
  tags: ['autodocs'],
  decorators: [withFormProvider({ rememberMe: false })],
  parameters: {
    docs: {
      description: {
        component:
          'The row under the sign-in password: the "remember me" checkbox and the ' +
          'link to the password-recovery page (issue #315).',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof UserOptions>;

export const Default: Story = {};
