import { z } from '@/config/zod';
import type { SocialLinkProviderId } from '@/modules/user/types/social-link/social-link-callback';

const UserNodeSchema = z.object({
  id: z.string(),
  email: z.string(),
  initials: z.string(),
  confirmed: z.boolean(),
  twoFactorEnabled: z.boolean().nullable(),
  hasPassword: z.boolean().nullable(),
  pendingEmail: z.string().nullable(),
  avatarUrl: z.string().nullable(),
});

const ConfirmationNodeSchema = z.object({ id: z.string(), confirmed: z.boolean() });

export const CurrentUserResultSchema = z.object({ meUser: UserNodeSchema.nullable() }).nullish();

export const UpdateUserResultSchema = z
  .object({ updateUser: z.object({ user: UserNodeSchema.nullable() }).nullable() })
  .nullish();

export const SetPasswordResultSchema = z
  .object({ setPasswordUser: z.object({ user: UserNodeSchema.nullable() }).nullable() })
  .nullish();

export const ResendEmailResultSchema = z
  .object({
    resendEmailToUser: z.object({ user: ConfirmationNodeSchema.nullable() }).nullable(),
  })
  .nullish();

const RecoveryCodesUserSchema = z.object({ recoveryCodes: z.array(z.string().min(1)).min(1) });

export const SetupTwoFactorResultSchema = z
  .object({
    setupTwoFactorUser: z
      .object({
        user: z.object({ otpauthUri: z.string().min(1), secret: z.string().min(1) }).nullable(),
      })
      .nullable(),
  })
  .nullish();

export const ConfirmTwoFactorResultSchema = z
  .object({
    confirmTwoFactorUser: z.object({ user: RecoveryCodesUserSchema.nullable() }).nullable(),
  })
  .nullish();

export const DisableTwoFactorResultSchema = z
  .object({
    disableTwoFactorUser: z
      .object({ user: z.object({ success: z.boolean() }).nullable() })
      .nullable(),
  })
  .nullish();

export const RegenerateRecoveryCodesResultSchema = z
  .object({
    regenerateRecoveryCodesUser: z.object({ user: RecoveryCodesUserSchema.nullable() }).nullable(),
  })
  .nullish();

const PROVIDER_IDS = {
  google: 'google',
  facebook: 'facebook',
  github: 'github',
  twitter: 'twitter',
} as const satisfies { readonly [Id in SocialLinkProviderId]: Id };

const ProviderSchema = z.enum(PROVIDER_IDS);

const IdentityEdgeSchema = z
  .object({ node: z.object({ provider: z.string() }).nullable() })
  .nullable();

export const SocialIdentitiesResultSchema = z
  .object({
    socialIdentities: z.object({ edges: z.array(IdentityEdgeSchema).nullable() }).nullable(),
  })
  .transform(({ socialIdentities }) =>
    (socialIdentities?.edges ?? []).flatMap(
      (edge) => ProviderSchema.safeParse(edge?.node?.provider).data ?? []
    )
  );

const HTTP_PROTOCOL = /^https?$/;

export const SocialLinkStartResultSchema = z.object({
  authorization_url: z.url({ protocol: HTTP_PROTOCOL }),
});

export const SocialLinkProblemSchema = z.object({
  type: z.string().optional(),
  detail: z.string().optional(),
  error_code: z.string().optional(),
});

export const UnlinkSocialIdentityResultSchema = z
  .object({
    unlinkSocialIdentityUser: z
      .object({ user: z.object({ success: z.boolean() }).nullable() })
      .nullable(),
  })
  .nullable();

export const AvatarUploadResultSchema = z.object({ avatarUrl: z.string().nullable() });

export const RemoveAvatarResultSchema = z
  .object({
    removeAvatarUser: z
      .object({ user: z.object({ avatarUrl: z.string().nullable() }).nullable() })
      .nullable(),
  })
  .nullish();
