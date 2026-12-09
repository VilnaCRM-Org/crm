export class AccessTokenExpiryParser {
  public expiresAt(token: string): number | null {
    const [, payload] = token.split('.');
    try {
      const claims: unknown = JSON.parse(
        atob(String(payload).replace(/-/g, '+').replace(/_/g, '/'))
      );
      const exp: unknown = Reflect.get(Object(claims), 'exp');
      return typeof exp === 'number' ? exp * 1000 : null;
    } catch {
      return null;
    }
  }
}

const accessTokenExpiryParser = new AccessTokenExpiryParser();

export default accessTokenExpiryParser;
