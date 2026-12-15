import type { SignInDto, SignUpDto } from '@/modules/user';

import { buildEmail, buildFullName, buildPassword } from './primitives';

export function buildUser(overrides: Partial<SignUpDto> = {}): SignUpDto {
  return {
    fullName: buildFullName(),
    email: buildEmail(),
    password: buildPassword(),
    ...overrides,
  };
}

export function buildCredentials(overrides: Partial<SignInDto> = {}): SignInDto {
  return {
    email: buildEmail(),
    password: buildPassword(),
    ...overrides,
  };
}
