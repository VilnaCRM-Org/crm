import type { SentryEvent } from '@/platform/types/observability/sentry';
import { buildEmail, buildResetToken, buildToken } from '@tests/builders';

import { buildUserPiiScrubber } from './user-scrubbers';

describe('PiiScrubber with both user module scrubbers registered (#419, Story 2.7 AC5)', () => {
  const scrubMessage = (message: string): unknown =>
    buildUserPiiScrubber().scrub({ message } as SentryEvent);
  const scrubUrl = (url: string): unknown =>
    buildUserPiiScrubber().scrub({ request: { url } } as SentryEvent);

  it('redacts the reset token query value of a request URL and keeps the rest', () => {
    expect(scrubUrl('https://app/password-reset?token=abc&x=1')).toEqual({
      request: { url: 'https://app/password-reset?token=[redacted]&x=1' },
    });
  });

  it.each([
    [
      'a fragment',
      'https://app/password-reset?token=abc#frag',
      'https://app/password-reset?token=[redacted]#frag',
    ],
    ['whitespace', 'see token=abc next', 'see token=[redacted] next'],
    ['the end of the string', 'token=abc', 'token=[redacted]'],
    ['upper case', 'TOKEN=abc&x=1', 'TOKEN=[redacted]&x=1'],
    [
      'a percent-encoded token',
      'next=%2Fpassword-reset%3Ftoken%3Dabc%26x%3D1',
      'next=%2Fpassword-reset%3Ftoken%3D[redacted]%26x%3D1',
    ],
  ])('redacts a reset token in a message ending at %s', (_name, input, expected) => {
    expect(scrubMessage(input)).toEqual({ message: expected });
  });

  it.each([
    ['a JSON token value', '{"token":"abc","x":1}', '{"token":"[redacted]","x":1}'],
    ['a JSON new password value', '{"newPassword":"Secret1"}', '{"newPassword":"[redacted]"}'],
    ['a JSON access token value', '{"access_token":"abc"}', '{"access_token":"[redacted]"}'],
    ['a hyphenated JSON token key', '{"x-reset-token":"abc"}', '{"x-reset-token":"[redacted]"}'],
    ['a JSON secret key', '{"secret_key":"abc"}', '{"secret_key":"[redacted]"}'],
  ])('redacts %s inside serialized text', (_name, input, expected) => {
    expect(scrubMessage(input)).toEqual({ message: expected });
  });

  it('keeps an empty JSON token value and unrelated JSON keys', () => {
    expect(scrubMessage('{"token":"","tokenless":1,"name":"abc"}')).toEqual({
      message: '{"token":"","tokenless":1,"name":"abc"}',
    });
  });

  it.each([
    ['a single space', 'Bearer abc.def-ghi'],
    ['a tab and a space', 'Bearer\t abc.def-ghi'],
    ['a newline and indentation', 'Bearer\n  abc.def-ghi'],
  ])('redacts a bearer credential introduced by %s', (_name, credential) => {
    expect(scrubMessage(`authorization ${credential} rejected`)).toEqual({
      message: 'authorization [redacted] rejected',
    });
  });

  it('leaves a bare bearer scheme with no credential untouched', () => {
    expect(scrubMessage('bearer  ')).toEqual({ message: 'bearer  ' });
  });

  it('redacts a plain free-text e-mail address and keeps the words around it', () => {
    const email = buildEmail();

    expect(scrubMessage(`contact ${email} now`)).toEqual({ message: 'contact [redacted] now' });
  });

  it('redacts a bearer JWT, an e-mail and a reset token that share one message', () => {
    const jwt = buildToken();
    const email = buildEmail();
    const resetToken = buildResetToken();

    expect(scrubMessage(`Bearer ${jwt} for ${email} at /reset?token=${resetToken}`)).toEqual({
      message: '[redacted] for [redacted] at /reset?token=[redacted]',
    });
  });

  it('redacts a reset token and a social callback code that share one URL', () => {
    expect(scrubMessage('/cb?token=t-1&code=c-1&state=s-1')).toEqual({
      message: '/cb?token=[redacted]&code=[redacted]&state=[redacted]',
    });
  });

  it('leaves a string without any sensitive fragment unchanged', () => {
    expect(scrubMessage('nothing to see here')).toEqual({ message: 'nothing to see here' });
  });
});
