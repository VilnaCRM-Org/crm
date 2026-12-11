export type TwoFactorStatus = 'enabled' | 'disabled' | 'unknown';

export type TwoFactorStatusRecord = (status: TwoFactorStatus) => void;

export interface TwoFactorStatusState {
  readonly status: TwoFactorStatus;
}

export interface TwoFactorStatusRecorder {
  record(status: TwoFactorStatus): void;
}

export interface TwoFactorStatusView {
  readonly status: TwoFactorStatus;
  readonly record: TwoFactorStatusRecord;
}
