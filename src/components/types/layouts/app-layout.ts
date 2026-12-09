import type { ShellBanner, ShellFailureHandler, ShellSlot } from '@vilnacrm/crm-platform/routes';

export interface AppLayoutProps {
  readonly userMenu?: ShellSlot | undefined;
  readonly notifications?: ShellSlot | undefined;
  readonly banner?: ShellBanner | undefined;
  readonly onShellFailure?: ShellFailureHandler | undefined;
}
