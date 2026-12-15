export interface SandboxDemoCredentials {
  readonly email: string;
  readonly password: string;
}

export interface SandboxDemoSession {
  readonly email: string;
  readonly token: string;
}

export interface SandboxDemoSignIn {
  match(credentials: SandboxDemoCredentials): SandboxDemoSession | null;
  signIn(credentials: SandboxDemoCredentials): SandboxDemoSession | null;
}
