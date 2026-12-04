export interface UserNode {
  readonly id: string;
  readonly email: string;
  readonly initials: string;
  readonly confirmed: boolean;
  readonly twoFactorEnabled: boolean | null;
  readonly hasPassword: boolean | null;
  readonly pendingEmail: string | null;
  readonly avatarUrl: string | null;
}
