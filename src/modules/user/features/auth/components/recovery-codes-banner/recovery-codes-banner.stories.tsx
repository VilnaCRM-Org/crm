import type { Meta, StoryObj } from '@storybook/react-webpack5';

import RecoveryCodesBanner from '@auth/components/recovery-codes-banner';
import useAuthStore from '@auth/stores/use-auth-store';
import { withMemoryRouter } from '@stories/router-decorators';

const seedRemaining =
  (remaining: number | null): (() => () => void) =>
  () => {
    const previous = useAuthStore.getState().recoveryCodesRemaining;
    useAuthStore.setState({ recoveryCodesRemaining: remaining });
    return (): void => useAuthStore.setState({ recoveryCodesRemaining: previous });
  };

const meta: Meta<typeof RecoveryCodesBanner> = {
  title: 'Auth/Components/RecoveryCodesBanner',
  component: RecoveryCodesBanner,
  tags: ['autodocs'],
  decorators: [withMemoryRouter()],
  parameters: {
    docs: {
      description: {
        component:
          'The `shell.banner` slot the auth route contract declares. The shell renders it ' +
          'first inside `main` on every protected page. It reads the remaining recovery-code ' +
          'count from the auth store and lazily loads `RecoveryCodesNotice` when a count is ' +
          'set and the page is not /settings; otherwise it renders nothing.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof RecoveryCodesBanner>;

export const OneLeft: Story = { beforeEach: seedRemaining(1) };

export const NoneLeft: Story = { beforeEach: seedRemaining(0) };

export const NoCount: Story = { beforeEach: seedRemaining(null) };
