import { useState } from 'react';

import sandboxDemoSessionProvider from '@/modules/user/lib/sandbox/sandbox-demo-session-provider';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import type { SignInDto } from '@/modules/user/types/user/sign-in-dto';
import type { AuthProviderLoader } from '@auth/stores';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import type { AuthError } from '@auth/types/auth-error';
import type { AuthStatePatch } from '@auth/types/auth-store';
import type { SignInRun } from '@auth/types/sign-in/sign-in-run';
import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import sessionStore from '@vilnacrm/platform-module/session';

const LOAD_FAILURE: AuthError = {
  kind: 'network',
  displayMessage: 'sign_in.errors.transient',
  retryable: true,
  reason: 'transient',
};

const START: AuthStatePatch = { loginLoading: true };

function signInRunner(loader: AuthProviderLoader): SignInRun {
  const processorLoader = new ChunkRetryLoader(
    () => import('@auth/utils/sign-in-submit-processor')
  );

  return async (dto: SignInDto, signal: AbortSignal): Promise<void> => {
    useAuthStore.setState(START);
    const processor = await processorLoader.load().catch((error: unknown) => {
      loader.reportLoadFailure(error);
      return null;
    });
    const context = {
      loader,
      store: useAuthStore,
      demoSession: sandboxDemoSessionProvider,
      session: authSessionProvider,
      sessionStore,
      signedOut: CLEARED_AUTH_STATE,
      twoFactorStatus: twoFactorStatusStore,
    };
    const processed = processor !== null && (await processor.default.run(context, dto, signal));
    if (!processed) {
      useAuthStore.setState({
        loginLoading: false,
        loginError: signal.aborted ? null : LOAD_FAILURE,
      });
    }
  };
}

export default function useSignInSubmit(loader: AuthProviderLoader): SignInRun {
  const [run] = useState(() => signInRunner(loader));
  return run;
}
