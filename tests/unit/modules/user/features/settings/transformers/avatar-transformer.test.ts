import 'reflect-metadata';

import type { AvatarTransformer } from '@/modules/user/features/settings/transformers';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';
import { buildAvatarUrl, buildUserIri } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import type { HttpError as HttpErrorCtor } from '@vilnacrm/platform-module/https-client/http-error';

const failureOf = (reason: UserServiceFailure['reason']): UserServiceFailure => ({
  reason,
  status: null,
  violations: { items: [], complete: true },
});

const errors = { normalize: jest.fn((): UserServiceFailure => failureOf('unknown')) };

interface Isolated {
  readonly transformer: AvatarTransformer;
  readonly HttpError: typeof HttpErrorCtor;
}

const isolated = (): Promise<Isolated> =>
  loadIsolated(async () => {
    const { AvatarTransformer: Transformer } =
      await import('@/modules/user/features/settings/transformers');
    const { HttpError } = await import('@vilnacrm/platform-module/https-client/http-error');
    return {
      transformer: new Transformer(errors as unknown as UserServiceErrorTransformer),
      HttpError,
    };
  });

const { signal } = new AbortController();

describe('AvatarTransformer', () => {
  let transformer: AvatarTransformer;
  let HttpError: typeof HttpErrorCtor;

  beforeEach(async () => {
    errors.normalize.mockClear();
    ({ transformer, HttpError } = await isolated());
  });

  it('reads an upload answer as a change to the stored URL', () => {
    const avatarUrl = buildAvatarUrl();

    expect(transformer.toUploaded({ avatarUrl })).toEqual({ kind: 'changed', avatarUrl });
    expect(transformer.toUploaded({ avatarUrl: null })).toEqual({
      kind: 'changed',
      avatarUrl: null,
    });
  });

  it('rejects an upload answer without a body', () => {
    expect(transformer.toUploaded(undefined)).toEqual({ kind: 'failed', reason: 'rejected' });
  });

  it('reads a removal as a change to the URL user-service answered with', () => {
    const user = { __typename: 'User' as const, id: buildUserIri(), avatarUrl: null };

    expect(transformer.toRemoved({ removeAvatarUser: { user } })).toEqual({
      kind: 'changed',
      avatarUrl: null,
    });
  });

  it.each([
    ['no data', null],
    ['no payload', { removeAvatarUser: null }],
    ['no user', { removeAvatarUser: { user: null } }],
    ['a malformed URL', { removeAvatarUser: { user: { id: 'x', avatarUrl: 3 } } }],
  ])('rejects a removal answer with %s', (_name, data) => {
    expect(transformer.toRemoved(data as never)).toEqual({ kind: 'failed', reason: 'rejected' });
  });

  it.each([
    [0, 'transient'],
    [401, 'session_ended'],
    [413, 'too_large'],
    [422, 'invalid'],
    [429, 'rate_limited'],
    [503, 'unavailable'],
    [500, 'transient'],
    [502, 'transient'],
    [499, 'rejected'],
    [400, 'rejected'],
    [403, 'rejected'],
    [404, 'rejected'],
    [415, 'rejected'],
  ])('maps an upload HTTP %i to %s', (status, reason) => {
    const caught = new HttpError({ status, message: `${status}` });

    expect(transformer.toUploadFailure(caught)).toEqual({ kind: 'failed', reason });
  });

  it.each([
    ['a TypeError', new TypeError('Failed to fetch')],
    ['a non-error value', 'boom'],
    ['nothing', undefined],
  ])('treats %s on upload as a transient failure', (_name, caught) => {
    expect(transformer.toUploadFailure(caught)).toEqual({ kind: 'failed', reason: 'transient' });
  });

  it.each([
    ['unauthenticated', 'session_ended'],
    ['rate_limited', 'rate_limited'],
    ['network', 'transient'],
    ['server', 'transient'],
    ['aborted', 'transient'],
    ['unknown', 'rejected'],
    ['access_denied', 'rejected'],
  ] as const)('maps a removal failure normalized as %s to %s', (normalized, reason) => {
    const caught = new Error('remove failed');
    errors.normalize.mockReturnValueOnce(failureOf(normalized));

    expect(transformer.toRemoveFailure(caught, signal)).toEqual({ kind: 'failed', reason });
    expect(errors.normalize).toHaveBeenCalledWith(caught, signal);
  });
});
