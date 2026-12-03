export interface ProfileDetailsChange {
  readonly kind: 'update';
  readonly id: string;
  readonly fullName?: string | undefined;
  readonly email?: string | undefined;
  readonly currentPassword?: undefined;
  readonly newPassword?: undefined;
  readonly twoFactorCode?: string | undefined;
}

export interface ProfilePasswordChange {
  readonly kind: 'update';
  readonly id: string;
  readonly fullName?: string | undefined;
  readonly email?: string | undefined;
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly twoFactorCode?: string | undefined;
}

export type ProfileUpdateChange = ProfileDetailsChange | ProfilePasswordChange;

export interface FirstPasswordChange {
  readonly kind: 'set_password';
  readonly id: string;
  readonly newPassword: string;
  readonly twoFactorCode?: string | undefined;
}

export type ProfileChange = ProfileUpdateChange | FirstPasswordChange;
