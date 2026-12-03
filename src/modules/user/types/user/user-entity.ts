export interface UserEntity {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly confirmed: boolean;
  readonly twoFactorEnabled: boolean | null;
  readonly hasPassword: boolean | null;
  readonly pendingEmail: string | null;
  readonly avatarUrl: string | null;
}
