import 'reflect-metadata';

import ErrorReporterClass from '@/platform/lib/error-reporting/observability-error-reporter';
import ERROR_REPORTING_TOKENS from '@/platform/lib/error-reporting/tokens';
import { AuthFailureMonitor } from '@/platform/lib/security-events/auth-failure-monitor';
import securityEventCore from '@/platform/lib/security-events/security-event-core';
import SECURITY_EVENT_TOKENS from '@/platform/lib/security-events/tokens';
import type { ErrorReporter } from '@/platform/types/error-reporting';
import type { SecurityEventRecorder } from '@/platform/types/security-events/security-event';

import container from '../../helpers/platform-test-container';

const resolveRecorder = (): SecurityEventRecorder =>
  container.resolve<SecurityEventRecorder>(SECURITY_EVENT_TOKENS.SecurityEventReporter);

describe('security-event DI surface (integration)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('routes every recorder method through the container-free core', () => {
    const authFailure = jest.spyOn(securityEventCore, 'authFailure').mockImplementation();
    const unauthorized = jest.spyOn(securityEventCore, 'unauthorizedResponse').mockImplementation();
    const boundary = jest.spyOn(securityEventCore, 'boundaryCatch').mockImplementation();
    const recorder = resolveRecorder();

    recorder.authFailure('registration', 'server');
    recorder.unauthorizedResponse(403);
    recorder.boundaryCatch('app');

    expect(authFailure).toHaveBeenCalledWith('registration', 'server');
    expect(unauthorized).toHaveBeenCalledWith(403);
    expect(boundary).toHaveBeenCalledWith('app');
  });

  it('resolves an ErrorReporter that reaches the observability boundary', async () => {
    const observabilityCore = (await import('@/platform/lib/observability/observability-core'))
      .default;
    const captureError = jest.spyOn(observabilityCore, 'captureError').mockImplementation();
    const error = new Error('boundary crash');

    container
      .resolve<ErrorReporter>(ERROR_REPORTING_TOKENS.ErrorReporter)
      .report(error, { surface: 'app' });

    expect(captureError).toHaveBeenCalledWith(error, { surface: 'app' });
  });

  // The reporter takes the container-free core through DI rather than value-importing it
  // (issue #130), so the fallback is what the observability root registers by value — the same
  // instance the render path already holds, not a second copy.
  it('falls back to the container-free core the observability root registers', async () => {
    const observabilityCore = (await import('@/platform/lib/observability/observability-core'))
      .default;
    const captureError = jest.spyOn(observabilityCore, 'captureError').mockImplementation();
    const error = new Error('standalone crash');

    new ErrorReporterClass(undefined, observabilityCore).report(error);

    expect(captureError).toHaveBeenCalledWith(error, undefined);
  });

  it('reports nothing when constructed outside the container with no core', async () => {
    const observabilityCore = (await import('@/platform/lib/observability/observability-core'))
      .default;
    const captureError = jest.spyOn(observabilityCore, 'captureError').mockImplementation();

    new ErrorReporterClass().report(new Error('standalone crash'));

    expect(captureError).not.toHaveBeenCalled();
  });

  it('caps the tracked auth failures so a sustained burst cannot grow unbounded', () => {
    const monitor = new AuthFailureMonitor();
    let observed = { failureCount: 0 };

    for (let index = 0; index < 1500; index += 1) observed = monitor.observe(Date.now());

    expect(observed.failureCount).toBe(1000);
  });
});
