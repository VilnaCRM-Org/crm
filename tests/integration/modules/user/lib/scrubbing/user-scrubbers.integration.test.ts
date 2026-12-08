import '../../../../setup';

import type { SentryEvent } from '@/platform/types/observability/sentry';

describe('user scrubbers registered by the auth route contract (integration)', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  const scrubAfterTheContract = async (event: SentryEvent): Promise<SentryEvent> => {
    await import('@auth/routes');
    const { default: piiScrubber } =
      await import('@vilnacrm/crm-platform/observability/pii-scrubber');
    return piiScrubber.scrub(event);
  };

  it('scrubs a social-callback code and a password once the contract has evaluated', async () => {
    const scrubbed = await scrubAfterTheContract({
      message: 'at /auth/callback/google?%63ode=c-1&%73tate=s-1',
      extra: { route: '/x?%6eame=1', password: 'hunter2' },
    } as SentryEvent);

    expect(scrubbed).toEqual({
      message: 'at /auth/callback/google?code=[redacted]&state=[redacted]',
      extra: { route: '/x?%6eame=1' },
    });
  });

  it('scrubs a two-factor code once the contract has evaluated', async () => {
    const scrubbed = await scrubAfterTheContract({
      message: 'twoFactorCode=123456',
    } as SentryEvent);

    expect(scrubbed).toEqual({ message: 'twoFactorCode=[redacted]' });
  });

  it('leaves both values in place when the contract has not evaluated', async () => {
    const { default: piiScrubber } =
      await import('@vilnacrm/crm-platform/observability/pii-scrubber');

    expect(
      piiScrubber.scrub({ message: 'at /auth/callback/google?code=c-1 twoFactorCode=123456' })
    ).toEqual({ message: 'at /auth/callback/google?code=c-1 twoFactorCode=123456' });
  });
});
