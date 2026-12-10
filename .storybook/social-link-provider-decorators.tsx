import type { Decorator } from '@storybook/react-webpack5';
import { type JSX, useEffect, useState } from 'react';

import containerProvider from '@vilnacrm/platform-module/di/container';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import { SocialLinkProvider } from '@/modules/user/features/settings/data-providers';

const UNLINKED: Pick<SocialLinkProvider, 'linked' | 'start' | 'returned' | 'unlink'> = {
  linked: async () => ({ kind: 'listed', linked: { items: [] } }),
  start: async () => ({ kind: 'failed', reason: 'unavailable' }),
  returned: () => ({ kind: 'failed', reason: 'generic' }),
  unlink: async () => ({ kind: 'changed' }),
};

export const withNoSocialLinks: Decorator = function SocialLinkProviderDecorator(
  Story
): JSX.Element {
  useState(() =>
    containerProvider.current().register(AUTH_TOKENS.SocialLinkProvider, { useValue: UNLINKED })
  );
  useEffect(
    () => (): void => {
      containerProvider
        .current()
        .registerSingleton(AUTH_TOKENS.SocialLinkProvider, SocialLinkProvider);
    },
    []
  );
  return <Story />;
};
