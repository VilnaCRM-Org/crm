import { createElement, useEffect } from 'react';

import type { UserAvatarCopyOptions } from '../../types/components/user-menu';

import UserAvatar from './user-avatar';

export default function useAvatarCopy({ identity, onAvatar }: UserAvatarCopyOptions): void {
  const monogram = identity?.monogram ?? '';
  const avatarUrl = identity?.avatarUrl ?? null;

  useEffect(() => {
    if (onAvatar === undefined) return undefined;
    onAvatar(createElement(UserAvatar, { monogram, avatarUrl, size: 'avatar' }));

    return (): void => onAvatar(null);
  }, [monogram, avatarUrl, onAvatar]);
}
