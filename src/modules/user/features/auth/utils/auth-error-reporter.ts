import { boundaryErrorReporter } from '@vilnacrm/crm-platform/error-reporting';
import type { ErrorReporter } from '@vilnacrm/crm-platform/error-reporting';
import type { CaptureContext } from '@vilnacrm/crm-platform/types/observability';

export class AuthErrorReporter implements ErrorReporter {
  public report(error: Error, context?: CaptureContext): void {
    boundaryErrorReporter.report(error, { ...context, surface: 'auth' });
  }
}

const authErrorReporter = new AuthErrorReporter();

export default authErrorReporter;
