import loginRedirectTarget from '@auth/utils/login-redirect-target';
import { PLATFORM_ROUTE_PATHS } from '@vilnacrm/platform-module/routes';
import type { RedirectNavigationState } from '@vilnacrm/platform-module/routes';

const DESTINATION_KEY = 'crm.socialSignIn.destination';
const PARSE_BASE = 'http://destination.invalid';

// What a social sign-in round trip must remember while the browser is at the provider: where
// the user was heading (issue #150). It lives in sessionStorage, is read once, and is validated
// by loginRedirectTarget on save and on read.
class SocialSignInFlowSource {
  public saveDestination(routerState: unknown): void {
    this.write(DESTINATION_KEY, loginRedirectTarget.resolve(routerState));
  }

  public takeDestination(): string {
    const stored = this.take(DESTINATION_KEY);
    if (stored === null || !stored.startsWith('/')) return PLATFORM_ROUTE_PATHS.home;
    const { pathname, search, hash } = new URL(stored, PARSE_BASE);
    return loginRedirectTarget.resolve({ from: { pathname, search, hash } });
  }

  public takeChallengeState(): RedirectNavigationState {
    const { pathname, search, hash } = new URL(this.takeDestination(), PARSE_BASE);
    return { from: { pathname, search, hash } };
  }

  private write(key: string, value: string): void {
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
      // Storage is unavailable (private mode, quota): the sign-in then lands on the home page.
    }
  }

  private read(key: string): string | null {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private take(key: string): string | null {
    const stored = this.read(key);
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Nothing to remove when storage is unavailable.
    }
    return stored;
  }
}

const socialSignInFlowSource = new SocialSignInFlowSource();

export default socialSignInFlowSource;
