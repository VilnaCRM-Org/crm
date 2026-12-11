import { boundaryErrorReporter } from '@vilnacrm/platform-module/error-reporting';
import type { ErrorReporter } from '@vilnacrm/platform-module/error-reporting';
import type { CaptureContext } from '@vilnacrm/platform-module/observability/types';

export class AuthErrorReporter implements ErrorReporter {
  public report(error: Error, context?: CaptureContext): void {
    boundaryErrorReporter.report(error, { ...context, surface: 'auth' });
  }
}

const authErrorReporter = new AuthErrorReporter();

export default authErrorReporter;
