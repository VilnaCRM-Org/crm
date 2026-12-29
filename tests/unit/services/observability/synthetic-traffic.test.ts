import piiScrubber from '@/services/observability/pii-scrubber';
import { SentryClient } from '@/services/observability/sentry-client';
import sentryConfig from '@/services/observability/sentry-config';
import type { SentryEvent } from '@/services/types/observability/sentry';

const setCookies = (value: string): jest.SpyInstance =>
  jest.spyOn(document, 'cookie', 'get').mockReturnValue(value);

/** Sends one error through the real SDK and returns the scrubbed event, which is not sent on. */
const eventOf = async (capture: (client: SentryClient) => Promise<void>): Promise<SentryEvent> => {
  const scrub = piiScrubber.scrub.bind(piiScrubber);

  return new Promise((resolve, reject) => {
    jest.spyOn(piiScrubber, 'scrub').mockImplementation((event) => {
      resolve(scrub(event));
      return null as never;
    });
    capture(new SentryClient()).catch(reject);
  });
};

describe('synthetic traffic (S37.16)', () => {
  beforeEach(() => {
    process.env.REACT_APP_SENTRY_DSN = 'https://key@o1.ingest.sentry.io/1';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.REACT_APP_SENTRY_DSN;
  });

  it.each([
    'vilna_synthetic=qa-agent',
    'theme=dark; vilna_synthetic=qa-agent',
    'vilna_synthetic=qa-agent; theme=dark',
  ])('tags the events of a browser with the cookies "%s"', (cookies) => {
    setCookies(cookies);

    expect(sentryConfig.isSynthetic()).toBe(true);
    expect(sentryConfig.buildOptions(() => null)?.initialScope).toEqual({
      tags: { synthetic: 'qa-agent' },
    });
  });

  it.each([
    '',
    'vilna_synthetic=',
    'vilna_synthetic=qa-agent2',
    'vilna_synthetic=QA-AGENT',
    'not_vilna_synthetic=qa-agent',
    'note=vilna_synthetic=qa-agent',
  ])('changes nothing for a visitor with the cookies "%s"', (cookies) => {
    setCookies(cookies);

    expect(sentryConfig.isSynthetic()).toBe(false);
    expect(sentryConfig.buildOptions(() => null)).not.toHaveProperty('initialScope');
  });

  it('tags an error that was captured before the SDK was loaded', async () => {
    setCookies('vilna_synthetic=qa-agent');

    const event = await eventOf(async (client) => {
      client.captureException(new Error('early'));
      await client.init();
    });

    expect(event.tags).toEqual({ synthetic: 'qa-agent' });
  });

  it('tags an error that was captured after the SDK was loaded', async () => {
    setCookies('vilna_synthetic=qa-agent');

    const event = await eventOf(async (client) => {
      await client.init();
      client.captureException(new Error('late'));
    });

    expect(event.tags).toEqual({ synthetic: 'qa-agent' });
  });
});
