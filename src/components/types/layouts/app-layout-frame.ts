import type { AppLayoutProps } from '@/components/types/layouts/app-layout';
import type { ModuleLoader } from '@vilnacrm/crm-platform/reliability/types';
import type { ComponentModule } from '@vilnacrm/crm-platform/ui/theme/types';
import type { UIAppShellProps } from '@vilnacrm/crm-platform/ui/types';

export type AppShellModuleLoader = ModuleLoader<ComponentModule<UIAppShellProps>>;

export interface AppLayoutFrameProps extends AppLayoutProps {
  readonly shellLoader: AppShellModuleLoader;
}
