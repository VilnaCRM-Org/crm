export interface ProfileUpdateChange {
  readonly kind: 'update';
  readonly id: string;
  readonly fullName?: string | undefined;
  readonly email?: string | undefined;
  readonly currentPassword?: string | undefined;
  readonly newPassword?: string | undefined;
  readonly twoFactorCode?: string | undefined;
}

export interface FirstPasswordChange {
  readonly kind: 'set_password';
  readonly id: string;
  readonly newPassword: string;
  readonly twoFactorCode?: string | undefined;
}

export type ProfileChange = ProfileUpdateChange | FirstPasswordChange;
