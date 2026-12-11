import type { ReactNode } from 'react';

import type { UserDisplayName } from '@/modules/user/types/lib/user-display-name';
import type { ShellLayout, SignOutHandler } from '@vilnacrm/platform-module/ui/types';

import type { UserMenuState } from '../hooks/use-user-menu';

export type UserMenuChunkSource = 'app-shell:current-user';

export type UserMenuChunkFailureHandler = (source: UserMenuChunkSource, error: unknown) => void;

export type UserAvatarCopyHandler = (avatar: ReactNode) => void;

export interface UserMenuSlotProps {
  readonly layout: ShellLayout;
  readonly signOut: SignOutHandler;
  readonly onChunkFailure: UserMenuChunkFailureHandler;
  readonly onAvatar: UserAvatarCopyHandler;
}

export interface ChipIdentity extends UserDisplayName {
  readonly avatarUrl?: string | null | undefined;
}

export type UserIdentityHandler = (identity: ChipIdentity | null) => void;

export interface CurrentUserMenuProps {
  readonly onIdentity: UserIdentityHandler;
}

export interface UserMenuProps {
  readonly layout: ShellLayout;
  readonly identity: ChipIdentity | null;
  readonly signOut: SignOutHandler;
  readonly onAvatar?: UserAvatarCopyHandler | undefined;
}

export interface UserAvatarCopyOptions {
  readonly identity: ChipIdentity | null;
  readonly onAvatar?: UserAvatarCopyHandler | undefined;
}

export type UserAvatarSize = 'chip' | 'avatar';

export interface UserAvatarProps {
  readonly monogram: string;
  readonly size: UserAvatarSize;
  readonly avatarUrl?: string | null | undefined;
}

export interface UserChipProps {
  readonly layout: ShellLayout;
  readonly identity: ChipIdentity | null;
  readonly menu: UserMenuState;
  readonly menuId: string;
}

export interface UserChipBodyProps {
  readonly layout: 'desktop' | 'tablet';
  readonly identity: ChipIdentity | null;
}

export interface UserChipNameProps {
  readonly layout: 'desktop' | 'tablet';
  readonly name: string | undefined;
}

export interface UserMenuItemsProps {
  readonly layout: ShellLayout;
  readonly menuId: string;
  readonly menu: UserMenuState;
  readonly signOut: SignOutHandler;
}

export interface UserMenuCardProps {
  readonly layout: ShellLayout;
  readonly open: boolean;
  readonly chip: ReactNode;
  readonly items: ReactNode;
}

export interface UserMenuLinkProps {
  readonly layout: ShellLayout;
  readonly label: string;
  readonly onClose: () => void;
}
