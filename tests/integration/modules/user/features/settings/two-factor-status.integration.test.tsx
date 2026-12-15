import { act, renderHook, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import type { JSX, ReactNode } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';

import '../../../../setup';
import '@tests/utils/shell-container';
import useProfileLoad from '@/modules/user/features/settings/hooks/use-profile-load';
import useTwoFactorSettings from '@/modules/user/features/settings/hooks/use-two-factor-settings';
import useTwoFactorStatus from '@/modules/user/hooks/use-two-factor-status';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import type { TwoFactorStatus } from '@/modules/user/types/two-factor/two-factor-status';
import sessionRenewalAdapter from '@auth/data-providers/session-renewal-adapter';
import { buildToken, buildTotpCode, buildUserNode } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import type { ProtectedSessionContext } from '@vilnacrm/platform-module/routes';
import sessionStore from '@vilnacrm/platform-module/session';

import { answerProfileOperation } from '../../../../mocks/profile-operations';
import server from '../../../../mocks/server';
import { answerTwoFactorSettings } from '../../../../mocks/two-factor-settings-operations';

interface TwoFactorStatusProbe {
  readonly status: TwoFactorStatus;
  readonly settings: ReturnType<typeof useTwoFactorSettings>;
}

const context: ProtectedSessionContext = {
  signOut: () => undefined,
  session: sessionStore,
};

const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <MemoryRouter initialEntries={['/']}>
    <Routes>
      <Route element={<Outlet context={context} />}>
        <Route path="*" element={children} />
      </Route>
    </Routes>
  </MemoryRouter>
);

function useTwoFactorStatusProbe(): TwoFactorStatusProbe {
  const load = useProfileLoad();
  const settings = useTwoFactorSettings(load.user?.twoFactorEnabled ?? null);
  const { status } = useTwoFactorStatus();
  return { status, settings };
}

const answerCurrentUser = (twoFactorEnabled: boolean): void => {
  answerProfileOperation('CurrentUser', {
    respond: () => HttpResponse.json({ data: { meUser: buildUserNode({ twoFactorEnabled }) } }),
  });
};

const mountProbe = (): { current: TwoFactorStatusProbe } =>
  renderHook(() => useTwoFactorStatusProbe(), { wrapper }).result;

describe('two-factor status through the user module store (integration)', () => {
  beforeEach(() => {
    sessionStore.provide(sessionRenewalAdapter);
    resetClientStores();
    sessionStore.establish({ token: buildToken(), refreshToken: null });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    resetClientStores();
  });

  it.each([
    [true, 'enabled', 'on'],
    [false, 'disabled', 'off'],
  ] as const)(
    'starts unknown and seeds twoFactorEnabled %s as %s into the store',
    async (twoFactorEnabled, status, view) => {
      answerCurrentUser(twoFactorEnabled);

      expect(twoFactorStatusStore.status()).toBe('unknown');
      const result = mountProbe();
      expect(result.current.status).toBe('unknown');

      await waitFor(() => expect(result.current.status).toBe(status));
      expect(twoFactorStatusStore.status()).toBe(status);
      await waitFor(() => expect(result.current.settings.view.view).toBe(view));
      expect(result.current.settings.settings.status).toBe(status);
    }
  );

  it('records a completed disable in the store the page reads back', async () => {
    answerCurrentUser(true);
    const answered = answerTwoFactorSettings('DisableTwoFactorUser', () =>
      HttpResponse.json({ data: { disableTwoFactorUser: { user: { success: true } } } })
    );
    const result = mountProbe();
    await waitFor(() => expect(result.current.settings.view.view).toBe('on'));

    act(() => result.current.settings.callbacks.openDisable());
    expect(result.current.settings.view.view).toBe('disable');
    await act(() => result.current.settings.callbacks.disable({ twoFactorCode: buildTotpCode() }));

    expect(answered).toHaveLength(1);
    expect(twoFactorStatusStore.status()).toBe('disabled');
    expect(result.current.status).toBe('disabled');
    expect(result.current.settings.view.view).toBe('off');
    expect(result.current.settings.settings.status).toBe('disabled');
  });

  it('returns to unknown when the session ends', async () => {
    answerCurrentUser(true);
    const result = mountProbe();
    await waitFor(() => expect(result.current.status).toBe('enabled'));

    act(() => sessionStore.seed(null));

    expect(twoFactorStatusStore.status()).toBe('unknown');
    expect(result.current.status).toBe('unknown');
  });
});
