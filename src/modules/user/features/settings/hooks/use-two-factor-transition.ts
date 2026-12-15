import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';

import type { TwoFactorStatus } from '@/modules/user/types/two-factor/two-factor-status';

import type { TransitionStore } from '../types/hooks/two-factor-submit';
import type {
  TwoFactorSettingsTransition,
  TwoFactorSettingsView,
} from '../types/two-factor/settings-view';

const VIEW_STATUS: Record<TwoFactorSettingsView, TwoFactorStatus> = {
  off: 'disabled',
  setup: 'disabled',
  on: 'enabled',
  codes: 'enabled',
  disable: 'enabled',
  regenerate: 'enabled',
  reauth: 'enabled',
};

function reconcile({ settings, view }: TwoFactorSettingsTransition): TwoFactorSettingsTransition {
  const showsSecret = view.view === 'setup';
  return {
    view,
    settings: {
      status: VIEW_STATUS[view.view],
      otpauthUri: showsSecret ? settings.otpauthUri : null,
      secret: showsSecret ? settings.secret : null,
      recoveryCodes: view.view === 'codes' ? settings.recoveryCodes : null,
    },
  };
}

function initialTransition(status: TwoFactorStatus): TwoFactorSettingsTransition {
  const view = status === 'enabled' ? 'on' : 'off';
  return reconcile({
    settings: { status, otpauthUri: null, secret: null, recoveryCodes: null },
    view: {
      view,
      fieldError: null,
      fieldErrorOccurrence: 0,
      banner: null,
      bannerOccurrence: 0,
      statusCode: null,
    },
  });
}

function useSeedFollower(
  status: TwoFactorStatus,
  commit: (next: TwoFactorSettingsTransition) => void
): MutableRefObject<TwoFactorStatus | null> {
  const seed = useRef<TwoFactorStatus | null>(status);

  useEffect(() => {
    if (seed.current === null || seed.current === status) return;
    seed.current = status;
    commit(initialTransition(status));
  }, [status, commit]);

  return seed;
}

export default function useTwoFactorTransition(status: TwoFactorStatus): TransitionStore {
  const [current, setCurrent] = useState(() => initialTransition(status));
  const latest = useRef(current);
  const commit = (next: TwoFactorSettingsTransition): void => {
    latest.current = next;
    setCurrent(next);
  };
  const seed = useSeedFollower(status, commit);

  const apply = (transition: TwoFactorSettingsTransition): void => {
    seed.current = null;
    commit(reconcile(transition));
  };

  return { current, read: () => latest.current, apply };
}
