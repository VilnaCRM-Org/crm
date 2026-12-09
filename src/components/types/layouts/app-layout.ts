import type { ShellFailureHandler, ShellSlot } from '@vilnacrm/crm-platform/routes';

export interface AppLayoutProps {
  readonly userMenu?: ShellSlot | undefined;
  readonly notifications?: ShellSlot | undefined;
  readonly onShellFailure?: ShellFailureHandler | undefined;
}
