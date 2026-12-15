import type { Dispatch, RefObject } from 'react';

import type { UserEntity } from '@/modules/user/types/user/user-entity';
import type { NotificationDraftSet } from '@vilnacrm/platform-module/notifications/types';

import type { ProfileUpdateOutcome } from '../user-profile/outcome';
import type { ProfileChange } from '../user-profile/profile-change';

import type { ProfileEditContext, ProfileFormAction, SectionTargets } from './use-profile-save';

export interface SaveSettleOptions {
  readonly props: ProfileEditContext;
  readonly targets: SectionTargets;
  readonly dispatch: Dispatch<ProfileFormAction>;
}

export interface SaveSettleContext extends SaveSettleOptions {
  readonly raise: (drafts: NotificationDraftSet) => void;
  readonly latest: RefObject<UserEntity>;
}

export type SaveSettle = (outcome: ProfileUpdateOutcome, change: ProfileChange) => void;
