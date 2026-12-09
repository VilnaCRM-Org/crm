import type { DependencyContainer } from 'tsyringe';

import type { ModuleRegistrarSet, RegistrarSource } from '../../types/di/registrar-source';
import RemoteLoadError from '../reliability/remote-load-error';

const SHELL_SOURCE = 'shell';

export class ContainerProvider {
  private readonly sources = new Map<string, RegistrarSource>();

  private readonly loads = new Map<string, Promise<DependencyContainer>>();

  private loaded: DependencyContainer | null = null;

  public use(name: string, source: RegistrarSource): void {
    this.sources.set(name, source);
  }

  public load(name: string): Promise<DependencyContainer> {
    return this.loads.get(name) ?? this.start(name);
  }

  public current(): DependencyContainer {
    if (this.loaded === null) throw new Error('container not loaded');
    return this.loaded;
  }

  private start(name: string): Promise<DependencyContainer> {
    const pending = this.apply(name).catch((error: unknown) => {
      this.loads.delete(name);
      throw error;
    });
    this.loads.set(name, pending);
    return pending;
  }

  private async apply(name: string): Promise<DependencyContainer> {
    const source = this.sources.get(name);
    if (source === undefined) throw new Error(`no registrar source named ${name}`);
    const registrars = await this.registrars(name, source);
    const { container } = await import('tsyringe');
    registrars.items.forEach((registrar) => registrar.register(container));
    this.loaded = container;
    return container;
  }

  private registrars(name: string, source: RegistrarSource): Promise<ModuleRegistrarSet> {
    if (name === SHELL_SOURCE) return source.load();
    return source.load().catch((cause: unknown) => {
      throw new RemoteLoadError(name, cause);
    });
  }
}

export default new ContainerProvider();
