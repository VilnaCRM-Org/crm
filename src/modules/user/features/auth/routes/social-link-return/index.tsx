import type { JSX } from 'react';

import AuthCard from '@auth/components/auth-card';
import AuthPageLayout from '@auth/components/auth-page-layout';
import SocialLinkReturnView from '@auth/components/social-link-return-view';
import usePageTitle from '@auth/hooks/use-page-title';
import useSocialLinkReturn from '@auth/hooks/use-social-link-return';

export default function SocialLinkReturn(): JSX.Element {
  usePageTitle('auth.social.link_title');
  useSocialLinkReturn();

  return (
    <AuthPageLayout>
      <AuthCard variant="recovery">
        <SocialLinkReturnView />
      </AuthCard>
    </AuthPageLayout>
  );
}
