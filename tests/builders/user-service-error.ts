import { faker } from '@faker-js/faker';

export interface UserServiceViolationData {
  readonly path: string;
  readonly message: string;
  readonly code?: string;
}

export interface UserServiceErrorData {
  readonly message: string;
  readonly extensions: Readonly<Record<string, unknown>>;
}

export const TAKEN_EMAIL_CODE = 'EMAIL_ALREADY_REGISTERED';

export function buildViolation(
  path: string,
  overrides: Partial<UserServiceViolationData> = {}
): UserServiceViolationData {
  return { path, message: faker.lorem.sentence(), ...overrides };
}

export function buildValidationError(
  violations: readonly UserServiceViolationData[]
): UserServiceErrorData {
  return {
    message: violations.map(({ path, message }) => `${path}: ${message}`).join('\n'),
    extensions: { code: 'VALIDATION_FAILED', status: 422, violations },
  };
}

export function buildCodedError(
  code: string,
  status: number,
  message: string = faker.lorem.sentence()
): UserServiceErrorData {
  return { message, extensions: { code, status } };
}
