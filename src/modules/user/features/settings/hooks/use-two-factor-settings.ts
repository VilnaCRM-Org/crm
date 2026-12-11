import { useState } from 'react';
import { useOutletContext } from 'react-router';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import useTwoFactorStatus from '@/modules/user/hooks/use-two-factor-status';
import TwoFactorCodeNormalizer from '@/modules/user/lib/two-factor-code-normalizer';
import { useService } from '@vilnacrm/platform-module/di';
import type { ProtectedOutletContext } from '@vilnacrm/platform-module/routes';

import type { TwoFactorSettingsProvider } from '../data-providers';
import type { TransitionStore, TwoFactorOperations } from '../types/hooks/two-factor-submit';
import type { TwoFactorSettingsProps } from '../types/two-factor/settings-view';

import useRecoveryCodesRegenerate from './use-recovery-codes-regenerate';
import useTwoFactorDisable from './use-two-factor-disable';
import useTwoFactorSeed from './use-two-factor-seed';
import useTwoFactorSetup from './use-two-factor-setup';
import useTwoFactorTransition from './use-two-factor-transition';

function propsOf(
  store: TransitionStore,
  operations: TwoFactorOperations,
  signInAgain: () => void
): TwoFactorSettingsProps {
  const { setup, disable, regenerate } = operations;
  return {
    settings: store.current.settings,
    view: store.current.view,
    isSubmitting: setup.isSubmitting || disable.isSubmitting || regenerate.isSubmitting,
    callbacks: {
      start: setup.start,
      confirm: setup.confirm,
      done: setup.done,
      openDisable: disable.open,
      disable: disable.disable,
      openRegenerate: regenerate.open,
      regenerate: regenerate.regenerate,
      cancel: disable.cancel,
      signInAgain,
    },
  };
}

export default function useTwoFactorSettings(
  twoFactorEnabled: boolean | null
): TwoFactorSettingsProps {
  const provider = useService<TwoFactorSettingsProvider>(AUTH_TOKENS.TwoFactorSettingsProvider);
  const { signOut } = useOutletContext<ProtectedOutletContext>();
  const { status, record } = useTwoFactorStatus();
  const [normalizer] = useState(() => new TwoFactorCodeNormalizer());
  useTwoFactorSeed(twoFactorEnabled, record);
  const store = useTwoFactorTransition(status);
  const { read, apply } = store;
  const deps = { provider, normalizer, read, apply, recordStatus: record };

  const operations = {
    setup: useTwoFactorSetup(deps),
    disable: useTwoFactorDisable(deps),
    regenerate: useRecoveryCodesRegenerate(deps),
  };

  return propsOf(store, operations, signOut);
}
