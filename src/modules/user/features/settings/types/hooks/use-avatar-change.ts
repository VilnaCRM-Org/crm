import type { RefObject } from 'react';

import type { UserEntity } from '@/modules/user/types/user/user-entity';
import type { NotificationDraftSet } from '@vilnacrm/platform-module/notifications/types';

import type { AvatarChangeOutcome, AvatarChangeRequest, AvatarIntent } from '../avatar';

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
  readonly latest: RefObject<UserEntity>;
}
