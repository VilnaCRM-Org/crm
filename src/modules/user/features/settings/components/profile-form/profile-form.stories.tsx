import type { Meta, StoryObj } from '@storybook/react-webpack5';

import type { ProfileUpdateOutcome } from '@/modules/user/features/settings/types/user-profile';
import {
  loadedProfile,
  STORY_USER,
  withProfileProvider,
  type ProfileProviderStub,
} from '@stories/profile-provider-decorators';
import { noop } from '@stories/story-callbacks';

import ProfileForm from './index';

const pendingSave = (): ProfileProviderStub => ({
  ...loadedProfile(),
  update: (): Promise<ProfileUpdateOutcome> => new Promise<ProfileUpdateOutcome>(() => undefined),
});

const wrongPassword = (): ProfileProviderStub => ({
  ...loadedProfile(),
  update: async (): Promise<ProfileUpdateOutcome> => ({
    kind: 'invalid',
    errors: { items: [{ field: 'currentPassword', reason: 'password_wrong' }] },
  }),
});

const meta: Meta<typeof ProfileForm> = {
  title: 'Settings/ProfileForm',
  component: ProfileForm,
  tags: ['autodocs'],
  decorators: [withProfileProvider(loadedProfile())],
  args: {
    user: STORY_USER,
    adoption: {
      adopt: noop,
      confirm: noop,
      isCurrent: (): boolean => true,
      revision: (): number => 0,
    },
    refocus: false,
    saveRef: { current: null },
    headingRef: { current: null },
    twoFactorOn: false,
    signOut: noop,
  },
  parameters: {
    docs: {
      description: {
        component:
          'The profile card as three forms, so one thing is saved at a time: the "Ваше ПІБ" ' +
          'row, the e-mail row and the password pair with its rule list. The name and e-mail ' +
          'forms reveal their Save and Очистити once the value differs from the saved one, and ' +
          'send no password; with two-factor authentication on, a new e-mail also asks for a ' +
          'code. A saved e-mail change stays pending until the new address is confirmed. ' +
          'Each story registers a Data provider stub behind ' +
          '`AUTH_TOKENS.ProfileProvider`, so nothing reaches the network: by default a Save ' +
          'echoes the change back as saved. The password Save with no new password shows the ' +
          'no-change status in any story; SavePending keeps a Save running, and ' +
          'WrongCurrentPassword answers it with the field error.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof ProfileForm>;

export const Resting: Story = {};

export const Unconfirmed: Story = {
  args: { user: { ...STORY_USER, confirmed: false } },
};

export const SavePending: Story = {
  decorators: [withProfileProvider(pendingSave())],
  parameters: {
    docs: {
      description: {
        story:
          'Change the name and press Save: the update never settles, so that form stays busy ' +
          'with the spinner and the announcement.',
      },
    },
  },
};

export const WrongCurrentPassword: Story = {
  decorators: [withProfileProvider(wrongPassword())],
  parameters: {
    docs: {
      description: {
        story:
          'Type any current and new password and press Save: the update answers that the ' +
          'current password is wrong, so that field shows the error.',
      },
    },
  },
};

export const PendingEmail: Story = {
  args: { user: { ...STORY_USER, pendingEmail: 'olena.koval@example.com' } },
};

export const TwoFactorOn: Story = {
  args: { twoFactorOn: true },
  parameters: {
    docs: {
      description: {
        story:
          'Type a new e-mail: the e-mail form reveals a code field, and Save sends the code ' +
          'without a password. The stub answers with the address pending.',
      },
    },
  },
};

export const WithoutPassword: Story = {
  args: { user: { ...STORY_USER, hasPassword: false } },
};

export const AfterRetry: Story = { args: { refocus: true } };

export const LegacyName: Story = {
  args: { user: { ...STORY_USER, fullName: 'admin', email: 'admin@example.com' } },
};
