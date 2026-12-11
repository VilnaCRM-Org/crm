import type { Event as SentryEvent } from '@sentry/react';

import SocialCallbackTextScrubber from '@/modules/user/lib/scrubbing/social-callback-text-scrubber';
import TwoFactorTextScrubber from '@/modules/user/lib/scrubbing/two-factor-text-scrubber';
import { PiiScrubber } from '@vilnacrm/platform-module/observability/pii-scrubber';

type MessageRedactionCase = [name: string, input: string, expected: string];

export function buildUserPiiScrubber(): PiiScrubber {
  const scrubber = new PiiScrubber();
  scrubber.use(new TwoFactorTextScrubber());
  scrubber.use(new SocialCallbackTextScrubber());
  return scrubber;
}

export function itRedactsEachMessage(title: string, cases: readonly MessageRedactionCase[]): void {
  it.each(cases)(title, (_name, input, expected) => {
    expect(buildUserPiiScrubber().scrub({ message: input } as SentryEvent)).toEqual({
      message: expected,
    });
  });
}
