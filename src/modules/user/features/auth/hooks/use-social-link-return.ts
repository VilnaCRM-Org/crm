import { useLayoutEffect, useRef, useState } from 'react';

import socialLinkChannelAdapter from '@/modules/user/lib/social-link/social-link-channel-adapter';
import type { SocialLinkRelayMessage } from '@/modules/user/types/social-link/social-link-callback';
import socialCallbackViewMapper from '@auth/utils/social-callback-view-mapper';

function readRelay(): SocialLinkRelayMessage {
  const params = new URLSearchParams(window.location.search);
  return { provider: params.get('provider'), result: params.get('social_link') };
}

export default function useSocialLinkReturn(): void {
  const [message] = useState(readRelay);
  const handed = useRef<SocialLinkRelayMessage | null>(null);
  useLayoutEffect(
    () => {
      socialCallbackViewMapper.stripQuery();
      if (handed.current === message) return;
      handed.current = message;
      socialLinkChannelAdapter.post(message);
      window.close();
    },
    // Stryker disable next-line ArrayDeclaration: equivalent, message is useState-held per mount
    [message]
  );
}
