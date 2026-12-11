import type { TextScrubber } from '@vilnacrm/platform-module/observability/types';

export default class TwoFactorTextScrubber implements TextScrubber {
  public readonly stage = 'before-patterns';

  private readonly patterns: readonly RegExp[] = [
    /otpauth:[^\s"']+/gi,
    /(?<=recoveryCodes\\?["']?\s*[=:]\s*)\[[^\]]*\]/gi,
    /(?<=recoveryCodes\\?["']?\s*[=:][\w\s,\\"'-]*,[\s\\"']*)[\w-]+(?!\.?[\w-]|\\?["']?\s*[=:])/gi,
    new RegExp(
      String.raw`(?<=(?:pendingSessionId|twoFactorCode|recoveryCodes?)\\?["']?\s*[=:]\s*\\?["']?)` +
        String.raw`[\w.-]*[\w-]`,
      'gi'
    ),
  ];

  public scrub(value: string): string {
    return this.patterns.reduce((text, pattern) => text.replace(pattern, '[redacted]'), value);
  }
}
