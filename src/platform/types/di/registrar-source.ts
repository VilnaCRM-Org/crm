import type { ModuleRegistrar } from './module-registrar';

export interface ModuleRegistrarSet {
  readonly items: readonly ModuleRegistrar[];
}

export interface RegistrarSource {
  load(): Promise<ModuleRegistrarSet>;
}
