import type { TextScrubber, TextScrubberStage } from '../../types/observability/text-scrubber';

import TokenTextScrubber from './token-text-scrubber';

export default class PiiTextScrubber {
  private readonly tokens = new TokenTextScrubber();

  private readonly registered: TextScrubber[] = [];

  private readonly patterns: readonly RegExp[] = [
    /[^\s@]+@[^\s@]+\.[^\s@]+/g,
    /bearer\s+[\w.\-~+/]+=*/gi,
    /eyJ[\w-]+\.[\w-]+\.[\w-]+/g,
  ];

  public use(scrubber: TextScrubber): void {
    this.registered.push(scrubber);
  }

  public scrub(value: string): string {
    const patterned = this.patterns.reduce(
      (text, pattern) => text.replace(pattern, '[redacted]'),
      this.stage('before-patterns', value)
    );
    return this.stage('after-tokens', this.tokens.scrub(patterned));
  }

  private stage(stage: TextScrubberStage, value: string): string {
    return this.registered
      .filter((scrubber) => scrubber.stage === stage)
      .reduce((text, scrubber) => scrubber.scrub(text), value);
  }
}
