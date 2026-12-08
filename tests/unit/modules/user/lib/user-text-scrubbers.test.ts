import type { SentryEvent } from '@/platform/types/observability/sentry';
import type { PiiScrubber } from '@vilnacrm/crm-platform/observability/pii-scrubber';

const MESSAGE = 'retry twoFactorCode=123456 at /cb?code=c-1&state=s-1';

const loadScrubber = async (registered: boolean): Promise<PiiScrubber> => {
  let scrubber: PiiScrubber | undefined;
  await jest.isolateModulesAsync(async () => {
    scrubber = (await import('@vilnacrm/crm-platform/observability/pii-scrubber')).default;
    if (registered) {
      await import('@/modules/user/lib/user-text-scrubbers');
    }
  });
  if (scrubber === undefined) {
    throw new Error('the pii scrubber did not load');
  }
  return scrubber;
};

describe('user text scrubber registration (issue #419, Story 2.7)', () => {
  it('registers the two-factor and social-callback scrubbers on the shared scrubber', async () => {
    const scrubber = await loadScrubber(true);

    expect(scrubber.scrub({ message: MESSAGE } as SentryEvent)).toEqual({
      message: 'retry twoFactorCode=[redacted] at /cb?code=[redacted]&state=[redacted]',
    });
  });

  it('leaves both values to a pii scrubber the module never registered on', async () => {
    const scrubber = await loadScrubber(false);

    expect(scrubber.scrub({ message: MESSAGE } as SentryEvent)).toEqual({ message: MESSAGE });
  });
});
