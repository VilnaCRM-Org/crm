export interface SignInCredentials {
  readonly email: string;
  readonly password: string;
}

export interface SignInDto extends SignInCredentials {
  readonly rememberMe?: boolean;
}
