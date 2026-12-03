import type { SetPasswordUserInput, UpdateUserInput } from '@/api/generated/graphql';

export interface ProfileUpdateRequest {
  readonly kind: 'update';
  readonly input: UpdateUserInput;
}

export interface FirstPasswordRequest {
  readonly kind: 'set_password';
  readonly input: SetPasswordUserInput;
}

export type ProfileRequest = ProfileUpdateRequest | FirstPasswordRequest;
