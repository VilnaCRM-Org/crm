import rawEnv from '@/config/env/raw-env';
import type { SentryBeforeSend, SentryInitOptions } from '@/services/types/observability/sentry';

const SYNTHETIC_COOKIE = 'vilna_synthetic=qa-agent';

export class SentryConfig {
  public dsn(): string {
    return rawEnv.sentryDsn() ?? '';
  }

  public isEnabled(): boolean {
    return this.dsn().length > 0;
  }

  public environment(): string {
    return rawEnv.sentryEnvironment() ?? rawEnv.nodeEnv() ?? 'development';
  }

  public release(): string | undefined {
    return rawEnv.release();
  }

  /**
   * Whether a QA run marked this browser as its own (platform story S37.16). The cookie only labels
   * events. Anyone can set it, so nothing may be allowed, hidden or skipped because of it.
   */
  public isSynthetic(): boolean {
    return document.cookie.split('; ').includes(SYNTHETIC_COOKIE);
  }

  public buildOptions(beforeSend: SentryBeforeSend): SentryInitOptions | undefined {
    if (!this.isEnabled()) return undefined;
    return {
      dsn: this.dsn(),
      environment: this.environment(),
      release: this.release(),
      tracesSampleRate: 0,
      sendDefaultPii: false,
      beforeSend,
      ...(this.isSynthetic() ? { initialScope: { tags: { synthetic: 'qa-agent' } } } : {}),
    };
  }
}

const sentryConfig = new SentryConfig();

export default sentryConfig;
