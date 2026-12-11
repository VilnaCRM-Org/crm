import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useOutletContext } from 'react-router';

import ProtectedRoute from '@/components/layouts/protected-route';
import { buildToken } from '@tests/builders/primitives';
import testI18n from '@tests/i18n/test-i18n';
import resetShellPlatformStores from '@tests/utils/reset-shell-platform-stores';
import type { ProtectedSessionContext } from '@vilnacrm/platform-module/routes';
import sessionStore from '@vilnacrm/platform-module/session';

function ContextProbe(): JSX.Element {
  const context = useOutletContext<ProtectedSessionContext>();
  return <p>context keys:{Object.keys(context).sort().join(',')}</p>;
}

const SIGN_INS: ReadonlyArray<readonly [string, () => void]> = [
  ['a seeded token', (): void => sessionStore.seed(buildToken())],
  [
    'a session without a refresh token',
    (): void => sessionStore.establish({ token: buildToken(), refreshToken: null }),
  ],
  [
    'a session with a refresh token',
    (): void => sessionStore.establish({ token: buildToken(), refreshToken: buildToken() }),
  ],
];

const mount = (signIn: () => void): void => {
  act(() => {
    resetShellPlatformStores();
    signIn();
  });
  render(
    <I18nextProvider i18n={testI18n}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<ContextProbe />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </I18nextProvider>
  );
};

describe('ProtectedRoute and the recovery-codes banner', () => {
  it.each(SIGN_INS)(
    'puts only signOut and session in the outlet context and hosts no banner for %s',
    (_label, signIn) => {
      mount(signIn);

      expect(screen.getByText('context keys:session,signOut')).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    }
  );
});
