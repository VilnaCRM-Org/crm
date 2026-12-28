import { renderHook } from '@testing-library/react';

import useTwoFactorSettle from '@/modules/user/features/settings/hooks/use-two-factor-settle';
import { buildOtpauthUri, buildRecoveryCodeSet, buildTotpSecret } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';

import {
  EMPTY_SETTINGS,
  fakeDeps,
  viewState,
  type TwoFactorFailureRow,
  type TwoFactorOperationPlan,
} from './two-factor-test-deps';

const KEPT_SECRET = buildTotpSecret();
const KEPT_URI = buildOtpauthUri();
const current = {
  settings: { ...EMPTY_SETTINGS, secret: KEPT_SECRET, otpauthUri: KEPT_URI },
  view: viewState('setup', {
    fieldError: 'invalid_code' as const,
    fieldErrorOccurrence: 2,
    bannerOccurrence: 3,
  }),
};

const row = (overrides: Partial<TwoFactorFailureRow> = {}): TwoFactorFailureRow => ({
  view: null,
  fieldError: null,
  statusCode: null,
  record: null,
  ...overrides,
});

const plan = (overrides: Partial<TwoFactorOperationPlan> = {}): TwoFactorOperationPlan => ({
  view: 'codes',
  statusCode: null,
  record: null,
  failures: new Map([['invalid_code', row({ fieldError: 'invalid_code' })]]),
  ...overrides,
});

const setUp = (): ReturnType<typeof fakeDeps> & {
  settle: ReturnType<typeof useTwoFactorSettle>['settle'];
  show: ReturnType<typeof useTwoFactorSettle>['show'];
  refuse: ReturnType<typeof useTwoFactorSettle>['refuse'];
} => {
  const fake = fakeDeps(current);
  const { result } = renderHook(() => useTwoFactorSettle(fake.deps));
  return { ...fake, ...result.current };
};

describe('useTwoFactorSettle', () => {
  it('applies a changed outcome with the plan view, status code and fresh view state', () => {
    const { settle, apply, recordStatus } = setUp();
    const settings = {
      ...EMPTY_SETTINGS,
      status: 'enabled' as const,
      recoveryCodes: buildRecoveryCodeSet(),
    };

    settle(
      { kind: 'changed', settings },
      plan({ view: 'off', statusCode: 'disabled', record: 'disabled' })
    );

    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith({
      settings,
      view: {
        view: 'off',
        fieldError: null,
        fieldErrorOccurrence: 0,
        banner: null,
        bannerOccurrence: 0,
        statusCode: 'disabled',
      },
    });
    expect(recordStatus).toHaveBeenCalledWith('disabled');
  });

  it('records no status when the plan has none', () => {
    const { settle, recordStatus } = setUp();

    settle({ kind: 'changed', settings: EMPTY_SETTINGS }, plan({ record: null }));

    expect(recordStatus).not.toHaveBeenCalled();
  });

  it('moves a failure row to its view, status code and recorded status', () => {
    const { settle, apply, recordStatus } = setUp();

    settle(
      { kind: 'failed', reason: 'not_enabled' },
      plan({
        failures: new Map([
          ['not_enabled', row({ view: 'off', statusCode: 'already_off', record: 'disabled' })],
        ]),
      })
    );

    expect(apply).toHaveBeenCalledWith({
      settings: current.settings,
      view: {
        view: 'off',
        fieldError: null,
        fieldErrorOccurrence: 2,
        banner: null,
        bannerOccurrence: 3,
        statusCode: 'already_off',
      },
    });
    expect(recordStatus).toHaveBeenCalledWith('disabled');
  });

  it('keeps the view and settings for a row without a view, setting its field error', () => {
    const { settle, apply, recordStatus } = setUp();

    settle({ kind: 'failed', reason: 'invalid_code' }, plan());

    expect(apply).toHaveBeenCalledWith({
      settings: current.settings,
      view: {
        view: 'setup',
        fieldError: 'invalid_code',
        fieldErrorOccurrence: 3,
        banner: null,
        bannerOccurrence: 3,
        statusCode: null,
      },
    });
    expect(recordStatus).not.toHaveBeenCalled();
  });

  it.each([
    ['rate_limited', 'rate_limited'],
    ['forbidden', 'forbidden'],
    ['network', 'transient'],
    ['server', 'transient'],
    ['already_enabled', 'transient'],
    ['not_enabled', 'transient'],
    ['setup_not_initiated', 'transient'],
    ['invalid_code', 'transient'],
    ['reauth_required', 'transient'],
  ] as const)(
    'shows the %s failure not in the plan as the %s banner, keeping everything',
    (reason, banner) => {
      const { settle, apply, recordStatus } = setUp();

      settle({ kind: 'failed', reason }, plan({ failures: new Map() }));

      expect(apply).toHaveBeenCalledWith({
        settings: current.settings,
        view: {
          view: 'setup',
          fieldError: null,
          fieldErrorOccurrence: 2,
          banner,
          bannerOccurrence: 4,
          statusCode: null,
        },
      });
      expect(recordStatus).not.toHaveBeenCalled();
    }
  );

  it('publishes nothing and records nothing for session_ended', () => {
    const { settle, apply, recordStatus } = setUp();

    settle({ kind: 'failed', reason: 'session_ended' }, plan({ failures: new Map() }));

    expect(apply).not.toHaveBeenCalled();
    expect(recordStatus).not.toHaveBeenCalled();
  });

  it('lets a plan row win over the banner table', () => {
    const { settle, apply } = setUp();
    const reasons = 'rate_limited' as const;

    settle(
      { kind: 'failed', reason: reasons },
      plan({ failures: new Map([[reasons, row({ view: 'reauth' })]]) })
    );

    expect(apply).toHaveBeenCalledWith({
      settings: current.settings,
      view: {
        view: 'reauth',
        fieldError: null,
        fieldErrorOccurrence: 2,
        banner: null,
        bannerOccurrence: 3,
        statusCode: null,
      },
    });
  });

  it('shows a view with fresh state and the current settings', () => {
    const { show, apply } = setUp();

    show('disable');

    expect(apply).toHaveBeenCalledWith({
      settings: current.settings,
      view: {
        view: 'disable',
        fieldError: null,
        fieldErrorOccurrence: 0,
        banner: null,
        bannerOccurrence: 0,
        statusCode: null,
      },
    });
  });

  it('refuses with a field error, keeping the view and settings and clearing the banner', () => {
    const { refuse, apply } = setUp();

    refuse('incomplete');

    expect(apply).toHaveBeenCalledWith({
      settings: current.settings,
      view: {
        view: 'setup',
        fieldError: 'incomplete',
        fieldErrorOccurrence: 3,
        banner: null,
        bannerOccurrence: 3,
        statusCode: null,
      },
    });
  });
});

describe('useTwoFactorSettle tables loaded inside the test', () => {
  const loadSettle = (): Promise<typeof useTwoFactorSettle> =>
    loadIsolated(
      async () =>
        (await import('@/modules/user/features/settings/hooks/use-two-factor-settle')).default
    );

  it.each([
    ['already_enabled', 'transient'],
    ['not_enabled', 'transient'],
    ['setup_not_initiated', 'transient'],
    ['invalid_code', 'transient'],
    ['reauth_required', 'transient'],
    ['session_ended', null],
    ['rate_limited', 'rate_limited'],
    ['forbidden', 'forbidden'],
    ['network', 'transient'],
    ['server', 'transient'],
  ] as const)('shows the unplanned %s failure as the %s banner', async (reason, banner) => {
    const fake = fakeDeps(current);
    const { settle } = (await loadSettle())(fake.deps);

    settle({ kind: 'failed', reason }, plan({ failures: new Map() }));

    expect(fake.apply.mock.calls).toStrictEqual(
      banner === null
        ? []
        : [
            [
              {
                settings: current.settings,
                view: { ...current.view, fieldError: null, banner, bannerOccurrence: 4 },
              },
            ],
          ]
    );
    expect(fake.recordStatus).not.toHaveBeenCalled();
  });

  it.each(['off', 'setup', 'codes', 'on', 'disable', 'regenerate', 'reauth'] as const)(
    'shows the %s view with a completely fresh view state',
    async (view) => {
      const fake = fakeDeps(current);
      const { show } = (await loadSettle())(fake.deps);

      show(view);

      expect(fake.apply.mock.calls).toStrictEqual([
        [{ settings: current.settings, view: viewState(view) }],
      ]);
    }
  );

  it('applies a changed outcome over a fresh view carrying the plan status code', async () => {
    const fake = fakeDeps(current);
    const { settle } = (await loadSettle())(fake.deps);
    const settings = { ...EMPTY_SETTINGS, recoveryCodes: buildRecoveryCodeSet() };

    settle(
      { kind: 'changed', settings },
      plan({ view: 'on', statusCode: 'already_on', record: 'enabled' })
    );

    expect(fake.apply.mock.calls).toStrictEqual([
      [{ settings, view: viewState('on', { statusCode: 'already_on' }) }],
    ]);
    expect(fake.recordStatus.mock.calls).toStrictEqual([['enabled']]);
  });
});
