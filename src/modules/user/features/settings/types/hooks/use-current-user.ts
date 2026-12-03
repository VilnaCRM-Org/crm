import type { AvatarOverride } from '../avatar';
import type {
  CurrentUserIdentity,
  CurrentUserReadOutcome,
} from '../current-user/current-user-read';

export type CurrentUserStatus = 'pending' | 'ready' | 'failed';

export interface CurrentUserState {
  readonly status: CurrentUserStatus;
  readonly identity: CurrentUserIdentity | null;
}

export interface CurrentUserSettlement {
  readonly outcome: CurrentUserReadOutcome;
  readonly previous: CurrentUserState;
}

export interface CurrentUserOverlay {
  readonly state: CurrentUserState;
  readonly override: AvatarOverride | null;
}
