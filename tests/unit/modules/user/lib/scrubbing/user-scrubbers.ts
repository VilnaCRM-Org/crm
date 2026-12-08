import SocialCallbackTextScrubber from '@/modules/user/lib/scrubbing/social-callback-text-scrubber';
import TwoFactorTextScrubber from '@/modules/user/lib/scrubbing/two-factor-text-scrubber';
import { PiiScrubber } from '@vilnacrm/crm-platform/observability/pii-scrubber';

export function buildUserPiiScrubber(): PiiScrubber {
  const scrubber = new PiiScrubber();
  scrubber.use(new TwoFactorTextScrubber());
  scrubber.use(new SocialCallbackTextScrubber());
  return scrubber;
}
