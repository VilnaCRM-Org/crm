import type { ModuleRegistrarSet, RegistrarSource } from '@vilnacrm/crm-platform/di/types';
import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';

export class ShellRegistrarSource implements RegistrarSource {
  private readonly aggregator = new ChunkRetryLoader(
    () => import('@/config/dependency-injection-config')
  );

  public async load(): Promise<ModuleRegistrarSet> {
    const { default: registrars } = await this.aggregator.load();
    return registrars;
  }
}

export default new ShellRegistrarSource();
