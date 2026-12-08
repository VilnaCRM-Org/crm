import { faker } from '@faker-js/faker';

interface PlatformCredentials {
  readonly email: string;
  readonly password: string;
}

export function buildToken(): string {
  return faker.internet.jwt();
}

export function buildEmail(): string {
  return faker.internet.email({ allowSpecialCharacters: false }).toLowerCase();
}

export function buildResetToken(): string {
  return faker.string.alphanumeric(32);
}

export function buildPassword(): string {
  const upper = faker.string.alpha({ length: 1, casing: 'upper' });
  const lower = faker.string.alpha({ length: 1, casing: 'lower' });
  const digit = faker.string.numeric({ length: 1 });
  const rest = faker.string.alphanumeric({ length: 13 });
  return faker.helpers.shuffle(`${upper}${lower}${digit}${rest}`.split('')).join('');
}

export function buildCredentials(
  overrides: Partial<PlatformCredentials> = {}
): PlatformCredentials {
  return { email: buildEmail(), password: buildPassword(), ...overrides };
}
