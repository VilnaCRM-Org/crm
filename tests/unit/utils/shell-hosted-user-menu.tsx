import type { JSX } from 'react';

import useShellLayout from '@/components/ui-app-shell/use-shell-layout';
import UserMenu from '@/modules/user/features/settings/components/user-menu';
import type { UserMenuProps } from '@/modules/user/features/settings/types/components/user-menu';

export type ShellHostedUserMenuProps = Omit<UserMenuProps, 'layout'>;

export default function ShellHostedUserMenu({
  identity,
  signOut,
  onAvatar,
}: ShellHostedUserMenuProps): JSX.Element {
  return (
    <UserMenu layout={useShellLayout()} identity={identity} signOut={signOut} onAvatar={onAvatar} />
  );
}
