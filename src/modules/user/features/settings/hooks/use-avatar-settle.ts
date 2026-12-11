import { useLayoutEffect, useRef } from 'react';

import useNotifications from '@vilnacrm/platform-module/hooks/use-notifications';
import type { NotificationDraftSet } from '@vilnacrm/platform-module/notifications/types';

import type { AvatarChangeOutcome, AvatarFailureReason, AvatarIntent } from '../types/avatar';
import type {
  AvatarChangeOptions,
  AvatarSettle,
  AvatarSettleContext,
} from '../types/hooks/use-avatar-change';

const CHANGED_TOASTS: Readonly<Record<AvatarIntent, string>> = {
  upload: 'settings.avatar.uploaded',
  remove: 'settings.avatar.removed',
};

const failureDrafts = (reason: AvatarFailureReason): NotificationDraftSet => ({
  items: [{ kind: 'error', messageKey: `settings.avatar.failures.${reason}` }],
});

function settleAvatar(
  outcome: AvatarChangeOutcome,
  intent: AvatarIntent,
  context: AvatarSettleContext
): void {
  const { saveRef, buttonRef } = context;
  saveRef.current = buttonRef.current;
  if (outcome.kind === 'failed') return context.raise(failureDrafts(outcome.reason));
  const user = { ...context.latest.current, avatarUrl: outcome.avatarUrl };
  context.adoption.adopt(user);
  return context.raise({ items: [{ kind: 'success', messageKey: CHANGED_TOASTS[intent] }] });
}

export default function useAvatarSettle(options: AvatarChangeOptions): AvatarSettle {
  const { raise } = useNotifications();
  const latest = useRef(options.user);
  useLayoutEffect(() => {
    latest.current = options.user;
  });

  return (outcome, intent): void => settleAvatar(outcome, intent, { ...options, raise, latest });
}
