import recoverableErrorGuard from '@/platform/lib/reliability/recoverable-error-guard';
import recoveryStrategyDetector from '@/platform/lib/reliability/recovery-strategy-detector';
import RemoteLoadError from '@vilnacrm/platform-module/reliability/remote-load-error';

describe('RemoteLoadError', () => {
  it('carries the reload recovery, the chunk-load message key and its cause', () => {
    const cause = new TypeError('Failed to fetch dynamically imported module');
    const error = new RemoteLoadError('user', cause);

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('RemoteLoadError');
    expect(error.message).toBe('Remote user failed to load');
    expect(error.remote).toBe('user');
    expect(error.cause).toBe(cause);
    expect(error.recoverable).toBe(true);
    expect(error.strategy).toBe('reload');
    expect(error.messageKey).toBe('error_boundary.chunk_load');
    expect(error.severity).toBe('error');
  });

  it('is accepted by the recoverable-error guard and classified as itself', () => {
    const error = new RemoteLoadError('user', null);

    expect(recoverableErrorGuard.is(error)).toBe(true);
    expect(recoveryStrategyDetector.classify(error)).toBe(error);
  });
});
