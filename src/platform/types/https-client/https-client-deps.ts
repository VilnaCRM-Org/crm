import type RequestDeadlineFactory from '../../../lib/reliability/request-deadline-factory';
import type HttpRequestConfigBuilder from '../../https-client/http-request-config-builder';
import type HttpResponseProcessor from '../../https-client/http-response-processor';
import type RequestRetryService from '../../resilience/request-retry-service';

export interface HttpsClientDeps {
  readonly requestConfigBuilder: HttpRequestConfigBuilder;
  readonly responseProcessor: HttpResponseProcessor;
  readonly deadlines: RequestDeadlineFactory;
  readonly retries: RequestRetryService;
}
