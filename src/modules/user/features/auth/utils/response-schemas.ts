import { z } from '@vilnacrm/platform-module/config/zod';

export const RegistrationResponseSchema = z.object({
  fullName: z.string().optional(),
  email: z.string().optional(),

  // TODO: Reintroduce `fullName` and `email` fields once the backend includes them in the response.
  //       When re-enabled, update client-side validation and field-level error display accordingly.
  // fullName: z.string().trim().min(1, 'Full name is required'),
  // email: z.string().trim().email('Invalid email'),
});

// GraphQL createUser result validator. Mirrors the generated `CreateUserMutation` shape
// (see src/api/generated/graphql.ts) so the registration repository parses — never casts —
// the Apollo result at the trust boundary. `createUser`/`user` are nullable in the schema,
// and the whole payload is nullish because Apollo may resolve `data` to null/undefined.
const CreateUserNodeSchema = z.object({
  id: z.string(),
  confirmed: z.boolean(),
  email: z.string(),
  initials: z.string(),
});

export const CreateUserResultSchema = z
  .object({
    createUser: z
      .object({
        // The user node is validated strictly; the incidental envelope fields are lenient
        // (nullish) because Apollo/mock responses may omit them and the flow ignores them.
        user: CreateUserNodeSchema.nullish(),
        clientMutationId: z.string().nullish(),
      })
      .nullish(),
  })
  .nullish();

const SignInUserNodeSchema = z.object({
  twoFactorEnabled: z.boolean().nullish(),
  accessToken: z.string().nullish(),
  refreshToken: z.string().nullish(),
  pendingSessionId: z.string().nullish(),
});

export const SignInUserResultSchema = z
  .object({
    signInUser: z.object({ user: SignInUserNodeSchema.nullish() }).nullish(),
  })
  .nullish();

const CompleteTwoFactorUserNodeSchema = z.object({
  accessToken: z.string().nullish(),
  refreshToken: z.string().nullish(),
  recoveryCodesRemaining: z.number().int().nonnegative().nullish(),
});

export const CompleteTwoFactorUserResultSchema = z
  .object({
    completeTwoFactorUser: z.object({ user: CompleteTwoFactorUserNodeSchema.nullish() }).nullish(),
  })
  .nullish();

export const RefreshTokenUserResultSchema = z
  .object({
    refreshTokenUser: z
      .object({
        user: z.object({ accessToken: z.string().min(1), refreshToken: z.string().min(1) }),
      })
      .nullish(),
  })
  .nullish();

export const SignOutResponseSchema = z.unknown();

export const SocialCallbackPayloadSchema = z.discriminatedUnion('2fa_enabled', [
  z.object({ '2fa_enabled': z.literal(true), pending_session_id: z.string().min(1) }),
  z.object({
    '2fa_enabled': z.literal(false),
    access_token: z.string().min(1),
    refresh_token: z.string().min(1),
  }),
]);

export const SocialProblemSchema = z.object({ error_code: z.string().optional() });
