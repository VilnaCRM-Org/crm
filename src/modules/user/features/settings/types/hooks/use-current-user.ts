import type { CurrentUserOverrideState } from '../current-user/current-user-override';
import type {
  CurrentUserIdentity,
  CurrentUserReadOutcome,
} from '../current-user/current-user-read';

export type CurrentUserStatus = 'pending' | 'ready' | 'failed';

export interface CurrentUserState {
  readonly status: CurrentUserStatus;
  readonly identity: CurrentUserIdentity | null;
}

export interface CurrentUserRead {
  readonly state: CurrentUserState;
  readonly revision: number;
}

export interface CurrentUserSettlement {
  readonly outcome: CurrentUserReadOutcome;
  readonly previous: CurrentUserRead;
  readonly revision: number;
}

export interface CurrentUserOverlay {
  readonly read: CurrentUserRead;
  readonly published: CurrentUserOverrideState;
}
