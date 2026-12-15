import type { AppLayoutProps } from '@/components/types/layouts/app-layout';
import type { ModuleLoader } from '@vilnacrm/platform-module/reliability/types';
import type { ComponentModule } from '@vilnacrm/platform-module/ui/theme/types';
import type { UIAppShellProps } from '@vilnacrm/platform-module/ui/types';

export type AppShellModuleLoader = ModuleLoader<ComponentModule<UIAppShellProps>>;

export interface AppLayoutFrameProps extends AppLayoutProps {
  readonly shellLoader: AppShellModuleLoader;
}
