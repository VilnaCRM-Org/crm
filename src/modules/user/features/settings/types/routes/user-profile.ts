import type { RefObject } from 'react';

import type { ProfileLoadState } from '../hooks/use-profile-load';

export interface SettingsHeadingProps {
  readonly headingRef: RefObject<HTMLElement | null>;
}

export interface ProfileColumnProps {
  readonly load: ProfileLoadState;
  readonly saveRef: RefObject<HTMLElement | null>;
  readonly headingRef: RefObject<HTMLElement | null>;
}
