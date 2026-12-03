import type { SocialCallbackQuery } from './social-callback-view';

export interface SocialCallbackOpening {
  readonly query: SocialCallbackQuery;
  readonly starting: boolean;
  readonly linking: boolean;
}
