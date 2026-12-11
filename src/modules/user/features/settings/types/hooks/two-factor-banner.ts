import type { UIFormErrorAction } from '@/modules/user/components/types/ui-form';

export interface TwoFactorBanner {
  readonly error: string | null;
  readonly action: UIFormErrorAction | undefined;
}
