export interface CurrentUserOverride {
  readonly userId: string;
  readonly fullName: string;
  readonly avatarUrl: string | null;
}

export interface CurrentUserOverrideState {
  readonly override: CurrentUserOverride | null;
  readonly revision: number;
}

export interface CurrentUserOverrideStore extends CurrentUserOverrideState {
  readonly publish: (override: CurrentUserOverride) => void;
}
