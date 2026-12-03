import type { MouseEvent, ReactNode, RefObject } from 'react';

import type { UserEntity } from '@/modules/user/types/user/user-entity';

import type { AvatarIntent } from '../avatar';
import type { UserEntityAdoption } from '../hooks/use-profile-load';

export interface ProfileHeaderViewProps {
  readonly fullName: string;
  readonly avatarUrl: string | null;
  readonly control?: ReactNode;
}

export interface ProfileHeaderProps {
  readonly user: UserEntity;
  readonly adoption: UserEntityAdoption;
  readonly saveRef: RefObject<HTMLElement | null>;
}

export interface AvatarControlProps {
  readonly hasAvatar: boolean;
  readonly busy: AvatarIntent | null;
  readonly accept: string;
  readonly onUpload: (file: File) => void;
  readonly onRemove: () => void;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
}

export interface AvatarImageProps {
  readonly src: string | null;
  readonly fallback: ReactNode;
}

export interface AvatarMenuProps {
  readonly anchor: HTMLElement | null;
  readonly hasAvatar: boolean;
  readonly onClose: () => void;
  readonly onPickFile: () => void;
  readonly onRemove: () => void;
}

export interface AvatarFileInputProps {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly accept: string;
  readonly onUpload: (file: File) => void;
}

export interface AvatarBusyStatusProps {
  readonly busy: AvatarIntent | null;
}

export interface AvatarMenuButtonProps {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly busy: AvatarIntent | null;
  readonly expanded: boolean;
  readonly onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
}
