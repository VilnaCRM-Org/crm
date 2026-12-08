import type DeadlineFetchAdapter from '@vilnacrm/crm-platform/https-client/deadline-fetch-adapter';
import type * as Correlation from '@vilnacrm/crm-platform/observability/correlation-id-provider';
import type { SessionCorrelation } from '@vilnacrm/crm-platform/observability/session-correlation';
import type { ObservabilityService } from '@vilnacrm/crm-platform/types/observability';

export interface ApolloLinkDeps {
  readonly observability: ObservabilityService;
  readonly correlationIds: Correlation.CorrelationIdProvider;
  readonly sessionCorrelation: SessionCorrelation;
  readonly deadlineFetch: DeadlineFetchAdapter;
}
