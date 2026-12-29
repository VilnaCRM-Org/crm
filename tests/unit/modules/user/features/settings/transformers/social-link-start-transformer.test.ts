import 'reflect-metadata';

import type { SocialLinkStartTransformer } from '@/modules/user/features/settings/transformers';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';
import type { HttpError as HttpErrorClass } from '@/services/https-client/http-error';
import loadIsolated from '@tests/unit/utils/isolated-module';

const failureOf = (reason: UserServiceFailure['reason']): UserServiceFailure => ({
  reason,
  status: null,
  violations: { items: [], complete: true },
});

const errors = { normalize: jest.fn((): UserServiceFailure => failureOf('unknown')) };

interface Isolated {
  readonly transformer: SocialLinkStartTransformer;
  readonly HttpError: typeof HttpErrorClass;
}

const isolated = (): Promise<Isolated> =>
  loadIsolated(async () => {
    const { SocialLinkStartTransformer: Transformer } =
      await import('@/modules/user/features/settings/transformers');
    const { HttpError } = await import('@/services/https-client/http-error');
    return {
      transformer: new Transformer(errors as unknown as UserServiceErrorTransformer),
      HttpError,
    };
  });

let HttpError: typeof HttpErrorClass;

const problem = (status: number, body?: unknown): HttpErrorClass =>
  new HttpError({
    status,
    message: `${status}`,
    cause: {
      url: 'https://api.example/link',
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  });

const { signal } = new AbortController();

describe('SocialLinkStartTransformer', () => {
  let transformer: SocialLinkStartTransformer;

  beforeEach(async () => {
    errors.normalize.mockClear();
    ({ transformer, HttpError } = await isolated());
  });

  it('starts at the authorization URL user-service answered with', () => {
    expect(transformer.toStart({ authorization_url: 'https://provider.example/a' })).toEqual({
      kind: 'started',
      authorizationUrl: 'https://provider.example/a',
    });
  });

  it('answers a start without a body as a generic failure', () => {
    expect(transformer.toStart(undefined)).toEqual({ kind: 'failed', reason: 'generic' });
  });

  it('reads a linked return as a change', () => {
    expect(transformer.toReturned('linked')).toEqual({ kind: 'changed' });
  });

  it.each([
    ['cancelled', 'cancelled'],
    ['link_session_ended', 'expired'],
    ['provider_already_linked', 'provider_linked'],
    ['provider_account_already_linked', 'already_linked'],
    ['provider_unavailable', 'unavailable'],
    ['unverified_provider_email', 'generic'],
    ['LINKED', 'generic'],
    ['', 'generic'],
    ['constructor', 'generic'],
    [null, 'generic'],
  ])('reads the return %s as %s', (result, reason) => {
    expect(transformer.toReturned(result)).toEqual({ kind: 'failed', reason });
  });

  it('shows nothing for an aborted start and asks the shared normalizer with its signal', () => {
    const caught = new Error('aborted');
    errors.normalize.mockReturnValueOnce(failureOf('aborted'));

    expect(transformer.toFailure(caught, signal)).toEqual({ kind: 'aborted' });
    expect(errors.normalize.mock.calls).toEqual([[caught, signal]]);
  });

  it.each([
    ['provider already linked', 409, { error_code: 'provider_already_linked' }, 'provider_linked'],
    ['another conflict', 409, { error_code: 'other' }, 'generic'],
    ['an old sign-in', 403, { detail: 'Re-authentication required.' }, 'reauthenticate'],
    ['a forbidden start without a body', 403, undefined, 'reauthenticate'],
    ['a missing second factor', 403, { detail: 'Two-factor code required.' }, 'two_factor'],
    ['a wrong second factor', 401, { detail: 'Invalid two-factor code.' }, 'two_factor'],
    [
      'a 401 the provider ends the session for',
      401,
      { detail: 'Authentication required.' },
      'generic',
    ],
    [
      'a coded detail',
      403,
      { error_code: 'x', detail: 'Two-factor code required.' },
      'reauthenticate',
    ],
    [
      'a gateway refusal of a caller without a role',
      403,
      { type: '/problems/permission_missing', detail: 'The caller may not do this.' },
      'forbidden',
    ],
    ['a refusal of the role by user-service', 403, { detail: 'Access Denied.' }, 'forbidden'],
    ['another gateway refusal', 403, { type: '/problems/csrf_rejected' }, 'reauthenticate'],
    ['an unreachable service', 0, undefined, 'unavailable'],
    ['the rate limit', 429, { detail: 'Rate limit exceeded.' }, 'unavailable'],
    ['a server failure', 500, undefined, 'unavailable'],
    ['a gateway failure', 503, { error_code: 'provider_already_linked' }, 'unavailable'],
    ['an unsupported provider', 400, { error_code: 'unsupported_provider' }, 'generic'],
    ['a body that is not a problem', 409, ['provider_already_linked'], 'generic'],
    ['a malformed answer', 200, undefined, 'generic'],
    ['a status just under the server range', 499, undefined, 'generic'],
  ])('reads %s as %s', (_name, status, body, reason) => {
    expect(transformer.toFailure(problem(status, body), signal)).toEqual({
      kind: 'failed',
      reason,
    });
  });

  it.each([
    ['an expired bearer token', 401, { detail: 'Authentication required.' }, true],
    ['a 401 without a body', 401, undefined, true],
    ['a coded 401', 401, { error_code: 'x', detail: 'Invalid two-factor code.' }, true],
    ['a wrong second factor', 401, { detail: 'Invalid two-factor code.' }, false],
    ['a missing second factor', 403, { detail: 'Two-factor code required.' }, false],
    ['an old sign-in', 403, { detail: 'Re-authentication required.' }, false],
    ['a server failure', 500, undefined, false],
  ])('says whether %s ends the session', (_name, status, body, ends) => {
    expect(transformer.endsSession(problem(status, body))).toBe(ends);
  });

  it.each([
    ['an error that is not an HTTP failure', { name: 'Error', status: 401 }],
    ['an error without a name', { status: 401 }],
    ['a plain error', new Error('boom')],
    ['nothing', undefined],
  ])('does not end the session for %s', (_name, error) => {
    expect(transformer.endsSession(error)).toBe(false);
  });

  it.each([
    ['a body that is not JSON', 'not json'],
    ['a body of the wrong shape', JSON.stringify({ detail: 7 })],
    ['no cause at all', null],
  ])('reads a status alone when the problem has %s', (_name, body) => {
    const error = new HttpError({
      status: 403,
      message: '403',
      cause: body === null ? undefined : { body },
    });

    expect(transformer.toFailure(error, signal)).toEqual({
      kind: 'failed',
      reason: 'reauthenticate',
    });
  });

  it.each([
    ['an error that is not an HTTP failure', { name: 'Error', status: 403 }],
    ['an error without a name', { status: 403 }],
  ])('reads %s as generic', (_name, error) => {
    expect(transformer.toFailure(error, signal)).toEqual({ kind: 'failed', reason: 'generic' });
  });

  it('reads any HTTP failure by its status, whatever module it came from', () => {
    const error = { name: 'HttpError', status: 429, cause: undefined };

    expect(transformer.toFailure(error, signal)).toEqual({
      kind: 'failed',
      reason: 'unavailable',
    });
  });

  it.each([new Error('boom'), undefined, 'text'])(
    'reads the non-HTTP error %s as generic',
    (error) => {
      expect(transformer.toFailure(error, signal)).toEqual({ kind: 'failed', reason: 'generic' });
    }
  );
});
