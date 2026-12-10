import type DeadlineFetch from '@vilnacrm/platform-module/https-client/deadline-fetch-adapter';
import type * as Correlation from '@vilnacrm/platform-module/observability/correlation-id-provider';
import type * as SessionIds from '@vilnacrm/platform-module/observability/session-correlation';
import type { ObservabilityService } from '@vilnacrm/platform-module/observability/types';

export interface ApolloLinkDeps {
  readonly observability: ObservabilityService;
  readonly correlationIds: Correlation.CorrelationIdProvider;
  readonly sessionCorrelation: SessionIds.SessionCorrelation;
  readonly deadlineFetch: DeadlineFetch;
}
