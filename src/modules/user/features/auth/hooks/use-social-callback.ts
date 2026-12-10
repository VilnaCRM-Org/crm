import {
  type Dispatch,
  type SetStateAction,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { type NavigateOptions, useLocation, useNavigate, useParams } from 'react-router';

import socialLinkFlowSource from '@/modules/user/lib/social-link/social-link-flow-source';
import useAuthProviderLoader from '@auth/hooks/use-auth-provider-loader';
import useSocialCallbackRelay from '@auth/hooks/use-social-callback-relay';
import type {
  SocialCallback,
  SocialCallbackInitial,
  SocialCallbackView,
  SocialRedirectView,
  SocialRelay,
} from '@auth/types/social-sign-in/social-callback-view';
import socialCallbackViewMapper from '@auth/utils/social-callback-view-mapper';
import socialSignInNavigator from '@auth/utils/social-sign-in-navigator';
import type { RedirectNavigationState } from '@vilnacrm/platform-module/routes';

// Decided once, from how the page was opened; StrictMode may call the initializer twice, so it
// only reads, and the query and the start marker are dropped in a layout effect.
function useInitialCallback(): SocialCallbackInitial {
  const { provider } = useParams();
  const location = useLocation();
  const [initial] = useState(() => {
    const query = socialCallbackViewMapper.readQuery();
    const starting = (location.state as RedirectNavigationState | null)?.socialStart === true;
    const linking = socialLinkFlowSource.isLinkFlow();
    return {
      query,
      view: socialCallbackViewMapper.initialView(provider, { query, starting, linking }),
    };
  });
  // Every render: all three are idempotent and return at once when there is nothing left to drop.
  useLayoutEffect(() => {
    socialCallbackViewMapper.stripQuery();
    socialSignInNavigator.consumeStart();
    socialLinkFlowSource.clear();
  });
  return initial;
}

function completeRelay(
  { view, query }: SocialCallbackInitial,
  key: string,
  settle: Dispatch<SetStateAction<SocialCallbackView>>
): SocialRelay | null {
  if (view.status !== 'relaying' || !query.code || !query.state) return null;
  return { kind: 'complete', key, view, params: { code: query.code, state: query.state }, settle };
}

function relayFor(
  initial: SocialCallbackInitial,
  key: string,
  settle: Dispatch<SetStateAction<SocialCallbackView>>
): SocialRelay | null {
  const { view, query } = initial;
  if (view.status === 'starting') return { kind: 'start', key, view, settle };
  if (view.status === 'linking') return { kind: 'link', key, view, query, settle };
  return completeRelay(initial, key, settle);
}

// Built once per mount: the page is keyed by its history entry, so nothing here can change.
function useRelay(
  initial: SocialCallbackInitial,
  settle: Dispatch<SetStateAction<SocialCallbackView>>
): SocialRelay | null {
  const { key } = useLocation();
  const [relay] = useState(() => relayFor(initial, key, settle));
  return relay;
}

// The success redirect replaces the callback entry, so Back never returns to a spent callback.
function redirectOptions(view: SocialRedirectView): NavigateOptions {
  return { replace: true, state: view.state };
}

function useNavigation(view: SocialCallbackView): void {
  const navigate = useNavigate();
  useEffect(() => {
    if (view.status === 'redirect') void navigate(view.to, redirectOptions(view));
    if (view.status === 'leaving') socialSignInNavigator.leave(view.authorizationUrl);
  }, [navigate, view]);
}

function useRetry(view: SocialCallbackView): SocialCallback['retry'] {
  const navigate = useNavigate();
  const provider = view.status === 'failed' ? view.provider : null;
  return useMemo(
    () =>
      provider === null ? undefined : (): void => socialSignInNavigator.restart(provider, navigate),
    [navigate, provider]
  );
}

export default function useSocialCallback(): SocialCallback {
  const initial = useInitialCallback();
  const [view, setView] = useState(initial.view);
  useSocialCallbackRelay(useAuthProviderLoader(), useRelay(initial, setView));
  useNavigation(view);
  return { view, retry: useRetry(view) };
}
