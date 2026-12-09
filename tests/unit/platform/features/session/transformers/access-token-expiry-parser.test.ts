import accessTokenExpiryParser, {
  AccessTokenExpiryParser,
} from '@/platform/features/session/transformers/access-token-expiry-parser';

import { buildAccessToken, buildToken } from '../../../utils/builders';

const base64Url = (value: string): string =>
  btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const jwt = (claims: string): string =>
  `${base64Url('{"alg":"RS256","typ":"JWT"}')}.${base64Url(claims)}.${base64Url('signature')}`;

describe('AccessTokenExpiryParser', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is exported as a ready instance of the class', () => {
    expect(accessTokenExpiryParser).toBeInstanceOf(AccessTokenExpiryParser);
  });

  it('reads the exp claim of a JWT as epoch milliseconds', () => {
    expect(accessTokenExpiryParser.expiresAt(jwt('{"iat":1700000000,"exp":1700000900}'))).toBe(
      1_700_000_900_000
    );
  });

  it('reads the exp claim of a builder token', () => {
    const token = buildToken();
    const payload = token.split('.')[1] ?? '';
    const claims: { exp: number } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));

    expect(accessTokenExpiryParser.expiresAt(token)).toBe(claims.exp * 1000);
  });

  it.each([[900], [60]])(
    'reads a session access token issued for %p seconds as expiring that far ahead',
    (seconds) => {
      jest.useFakeTimers({ now: Date.UTC(2026, 11, 3, 12, 0, 0, 750) });
      const token = buildAccessToken(seconds);

      expect(accessTokenExpiryParser.expiresAt(token)).toBe(
        Date.UTC(2026, 11, 3, 12, 0, 0) + seconds * 1000
      );
    }
  );

  it('issues session access tokens for the 900-second TTL by default', () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 11, 3, 12, 0, 0) });

    expect(accessTokenExpiryParser.expiresAt(buildAccessToken())).toBe(
      Date.UTC(2026, 11, 3, 12, 15, 0)
    );
  });

  it('decodes base64url characters that plain base64 spells differently', () => {
    const claims = '{"sub":"??>>","exp":1700000900,"n":"~~~"}';
    const token = jwt(claims);

    expect(token.split('.')[1]).toMatch(/[-_]/);
    expect(accessTokenExpiryParser.expiresAt(token)).toBe(1_700_000_900_000);
  });

  it.each([
    ['an opaque token with no payload segment', 'mock-access-token'],
    ['a payload that is not base64', 'header.%%%.signature'],
    ['a payload that is not JSON', `header.${base64Url('not json')}.signature`],
    ['claims without exp', jwt('{"iat":1700000000}')],
    ['a string exp', jwt('{"exp":"1700000900"}')],
    ['a JSON null payload', jwt('null')],
    ['a JSON number payload', jwt('42')],
  ])('answers null for %s', (_label, token) => {
    expect(accessTokenExpiryParser.expiresAt(token)).toBeNull();
  });
});
