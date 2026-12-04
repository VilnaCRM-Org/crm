import type { SignInCredentials } from './sign-in-dto';

export interface SignUpDto extends SignInCredentials {
  readonly fullName: string;
}
