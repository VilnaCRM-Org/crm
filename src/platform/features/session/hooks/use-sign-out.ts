import { useRef, useState } from 'react';

import type { SignOutState } from '../types/sign-out-state';
import sessionSignOutHandler from '../utils/session-sign-out-handler';

export default function useSignOut(): SignOutState {
  const [signedOut, setSignedOut] = useState(false);
  const pending = useRef(false);

  const signOut = (): void => {
    if (pending.current) return;
    pending.current = true;
    setSignedOut(true);
    void sessionSignOutHandler.run();
  };

  return { signedOut, signOut };
}
