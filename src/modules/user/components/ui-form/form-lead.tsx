import { type JSX, useState } from 'react';

import UITypography from '@vilnacrm/platform-module/ui/ui-typography';

import type { FormHeaderSectionProps, FormLeadSectionProps } from '../types/ui-form';
import UIOfflineNotice from '../ui-offline-notice';

import ErrorBanner from './error-banner';
import styles from './styles';
import useFocusReturn from './use-focus-return';

function FormHeader({ header, bannerShown }: FormHeaderSectionProps): JSX.Element {
  const { title, subtitle, showTitle, showSubtitle, titleComponent, titleRef } = header;
  const [bannerAtMount] = useState(bannerShown);
  return (
    <>
      {showTitle && title && (
        <UITypography
          variant="h4"
          component={titleComponent}
          sx={styles.formTitle}
          ref={bannerAtMount ? undefined : titleRef}
          tabIndex={titleRef ? -1 : undefined}
        >
          {title}
        </UITypography>
      )}
      {showSubtitle && subtitle && <UITypography sx={styles.formSubtitle}>{subtitle}</UITypography>}
    </>
  );
}

export default function FormLead({
  header,
  lead,
  offline,
  liveOfflineNotice,
}: FormLeadSectionProps): JSX.Element {
  const focusReturn = useFocusReturn(Boolean(lead.error), offline.submitRef);

  return (
    <>
      <FormHeader header={header} bannerShown={Boolean(lead.error)} />
      {lead.notice}
      <ErrorBanner
        key={lead.errorOccurrence}
        error={lead.error}
        action={lead.errorAction}
        focusReturn={focusReturn}
        unavailable={!offline.online}
        unavailableReasonId={offline.online ? undefined : offline.noticeId}
      />
      {liveOfflineNotice && (
        <UIOfflineNotice ref={offline.noticeRef} id={offline.noticeId} online={offline.online} />
      )}
    </>
  );
}
