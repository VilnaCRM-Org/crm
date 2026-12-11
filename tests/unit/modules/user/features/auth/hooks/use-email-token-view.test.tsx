import { act, renderHook } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import useEmailTokenView from '@auth/hooks/use-email-token-view';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenFailureReason, EmailTokenOutcome } from '@auth/types/email-token/outcome';
import { buildToken } from '@tests/builders';
import createEmailTokenLocaleI18n from '@tests/unit/utils/create-email-token-locale-i18n';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import seedSessionToken from '@tests/utils/seed-session-token';
import { PLATFORM_ROUTE_PATHS } from '@vilnacrm/platform-module/routes';

const i18n = createEmailTokenLocaleI18n('en');
const t = i18n.t.bind(i18n);

function Wrapper({ children }: { children: ReactNode }): JSX.Element {
  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}

const failed = (reason: EmailTokenFailureReason): EmailTokenOutcome => ({ kind: 'failed', reason });
const REDEEMED: EmailTokenOutcome = { kind: 'redeemed' };

const viewOf = (
  action: EmailTokenAction,
  outcome: EmailTokenOutcome | null,
  retry: () => void = jest.fn()
): ReturnType<typeof useEmailTokenView> =>
  renderHook(() => useEmailTokenView(action, { outcome, retry }), { wrapper: Wrapper }).result
    .current;

const settled = (
  key: string,
  bodyKey: string,
  next: { label: string; to: string },
  back: boolean
): object => ({
  status: 'settled',
  title: t(key),
  body: t(bodyKey),
  action: { label: t(next.label), to: next.to },
  back,
});

const SIGN_IN = { label: 'email_token.actions.sign_in', to: USER_ROUTE_PATHS.signIn };
const SETTINGS = { label: 'email_token.actions.settings', to: USER_ROUTE_PATHS.settings };
const HOME = { label: 'email_token.actions.home', to: PLATFORM_ROUTE_PATHS.home };

describe('useEmailTokenView', () => {
  beforeEach(() => resetClientStores());
  afterEach(() => act(() => resetClientStores()));

  it.each<[EmailTokenAction, string]>([
    ['confirm_email', 'Confirming your e-mail…'],
    ['confirm_email_change', 'Confirming your new e-mail…'],
    ['cancel_email_change', 'Cancelling the e-mail change…'],
  ])('shows the %s pending message while no outcome has settled', (action, message) => {
    expect(viewOf(action, null)).toEqual({ status: 'pending', message });
  });

  it.each<[EmailTokenAction, EmailTokenOutcome, object]>([
    [
      'confirm_email',
      REDEEMED,
      settled(
        'email_token.confirm_email.redeemed.title',
        'email_token.confirm_email.redeemed.body',
        SIGN_IN,
        false
      ),
    ],
    [
      'confirm_email',
      failed('invalid_link'),
      settled(
        'email_token.confirm_email.invalid_link.title',
        'email_token.confirm_email.invalid_link.body',
        SIGN_IN,
        false
      ),
    ],
    [
      'confirm_email',
      failed('expired_link'),
      settled(
        'email_token.confirm_email.invalid_link.title',
        'email_token.confirm_email.invalid_link.body',
        SIGN_IN,
        false
      ),
    ],
    [
      'confirm_email_change',
      REDEEMED,
      settled(
        'email_token.confirm_email_change.redeemed.title',
        'email_token.confirm_email_change.redeemed.body',
        SIGN_IN,
        false
      ),
    ],
    [
      'confirm_email_change',
      failed('invalid_link'),
      settled(
        'email_token.confirm_email_change.invalid_link.title',
        'email_token.confirm_email_change.invalid_link.body',
        SETTINGS,
        true
      ),
    ],
    [
      'confirm_email_change',
      failed('expired_link'),
      settled(
        'email_token.confirm_email_change.expired_link.title',
        'email_token.confirm_email_change.expired_link.body',
        SETTINGS,
        true
      ),
    ],
    [
      'confirm_email_change',
      failed('email_taken'),
      settled(
        'email_token.confirm_email_change.email_taken.title',
        'email_token.confirm_email_change.email_taken.body',
        SETTINGS,
        true
      ),
    ],
    [
      'cancel_email_change',
      REDEEMED,
      settled(
        'email_token.cancel_email_change.redeemed.title',
        'email_token.cancel_email_change.redeemed.body',
        SETTINGS,
        false
      ),
    ],
    [
      'cancel_email_change',
      failed('expired_link'),
      settled(
        'email_token.cancel_email_change.invalid_link.title',
        'email_token.cancel_email_change.invalid_link.body',
        SETTINGS,
        true
      ),
    ],
    [
      'cancel_email_change',
      failed('email_taken'),
      settled(
        'email_token.cancel_email_change.invalid_link.title',
        'email_token.cancel_email_change.invalid_link.body',
        SETTINGS,
        true
      ),
    ],
    [
      'confirm_email_change',
      failed('rate_limited'),
      settled('email_token.rate_limited.title', 'email_token.rate_limited.body', SIGN_IN, false),
    ],
  ])('maps a signed-out %s outcome %o to its row', (action, outcome, expected) => {
    expect(viewOf(action, outcome)).toEqual(expected);
  });

  it.each<EmailTokenAction>(['confirm_email', 'confirm_email_change', 'cancel_email_change'])(
    'offers a retry button for a transient %s failure',
    (action) => {
      const retry = jest.fn();
      const view = viewOf(action, failed('transient'), retry);

      expect(view).toEqual({
        status: 'settled',
        title: 'Something went wrong',
        body: 'The request could not be sent. Check your connection and try again.',
        action: { label: 'Try again', onClick: retry },
        back: true,
      });
    }
  );

  describe('when signed in', () => {
    beforeEach(() => {
      seedSessionToken(buildToken());
    });

    it('points a confirmed e-mail at the app', () => {
      expect(viewOf('confirm_email', REDEEMED)).toEqual(
        settled(
          'email_token.confirm_email.redeemed.title',
          'email_token.confirm_email.redeemed.body',
          HOME,
          false
        )
      );
    });

    it('sends a dead confirmation link to the settings resend', () => {
      expect(viewOf('confirm_email', failed('invalid_link'))).toEqual(
        settled(
          'email_token.confirm_email.invalid_link.title',
          'email_token.confirm_email.invalid_link.body_signed_in',
          SETTINGS,
          true
        )
      );
    });

    it('keeps the signed-out row for an action without a signed-in variant', () => {
      expect(viewOf('cancel_email_change', REDEEMED)).toEqual(
        settled(
          'email_token.cancel_email_change.redeemed.title',
          'email_token.cancel_email_change.redeemed.body',
          SETTINGS,
          false
        )
      );
    });
  });
});
