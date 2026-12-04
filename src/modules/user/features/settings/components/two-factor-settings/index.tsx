import type { JSX } from 'react';

import useTwoFactorSettings from '../../hooks/use-two-factor-settings';
import type { TwoFactorSettingsSectionProps } from '../../types/components/two-factor-settings';

import TwoFactorPanel from './two-factor-panel';

export { TwoFactorPanel };

export default function TwoFactorSettings({
  twoFactorEnabled,
}: TwoFactorSettingsSectionProps): JSX.Element {
  const { settings, view, callbacks, isSubmitting } = useTwoFactorSettings(twoFactorEnabled);

  return (
    <TwoFactorPanel
      settings={settings}
      view={view}
      callbacks={callbacks}
      isSubmitting={isSubmitting}
    />
  );
}
