import type { JSX, ReactNode } from 'react';
import { Outlet, Route, Routes } from 'react-router';

import type {
  ProtectedSession,
  ProtectedSessionContext,
  TwoFactorStatus,
} from '@/routes/types/protected-outlet-context';

export const inertSession: ProtectedSession = {
  token: () => null,
  rejected: () => Promise.resolve('refused'),
};

interface SessionOutletProps {
  readonly children: ReactNode;
  readonly session?: ProtectedSession | undefined;
  readonly signOut?: (() => void) | undefined;
  readonly twoFactorStatus?: TwoFactorStatus | undefined;
}

export default function SessionOutlet({
  children,
  session = inertSession,
  signOut = (): void => undefined,
  twoFactorStatus = 'unknown',
}: SessionOutletProps): JSX.Element {
  const context: ProtectedSessionContext = {
    signOut,
    session,
    twoFactorStatus,
    setTwoFactorStatus: () => undefined,
  };

  return (
    <Routes>
      <Route element={<Outlet context={context} />}>
        <Route path="*" element={children} />
      </Route>
    </Routes>
  );
}
