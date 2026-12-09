import observabilityCore from '../../observability/observability-core';
import securityEventCore from '../../security-events/security-event-core';
import type { ErrorReporter } from '../../types/error-reporting';
import type { CaptureContext } from '../../types/observability/observability';

export class BoundaryErrorReporter implements ErrorReporter {
  public report(error: Error, context?: CaptureContext): void {
    securityEventCore.boundaryCatch(context?.surface ?? 'app');
    observabilityCore.captureError(error, context);
  }
}

const boundaryErrorReporter = new BoundaryErrorReporter();

export default boundaryErrorReporter;
