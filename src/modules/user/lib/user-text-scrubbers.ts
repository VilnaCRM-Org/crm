import piiScrubber from '@vilnacrm/crm-platform/observability/pii-scrubber';

import SocialCallbackTextScrubber from './scrubbing/social-callback-text-scrubber';
import TwoFactorTextScrubber from './scrubbing/two-factor-text-scrubber';

piiScrubber.use(new TwoFactorTextScrubber());
piiScrubber.use(new SocialCallbackTextScrubber());
