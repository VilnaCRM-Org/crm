import type HttpRequestConfigBuilder from '../../lib/https-client/http-request-config-builder';
import type HttpResponseProcessor from '../../lib/https-client/http-response-processor';
import type RequestRetryService from '../../lib/resilience/request-retry-service';
import type RequestDeadlineFactory from '../../reliability/request-deadline-factory';

export interface HttpsClientDeps {
  readonly requestConfigBuilder: HttpRequestConfigBuilder;
  readonly responseProcessor: HttpResponseProcessor;
  readonly deadlines: RequestDeadlineFactory;
  readonly retries: RequestRetryService;
}
