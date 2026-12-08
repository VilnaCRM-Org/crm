import 'reflect-metadata';

import { ApolloError } from '@apollo/client';

import type { LinkFailure } from '@vilnacrm/crm-platform/observability/types';
import UnseenFailureReporter from '@vilnacrm/crm-platform/observability/unseen-failure-reporter';
import type { ObservabilityService } from '@vilnacrm/crm-platform/types/observability';

const setUp = (): { reporter: UnseenFailureReporter; captureError: jest.Mock } => {
  const captureError = jest.fn();
  const observability = { captureError } as unknown as ObservabilityService;
  return { reporter: new UnseenFailureReporter(observability), captureError };
};

const context = { source: 'settings:profile', stage: 'read' };

describe('UnseenFailureReporter with a real ApolloError (issue #419, RP-29)', () => {
  it('reads an ApolloError through the LinkFailure shape', () => {
    const failure: LinkFailure = new ApolloError({ networkError: new TypeError('offline') });

    expect(failure.networkError).toBeInstanceOf(TypeError);
    expect(failure.graphQLErrors?.length).toBe(0);
  });

  it.each([
    [
      'an Apollo error carrying a network error',
      new ApolloError({ networkError: new TypeError('Failed to fetch') }),
    ],
    [
      'an Apollo error carrying a GraphQL error',
      new ApolloError({ graphQLErrors: [{ message: 'Boom' }] }),
    ],
  ])('leaves %s to the Apollo link, which already reported it', (_label, caught) => {
    const { reporter, captureError } = setUp();

    reporter.report(caught, context);

    expect(captureError).not.toHaveBeenCalled();
  });

  it('captures an Apollo error carrying neither once, because the link never saw it', () => {
    const { reporter, captureError } = setUp();
    const caught = new ApolloError({ graphQLErrors: [] });

    reporter.report(caught, context);

    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledWith(caught, context);
  });
});
