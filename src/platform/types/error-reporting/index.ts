import type { CaptureContext } from '../observability/observability';

export interface ErrorReporter {
  report(error: Error, context?: CaptureContext): void;
}
