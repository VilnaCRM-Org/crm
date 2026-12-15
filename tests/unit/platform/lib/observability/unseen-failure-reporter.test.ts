import 'reflect-metadata';

import UnseenFailureReporter from '@/platform/lib/observability/unseen-failure-reporter';
import type { ObservabilityService } from '@/platform/types/observability/observability';

const setUp = (): { reporter: UnseenFailureReporter; captureError: jest.Mock } => {
  const captureError = jest.fn();
  const observability = { captureError } as unknown as ObservabilityService;
  return { reporter: new UnseenFailureReporter(observability), captureError };
};

const context = { source: 'settings:profile', stage: 'read' };

describe('UnseenFailureReporter', () => {
  it.each([
    [
      'a link failure carrying a network error',
      { networkError: new TypeError('Failed to fetch'), graphQLErrors: [] },
    ],
    [
      'a link failure carrying a GraphQL error',
      { networkError: null, graphQLErrors: [{ message: 'Boom' }] },
    ],
    [
      'an Error carrying both',
      Object.assign(new Error('both'), {
        networkError: new Error('offline'),
        graphQLErrors: [{ message: 'Boom' }],
      }),
    ],
    ['a plain object with a network error', { networkError: new Error('offline') }],
    ['a plain object with GraphQL errors', { graphQLErrors: [{ message: 'Boom' }] }],
    [
      'an Error whose GraphQL errors only carry a length',
      Object.assign(new Error('odd'), { graphQLErrors: { length: 1 } }),
    ],
  ])('leaves %s to the Apollo link, which already reported it', (_label, caught) => {
    const { reporter, captureError } = setUp();

    reporter.report(caught, context);

    expect(captureError).not.toHaveBeenCalled();
  });

  it.each([
    ['a link failure carrying neither', { networkError: null, graphQLErrors: [] }],
    ['a programming error', new TypeError('Cannot read properties of undefined')],
    ['a string', 'boom'],
    ['null', null],
    ['undefined', undefined],
  ])('captures %s once, because the link never saw it', (_label, caught) => {
    const { reporter, captureError } = setUp();

    reporter.report(caught, context);

    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledWith(caught, context);
  });
});
