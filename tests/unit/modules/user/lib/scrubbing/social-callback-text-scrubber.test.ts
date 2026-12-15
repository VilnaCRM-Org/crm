import SocialCallbackTextScrubber from '@/modules/user/lib/scrubbing/social-callback-text-scrubber';

describe('SocialCallbackTextScrubber', () => {
  const scrub = (value: string): string => new SocialCallbackTextScrubber().scrub(value);

  it.each([
    ['a callback query', '/cb?code=c-1&state=s-1', '/cb?code=[redacted]&state=[redacted]'],
    ['a value at the start', 'state=s-1', 'state=[redacted]'],
    ['a value after whitespace', 'saw code=c-1 then', 'saw code=[redacted] then'],
    ['a fragment after the value', '/cb?code=c-1#top', '/cb?code=[redacted]#top'],
    ['upper-case keys', '/cb?CODE=c-1&STATE=s-1', '/cb?CODE=[redacted]&STATE=[redacted]'],
    [
      'a percent-encoded callback',
      'next=%2Fcb%3Fcode%3Dc-1%26state%3Ds-1%23x',
      'next=%2Fcb%3Fcode%3D[redacted]%26state%3D[redacted]%23x',
    ],
    ['a lower-case percent-encoded key', '%3fcode%3dc-1', '%3fcode%3d[redacted]'],
    [
      'an encoded first letter',
      '/cb?%63ode=c-1&%73tate=s-1',
      '/cb?code=[redacted]&state=[redacted]',
    ],
    [
      'fully encoded names',
      '/cb?%63%6f%64%65=c-1&%73%74%61%74%65=s-1',
      '/cb?code=[redacted]&state=[redacted]',
    ],
    [
      'fully encoded upper-case names',
      '/cb?%43%4F%44%45=c-1&%53%54%41%54%45=s-1',
      '/cb?CODE=[redacted]&STATE=[redacted]',
    ],
    ['a doubly encoded name', '%3F%2563ode%3Dc-1', '%3Fcode%3D[redacted]'],
  ])('redacts %s', (_label, input, expected) => {
    expect(scrub(input)).toBe(expected);
  });

  it.each([
    ['an error_code value', '/x?error_code=state_expired'],
    ['a key that only ends in code', 'zipcode=12345'],
    ['a key that only ends in state', '/x?restate=1'],
    ['an encoded key that only ends in code', '%3Fpostcode%3D1'],
    ['text with no callback value', 'nothing to see'],
    ['an encoded name that is neither', '/x?%6eame=1%41'],
    ['an encoded separator', '/x?name%3Dcode%40a'],
  ])('keeps %s', (_label, input) => {
    expect(scrub(input)).toBe(input);
  });

  const RELAY = '/auth/social-link';
  const ENCODED_RELAY = '%2Fauth%2Fsocial-link';
  const relayRedactions: Readonly<
    Record<string, { readonly input: string; readonly expected: string }>
  > = {
    'a relay query': {
      input: `${RELAY}?social_link=linked&provider=google`,
      expected: `${RELAY}?social_link=[redacted]&provider=[redacted]`,
    },
    'a relay query with the provider first': {
      input: `${RELAY}?provider=github&social_link=provider_already_linked`,
      expected: `${RELAY}?provider=[redacted]&social_link=[redacted]`,
    },
    'a full relay URL': {
      input: `https://crm.example${RELAY}?social_link=linked&provider=google#top`,
      expected: `https://crm.example${RELAY}?social_link=[redacted]&provider=[redacted]#top`,
    },
    'a relay value ended by whitespace': {
      input: `saw ${RELAY}?provider=google then`,
      expected: `saw ${RELAY}?provider=[redacted] then`,
    },
    'upper-case relay keys': {
      input: `${RELAY}?SOCIAL_LINK=linked&PROVIDER=google`,
      expected: `${RELAY}?SOCIAL_LINK=[redacted]&PROVIDER=[redacted]`,
    },
    'a percent-encoded relay': {
      input: `next=${ENCODED_RELAY}%3Fsocial_link%3Dlinked%26provider%3Dgoogle%23x`,
      expected: `next=${ENCODED_RELAY}%3Fsocial_link%3D[redacted]%26provider%3D[redacted]%23x`,
    },
    'a lower-case percent-encoded relay': {
      input: '%2fauth%2fsocial-link%3fprovider%3dgithub%26social_link%3dlinked',
      expected: '%2fauth%2fsocial-link%3fprovider%3d[redacted]%26social_link%3d[redacted]',
    },
    'an encoded relay value ended by whitespace': {
      input: `${ENCODED_RELAY}%3Fprovider%3Dgoogle then`,
      expected: `${ENCODED_RELAY}%3Fprovider%3D[redacted] then`,
    },
    'a raw relay path with an encoded query': {
      input: `${RELAY}%3Fprovider%3Dgoogle%26social_link%3Dlinked`,
      expected: `${RELAY}%3Fprovider%3D[redacted]%26social_link%3D[redacted]`,
    },
    'an encoded relay path with a raw query': {
      input: `${ENCODED_RELAY}?provider=google&social_link=linked`,
      expected: `${ENCODED_RELAY}?provider=[redacted]&social_link=[redacted]`,
    },
    'a relay path with one slash encoded': {
      input: '/auth%2fsocial-link?provider=google',
      expected: '/auth%2fsocial-link?provider=[redacted]',
    },
    'an encoded relay path with an encoded question mark and raw keys': {
      input: `${ENCODED_RELAY}%3Fprovider=google&social_link=linked`,
      expected: `${ENCODED_RELAY}%3Fprovider=[redacted]&social_link=[redacted]`,
    },
    'a raw relay query with an encoded value separator': {
      input: `${RELAY}?social_link%3Dlinked%26provider%3Dgoogle`,
      expected: `${RELAY}?social_link%3D[redacted]%26provider%3D[redacted]`,
    },
    'encoded relay key letters': {
      input: `${RELAY}?%73ocial_link=linked&%70rovider=google`,
      expected: `${RELAY}?social_link=[redacted]&provider=[redacted]`,
    },
  };

  it.each(Object.entries(relayRedactions))('redacts %s', (_label, { input, expected }) => {
    expect(scrub(input)).toBe(expected);
  });

  it.each([
    ['a provider outside the relay route', '/settings?provider=google'],
    ['a relay key across whitespace', '/auth/social-link?x=1 then&provider=google'],
    ['an encoded provider outside the relay route', '%2Fsettings%3Fprovider%3Dgoogle'],
    [
      'an encoded relay key across whitespace',
      '%2Fauth%2Fsocial-link%3Fx%3D1 %26provider%3Dgoogle',
    ],
    ['a key that only ends in provider', '/auth/social-link?oauth_provider=google'],
    ['a mixed relay key that only ends in provider', `${RELAY}%3Foauth_provider%3Dgoogle`],
    ['a mixed relay route with a longer name', `${ENCODED_RELAY}s?provider=google`],
    ['a mixed relay key across whitespace', `${ENCODED_RELAY}?x=1 then&provider=google`],
    ['a mixed provider outside the relay route', '/settings%3Fprovider%3Dgoogle'],
  ])('keeps %s', (_label, input) => {
    expect(scrub(input)).toBe(input);
  });
});
