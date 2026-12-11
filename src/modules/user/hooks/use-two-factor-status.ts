import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import useTwoFactorStatusState from '@/modules/user/lib/two-factor/use-two-factor-status-state';
import type {
  TwoFactorStatus,
  TwoFactorStatusState,
  TwoFactorStatusView,
} from '@/modules/user/types/two-factor/two-factor-status';

const record = (status: TwoFactorStatus): void => {
  twoFactorStatusStore.record(status);
};

export default function useTwoFactorStatus(): TwoFactorStatusView {
  const status = useTwoFactorStatusState((state: TwoFactorStatusState) => state.status);
  return { status, record };
}
