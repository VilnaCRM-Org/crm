import { faker } from '@faker-js/faker';

import type {
  FirstPasswordChange,
  ProfileDetailsChange,
  ProfileFormValues,
  ProfilePasswordChange,
  UserNode,
} from '@/modules/user/features/settings/types/user-profile';
import type { UserEntity } from '@/modules/user/types/user/user-entity';

import { buildUserId } from './auth';
import { buildGraphqlUser } from './graphql';
import { buildEmail, buildFullName, buildPassword } from './primitives';

const ACCOUNT_DEFAULTS = {
  twoFactorEnabled: false,
  hasPassword: true,
  pendingEmail: null,
  avatarUrl: null,
} as const satisfies Pick<
  UserEntity,
  'twoFactorEnabled' | 'hasPassword' | 'pendingEmail' | 'avatarUrl'
>;

export function buildUserIri(): string {
  return `/api/users/${buildUserId()}`;
}

export function buildUserEntity(overrides: Partial<UserEntity> = {}): UserEntity {
  return {
    id: buildUserIri(),
    fullName: buildFullName(),
    email: buildEmail(),
    confirmed: faker.datatype.boolean(),
    ...ACCOUNT_DEFAULTS,
    ...overrides,
  };
}

export function buildUserNode(overrides: Partial<UserNode> = {}): UserNode {
  return {
    ...buildGraphqlUser({ id: buildUserIri(), confirmed: faker.datatype.boolean() }),
    ...ACCOUNT_DEFAULTS,
    ...overrides,
  };
}

export function buildUserEntityFromNode(node: UserNode): UserEntity {
  return {
    id: node.id,
    fullName: node.initials,
    email: node.email,
    confirmed: node.confirmed,
    twoFactorEnabled: node.twoFactorEnabled,
    hasPassword: node.hasPassword,
    pendingEmail: node.pendingEmail,
    avatarUrl: node.avatarUrl,
  };
}

export function buildProfileFormValues(
  overrides: Partial<ProfileFormValues> = {}
): ProfileFormValues {
  return {
    fullName: buildFullName(),
    email: buildEmail(),
    emailTwoFactorCode: '',
    currentPassword: buildPassword(),
    newPassword: buildPassword(),
    passwordTwoFactorCode: '',
    ...overrides,
  };
}

export function buildProfileChange(
  overrides: Partial<ProfileDetailsChange> = {}
): ProfileDetailsChange {
  return {
    kind: 'update',
    id: buildUserIri(),
    fullName: buildFullName(),
    ...overrides,
  };
}

export function buildPasswordChange(
  overrides: Partial<ProfilePasswordChange> = {}
): ProfilePasswordChange {
  return {
    kind: 'update',
    id: buildUserIri(),
    currentPassword: buildPassword(),
    newPassword: buildPassword(),
    ...overrides,
  };
}

export function buildFirstPasswordChange(
  overrides: Partial<FirstPasswordChange> = {}
): FirstPasswordChange {
  return {
    kind: 'set_password',
    id: buildUserIri(),
    newPassword: buildPassword(),
    ...overrides,
  };
}
