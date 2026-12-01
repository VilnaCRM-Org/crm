import type { JSX } from 'react';
import { useLocation } from 'react-router';

import AuthCard from '@auth/components/auth-card';
import AuthPageLayout from '@auth/components/auth-page-layout';
import SocialLinkReturnView from '@auth/components/social-link-return-view';
import usePageTitle from '@auth/hooks/use-page-title';
import useSocialLinkReturn from '@auth/hooks/use-social-link-return';

function SocialLinkReturnContent(): JSX.Element {
  useSocialLinkReturn();
  return <SocialLinkReturnView />;
}

export default function SocialLinkReturn(): JSX.Element {
  usePageTitle('auth.social.link_title');
  const { key } = useLocation();

  return (
    <AuthPageLayout>
      <AuthCard variant="recovery">
        <SocialLinkReturnContent key={key} />
      </AuthCard>
    </AuthPageLayout>
  );
}
