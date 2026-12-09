import type { StoreApi } from 'zustand';

import type {
  TwoFactorStatus,
  TwoFactorStatusRecorder,
  TwoFactorStatusState,
} from '@/modules/user/types/two-factor/two-factor-status';
import sessionStore from '@vilnacrm/crm-platform/session';
import type { PlatformSession, SessionUnsubscribe } from '@vilnacrm/crm-platform/session/types';

import useTwoFactorStatusState, { UNKNOWN_TWO_FACTOR_STATUS } from './use-two-factor-status-state';

export class TwoFactorStatusStore implements TwoFactorStatusRecorder {
  constructor(
    private readonly state: StoreApi<TwoFactorStatusState>,
    private readonly session: PlatformSession
  ) {}

  public status(): TwoFactorStatus {
    return this.state.getState().status;
  }

  public record(status: TwoFactorStatus): void {
    this.state.setState({ status }, true);
  }

  public attach(): SessionUnsubscribe {
    return this.session.subscribe(() => this.clearWhenSignedOut());
  }

  private clearWhenSignedOut(): void {
    if (this.session.token() === null) this.state.setState(UNKNOWN_TWO_FACTOR_STATUS, true);
  }
}

const twoFactorStatusStore = new TwoFactorStatusStore(useTwoFactorStatusState, sessionStore);

twoFactorStatusStore.attach();

export default twoFactorStatusStore;
