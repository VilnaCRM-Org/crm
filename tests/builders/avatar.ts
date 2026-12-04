import { faker } from '@faker-js/faker';

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export function buildAvatarKey(): string {
  return `${faker.string.hexadecimal({ length: 32, casing: 'lower', prefix: '' })}.webp`;
}

export function buildAvatarUrl(origin = 'http://localhost:8080'): string {
  return `${origin}/api/avatars/${buildAvatarKey()}`;
}

export function buildAvatarFile(
  overrides: { readonly type?: string; readonly size?: number; readonly name?: string } = {}
): File {
  const size = overrides.size ?? faker.number.int({ min: 1, max: 4096 });
  const name = overrides.name ?? `${faker.system.fileName({ extensionCount: 0 })}.webp`;

  return new File([new Uint8Array(size)], name, { type: overrides.type ?? 'image/webp' });
}
