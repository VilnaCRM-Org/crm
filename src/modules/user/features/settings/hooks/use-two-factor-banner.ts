import { useTranslation } from 'react-i18next';

import type { UIFormErrorAction } from '@/components/types/ui-form';
import type { TwoFactorSettingsBannerCode } from '@/modules/user/types/two-factor/code';

import type { TwoFactorBanner } from '../types/hooks/two-factor-banner';

const BANNER_KEYS: Record<TwoFactorSettingsBannerCode, string> = {
  rate_limited: 'settings.two_factor.banner.rate_limited',
  transient: 'settings.two_factor.banner.transient',
  forbidden: 'settings.two_factor.banner.forbidden',
};

export default function useTwoFactorBanner(
  banner: TwoFactorSettingsBannerCode | null,
  retry: () => void
): TwoFactorBanner {
  const { t } = useTranslation();
  const key = banner === null ? null : BANNER_KEYS[banner];
  const action: UIFormErrorAction | undefined =
    banner === 'transient' ? { label: t('auth.error.tryAgain'), onClick: retry } : undefined;
  return { error: key === null ? null : t(key), action };
}
