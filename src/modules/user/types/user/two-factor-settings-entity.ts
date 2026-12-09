import type { TwoFactorStatus } from '@/modules/user/types/two-factor/two-factor-status';

export interface RecoveryCode {
  readonly value: string;
}

export interface RecoveryCodeSet {
  readonly items: readonly RecoveryCode[];
}

export interface TwoFactorSettingsEntity {
  readonly status: TwoFactorStatus;
  readonly otpauthUri: string | null;
  readonly secret: string | null;
  readonly recoveryCodes: RecoveryCodeSet | null;
}
