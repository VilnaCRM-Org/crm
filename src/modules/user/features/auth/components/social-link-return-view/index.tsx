import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';

import formStyles from '@/modules/user/components/ui-form/styles';
import recoveryStyles from '@auth/components/reset-password/styles';
import useFocusOnMount from '@vilnacrm/platform-module/hooks/use-focus-on-mount';
import UITypography from '@vilnacrm/platform-module/ui/ui-typography';

export default function SocialLinkReturnView(): JSX.Element {
  const { t } = useTranslation();
  const focusOnMount = useFocusOnMount<HTMLElement>();

  return (
    <>
      <UITypography
        component="h1"
        ref={focusOnMount}
        tabIndex={-1}
        sx={[formStyles.formTitle, recoveryStyles.resultTitle]}
      >
        {t('auth.social.link_title')}
      </UITypography>
      <UITypography sx={recoveryStyles.resultBody}>{t('auth.social.link_return')}</UITypography>
    </>
  );
}
