export interface SessionRestoreSource {
  restore(): string | null;
}

export interface SessionTokenSeed {
  read(): string | null;
}
