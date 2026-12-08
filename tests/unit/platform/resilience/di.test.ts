import 'reflect-metadata';

import { container } from 'tsyringe';

import resilienceRegistrar from '@/platform/resilience/di';
import ExponentialBackoffStrategy from '@/platform/resilience/exponential-backoff-strategy';
import RequestRetryService from '@/platform/resilience/request-retry-service';
import RESILIENCE_TOKENS from '@/platform/resilience/tokens';
import TransientErrorDetector from '@/platform/resilience/transient-error-detector';

describe('resilience registrar', () => {
  const scope = container.createChildContainer();

  beforeAll(() => {
    resilienceRegistrar.register(scope);
  });

  it.each([
    [RESILIENCE_TOKENS.BackoffStrategy, ExponentialBackoffStrategy],
    [RESILIENCE_TOKENS.TransientErrorDetector, TransientErrorDetector],
    [RESILIENCE_TOKENS.RequestRetryService, RequestRetryService],
  ])('registers %s as a singleton', (token, Class) => {
    const first = scope.resolve(token);

    expect(first).toBeInstanceOf(Class);
    expect(scope.resolve(token)).toBe(first);
  });
});
