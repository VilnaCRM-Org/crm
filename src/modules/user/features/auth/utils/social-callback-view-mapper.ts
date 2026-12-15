import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import type { SocialCallbackOpening } from '@auth/types/social-sign-in/social-callback-opening';
import type {
  SocialCallbackQuery,
  SocialCallbackView,
  SocialPendingView,
  SocialProviderLabels,
  SocialQueryOutcome,
} from '@auth/types/social-sign-in/social-callback-view';
import type { SocialProvider } from '@auth/types/social-sign-in/social-provider';
import type {
  SocialFailureOutcome,
  SocialSignInOutcome,
  SocialStartOutcome,
} from '@auth/types/social-sign-in/social-sign-in-outcome';
import socialProviderGuard from '@auth/utils/social-provider-guard';
import socialSignInFlowSource from '@auth/utils/social-sign-in-flow-source';

const PENDING_STATUSES: ReadonlySet<string> = new Set(['starting', 'linking', 'relaying']);

const PROVIDER_LABELS: SocialProviderLabels = {
  google: 'Google',
  github: 'GitHub',
  facebook: 'Facebook',
  twitter: 'Twitter',
};

// What the social callback page shows, decided from how it was opened (a start from the
// provider buttons, or a provider redirect back) and from each relay's outcome
// (specs/social-sign-in, FR5-FR13).
class SocialCallbackViewMapper {
  public readQuery(): SocialCallbackQuery {
    const params = new URLSearchParams(window.location.search);
    return { code: params.get('code'), state: params.get('state'), error: params.get('error') };
  }

  // The code and state must not stay in the history entry. Stripping is idempotent, so it is safe
  // under StrictMode's repeated effects, and it keeps the router's own history state.
  public stripQuery(): void {
    if (window.location.search === '') return;
    window.history.replaceState(window.history.state, document.title, window.location.pathname);
  }

  public initialView(
    param: string | undefined,
    opening: SocialCallbackOpening
  ): SocialCallbackView {
    if (!socialProviderGuard.isSocialProvider(param)) {
      return { status: 'failed', provider: null, label: '', error: 'unsupported_provider' };
    }
    return this.queryView(param, opening);
  }

  public startView(view: SocialPendingView, outcome: SocialStartOutcome): SocialCallbackView {
    if (outcome.kind !== 'redirect') return this.failedView(view, outcome);
    return { status: 'leaving', label: view.label, authorizationUrl: outcome.authorizationUrl };
  }

  public outcomeView(view: SocialPendingView, outcome: SocialSignInOutcome): SocialCallbackView {
    if (outcome.kind === 'two-factor') {
      const state = socialSignInFlowSource.takeChallengeState();
      return {
        status: 'redirect',
        label: view.label,
        to: USER_ROUTE_PATHS.twoFactorChallenge,
        state,
      };
    }
    if (outcome.kind !== 'signed-in') return this.failedView(view, outcome);
    const to = socialSignInFlowSource.takeDestination();
    return { status: 'redirect', label: view.label, to, state: { focusMain: true } };
  }

  public unavailableView(view: SocialPendingView): SocialCallbackView {
    return this.failedView(view, { kind: 'failed', error: 'unavailable' });
  }

  // An aborted relay usually has no page left to show it; a completion a newer sign-in overtook
  // while its page stayed mounted is an attempt that no longer counts.
  private failedView(view: SocialPendingView, outcome: SocialFailureOutcome): SocialCallbackView {
    const error = outcome.kind === 'failed' ? outcome.error : 'expired';
    return { status: 'failed', provider: view.provider, label: view.label, error };
  }

  private queryView(provider: SocialProvider, opening: SocialCallbackOpening): SocialCallbackView {
    const label = PROVIDER_LABELS[provider];
    const outcome = this.queryOutcome(opening);
    if (this.isPending(outcome)) return { status: outcome, provider, label };
    return { status: 'failed', provider, label, error: outcome };
  }

  private isPending(outcome: SocialQueryOutcome): outcome is SocialPendingView['status'] {
    return PENDING_STATUSES.has(outcome);
  }

  // A redirect without its state (or, unless it is a denial, without its code) and a
  // provider-side denial end here, before user-service is asked anything. A linking popup hands
  // every redirect with a state to user-service, which sends the popup on to the link relay.
  private queryOutcome({
    query: { code, state, error },
    starting,
    linking,
  }: SocialCallbackOpening): SocialQueryOutcome {
    if (linking && state) return 'linking';
    if (!state || (error === null && !code)) {
      return starting && error === null ? 'starting' : 'missing_parameters';
    }
    return error === null ? 'relaying' : 'cancelled';
  }
}

const socialCallbackViewMapper = new SocialCallbackViewMapper();

export default socialCallbackViewMapper;
