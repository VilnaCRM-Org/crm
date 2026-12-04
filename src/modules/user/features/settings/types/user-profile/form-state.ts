import type { ProfileFieldErrorSet } from './outcome';

export interface ProfileFormState {
  readonly fieldErrors: ProfileFieldErrorSet;
  readonly noChanges: boolean;
  readonly noChangesMarked: boolean;
  readonly settled: number;
  readonly saved: number;
  readonly lastSettleSaved: boolean;
  readonly cleared: number;
  readonly attempts: number;
  readonly codeRequested: boolean;
}
