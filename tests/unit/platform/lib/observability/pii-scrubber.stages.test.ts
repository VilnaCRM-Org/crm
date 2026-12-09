import { PiiScrubber } from '@/platform/lib/observability/pii-scrubber';
import PiiTextScrubber from '@/platform/lib/observability/pii-text-scrubber';
import TokenTextScrubber from '@/platform/lib/observability/token-text-scrubber';
import type { TextScrubber, TextScrubberStage } from '@/platform/types/observability';
import type { SentryEvent } from '@/platform/types/observability/sentry';

const tagging = (stage: TextScrubberStage, tag: string): TextScrubber => ({
  stage,
  scrub: (value: string): string => `${value}|${tag}`,
});

const replacing = (stage: TextScrubberStage, from: string, to: string): TextScrubber => ({
  stage,
  scrub: (value: string): string => value.replaceAll(from, to),
});

const sourcesOf = (patterns: readonly RegExp[]): string[][] =>
  patterns.map((pattern) => [pattern.source, pattern.flags]);

describe('PiiTextScrubber registered stages (issue #419, Story 2.7)', () => {
  it('runs nothing but its own patterns when no scrubber is registered', () => {
    expect(new PiiTextScrubber().scrub('mail a@b.c then token=abc')).toBe(
      'mail [redacted] then token=[redacted]'
    );
  });

  it('runs each stage in registration order around the platform patterns', () => {
    const scrubber = new PiiTextScrubber();
    scrubber.use(tagging('after-tokens', 'late-1'));
    scrubber.use(tagging('before-patterns', 'early-1'));
    scrubber.use(tagging('after-tokens', 'late-2'));
    scrubber.use(tagging('before-patterns', 'early-2'));

    expect(scrubber.scrub('plain')).toBe('plain|early-1|early-2|late-1|late-2');
  });

  it('hands a before-patterns scrubber the raw text, before the e-mail pattern runs', () => {
    const scrubber = new PiiTextScrubber();
    scrubber.use(replacing('before-patterns', 'a@b.c', 'kept'));

    expect(scrubber.scrub('mail a@b.c')).toBe('mail kept');
  });

  it('hands an after-tokens scrubber the text the token patterns already redacted', () => {
    const scrubber = new PiiTextScrubber();
    scrubber.use(replacing('after-tokens', 'token=[redacted]', 'token=seen'));

    expect(scrubber.scrub('a token=abc')).toBe('a token=seen');
  });

  it('gives the same text a different result at the other stage', () => {
    const early = new PiiTextScrubber();
    const late = new PiiTextScrubber();
    early.use(replacing('before-patterns', 'a@b.c', 'kept'));
    late.use(replacing('after-tokens', 'a@b.c', 'kept'));

    expect(early.scrub('mail a@b.c')).toBe('mail kept');
    expect(late.scrub('mail a@b.c')).toBe('mail [redacted]');
  });

  it('pins every credential pattern and its flags, in the order they apply', () => {
    expect(sourcesOf(Reflect.get(new PiiTextScrubber(), 'patterns') as readonly RegExp[])).toEqual([
      [String.raw`[^\s@]+@[^\s@]+\.[^\s@]+`, 'g'],
      [String.raw`bearer\s+[\w.\-~+/]+=*`, 'gi'],
      [String.raw`eyJ[\w-]+\.[\w-]+\.[\w-]+`, 'g'],
    ]);
  });

  it('pins every token and secret pattern and its flags, in the order they apply', () => {
    expect(
      sourcesOf(Reflect.get(new TokenTextScrubber(), 'patterns') as readonly RegExp[])
    ).toEqual([
      [String.raw`(?<=token=)[^&#\s]+`, 'gi'],
      [String.raw`(?<=token%3d)(?:(?!%26|%23)[^&#\s])+`, 'gi'],
      [String.raw`(?<="[\w-]*(?:token|password|secret)[\w-]*"\s*:\s*")(?:\\.|[^"\\])+`, 'gi'],
    ]);
  });
});

describe('PiiScrubber.use (issue #419, Story 2.7)', () => {
  it('applies a registered text scrubber to the free text of an event', () => {
    const scrubber = new PiiScrubber();
    scrubber.use(replacing('before-patterns', 'secret-word', '[gone]'));

    expect(scrubber.scrub({ message: 'say secret-word' } as SentryEvent)).toEqual({
      message: 'say [gone]',
    });
  });

  it('keeps the text of a scrubber that registered nothing', () => {
    expect(new PiiScrubber().scrub({ message: 'say secret-word' } as SentryEvent)).toEqual({
      message: 'say secret-word',
    });
  });
});
