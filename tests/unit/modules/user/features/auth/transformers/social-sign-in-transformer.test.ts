import 'reflect-metadata';

import type SocialSignInTransformer from '@auth/transformers/social-sign-in-transformer';
import { buildToken, buildUserId } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { HttpError } from '@vilnacrm/platform-module/https-client/http-error';

// The error-code table is a module-level literal, so the transformer is loaded inside each test.
let transformer: SocialSignInTransformer;
const live = (): AbortSignal => new AbortController().signal;

const answered = (status: number, body?: unknown): HttpError =>
  new HttpError({
    status,
    message: 'refused',
    cause: { body: body === undefined ? undefined : JSON.stringify(body) },
  });

const coded = (errorCode: unknown, status = 422): HttpError =>
  answered(status, { type: `/errors/${status}`, status, error_code: errorCode });

describe('SocialSignInTransformer', () => {
  beforeEach(async () => {
    transformer = await loadIsolated(async () => {
      const { default: Transformer } =
        await import('@auth/transformers/social-sign-in-transformer');
      return new Transformer();
    });
  });

  it('turns a start URL into the redirect it asks for', () => {
    const authorizationUrl = 'https://api.example/api/auth/social/github';

    expect(transformer.toStart(authorizationUrl)).toEqual({ kind: 'redirect', authorizationUrl });
  });

  it('reads a direct sign-in body as a completion with both tokens', () => {
    const accessToken = buildToken();
    const refreshToken = buildToken();

    expect(
      transformer.toCompletion({
        '2fa_enabled': false,
        access_token: accessToken,
        refresh_token: refreshToken,
      })
    ).toEqual({ twoFactorEnabled: false, accessToken, refreshToken });
  });

  it('reads a pending two-factor body as a completion with its session', () => {
    const pendingSessionId = buildUserId();

    expect(
      transformer.toCompletion({ '2fa_enabled': true, pending_session_id: pendingSessionId })
    ).toEqual({ twoFactorEnabled: true, pendingSessionId });
  });

  it('refuses an answer without a body', () => {
    expect(() => transformer.toCompletion(undefined)).toThrow(
      new TypeError('The social sign-in callback answered no body.')
    );
  });

  it('reports a direct sign-in without exposing the tokens', () => {
    expect(
      transformer.toOutcome({
        twoFactorEnabled: false,
        accessToken: buildToken(),
        refreshToken: buildToken(),
      })
    ).toEqual({ kind: 'signed-in' });
  });

  it('carries the pending session of a 2FA account', () => {
    const pendingSessionId = buildUserId();

    expect(transformer.toOutcome({ twoFactorEnabled: true, pendingSessionId })).toEqual({
      kind: 'two-factor',
      pendingSessionId,
    });
  });

  it.each([
    [200, 'unknown'],
    [399, 'unknown'],
    [400, 'validation'],
    [401, 'authentication'],
    [403, 'authentication'],
    [409, 'conflict'],
    [422, 'validation'],
    [429, 'validation'],
    [499, 'validation'],
    [500, 'server'],
    [503, 'server'],
  ])('signals a %s answer as a %s failure with its status', (status, kind) => {
    expect(transformer.signalOf(answered(status))).toEqual({ kind, status });
  });

  it('signals an answer that never came as a network failure', () => {
    expect(
      transformer.signalOf(new HttpError({ status: 0, message: 'Request timed out' }))
    ).toEqual({ kind: 'network', status: 0 });
  });

  it.each([
    ['a plain Error', new Error('zod')],
    ['an HttpError look-alike with another name', { name: 'Error', status: 503 }],
    ['an HttpError look-alike with a text status', { name: 'HttpError', status: '503' }],
    ['nothing', null],
  ])('signals %s as unknown', (_label, error) => {
    expect(transformer.signalOf(error)).toEqual({ kind: 'unknown', status: undefined });
  });

  it('reports an aborted relay as aborted, whatever the error', () => {
    const controller = new AbortController();
    controller.abort();

    expect(transformer.fromFailure(coded('invalid_state'), controller.signal)).toEqual({
      kind: 'aborted',
    });
  });

  it.each([
    ['missing_oauth_parameters', 'missing_parameters'],
    ['provider_mismatch', 'provider_mismatch'],
    ['unsupported_provider', 'unsupported_provider'],
    ['duplicate_email', 'duplicate_email'],
    ['social_identity_unlinked', 'identity_unlinked'],
    ['invalid_state', 'expired'],
    ['state_expired', 'expired'],
    ['provider_email_unavailable', 'email_unavailable'],
    ['unverified_provider_email', 'email_unverified'],
    ['provider_unavailable', 'unavailable'],
    ['something_new', 'generic'],
  ])('maps the problem error_code %s to %s', (code, kind) => {
    expect(transformer.fromFailure(coded(code), live())).toEqual({ kind: 'failed', error: kind });
  });

  it.each([
    ['a dropped connection', new HttpError({ status: 0, message: 'Failed to fetch' })],
    ['an HTTP 500 answer', answered(500)],
    ['a 503 provider_unavailable problem', coded('provider_unavailable', 503)],
    ['a 503 with a client-side code', coded('duplicate_email', 503)],
    ['an HTTP 599 answer', answered(599)],
  ])('maps %s to unavailable', (_label, error) => {
    expect(transformer.fromFailure(error, live())).toEqual({
      kind: 'failed',
      error: 'unavailable',
    });
  });

  it.each([
    ['an HTTP 499 problem without a code', answered(499, { status: 499 })],
    ['a 429 answer', answered(429)],
    ['a body that is not JSON', new HttpError({ status: 400, message: 'x', cause: { body: '<' } })],
    ['a non-string error code', coded(42)],
    ['an HttpError without a cause', new HttpError({ status: 409, message: 'x' })],
    ['a plain Error', new Error('parse failed')],
    ['an unanswered body', new TypeError('The social sign-in callback answered no body.')],
    ['nothing thrown at all', undefined],
  ])('maps %s to generic', (_label, error) => {
    expect(transformer.fromFailure(error, live())).toEqual({ kind: 'failed', error: 'generic' });
  });
});
