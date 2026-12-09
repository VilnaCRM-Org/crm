import ErrorReporterClass from '@/platform/lib/error-reporting/observability-error-reporter';
import ERROR_REPORTING_TOKENS from '@/platform/lib/error-reporting/tokens';
import observabilityCore from '@/platform/lib/observability/observability-core';
import type { ErrorReporter } from '@/platform/types/error-reporting';

import container from '../../../../integration/platform/helpers/platform-test-container';

describe('DI container — ErrorReporter token', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resolves an observability-backed reporter in the platform graph', () => {
    expect(container.resolve(ERROR_REPORTING_TOKENS.ErrorReporter)).toBeInstanceOf(
      ErrorReporterClass
    );
  });

  it('routes a reported error into the observability boundary', () => {
    const captureError = jest.spyOn(observabilityCore, 'captureError').mockImplementation();
    const error = new Error('boundary crash');

    container
      .resolve<ErrorReporter>(ERROR_REPORTING_TOKENS.ErrorReporter)
      .report(error, { surface: 'app' });

    expect(captureError).toHaveBeenCalledWith(error, { surface: 'app' });
  });
});
