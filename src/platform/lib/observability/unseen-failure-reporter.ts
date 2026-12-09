import { inject, injectable } from 'tsyringe';

import type { LinkFailure } from '../../types/observability/link-failure';
import type { CaptureContext, ObservabilityService } from '../../types/observability/observability';

import OBSERVABILITY_TOKENS from './tokens';

@injectable()
export default class UnseenFailureReporter {
  constructor(
    @inject(OBSERVABILITY_TOKENS.ObservabilityService)
    private readonly observability: ObservabilityService
  ) {}

  public report(caught: unknown, context: CaptureContext): void {
    if (!this.reachedTheLink(caught)) {
      this.observability.captureError(caught, context);
    }
  }

  private reachedTheLink(caught: unknown): boolean {
    const { networkError, graphQLErrors } = (caught ?? {}) as LinkFailure;
    return Boolean(networkError) || (graphQLErrors?.length ?? 0) > 0;
  }
}
