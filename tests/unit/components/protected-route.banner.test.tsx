import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useOutletContext } from 'react-router';

import ProtectedRoute from '@/components/layouts/protected-route';
import useAuthStore from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';
import testI18n from '@tests/i18n/test-i18n';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import seedSessionToken from '@tests/utils/seed-session-token';
import type { ProtectedSessionContext } from '@vilnacrm/platform-module/routes';

function ContextProbe(): JSX.Element {
  const context = useOutletContext<ProtectedSessionContext>();
  return <p>context keys:{Object.keys(context).sort().join(',')}</p>;
}

const mount = (remaining: number | null): void => {
  act(() => {
    resetClientStores();
    seedSessionToken(buildToken());
    useAuthStore.setState({ recoveryCodesRemaining: remaining });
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
  it.each([null, 0, 2])(
    'puts only signOut and session in the outlet context for a count of %p',
    (remaining) => {
      mount(remaining);

      expect(screen.getByText('context keys:session,signOut')).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    }
  );
});
