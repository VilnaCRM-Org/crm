import { useRef, useState } from 'react';

import type { SignOutState } from '@auth/types/sign-out';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';

const authStoreLoader = new ChunkRetryLoader(() => import('./index'));

function logOut(release: () => void): void {
  authStoreLoader
    .load()
    .then(({ authActions }) => authActions.logout())
    .catch((error: unknown) => {
      release();
      observabilityCore.captureError(error, { source: 'auth:sign-out' });
    });
}

export default function useSignOut(): SignOutState {
  const [signedOut, setSignedOut] = useState(false);
  const pending = useRef(false);

  const hold = (held: boolean): void => {
    pending.current = held;
    setSignedOut(held);
  };
  const signOut = (): void => {
    if (pending.current) return;
    hold(true);
    logOut(() => hold(false));
  };

  return { signedOut, signOut };
}
