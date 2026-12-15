import '../../../setup';
import recoveryStrategyDetector, {
  RECOVERIES,
} from '@/platform/lib/reliability/recovery-strategy-detector';
import type { RecoverableError } from '@/platform/types/reliability/recoverable-error';

const routeResponse = (status: number): object => ({
  status,
  statusText: 'route failure',
  internal: false,
  data: null,
});

describe('recoveryStrategyDetector.classify (integration with its guards)', () => {
  it('returns a value that already is a recoverable error unchanged', () => {
    const recoverable: RecoverableError = {
      recoverable: false,
      strategy: 'navigate-home',
      messageKey: 'error_boundary.route',
      severity: 'fatal',
    };

    expect(recoveryStrategyDetector.classify(recoverable)).toBe(recoverable);
  });

  it.each([
    [{ retryable: true }, RECOVERIES.retryable],
    [{ retryable: false }, RECOVERIES.unrecoverable],
  ])('maps the retryable flag of %p', (error, expected) => {
    expect(recoveryStrategyDetector.classify(error)).toBe(expected);
  });

  it('classifies a chunk-load failure as a reload', () => {
    const error = Object.assign(new Error('Loading chunk 7 failed.'), { name: 'ChunkLoadError' });

    expect(recoveryStrategyDetector.classify(error)).toBe(RECOVERIES.chunkLoad);
  });

  it.each([
    [503, RECOVERIES.retryable],
    [500, RECOVERIES.retryable],
    [499, RECOVERIES.route],
    [404, RECOVERIES.route],
  ])('classifies a route error response with status %i', (status, expected) => {
    expect(recoveryStrategyDetector.classify(routeResponse(status))).toBe(expected);
  });

  it.each([
    ['a plain Error', new Error('boom')],
    ['null', null],
    ['a primitive', 'boom'],
    ['a non-boolean retryable flag', { retryable: 'yes' }],
    [
      'an object the recoverable guard rejects',
      { recoverable: true, strategy: 'retry', messageKey: '', severity: 'error' },
    ],
    [
      'an object with an unknown strategy',
      { recoverable: true, strategy: 'panic', messageKey: 'k', severity: 'error' },
    ],
    [
      'an object with an unknown severity',
      { recoverable: true, strategy: 'retry', messageKey: 'k', severity: 'minor' },
    ],
    [
      'an object with a non-boolean recoverable flag',
      { recoverable: 'yes', strategy: 'retry', messageKey: 'k', severity: 'error' },
    ],
  ])('falls back to the unexpected reset for %s', (_label, error) => {
    expect(recoveryStrategyDetector.classify(error)).toStrictEqual({
      ...RECOVERIES.unexpected,
      cause: error,
    });
  });
});
