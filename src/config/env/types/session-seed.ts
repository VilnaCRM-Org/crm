import type { SandboxDemoSession } from './sandbox-demo-session';

export interface SessionRestoreSource {
  restore(): SandboxDemoSession | null;
}

export interface SessionTokenSeed {
  read(): string | null;
}
