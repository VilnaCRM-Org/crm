import type { Decorator } from '@storybook/react-webpack5';
import type { JSX } from 'react';

import AuthCard from '@auth/components/auth-card';

export const inRecoveryCard: Decorator = function RecoveryCardDecorator(Story): JSX.Element {
  return (
    <AuthCard variant="recovery">
      <Story />
    </AuthCard>
  );
};
