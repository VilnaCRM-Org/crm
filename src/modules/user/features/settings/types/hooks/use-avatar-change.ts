import type { RefObject } from 'react';

import type { NotificationDraftSet } from '@/lib/notifications/types/notification-draft';
import type { UserEntity } from '@/modules/user/types/user/user-entity';

import type {
  AvatarChangeOutcome,
  AvatarChangeRequest,
  AvatarIntent,
  AvatarOverride,
} from '../avatar';

import type { UserEntityAdoption } from './use-profile-load';

export interface AvatarChangeOptions {
  readonly user: UserEntity;
  readonly adoption: UserEntityAdoption;
  readonly saveRef: RefObject<HTMLElement | null>;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
}

export interface AvatarChange {
  readonly busy: AvatarIntent | null;
  readonly accept: string;
  readonly upload: (file: File) => void;
  readonly remove: () => void;
}

export type AvatarSettle = (outcome: AvatarChangeOutcome, intent: AvatarIntent) => void;

export interface AvatarSubmit {
  readonly busy: AvatarIntent | null;
  readonly send: (request: AvatarChangeRequest) => void;
}

export interface AvatarSettleContext extends AvatarChangeOptions {
  readonly raise: (drafts: NotificationDraftSet) => void;
  readonly setOverride: (override: AvatarOverride) => void;
  readonly latest: RefObject<UserEntity>;
}
