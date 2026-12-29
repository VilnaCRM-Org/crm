import { useLayoutEffect, useRef } from 'react';

import useNotifications from '@/hooks/use-notifications';
import type {
  NotificationAction,
  NotificationDraft,
  NotificationDraftSet,
} from '@/lib/notifications/types/notification-draft';

import type {
  ProfileEditContext,
  SavedAspect,
  SectionTargets,
} from '../types/hooks/use-profile-save';
import type {
  SaveSettle,
  SaveSettleContext,
  SaveSettleOptions,
} from '../types/hooks/use-save-settle';
import type {
  ProfileFailedOutcome,
  ProfileFailureReason,
  ProfileUpdateOutcome,
} from '../types/user-profile/outcome';
import type { ProfileChange } from '../types/user-profile/profile-change';

const SAVED_TOASTS = new Map<SavedAspect, string>([
  ['fullName', 'settings.toasts.saved'],
  ['email', 'settings.toasts.email_sent'],
  ['newPassword', 'settings.toasts.password_changed'],
]);

const PASSWORD_SET_TOAST = 'settings.toasts.password_set';

const FAILURE_TOASTS = new Map<ProfileFailureReason, string>([
  ['transient', 'settings.toasts.save_failed_transient'],
  ['unconfirmed', 'settings.toasts.save_unconfirmed'],
  ['rejected', 'settings.toasts.save_failed'],
  ['forbidden', 'settings.toasts.forbidden'],
  ['rate_limited', 'settings.toasts.rate_limited'],
  ['reauth_required', 'settings.toasts.reauth_required'],
  ['password_already_set', 'settings.toasts.password_already_set'],
]);

function savedDrafts(change: ProfileChange): NotificationDraftSet {
  if (change.kind === 'set_password') {
    return { items: [{ kind: 'success', messageKey: PASSWORD_SET_TOAST }] };
  }
  const items: NotificationDraft[] = [];
  for (const [aspect, messageKey] of SAVED_TOASTS) {
    if (change[aspect] !== undefined) items.push({ kind: 'success', messageKey });
  }
  return { items };
}

function failureAction(
  reason: ProfileFailureReason,
  { buttonRef }: SectionTargets,
  { signOut }: ProfileEditContext
): NotificationAction | undefined {
  if (reason === 'transient') {
    return { labelKey: 'auth.error.tryAgain', onActivate: (): void => buttonRef.current?.click() };
  }
  return reason === 'reauth_required'
    ? { labelKey: 'settings.toasts.sign_in_again', onActivate: signOut }
    : undefined;
}

function failureDrafts(
  outcome: ProfileFailedOutcome,
  { targets, props }: SaveSettleOptions
): NotificationDraftSet | null {
  const messageKey = FAILURE_TOASTS.get(outcome.reason);
  if (messageKey === undefined) return null;
  const action = failureAction(outcome.reason, targets, props);
  return { items: [{ kind: 'error', messageKey, action }] };
}

function adoptOutcome(outcome: ProfileUpdateOutcome, { props, latest }: SaveSettleContext): void {
  if (outcome.kind === 'ok') return props.adoption.adopt(outcome.user);
  if (outcome.kind === 'failed' && outcome.reason === 'password_already_set') {
    props.adoption.adopt({ ...latest.current, hasPassword: true });
  }
}

function settleSave(
  outcome: ProfileUpdateOutcome,
  change: ProfileChange,
  context: SaveSettleContext
): void {
  if (outcome.kind === 'invalid') {
    return context.dispatch({ type: 'invalid', errors: outcome.errors });
  }
  adoptOutcome(outcome, context);
  const drafts = outcome.kind === 'ok' ? savedDrafts(change) : failureDrafts(outcome, context);
  if (drafts === null) return;
  context.raise(drafts);
  context.dispatch({ type: 'settled', saved: outcome.kind === 'ok' });
}

export default function useSaveSettle(options: SaveSettleOptions): SaveSettle {
  const { raise } = useNotifications();
  const latest = useRef(options.props.user);
  useLayoutEffect(() => {
    latest.current = options.props.user;
  });

  return (outcome: ProfileUpdateOutcome, change: ProfileChange): void =>
    settleSave(outcome, change, { ...options, raise, latest });
}
