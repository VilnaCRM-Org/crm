import i18n from 'i18next';
import {
  type ComponentType,
  type JSX,
  lazy,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import lazyCatalogLoader from '@vilnacrm/platform-module/locale-catalog';

import type {
  ChipIdentity,
  CurrentUserMenuProps,
  UserMenuSlotProps,
} from '../../types/components/user-menu';

import currentUserMenuLoader from './current-user-menu-loader';
import en from './i18n/en.json';
import uk from './i18n/uk.json';

import UserMenu from '.';

lazyCatalogLoader.register(i18n, { en, uk });

function NoCurrentUser(): null {
  return null;
}

export default function UserMenuSlot({
  layout,
  signOut,
  onChunkFailure,
  onAvatar,
}: UserMenuSlotProps): JSX.Element {
  const [identity, setIdentity] = useState<ChipIdentity | null>(null);
  const report = useRef(onChunkFailure);
  useLayoutEffect(() => {
    report.current = onChunkFailure;
  });
  const [CurrentUserMenu] = useState<ComponentType<CurrentUserMenuProps>>(() =>
    lazy(() =>
      currentUserMenuLoader.load().catch((error: unknown) => {
        report.current('app-shell:current-user', error);

        return { default: NoCurrentUser };
      })
    )
  );

  return (
    <>
      <UserMenu layout={layout} identity={identity} signOut={signOut} onAvatar={onAvatar} />
      <Suspense fallback={<NoCurrentUser />}>
        <CurrentUserMenu onIdentity={setIdentity} />
      </Suspense>
    </>
  );
}
