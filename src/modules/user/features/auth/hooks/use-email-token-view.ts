import { useTranslation } from 'react-i18next';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import type {
  EmailTokenNextStep,
  EmailTokenRow,
  EmailTokenRun,
  EmailTokenView,
  EmailTokenViewState,
} from '@auth/types/email-token/view';
import type { RecoveryResultViewAction } from '@auth/types/password-recovery/components';
import { PLATFORM_ROUTE_PATHS } from '@vilnacrm/platform-module/routes';
import useSessionToken from '@vilnacrm/platform-module/session/use-session-token';

const PENDING_KEYS: Readonly<Record<EmailTokenAction, string>> = {
  confirm_email: 'email_token.confirm_email.pending',
  confirm_email_change: 'email_token.confirm_email_change.pending',
  cancel_email_change: 'email_token.cancel_email_change.pending',
};

const ACTION_LABEL_KEYS: Readonly<Record<EmailTokenNextStep, string>> = {
  sign_in: 'email_token.actions.sign_in',
  home: 'email_token.actions.home',
  settings: 'email_token.actions.settings',
  retry: 'email_token.actions.retry',
};

const NEXT_PATHS = new Map<EmailTokenNextStep, string>([
  ['sign_in', USER_ROUTE_PATHS.signIn],
  ['home', PLATFORM_ROUTE_PATHS.home],
  ['settings', USER_ROUTE_PATHS.settings],
]);

const SHARED_ROWS = new Map<EmailTokenViewState, EmailTokenRow>([
  [
    'rate_limited',
    {
      titleKey: 'email_token.rate_limited.title',
      bodyKey: 'email_token.rate_limited.body',
      next: 'sign_in',
      back: false,
    },
  ],
  [
    'transient',
    {
      titleKey: 'email_token.transient.title',
      bodyKey: 'email_token.transient.body',
      next: 'retry',
      back: true,
    },
  ],
]);

const ACTION_ROWS: Readonly<
  Record<EmailTokenAction, ReadonlyMap<EmailTokenViewState, EmailTokenRow>>
> = {
  confirm_email: new Map<EmailTokenViewState, EmailTokenRow>([
    [
      'redeemed',
      {
        titleKey: 'email_token.confirm_email.redeemed.title',
        bodyKey: 'email_token.confirm_email.redeemed.body',
        next: 'sign_in',
        back: false,
        signedIn: {
          titleKey: 'email_token.confirm_email.redeemed.title',
          bodyKey: 'email_token.confirm_email.redeemed.body',
          next: 'home',
          back: false,
        },
      },
    ],
    [
      'invalid_link',
      {
        titleKey: 'email_token.confirm_email.invalid_link.title',
        bodyKey: 'email_token.confirm_email.invalid_link.body',
        next: 'sign_in',
        back: false,
        signedIn: {
          titleKey: 'email_token.confirm_email.invalid_link.title',
          bodyKey: 'email_token.confirm_email.invalid_link.body_signed_in',
          next: 'settings',
          back: true,
        },
      },
    ],
  ]),
  confirm_email_change: new Map<EmailTokenViewState, EmailTokenRow>([
    [
      'redeemed',
      {
        titleKey: 'email_token.confirm_email_change.redeemed.title',
        bodyKey: 'email_token.confirm_email_change.redeemed.body',
        next: 'sign_in',
        back: false,
      },
    ],
    [
      'invalid_link',
      {
        titleKey: 'email_token.confirm_email_change.invalid_link.title',
        bodyKey: 'email_token.confirm_email_change.invalid_link.body',
        next: 'settings',
        back: true,
      },
    ],
    [
      'expired_link',
      {
        titleKey: 'email_token.confirm_email_change.expired_link.title',
        bodyKey: 'email_token.confirm_email_change.expired_link.body',
        next: 'settings',
        back: true,
      },
    ],
    [
      'email_taken',
      {
        titleKey: 'email_token.confirm_email_change.email_taken.title',
        bodyKey: 'email_token.confirm_email_change.email_taken.body',
        next: 'settings',
        back: true,
      },
    ],
  ]),
  cancel_email_change: new Map<EmailTokenViewState, EmailTokenRow>([
    [
      'redeemed',
      {
        titleKey: 'email_token.cancel_email_change.redeemed.title',
        bodyKey: 'email_token.cancel_email_change.redeemed.body',
        next: 'settings',
        back: false,
      },
    ],
    [
      'invalid_link',
      {
        titleKey: 'email_token.cancel_email_change.invalid_link.title',
        bodyKey: 'email_token.cancel_email_change.invalid_link.body',
        next: 'settings',
        back: true,
      },
    ],
  ]),
};

function stateOf(outcome: EmailTokenOutcome): EmailTokenViewState {
  return outcome.kind === 'redeemed' ? 'redeemed' : outcome.reason;
}

function rowOf(action: EmailTokenAction, state: EmailTokenViewState): EmailTokenRow | undefined {
  const rows = ACTION_ROWS[action];
  return rows.get(state) ?? SHARED_ROWS.get(state) ?? rows.get('invalid_link');
}

function nextAction(
  label: string,
  next: EmailTokenNextStep,
  retry: () => void
): RecoveryResultViewAction {
  const to = NEXT_PATHS.get(next);
  return to === undefined ? { label, onClick: retry } : { label, to };
}

export default function useEmailTokenView(
  action: EmailTokenAction,
  { outcome, retry }: EmailTokenRun
): EmailTokenView {
  const { t } = useTranslation();
  const signedIn = useSessionToken() !== null;
  const found = outcome === null ? undefined : rowOf(action, stateOf(outcome));
  if (found === undefined) return { status: 'pending', message: t(PENDING_KEYS[action]) };
  const row = (signedIn ? found.signedIn : undefined) ?? found;
  return {
    status: 'settled',
    title: t(row.titleKey),
    body: t(row.bodyKey),
    action: nextAction(t(ACTION_LABEL_KEYS[row.next]), row.next, retry),
    back: row.back,
  };
}
