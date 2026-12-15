import { act, renderHook, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { createElement, type ReactElement, type ReactNode } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';

import '../../../../setup';
import '@tests/utils/shell-container';
import useProfileLoad from '@/modules/user/features/settings/hooks/use-profile-load';
import useTwoFactorSettings from '@/modules/user/features/settings/hooks/use-two-factor-settings';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import TwoFactorCodeNormalizer from '@/modules/user/lib/two-factor-code-normalizer';
import type { TwoFactorCodeAcceptance } from '@/modules/user/types/two-factor/code';
import sessionRenewalAdapter from '@auth/data-providers/session-renewal-adapter';
import {
  buildCodedError,
  buildOtpauthUri,
  buildRecoveryCodeSet,
  buildToken,
  buildTotpCode,
  buildTotpSecret,
  buildUserNode,
} from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import type { ProtectedSessionContext } from '@vilnacrm/platform-module/routes';
import sessionStore from '@vilnacrm/platform-module/session';

import { answerProfileOperation } from '../../../../mocks/profile-operations';
import server from '../../../../mocks/server';
import {
  answerTwoFactorSettings,
  type TwoFactorSettingsOperationName,
} from '../../../../mocks/two-factor-settings-operations';

type Settings = ReturnType<typeof useTwoFactorSettings>;

const context: ProtectedSessionContext = {
  signOut: () => undefined,
  session: sessionStore,
};

const wrapper = ({ children }: { children: ReactNode }): ReactElement =>
  createElement(
    MemoryRouter,
    { initialEntries: ['/'] },
    createElement(
      Routes,
      null,
      createElement(
        Route,
        { element: createElement(Outlet, { context }) },
        createElement(Route, { path: '*', element: children })
      )
    )
  );

function useSettingsProbe(): Settings {
  const load = useProfileLoad();
  return useTwoFactorSettings(load.user?.twoFactorEnabled ?? null);
}

const mountAt = async (twoFactorEnabled: boolean): Promise<{ current: Settings }> => {
  answerProfileOperation('CurrentUser', {
    respond: () => HttpResponse.json({ data: { meUser: buildUserNode({ twoFactorEnabled }) } }),
  });
  const { result } = renderHook(() => useSettingsProbe(), { wrapper });
  await waitFor(() => expect(result.current.view.view).toBe(twoFactorEnabled ? 'on' : 'off'));
  await waitFor(() =>
    expect(twoFactorStatusStore.status()).toBe(twoFactorEnabled ? 'enabled' : 'disabled')
  );
  return result;
};

const codedFailure = (
  operation: TwoFactorSettingsOperationName,
  code: string,
  status: number
): void => {
  answerTwoFactorSettings(operation, () =>
    HttpResponse.json({ data: null, errors: [buildCodedError(code, status)] })
  );
};

const answerCodes = (operation: TwoFactorSettingsOperationName): readonly string[] => {
  const codes = buildRecoveryCodeSet().items.map((code) => code.value);
  const field =
    operation === 'ConfirmTwoFactorUser' ? 'confirmTwoFactorUser' : 'regenerateRecoveryCodesUser';
  answerTwoFactorSettings(operation, () =>
    HttpResponse.json({ data: { [field]: { user: { recoveryCodes: codes } } } })
  );
  return codes;
};

const spaced = (code: string): string => ` ${code.slice(0, 3)} ${code.slice(3)} `;

describe('two-factor settings flows over the container provider (integration)', () => {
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

  it('sets up, confirms a spaced TOTP code, shows the codes and returns to on', async () => {
    const otpauthUri = buildOtpauthUri();
    const secret = buildTotpSecret();
    answerTwoFactorSettings('SetupTwoFactorUser', () =>
      HttpResponse.json({ data: { setupTwoFactorUser: { user: { otpauthUri, secret } } } })
    );
    const codes = answerCodes('ConfirmTwoFactorUser');
    const code = buildTotpCode();
    const result = await mountAt(false);

    await act(() => result.current.callbacks.start());
    expect(result.current.view.view).toBe('setup');
    expect(result.current.settings).toEqual({
      status: 'disabled',
      otpauthUri,
      secret,
      recoveryCodes: null,
    });

    await act(() => result.current.callbacks.confirm({ twoFactorCode: spaced(code) }));
    expect(result.current.view.view).toBe('codes');
    expect(result.current.settings.otpauthUri).toBeNull();
    expect(result.current.settings.recoveryCodes?.items.map((item) => item.value)).toEqual(codes);
    expect(twoFactorStatusStore.status()).toBe('enabled');

    act(() => result.current.callbacks.done());
    expect(result.current.view.view).toBe('on');
    expect(result.current.settings.recoveryCodes).toBeNull();
  });

  it('refuses a recovery code and a short code at confirmation, sending neither', async () => {
    const answered = answerTwoFactorSettings('ConfirmTwoFactorUser', () =>
      HttpResponse.json({ data: null })
    );
    const result = await mountAt(false);

    await act(() => result.current.callbacks.confirm({ twoFactorCode: 'ABCD-EFGH' }));
    await act(() => result.current.callbacks.confirm({ twoFactorCode: '12' }));

    expect(answered).toHaveLength(0);
    expect(result.current.view).toMatchObject({
      view: 'off',
      fieldError: 'incomplete',
      fieldErrorOccurrence: 2,
      banner: null,
    });
  });

  it('starts one setup for a repeated start while the first is in flight', async () => {
    const answered = answerTwoFactorSettings('SetupTwoFactorUser', () =>
      HttpResponse.json({
        data: {
          setupTwoFactorUser: {
            user: { otpauthUri: buildOtpauthUri(), secret: buildTotpSecret() },
          },
        },
      })
    );
    const result = await mountAt(false);

    await act(async () => {
      result.current.callbacks.start();
      result.current.callbacks.start();
    });

    await waitFor(() => expect(result.current.view.view).toBe('setup'));
    expect(answered).toHaveLength(1);
  });

  it('moves a setup that finds two-factor already on to on and records it', async () => {
    codedFailure('SetupTwoFactorUser', 'TWO_FACTOR_ALREADY_ENABLED', 409);
    const result = await mountAt(false);

    await act(() => result.current.callbacks.start());

    expect(result.current.view).toMatchObject({ view: 'on', statusCode: 'already_on' });
    expect(twoFactorStatusStore.status()).toBe('enabled');
  });

  it('moves a confirmation with no setup in progress back to off as stale', async () => {
    codedFailure('ConfirmTwoFactorUser', 'TWO_FACTOR_SETUP_NOT_INITIATED', 401);
    const result = await mountAt(false);

    await act(() => result.current.callbacks.confirm({ twoFactorCode: buildTotpCode() }));

    expect(result.current.view).toMatchObject({ view: 'off', statusCode: 'stale', banner: null });
    expect(twoFactorStatusStore.status()).toBe('disabled');
  });

  it('keeps the confirm step and marks the field on an invalid code', async () => {
    codedFailure('ConfirmTwoFactorUser', 'TWO_FACTOR_CODE_INVALID', 401);
    const result = await mountAt(false);

    await act(() => result.current.callbacks.confirm({ twoFactorCode: buildTotpCode() }));

    expect(result.current.view).toMatchObject({
      view: 'off',
      fieldError: 'invalid_code',
      fieldErrorOccurrence: 1,
      statusCode: null,
    });
  });

  it('disables with a lower-case spaced recovery code sent in its canonical form', async () => {
    const answered = answerTwoFactorSettings('DisableTwoFactorUser', () =>
      HttpResponse.json({ data: { disableTwoFactorUser: { user: { success: true } } } })
    );
    const result = await mountAt(true);

    act(() => result.current.callbacks.openDisable());
    await act(() => result.current.callbacks.disable({ twoFactorCode: ' abcd efgh ' }));

    expect(answered[0]?.variables['input']).toMatchObject({ twoFactorCode: 'ABCD-EFGH' });
    expect(result.current.view).toMatchObject({ view: 'off', statusCode: 'disabled' });
    expect(twoFactorStatusStore.status()).toBe('disabled');
  });

  it('refuses a malformed disable code and cancels back to on', async () => {
    const answered = answerTwoFactorSettings('DisableTwoFactorUser', () =>
      HttpResponse.json({ data: null })
    );
    const result = await mountAt(true);

    act(() => result.current.callbacks.openDisable());
    await act(() => result.current.callbacks.disable({ twoFactorCode: 'abc' }));
    expect(result.current.view).toMatchObject({ view: 'disable', fieldError: 'format' });

    act(() => result.current.callbacks.cancel());
    expect(result.current.view).toMatchObject({ view: 'on', fieldError: null });
    expect(answered).toHaveLength(0);
  });

  it.each([
    ['TWO_FACTOR_CODE_INVALID', 401, 'disable', 'invalid_code', null, 'enabled'],
    ['TWO_FACTOR_NOT_ENABLED', 403, 'off', null, 'already_off', 'disabled'],
  ] as const)(
    'settles a disable failing with %s',
    async (code, status, view, fieldError, statusCode, recorded) => {
      codedFailure('DisableTwoFactorUser', code, status);
      const result = await mountAt(true);

      act(() => result.current.callbacks.openDisable());
      await act(() => result.current.callbacks.disable({ twoFactorCode: buildTotpCode() }));

      expect(result.current.view).toMatchObject({ view, fieldError, statusCode });
      expect(twoFactorStatusStore.status()).toBe(recorded);
    }
  );

  it('regenerates the recovery codes after opening the regenerate step', async () => {
    const codes = answerCodes('RegenerateRecoveryCodesUser');
    const result = await mountAt(true);

    act(() => result.current.callbacks.openRegenerate());
    expect(result.current.view.view).toBe('regenerate');
    await act(() => result.current.callbacks.regenerate());

    expect(result.current.view.view).toBe('codes');
    expect(result.current.settings.recoveryCodes?.items.map((item) => item.value)).toEqual(codes);
  });

  it.each([
    ['REAUTHENTICATION_REQUIRED', 403, 'reauth', null, 'enabled'],
    ['TWO_FACTOR_NOT_ENABLED', 403, 'off', 'already_off', 'disabled'],
  ] as const)(
    'settles a regenerate failing with %s',
    async (code, status, view, statusCode, recorded) => {
      codedFailure('RegenerateRecoveryCodesUser', code, status);
      const result = await mountAt(true);

      act(() => result.current.callbacks.openRegenerate());
      await act(() => result.current.callbacks.regenerate());

      expect(result.current.view).toMatchObject({ view, statusCode });
      expect(twoFactorStatusStore.status()).toBe(recorded);
    }
  );

  it.each([
    [429, 'rate_limited'],
    [503, 'transient'],
  ] as const)('keeps the step and counts a %i banner', async (status, banner) => {
    answerTwoFactorSettings(
      'RegenerateRecoveryCodesUser',
      () => new HttpResponse(JSON.stringify({ status }), { status })
    );
    const result = await mountAt(true);

    act(() => result.current.callbacks.openRegenerate());
    await act(() => result.current.callbacks.regenerate());
    await act(() => result.current.callbacks.regenerate());

    expect(result.current.view).toMatchObject({
      view: 'regenerate',
      fieldError: null,
      banner,
      bannerOccurrence: 2,
    });
  });

  it('changes no view when the session ends under the request', async () => {
    answerTwoFactorSettings(
      'RegenerateRecoveryCodesUser',
      () => new HttpResponse(JSON.stringify({ status: 401 }), { status: 401 })
    );
    const result = await mountAt(true);

    act(() => result.current.callbacks.openRegenerate());
    const before = result.current.view;
    await act(() => result.current.callbacks.regenerate());

    expect(result.current.view).toBe(before);
  });
});

describe('TwoFactorCodeNormalizer behind the settings hooks (integration)', () => {
  const normalizer = new TwoFactorCodeNormalizer();

  it.each([
    ['123 456', 'totp', '123456'],
    ['123456', 'any', '123456'],
    ['123456', 'recovery', null],
    ['abcd-efgh', 'recovery', 'ABCD-EFGH'],
    ['abcdefgh', 'any', 'ABCD-EFGH'],
    ['ABCD-EFGH', 'totp', null],
    ['ABC-DEFGH', 'any', null],
  ] as const)(
    'normalizes %p accepting %s to %p',
    (raw: string, accept: TwoFactorCodeAcceptance, expected: string | null) => {
      expect(normalizer.normalize(raw, accept)).toBe(expected);
    }
  );
});
