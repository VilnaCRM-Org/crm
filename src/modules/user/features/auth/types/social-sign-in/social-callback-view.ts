import type { RedirectNavigationState } from '@vilnacrm/platform-module/routes';

import type { SocialProvider } from './social-provider';
import type { SocialSignInErrorKind } from './social-sign-in-error-kind';
import type { SocialCallbackParams } from './social-sign-in-outcome';

export interface SocialCallbackQuery {
  readonly code: string | null;
  readonly state: string | null;
  readonly error: string | null;
}

export interface SocialStartingView {
  readonly status: 'starting';
  readonly provider: SocialProvider;
  readonly label: string;
}

export interface SocialRelayingView {
  readonly status: 'relaying';
  readonly provider: SocialProvider;
  readonly label: string;
}

export interface SocialLinkingView {
  readonly status: 'linking';
  readonly provider: SocialProvider;
  readonly label: string;
}

export interface SocialFailedView {
  readonly status: 'failed';
  readonly provider: SocialProvider | null;
  readonly label: string;
  readonly error: SocialSignInErrorKind;
}

export interface SocialRedirectView {
  readonly status: 'redirect';
  readonly label: string;
  readonly to: string;
  readonly state: RedirectNavigationState;
}

export interface SocialLeavingView {
  readonly status: 'leaving';
  readonly label: string;
  readonly authorizationUrl: string;
}

export type SocialPendingView = SocialStartingView | SocialRelayingView | SocialLinkingView;

export type SocialQueryOutcome = SocialPendingView['status'] | SocialSignInErrorKind;

export type SocialCallbackView =
  SocialPendingView | SocialFailedView | SocialRedirectView | SocialLeavingView;

export interface SocialCallback {
  readonly view: SocialCallbackView;
  readonly retry: (() => void) | undefined;
}

export interface SocialStartRelay {
  readonly kind: 'start';
  readonly key: string;
  readonly view: SocialStartingView;
  readonly settle: (view: SocialCallbackView) => void;
}

export interface SocialCompleteRelay {
  readonly kind: 'complete';
  readonly key: string;
  readonly view: SocialRelayingView;
  readonly params: SocialCallbackParams;
  readonly settle: (view: SocialCallbackView) => void;
}

export interface SocialLinkRelay {
  readonly kind: 'link';
  readonly key: string;
  readonly view: SocialLinkingView;
  readonly query: SocialCallbackQuery;
  readonly settle: (view: SocialCallbackView) => void;
}

export type SocialRelay = SocialStartRelay | SocialCompleteRelay | SocialLinkRelay;

export type SocialRelayStart = (signal: AbortSignal) => Promise<SocialCallbackView>;

export interface SocialRelayGuard {
  active: boolean;
}

export interface SocialCallbackEntry {
  readonly view: Promise<SocialCallbackView>;
  readonly controller: AbortController;
  readonly pages: Set<SocialRelayGuard>;
}

export interface SocialCallbackInitial {
  readonly query: SocialCallbackQuery;
  readonly view: SocialCallbackView;
}

export type SocialProviderLabels = { readonly [Provider in SocialProvider]: string };
