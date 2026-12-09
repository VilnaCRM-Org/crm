import type HttpRequestConfigBuilder from '../../lib/https-client/http-request-config-builder';
import type HttpResponseProcessor from '../../lib/https-client/http-response-processor';
import type RequestDeadlineFactory from '../../reliability/request-deadline-factory';
import type RequestRetryService from '../../resilience/request-retry-service';

export interface HttpsClientDeps {
  readonly requestConfigBuilder: HttpRequestConfigBuilder;
  readonly responseProcessor: HttpResponseProcessor;
  readonly deadlines: RequestDeadlineFactory;
  readonly retries: RequestRetryService;
}
