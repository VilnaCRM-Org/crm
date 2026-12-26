import type { Meta, StoryObj } from '@storybook/react-webpack5';

import { withFormProvider } from '@stories/form-decorators';
import {
  loadedProfile,
  STORY_USER,
  withProfileProvider,
} from '@stories/profile-provider-decorators';
import { noop } from '@stories/story-callbacks';

import type { EmailFieldProps } from '../../types/components/profile-form';

import EmailField from './email-field';

const context: EmailFieldProps['context'] = {
  user: STORY_USER,
  twoFactorOn: false,
  signOut: noop,
  adoption: {
    adopt: noop,
    confirm: noop,
    isCurrent: (): boolean => true,
    revision: (): number => 0,
  },
  saveRef: { current: null },
  headingRef: { current: null },
};

const meta: Meta<typeof EmailField> = {
  title: 'Settings/EmailField',
  component: EmailField,
  tags: ['autodocs'],
  decorators: [withFormProvider({ email: STORY_USER.email }), withProfileProvider(loadedProfile())],
  args: { context, busy: false, rules: { email: {} } as EmailFieldProps['rules'] },
  parameters: {
    docs: {
      description: {
        component:
          'The e-mail field of the profile form with its notes. An address that is not confirmed ' +
          'shows the row that sends the link again, and a pending change shows the new address. ' +
          'The field is described by every note that shows.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof EmailField>;

export const Confirmed: Story = {};

export const Unconfirmed: Story = {
  args: { context: { ...context, user: { ...STORY_USER, confirmed: false } } },
};

export const Pending: Story = {
  args: {
    context: { ...context, user: { ...STORY_USER, pendingEmail: 'olena.koval@example.com' } },
  },
};

export const Busy: Story = { args: { busy: true } };
