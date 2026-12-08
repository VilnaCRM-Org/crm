import observabilityCore from '../../services/observability/observability-core';
import type { CaptureContext } from '../../services/types/observability/observability';
import securityEventCore from '../security-events/security-event-core';
import type { ErrorReporter } from '../types/error-reporting';

export class BoundaryErrorReporter implements ErrorReporter {
  public report(error: Error, context?: CaptureContext): void {
    securityEventCore.boundaryCatch(context?.surface ?? 'app');
    observabilityCore.captureError(error, context);
  }
}

const boundaryErrorReporter = new BoundaryErrorReporter();

export default boundaryErrorReporter;
