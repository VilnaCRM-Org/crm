export type AvatarFileProblem = 'wrong_type' | 'too_large';

export type AvatarFailureReason =
  | AvatarFileProblem
  | 'invalid'
  | 'rate_limited'
  | 'unavailable'
  | 'transient'
  | 'session_ended'
  | 'rejected';

export type AvatarIntent = 'upload' | 'remove';

export interface AvatarChangedOutcome {
  readonly kind: 'changed';
  readonly avatarUrl: string | null;
}

export interface AvatarFailedOutcome {
  readonly kind: 'failed';
  readonly reason: AvatarFailureReason;
}

export type AvatarChangeOutcome = AvatarChangedOutcome | AvatarFailedOutcome;

export interface AvatarUploadRequest {
  readonly kind: 'upload';
  readonly userId: string;
  readonly file: File;
}

export interface AvatarRemoveRequest {
  readonly kind: 'remove';
  readonly userId: string;
}

export type AvatarChangeRequest = AvatarUploadRequest | AvatarRemoveRequest;

export interface AvatarUploadResult {
  readonly avatarUrl: string | null;
}

export interface AvatarHttpFailure {
  readonly name: string;
  readonly status: number;
}

export interface AvatarOverrideStore extends AvatarOverrideState {
  readonly set: (override: AvatarOverride) => void;
}

export interface AvatarOverride {
  readonly userId: string;
  readonly avatarUrl: string | null;
}

export interface AvatarOverrideState {
  readonly override: AvatarOverride | null;
}
