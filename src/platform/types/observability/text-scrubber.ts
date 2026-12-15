export type TextScrubberStage = 'before-patterns' | 'after-tokens';

export interface TextScrubber {
  readonly stage: TextScrubberStage;
  scrub(value: string): string;
}
